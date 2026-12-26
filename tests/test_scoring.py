"""Pytest suite for scoring, IST week boundaries, CSV parsing, and Codeforces sync."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
from typing import Any

import pytest

from scripts.scoring import (
    IST,
    balloon_band,
    compute_member_metrics,
    counted_season_weeks,
    quality_floor,
    season_week_starts,
    submission_cutoff_ts,
    week_start_for_ts,
    weekly_league_points,
)
from scripts.sync import (
    CodeforcesClient,
    FixtureClient,
    SyncAbortError,
    clean_handle,
    main as sync_main,
    parse_members_csv,
    parse_squads_csv,
    sync_data,
)

ROOT = Path(__file__).resolve().parent.parent
SCORING_CFG = json.loads((ROOT / "config" / "scoring.json").read_text(encoding="utf-8"))


def ts_ist(year: int, month: int, day: int, hour: int = 12, minute: int = 0) -> int:
    return int(datetime(year, month, day, hour, minute, tzinfo=IST).timestamp())


def make_sub(
    sub_id: int,
    contest_id: int,
    index: str,
    rating: int | None,
    ts: int,
    *,
    verdict: str = "OK",
    participant_type: str = "PRACTICE",
) -> dict[str, Any]:
    problem: dict[str, Any] = {"contestId": contest_id, "index": index, "name": f"P{contest_id}{index}"}
    if rating is not None:
        problem["rating"] = rating
    return {
        "id": sub_id,
        "creationTimeSeconds": ts,
        "verdict": verdict,
        "author": {"participantType": participant_type},
        "problem": problem,
    }


def test_ist_week_boundaries_around_midnight() -> None:
    # Sunday 2027-01-03 23:59:59 IST (= 18:29:59 UTC) belongs to week starting 2026-12-28.
    sun_late = int(datetime(2027, 1, 3, 23, 59, 59, tzinfo=IST).timestamp())
    # Monday 2027-01-04 00:00:00 IST (= 2027-01-03 18:30:00 UTC) starts week 2027-01-04.
    mon_early = int(datetime(2027, 1, 4, 0, 0, 0, tzinfo=IST).timestamp())

    assert week_start_for_ts(sun_late) == "2026-12-28"
    assert week_start_for_ts(mon_early) == "2027-01-04"


def test_counted_season_weeks_excludes_exam_weeks_and_preseason() -> None:
    s_start = date(2027, 1, 1)
    s_end = date(2027, 6, 30)
    exam = {date(2027, 1, 11)}

    assert counted_season_weeks(s_start, s_end, exam, date(2026, 12, 20)) == []

    # Up to 2027-01-18: Mondays 2026-12-28, 2027-01-04, 2027-01-11 (exam), 2027-01-18 -> 3 counted.
    counted = counted_season_weeks(s_start, s_end, exam, date(2027, 1, 18))
    assert counted == [date(2026, 12, 28), date(2027, 1, 4), date(2027, 1, 18)]

    all_weeks = season_week_starts(s_start, s_end)
    assert all_weeks[0] == date(2026, 12, 28)
    assert all_weeks[-1] == date(2027, 6, 28)


def test_quality_floor_and_balloon_bands() -> None:
    assert quality_floor(None, SCORING_CFG) == 800
    assert quality_floor(900, SCORING_CFG) == 800
    assert quality_floor(1350, SCORING_CFG) == 1150

    assert balloon_band(800, SCORING_CFG) == 0
    assert balloon_band(1000, SCORING_CFG) == 1
    assert balloon_band(1200, SCORING_CFG) == 2
    assert balloon_band(1400, SCORING_CFG) == 3
    assert balloon_band(1700, SCORING_CFG) == 4
    assert balloon_band(1800, SCORING_CFG) == 5


def test_recent_preseason_week_populates_balloons_and_league_without_season_score() -> None:
    subs = [
        make_sub(1, 2050, "A", 1200, ts_ist(2026, 12, 7, 12), participant_type="CONTESTANT"),
        make_sub(2, 2050, "B", 1300, ts_ist(2026, 12, 14, 10), participant_type="PRACTICE"),
        make_sub(3, 2050, "C", 1500, ts_ist(2026, 12, 18, 20), participant_type="PRACTICE"),
        # Below floor for rating 1350 (floor=1150) -> ignored:
        make_sub(4, 2051, "A", 800, ts_ist(2026, 12, 18, 21), participant_type="PRACTICE"),
        # Unrated -> ignored:
        make_sub(5, 2051, "B", None, ts_ist(2026, 12, 18, 22), participant_type="PRACTICE"),
    ]
    ratings = [
        {"contestId": 2050, "ratingUpdateTimeSeconds": ts_ist(2026, 12, 7, 12)},
    ]

    metrics = compute_member_metrics(
        handle="aarav_cp",
        member_rating=1350,
        submissions=subs,
        rating_history=ratings,
        season_start=date(2027, 1, 1),
        season_end=date(2027, 6, 30),
        exam_weeks=set(),
        mock_scores={"aarav_cp": 12},
        scoring=SCORING_CFG,
        as_of=date(2026, 12, 18),
    )

    assert len(metrics["weeks"]) == 2
    w_dec14 = next(w for w in metrics["weeks"] if w["start"] == "2026-12-14")
    assert w_dec14["solves"] == 2
    assert w_dec14["upsolves"] == 2
    assert w_dec14["balloons"] == [3, 4]
    assert weekly_league_points(w_dec14["solves"], w_dec14["contests"], w_dec14["upsolves"], SCORING_CFG) == 6

    # Before 2027-01-01, season components (except manual mock) stay 0.0.
    assert metrics["score"]["consistency"] == 0.0
    assert metrics["score"]["contests"] == 0.0
    assert metrics["score"]["growth"] == 0.0
    assert metrics["score"]["mock"] == 12.0


def test_season_scoring_cap_upsolves_growth_exam_weeks_and_streak() -> None:
    s_start = date(2027, 1, 1)
    s_end = date(2027, 6, 30)
    exam_weeks = {date(2027, 1, 18)}  # Week 4 excluded from consistency & streak break.

    subs: list[dict[str, Any]] = []
    sub_id = 1
    # First 4 weeks: 12 quality solves in week 1 (capped at 10!) at rating 900, plus 5 in week 2 at 1000.
    # Total in first 4 weeks >= 8 solves (10 + 5 = 15 solves), median ~ 900.
    for i in range(12):
        subs.append(make_sub(sub_id, 3001, f"P{i}", 900, ts_ist(2027, 1, 2, 10 + i // 2, (i % 2) * 10)))
        sub_id += 1
    # Duplicate solve of 3001-P0 later -> must not double count.
    subs.append(make_sub(sub_id, 3001, "P0", 900, ts_ist(2027, 1, 5, 10)))
    sub_id += 1

    # Week of 2027-01-04 (5 solves at 1000).
    for i in range(5):
        subs.append(make_sub(sub_id, 3002, f"Q{i}", 1000, ts_ist(2027, 1, 5, 12, i)))
        sub_id += 1

    # Week of 2027-02-08 and 2027-02-15 (latest 4 weeks relative to 2027-02-20): 10 solves at 1300 (upsolves from 4001).
    for i in range(10):
        day = 9 if i < 5 else 16
        subs.append(
            make_sub(
                sub_id,
                4001,
                f"R{i}",
                1300,
                ts_ist(2027, 2, day, 15, i),
                participant_type="PRACTICE",
            )
        )
        sub_id += 1

    # Unrelated contest PRACTICE solve (not participated) -> NOT counted as upsolve.
    subs.append(make_sub(sub_id, 9999, "Z", 1300, ts_ist(2027, 2, 17, 15), participant_type="PRACTICE"))

    ratings = [
        {"contestId": 4001, "ratingUpdateTimeSeconds": ts_ist(2027, 1, 12, 20)},  # Week 2027-01-11 active via contest
        {"contestId": 4002, "ratingUpdateTimeSeconds": ts_ist(2027, 1, 26, 20)},  # Week 2027-01-25 active via contest
        {"contestId": 4003, "ratingUpdateTimeSeconds": ts_ist(2027, 2, 2, 20)},   # Week 2027-02-01 active via contest
    ]

    # Elapsed season weeks from 2026-12-28 through 2027-02-15 = 8 weeks; 1 exam week -> 7 counted weeks.
    # Active counted weeks: 12-28 (10 solves), 01-04 (5 solves), 01-11 (contest), 01-25 (contest),
    # 02-01 (contest), 02-08 (5 solves), 02-15 (5 solves) = all 7!
    metrics = compute_member_metrics(
        handle="aarav_cp",
        member_rating=1000,
        submissions=subs,
        rating_history=ratings,
        season_start=s_start,
        season_end=s_end,
        exam_weeks=exam_weeks,
        mock_scores={"aarav_cp": 10.0},
        scoring=SCORING_CFG,
        as_of=date(2027, 2, 20),
    )

    # First week capped at 10 solves:
    w0 = next(w for w in metrics["weeks"] if w["start"] == "2026-12-28")
    assert w0["solves"] == 10
    assert len(w0["balloons"]) == 10

    # Week 2026-12-28 (10 solves -> 1.0), 01-04 (5 solves -> 1.0), 01-11 (contest -> 0.4),
    # 01-18 (exam week excluded), 01-25 (contest -> 0.4), 02-01 (contest -> 0.4),
    # 02-08 (5 solves -> 1.0), 02-15 (5 solves, current week -> 1.0).
    # Sum of credits = 5.2 across 7 counted weeks => 40 * 5.2 / 7 = 29.71.
    # Streak uses active-week rule (>= 5 solves or >= 1 contest) => all 7 active!
    assert metrics["streakWeeks"] == 7
    assert metrics["score"]["consistency"] == 29.71
    # 3 rated contests (/10 * 15 = 4.5) + 10 upsolves (/20 * 10 = 5.0) => 9.5
    assert metrics["score"]["contests"] == 9.5
    # Growth: 27 season solves (>= 16); latest 8 median (1300) - first 8 median (900) = 400 => 20.0
    assert metrics["score"]["growth"] == 20.0
    assert metrics["score"]["mock"] == 10.0
    assert metrics["score"]["total"] == 69.21


def test_growth_requires_8_solves_on_both_sides() -> None:
    subs = [
        make_sub(i + 1, 5000, f"A{i}", 900, ts_ist(2027, 1, 2, 10 + i))
        for i in range(7)  # Only 7 solves (< 8)
    ] + [
        make_sub(100 + i, 5001, f"B{i}", 1400, ts_ist(2027, 2, 15, 10 + i))
        for i in range(8)
    ]
    metrics = compute_member_metrics(
        handle="test_user",
        member_rating=1000,
        submissions=subs,
        rating_history=[],
        season_start=date(2027, 1, 1),
        season_end=date(2027, 6, 30),
        exam_weeks=set(),
        mock_scores={},
        scoring=SCORING_CFG,
        as_of=date(2027, 2, 20),
    )
    assert metrics["score"]["growth"] == 0.0


def test_csv_consent_and_handle_normalization() -> None:
    csv_text = (ROOT / "tests" / "fixtures" / "members.sample.csv").read_text(encoding="utf-8")
    parsed = parse_members_csv(csv_text)
    assert [m["handle"] for m in parsed] == ["aarav_cp", "priya_cf", "rohan_unverified"]


def _copy_offline_configs(tmp_path: Path) -> None:
    (tmp_path / "config").mkdir(exist_ok=True)
    for name in ("scoring.json", "exam-weeks.json", "mock.json", "csv-headers.json"):
        (tmp_path / "config" / name).write_text((ROOT / "config" / name).read_text(encoding="utf-8"), encoding="utf-8")
    season = json.loads((ROOT / "config" / "season.json").read_text(encoding="utf-8"))
    season.setdefault("sheets", {})["membersCsvUrl"] = ""
    season["sheets"]["squadsCsvUrl"] = ""
    (tmp_path / "config" / "season.json").write_text(json.dumps(season), encoding="utf-8")


def test_offline_fixture_sync_and_verification_persistence(tmp_path: Path) -> None:
    # Copy config (with empty sheet URL) and fixtures into tmp_path so tests stay offline.
    _copy_offline_configs(tmp_path)
    (tmp_path / "tests" / "fixtures").mkdir(parents=True)
    (tmp_path / "tests" / "fixtures" / "members.sample.csv").write_text(
        (ROOT / "tests" / "fixtures" / "members.sample.csv").read_text(encoding="utf-8"),
        encoding="utf-8",
    )

    client = FixtureClient(ROOT / "tests" / "fixtures")
    payload = sync_data(
        root_dir=tmp_path,
        client=client,
        as_of=date(2026, 12, 18),
        now_utc=datetime(2026, 12, 18, 18, 0, tzinfo=timezone.utc),
        use_sample=True,
    )

    assert payload["meta"] == {"syncOk": True, "failedHandles": []}
    # rohan_unverified is excluded; aarav_cp and priya_cf (lowercased) are included.
    assert [m["handle"] for m in payload["members"]] == ["aarav_cp", "priya_cf"]
    assert payload["members"][0]["verified"] is True
    assert payload["members"][0]["verifiedOn"] == "2026-12-18"

    # Persist data.json and confirm a verified member remains verified even if organization later changes.
    (tmp_path / "public").mkdir()
    (tmp_path / "public" / "data.json").write_text(json.dumps(payload), encoding="utf-8")

    class ChangedOrgClient(FixtureClient):
        def fetch_users_info(self, handles: list[str]):
            users, invalid, failed = super().fetch_users_info(handles)
            users["aarav_cp"]["organization"] = "Changed Org"
            return users, invalid, failed

    payload2 = sync_data(
        root_dir=tmp_path,
        client=ChangedOrgClient(ROOT / "tests" / "fixtures"),
        as_of=date(2026, 12, 20),
        now_utc=datetime(2026, 12, 20, 18, 0, tzinfo=timezone.utc),
        use_sample=True,
    )
    aarav2 = next(m for m in payload2["members"] if m["handle"] == "aarav_cp")
    assert aarav2["verified"] is True
    assert aarav2["verifiedOn"] == "2026-12-18"


class _FakeResponse:
    def __init__(self, status_code: int, payload: dict[str, Any]) -> None:
        self.status_code = status_code
        self._payload = payload

    def json(self) -> dict[str, Any]:
        return self._payload


class _FakeSession:
    def __init__(self, responder) -> None:
        self.responder = responder
        self.calls: list[str] = []

    def get(self, url: str, timeout: float = 20.0) -> _FakeResponse:
        self.calls.append(url)
        return self.responder(url, len(self.calls))


def test_user_info_batch_fallback_and_bad_handle_marking() -> None:
    sleeps: list[float] = []
    clock = [0.0]

    def fake_monotonic() -> float:
        return clock[0]

    def fake_sleep(sec: float) -> None:
        sleeps.append(sec)
        clock[0] += sec

    def responder(url: str, _idx: int) -> _FakeResponse:
        if "handles=aarav_cp%3Bbad_handle" in url:
            return _FakeResponse(400, {"status": "FAILED", "comment": "handles: User with handle bad_handle not found"})
        if "handles=aarav_cp" in url:
            return _FakeResponse(200, {"status": "OK", "result": [{"handle": "Aarav_CP", "organization": "GECP-ICPC", "rating": 1300}]})
        return _FakeResponse(400, {"status": "FAILED", "comment": "handles: User with handle bad_handle not found"})

    client = CodeforcesClient(
        session=_FakeSession(responder),
        sleep_fn=fake_sleep,
        monotonic_fn=fake_monotonic,
    )
    users, invalid, failed = client.fetch_users_info(["aarav_cp", "bad_handle"])

    assert "aarav_cp" in users
    assert invalid == {"bad_handle"}
    assert failed == set()
    # At least 2.1s rate limit enforced between calls.
    assert all(s >= 2.1 for s in sleeps)


def test_user_status_stops_at_cutoff_and_retries_503_and_call_limit() -> None:
    sleeps: list[float] = []
    clock = [0.0]
    cutoff = submission_cutoff_ts(date(2027, 1, 1), date(2026, 12, 18), 4)
    old_ts = cutoff - 3600

    def fake_monotonic() -> float:
        return clock[0]

    def fake_sleep(sec: float) -> None:
        sleeps.append(sec)
        clock[0] += sec

    attempt_counter = {"n": 0}

    def responder(url: str, _idx: int) -> _FakeResponse:
        attempt_counter["n"] += 1
        if attempt_counter["n"] == 1:
            return _FakeResponse(503, {"status": "FAILED", "comment": "Service unavailable"})
        if attempt_counter["n"] == 2:
            return _FakeResponse(200, {"status": "FAILED", "comment": "Call limit exceeded"})
        if "from=1&" in url:
            return _FakeResponse(
                200,
                {
                    "status": "OK",
                    "result": [
                        make_sub(10, 2050, "A", 1200, cutoff + 100),
                        make_sub(9, 2050, "B", 1200, cutoff + 50),
                    ],
                },
            )
        return _FakeResponse(
            200,
            {
                "status": "OK",
                "result": [
                    make_sub(8, 2050, "C", 1200, cutoff + 10),
                    make_sub(7, 2049, "A", 1200, old_ts),
                ],
            },
        )

    client = CodeforcesClient(
        session=_FakeSession(responder),
        sleep_fn=fake_sleep,
        monotonic_fn=fake_monotonic,
    )
    subs = client.fetch_user_status("aarav_cp", cutoff, page_size=2)
    assert [s["id"] for s in subs] == [10, 9, 8]
    assert len(sleeps) >= 3
    assert all(s >= 2.1 for s in sleeps)


def test_sync_preserves_old_member_data_on_failure(tmp_path: Path) -> None:
    _copy_offline_configs(tmp_path)
    (tmp_path / "public").mkdir()
    (tmp_path / "tests" / "fixtures").mkdir(parents=True)
    (tmp_path / "tests" / "fixtures" / "members.sample.csv").write_text(
        (ROOT / "tests" / "fixtures" / "members.sample.csv").read_text(encoding="utf-8"),
        encoding="utf-8",
    )

    good_client = FixtureClient(ROOT / "tests" / "fixtures")
    initial = sync_data(root_dir=tmp_path, client=good_client, as_of=date(2026, 12, 18), use_sample=True)
    (tmp_path / "public" / "data.json").write_text(json.dumps(initial), encoding="utf-8")

    class FailingStatusClient(FixtureClient):
        def fetch_user_status(self, handle: str, cutoff_ts: int):
            if handle == "aarav_cp":
                from scripts.sync import CodeforcesError
                raise CodeforcesError("503 after retries", retryable=True)
            return super().fetch_user_status(handle, cutoff_ts)

    after_fail = sync_data(
        root_dir=tmp_path,
        client=FailingStatusClient(ROOT / "tests" / "fixtures"),
        as_of=date(2026, 12, 19),
        use_sample=True,
    )

    assert after_fail["meta"] == {"syncOk": False, "failedHandles": ["aarav_cp"]}
    assert len(after_fail["members"]) == 2
    old_aarav = next(m for m in initial["members"] if m["handle"] == "aarav_cp")
    kept_aarav = next(m for m in after_fail["members"] if m["handle"] == "aarav_cp")
    assert kept_aarav == old_aarav


def test_empty_csv_url_without_sample_writes_empty_data_and_makes_no_cf_calls(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import scripts.sync as sync_mod

    _copy_offline_configs(tmp_path)
    (tmp_path / "public").mkdir()

    # Seed non-empty prior data.json to confirm empty URL without --sample/--fixtures writes empty members & squads.
    (tmp_path / "public" / "data.json").write_text(
        json.dumps({"members": [{"handle": "old"}], "squads": [{"id": "s1"}]}),
        encoding="utf-8",
    )

    cf_calls: list[str] = []

    class SpyClient:
        def __init__(self, *args: Any, **kwargs: Any) -> None:
            cf_calls.append("init")

        def fetch_users_info(self, handles: list[str]):
            cf_calls.append("user.info")
            raise AssertionError("Codeforces must not be called when membersCsvUrl is empty and no flag is passed")

    monkeypatch.delenv("MEMBERS_CSV_URL", raising=False)
    monkeypatch.delenv("SQUADS_CSV_URL", raising=False)
    monkeypatch.setattr(sync_mod, "ROOT_DIR", tmp_path)
    monkeypatch.setattr(sync_mod, "CodeforcesClient", SpyClient)

    # Empty bootstrap data.json -> writes empty members & squads, makes no CF calls, exits 0.
    (tmp_path / "public" / "data.json").write_text(
        json.dumps({"members": [], "squads": []}),
        encoding="utf-8",
    )

    exit_code = sync_main([])
    assert exit_code == 0
    assert cf_calls == []

    written = json.loads((tmp_path / "public" / "data.json").read_text(encoding="utf-8"))
    assert written["members"] == []
    assert written["squads"] == []
    assert written["meta"] == {"syncOk": True, "failedHandles": []}


def test_empty_members_url_with_existing_members_aborts_and_preserves_file(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    import scripts.sync as sync_mod

    _copy_offline_configs(tmp_path)
    (tmp_path / "public").mkdir()
    original = json.dumps({"members": [{"handle": "aarav_cp", "verified": True}], "squads": [{"id": "s1"}]})
    (tmp_path / "public" / "data.json").write_text(original, encoding="utf-8")

    monkeypatch.delenv("MEMBERS_CSV_URL", raising=False)
    monkeypatch.delenv("SQUADS_CSV_URL", raising=False)
    monkeypatch.setattr(sync_mod, "ROOT_DIR", tmp_path)

    with caplog.at_level("WARNING", logger="gecp.sync"):
        exit_code = sync_main([])

    assert exit_code == 1
    assert "MEMBERS_CSV_URL is empty" in caplog.text
    assert (tmp_path / "public" / "data.json").read_text(encoding="utf-8") == original


def test_members_csv_http_error_keeps_old_data_and_never_logs_url(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    import requests as req_lib
    import scripts.sync as sync_mod

    _copy_offline_configs(tmp_path)
    (tmp_path / "public").mkdir()
    original = json.dumps({"members": [{"handle": "aarav_cp", "verified": True}], "squads": []})
    (tmp_path / "public" / "data.json").write_text(original, encoding="utf-8")

    secret_url = "https://docs.google.com/spreadsheets/d/SECRET_TOKEN_XYZ/pub?output=csv"
    monkeypatch.setenv("MEMBERS_CSV_URL", secret_url)
    monkeypatch.delenv("SQUADS_CSV_URL", raising=False)
    monkeypatch.setattr(sync_mod, "ROOT_DIR", tmp_path)

    def failing_get(url: str, timeout: float = 20.0):
        resp = req_lib.Response()
        resp.status_code = 500
        resp.url = url
        raise req_lib.HTTPError(f"500 Server Error for url: {url}", response=resp)

    monkeypatch.setattr(sync_mod.requests, "get", failing_get)

    with caplog.at_level("INFO", logger="gecp.sync"):
        exit_code = sync_main([])

    assert exit_code == 1
    assert (tmp_path / "public" / "data.json").read_text(encoding="utf-8") == original
    assert "SECRET_TOKEN_XYZ" not in caplog.text


def test_downloaded_csv_with_no_consented_rows_guard_and_allow_empty(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import scripts.sync as sync_mod

    _copy_offline_configs(tmp_path)
    (tmp_path / "public").mkdir()
    original = json.dumps({"members": [{"handle": "old", "verified": True}], "squads": []})
    (tmp_path / "public" / "data.json").write_text(original, encoding="utf-8")

    def ok_no_consent_get(url: str, timeout: float = 20.0):
        class Resp:
            headers = {"Content-Type": "text/csv; charset=utf-8"}
            content = b"name,year,handle,consent\nRohan,2nd Year,rohan_cf,no\n"
            text = content.decode("utf-8")

            def raise_for_status(self) -> None:
                return None

        return Resp()

    monkeypatch.setenv("MEMBERS_CSV_URL", "https://example.invalid/members.csv")
    monkeypatch.delenv("SQUADS_CSV_URL", raising=False)
    monkeypatch.setattr(sync_mod, "ROOT_DIR", tmp_path)
    monkeypatch.setattr(sync_mod.requests, "get", ok_no_consent_get)

    # Without --allow-empty, existing members in data.json are preserved and exit is non-zero.
    assert sync_main([]) == 1
    assert (tmp_path / "public" / "data.json").read_text(encoding="utf-8") == original

    # With --allow-empty, empty members list is written cleanly and exit is 0.
    assert sync_main(["--allow-empty"]) == 0
    written = json.loads((tmp_path / "public" / "data.json").read_text(encoding="utf-8"))
    assert written["members"] == []
    assert written["squads"] == []

    # On an empty bootstrap data.json, headers + zero consented rows writes members: [] even without --allow-empty.
    payload = sync_data(
        root_dir=tmp_path,
        env={"MEMBERS_CSV_URL": "https://example.invalid/members.csv"},
        http_get=ok_no_consent_get,
    )
    assert payload["members"] == []
    assert payload["squads"] == []


def test_form_question_header_aliases_from_config(tmp_path: Path) -> None:
    _copy_offline_configs(tmp_path)
    from scripts.sync import load_csv_headers

    aliases = load_csv_headers(tmp_path / "config" / "csv-headers.json")
    form_csv = (
        "Timestamp, Name , Year , Codeforces ID , Show my name on the public leaderboard \n"
        "2026-12-19 10:00:00, Yash Chauhan , 2nd Year , YASHH7 , Yes \n"
        "2026-12-19 10:05:00, Skip User , 1st Year , skip_cf , No \n"
    )
    parsed = parse_members_csv(form_csv, header_aliases=aliases, strict=True)
    assert parsed == [{"name": "Yash Chauhan", "year": "2nd Year", "handle": "yashh7"}]

    alt_csv = (
        "Name,Year,Codeforces handle,Show my name in cohort\n"
        "Priya Shah,3rd Year,@Priya_CF,YES\n"
    )
    assert parse_members_csv(alt_csv, header_aliases=aliases, strict=True) == [
        {"name": "Priya Shah", "year": "3rd Year", "handle": "priya_cf"}
    ]


def test_html_response_aborts_and_preserves_data(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    import scripts.sync as sync_mod

    _copy_offline_configs(tmp_path)
    (tmp_path / "public").mkdir()
    original = json.dumps({"members": [{"handle": "aarav_cp", "verified": True}], "squads": []})
    (tmp_path / "public" / "data.json").write_text(original, encoding="utf-8")

    secret_url = "https://docs.google.com/spreadsheets/d/SECRET_HTML_URL/pubhtml"
    monkeypatch.setenv("MEMBERS_CSV_URL", secret_url)
    monkeypatch.delenv("SQUADS_CSV_URL", raising=False)
    monkeypatch.setattr(sync_mod, "ROOT_DIR", tmp_path)

    def html_get(url: str, timeout: float = 20.0):
        class Resp:
            headers = {"Content-Type": "text/html; charset=utf-8"}
            content = b"<!DOCTYPE html><html><body>Sign in</body></html>"
            text = content.decode("utf-8")

            def raise_for_status(self) -> None:
                return None

        return Resp()

    monkeypatch.setattr(sync_mod.requests, "get", html_get)

    with caplog.at_level("ERROR", logger="gecp.sync"):
        exit_code = sync_main([])

    assert exit_code == 1
    assert (tmp_path / "public" / "data.json").read_text(encoding="utf-8") == original
    assert "SECRET_HTML_URL" not in caplog.text


def test_missing_consent_column_logs_normalized_headers_and_aborts(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    import scripts.sync as sync_mod

    _copy_offline_configs(tmp_path)
    (tmp_path / "public").mkdir()
    original = json.dumps({"members": [{"handle": "aarav_cp", "verified": True}], "squads": []})
    (tmp_path / "public" / "data.json").write_text(original, encoding="utf-8")

    secret_url = "https://docs.google.com/spreadsheets/d/SECRET_MISSING_COL/pub?output=csv"
    monkeypatch.setenv("MEMBERS_CSV_URL", secret_url)
    monkeypatch.delenv("SQUADS_CSV_URL", raising=False)
    monkeypatch.setattr(sync_mod, "ROOT_DIR", tmp_path)

    def missing_col_get(url: str, timeout: float = 20.0):
        class Resp:
            headers = {"Content-Type": "text/csv; charset=utf-8"}
            content = b"\xef\xbb\xbf Timestamp , Name , Codeforces ID , SecretRowValue\n2026-12-20,Yash,YASHH7,DoNotLogMe\n"
            text = content.decode("utf-8")

            def raise_for_status(self) -> None:
                return None

        return Resp()

    monkeypatch.setattr(sync_mod.requests, "get", missing_col_get)

    with caplog.at_level("ERROR", logger="gecp.sync"):
        exit_code = sync_main([])

    assert exit_code == 1
    assert (tmp_path / "public" / "data.json").read_text(encoding="utf-8") == original
    assert "consent" in caplog.text
    assert "['timestamp', 'name', 'codeforces id', 'secretrowvalue']" in caplog.text
    assert "DoNotLogMe" not in caplog.text
    assert "SECRET_MISSING_COL" not in caplog.text


def test_csv_with_rows_but_all_empty_handles_aborts_and_preserves_data(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    import scripts.sync as sync_mod

    _copy_offline_configs(tmp_path)
    (tmp_path / "public").mkdir()
    original = json.dumps({"members": [{"handle": "aarav_cp", "verified": True}], "squads": []})
    (tmp_path / "public" / "data.json").write_text(original, encoding="utf-8")

    monkeypatch.setenv("MEMBERS_CSV_URL", "https://example.invalid/members.csv")
    monkeypatch.delenv("SQUADS_CSV_URL", raising=False)
    monkeypatch.setattr(sync_mod, "ROOT_DIR", tmp_path)

    def empty_handles_get(url: str, timeout: float = 20.0):
        class Resp:
            headers = {"Content-Type": "text/csv; charset=utf-8"}
            content = b"name,year,handle,consent\nAarav,2nd Year,  ,yes\nPriya,3rd Year,https://codeforces.com/profile/,yes\n"
            text = content.decode("utf-8")

            def raise_for_status(self) -> None:
                return None

        return Resp()

    monkeypatch.setattr(sync_mod.requests, "get", empty_handles_get)

    with caplog.at_level("ERROR", logger="gecp.sync"):
        exit_code = sync_main([])

    assert exit_code == 1
    assert (tmp_path / "public" / "data.json").read_text(encoding="utf-8") == original
    assert "every handle is empty" in caplog.text


def test_squads_csv_parsing_approved_filter_verified_handles_and_message_sanitization(
    tmp_path: Path,
) -> None:
    long_msg = "Looking\nfor\tC++\x00 teammate " + ("x" * 240)
    squads_csv = (
        "\ufeff handle1 , handle2 , handle3 , seeking , practiceDays , message , approved \n"
        f' @Aarav_CP , rohan_unverified , priya_cf , Graphs , Sat ,"{long_msg}", True \n'
        " rohan_unverified , , , Anything , Daily , Only unverified , TRUE \n"
        " priya_cf , , , DP , Sun , Not approved yet , false \n"
        " aarav_cp , , , Math , Fri , Pending , \n"
    )
    parsed = parse_squads_csv(squads_csv)
    assert len(parsed) == 2
    assert parsed[0]["handles"] == ["aarav_cp", "rohan_unverified", "priya_cf"]
    assert len(parsed[0]["message"]) == 200
    assert "\n" not in parsed[0]["message"]
    assert "\t" not in parsed[0]["message"]
    assert "\x00" not in parsed[0]["message"]

    _copy_offline_configs(tmp_path)
    (tmp_path / "tests" / "fixtures").mkdir(parents=True)
    for name in ("members.sample.csv", "squads.sample.csv"):
        (tmp_path / "tests" / "fixtures" / name).write_text(
            (ROOT / "tests" / "fixtures" / name).read_text(encoding="utf-8"),
            encoding="utf-8",
        )

    payload = sync_data(
        root_dir=tmp_path,
        client=FixtureClient(ROOT / "tests" / "fixtures"),
        as_of=date(2026, 12, 18),
        use_sample=True,
        env={},
    )
    # Only squad-1 (aarav_cp, priya_cf) survives: dev_patel is not in fixture user.info, rohan_unverified is unverified, squad-4 is FALSE.
    assert [s["id"] for s in payload["squads"]] == ["squad-1"]
    assert payload["squads"][0]["handles"] == ["aarav_cp", "priya_cf"]


def test_csv_trimming_lowercase_headers_empty_and_header_only(caplog: pytest.LogCaptureFixture) -> None:
    assert parse_members_csv("") == []
    assert parse_members_csv("name,year,handle,consent\n") == []

    csv_text = (
        "\ufeff Name , YEAR , Handle , Consent \n"
        "  Yash Chauhan  ,  2nd Year  ,  YASHH7  ,  Yes \n"
        "Skipped User,1st Year,skip_me,no\n"
        "Maybe User,1st Year,maybe_me,yes please\n"
    )
    with caplog.at_level("INFO", logger="gecp.sync"):
        parsed = parse_members_csv(csv_text)

    assert parsed == [{"name": "Yash Chauhan", "year": "2nd Year", "handle": "yashh7"}]
    assert "consent='no'" in caplog.text


def test_handle_cleanup_and_duplicate_keeps_latest(caplog: pytest.LogCaptureFixture) -> None:
    assert clean_handle("https://codeforces.com/profile/YASHH7") == "yashh7"
    assert clean_handle("http://www.codeforces.com/profile/Priya_CF/?tab=1") == "priya_cf"
    assert clean_handle("  @Aarav_CP  ") == "aarav_cp"
    assert clean_handle("https://codeforces.com/profile/") == ""
    assert clean_handle("   @   ") == ""

    csv_text = (
        "name,year,handle,consent\n"
        "Yash Old,1st Year,YASHH7,yes\n"
        "Bad Row,2nd Year,https://codeforces.com/profile/,yes\n"
        "Yash Updated,2nd Year,https://codeforces.com/profile/yashh7,YES\n"
        "Priya,3rd Year,@Priya_CF ,Yes \n"
    )
    with caplog.at_level("INFO", logger="gecp.sync"):
        parsed = parse_members_csv(csv_text)

    assert parsed == [
        {"name": "Yash Updated", "year": "2nd Year", "handle": "yashh7"},
        {"name": "Priya", "year": "3rd Year", "handle": "priya_cf"},
    ]
    assert "unusable or empty handle" in caplog.text
    assert "keeping latest row" in caplog.text


def test_duplicate_handles_resolve_before_consent_filter() -> None:
    csv_text = (
        "name,year,handle,consent\n"
        # yes then no -> removed
        "Alice One,1st Year,alice_cf,yes\n"
        "Alice One,1st Year,ALICE_CF,no\n"
        # yes then blank -> removed
        "Bob Blank,2nd Year,bob_cf,yes\n"
        "Bob Blank,2nd Year,bob_cf,   \n"
        # no then yes -> kept
        "Charlie Two,2nd Year,charlie_cf,no\n"
        "Charlie Two,3rd Year,CHARLIE_CF, Yes \n"
        # yes then yes -> latest values kept
        "Dev Old,1st Year,dev_cf,yes\n"
        "Dev New,2nd Year,DEV_CF,YES\n"
        # distinct second kept handle
        "Esha Patel,4th Year,esha_cf,yes\n"
    )
    parsed = parse_members_csv(csv_text)
    assert parsed == [
        {"name": "Charlie Two", "year": "3rd Year", "handle": "charlie_cf"},
        {"name": "Dev New", "year": "2nd Year", "handle": "dev_cf"},
        {"name": "Esha Patel", "year": "4th Year", "handle": "esha_cf"},
    ]


def test_unrated_member_with_zero_submissions_is_verified_and_included(
    tmp_path: Path,
    caplog: pytest.LogCaptureFixture,
) -> None:
    _copy_offline_configs(tmp_path)
    (tmp_path / "tests" / "fixtures").mkdir(parents=True)

    class UnratedClient:
        def fetch_users_info(self, handles: list[str]):
            return (
                {
                    "yashh7": {
                        "handle": "YASHH7",
                        "organization": "GECP-ICPC",
                    }
                },
                set(),
                set(),
            )

        def fetch_user_status(self, handle: str, cutoff_ts: int):
            return []

        def fetch_user_rating(self, handle: str):
            return []

    def fake_csv_get(url: str, timeout: float = 20.0):
        class Resp:
            content = b"name,year,handle,consent\nYash Chauhan,2nd Year,YASHH7,Yes \n"
            text = content.decode("utf-8")

            def raise_for_status(self) -> None:
                return None

        return Resp()

    with caplog.at_level("INFO", logger="gecp.sync"):
        payload = sync_data(
            root_dir=tmp_path,
            client=UnratedClient(),
            as_of=date(2026, 12, 19),
            env={"MEMBERS_CSV_URL": "https://example.invalid/members.csv"},
            http_get=fake_csv_get,
        )

    assert payload["meta"] == {"syncOk": True, "failedHandles": []}
    assert len(payload["members"]) == 1
    member = payload["members"][0]
    assert member["handle"] == "yashh7"
    assert member["verified"] is True
    assert member["rating"] is None
    assert member["maxRating"] is None
    assert member["streakWeeks"] == 0
    assert member["score"] == {
        "consistency": 0.0,
        "contests": 0.0,
        "growth": 0.0,
        "mock": None,
        "total": 0.0,
    }
    assert member["weeks"] == [
        {
            "start": "2026-12-14",
            "solves": 0,
            "contests": 0,
            "upsolves": 0,
            "balloons": [],
            "skippedUnrated": 0,
            "skippedBelowFloor": 0,
        }
    ]
    assert "status=verified" in caplog.text


def test_user_info_not_found_marks_invalid_and_continues() -> None:
    clock = [0.0]

    def fake_monotonic() -> float:
        return clock[0]

    def fake_sleep(sec: float) -> None:
        clock[0] += sec

    def responder(url: str, _idx: int) -> _FakeResponse:
        if "handles=yashh7%3Bmissing_user%3Bpriya_cf" in url:
            return _FakeResponse(400, {"status": "FAILED", "comment": "handles: User with handle missing_user not found"})
        if "handles=yashh7" in url:
            return _FakeResponse(200, {"status": "OK", "result": [{"handle": "YASHH7", "organization": "GECP-ICPC"}]})
        if "handles=priya_cf" in url:
            return _FakeResponse(200, {"status": "OK", "result": [{"handle": "Priya_CF", "organization": "GECP-ICPC", "rating": 1020}]})
        return _FakeResponse(400, {"status": "FAILED", "comment": "handles: User with handle missing_user not found"})

    client = CodeforcesClient(
        session=_FakeSession(responder),
        sleep_fn=fake_sleep,
        monotonic_fn=fake_monotonic,
    )
    users, invalid, failed = client.fetch_users_info(["yashh7", "missing_user", "priya_cf"])

    assert set(users.keys()) == {"yashh7", "priya_cf"}
    assert invalid == {"missing_user"}
    assert failed == set()


def test_fixtures_sync_member_keys_match_data_sample_schema(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import scripts.sync as sync_mod

    _copy_offline_configs(tmp_path)
    (tmp_path / "public").mkdir()
    (tmp_path / "tests" / "fixtures").mkdir(parents=True)
    for fixture_file in (ROOT / "tests" / "fixtures").iterdir():
        if fixture_file.is_file():
            (tmp_path / "tests" / "fixtures" / fixture_file.name).write_text(
                fixture_file.read_text(encoding="utf-8"),
                encoding="utf-8",
            )

    monkeypatch.setattr(sync_mod, "ROOT_DIR", tmp_path)
    exit_code = sync_main(["--fixtures", str(tmp_path / "tests" / "fixtures"), "--as-of", "2026-12-18"])
    assert exit_code == 0

    generated = json.loads((tmp_path / "public" / "data.json").read_text(encoding="utf-8"))
    sample = json.loads((ROOT / "tests" / "fixtures" / "data.sample.json").read_text(encoding="utf-8"))

    assert len(generated["members"]) > 0
    expected_keys = set(sample["members"][0].keys())
    expected_week_keys = {
        "start",
        "solves",
        "contests",
        "upsolves",
        "balloons",
        "skippedUnrated",
        "skippedBelowFloor",
    }
    for sample_member in sample["members"]:
        assert set(sample_member.keys()) == expected_keys
        for week in sample_member["weeks"]:
            assert set(week.keys()) == expected_week_keys
    for generated_member in generated["members"]:
        assert set(generated_member.keys()) == expected_keys
        assert len(generated_member["weeks"]) > 0
        for week in generated_member["weeks"]:
            assert set(week.keys()) == expected_week_keys


def _write_season_early_board(tmp_path: Path, count: int, until: str) -> None:
    season_path = tmp_path / "config" / "season.json"
    cfg = json.loads(season_path.read_text(encoding="utf-8"))
    cfg["earlyBoard"] = {
        "exampleUntilMembers": 5,
        "foundingBadgeCount": count,
        "foundingBadgeUntil": until,
    }
    season_path.write_text(json.dumps(cfg, indent=2), encoding="utf-8")


def _make_csv_get(csv_text: str):
    def getter(url: str, timeout: float = 20.0):
        class Resp:
            headers = {"Content-Type": "text/csv; charset=utf-8"}
            content = csv_text.encode("utf-8")
            text = csv_text

            def raise_for_status(self) -> None:
                return None

        return Resp()

    return getter


class _StubCodeforcesClient:
    def __init__(self, users_info: dict, statuses: dict, ratings: dict) -> None:
        self._users = users_info
        self._statuses = statuses
        self._ratings = ratings

    def fetch_users_info(self, handles: list[str]):
        found = {h: self._users[h] for h in handles if h in self._users}
        return found, set(), set()

    def fetch_user_status(self, handle: str, cutoff_ts: int):
        return self._statuses.get(handle, [])

    def fetch_user_rating(self, handle: str):
        return self._ratings.get(handle, [])


def test_founding_badge_sticky_existing_holder_keeps_badge(tmp_path: Path) -> None:
    _copy_offline_configs(tmp_path)
    _write_season_early_board(tmp_path, count=1, until="2026-12-10")
    (tmp_path / "public").mkdir()
    # Existing holder verified after cutoff still keeps Founding member stickily, consuming the 1-slot cap.
    prev = {
        "members": [
            {
                "handle": "alpha_cp",
                "name": "Alpha",
                "year": "2nd Year",
                "verified": True,
                "verifiedOn": "2026-12-15",
                "rating": 1000,
                "maxRating": 1000,
                "weeks": [],
                "streakWeeks": 0,
                "badges": ["Verified", "Founding member"],
                "score": {"consistency": 0, "contests": 0, "growth": 0, "mock": 0, "total": 0},
            }
        ],
        "squads": [],
    }
    (tmp_path / "public" / "data.json").write_text(json.dumps(prev), encoding="utf-8")

    csv_text = (
        "name,year,handle,consent\n"
        "Alpha,2nd Year,alpha_cp,yes\n"
        "Beta,1st Year,beta_cp,yes\n"
    )
    client = _StubCodeforcesClient(
        users_info={
            "alpha_cp": {"handle": "alpha_cp", "organization": "GECP-ICPC", "rating": 1000},
            "beta_cp": {"handle": "beta_cp", "organization": "GECP-ICPC", "rating": 900},
        },
        statuses={"alpha_cp": [], "beta_cp": []},
        ratings={"alpha_cp": [], "beta_cp": []},
    )
    payload = sync_data(
        root_dir=tmp_path,
        client=client,
        as_of=date(2026, 12, 5),
        env={"MEMBERS_CSV_URL": "https://example.invalid/members.csv"},
        http_get=_make_csv_get(csv_text),
    )
    by_handle = {m["handle"]: m for m in payload["members"]}
    assert "Founding member" in by_handle["alpha_cp"]["badges"]
    assert "Founding member" not in by_handle["beta_cp"]["badges"]


def test_founding_badge_cutoff_date(tmp_path: Path) -> None:
    _copy_offline_configs(tmp_path)
    _write_season_early_board(tmp_path, count=15, until="2026-12-20")
    (tmp_path / "public").mkdir()

    csv_text = "name,year,handle,consent\nLate User,1st Year,late_cp,yes\n"
    client = _StubCodeforcesClient(
        users_info={"late_cp": {"handle": "late_cp", "organization": "GECP-ICPC", "rating": 900}},
        statuses={"late_cp": []},
        ratings={"late_cp": []},
    )

    on_cutoff = sync_data(
        root_dir=tmp_path,
        client=client,
        as_of=date(2026, 12, 20),
        env={"MEMBERS_CSV_URL": "https://example.invalid/members.csv"},
        http_get=_make_csv_get(csv_text),
    )
    assert "Founding member" in on_cutoff["members"][0]["badges"]

    after_cutoff = sync_data(
        root_dir=tmp_path,
        client=client,
        as_of=date(2026, 12, 21),
        env={"MEMBERS_CSV_URL": "https://example.invalid/members.csv"},
        http_get=_make_csv_get(csv_text),
    )
    assert "Founding member" not in after_cutoff["members"][0]["badges"]


def test_founding_badge_count_cap_and_ordering_within_one_run(tmp_path: Path) -> None:
    _copy_offline_configs(tmp_path)
    _write_season_early_board(tmp_path, count=2, until="2027-01-31")
    (tmp_path / "public").mkdir()

    # All three qualify on the same verifiedOn day; Timestamp picks carol (09:00) then bob (10:00) over alice (11:00).
    csv_text = (
        "Timestamp,name,year,handle,consent\n"
        "2026-12-20 11:00:00,Alice,1st Year,alice_cp,yes\n"
        "2026-12-20 09:00:00,Carol,1st Year,carol_cp,yes\n"
        "2026-12-20 10:00:00,Bob,1st Year,bob_cp,yes\n"
    )
    client = _StubCodeforcesClient(
        users_info={
            "alice_cp": {"handle": "alice_cp", "organization": "GECP-ICPC", "rating": 900},
            "carol_cp": {"handle": "carol_cp", "organization": "GECP-ICPC", "rating": 900},
            "bob_cp": {"handle": "bob_cp", "organization": "GECP-ICPC", "rating": 900},
        },
        statuses={"alice_cp": [], "carol_cp": [], "bob_cp": []},
        ratings={"alice_cp": [], "carol_cp": [], "bob_cp": []},
    )
    payload = sync_data(
        root_dir=tmp_path,
        client=client,
        as_of=date(2026, 12, 20),
        env={"MEMBERS_CSV_URL": "https://example.invalid/members.csv"},
        http_get=_make_csv_get(csv_text),
    )
    by_handle = {m["handle"]: m for m in payload["members"]}
    assert "Founding member" in by_handle["carol_cp"]["badges"]
    assert "Founding member" in by_handle["bob_cp"]["badges"]
    assert "Founding member" not in by_handle["alice_cp"]["badges"]

    # Without a Timestamp column, ties break alphabetically by handle (alice_cp, bob_cp).
    no_ts_csv = (
        "name,year,handle,consent\n"
        "Carol,1st Year,carol_cp,yes\n"
        "Bob,1st Year,bob_cp,yes\n"
        "Alice,1st Year,alice_cp,yes\n"
    )
    payload_alpha = sync_data(
        root_dir=tmp_path,
        client=client,
        as_of=date(2026, 12, 20),
        env={"MEMBERS_CSV_URL": "https://example.invalid/members.csv"},
        http_get=_make_csv_get(no_ts_csv),
    )
    by_handle_alpha = {m["handle"]: m for m in payload_alpha["members"]}
    assert "Founding member" in by_handle_alpha["alice_cp"]["badges"]
    assert "Founding member" in by_handle_alpha["bob_cp"]["badges"]
    assert "Founding member" not in by_handle_alpha["carol_cp"]["badges"]


def test_skipped_solves_counts_and_skipped_only_week_does_not_change_scores_or_streaks() -> None:
    s_start = date(2027, 1, 1)
    s_end = date(2027, 6, 30)
    as_of = date(2027, 1, 20)

    # Week 2027-01-04 active (5 solves), week 2027-01-11 skipped-only, week 2027-01-18 active (5 solves).
    quality_subs = [
        make_sub(i + 1, 6001, f"A{i}", 1200, ts_ist(2027, 1, 5, 10, i))
        for i in range(5)
    ] + [
        make_sub(20 + i, 6003, f"C{i}", 1200, ts_ist(2027, 1, 19, 10, i))
        for i in range(5)
    ]
    skipped_subs = [
        # Two unique unrated problems + duplicate AC on U0 in week 2027-01-11
        make_sub(101, 6002, "U0", None, ts_ist(2027, 1, 12, 10, 0)),
        make_sub(102, 6002, "U0", None, ts_ist(2027, 1, 12, 11, 0)),
        make_sub(103, 6002, "U1", None, ts_ist(2027, 1, 13, 10, 0)),
        # Three unique below-floor problems (floor for 1300 is 1100) + WA that must be ignored
        make_sub(104, 6002, "B0", 800, ts_ist(2027, 1, 14, 10, 0)),
        make_sub(105, 6002, "B1", 900, ts_ist(2027, 1, 15, 10, 0)),
        make_sub(106, 6002, "B2", 1000, ts_ist(2027, 1, 16, 10, 0)),
        make_sub(107, 6002, "B3", 900, ts_ist(2027, 1, 16, 12, 0), verdict="WRONG_ANSWER"),
    ]

    baseline = compute_member_metrics(
        handle="skip_tester",
        member_rating=1300,
        submissions=quality_subs,
        rating_history=[],
        season_start=s_start,
        season_end=s_end,
        exam_weeks=set(),
        mock_scores={"skip_tester": 5.0},
        scoring=SCORING_CFG,
        as_of=as_of,
    )
    with_skipped = compute_member_metrics(
        handle="skip_tester",
        member_rating=1300,
        submissions=quality_subs + skipped_subs,
        rating_history=[],
        season_start=s_start,
        season_end=s_end,
        exam_weeks=set(),
        mock_scores={"skip_tester": 5.0},
        scoring=SCORING_CFG,
        as_of=as_of,
    )

    assert len(counted_season_weeks(s_start, s_end, set(), as_of)) == 4
    assert with_skipped["streakWeeks"] == baseline["streakWeeks"] == 1
    assert with_skipped["score"] == baseline["score"]
    assert with_skipped["badges"] == baseline["badges"]

    jan11 = next(w for w in with_skipped["weeks"] if w["start"] == "2027-01-11")
    assert jan11 == {
        "start": "2027-01-11",
        "solves": 0,
        "contests": 0,
        "upsolves": 0,
        "balloons": [],
        "skippedUnrated": 2,
        "skippedBelowFloor": 3,
    }


def test_per_member_sync_log_and_no_unverified_org_or_pii(
    tmp_path: Path,
    caplog: pytest.LogCaptureFixture,
) -> None:
    _copy_offline_configs(tmp_path)
    (tmp_path / "public").mkdir()

    csv_text = (
        "name,year,handle,consent\n"
        "Secret Verified Name,2nd Year,ver_user,yes\n"
        "Secret Unverified Name,3rd Year,unver_user,yes\n"
    )
    # as_of=2027-01-20, season_start=2026-12-21, season_end=2027-06-30, recent_before=4 -> first 2026-11-23, last 2027-06-28.
    subs = [
        make_sub(1, 7001, "A", 1200, ts_ist(2027, 1, 18, 12, 0)),   # counted (rating 1200 >= floor 1100)
        make_sub(2, 7001, "B", None, ts_ist(2027, 1, 18, 13, 0)),   # skipped unrated
        make_sub(3, 7001, "C", 900, ts_ist(2027, 1, 18, 14, 0)),    # skipped below floor
        make_sub(4, 7001, "D", 1400, ts_ist(2027, 1, 18, 15, 0), verdict="WRONG_ANSWER"),  # not accepted
        make_sub(5, 7000, "X", 1400, ts_ist(2026, 11, 20, 12, 0)),  # outside week (before 2026-11-23)
        make_sub(6, 7099, "Y", 1400, ts_ist(2027, 7, 10, 12, 0)),   # outside week (after 2027-06-28)
    ]

    client = _StubCodeforcesClient(
        users_info={
            "ver_user": {"handle": "ver_user", "organization": "GECP-ICPC", "rating": 1300},
            "unver_user": {"handle": "unver_user", "organization": "PrivateOrgXYZ", "rating": 1200},
        },
        statuses={"ver_user": subs},
        ratings={"ver_user": []},
    )

    with caplog.at_level("INFO", logger="gecp.sync"):
        payload = sync_data(
            root_dir=tmp_path,
            client=client,
            as_of=date(2027, 1, 20),
            env={"MEMBERS_CSV_URL": "https://example.invalid/members.csv"},
            http_get=_make_csv_get(csv_text),
        )

    assert [m["handle"] for m in payload["members"]] == ["ver_user"]
    assert (
        "Member stats handle=ver_user accepted=5 counted=1 skipped_unrated=1 "
        "skipped_below_floor=1 skipped_outside_week=2 "
        "first_tracked_week=2026-11-23 last_tracked_week=2027-06-28"
    ) in caplog.text
    assert "Member stats handle=unver_user" not in caplog.text
    assert "Result handle=unver_user status=unverified" in caplog.text
    assert "PrivateOrgXYZ" not in caplog.text
    assert "Secret Verified Name" not in caplog.text
    assert "Secret Unverified Name" not in caplog.text
    assert "2nd Year" not in caplog.text
    assert "3rd Year" not in caplog.text


def test_club_round_virtual_dedup_window_cap_upsolve_and_no_submissions() -> None:
    s_start = date(2026, 12, 21)
    s_end = date(2027, 5, 30)
    as_of = date(2027, 1, 15)

    club_rounds = [
        {"id": 2290, "weekStart": "2026-12-21"},  # Window: Dec 21 .. Dec 30
        {"id": 2291, "weekStart": "2026-12-21"},  # Same week -> at most 1 club round per IST week
        {"id": 2292, "weekStart": "2027-01-04"},  # Window: Jan 04 .. Jan 13
        {"id": 2293, "weekStart": ""},            # Invalid weekStart -> ignored for contest credit, upsolve OK
        {"id": 2294, "weekStart": "2027-01-04"},  # Never played virtually -> PRACTICE is not an upsolve
    ]

    subs = [
        # Multiple VIRTUAL submissions in 2290 (plus non-OK) within 10-day window (Wed Dec 30 counts!) -> counted ONCE
        make_sub(1, 2290, "A", 900, ts_ist(2026, 12, 30, 23, 0), verdict="WRONG_ANSWER", participant_type="VIRTUAL"),
        make_sub(2, 2290, "B", 1000, ts_ist(2026, 12, 30, 23, 30), participant_type="VIRTUAL"),
        # Second club round 2291 played in week 2026-12-28 (same weekStart=2026-12-21? Wait: put 2291 in week 2026-12-21!)
        make_sub(3, 2291, "A", 900, ts_ist(2026, 12, 26, 20, 0), participant_type="VIRTUAL"),
        # Same contest 2292 also appears in rated history -> deduplicated by contestId (counts once, not twice)
        make_sub(4, 2292, "A", 900, ts_ist(2027, 1, 5, 20, 0), participant_type="CONTESTANT"),
        # Upsolve (PRACTICE) on 2290 and 2293 (2293 had late VIRTUAL play)
        make_sub(5, 2290, "C", 1100, ts_ist(2027, 1, 2, 12, 0), participant_type="PRACTICE"),
        make_sub(6, 2293, "A", 900, ts_ist(2027, 1, 14, 10, 0), participant_type="VIRTUAL"),
        make_sub(7, 2293, "B", 1000, ts_ist(2027, 1, 14, 15, 0), participant_type="PRACTICE"),
        # Practice on 2294 WITHOUT any VIRTUAL/CONTESTANT play -> NOT an upsolve, contest NOT counted
        make_sub(8, 2294, "A", 900, ts_ist(2027, 1, 8, 12, 0), participant_type="PRACTICE"),
    ]
    rating_history = [
        {"contestId": 2292, "ratingUpdateTimeSeconds": ts_ist(2027, 1, 5, 23, 0)},
    ]

    metrics = compute_member_metrics(
        handle="club_player",
        member_rating=900,
        submissions=subs,
        rating_history=rating_history,
        season_start=s_start,
        season_end=s_end,
        exam_weeks=set(),
        mock_scores={},
        scoring=SCORING_CFG,
        as_of=as_of,
        club_rounds=club_rounds,
    )

    by_week = {w["start"]: w for w in metrics["weeks"]}
    # Week 2026-12-21: 2291 VIRTUAL (1 club round cap holds in week 2026-12-21; 2290 VIRTUAL was on Wed Dec 30 -> week 2026-12-28!)
    assert by_week["2026-12-21"]["contests"] == 1
    assert by_week["2026-12-28"]["contests"] == 1
    # Week 2027-01-04: 2292 counted ONCE total (deduped against user.rating), 2294 PRACTICE only -> 0
    assert by_week["2027-01-04"]["contests"] == 1
    # Week 2027-01-11: 2293 had no valid weekStart -> 0 contest credit, yet PRACTICE on 2293B IS an upsolve
    assert by_week["2027-01-11"]["contests"] == 0
    assert by_week["2027-01-11"]["upsolves"] == 1
    assert by_week["2026-12-28"]["upsolves"] == 1  # 2290C solved PRACTICE on Jan 2 (in IST week 2026-12-28)
    assert by_week["2027-01-04"]["upsolves"] == 0  # 2294 had no VIRTUAL/CONTESTANT play

    # Season contests = 3 (2291 + 2290 + 2292 -> 15 * 3/10 = 4.5), season upsolves = 2 (10 * 2/20 = 1.0) -> 5.5
    assert metrics["score"]["contests"] == 5.5
    assert "Contest starter" in metrics["badges"]


def test_at_most_one_club_round_per_ist_week_and_late_play_window() -> None:
    s_start = date(2026, 12, 21)
    s_end = date(2027, 5, 30)
    as_of = date(2027, 1, 10)

    club_rounds = [
        {"id": 3001, "weekStart": "2026-12-21"},
        {"id": 3002, "weekStart": "2026-12-21"},
        {"id": 3003, "weekStart": "2026-12-21"},  # Late play on Thu Dec 31 (Day 11 > 10 days)
    ]
    subs = [
        make_sub(1, 3001, "A", 900, ts_ist(2026, 12, 25, 20, 0), participant_type="VIRTUAL"),
        make_sub(2, 3002, "A", 900, ts_ist(2026, 12, 27, 20, 0), participant_type="VIRTUAL"),
        # Thu 2026-12-31 is outside 10-day window [2026-12-21..2026-12-30] -> no contest credit, but upsolve eligible!
        make_sub(3, 3003, "A", 900, ts_ist(2026, 12, 31, 10, 0), participant_type="VIRTUAL"),
        make_sub(4, 3003, "B", 1000, ts_ist(2027, 1, 1, 10, 0), participant_type="PRACTICE"),
    ]
    metrics = compute_member_metrics(
        handle="week_cap",
        member_rating=900,
        submissions=subs,
        rating_history=[],
        season_start=s_start,
        season_end=s_end,
        exam_weeks=set(),
        mock_scores={},
        scoring=SCORING_CFG,
        as_of=as_of,
        club_rounds=club_rounds,
    )
    by_week = {w["start"]: w for w in metrics["weeks"]}
    assert by_week["2026-12-21"]["contests"] == 1
    assert by_week["2026-12-28"]["contests"] == 0
    assert by_week["2026-12-28"]["upsolves"] == 1
    assert metrics["score"]["contests"] == round(15 * (1 / 10) + 10 * (1 / 20), 2)


def test_club_rounds_seen_registry_append_only_union_and_contests_json_validation(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    import scripts.sync as sync_mod

    _copy_offline_configs(tmp_path)
    (tmp_path / "public").mkdir()

    # Seed append-only seen registry with historical round 2100.
    seen_path = tmp_path / "config" / "club-rounds-seen.json"
    seen_path.write_text(
        json.dumps([{"id": 2100, "weekStart": "2026-12-14"}]),
        encoding="utf-8",
    )

    # public/contests.json has valid thisWeek (2290), valid pastContests (2295), and invalid entries ignored.
    contests_path = tmp_path / "public" / "contests.json"
    contests_path.write_text(
        json.dumps(
            {
                "thisWeek": {
                    "name": "Club Round",
                    "url": "https://codeforces.com/contest/2290",
                    "weekStart": "2026-12-21",
                },
                "pastContests": [
                    {"id": "x", "title": "Bad URL", "url": "https://example.com/contest/9999", "weekStart": "2026-12-14"},
                    {"id": "y", "title": "Gym", "url": "https://codeforces.com/gym/104000", "weekStart": "2026-12-14"},
                    {"id": "z", "title": "Past CF", "contestUrl": "https://codeforces.com/contest/2295", "weekStart": "2026-12-14"},
                ],
            }
        ),
        encoding="utf-8",
    )

    csv_text = "name,year,handle,consent\nAarav,2nd Year,aarav_cp,yes\n"
    subs = [
        # Played historical round 2100 (remembered from club-rounds-seen.json even though absent from contests.json)
        make_sub(1, 2100, "A", 1200, ts_ist(2026, 12, 16, 20, 0), participant_type="VIRTUAL"),
        # Played 2290 from thisWeek
        make_sub(2, 2290, "A", 1200, ts_ist(2026, 12, 26, 20, 0), participant_type="VIRTUAL"),
    ]
    client = _StubCodeforcesClient(
        users_info={"aarav_cp": {"handle": "aarav_cp", "organization": "GECP-ICPC", "rating": 1300}},
        statuses={"aarav_cp": subs},
        ratings={"aarav_cp": []},
    )

    payload = sync_data(
        root_dir=tmp_path,
        client=client,
        as_of=date(2026, 12, 27),
        env={"MEMBERS_CSV_URL": "https://example.invalid/members.csv"},
        http_get=_make_csv_get(csv_text),
    )

    # New entries 2290 and 2295 appended while 2100 is preserved.
    updated_seen = json.loads(seen_path.read_text(encoding="utf-8"))
    assert updated_seen == [
        {"id": 2100, "weekStart": "2026-12-14"},
        {"id": 2290, "weekStart": "2026-12-21"},
        {"id": 2295, "weekStart": "2026-12-14"},
    ]
    by_week = {w["start"]: w for w in payload["members"][0]["weeks"]}
    assert by_week["2026-12-14"]["contests"] == 1
    assert by_week["2026-12-21"]["contests"] == 1

    # Write good public/data.json, then verify abort + preservation on missing/invalid/wrong-shape contests.json.
    data_path = tmp_path / "public" / "data.json"
    good_data_text = json.dumps(payload)
    data_path.write_text(good_data_text, encoding="utf-8")

    monkeypatch.setattr(sync_mod, "ROOT_DIR", tmp_path)

    # 1) Invalid JSON
    contests_path.write_text("{not valid json", encoding="utf-8")
    with caplog.at_level("ERROR", logger="gecp.sync"):
        assert sync_main([]) == 1
    assert "public/contests.json is invalid JSON" in caplog.text
    assert data_path.read_text(encoding="utf-8") == good_data_text

    # 2) Wrong shape (array instead of dict)
    caplog.clear()
    contests_path.write_text("[]", encoding="utf-8")
    with caplog.at_level("ERROR", logger="gecp.sync"):
        assert sync_main([]) == 1
    assert "public/contests.json has invalid shape" in caplog.text
    assert data_path.read_text(encoding="utf-8") == good_data_text

    # 3) Missing file while club-rounds-seen.json has entries -> abort non-zero
    caplog.clear()
    contests_path.unlink()
    with caplog.at_level("ERROR", logger="gecp.sync"):
        assert sync_main([]) == 1
    assert "public/contests.json is missing" in caplog.text
    assert data_path.read_text(encoding="utf-8") == good_data_text


def test_data_contract_key_set_unchanged_with_club_rounds(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import scripts.sync as sync_mod

    _copy_offline_configs(tmp_path)
    (tmp_path / "public").mkdir()
    (tmp_path / "public" / "contests.json").write_text(
        (ROOT / "public" / "contests.json").read_text(encoding="utf-8"),
        encoding="utf-8",
    )
    (tmp_path / "tests" / "fixtures").mkdir(parents=True)
    for fixture_file in (ROOT / "tests" / "fixtures").iterdir():
        if fixture_file.is_file():
            (tmp_path / "tests" / "fixtures" / fixture_file.name).write_text(
                fixture_file.read_text(encoding="utf-8"),
                encoding="utf-8",
            )

    monkeypatch.setattr(sync_mod, "ROOT_DIR", tmp_path)
    assert sync_main(["--fixtures", str(tmp_path / "tests" / "fixtures"), "--as-of", "2026-12-22"]) == 0

    generated = json.loads((tmp_path / "public" / "data.json").read_text(encoding="utf-8"))
    sample = json.loads((ROOT / "tests" / "fixtures" / "data.sample.json").read_text(encoding="utf-8"))

    assert set(generated.keys()) == set(sample.keys())
    assert set(generated["season"].keys()) == set(sample["season"].keys())
    assert set(generated["meta"].keys()) == set(sample["meta"].keys())
    assert set(generated["members"][0].keys()) == set(sample["members"][0].keys())
    assert set(generated["members"][0]["score"].keys()) == set(sample["members"][0]["score"].keys())
    assert set(generated["members"][0]["weeks"][0].keys()) == set(sample["members"][0]["weeks"][0].keys())


def test_club_rounds_seen_updates_weekstart_in_place_and_skips_empty_weekstart(tmp_path: Path) -> None:
    _copy_offline_configs(tmp_path)
    (tmp_path / "public").mkdir()

    seen_path = tmp_path / "config" / "club-rounds-seen.json"
    seen_path.write_text(
        json.dumps(
            [
                {"id": 2100, "weekStart": "2026-12-14"},
                {"id": 2200, "weekStart": "2026-12-21"},
            ]
        ),
        encoding="utf-8",
    )

    # contests.json has:
    # - id 2100 with a newer valid weekStart (must update index 0 in place, never duplicate)
    # - id 2300 with empty weekStart (must NEVER be written to club-rounds-seen.json, yet still works for upsolve)
    # - id 2400 with invalid weekStart (must NEVER be written to club-rounds-seen.json)
    contests_path = tmp_path / "public" / "contests.json"
    contests_path.write_text(
        json.dumps(
            {
                "thisWeek": {
                    "name": "Moved round",
                    "url": "https://codeforces.com/contest/2100",
                    "weekStart": "2026-12-28",
                },
                "pastContests": [
                    {
                        "id": "undated",
                        "title": "No weekStart",
                        "url": "https://codeforces.com/contest/2300",
                        "weekStart": "",
                    },
                    {
                        "id": "bad-ws",
                        "title": "Invalid weekStart",
                        "url": "https://codeforces.com/contest/2400",
                        "weekStart": "not-a-date",
                    },
                ],
            }
        ),
        encoding="utf-8",
    )

    csv_text = "name,year,handle,consent\nAarav,2nd Year,aarav_cp,yes\n"
    subs = [
        # 2100 played on 2026-12-30 (inside updated window 2026-12-28..2027-01-06, outside old 2026-12-14..2026-12-23)
        make_sub(1, 2100, "A", 1200, ts_ist(2026, 12, 30, 20, 0), participant_type="VIRTUAL"),
        # 2300 had empty weekStart: VIRTUAL + PRACTICE gives 0 contest credit, 1 upsolve
        make_sub(2, 2300, "A", 1200, ts_ist(2026, 12, 31, 10, 0), participant_type="VIRTUAL"),
        make_sub(3, 2300, "B", 1300, ts_ist(2026, 12, 31, 12, 0), participant_type="PRACTICE"),
    ]
    client = _StubCodeforcesClient(
        users_info={"aarav_cp": {"handle": "aarav_cp", "organization": "GECP-ICPC", "rating": 1300}},
        statuses={"aarav_cp": subs},
        ratings={"aarav_cp": []},
    )

    payload = sync_data(
        root_dir=tmp_path,
        client=client,
        as_of=date(2027, 1, 2),
        env={"MEMBERS_CSV_URL": "https://example.invalid/members.csv"},
        http_get=_make_csv_get(csv_text),
    )

    updated_seen = json.loads(seen_path.read_text(encoding="utf-8"))
    assert updated_seen == [
        {"id": 2100, "weekStart": "2026-12-28"},
        {"id": 2200, "weekStart": "2026-12-21"},
    ]
    assert all(entry.get("weekStart") for entry in updated_seen)

    by_week = {w["start"]: w for w in payload["members"][0]["weeks"]}
    assert by_week["2026-12-28"]["contests"] == 1
    assert by_week["2026-12-28"]["upsolves"] == 1


def test_partial_credit_consistency_values_and_exam_exclusion() -> None:
    s_start = date(2027, 1, 4)
    s_end = date(2027, 6, 30)
    exam_weeks = {date(2027, 1, 18)}  # Excluded week

    def run_single_week(solves_count: int, with_contest: bool = False) -> float:
        subs = [
            make_sub(i + 1, 8000, f"P{i}", 900, ts_ist(2027, 1, 5, 10, i))
            for i in range(solves_count)
        ]
        ratings = (
            [{"contestId": 8100, "ratingUpdateTimeSeconds": ts_ist(2027, 1, 5, 20, 0)}]
            if with_contest
            else []
        )
        m = compute_member_metrics(
            handle="partial_user",
            member_rating=1000,
            submissions=subs,
            rating_history=ratings,
            season_start=s_start,
            season_end=s_end,
            exam_weeks=set(),
            mock_scores={},
            scoring=SCORING_CFG,
            as_of=date(2027, 1, 12),
        )
        return m["score"]["consistency"]

    assert run_single_week(0, False) == 0.0
    assert run_single_week(2, False) == 16.0       # 40 * (2/5) = 16.0
    assert run_single_week(5, False) == 40.0       # 40 * (5/5) = 40.0
    assert run_single_week(10, False) == 40.0      # capped at 1.0
    assert run_single_week(0, True) == 16.0        # contest only -> 2/5 = 0.4 -> 16.0
    assert run_single_week(3, True) == 40.0        # 3 + 2 = 5 -> credit 1.0 -> 40.0

    # Exam week does NOT reduce consistency across completed weeks.
    exam_subs = [
        make_sub(1, 8001, "A", 900, ts_ist(2027, 1, 5, 10, 0)),
        make_sub(2, 8001, "B", 900, ts_ist(2027, 1, 5, 10, 1)),
    ]
    # Completed weeks: 2027-01-04 (credit 0.4), 2027-01-11 (credit 0.0), 2027-01-18 (exam excluded)
    # Current week 2027-01-25 has credit 0.0 -> excluded -> denominator = 2 -> 40 * 0.4 / 2 = 8.0
    exam_m = compute_member_metrics(
        handle="exam_user",
        member_rating=1000,
        submissions=exam_subs,
        rating_history=[],
        season_start=s_start,
        season_end=s_end,
        exam_weeks=exam_weeks,
        mock_scores={},
        scoring=SCORING_CFG,
        as_of=date(2027, 1, 25),
    )
    assert exam_m["score"]["consistency"] == 8.0


def test_consistency_current_in_progress_week_denominator_rule() -> None:
    s_start = date(2027, 1, 4)
    s_end = date(2027, 6, 30)

    # Week 1 only, in progress (as_of=2027-01-06): 0 credit -> denominator=0 -> consistency=0.0
    m0 = compute_member_metrics(
        handle="w1_zero",
        member_rating=1000,
        submissions=[],
        rating_history=[],
        season_start=s_start,
        season_end=s_end,
        exam_weeks=set(),
        mock_scores={},
        scoring=SCORING_CFG,
        as_of=date(2027, 1, 6),
    )
    assert m0["score"]["consistency"] == 0.0

    # Week 1 completed with 5 solves (credit 1.0); Week 2 in progress (as_of=2027-01-12) with 0 credit:
    # Current week excluded from denominator -> denominator=1 -> consistency=40.0
    subs_w1 = [make_sub(i + 1, 8200, f"A{i}", 900, ts_ist(2027, 1, 5, 12, i)) for i in range(5)]
    m_w2_zero = compute_member_metrics(
        handle="w2_zero",
        member_rating=1000,
        submissions=subs_w1,
        rating_history=[],
        season_start=s_start,
        season_end=s_end,
        exam_weeks=set(),
        mock_scores={},
        scoring=SCORING_CFG,
        as_of=date(2027, 1, 12),
    )
    assert m_w2_zero["score"]["consistency"] == 40.0

    # Once member scores 1 solve in Week 2 (credit 0.2 > 0), Week 2 enters denominator:
    # (1.0 + 0.2) / 2 = 0.6 => 40 * 0.6 = 24.0
    subs_w2_one = subs_w1 + [make_sub(99, 8201, "B0", 900, ts_ist(2027, 1, 12, 12, 0))]
    m_w2_one = compute_member_metrics(
        handle="w2_one",
        member_rating=1000,
        submissions=subs_w2_one,
        rating_history=[],
        season_start=s_start,
        season_end=s_end,
        exam_weeks=set(),
        mock_scores={},
        scoring=SCORING_CFG,
        as_of=date(2027, 1, 12),
    )
    assert m_w2_one["score"]["consistency"] == 24.0


def test_growth_relative_to_member_first_vs_latest_solves() -> None:
    s_start = date(2027, 1, 4)
    s_end = date(2027, 6, 30)

    def run_growth(ratings_list: list[int]) -> dict[str, Any]:
        subs = [
            make_sub(i + 1, 8300 + i // 10, f"P{i % 10}", r, ts_ist(2027, 1, 5 + i, 12, 0))
            for i, r in enumerate(ratings_list)
        ]
        return compute_member_metrics(
            handle="growth_user",
            member_rating=900,
            submissions=subs,
            rating_history=[],
            season_start=s_start,
            season_end=s_end,
            exam_weeks=set(),
            mock_scores={},
            scoring=SCORING_CFG,
            as_of=date(2027, 2, 1),
        )

    # 15 solves (< 16) -> 0.0
    assert run_growth([800] * 8 + [1200] * 7)["score"]["growth"] == 0.0
    # Exactly 16 solves: first 8 = 900, latest 8 = 1100 -> delta = 200 -> 10.0
    assert run_growth([900] * 8 + [1100] * 8)["score"]["growth"] == 10.0
    # Large gain (+600) capped at 20.0
    assert run_growth([800] * 8 + [1400] * 8)["score"]["growth"] == 20.0
    # Negative gain (-300) clamped to 0.0
    assert run_growth([1200] * 8 + [900] * 8)["score"]["growth"] == 0.0


def test_streaks_keep_old_active_week_rule_and_absent_mock_is_none() -> None:
    s_start = date(2027, 1, 4)
    s_end = date(2027, 6, 30)
    # 3 solves gives partial consistency (24.0) but is NOT an active week for streakWeeks (needs 5 solves or 1 contest).
    subs = [make_sub(i + 1, 8400, f"P{i}", 900, ts_ist(2027, 1, 5, 12, i)) for i in range(3)]
    m = compute_member_metrics(
        handle="no_mock",
        member_rating=1000,
        submissions=subs,
        rating_history=[],
        season_start=s_start,
        season_end=s_end,
        exam_weeks=set(),
        mock_scores={"other_user": 12.0},
        scoring=SCORING_CFG,
        as_of=date(2027, 1, 6),
    )
    assert m["streakWeeks"] == 0
    assert m["score"]["consistency"] == 24.0
    assert m["score"]["mock"] is None
    assert m["score"]["total"] == 24.0
