# icpc

GECP ICPC 2027-28 competitive programming cohort tracker.

Live site: https://icpc.gecp-gtu.workers.dev

## Local development and checks

```bash
npm install
npm run build
npm test
python -m pytest -v
```

## Organiser guide

### 1. Add or rotate Google Sheet secrets

The sync workflow (`.github/workflows/sync.yml`) reads the published Google Sheet CSV URLs from GitHub Actions secrets so the links are never committed to the repository:

1. Publish your Google Sheets tabs to the web as **CSV** (`File → Share → Publish to web → CSV`). Neither sheet may ever contain phone numbers or email addresses.
2. In your GitHub repository, open **Settings → Secrets and variables → Actions**.
3. Create or update (to rotate a published link) these repository secrets:
   - `MEMBERS_CSV_URL` — published CSV link for cohort member signups (`name, year, handle, consent`).
   - `SQUADS_CSV_URL` — published CSV link for teammate requests (`handle1, handle2, handle3, seeking, practiceDays, message, approved`).
4. To rotate a secret, publish a new CSV URL (or stop publishing the old tab in Google Sheets), update the secret value in GitHub, and rerun the sync.

### 2. Add a cohort member

1. Share the cohort signup Google Form (`forms.joinUrl` in `config/season.json`). The form collects **name**, **year**, **Codeforces handle**, and **consent** (`Yes`/`No`) — never phone numbers or email addresses.
2. The member sets their Codeforces **Organization** field to `GECP-ICPC`.
3. Form responses land in the Google Sheet linked via `MEMBERS_CSV_URL`.
4. Wait for the next scheduled sync (every 6 hours) or trigger **Sync Cohort Data** manually.

### 3. Approve a squad listing

1. Open the teammate-finder Google Sheet linked via `SQUADS_CSV_URL`.
2. Review the row (`handle1`, `handle2`, `handle3`, `seeking`, `practiceDays`, `message`). Make sure no contact info or abusive text was entered.
3. Set the `approved` column to `TRUE` (case-insensitive). Rows without `approved = TRUE` are ignored, and `/squads` displays only verified members from `public/data.json`.
4. Wait for the next 6-hour sync or rerun the sync manually.

### 4. Set the weekly contest day and this week's round

- **Contest day and time (`config/season.json`):** edit `weeklyContest.day` (for example `"Saturday"`) and `weeklyContest.time` (IST `HH:MM`, for example `"20:00"`). Keep `weeklyContest.link` as `""` unless a shared group link is added.
- **This week's round (`public/contests.json`):**
  - `thisWeek.name` — title of this week's virtual round (plain text, max 80 characters; leave `""` until posted).
  - `thisWeek.url` — `https://codeforces.com/contest/<digits>` URL for the round (leave `""` until posted).
  - `thisWeek.note` — short guidance shown under the contest name (default: `"Start a virtual participation from the contest page."`).
  - `thisWeek.weekStart` — Monday date (`YYYY-MM-DD`, IST) for this round; entries more than 7 days old in IST are hidden automatically.
  - `pastContests` — list of completed rounds with their upsolve problem links.

**Weekly routine:** each Friday move last week's entry into `pastContests` with its upsolve list, then fill `thisWeek` for the new round.

### 5. Rerun the sync and use `allow_empty`

The sync runs automatically every 6 hours (`0 */6 * * *`). To run it immediately:

1. Open **Actions → Sync Cohort Data → Run workflow** on GitHub.
2. Leave **`allow_empty`** as `false` for normal runs.
3. Set **`allow_empty`** to `true` **only** when intentionally clearing `public/data.json` back to an empty member list (`[]`). By default, if `public/data.json` currently has members and the incoming CSV has zero consented rows, the sync aborts and preserves the existing data to guard against accidental wipes.

### 6. Handle a removal request

1. When a member submits `"remove me"` with their Codeforces handle (via the report form in `forms.report` or directly to an organiser), open the members Google Sheet (`MEMBERS_CSV_URL`) and delete their row (or change their `consent` column away from `yes`). Also delete or unapprove any squad row containing their handle in `SQUADS_CSV_URL`.
2. Removal from the website happens at the next sync, which runs every 6 hours (or run **Actions → Sync Cohort Data → Run workflow** immediately).
3. If the last remaining member in the cohort is removed, the sync aborts by design so a broken CSV cannot accidentally wipe the board; run **Actions → Sync Cohort Data** manually with **`allow_empty = true`** to clear `public/data.json`.

### 7. Toggle the public-history notice (`repoPublic`)

In `config/season.json`, set `"repoPublic": true` when the GitHub repository is public so `/privacy` displays the notice that earlier copies of `public/data.json` may remain in git history after removal. Set `"repoPublic": false` if the repository is private and that notice should be hidden.

### 8. Configure selection decisions (`config/selection.json`)

Edit `config/selection.json` to publish organiser decisions shown on `/selection`. Leaving any field empty (`""`) displays a **To be announced** badge automatically:

- `maxTeams` — maximum number of teams the college will sponsor/send.
- `finalDecision` — who makes the final team selection decision in July.
- `tieBreak` — tie-breaking order when overall scores tie.
- `languagePolicy` — programming language guidance for selected teams.
- `coach` — faculty coach name and confirmation status.
- `feesAndTravel` — who pays ICPC registration and regional travel fees.
- `appeals` — how students can question a score or ask for a review.
- `lateJoiners` — how members who join mid-season are evaluated.
- `mockCriteria` (optional) — how the 0–15 mock teamwork score is graded; when omitted or empty, `/selection` displays **To be announced**.

### 9. External Codeforces links (`src/lib/links.ts`)

Codeforces URLs used in `/join`, `/start`, and Home (`CODEFORCES_REGISTER_URL`, `CODEFORCES_SOCIAL_SETTINGS_URL`, `CODEFORCES_ORGANIZATION`, and `RATED_PROBLEMSET_URL`) are kept in a single shared module at `src/lib/links.ts`.

### 10. Onboarding guide, WhatsApp link, and local browser memory

- `links.whatsapp` in `config/season.json` — optional WhatsApp group or channel URL (`https://chat.whatsapp.com/...` or `https://whatsapp.com/channel/...`). Leave `""` to hide the **Stay in the loop** section on `/start` and every mention of WhatsApp.
- When a student checks their handle on `/join` or `/start` and it is verified, the browser may store `gecp-my-handle` (with a 30-day timestamp for the Home **Your next steps** card) and `gecp-welcomed:<handle>` (so the welcome dialog opens once) in `localStorage`, never sent to any server.


