---
name: project-showcase
description: Create or refresh a portfolio project's 3D device or cinematic still, looping film and project page. Use when adding an app, game or hardware project to this site.
---

# Build a project preview

Read `docs/showcase-assets.md` in the target checkout. Use its stage table, source paths
and verification thresholds. Check the current scripts before changing an existing project.

Every published project needs both a print for `/` and a stage for `/work/`. A card on `/` always
rests on its print and plays the stage only on hover or keyboard focus. Every article picture is a
full, prepared screenshot of the app or device viewport, never a sliver cropped to hide something.

## Establish the brief

1. Identify the slug, title, category, public demo or recording and the task worth showing.
   For a refresh, keep the existing slug and inspect all three published placements.
2. Choose the rig that explains the task. Use a laptop or display for desktop work,
   paired phones for iOS, the actual hardware for a companion app or a HUD-free game scene.
3. Choose a resting frame, one action and the visible result. Pick a complementary rear
   screen for paired phones. Set `stageTone` from the area under the quicklinks.

## Check the source

Use approved public material or a seeded demo. Freeze dates, selection and data.
Check that logos, fonts and images have loaded. Exclude real accounts, credentials,
private notifications and identifiers. Inspect cuts and secondary screens before export.
For Ridu Station use only Today, sanitized Agents Drive Discs and Codex.
Reject Pulls, Endgame and any UID. If safe footage is missing, keep the draft local
and report which shot needs replacement. A draft flag cannot hide committed files.

## Produce the assets

Set `slug` to the project's lowercase slug. Run only the steps for the selected source.

1. For a new project run `npm run project:new "$slug"`. Register the draft in display
   order. Add the case study, imported hero, frame captions, alt text and verified links.
2. Register the shots, rig or scene, light and mark per the playbook.
   Reuse the nearest composition. Keep the frame and quicklinks in CSS.
3. For web, run `node scripts/shoot-stages.mjs "$slug" --look` and inspect each image.
   For interactions use a timed demo or a recorded cut. Reject continuous scrolling.
4. Run `node scripts/shoot-stages.mjs "$slug"` for registered films or cuts.
   Inspect two loops, the first settled frame and the black levels. Require 60 fps,
   limited-range BT.709 and a half-second dissolve with still endpoints.
5. For a device, inspect `node scripts/render-stages.mjs "$slug" --draft` output.
   Run `node scripts/render-stages.mjs "$slug"` for the final device or scene.
   Keep the generated projection with its render. Never tune the matrix by hand.
6. Draw `scripts/prints/$slug.svg`, add its `covers` entry and run
   `node --experimental-strip-types --no-warnings scripts/render-prints.mjs "$slug"`.
   Check the print beside its neighbors, then the stage over it on hover.
7. Update verifier and test lists, counts and playback expectations. Remove the draft
   flag locally only when the three placements have their assets.

## Verify before publication

Run each check against the same checkout. Keep other work off the timed sweep.

```sh
npm run lint
npm run build
node scripts/verify-stages.mjs
node scripts/verify-projects.mjs
node --test tests/editorial-covers.test.mjs tests/project-stages.test.mjs
```

- Inspect `/`, `/work/` and the article on desktop, tablet and phone.
  Require a print on every home card at rest, readable square crops, intact hardware, 0 CLS and no playback on touch scroll.
- Require bare quicklinks at 4.5:1 or better. Check focus, filters and reduced motion.
  Reject a blank frame, visible loop seam or jump when the film appears.
- If a check fails, fix the source and regenerate affected files. Report skipped checks.
  Screenshots alone do not verify playback, contrast or timing.

## Hand off

List the assets, measured results, routes checked and any remaining gaps.
Keep raw takes and local proofs out of the commit. Open a PR or deploy only when authorized.
