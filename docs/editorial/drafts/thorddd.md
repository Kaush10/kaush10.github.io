# ThorDDD

**Summary:** A Windows desktop app that docks both screens of an Ayn Thor handheld across desktop monitors over a single USB cable, with crash-safe display recovery.

- **Role:** Creator, Designer, and Windows Engineer
- **Year:** 2026
- **Scope:** Electron and React desktop app, ADB display overrides, dual `scrcpy` streams at up to 120 Hz, physical-pixel monitor mapping, and journaled crash recovery
- **Links:** [Project page](https://kaushrajesh.com/ThorDDD/) · [Source](https://github.com/Kaush10/ThorDDD)

---

I wanted to close my Ayn Thor, plug in one USB cable, and play with the top screen on my main Windows monitor and the bottom screen on the display below it. My first version was a `ThorDock.bat` script with a hardcoded vertical window offset of `BOTTOM_WIN_Y = 1080`. It worked fine until the day I moved my second monitor to the left and broke the whole setup.

Hardcoding pixel offsets fails the second you rearrange a monitor or change Windows DPI scaling. I rebuilt it as a standalone Windows Electron app with the docking engine running in the main process, bundled copies of `adb.exe`, `scrcpy.exe`, and `VirtualDesktop11-24H2.exe`, and a React UI connected through a preload bridge. On launch, ThorDDD queries Windows for each monitor's real bounds, converts them into physical pixels under DPI scaling, detects Android displays 0 and 4 over ADB, overrides the lower panel to 720 by 1920 at 200 dpi so it renders horizontally on Windows, and starts two isolated `scrcpy` streams with audio and UHID controller passthrough on the top stream.

Instead of editing config flags in a text file, you drag screens on a live Monitor Arrangement canvas or click Swap Screens, then pick a quality preset. Balanced runs 60 Hz at 48 and 24 Mbps with Opus audio, Competitive 120Hz runs 120 Hz at 64 and 32 Mbps with raw PCM, and Maximum 99M runs 120 Hz at 99 and 48 Mbps with raw PCM. Named profiles store per-game bitrate, codec, refresh rate, and monitor layouts so you can switch setups from the system tray, and auto-dock starts a session the moment the handheld plugs in. On single-monitor machines, both panels fall back to a side-by-side layout automatically.

The real pain with USB display tools shows up when a cable gets yanked mid-game or an app crashes and leaves your handheld stuck at desktop resolution or an orphaned Windows virtual desktop hanging behind. ThorDDD runs pre-flight checks for ADB, `scrcpy`, the virtual desktop helper, monitor layout, and device authorization before starting, and journals every display and virtual-desktop mutation during an active session. If a run dies unexpectedly, reopening ThorDDD reads the journal, cleans up the Windows side, and restores the Thor's Android display defaults even if another USB device was plugged in afterward. A Diagnostics screen also lets you copy a redacted log bundle or trigger Restore Thor Display Defaults in one click.

---

<!-- Evidence & Verification Notes
- Sources (verified from `Kaush10/ThorDDD` repo):
  - `README.md`: `ThorDock.bat` legacy defaults (`BOTTOM_WIDTH`/`HEIGHT` 720 x 1920, `BOTTOM_DENSITY` 200 dpi, `BOTTOM_WIN_Y` 1080, `TOP_DISPLAY_ID`/`BOTTOM_DISPLAY_ID` 0 and 4); bundled `adb.exe`, `scrcpy.exe`, `VirtualDesktop11-24H2.exe`; presets Balanced (60 Hz, 48/24 Mbps, Opus), Competitive 120Hz (120 Hz, 64/32 Mbps, Raw PCM), Maximum 99M (120 Hz, 99/48 Mbps, Raw PCM); single-monitor side-by-side fallback; UHID controller input; virtual desktop creation and fallback; Electron main (`app/src/main/`), core (`app/src/core/`), preload (`app/src/preload/`), React renderer (`app/src/renderer/`).
  - Verified commits (PRs #15 to #26, Dec 20 to Dec 23, 2026): PR #18 (device selector FSM, restoring journaled Thor when another device is selected, Emergency Restore when a bundled tool is missing), PR #21 (named profiles, live stream health, redacted diagnostics export, tray profile switching), PR #22 (crash recovery at any step, real monitor arrangement canvas, pre-flight readiness), PR #24 (IPC short-path URL fix on Windows).
  - Preserved Kaush's authentic opening beat from current `src/content/projects/thorddd/copy.json` ("Then I moved my second monitor to the left and broke my first script.").
- PC-only evidence gap (for `GAR-78` Round 2 merge):
  - Windows-side prompt threads from building ThorDDD live on Glassbox, not this Mac. All facts above are strictly verified against `Kaush10/ThorDDD` README and PR history; any specific Windows debugging prompts surfaced by `GAR-78` can be layered in during Round 2.
-->
