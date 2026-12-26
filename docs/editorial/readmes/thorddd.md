# ThorDDD

Dock both screens of an Ayn Thor across your Windows monitors over a single USB cable.

[Project page](https://kaushrajesh.com/ThorDDD/) · [Write-up](https://kaushrajesh.com/projects/thorddd/)

![ThorDDD Companion showing connected Ayn Thor, monitor assignments, and Start Dual-Screen](docs/screenshots/ready-dark.png)

Plug in your Ayn Thor over USB and click **Start Dual-Screen**. ThorDDD converts your Windows monitor bounds into physical pixels under DPI scaling, overrides the lower Android display to 720 by 1920 at 200 dpi so it renders horizontally on Windows, and opens two isolated `scrcpy` streams. On a single-monitor laptop, both screens open side by side.

## Presets and recovery

Pick a preset before starting, or save per-game bitrates, codecs, and monitor layouts as named profiles in **Preferences** and switch them from the system tray.

| Preset | Refresh | Top / bottom bitrate | Audio |
| :--- | ---: | ---: | :--- |
| Balanced | 60 Hz | 48 / 24 Mbps | Opus |
| Competitive 120Hz | 120 Hz | 64 / 32 Mbps | Raw PCM |
| Maximum 99M (default) | 120 Hz | 99 / 48 Mbps | Raw PCM |

The top stream carries audio and UHID controller input, and sessions open on a dedicated Windows virtual desktop by default. Every display and desktop change is written to a session journal; if the cable gets pulled or the app crashes, reopening ThorDDD cleans up the Windows side and restores the Thor's Android defaults automatically. **Diagnostics** also has pre-flight checks, a redacted log copy button, and one-click **Restore Thor Display Defaults**.

## Quick start

Requires Windows x64, Node.js 22.12 or newer, a USB data cable (USB 3 recommended for 120 Hz), and USB debugging enabled on the Ayn Thor. Bundled Windows binaries (`adb.exe`, `scrcpy.exe`, `VirtualDesktop11-24H2.exe`) live in `bin/`.

```powershell
git clone https://github.com/Kaush10/ThorDDD.git
cd ThorDDD
npm --prefix app ci
npm --prefix app run build
$env:ELECTRON_RUN_AS_NODE = $null
.\app\node_modules\.bin\electron.cmd .\app
```

Press **Ctrl + Shift + Q** or click **End Session** before unplugging. Closing the window leaves ThorDDD in the tray if auto-dock is turned on. If you used the older `ThorDock.bat` script, copy your old `config/settings.txt` into place before first launch to import supported settings once.

## Development

The Electron main process (`app/src/main/`) runs the docking engine (`app/src/core/`), and the React UI (`app/src/renderer/`) talks through `app/src/preload/`. Pass `--demo-state=ready --demo-theme=dark` to run the UI without hardware attached.

```powershell
npm --prefix app run typecheck
npm --prefix app test
npm --prefix app run test:desktop
python -m unittest tests/test_thordock.py -v
```

## License

[MIT](LICENSE). Bundled tool licenses are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

<!-- Editorial Notes (strip before pushing to Kaush10/ThorDDD)
- Drops synthetic hero and architecture SVGs (`docs/hero-*.svg`, `docs/architecture-*.svg`) in favor of real app screenshots (`docs/screenshots/ready-dark.png`).
- Keeps all verified preset numbers, CLI commands, and recovery facts without the long legacy batch-variable table.
-->
