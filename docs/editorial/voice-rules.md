# Editorial voice rules for kaushrajesh.com and GitHub

This is the copywriting standard for the Work section of kaushrajesh.com and Kaush's public GitHub READMEs. It calibrates Kaush's product-design and frontend-engineering voice against his Vinskal co-founder Rohan Kumar's work essays at `rohan-is.me` and public repos at `github.com/rohankumarrrr`.

## What makes the anchor voice work

Rohan's essays at `rohan-is.me/#work/vinskal`, `#work/pinterest`, and `#work/amazon-music` read like an engineer talking straight to a sharp peer. Five habits carry that tone:

1. **Open with what the thing is and what you personally owned.** Name team boundaries in plain English ("my co-founders ran the backend while I designed and built the frontend"). Never imply solo ownership of shared work.
2. **Prove depth with one real bug, constraint, or number.** Rohan's Amazon Music piece mentions Brazilian songs mis-tagged `br` (Breton) instead of `pt` (Portuguese) across 100 million backtested events. One concrete failure proves more than three paragraphs of praise.
3. **Write plain paragraphs, not marketing decks.** `#work/vinskal` is four tight paragraphs with zero subheadings, zero bold-lead-in bullet lists, and zero hype adjectives. Use subheadings only when a longer piece genuinely jumps between distinct chapters.
4. **Admit what broke, stalled, or surprised you.** Explain what failed on real hardware, in a field test, or under daily use, and what changed because of it.
5. **Stop when the story ends.** End on a real outcome or concrete takeaway, never a generic wrap-up sentence that could sit on any portfolio page.

Kaush's voice keeps these five habits in sentence case and shifts the lens to product architecture, interaction design, motion, human-AI trust, and frontend engineering.

## Work article structure

Every full Work article has four parts:

1. **Title and one-sentence summary.** Plain statement of what the project is and what Kaush built.
2. **Metadata block.** Role, year, collaborators, concrete scope, and links.
3. **Body (4 to 7 tight paragraphs).** Start with the real problem and Kaush's ownership boundary, then walk through the hardest concrete design and engineering decisions, what broke first, and how it was fixed. Keep prose in clean paragraphs rather than feature-bullet walls.
4. **Verification notes (internal draft appendix only).** Separated in an HTML comment at the bottom of draft files, citing commits, docs, papers, and any PC-only evidence gaps without leaking private paths or emails.

## GitHub README voice rules

Anchored to `github.com/rohankumarrrr` (`rohankumarrrr`, `kitty-litter`, `roomlab`, `pepper`):

- **Profile README (`Kaush10/Kaush10`, target ~20 lines).** One bespoke personal hero graphic at the top (no generic 4-card repo-grid SVGs), two sentences of plain intro, three crisp bullets of what Kaush built, one personal sentence, a live Spotify `last listened to:` block, and a `<samp>` row of bare links.
- **Repo READMEs.** Open with one plain sentence saying what the thing does, followed by a real screenshot or short clip (no synthetic cartoon SVG mockups). Explain how to run it, what works, and what is still rough or untested in physical English ("This is a real bedroom, measured with a tape." / "Windows should work too, but nobody has tried it.").
- **No boilerplate sections or walls of lore.** Cut "Key Features", "Architecture Highlights", "Tech Stack", badge walls, and 190-line control manuals unless the repo truly needs a short controls table. Keep public repo READMEs under ~70 lines whenever possible.

## Hard rules on sentences and formatting

- **No em dashes, en dashes, or spaced hyphens as dashes.** Use a period or a comma. Write ranges with "to" ("2026 to present", "80 to 85%").
- **No parentheses as aside dashes.** Fold the detail into a normal clause or start a new sentence.
- **Straight quotes only.** Use `"` and `'`, never curly quotes.
- **Sentence case headings.** Capitalize the first word and proper nouns only.
- **One idea per sentence.** Split any sentence a reader has to read twice.
- **Active voice.** Name who or what did the action.
- **A colon introduces a list or example only.** Never use a colon mid-sentence as a connector.
- **No trailing "-ing" filler phrases.** Cut tacked-on clauses like "ensuring consistency" or "highlighting the craft".
- **No "not X, but Y" or "not just X, but Y".** State the point directly.
- **No forced lists of three.** Two items or four items are fine.
- **One name per thing.** Repeat the exact name instead of cycling synonyms.
- **Spell out arrows and shorthand in prose.** Write "to" instead of ASCII arrow glyphs.
- **Zero emojis and zero unverified claims.** Every number, bug, and detail must trace to commits, code, papers, or real prompt logs.

## Banned words and phrases

Delete these on sight and replace with the concrete mechanism:

- **Adjectives and adverbs:** seamless, seamlessly, crafted, bespoke, delightful, elevated, meticulously, quietly, deliberate, holistic, robust, pivotal, crucial, vibrant, cohesive, intuitive, effortless, sleek, polished.
- **Verbs:** delve, enhance, foster, showcase, underscore, leverage, utilize, empower, streamline, orchestrate (except naming a literal backend router), unlock, reimagine.
- **Abstract nouns:** landscape, testament, tapestry, journey (except a literal travel route), substrate, wedge, vector, nexus, primitive, scaffolding, paradigm, ratchet, north star, flywheel, surface (use "screen" or "page").
- **Fake copulas and openers:** serves as, stands as, boasts, features (use "is" or "has"); "At its core", "In today's", "When it comes to", "It is important to note that", "More than just", "Ultimately".

## When to use Unwritten (Pics-Only)

Do not write filler to make a weekend toy or friend-group joke look like a case study. Use **Unwritten (Pics-Only)** when the media or playable build explains the project in ten seconds, when writing an article would just narrate controls ("Press Space to jump"), or when the work was rapid prototyping rather than sustained design and engineering judgment. Give it a title, year, one-line factual caption, link, and strong media.

## Before and after rewrites

### 1. Vinskal (ownership and plain verbs)

**Before (current site):**
> Most job searches fall apart across ten browser tabs, three resume files, and a spreadsheet you stop updating after week one. At Vinskal, I designed the frontend around one core object, a Package for each role that keeps your resume, cover letter, employer questions, and contact details together from discovery through interview prep.

**After:**
> Vinskal is an agentic workspace for job seekers. My co-founders built the backend, the 700,000-posting job pipeline, and the browser application agent. I joined in August 2026 and built the entire app experience from the ground up in React and TypeScript around one object: a Package per role that keeps your tailored resume, cover letter, employer questions, and reply timeline together.

### 2. R&R Custom Homes (cutting abstract polish language)

**Before (current site):**
> On /process, I paired custom architectural elevation drawings with each stage from discovery and budget planning through handover, giving visitors a concrete picture of how a build unfolds. On the engineering side, I tightened image sizing, typography loading, and layout reservations across desktop and mobile to eliminate cumulative layout shift, verifying every route with automated Playwright checks.

**After:**
> The process page walks buyers through the five phases of a custom build by drawing one house from early sketch to finished elevation. Every route reserves layout space for its lead photo and inquiry form before JavaScript runs so headlines show up immediately and the page does not jump while images load.

### 3. ThorDDD (naming the real bug and numbers)

**Before (current site):**
> Hard-coding pixel offsets fails the moment you rearrange a monitor or change Windows DPI scaling. ThorDDD reads each monitor's real bounds, converts them into physical pixels, identifies both Android displays over ADB, and launches an isolated scrcpy stream for each panel at up to 120 Hz.

**After:**
> My first version was a batch script with a hardcoded vertical offset (`BOTTOM_WIN_Y = 1080`). It broke the day I moved my second monitor to the left. I rebuilt it as an Electron app that converts Windows monitor bounds into physical pixels under DPI scaling, overrides the lower Android screen to 720 by 1920 at 200 dpi over ADB, and runs two scrcpy streams at up to 120 Hz.

### 4. Corp (trading brochure tone for real numbers)

**Before (current site):**
> Instead of hiding agent work behind a spinner, every thread logs files read, edits made, helper spawns, and test failures in order. Keeping that trace readable meant I could step in when an assumption drifted, rather than reviewing a huge diff blind at the end.

**After:**
> Early versions of Corp broke because agents coordinated each other through mail threads. In two days, 86% of 2,636 agent messages were proof relays while 18 finished requests never reached me, and agents made 1,065 edits to company docs against 299 edits to actual app screens. I moved routing, worktree isolation, and release checks into deterministic code and made every thread show its real file reads, tool outputs, and test runs in order.

### 5. Thock & Co. (concrete measurement over vibes)

**Before (current site):**
> Recording a single switch and then a stretch of normal typing usually exposes the exact frequency peaks your ear misses while soldering or swapping plates.

**After:**
> Adjectives like "clacky" and "creamy" fall apart when someone tries to compare two builds. I wrote an in-browser acoustic module (`acoustics.ts`) that measures peak frequency, decay time, and spectrum across six builds so visitors can overlay two boards, test individual keys, or record their own keyboard locally with zero audio uploads.
