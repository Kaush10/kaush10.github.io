# Thock & Co.

**Summary:** My custom mechanical keyboard build archive and photography site, paired with a Three.js desk board and an in-browser acoustic comparison studio at thockco.com.

- **Role:** Builder, Photographer, and Frontend Engineer
- **Year:** 2025 to 2026
- **Scope:** Custom keyboard building and tuning, studio photography, React and Vite static site, Three.js interactive keyboard, Web Audio acoustic comparison, and local keystroke analyzer
- **Links:** [thockco.com](https://thockco.com) · [Source](https://github.com/Kaush10/thock-co)

---

Every board starts on the bench. After soldering or swapping switches, I type a few sentences and tap the space bar on the left, middle, and right. If a stabilizer wire rattles on one side, the keycaps come right back off before a camera ever comes out. Thock & Co. began as a personal log of my own builds, parts lists, lube notes, and photos across six boards: Bauer Lite, Azoth, Azoth Dev, Azoth GMK, Neo Ergo, and NuPhy 65.

Keyboard people spend a lot of time arguing over words like "clacky" and "creamy" that mean nothing once you try to compare two boards. To give visitors something concrete to test, I built an acoustic module in `acoustics.ts` and a key sampler in `KeySampler.tsx`. You can sort all six builds by sound, overlay any two boards on a dual-spectrum chart to compare peak frequency, decay time, and spectrum, and press individual keys like space, enter, shift, and backspace to hear how different key sizes voice. Where a board already has a real typing recording, `SoundTest.tsx` plays that recording directly. While recordings are still being added, the sampler synthesizes per-key voices and travel from the same measured profiles.

I also wanted visitors to compare their own keyboard without sending audio to a server. `recording.ts` lets you record from your mic or drop in an audio clip, detects individual keystrokes locally in the browser, measures peak, decay, and pitch the same way, and plots your board directly against my six builds with nothing uploaded or stored. The commission form plays the same boards and accepts a sound link straight from the studio, so someone asking for a build can point to an exact sound profile instead of trying to describe it in an email.

The rest of the site stays light. At the bottom of the home page, a Three.js keyboard in `Keyboard3D.tsx` with rebuilt Cherry-profile caps reacts to clicks and live typing on your own keyboard, while the arrow keys step through the archive. On the asset side, `scripts/photos.mjs` runs Sharp before dev and production builds to generate 640 px, 1600 px, and 2560 px WebP copies, skipping unchanged originals and loading only the active hero photo on first view so high-resolution board photography does not stall initial load.

---

<!-- Evidence & Verification Notes
- Sources:
  - Local `thock-co` repo (`restructure-hobby` branch) and `Kaush10/thock-co` `main` README + commit log (through PR #19, Dec 23, 2026): six builds (`Bauer Lite`, `Azoth`, `Azoth Dev`, `Azoth GMK`, `Neo Ergo`, `NuPhy 65`), `src/system/Keyboard3D.tsx`, `src/system/KeySampler.tsx`, `src/system/SoundTest.tsx`, `src/lib/acoustics.ts`, `src/lib/recording.ts` (browser-only keystroke detection, nothing uploaded or stored), `scripts/photos.mjs` (Sharp 640 px / 1600 px / 2560 px WebP copies), PR #16 lazy-loading inactive hero photos, PR #18 six-board acoustic matrix & auditionable commissions, PR #19 local sample analyzer and sound-in-link commission handoff, commit `6f3a406` (rebuilt Cherry-profile caps).
  - Preserved Kaush's authentic opening beat from current `src/content/projects/thock-co/copy.json` ("tap the space bar on the left, middle, and right...").
  - Explicitly kept the honest distinction from `Kaush10/thock-co` README between synthesized per-key voicing and real board recordings as they are added.
- PC-only evidence gap (for `GAR-78` Round 2 merge):
  - Windows-side prompt threads from the Dec 2026 acoustic matrix and local sample analyzer PRs (#15 to #19) live on Glassbox, not this Mac. Any specific tuning or hardware anecdotes surfaced by `GAR-78` can be merged in Round 2.
-->
