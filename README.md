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
