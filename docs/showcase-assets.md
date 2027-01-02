# Project assets for kaushrajesh.com

One published slug appears in three places. Prepare the files for all three before removing `draft: true`.

| Route | What the visitor sees | Files to ship |
| --- | --- | --- |
| `/` | An illustrated print at rest. The stage from `/work/` fades in over it and plays on hover or keyboard focus | `scripts/prints/<slug>.svg` and `public/prints/<slug>.webp` |
| `/work/` | A device with a projected film, a full-bleed scene or a still | `public/stages/` and device placement in `src/components/paper/stages.json` |
| `/work/<slug>/` | A case study with an accessible hero and captioned frames | `src/content/projects/<slug>/` |

## Rules for every project

These apply to every published project, with no exceptions.

1. **Ship a print and a stage.** The print is `scripts/prints/<slug>.svg`, rendered to
   `public/prints/<slug>.webp` by `scripts/render-prints.mjs` in the light of the horizon.
   The stage is `public/stages/<slug>.*`. One never stands in for the other.
2. **Rest on the print.** Every card on `/` shows its print until someone points at it or
   reaches it from the keyboard. Only then does the stage fade in and its film play.
   A touch screen shows the prints and loads no stage or film.
3. **Show full screenshots in the article.** Every picture on `/work/<slug>/` is the whole app
   or device viewport. Prepare the screen before you capture it: seed the data, close what does
   not belong and wait for it to load. Never crop to a sliver or a narrow strip to hide something.
   Fix the screen and capture it again.

`tests/editorial-covers.test.mjs` enforces the first two. It fails when a file is missing, a stage
shows at rest or a preview does not play. Check the third by eye before you publish.

## Frontend grammar

`src/app/(horizon)/page.tsx` feeds `listPreviews()` to `HorizonShell`.
The rim rises under the name, crosses into eclipse, then hangs above the work strip.
Follow the light in `src/components/horizon/horizon-optics.ts` for new prints and light plates.
White heat fades through amber and rose on one side, steel blue into night on the other.
Keep the glow behind the subject. Leave the type and the screen clear.

Use warm paper `#EEEEEA` and obsidian `#0B0C0E` as art direction.
For exact CSS, `src/app/(horizon)/horizon.css` uses `--bone: #eeeeea` and `--midnight: #090810`.
`src/components/paper/stage.css` holds what the two rooms' stages share, and
`src/app/(paper)/paper.css` pairs `--paper: #eeeeea` with `--ink: #141413`.
Set project names in EB Garamond and row numbers, categories and years in Geist Mono.
Keep the category selector beside the title as text with a chevron.

- Keep the paper.design frame in CSS. Its 1px rules extend past four 5px square corner nodes.
  Leave the frame, navigation and wordmark out of the device render.
- Keep quicklinks bare. No pills, fills, blur, shadows or borders on links or their wrappers.
  Set `stageTone` by the top-right pixels behind the links, independent of the app theme.
  `"light"` uses dark ink. `"dark"` uses `#f4f3ef` at 74% opacity and full strength for current or hovered links.
  Both inks must reach at least 4.5:1. Adjust the plate, crop or shade if either fails.
- Reserve the monochrome Vercel/Resend controls in `src/components/console/` for the Site Console,
  lock gate, quick sheet and editor. Keep status colors inside `.scope` in `console.module.css`.

### Layout and motion

Read `ProjectIndex.tsx`, `ProjectDetails.tsx`, `CategoryMenu.tsx`, `ProjectStage.tsx` and `LiveStages.tsx` in `src/components/paper/`.

| Input and width | Composition | Interaction |
| --- | --- | --- |
| Hover at 900px or wider | 44vw scrolling list, full-height stage on the right | Mouse settles for 60ms. Keyboard focus selects immediately. Keep the old picture underneath until covered. A click, Enter or Space opens the row's details in place, and **Open article** leaves for the page. |
| 700 to 899px, plus larger screens without hover | Two columns of square covers, captions below | Tap through. Keep the subject legible without playback or a wordmark. |
| Below 700px | One column of square covers | Keep the entire device visible. Check the game's focal point in the square crop. |

Keep arrow navigation, menu typeahead and Escape returning focus to the trigger.
With `prefers-reduced-motion: reduce`, show the still immediately and leave the film source unset.
Opened details must fit the list without scrolling at 1312×870 and 1512×870, a browser with and without
a sidebar on a 14-inch MacBook Pro. `src/content/article-limits.mjs` holds the longest summary that does.
`Film` plays only while active, visible and allowed to move. The poster stays if playback fails.

## Choose the stage

Choose a rig that shows how someone uses the product. The model names are visual references
for procedural Blender rigs. Screen proportions and transparent render sizes differ.

| Product | Rig and framing | Screen or film / render | Light plate and `stageTone` | Wordmark |
| --- | --- | --- | --- | --- |
| Web or SaaS, portable workflow | 14-inch MacBook Pro M3 Space Grey reference. Use `laptop` in `graphite-metal`, turned 13°. | 16:10 / 2000×1400 | Horizon rim below, night above, `"dark"` | Off-white |
| Several workflows at once | Showcase. Two Space Black MacBook Pros in one unbroken take, as in Vinskal. | 1512:982 panels / 1920×1920 film | Horizon, drawn into the film, `"dark"` | Off-white |
| Light client site | Turn the aluminium laptop −13° as in RR Custom Homes. | 16:10 / 2000×1400 | Sand, `"light"` | Original dark mark |
| Desktop app or dense workspace | Studio Display on its stand, −15° as in Corp. Add a keyboard only when it explains the product, as in Thock Co. | 16:10 / 2000×1700 solo or 2000×1860 with keyboard | Cream, `"light"` solo. Plum, `"dark"` with keyboard. | Dark title or off-white mark respectively |
| Native iOS | Dual studio iPhones. Float the live phone in front of a complementary static screen, as in Ridu Station. | 23:50 / 1700×1900 | Apricot, `"light"` | Original mark |
| Handheld or companion hardware | Dedicated hardware and dock. Show the AYN Thor on its wedge, both panels and cable visible below the host display. | 1600×900 and 1240×1080 sources / 2000×2240 still | Deep blue, `"dark"` | Off-white title |
| Games and worlds | Full-bleed gameplay without HUD or menus. Keep the subject in the middle 1480×1238, which is what a tall stage and a home card share. | 1920×1792 from the engine, and a 1200×1120 cut / cover fit | `dusk.webp` across the top 220px, `night.webp` over the bottom 34%, `"dark"` | White quicklinks above, original mark below |

For Ridu, allow only Today, sanitized Agents Drive Discs and Codex.
Never show Pulls, Endgame or a UID, even during a transition or on the rear phone.
Inspect the stills, source files destined for publication and every cut.
Recheck timestamps whenever the recording changes.

## Direct the film

Start with the useful result. Seed a credible task in progress, distinct records, sharp logos
and a selected item with a visible consequence. Fix the clock, data and initial selection.
Remove real accounts, private notifications, credentials, loading placeholders and broken images.

Give each shot one action. For a 3.4s search shot, hold the populated view for 0.5s,
enter a query, let the list morph and hold the filtered results for the final 0.5s.
A second shot can reveal an entry animation, a tab change or a menu opening.
Reject continuous scrolling. Use a short eased move only when it reveals the result.

`scripts/shoot-stages.mjs` currently supports web scenes with `url`, `ready`, `seconds`
and optional `scroll: [start, end]` and `press: { second: key }`. It opens twice and waits 1.2s before capture.
For timed interactions or an entrance that would finish during warmup, use a rehearsed
recording via `cuts` or a demo that starts on cue. `press` sends single keys. The script does not click or type.

- Capture web at 1200×750 CSS pixels, 4/3 device scale. Playwright advances its clock
  one frame at a time at 60 fps. Preserve native framing for recorded devices.
  Ridu encodes at 552×1200. Check autonomous animations across takes.
- Convert full-range JPEG BT.601 to limited-range BT.709 before encoding web footage.
  Deliver silent H.264, `yuv420p`, 60 fps, `tv` range and `bt709` primaries, transfer and matrix.
  Check recorded sources separately. Tags alone cannot correct crushed blacks.
- Crossfade adjacent shots for 0.5s. Dissolve the tail into the removed first 0.5s
  so the loop starts on the first settled frame. Watch two loops at normal speed.
- For devices, the capture script saves a frame 0.5s into the first source clip
  to `assets/blender/screens/<slug>.webp`. Render again whenever that frame changes.
  Match the crop, scale, corners and blacks as `<Film>` fades in. Reject a jump or flash.
  Test re-entry too. Playback can resume where it paused.

### Film the laptops themselves

A showcase moves the hardware and the camera, so its film fills the stage and brings its own light.
Vinskal opens on one laptop, brings in a second in light mode, has them trade places, then goes in close.

- `takes` in `scripts/shoot-stages.mjs` films a screen for each laptop at 1344×872 and 1.5 device scale.
  At that width the notch falls between the title and the controls of the app.
- `showcase()` in `assets/blender/stages.py` holds the poses, the seconds they rest and the lights.
  Blender draws each different frame once, about 5 seconds apiece on an M3 Pro. `film.py` then lays the
  screens into the glass. Change a take or the sky and `--resume` reuses the frames of the hardware.
- Keep the laptops inside the middle 67% by 48% at rest. The render measures that box into `stages.json` as
  `across` and `down`, and `.stage-showcase` fits it to the stage. Keep the top fifth dark for the quicklinks.
- The poster is frame 0, in the same square and the same crop. A film that has faded out starts over from it.
  The film is tagged with the sRGB transfer (`iec61966-2-1`). Under a `bt709` tag Chrome shows it up to ten levels off its poster.
- List the slug in `showcases` in `scripts/render-stages.mjs` and `scripts/verify-stages.mjs`. It needs no light plate.

## Publish a new app

Run `npm ci` at the repo root on a fresh checkout. Use current Node 22, Chrome and FFmpeg.
Device renders use Blender 5.3, Cycles CPU, four threads. Set `CHROME_PATH` or
`BLENDER_PATH` if the executables are outside their usual locations.
Use one slug throughout. Replace `field-notes` and its title before starting.
Keep the slug argument on media commands. Omitting it processes the whole collection.

### 1. Register the draft

```sh
slug=field-notes
npm run project:new "$slug" "Field Notes"
```

`scripts/new-project.mjs` creates `src/content/projects/<slug>/index.ts` and refuses collisions.
In `src/content/projects/index.ts`, add `import fieldNotes from "./field-notes";`
and `"field-notes": fieldNotes,` in `projects` at the intended display position.

- Follow `src/content/projects/vinskal/index.ts` and its sibling `copy.json`.
  Keep `title`, `summary`, `links`, `lead` and frame prose in the JSON. Register that copy in
  `src/content/article-copy.mjs` for the article editor when publishing.
- Supply `role`, `year`, `specs.scope`, `stageTone` and `category`.
  Choose Products, Apps & Tools, Web & Client or Experiments.
  Each entry in `links` needs a `label` and an `href` starting with `https://` or `/`.
- Import full-screen WebPs at twice display width. A `PublishedProject` requires
  `hero` with `image` and `alt`. Each item in `frames` also needs `heading`, `paragraphs`
  and `caption`. Both screen types allow `video`. Omit `demo` for a standard gallery.
- Pictures with a caption and no prose go in `plates` in `index.ts`. They follow the closing, films first, and the Site Console doesn't edit them.
- Write it the way Kaush would tell a friend, in 180 to 320 words. The first paragraph says what the
  project is and why it exists. The rest each take one thing Kaush designed or built and say why it mattered.
  Don't narrate what a screenshot shows or explain that its data is made up. Captions fit one line on a phone.
- Leave `closing.heading` empty for this short layout. Every section still needs a paragraph,
  or the Site Console refuses to save the article.
- Run `npm run dev` to inspect `/work/<slug>/`. A draft gets `DraftCover` in the index.
  `src/content/previews.ts` excludes drafts even in development.

A project with nothing to say yet still gets a page. Give it `"project:<slug>": { unwritten: true }`
in `src/content/locks.mjs`, or turn on **Unwritten** in the Site Console. The page then shows the title,
summary, stage, pictures and captions. The lead, headings and paragraphs wait in `copy.json`.

### 2. Prepare the demo and capture

Check the seed, logo resolution, fonts, initial state and privacy before filming.
Use the same selection after a reload. Keep private recordings outside the repo.

| Source | Registration in `scripts/shoot-stages.mjs` | Commands below |
| --- | --- | --- |
| Web demo | Add the slug to `films`. Use visible `ready` text unique to the loaded view. Root-relative URLs resolve under `public/`. | All three |
| Recorded device or game | Add `cuts` with clips containing `file`, `from` and `seconds`, then the FFmpeg filter. Crop out the HUD. | Skip `--look` |
| Still or existing finished scene loop | Supply the screen or scene input directly to the renderer. | Skip capture. Probe any film at its source path. |

```sh
node scripts/shoot-stages.mjs "$slug" --look
node scripts/shoot-stages.mjs "$slug"
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,pix_fmt,color_range,color_space,color_transfer,color_primaries,r_frame_rate "public/stages/$slug.mp4"
```

Inspect `.verify-shots/film-<slug>-<index>.png` before the full web shoot.
`--look` checks framing only. It skips recorded cuts. Probe each finished film.
Set `VINSKAL_DEMO_URL` to film another build of Vinskal's demo.
Compare the file's tags with the encoding targets above. Some existing films omit
primaries or use a different transfer function despite the encoder flags.
Review `public/stages/<slug>.mp4` and the saved screen.

### 3. Render the device or scene

- **Device.** Register the slug in `devices` and `lights` in `scripts/render-stages.mjs`.
  In `assets/blender/stages.py`, copy the closest `STAGES` entry. Match `live` to the moving
  screen name. Omit it for a still. Supply each secondary PNG in the renderer's temporary
  pictures directory, as for `ridu-remielle`. For a static primary screen supply
  `assets/blender/screens/<slug>.webp` unless the renderer already builds it.
- Reuse `assets/blender/kit.py` for bevels and transforms, `assets/blender/materials.py`
  for `PLAIN` finishes and `assets/blender/keyboard.py` for the desk keyboard.
  Keep stage-specific metals in `EXTRA`. Aim rim lights at dark edges and feather the shadow.
- **Scene.** Set the poster source and optional crop in the renderer's `scenes`.
  Match the film path and `focus` in `ProjectStage.tsx` so the still and video crop together.
  Omit `film` for a still. Skip Blender.
- **Brand.** For an image mark supply `scripts/prints/<slug>.png` and set its width as
  a percentage in `MARKS` in `ProjectStage.tsx`. Add the slug to `WHITE` in the renderer
  for off-white ink. Without a `MARKS` entry the stage typesets the title.
  For floating phones, list the slug in `AFLOAT` in `ProjectStage.tsx`.

```sh
node scripts/render-stages.mjs "$slug" --draft
node scripts/render-stages.mjs "$slug" --light
node scripts/render-stages.mjs "$slug"
```

The first two passes are optional. `--draft` writes 40% device proofs and placement JSON
to `.verify-shots/stages/`. `--light` skips Blender but writes production light plates,
shared shades, eligible marks and scene stills. Check the diff. Combining the flags skips both passes.

The final pass writes lossless WebP plates in `public/stages/light/`, marks in
`public/stages/marks/` and the poster in `public/stages/<slug>.webp`.
Devices also get `public/stages/<slug>-1000.webp`. The large file caps width at 2000px.
Commit the generated `stages.json` with the device. Its `ratio` and `shift` fit the render.
The optional `film` holds `width`, `ratio`, `radius`, `perspective`, `x`, `y` and nine
`turn` values. `lay()` builds the CSS `matrix3d` from the camera projection.
Fix misalignment in the camera or screen geometry and regenerate.

### 4. Draw the print and check the home card

Draw the product in `scripts/prints/<slug>.svg`. Match the other prints: 1.35 strokes and the
`.ink`, `.paper`, `.cut` and `.fine` classes. Add a `covers` entry in strip order in
`scripts/render-prints.mjs`. Set `drawing` to width, right offset and top offset.
Use `mark` for a PNG width or `text` for a title. The print is ink on a clear ground, and the strip
paints the light behind it from its place in the row. A game sits on the dark side of the horizon and
carries its own light: add it to `NIGHT_PRINTS` in `src/components/horizon/print-light.ts`, starting
where the print before it ends. Check the light against adjacent prints.

```sh
node --experimental-strip-types --no-warnings scripts/render-prints.mjs "$slug"
```

The 1700×1096 print fills an 850×548 card at twice its size.

The stage fades in over the print, sized by the card's own width in
`src/app/(horizon)/horizon.css`. A device keeps its whole outline inside the frame, above the mark.
Look at the card at rest and with its film running. Placement on `/` and `/work/` is a switch in the
Site Console, with its defaults in `src/content/locks.mjs`.

### 5. Verify the export and open the PR

Remove `draft: true` locally. Update the ordered `slugs` lists in `scripts/verify-stages.mjs`,
`scripts/verify-projects.mjs`, `tests/editorial-covers.test.mjs` and `tests/project-stages.test.mjs`.
Check category counts, first-row playback and film paths. The stage verifier treats
the first six entries and kslop as devices. Update that selection and `stills` for the new lineup.

```sh
npm run lint
npm run build
node scripts/verify-stages.mjs
node scripts/verify-projects.mjs
node --test tests/editorial-covers.test.mjs tests/project-stages.test.mjs
```

Run the timed sweep alone. The stage verifier serves `out/` across four pointer and four touch sizes.
Require at least 4.5:1 under both quicklink inks, 4px device clearance, no edge seams,
no errors and zero layout shift during sweeps and touch checks. It samples six film moments
and resets the shift counter after fonts and images load. Check initial load separately for 0 CLS.
Confirm p95 frame time ≤34ms and max ≤120ms. Touch scrolling must load no film.

Use `node scripts/verify-stages.mjs --shots .verify-shots/stages` for pictures only.
It runs no assertions. Check the new slug with reduced motion, hover, keyboard and repeat visits.
Compare the home strip, square card and live stage with the article at desktop and phone widths.

Open a PR against `main` with the scoped sources, generated files, measured contrast,
timing and before/after views. Exclude `.verify-shots/` and `out/`. After an authorized merge,
`.github/workflows/deploy.yml` publishes the export to GitHub Pages. Check all three live routes.

### SeoulWalk

Its screens and its film are drawn from `scripts/seoulwalk/`. `film.mjs` there holds the one take, its captions and the parts the stage shows.

```sh
node scripts/render-seoulwalk.mjs
node scripts/shoot-stages.mjs seoulwalk
node scripts/render-seoulwalk.mjs --film
node scripts/render-stages.mjs seoulwalk
```

## Next script changes

These changes would reduce the manual steps to one command per slug.

1. Put each slug's rig or scene, media paths, plate, mark and shot list in one manifest.
   Validate once at CLI entry. Derive device and still lists for rendering and verification.
   Keep publication order and `stageTone` in the project registry.
2. Add a per-scene action hook to `shoot-stages.mjs` after warmup. Schedule search,
   tab and menu actions by frame number, beyond the single keys `press` sends. Keep the first and last 30 frames still.
3. Add one slug command to run capture, device or scene render and export checks.
   Fail on missing outputs, mismatched color tags or stale screen geometry before publication.
