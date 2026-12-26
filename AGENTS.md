# GECP ICPC Club portal: agent rules

Read this file fully before every task. If a prompt conflicts with this file, stop and ask.

## What this is
A static portal for the ICPC practice cohort at Government Engineering College Patan (GECP).
Cohort runs Dec 2026 to Jun 2027 (dates in `config/season.json`). ICPC teams are formed in July 2027 from the published scores.
The site shows who is practising, how ICPC works, how to prepare, and who needs teammates.
Owner: Yash Chauhan.

## Hard constraints (never break)
1. Rs 0 recurring cost. No paid service, no card, no server that must stay awake.
2. No backend, no login, no database. Data is JSON in the repo, refreshed by GitHub Actions.
3. No API keys. The only secrets allowed are the GitHub Actions secrets `MEMBERS_CSV_URL` and `SQUADS_CSV_URL` (links to published Sheets). They are read only in `sync.yml`, never logged, never committed. Sheets must never hold phone numbers or emails.
4. Public GitHub repo. Static build output in `dist/`. Hosting is Cloudflare (static assets).
5. Never add a dependency without telling me why in the PR description.
6. Never push to `main`. One branch per prompt: `p<N>-<slug>`. Open a PR. I merge.
7. Tests never call Codeforces. Use fixtures in `tests/fixtures/`.
8. The sync script waits at least 2.1 seconds between Codeforces calls (limit is one request per two seconds).
9. Publish only positive or neutral signals about members. No labels like "inactive", "ghosting" or "procrastinating". No language statistics. No private data.

## Stack
- Vite, React, TypeScript, Tailwind, React Router. This is a Workers static-assets project. Never create `public/_redirects`; the SPA fallback lives in `wrangler.jsonc` (`assets.not_found_handling = "single-page-application"`).

- Fonts self-hosted through `@fontsource-variable/bricolage-grotesque` (headings) and `@fontsource-variable/instrument-sans` (body). No Google Fonts requests.
- Sync: Python 3.12, `requests`, `pytest`. Workflow `.github/workflows/sync.yml`.
- Tests: Playwright smoke tests (every route loads, no console errors) and pytest for scoring.
- Node version pinned in `.nvmrc`.

## Repo layout
```
config/season.json        season dates (IST), weekly contest day/time/link, sheet CSV URLs
config/scoring.json       all scoring constants (single source of truth)
config/club-rounds-seen.json append-only list of seen club rounds { id, weekStart }
config/selection.json     organiser selection rules and optional mockCriteria (empty = TBA)
config/exam-weeks.json    weeks excluded from the consistency denominator
config/mock.json          manual mock-contest chemistry scores 0-15 per handle
content/icpc/*.md         ICPC Hub pages, each with front matter: title, source, verifiedOn
content/roadmap.json      roadmap steps
content/selection.md      plain-language selection guide rendered on /selection
content/start.md          plain-language onboarding guide rendered on /start
public/contests.json      weekly contests and upsolve lists
scripts/sync.py           data engine
public/data.json          generated, committed by the Action only when content changed
src/                      app
tests/                    playwright + pytest + fixtures
```

## Data contract: `public/data.json`
```
{ generatedAt, season: {start, end, weeksCounted},
  members: [{ handle, name, year, verified, rating, maxRating,
              weeks: [{ start, solves, contests, upsolves, balloons: [band,...], skippedUnrated, skippedBelowFloor }],
              streakWeeks, badges: [...],
              score: { consistency, contests, growth, mock, total } }],
  squads: [{ id, handles: [...], seeking, message, practiceDays }],
  meta: { syncOk, failedHandles: [...] } }
```
`balloons` holds rating-band indexes 0 to 5 for the problems solved that week (see Design).
`score.mock` is a number (0 to 15) or `null` when not scored yet (treated as `0` in `score.total`).
On any API failure for a member, keep that member's previous values and list the handle in `meta.failedHandles`. Never wipe data.

## Handle verification
Member sets their Codeforces profile Organization field to `GECP-ICPC`. Sync reads it with `user.info` (batch all handles in one call, semicolon separated). Once seen, store `verified: true` with the date and never require it again. Unverified handles are never shown. Only the account owner can edit their own profile, so this proves control.

## Scoring (all constants in `config/scoring.json`, tunable)
- "This week" league and balloons work for any recent week, including before the season starts. Only the Season score uses season dates.
- Weeks are Monday to Sunday, IST. Season dates come from `config/season.json` (`2026-12-21` to `2027-06-30`).
- Quality solve: unique problem, verdict OK, problem rating >= max(800, member current rating minus 200). Unrated problems are ignored. Count at most 10 quality solves per week.
- Contest played: a rated Codeforces round or the weekly club round (at least one `VIRTUAL` or `CONTESTANT` submission from that round's `weekStart` Monday through the following Wednesday, capped at one club round per IST week).
- Weekly credit (Consistency): `credit = min(1, (Q + 2 * C) / 5)`, where `Q` is quality solves counted that week (capped at 10) and `C` is `1` if a rated contest or club round was played that week, else `0`. Weeks in `exam-weeks.json` are excluded from the denominator. Completed season weeks always count in the denominator; the current in-progress week counts only if `credit > 0`. If the denominator is `0`, consistency is `0.0`.
- Consistency (40) = `40 x (sum of weekly credits) / countedWeeks`.
- Streaks and badges keep the active-week rule: `>= 5` quality solves or `>= 1` contest played that week (excluding exam weeks for streak breaks).
- Contests and upsolves (25) = `15 x min(1, contestsPlayed / 10) + 10 x min(1, upsolves / 20)`. A contest played is a rated Codeforces round or the weekly club round. An upsolve is a quality solve with `participantType == PRACTICE` on a problem from any contest the member played, rated or club.
- Difficulty growth (20) = `20 x clamp((median rating of latest 8 season quality solves minus median of first 8 season quality solves) / 400, 0, 1)`, ordered by first accepted submission time. Needs at least 16 quality solves in the season, otherwise `0`.
- Mock chemistry (15) = value from `config/mock.json`, or `null` if unscored (treated as `0` in `total`).
- Weekly league points = `min(solves, 10) + 5 per contest played + 2 per upsolve`.
- Tie-breakers: Season tab orders by `score.total` descending, total season quality solves descending, `verifiedOn` ascending, then `handle` ascending. Weekly tab orders by weekly `points` descending, total season quality solves descending, `verifiedOn` ascending, then `handle` ascending.
Scoring must be pure functions with pytest coverage.

## Design brief
Subject: an ICPC practice room. The memorable thing is the balloon scoreboard. Everything else stays quiet.
- Balloons: one small SVG balloon per quality solve, coloured by problem rating band: 800 `#FF5A5F`, 900-1000 `#FFB020`, 1100-1200 `#35C58B`, 1300-1400 `#4C8DFF`, 1500-1700 `#B084FF`, 1800+ `#FF7AC8`. A legend sits next to every board. Each row also carries a text summary for screen readers.
- Dark theme (default): background `#0E1320`, surface `#151C2E`, line `#263049`, text `#EAEFF8`, muted `#93A0B8`. Primary button is light ink on dark. Focus ring `#7AA2FF`.
- Light theme: paper `#F5F6FA`, surface `#FFFFFF`, line `#DDE1EC`, text `#141A2B`, muted `#5B667F`. Follow `prefers-color-scheme`, with a manual toggle.
- Type: Bricolage Grotesque for headings, Instrument Sans for body, tabular numbers for scores. Monospace only for real code. Line length under 80 characters.
- Layout: left-aligned content, max width 72rem. Boards are table-like rows, not stacks of identical cards. Use borders instead of shadows. Radii by role: 4px inputs and tags, 10px panels, full for avatars and balloons.
- Motion: one moment only. On first load of Home, the top-5 balloons rise into place within 600 ms. No other entrance animations. Hover changes colour only. Respect `prefers-reduced-motion`.
- Avoid: gradient washes, uppercase eyebrow labels, 01/02 numbering outside real sequences (Roadmap and Trial Sprint are real sequences), "arrow" suffixes on every link.
- Top of every page: a slim strip with **MADE BY YASH CHAUHAN** in bold uppercase.
- Seasonal decoration: static, low-contrast background art and one thin header garland are allowed when scoped to the active season. They must stay behind solid panels, carry no animation, and respect reduced motion.
- Navigation: Home, Board, ICPC Hub, Roadmap, Squads. Mobile uses a bottom tab bar.

## Copy
Plain words, sentence case, active voice. Buttons say exactly what happens: "Join the cohort", "Verify my handle". Errors say what went wrong and what to do next. Empty states invite an action. Never invent statistics: show real numbers or nothing.

## Quality floor
Responsive from 360 px, visible keyboard focus, colour contrast AA, reduced motion respected, no console errors, JS bundle under 250 kB gzipped. Every ICPC fact on the site shows its source link and the date verified. If a source URL is unknown, write `TODO source` in the content file. Never invent a URL.

## Working rules for the agent
- Start each task by writing a short plan, then wait for my approval before large changes.
- Ask before running any terminal command that installs, deletes or publishes.
- Keep tasks small to save free-plan quota. Do not launch browser testing unless the prompt asks for screenshots.
- Finish with: what changed, how to run it, what I must do by hand, and any assumption you made.

## Done means
`npm run build` passes, `npm test` passes, `pytest` passes, the PR description lists screenshots for each new page (desktop and 390 px wide), and nothing in "Hard constraints" was broken.
