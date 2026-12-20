# cp
GECP ICPC 2027-28 competitive programming cohort tracker

Live site: https://cp.yashh7.workers.dev

## Setup: GitHub Actions secrets for Sheets

The sync workflow (`.github/workflows/sync.yml`) reads the published Google Sheet CSV URLs from GitHub Actions secrets so the links are never committed to the repository:

1. Publish your Google Sheets tabs to the web as **CSV** (`File → Share → Publish to web → CSV`). Ensure neither sheet contains phone numbers or email addresses.
2. In your GitHub repository, open **Settings → Secrets and variables → Actions → New repository secret**.
3. Add:
   - `MEMBERS_CSV_URL` — published CSV link for cohort member signups (`name, year, handle, consent`).
   - `SQUADS_CSV_URL` — published CSV link for teammate requests (`handle1, handle2, handle3, seeking, practiceDays, message, approved`).
4. Trigger **Actions → Sync Cohort Data → Run workflow** (or wait for the 6-hour cron).

## Weekly contest (`public/contests.json`)

The `/contests` page reads `public/contests.json` directly:

- `thisWeek`:
  - `name` — title of this week's virtual round (plain text, capped at 80 characters; leave empty until posted).
  - `url` — `https://codeforces.com/contest/<digits>` URL for the round (leave empty until posted).
  - `note` — short guidance shown under the contest name (default: `"Start a virtual participation from the contest page."`).
  - `weekStart` — Monday date (`YYYY-MM-DD`, IST) for this round; entries older than 7 days before today in IST are hidden automatically.
- `pastContests` — list of completed rounds with their upsolve problem links.

**Weekly routine:** each Friday move last week's entry into `pastContests` with its upsolve list, then fill `thisWeek` for the new round.
