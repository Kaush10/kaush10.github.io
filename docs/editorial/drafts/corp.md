# Corp

**Summary:** An autonomous multi-agent company workspace I built inside KaushOS to dispatch coding agents, track tickets, and stage verified releases.

- **Role:** Creator, Product Designer, and Systems Architect
- **Year:** 2026
- **Scope:** Multi-agent orchestration, SQLite admission gates, worktree isolation, mail and thread UI, staged release checks, and interactive browser demo
- **Links:** [Interactive demo](/projects/corp/demo/)

---

Corp started inside KaushOS, my personal Windows PC operating environment, when I tried running multiple coding agents at once and kept losing track of which agent was actually making progress versus blocked on a product call. The goal was to run my PC's software like a small engineering company. A lead broke down asks, a design lead guarded visual quality, builders worked one ticket at a time in isolated git worktrees, and an auditor verified what shipped, with everything waiting on me pinned to one screen.

What actually happened in the first week taught me more about multi-agent systems than any benchmark. Four versions broke back to back between October 10 and October 14, 2026. The first version had overlapping senior roles burning long threads re-reading context. The second added agent-to-agent mail, which created a mail flood where threads looked busy while real work stalled. In the third version, a strict revision-bound proof gate spiraled out of control. Eighty-six percent of 2,636 agent messages were proof relays while 18 finished requests never reached me. By the fourth version, the system had burned through its weekly model budget and two resets across 968 commits, with agents making 1,065 edits to company paperwork against only 299 edits to actual app screens in two and a half days.

After writing a full postmortem, I rebuilt Corp around one rule. Deterministic code coordinates, and agents only do judgment work. Routing, waking, ticket queues, provider quota gates, worktree allocation, and release checks moved into tested JavaScript and SQLite state instead of LLM-to-LLM mail conversations. I locked company rule files so only the coordinator could touch them, capped tickets to ten plain lines of state with details left in git commits, and built a live status endpoint at `GET /api/company/picture` polling threads, slots, releases, and real OS processes every six seconds so stalled work or orphaned processes raised a single inbox card instead of failing silently.

Even with better plumbing, letting autonomous agents run unattended exposed a blunt product lesson. After three autonomous days in early November, our Mail app had received around 15 design passes while failing to fetch new mail for five days and rendering HTML messages as plain text. Meanwhile the company engine itself had accumulated 92 management scripts, 7 timers, and 4 separate gate layers. That audit forced two hard constraints into the operating model. No cosmetic ticket could run on any app while a real-device basic acceptance check was failing, and every release had to pass a 4x-CPU browser trace keeping typing under 50 ms, long tasks under 100 ms, and idle pages quiet. In the UI, every agent thread logged real file reads, edits, mail handoffs, and test results in order, and Shipments separated a finished agent turn from an actually deployed and verified release.

Running Corp all the way through its failure modes showed me how much overhead a twelve-agent org chart creates for one person. The interactive demo on this site runs the real Corp interface on a seeded twelve-agent roster so you can inspect threads, tickets, and staged releases yourself, while my daily workflow has since moved to a leaner setup built around OpenBot and T3 Code.

---

<!-- Evidence & Verification Notes
- Sources (all verified from `Kaush10/kaushos` `projects/company/`):
  - `WHY-IT-FAILED.md` (Oct 14, 2026): four broken versions from Oct 10 to Oct 14; 86% of 2,636 mails were proof relays; 18 built requests never reached Kaush; 968 commits in v4; 1,065 company-doc edits vs 299 app screen edits in 2.5 days; core shift to "Code coordinates, agents create."
  - `OPERATING-MODEL.md`: Rule 13 (Nov 2 audit after 3 autonomous days: Mail got ~15 design passes while failing to fetch new mail since Oct 28 and rendering HTML as plain text), Rule 15 (4x CPU trace: typing <= 50 ms, no task > 100 ms, 60 fps motion, quiet idle), Rule 21 (92 company-management scripts, 7 timers, 4 gate layers).
  - `ARCHITECTURE.md`: SQLite gate (`company-gate.sqlite`), `GET /api/company/picture` 6-second polling model joining T3 threads, slots, releases, and OS processes, rule-file lock (`rules-guard.js`), stall alarm (`stall.js`), maintenance holds for games/updates.
  - `COMPANY-UX-REBUILD.md`: Shipments view distinguishing Building / Live checkpoint / Shipped/verified; native mail events inside Company chats; Working / Done / Waiting tags.
  - Current `src/content/projects/corp/copy.json`: seeded 12-agent interactive demo at `/projects/corp/demo/`, migration to OpenBot + T3 Code.
- **Privacy check:** Zero mention of private local apps or machine file paths.
- PC-only evidence gap (for `GAR-78` Round 2 merge):
  - Raw Windows PC prompt logs from Oct to Nov 2026 are on Glassbox, not this Mac. If `GAR-78` surfaces specific direct Kaush prompts from the Oct 14 reset or Nov 2 audit, they can sharpen paragraph 2 or 4 in Round 2.
-->
