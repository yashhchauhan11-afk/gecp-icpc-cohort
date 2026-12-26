"""Pure scoring and week-boundary calculations for the GECP ICPC cohort."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
import re
import statistics
from typing import Any

IST = timezone(timedelta(hours=5, minutes=30))


def parse_ist_date(value: str) -> date:
    """Parse an ISO YYYY-MM-DD string into a date."""
    return date.fromisoformat(value.strip())


def ist_day_start_ts(d: date) -> int:
    """Return the Unix timestamp for 00:00:00 IST on date d."""
    return int(datetime.combine(d, time.min, tzinfo=IST).timestamp())


def ist_day_end_ts(d: date) -> int:
    """Return the Unix timestamp for 23:59:59 IST on date d."""
    return int(datetime.combine(d, time(23, 59, 59), tzinfo=IST).timestamp())


def epoch_to_ist_date(ts: int) -> date:
    """Convert a Unix timestamp to a calendar date in IST."""
    return datetime.fromtimestamp(ts, tz=IST).date()


def week_start_for_date(d: date) -> date:
    """Return the Monday date (IST) of the week containing d."""
    return d - timedelta(days=d.weekday())


def week_start_for_ts(ts: int) -> str:
    """Return the ISO YYYY-MM-DD Monday date (IST) for a Unix timestamp."""
    return week_start_for_date(epoch_to_ist_date(ts)).isoformat()


def season_week_starts(season_start: date, season_end: date) -> list[date]:
    """Return all Monday dates for weeks overlapping [season_start, season_end]."""
    if season_end < season_start:
        return []
    first = week_start_for_date(season_start)
    last = week_start_for_date(season_end)
    weeks: list[date] = []
    cur = first
    while cur <= last:
        weeks.append(cur)
        cur += timedelta(weeks=1)
    return weeks


def counted_season_weeks(
    season_start: date,
    season_end: date,
    exam_weeks: set[date],
    as_of: date,
) -> list[date]:
    """Return non-exam season weeks elapsed up to min(as_of, season_end)."""
    if as_of < season_start:
        return []
    effective_end = min(as_of, season_end)
    return [w for w in season_week_starts(season_start, effective_end) if w not in exam_weeks]


def submission_cutoff_ts(
    season_start: date,
    as_of: date,
    recent_weeks_before_season: int = 4,
) -> int:
    """Return Unix timestamp cutoff (season start minus 4 weeks, or older if as_of is earlier)."""
    season_cutoff = season_start - timedelta(weeks=recent_weeks_before_season)
    recent_cutoff = week_start_for_date(as_of) - timedelta(weeks=recent_weeks_before_season)
    return ist_day_start_ts(min(season_cutoff, recent_cutoff))


def problem_key(problem: dict[str, Any]) -> tuple[Any, ...] | None:
    """Return a unique hashable key for a Codeforces problem."""
    contest_id = problem.get("contestId")
    index = problem.get("index")
    if contest_id is not None and index is not None:
        return (int(contest_id), str(index))
    name = problem.get("name")
    if name:
        return ("name", str(name))
    return None


def quality_floor(member_rating: int | None, scoring: dict[str, Any]) -> int:
    """Compute the minimum problem rating for a quality solve."""
    min_rating = int(scoring.get("minProblemRating", 800))
    offset = int(scoring.get("ratingFloorOffset", 200))
    if member_rating is None:
        return min_rating
    return max(min_rating, int(member_rating) - offset)


def balloon_band(problem_rating: int, scoring: dict[str, Any]) -> int:
    """Map a problem rating to balloon band index 0..5."""
    bands = scoring.get("balloonBands", [])
    for band in bands:
        min_r = int(band["minRating"])
        max_r = band.get("maxRating")
        if problem_rating >= min_r and (max_r is None or problem_rating <= int(max_r)):
            return int(band["index"])
    if problem_rating < 900:
        return 0
    if problem_rating < 1100:
        return 1
    if problem_rating < 1300:
        return 2
    if problem_rating < 1500:
        return 3
    if problem_rating < 1800:
        return 4
    return 5


def weekly_league_points(
    solves: int,
    contests: int,
    upsolves: int,
    scoring: dict[str, Any],
) -> int:
    """Compute weekly league points for a single week."""
    league = scoring.get("league", {})
    max_solves = int(league.get("maxSolvesPerWeek", 10))
    per_solve = int(league.get("pointsPerSolve", 1))
    per_contest = int(league.get("pointsPerRatedContest", 5))
    per_upsolve = int(league.get("pointsPerUpsolve", 2))
    return min(solves, max_solves) * per_solve + contests * per_contest + upsolves * per_upsolve


def clamp(value: float, low: float, high: float) -> float:
    """Clamp a numeric value to [low, high]."""
    return max(low, min(high, value))


def _deduplicated_quality_solves(
    submissions: list[dict[str, Any]],
    floor: int,
) -> list[dict[str, Any]]:
    """Return earliest OK quality-solve submission per unique problem, sorted chronologically."""
    ordered = sorted(
        submissions,
        key=lambda s: (int(s.get("creationTimeSeconds", 0)), int(s.get("id", 0))),
    )
    seen: set[tuple[Any, ...]] = set()
    solves: list[dict[str, Any]] = []
    for sub in ordered:
        if sub.get("verdict") != "OK":
            continue
        problem = sub.get("problem") or {}
        rating = problem.get("rating")
        if rating is None or int(rating) < floor:
            continue
        key = problem_key(problem)
        if key is None or key in seen:
            continue
        seen.add(key)
        solves.append(sub)
    return solves


def _valid_week_start_date(value: Any) -> date | None:
    """Parse strict YYYY-MM-DD weekStart strings, returning None when missing or invalid."""
    text = str(value or "").strip()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", text):
        return None
    try:
        return date.fromisoformat(text)
    except ValueError:
        return None


def _participated_contest_ids(
    submissions: list[dict[str, Any]],
    rating_history: list[dict[str, Any]],
    club_contest_ids: set[int] | None = None,
) -> set[int]:
    """Return contest IDs the member played (rated history, CONTESTANT, or club VIRTUAL)."""
    contests: set[int] = set()
    for entry in rating_history:
        cid = entry.get("contestId")
        if cid is not None:
            contests.add(int(cid))
    for sub in submissions:
        author = sub.get("author") or {}
        participant_type = author.get("participantType")
        cid = (sub.get("problem") or {}).get("contestId") or sub.get("contestId")
        if cid is None:
            continue
        cid_int = int(cid)
        if participant_type == "CONTESTANT" or (
            participant_type == "VIRTUAL" and club_contest_ids and cid_int in club_contest_ids
        ):
            contests.add(cid_int)
    return contests


def _is_upsolve(sub: dict[str, Any], participated_contests: set[int]) -> bool:
    """Return True if a quality solve is a PRACTICE upsolve from a contest the member took part in."""
    author = sub.get("author") or {}
    if author.get("participantType") != "PRACTICE":
        return False
    problem = sub.get("problem") or {}
    cid = problem.get("contestId") or sub.get("contestId")
    return cid is not None and int(cid) in participated_contests


def compute_member_metrics(
    *,
    handle: str,
    member_rating: int | None,
    submissions: list[dict[str, Any]],
    rating_history: list[dict[str, Any]],
    season_start: date,
    season_end: date,
    exam_weeks: set[date],
    mock_scores: dict[str, float],
    scoring: dict[str, Any],
    as_of: date,
    club_rounds: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Compute weekly history, streak, badges, and season scores for one verified member."""
    floor = quality_floor(member_rating, scoring)
    max_per_week = int(scoring.get("maxQualitySolvesPerWeek", 10))
    active_min_solves = int(scoring.get("activeWeekMinSolves", 5))
    active_min_contests = int(scoring.get("activeWeekMinRatedContests", 1))

    club_contest_ids: set[int] = set()
    club_windows_by_id: dict[int, list[tuple[int, int]]] = {}
    for item in club_rounds or []:
        cid_raw = item.get("id")
        if cid_raw is None:
            continue
        cid = int(cid_raw)
        club_contest_ids.add(cid)
        ws_date = _valid_week_start_date(item.get("weekStart"))
        if ws_date is not None:
            # Play window: weekStart (Monday 00:00:00 IST) through following Wednesday (10 days inclusive).
            w_start_ts = ist_day_start_ts(ws_date)
            w_end_ts = ist_day_end_ts(ws_date + timedelta(days=9))
            club_windows_by_id.setdefault(cid, []).append((w_start_ts, w_end_ts))

    participated = _participated_contest_ids(submissions, rating_history, club_contest_ids)

    recent_before = int(scoring.get("recentWeeksBeforeSeason", 4))
    cutoff_ts = submission_cutoff_ts(season_start, as_of, recent_before)
    first_tracked_week = week_start_for_date(epoch_to_ist_date(cutoff_ts))
    current_week = week_start_for_date(as_of)
    last_tracked_week = max(current_week, week_start_for_date(season_end))

    ordered_subs = sorted(
        submissions,
        key=lambda s: (int(s.get("creationTimeSeconds", 0)), int(s.get("id", 0))),
    )
    accepted_seen = 0
    skipped_outside_week = 0
    tracked_subs: list[dict[str, Any]] = []
    for sub in ordered_subs:
        if sub.get("verdict") != "OK":
            continue
        accepted_seen += 1
        sub_week = week_start_for_date(epoch_to_ist_date(int(sub.get("creationTimeSeconds", 0))))
        if sub_week < first_tracked_week or sub_week > last_tracked_week:
            skipped_outside_week += 1
            continue
        tracked_subs.append(sub)

    # All quality solves in the tracked window (covers recent weeks + season).
    all_quality_solves = _deduplicated_quality_solves(tracked_subs, floor)

    skipped_unrated_by_week: dict[date, int] = {}
    skipped_below_floor_by_week: dict[date, int] = {}
    seen_unrated: set[tuple[Any, ...]] = set()
    seen_below_floor: set[tuple[Any, ...]] = set()
    for sub in tracked_subs:
        problem = sub.get("problem") or {}
        rating = problem.get("rating")
        if rating is not None and int(rating) >= floor:
            continue
        key = problem_key(problem)
        if key is None:
            continue
        w = week_start_for_date(epoch_to_ist_date(int(sub["creationTimeSeconds"])))
        if rating is None:
            if key in seen_unrated:
                continue
            seen_unrated.add(key)
            skipped_unrated_by_week[w] = skipped_unrated_by_week.get(w, 0) + 1
        else:
            if key in seen_below_floor:
                continue
            seen_below_floor.add(key)
            skipped_below_floor_by_week[w] = skipped_below_floor_by_week.get(w, 0) + 1

    solves_by_week: dict[date, list[dict[str, Any]]] = {}
    for sub in all_quality_solves:
        w = week_start_for_date(epoch_to_ist_date(int(sub["creationTimeSeconds"])))
        solves_by_week.setdefault(w, []).append(sub)

    s_start_ts = ist_day_start_ts(season_start)
    s_end_ts = ist_day_end_ts(season_end)

    rated_contest_ids: set[int] = set()
    contests_by_week: dict[date, int] = {}
    season_contests_by_week: dict[date, int] = {}
    season_contests_played = 0
    for entry in rating_history:
        ts = entry.get("ratingUpdateTimeSeconds")
        if ts is None:
            continue
        cid_raw = entry.get("contestId")
        if cid_raw is not None:
            cid = int(cid_raw)
            if cid in rated_contest_ids:
                continue
            rated_contest_ids.add(cid)
        ts_int = int(ts)
        w = week_start_for_date(epoch_to_ist_date(ts_int))
        contests_by_week[w] = contests_by_week.get(w, 0) + 1
        if s_start_ts <= ts_int <= s_end_ts:
            season_contests_played += 1
            season_contests_by_week[w] = season_contests_by_week.get(w, 0) + 1

    # Credit played club rounds once per contest ID and at most once per IST week.
    credited_club_contest_ids: set[int] = set()
    club_round_weeks_credited: set[date] = set()
    for sub in ordered_subs:
        participant_type = (sub.get("author") or {}).get("participantType")
        if participant_type not in {"VIRTUAL", "CONTESTANT"}:
            continue
        cid_raw = (sub.get("problem") or {}).get("contestId") or sub.get("contestId")
        if cid_raw is None:
            continue
        cid = int(cid_raw)
        if cid in rated_contest_ids or cid in credited_club_contest_ids:
            continue
        windows = club_windows_by_id.get(cid)
        if not windows:
            continue
        ts_int = int(sub.get("creationTimeSeconds", 0))
        if not any(w_start <= ts_int <= w_end for w_start, w_end in windows):
            continue
        sub_week = week_start_for_date(epoch_to_ist_date(ts_int))
        if sub_week > last_tracked_week:
            continue
        if sub_week in club_round_weeks_credited:
            continue
        credited_club_contest_ids.add(cid)
        club_round_weeks_credited.add(sub_week)
        contests_by_week[sub_week] = contests_by_week.get(sub_week, 0) + 1
        if s_start_ts <= ts_int <= s_end_ts:
            season_contests_played += 1
            season_contests_by_week[sub_week] = season_contests_by_week.get(sub_week, 0) + 1

    # Build weekly summary entries for all recent + season weeks with activity (plus current week).
    all_week_keys = (
        set(solves_by_week.keys())
        | set(contests_by_week.keys())
        | set(skipped_unrated_by_week.keys())
        | set(skipped_below_floor_by_week.keys())
        | {current_week}
    )

    weeks_out: list[dict[str, Any]] = []
    week_stats: dict[date, dict[str, Any]] = {}
    for w in sorted(all_week_keys):
        if w > current_week and w > week_start_for_date(season_end):
            continue
        raw_solves = solves_by_week.get(w, [])
        counted_solves = raw_solves[:max_per_week]
        upsolves = sum(1 for s in counted_solves if _is_upsolve(s, participated))
        balloons = [
            balloon_band(int(s["problem"]["rating"]), scoring)
            for s in counted_solves
        ]
        contests = contests_by_week.get(w, 0)
        skipped_unrated = skipped_unrated_by_week.get(w, 0)
        skipped_below_floor = skipped_below_floor_by_week.get(w, 0)
        stats = {
            "start": w.isoformat(),
            "solves": len(counted_solves),
            "contests": contests,
            "upsolves": upsolves,
            "balloons": balloons,
            "skippedUnrated": skipped_unrated,
            "skippedBelowFloor": skipped_below_floor,
        }
        week_stats[w] = stats
        if (
            stats["solves"] > 0
            or stats["contests"] > 0
            or skipped_unrated > 0
            or skipped_below_floor > 0
            or w == current_week
        ):
            weeks_out.append(stats)

    # Streak across recent/season weeks (skipping exam weeks; current week counts if already active).
    def is_week_active(w: date) -> bool:
        st = week_stats.get(w)
        if not st:
            return False
        return st["solves"] >= active_min_solves or st["contests"] >= active_min_contests

    streak_weeks = 0
    cursor = current_week if is_week_active(current_week) else current_week - timedelta(weeks=1)
    earliest_known = min(all_week_keys) if all_week_keys else current_week
    while cursor >= earliest_known:
        if cursor in exam_weeks:
            cursor -= timedelta(weeks=1)
            continue
        if is_week_active(cursor):
            streak_weeks += 1
            cursor -= timedelta(weeks=1)
        else:
            break

    # Season score strictly uses [season_start, season_end] in IST.
    season_submissions = [
        s for s in submissions
        if s_start_ts <= int(s.get("creationTimeSeconds", 0)) <= s_end_ts
    ]
    season_quality_solves = _deduplicated_quality_solves(season_submissions, floor)

    season_solves_by_week: dict[date, list[dict[str, Any]]] = {}
    for sub in season_quality_solves:
        w = week_start_for_date(epoch_to_ist_date(int(sub["creationTimeSeconds"])))
        season_solves_by_week.setdefault(w, []).append(sub)

    counted_weeks = counted_season_weeks(season_start, season_end, exam_weeks, as_of)
    season_upsolves = 0
    counted_season_solves_by_week: dict[date, list[dict[str, Any]]] = {}
    for w, w_solves in season_solves_by_week.items():
        capped = w_solves[:max_per_week]
        counted_season_solves_by_week[w] = capped
        season_upsolves += sum(1 for s in capped if _is_upsolve(s, participated))

    weights = scoring.get("weights", {})
    w_consistency = float(weights.get("consistency", 40))
    w_contests = float(weights.get("contests", 15))
    w_upsolves = float(weights.get("upsolves", 10))
    w_growth = float(weights.get("growth", 20))
    w_mock = float(weights.get("mock", 15))

    targets = scoring.get("targets", {})
    consistency_target = float(targets.get("consistencyWeeklyTarget", active_min_solves or 5))
    consistency_contest_worth = float(targets.get("consistencyContestWorth", 2))
    t_contests = float(targets.get("ratedContests", 10))
    t_upsolves = float(targets.get("upsolves", 20))
    growth_divisor = float(targets.get("growthDivisor", 400))
    growth_min_season_solves = int(targets.get("growthMinSeasonSolves", 16))
    growth_sample_size = int(targets.get("growthSampleSize", 8))

    # Consistency with partial weekly credit.
    # Completed weeks always count in the denominator; the current in-progress week
    # counts only when the member already has credit > 0 in it.
    credit_sum = 0.0
    consistency_denominator = 0
    in_season_in_progress = as_of <= season_end
    for w in counted_weeks:
        q = len(counted_season_solves_by_week.get(w, []))
        c = 1 if season_contests_by_week.get(w, 0) >= 1 else 0
        raw_credit = (q + consistency_contest_worth * c) / consistency_target if consistency_target > 0 else 0.0
        credit = clamp(raw_credit, 0.0, 1.0)
        is_current_in_progress = in_season_in_progress and w == current_week
        if is_current_in_progress and credit <= 0.0:
            continue
        consistency_denominator += 1
        credit_sum += credit

    consistency_score = (
        w_consistency * (credit_sum / consistency_denominator)
        if consistency_denominator > 0
        else 0.0
    )

    contests_score = (
        w_contests * min(1.0, season_contests_played / t_contests)
        + w_upsolves * min(1.0, season_upsolves / t_upsolves)
    )

    # Growth relative to the member: compare first N vs latest N season quality solves
    # ordered by first accepted submission time.
    growth_score = 0.0
    if as_of >= season_start and len(season_quality_solves) >= growth_min_season_solves:
        ordered_ratings = [int(s["problem"]["rating"]) for s in season_quality_solves]
        first_ratings = ordered_ratings[:growth_sample_size]
        latest_ratings = ordered_ratings[-growth_sample_size:]
        if first_ratings and latest_ratings:
            delta = statistics.median(latest_ratings) - statistics.median(first_ratings)
            growth_score = w_growth * clamp(delta / growth_divisor, 0.0, 1.0)

    raw_mock_val = mock_scores.get(handle.lower())
    if raw_mock_val is None:
        mock_score: float | None = None
        mock_for_total = 0.0
    else:
        mock_score = round(clamp(float(raw_mock_val), 0.0, w_mock), 2)
        mock_for_total = mock_score

    consistency_score = round(consistency_score, 2)
    contests_score = round(contests_score, 2)
    growth_score = round(growth_score, 2)
    total_score = round(consistency_score + contests_score + growth_score + mock_for_total, 2)

    # Positive/neutral milestone badges only.
    badges: list[str] = ["Verified"]
    if streak_weeks >= 3:
        badges.append(f"{streak_weeks}-week streak")
    total_recent_upsolves = sum(w["upsolves"] for w in weeks_out)
    if total_recent_upsolves >= 10:
        badges.append("10+ upsolves")
    if season_contests_played >= 1 or sum(contests_by_week.values()) >= 1:
        badges.append("Contest starter")

    return {
        "weeks": weeks_out,
        "streakWeeks": streak_weeks,
        "badges": badges,
        "score": {
            "consistency": consistency_score,
            "contests": contests_score,
            "growth": growth_score,
            "mock": mock_score,
            "total": total_score,
        },
        "submissionStats": {
            "accepted": accepted_seen,
            "counted": sum(w["solves"] for w in weeks_out),
            "skippedUnrated": sum(w["skippedUnrated"] for w in weeks_out),
            "skippedBelowFloor": sum(w["skippedBelowFloor"] for w in weeks_out),
            "skippedOutsideWeek": skipped_outside_week,
            "firstTrackedWeek": first_tracked_week.isoformat(),
            "lastTrackedWeek": last_tracked_week.isoformat(),
        },
    }
