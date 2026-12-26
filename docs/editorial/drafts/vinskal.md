# Vinskal

**Summary:** Designing and building the entire app experience, design system, and frontend architecture for an agentic job search workspace.

- **Role:** Founding Product Designer and Frontend Architect
- **Year:** 2026 to present
- **Team:** Co-founded with Rohan Kumar and Joseph Levinskas (my co-founders own the backend, the 700,000-posting job board pipeline, and autonomous browser apply; I own the entire app experience and frontend from the ground up)
- **Scope:** Product design, React and TypeScript frontend, design system (Foundations v3 and Titanium light mode), keyboard navigation, Studio editors, Swipe deck, and public demo
- **Links:** [vinskal.com](https://vinskal.com) · [Live demo](https://vinskal.com/#/demo)

---

Vinskal is an agentic workspace for job seekers. My co-founders built the backend, the ingestion pipeline tracking over 700,000 live postings across company ATS boards, and the browser agent that fills out applications. I joined in August 2026 to design and build the entire app experience from the ground up, shipping over 1,900 commits across the React and TypeScript frontend.

The worst part of a job search is not finding a posting. It is keeping track of what happens after you save fifty of them across ten tabs, three resume files, and a spreadsheet you stop updating after week one. I built the product around a single object, a Package per role that keeps your tailored resume, cover letter, pre-read employer questions, and reply timeline together, with your explicit approval required before anything goes to an employer.

When I started, the app looked like an early engineering prototype with mismatched spacing and unattached status tags. I rebuilt it into a shared design system called Foundations v3, backed by 56 semantic RGB token roles covering frame, planes, recesses, keys, lines, ink, state signals, and paper sheets. Components ask for a role like `commit`, `step`, or `faceseat` rather than a hex value, and a lint baseline tracks off-token styles down toward zero. The real bar was making Vinskal feel natural for a business student in light mode instead of looking like a developer terminal. Dark mode gets separation from luminance steps, which breaks on white backgrounds, so for our Titanium light theme I stepped neutral planes across `#eaeef3` well, `#f2f5f8` floor, and white faces, spent shadow tokens for depth, and split mint and amber into separate ink and graphic-signal tokens so status marks stayed legible on white.

A job search is hundreds of pass, save, and review decisions, so I built full keyboard navigation across the app with game-style movement keys, visible scope indicators, and a `Cmd+K` reference sheet. One motion rule ran through all of it. A pointer travels, and a key lands. Click a tab or row and your eye needs to follow where the selection went, so the indicator slides across to carry it there. Press a key and your eye is already on the target, so animating the jump just makes you wait.

Working close to input mechanics caught my favorite bug on Swipe, our card deck for triaging jobs. The deck passed every automated test, then I tried it on my MacBook and one flick wiped out three cards at once. macOS trackpads keep emitting wheel inertia events after your fingers leave the glass, and those events speed up before they slow down, so a velocity threshold cannot tell a new swipe from the tail of the last one. I recorded timestamps straight from my own trackpad and saw that inertia never pauses, while a real second gesture always starts after a short gap. Waiting for that gap stopped runaway swipes. On the same screen I later fixed an admin freeze where the batch tray tried to render 999,999 slot sockets, and I cut idle animation loops on Swipe from 61.4 down to 1.4 `rAF/s` and on Profile from 122 down to 1.4 `rAF/s` so nothing burns CPU at rest.

Vinskal drafts resumes and cover letters from your Career Vault, and early on I set a hard rule for Studio. There is no chat box anywhere. Negotiating with a resume inside a chat window is slow and hides what changed. Studio opens the document directly beside your Career Vault so you can toggle specific experiences on or off, up to four material lines per cover letter, while watching the live one-page budget on resumes. Edits inside a resume or Package stay local to that document and never silently rewrite your Career Vault, while untouched lines still read live from the vault so fixing a typo once updates every document that has not overridden it. Every span tracks whether it came verbatim from your vault, was tailored by the model, or was typed by you, with AI-written phrasing sitting on a quiet dotted rule until you edit it. Every write goes through one per-document `EditorWriter` queue as absolute operations and returns an exact server-computed inverse op list for `Cmd+Z`, so replaying after a `409` revision conflict never corrupts a draft.

Every screen follows one copy rule. If a page needs a paragraph to explain what to do next, the layout is wrong. In Jobs, hiding a row supports immediate optimistic undo before the server answers. In Applications, calling six active packages "Drafts" hides which ones are ready to send, so each Package card checks four independent doors: resume, cover letter, pre-read employer questions, and contact details. When an employer gates its form behind a login or multi-step flow, the card says so plainly instead of pretending it knows. For background status, our mascot moved from a cartoon blob to a dot-matrix unit made from the same dot grid as the UI. It shows up only where backend work is running, turns pink while working, amber when waiting on you, and mint briefly on completion, and holds still at rest. Once a Package goes out, Gmail scanning plots replies on the same timeline and lifts active threads to the top so interviews do not get buried under newer applications.

---

<!-- Evidence & Verification Notes
- Sources:
  - Local CareerPilot git history (4,923 total commits; 1,907 authored by Kaush across `kaushrajesh` and `Kaushal`, Aug to Dec 2026).
  - Specs in CareerPilot: `docs/core/design-system-brief.md` (Foundations v3, 56 RGB token roles, Titanium light mode `#eaeef3`/`#f2f5f8`), `docs/core/studio-editors.md` (one-way vault truth, span-level provenance, 4-line letter cap, absolute ops + server-returned `inverse` undo, `EditorWriter` `409` conflict replay), `docs/core/keyboard-navigation.md`, `docs/core/swipe-spec.md`, `docs/kaush-linear-shipping.md`.
  - Verified commits: `397ac7ca8` (VIN-571 admin Swipe hang drawing 999,999 sockets), `e4918935a` (Swipe idle `61.4 -> 1.4 rAF/s`), `4a12b33db` (Profile idle `122 -> 1.4 rAF/s`), `bc3a17dd1` (VIN-683 immediate optimistic Undo on hidden Jobs rows), `de305ee9a` (Vault as career overview), `f282a17df` (terminal overhaul v0.5), `94db904c8` / `011985533` (keyboard nav v1 to v4).
  - Real Mac Claude prompt history (512 substantive prompts, Aug 26 to Dec 15, 2026): terminal overhaul, tag color grammar sweep, keyboard timing feedback, business-student light-mode check, span-level provenance replacement, vault/ledger rule, and natural-voice walkthrough goal.
  - Cross-checked against `https://www.rohan-is.me/#work/vinskal` so team split matches Rohan's essay with zero contradiction.
- Open items for Kaush before live publish:
  1. Confirm naming co-founders Rohan Kumar and Joseph Levinskas in metadata.
  2. Confirm keeping the `999,999` sockets bug and exact `rAF/s` numbers in the public cut.
-->
