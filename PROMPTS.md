# Antigravity prompt pack: GECP ICPC Club portal

Use one prompt per agent conversation. Each prompt starts with "Read AGENTS.md first." Merge each PR before starting the next prompt.
If Antigravity does not load `AGENTS.md` by itself, paste it into the workspace rules once.

## Before P0 (you do this by hand, about 15 minutes)
1. Create a public GitHub repo, for example `gecp-icpc`. Add a README. Clone it and open the folder in Antigravity.
2. Copy `AGENTS.md` and `PROMPTS.md` into the repo root and commit them to `main`.
3. Set your git name and email. Optional: run `gh auth login` so the agent can open PRs. Never paste tokens into prompts.
4. Apply for the GitHub Student Developer Pack (approval can take days). You do not need it to launch.

## After P0 (you do this by hand)
Connect Cloudflare to the repo once `main` has a working build.
- Cloudflare dashboard, Workers & Pages, create a Pages project from Git, pick the repo.
- Production branch `main`, build command `npm run build`, output directory `dist`.
- If the dashboard only offers Workers, create a Workers project with static assets, same build settings.
- Your free URL will be `<name>.pages.dev` (or `<name>.workers.dev`).

---

## P0 Scaffold and design system
```
Read AGENTS.md first. Task P0: scaffold the project.
1. Vite + React + TypeScript + Tailwind, React Router, `.nvmrc`.
2. CSS variables for the dark and light tokens in AGENTS.md, with prefers-color-scheme and a manual toggle.
3. Self-host the two fonts with fontsource.
4. App shell: top credit strip, nav with Home, Board, ICPC Hub, Roadmap, Squads, bottom tab bar on mobile, footer with links to Conduct and Privacy.
5. Placeholder pages for every route with real headings and one-line purpose text (no lorem ipsum).
6. SPA fallback file for Cloudflare, and a Playwright smoke test that opens every route and fails on console errors.
7. `.github/workflows/ci.yml` running build and tests on pull requests.
Write the plan first and wait for my approval. Branch: p0-scaffold.
Accept: build passes, tests pass, screenshots of Home in dark, light and at 390 px wide.
```

## P1 Data engine
```
Read AGENTS.md first. Task P1: build the sync engine.
1. `scripts/sync.py` reads `config/season.json`, `config/scoring.json`, `config/exam-weeks.json`, `config/mock.json`.
2. Members come from the public CSV URL in `config/season.json` (columns: name, year, handle, consent). Ignore rows without consent = yes. If the URL is empty, use `tests/fixtures/members.sample.csv`.
3. Verify handles through the Organization field = GECP-ICPC (batch user.info). Persist verified state.
4. For each verified member call user.status and user.rating, at least 2.1 s apart. Compute weeks, balloons, streakWeeks, badges and the score components exactly as in AGENTS.md.
5. Write `public/data.json` per the data contract. Keep last good data on failure and list failed handles.
6. pytest tests for scoring and week boundaries using fixtures only. No live network in tests.
7. `.github/workflows/sync.yml`: cron `0 */6 * * *` plus manual dispatch. Commit `public/data.json` only if the content changed, ignoring `generatedAt`.
Branch: p1-sync. Accept: pytest passes, sample run produces a valid data.json, workflow file lints.
```

## P2 Board and member profile
```
Read AGENTS.md first. Task P2: Board and profile pages reading public/data.json.
1. Board: two tabs, "This week" (weekly league points) and "Season" (selection board with the four score components visible). Filter by year. Rows show rank, name, handle, balloons for the week, points. Include the balloon legend.
2. Profile at /u/:handle: rating line, streak, badges, weekly bars, and a season heatmap of quality solves. Link to the member's Codeforces profile.
3. Home: top-5 of this week as a scoreboard, a countdown to the next weekly contest from config/season.json, and a "Join the cohort" button. Add the single balloon-rise moment here only.
4. Show real numbers only. If data.json is empty, show an empty state that invites people to join.
5. Playwright tests with a fixture data.json.
Branch: p2-board. Accept: screenshots of Board (both tabs), a profile, Home; keyboard navigation works; screen-reader row summaries exist.
```

## P3 ICPC Hub
```
Read AGENTS.md first. Task P3: ICPC Hub rendered from `content/icpc/*.md`.
Pages: How ranking works, Season calendar, Eligibility, Languages, Prelim day checklist, Regional sites and costs.
Every page shows its source link and "verified on <date>" from front matter.
Seed content (mark verifiedOn 2026-12-18; add official source URLs where I give them, otherwise `TODO source`):
- Ranking: problems solved first, then total penalty time. A solved problem adds its solve minute plus 20 minutes per earlier wrong submission. Wrong attempts on unsolved problems add nothing. Tiebreak: earlier last accepted submission. Time complexity is not scored; a solution is correct within limits or it is not.
- Teams: three students, same institution, enrolled in a degree programme, with a faculty coach. Eligibility windows limit how long a student can compete. Check the official rules each season.
- Languages: C, C++, Java, Kotlin, Python 3. Judges guarantee C++ and Java solutions. Python may time out.
- India path: online preliminary round, then onsite regionals at Amritapuri, Kanpur, Chennai and Mathura, then the Asia West Continent Championship, then the World Finals. Team registration fees in the 2026 season were Rs 1,500 for the prelim and Rs 4,500 for the onsite round. Registration ran roughly June to September.
- Preliminary: roughly 3,000 teams join; each site picks its own cutoff from the common ranking.
- Prelim day checklist: one laptop shared by three, proctoring software and recording set up in advance, stable power and internet, a mock run in the same conditions.
Branch: p3-hub. Accept: all six pages render, a missing source shows a visible TODO, screenshots.
```

## P4 Roadmap and weekly contest
```
Read AGENTS.md first. Task P4.
1. Roadmap from `content/roadmap.json`: ten ordered steps (C++ STL and fast IO, implementation, sorting and greedy, binary search, prefix sums, BFS/DFS, shortest paths, DSU, basic DP, number theory). Each step: goal, 10 to 15 practice problem links built as `https://codeforces.com/problemset?tags=<tag>` filters plus cp-algorithms.com or usaco.guide reading. Open every link in a browser and drop any that fail.
2. Weekly contest page from `config/season.json` and `content/contests.json`: day, time, Codeforces group link, countdown, past contests with upsolve lists.
3. Numbering is allowed here because the Roadmap is a real sequence.
Branch: p4-roadmap. Accept: no dead links, screenshots, keyboard navigation.
```

## P5 Join, verification and Squads
```
Read AGENTS.md first. Task P5.
1. Join page in three steps: fill the Google Form (link from config), set your Codeforces Organization to GECP-ICPC, check your status after the next sync. Include a "Check my status" box that reads data.json by handle.
2. The form collects name, year, handle and a consent tick. Never phone or email. State this on the page.
3. Squads page from a second public CSV (columns: handle1, handle2, handle3, seeking, practiceDays, message, approved). Show only rows with approved = TRUE. Cards are allowed here because each squad is a separate item.
4. Trial Sprint page: a seven-day team checklist (a real sequence), saved only in the visitor's localStorage. Say so on the page.
5. Add a pytest for the CSV parsing and the approved filter.
Branch: p5-join. Accept: flow works with fixture CSVs, no personal data beyond name, year and handle.
```

## P6 Polish, safety, launch
```
Read AGENTS.md first. Task P6.
1. Code of conduct page and a Report a concern link (Google Form from config). Privacy page: what is shown, how to be removed within 48 hours.
2. 404 page, empty states, error states with clear next steps.
3. Accessibility pass: contrast AA, focus order, reduced motion, row summaries for balloons.
4. Mobile pass at 360 px. Bundle under 250 kB gzipped.
5. Meta tags, favicon, social preview image.
6. README: how to add a member, change the contest day, approve a squad, rerun sync.
Branch: p6-polish. Accept: a checklist in the PR for each item above and final screenshots.
```

## After launch
Freeze the code for a month. Only edit config, content and the Sheets. Post the link in the college group with one line: what it is and how to join.
