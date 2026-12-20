"""Data sync engine for the GECP ICPC cohort portal."""

from __future__ import annotations

import argparse
import csv
from datetime import date, datetime, timezone
import io
import json
import logging
import os
from pathlib import Path
import re
import sys
import time
from typing import Any, Callable, Mapping
from urllib.parse import urlencode

import requests

logger = logging.getLogger("gecp.sync")

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from scripts.scoring import (
    IST,
    compute_member_metrics,
    counted_season_weeks,
    parse_ist_date,
    submission_cutoff_ts,
)

CF_API_BASE = "https://codeforces.com/api"
MIN_REQUEST_INTERVAL_SEC = 2.1
MAX_RETRIES = 3
RETRY_BACKOFF_BASE_SEC = 2.5
STATUS_PAGE_SIZE = 100


class SyncAbortError(Exception):
    """Raised when sync must exit non-zero while preserving existing public/data.json."""


class CodeforcesError(Exception):
    """Raised when Codeforces returns an API or HTTP error."""

    def __init__(self, message: str, *, retryable: bool = False, invalid_handle: bool = False) -> None:
        super().__init__(message)
        self.retryable = retryable
        self.invalid_handle = invalid_handle


class CodeforcesClient:
    """Rate-limited Codeforces API client with retry and backoff."""

    def __init__(
        self,
        *,
        session: requests.Session | None = None,
        min_interval: float = MIN_REQUEST_INTERVAL_SEC,
        sleep_fn: Callable[[float], None] = time.sleep,
        monotonic_fn: Callable[[], float] = time.monotonic,
        max_retries: int = MAX_RETRIES,
        backoff_base: float = RETRY_BACKOFF_BASE_SEC,
        timeout: float = 20.0,
    ) -> None:
        self.session = session or requests.Session()
        self.min_interval = min_interval
        self.sleep_fn = sleep_fn
        self.monotonic_fn = monotonic_fn
        self.max_retries = max_retries
        self.backoff_base = backoff_base
        self.timeout = timeout
        self._last_call: float | None = None

    def _wait_rate_limit(self) -> None:
        if self._last_call is not None:
            elapsed = self.monotonic_fn() - self._last_call
            remaining = self.min_interval - elapsed
            if remaining > 0:
                self.sleep_fn(remaining)

    def _request(self, method: str, params: dict[str, Any]) -> Any:
        url = f"{CF_API_BASE}/{method}?{urlencode(params)}"
        last_exc: Exception | None = None

        for attempt in range(self.max_retries + 1):
            self._wait_rate_limit()
            self._last_call = self.monotonic_fn()
            try:
                resp = self.session.get(url, timeout=self.timeout)
            except requests.RequestException as exc:
                last_exc = CodeforcesError(f"Network error calling {method}: {exc}", retryable=True)
                if attempt < self.max_retries:
                    delay = max(self.min_interval, self.backoff_base * (2**attempt))
                    self.sleep_fn(delay)
                    continue
                raise last_exc from exc

            if resp.status_code in (429, 503):
                last_exc = CodeforcesError(
                    f"HTTP {resp.status_code} from Codeforces {method}",
                    retryable=True,
                )
                if attempt < self.max_retries:
                    delay = max(self.min_interval, self.backoff_base * (2**attempt))
                    self.sleep_fn(delay)
                    continue
                raise last_exc

            try:
                payload = resp.json()
            except ValueError as exc:
                raise CodeforcesError(
                    f"Invalid JSON from Codeforces {method} (HTTP {resp.status_code})",
                    retryable=resp.status_code >= 500,
                ) from exc

            if payload.get("status") == "OK":
                return payload.get("result")

            comment = str(payload.get("comment") or f"HTTP {resp.status_code}")
            comment_lower = comment.lower()
            is_call_limit = "call limit" in comment_lower
            is_not_found = "not found" in comment_lower or resp.status_code == 400

            if is_call_limit or resp.status_code >= 500:
                last_exc = CodeforcesError(f"{method} failed: {comment}", retryable=True)
                if attempt < self.max_retries:
                    delay = max(self.min_interval, self.backoff_base * (2**attempt))
                    self.sleep_fn(delay)
                    continue
                raise last_exc

            raise CodeforcesError(
                f"{method} failed: {comment}",
                retryable=False,
                invalid_handle=is_not_found,
            )

        assert last_exc is not None
        raise last_exc

    def fetch_users_info(self, handles: list[str]) -> tuple[dict[str, dict[str, Any]], set[str], set[str]]:
        """
        Batch-fetch user.info; if batch fails, retry handles individually.

        Returns:
            (users_by_lower_handle, invalid_handles, failed_handles)
        """
        if not handles:
            return {}, set(), set()

        users: dict[str, dict[str, Any]] = {}
        invalid: set[str] = set()
        failed: set[str] = set()

        logger.info("Querying Codeforces user.info for %d handle(s): %s", len(handles), ", ".join(handles))
        try:
            result = self._request("user.info", {"handles": ";".join(handles)})
            for user in result or []:
                h = str(user.get("handle", "")).strip().lower()
                if h:
                    users[h] = user
                    logger.info("user.info handle=%s organization=%r", h, str(user.get("organization") or "").strip())
            for handle in handles:
                key = handle.strip().lower()
                if key not in users:
                    invalid.add(key)
                    logger.warning("Handle %s: invalid (missing from user.info response)", key)
            return users, invalid, failed
        except CodeforcesError as batch_exc:
            logger.warning("Batched user.info failed (%s); retrying handles individually", batch_exc)
            # Batch call failed (e.g., one bad handle or transient error); retry individually.
            for handle in handles:
                key = handle.strip().lower()
                try:
                    result = self._request("user.info", {"handles": key})
                    returned_any = False
                    for user in result or []:
                        h = str(user.get("handle", "")).strip().lower()
                        if h:
                            users[h] = user
                            returned_any = True
                            logger.info("user.info handle=%s organization=%r", h, str(user.get("organization") or "").strip())
                    if not returned_any:
                        invalid.add(key)
                        logger.warning("Handle %s: invalid (empty user.info response)", key)
                except CodeforcesError as exc:
                    if exc.invalid_handle:
                        invalid.add(key)
                        logger.warning("Handle %s: invalid (%s)", key, exc)
                    else:
                        failed.add(key)
                        logger.error("Handle %s: failed (%s)", key, exc)
            return users, invalid, failed

    def fetch_user_status(
        self,
        handle: str,
        cutoff_ts: int,
        *,
        page_size: int = STATUS_PAGE_SIZE,
    ) -> list[dict[str, Any]]:
        """Fetch recent submissions for handle, stopping once older than cutoff_ts."""
        collected: list[dict[str, Any]] = []
        start_idx = 1

        while True:
            page = self._request(
                "user.status",
                {"handle": handle, "from": start_idx, "count": page_size},
            )
            if not page:
                break

            reached_cutoff = False
            for sub in page:
                ts = int(sub.get("creationTimeSeconds", 0))
                if ts < cutoff_ts:
                    reached_cutoff = True
                else:
                    collected.append(sub)

            if reached_cutoff or len(page) < page_size:
                break
            start_idx += len(page)

        return collected

    def fetch_user_rating(self, handle: str) -> list[dict[str, Any]]:
        """Fetch contest rating history for handle."""
        result = self._request("user.rating", {"handle": handle})
        return list(result or [])


class FixtureClient:
    """Offline fixture-backed client mirroring CodeforcesClient for local sample runs/tests."""

    def __init__(self, fixtures_dir: Path) -> None:
        self.fixtures_dir = fixtures_dir

    def fetch_users_info(self, handles: list[str]) -> tuple[dict[str, dict[str, Any]], set[str], set[str]]:
        info_path = self.fixtures_dir / "cf_user_info.json"
        payload = json.loads(info_path.read_text(encoding="utf-8"))
        wanted = {h.strip().lower() for h in handles}
        users: dict[str, dict[str, Any]] = {}
        for user in payload.get("result", []):
            key = str(user.get("handle", "")).strip().lower()
            if key in wanted:
                users[key] = user
        invalid = wanted - set(users.keys())
        return users, invalid, set()

    def fetch_user_status(self, handle: str, cutoff_ts: int) -> list[dict[str, Any]]:
        path = self.fixtures_dir / f"cf_user_status_{handle.lower()}.json"
        if not path.exists():
            return []
        payload = json.loads(path.read_text(encoding="utf-8"))
        return [
            sub
            for sub in payload.get("result", [])
            if int(sub.get("creationTimeSeconds", 0)) >= cutoff_ts
        ]

    def fetch_user_rating(self, handle: str) -> list[dict[str, Any]]:
        path = self.fixtures_dir / f"cf_user_rating_{handle.lower()}.json"
        if not path.exists():
            return []
        payload = json.loads(path.read_text(encoding="utf-8"))
        return list(payload.get("result", []))


def load_json(path: Path) -> Any:
    """Read and parse a UTF-8 JSON file."""
    return json.loads(path.read_text(encoding="utf-8"))


_PROFILE_URL_RE = re.compile(r"codeforces\.com/profile/([^/?#\s]+)", re.IGNORECASE)


def clean_handle(raw: str) -> str:
    """Extract handle from Codeforces profile URLs, strip @ and spaces, and lowercase."""
    value = raw.strip()
    if not value:
        return ""
    match = _PROFILE_URL_RE.search(value)
    if match:
        value = match.group(1)
    elif "codeforces.com" in value.lower():
        return ""
    value = re.sub(r"[\s@]+", "", value).lower()
    if not value or "/" in value or ":" in value:
        return ""
    return value


def parse_members_csv(csv_text: str) -> list[dict[str, str]]:
    """Parse member CSV rows: keep latest duplicate per handle, then filter by consent == yes."""
    cleaned_text = csv_text.lstrip("\ufeff")
    if not cleaned_text.strip():
        logger.info("CSV rows read: 0; kept after consent filter: 0")
        return []

    reader = csv.DictReader(io.StringIO(cleaned_text))
    latest_by_handle: dict[str, tuple[int, dict[str, str], str]] = {}
    total_rows = 0

    for row_num, raw_row in enumerate(reader, start=1):
        row = {
            (k or "").lstrip("\ufeff").strip().lower(): (v or "").strip()
            for k, v in raw_row.items()
            if k is not None
        }
        if not any(row.values()):
            continue
        total_rows += 1

        handle = clean_handle(row.get("handle", ""))
        if not handle:
            logger.info("Skipping CSV row %d: unusable or empty handle", row_num)
            continue

        consent = row.get("consent", "").strip().lower()
        if handle in latest_by_handle:
            logger.info("Duplicate CSV handle %s at row %d: keeping latest row", handle, row_num)
            del latest_by_handle[handle]

        latest_by_handle[handle] = (
            row_num,
            {
                "name": row.get("name", "").strip(),
                "year": row.get("year", "").strip(),
                "handle": handle,
            },
            consent,
        )

    kept: list[dict[str, str]] = []
    for handle, (row_num, entry, consent) in latest_by_handle.items():
        if consent != "yes":
            logger.info(
                "Skipping CSV handle %s (latest row %d): consent=%r is not 'yes'",
                handle,
                row_num,
                consent,
            )
            continue
        kept.append(entry)

    logger.info(
        "CSV rows read: %d; unique handles: %d; kept after consent filter: %d",
        total_rows,
        len(latest_by_handle),
        len(kept),
    )
    return kept


def sanitize_plain_text(raw: str, max_len: int = 200) -> str:
    """Strip control characters and cap plain text length."""
    no_breaks = re.sub(r"[\r\n\t]+", " ", raw)
    cleaned = re.sub(r"[\x00-\x1f\x7f]", "", no_breaks).strip()
    if len(cleaned) > max_len:
        return cleaned[:max_len].rstrip()
    return cleaned


def parse_squads_csv(csv_text: str) -> list[dict[str, Any]]:
    """Parse squads CSV rows, keeping only approved == TRUE (case-insensitive)."""
    cleaned_text = csv_text.lstrip("\ufeff")
    if not cleaned_text.strip():
        logger.info("Squads CSV rows read: 0; approved: 0")
        return []

    reader = csv.DictReader(io.StringIO(cleaned_text))
    squads: list[dict[str, Any]] = []
    total_rows = 0

    for row_num, raw_row in enumerate(reader, start=1):
        row = {
            (k or "").lstrip("\ufeff").strip().lower(): (v or "").strip()
            for k, v in raw_row.items()
            if k is not None
        }
        if not any(row.values()):
            continue
        total_rows += 1

        approved = row.get("approved", "").strip().lower()
        if approved != "true":
            logger.info("Skipping squads CSV row %d: approved=%r is not 'true'", row_num, approved)
            continue

        handles: list[str] = []
        for col in ("handle1", "handle2", "handle3"):
            cleaned = clean_handle(row.get(col, ""))
            if cleaned and cleaned not in handles:
                handles.append(cleaned)

        squads.append(
            {
                "id": f"squad-{row_num}",
                "handles": handles,
                "seeking": sanitize_plain_text(row.get("seeking", ""), 120),
                "message": sanitize_plain_text(row.get("message", ""), 200),
                "practiceDays": sanitize_plain_text(row.get("practicedays", ""), 120),
            }
        )

    logger.info("Squads CSV rows read: %d; approved: %d", total_rows, len(squads))
    return squads


def _fetch_csv_text(
    url: str,
    label: str,
    *,
    http_get: Callable[..., requests.Response] = requests.get,
) -> str:
    """Fetch a published CSV URL safely without ever including the URL in logs or errors."""
    try:
        resp = http_get(url, timeout=20.0)
        resp.raise_for_status()
    except requests.HTTPError as exc:
        status = exc.response.status_code if exc.response is not None else "unknown"
        raise SyncAbortError(
            f"Failed to fetch {label} CSV (HTTP {status}); keeping existing data.json."
        ) from None
    except requests.RequestException as exc:
        raise SyncAbortError(
            f"Network error fetching {label} CSV ({type(exc).__name__}); keeping existing data.json."
        ) from None

    content = getattr(resp, "content", None)
    if isinstance(content, (bytes, bytearray)) and content:
        return bytes(content).decode("utf-8-sig", errors="replace")
    return str(resp.text)


def load_members_csv(
    csv_url: str,
    sample_csv_path: Path,
    *,
    use_sample: bool = False,
    http_get: Callable[..., requests.Response] = requests.get,
) -> list[dict[str, str]]:
    """Load consented members from csv_url, or from sample_csv_path when use_sample is True."""
    url = csv_url.strip()
    if not url:
        if not use_sample:
            return []
        return parse_members_csv(sample_csv_path.read_text(encoding="utf-8-sig"))

    text = _fetch_csv_text(url, "members", http_get=http_get)
    return parse_members_csv(text)


def load_squads_csv(
    csv_url: str,
    sample_csv_path: Path,
    *,
    use_sample: bool = False,
    http_get: Callable[..., requests.Response] = requests.get,
) -> list[dict[str, Any]]:
    """Load approved squads from csv_url, or from sample_csv_path when use_sample is True."""
    url = csv_url.strip()
    if not url:
        if not use_sample or not sample_csv_path.exists():
            return []
        return parse_squads_csv(sample_csv_path.read_text(encoding="utf-8-sig"))

    text = _fetch_csv_text(url, "squads", http_get=http_get)
    return parse_squads_csv(text)


def load_exam_weeks(path: Path) -> set[date]:
    """Load excluded exam week Monday dates from config/exam-weeks.json."""
    raw = load_json(path)
    items = raw.get("excludedWeeks", []) if isinstance(raw, dict) else raw
    return {parse_ist_date(item) for item in items}


def load_mock_scores(path: Path) -> dict[str, float]:
    """Load manual mock-chemistry scores keyed by lowercased handle."""
    raw = load_json(path)
    return {str(k).strip().lower(): float(v) for k, v in raw.items()}


def sync_data(
    *,
    root_dir: Path = ROOT_DIR,
    client: Any | None = None,
    as_of: date | None = None,
    now_utc: datetime | None = None,
    use_sample: bool = False,
    env: Mapping[str, str] | None = None,
    http_get: Callable[..., requests.Response] = requests.get,
) -> dict[str, Any]:
    """Run one full sync pass and return the data.json payload."""
    config_dir = root_dir / "config"
    season_cfg = load_json(config_dir / "season.json")
    scoring_cfg = load_json(config_dir / "scoring.json")
    exam_weeks = load_exam_weeks(config_dir / "exam-weeks.json")
    mock_scores = load_mock_scores(config_dir / "mock.json")

    current_utc = now_utc or datetime.now(timezone.utc)
    today_ist = as_of or current_utc.astimezone(IST).date()

    season_start = parse_ist_date(season_cfg["start"])
    season_end = parse_ist_date(season_cfg["end"])
    weeks_counted = len(counted_season_weeks(season_start, season_end, exam_weeks, today_ist))

    data_path = root_dir / "public" / "data.json"
    prev_data: dict[str, Any] = {}
    if data_path.exists():
        try:
            prev_data = load_json(data_path)
        except ValueError:
            prev_data = {}

    prev_members: dict[str, dict[str, Any]] = {
        str(m.get("handle", "")).strip().lower(): m
        for m in prev_data.get("members", [])
        if m.get("handle")
    }

    env_map = env if env is not None else os.environ
    members_csv_url = str(env_map.get("MEMBERS_CSV_URL", "")).strip()
    squads_csv_url = str(env_map.get("SQUADS_CSV_URL", "")).strip()

    if not members_csv_url and not use_sample:
        if prev_members:
            logger.warning(
                "MEMBERS_CSV_URL is empty and public/data.json already has %d member(s); keeping existing file.",
                len(prev_members),
            )
            raise SyncAbortError("MEMBERS_CSV_URL is empty while existing members are present.")
        return {
            "generatedAt": current_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "season": {
                "start": season_start.isoformat(),
                "end": season_end.isoformat(),
                "weeksCounted": weeks_counted,
            },
            "members": [],
            "squads": [],
            "meta": {
                "syncOk": True,
                "failedHandles": [],
            },
        }

    sample_members_csv = root_dir / "tests" / "fixtures" / "members.sample.csv"
    roster = load_members_csv(
        members_csv_url,
        sample_members_csv,
        use_sample=use_sample,
        http_get=http_get,
    )

    sample_squads_csv = root_dir / "tests" / "fixtures" / "squads.sample.csv"
    raw_squads = load_squads_csv(
        squads_csv_url,
        sample_squads_csv,
        use_sample=use_sample,
        http_get=http_get,
    )

    cf_client = client or CodeforcesClient()
    handles = [m["handle"] for m in roster]
    users_info, invalid_handles, info_failed_handles = cf_client.fetch_users_info(handles)

    failed_handles: list[str] = sorted(invalid_handles | info_failed_handles)
    verification_org = str(scoring_cfg.get("verificationOrganization", "GECP-ICPC")).strip()
    recent_before = int(scoring_cfg.get("recentWeeksBeforeSeason", 4))
    cutoff_ts = submission_cutoff_ts(season_start, today_ist, recent_before)

    members_out: list[dict[str, Any]] = []
    for entry in roster:
        handle = entry["handle"]
        prev_member = prev_members.get(handle)
        was_verified = bool(prev_member and prev_member.get("verified") is True)
        info = users_info.get(handle)

        # If handle is invalid or user.info transiently failed: preserve prior verified member if present.
        if handle in invalid_handles:
            logger.info("Result handle=%s status=invalid", handle)
            if was_verified and prev_member is not None:
                members_out.append(prev_member)
            continue
        if handle in info_failed_handles:
            logger.info("Result handle=%s status=failed (user.info)", handle)
            if was_verified and prev_member is not None:
                members_out.append(prev_member)
            continue

        org = str((info or {}).get("organization") or "").strip()
        if was_verified:
            verified_on = str(prev_member.get("verifiedOn") or today_ist.isoformat())
        elif org == verification_org:
            verified_on = today_ist.isoformat()
        else:
            # Unverified handles are never shown.
            logger.info("Result handle=%s status=unverified organization=%r", handle, org)
            continue

        try:
            submissions = cf_client.fetch_user_status(handle, cutoff_ts)
            rating_history = cf_client.fetch_user_rating(handle)
        except CodeforcesError as exc:
            logger.error("Result handle=%s status=failed (%s)", handle, exc)
            if handle not in failed_handles:
                failed_handles.append(handle)
            if prev_member is not None:
                members_out.append(prev_member)
            continue

        logger.info("Result handle=%s status=verified organization=%r", handle, org)

        rating = (info or {}).get("rating")
        max_rating = (info or {}).get("maxRating")
        metrics = compute_member_metrics(
            handle=handle,
            member_rating=int(rating) if rating is not None else None,
            submissions=submissions,
            rating_history=rating_history,
            season_start=season_start,
            season_end=season_end,
            exam_weeks=exam_weeks,
            mock_scores=mock_scores,
            scoring=scoring_cfg,
            as_of=today_ist,
        )

        members_out.append(
            {
                "handle": handle,
                "name": entry["name"],
                "year": entry["year"],
                "verified": True,
                "verifiedOn": verified_on,
                "rating": rating,
                "maxRating": max_rating,
                "weeks": metrics["weeks"],
                "streakWeeks": metrics["streakWeeks"],
                "badges": metrics["badges"],
                "score": metrics["score"],
            }
        )

    verified_handles = {
        str(m.get("handle", "")).strip().lower()
        for m in members_out
        if m.get("verified") is True
    }
    squads_out: list[dict[str, Any]] = []
    for squad in raw_squads:
        verified_squad_handles = [h for h in squad.get("handles", []) if h in verified_handles]
        if not verified_squad_handles:
            continue
        squads_out.append({**squad, "handles": verified_squad_handles})

    failed_handles = sorted(set(failed_handles))
    return {
        "generatedAt": current_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "season": {
            "start": season_start.isoformat(),
            "end": season_end.isoformat(),
            "weeksCounted": weeks_counted,
        },
        "members": members_out,
        "squads": squads_out,
        "meta": {
            "syncOk": len(failed_handles) == 0,
            "failedHandles": failed_handles,
        },
    }


def write_data_json(payload: dict[str, Any], output_path: Path) -> None:
    """Write formatted public/data.json."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    if not logging.getLogger().handlers:
        logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description="Sync GECP ICPC cohort data from Codeforces.")
    parser.add_argument(
        "--sample",
        action="store_true",
        help="Use tests/fixtures/members.sample.csv when sheets.membersCsvUrl is empty.",
    )
    parser.add_argument(
        "--fixtures",
        type=Path,
        default=None,
        help="Optional directory containing offline Codeforces JSON fixtures (implies --sample).",
    )
    parser.add_argument(
        "--as-of",
        type=str,
        default=None,
        help="Optional IST date override (YYYY-MM-DD) for deterministic runs.",
    )
    args = parser.parse_args(argv)

    client = FixtureClient(args.fixtures) if args.fixtures else None
    as_of = parse_ist_date(args.as_of) if args.as_of else None
    use_sample = bool(args.sample or args.fixtures)
    try:
        payload = sync_data(root_dir=ROOT_DIR, client=client, as_of=as_of, use_sample=use_sample)
    except SyncAbortError as exc:
        logger.error("%s", exc)
        return 1
    write_data_json(payload, ROOT_DIR / "public" / "data.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
