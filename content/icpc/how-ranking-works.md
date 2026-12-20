---
title: How ranking works
source: TODO source
verifiedOn: 2026-12-18
order: 1
---

Teams are ranked first by the number of problems solved, then by total penalty time.

## Penalty calculation

- Each solved problem adds the minute it was accepted (from contest start) plus **20 minutes** for each earlier wrong submission on that problem.
- Wrong attempts on problems that remain unsolved add **0** penalty minutes.
- If two teams are tied on problems solved and total penalty time, the tie is broken by the earlier last accepted submission.

## What is not scored

Time complexity and memory usage are not graded beyond pass or fail. A solution is either accepted within the problem limits or rejected.
