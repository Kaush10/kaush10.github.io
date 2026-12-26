# Ridu Station

A local-first SwiftUI companion for Zenless Zone Zero on iPhone and Apple Watch. Track Battery Charge, inspect Drive Disc builds, and browse the Codex without a backend server.

[Website](https://kaushrajesh.com/ridu-station/) · [Write-up](https://kaushrajesh.com/projects/ridu-station/) · [Privacy](PRIVACY.md) · [Support](https://kaushrajesh.com/ridu-station/support.html)

![Ridu Station Today screen on iPhone showing Battery Charge, daily check-in, and Inter-Knot Pass tracking](docs/screenshots/today.png)

I built this because I kept opening the game just to check my Battery Charge and do cap math in my head. Everything runs natively in SwiftUI, WidgetKit, and watchOS, with a custom Metal shader (`VisorHatch.metal`) for the opening visor and a local `StationDesignKit` package behind every screen.

## What it does

- **Today.** Pull down the three-detent Top Drawer for Battery Charge, exact time to full, daily rituals, and one-tap HoYoLAB check-in. Below the drawer, track the Inter-Knot Pass across 29 daily cycling tickets and browse active events and redemption codes.
- **Agents.** Inspect six graded Drive Disc slots around the equipped W-Engine above active set bonuses, such as four-piece Yunkui Tales with two-piece Branch & Blade Song on Yixuan or four-piece Feathered Fate with two-piece Freedom Blues on Remielle. Tap any disc to see effective substat rolls, wasted rolls like flat HP, and which slot to farm next.
- **Codex.** Search W-Engines, Drive Disc sets, Bangboos, and Agents with owned counts at the top. Open a W-Engine like Qingming Birdcage to check base stats, equipped agent, and passive scaling from R1 to R5.
- **Widgets, Live Activities, and Watch.** Home Screen widgets, Lock Screen complications, and the Apple Watch app read the latest synced snapshot. The Battery Charge Live Activity stays off until the final four hours before cap.

![Ridu Station Agents Drive Disc inspection and Codex shelves](docs/screenshots/agents-codex.png)

## Privacy

There is no Ridu Station server. Your iPhone connects directly to HoYoLAB and public catalog feeds. Your HoYoLAB session stays inside the iPhone Keychain, and widgets, Live Activities, and Apple Watch receive game snapshots only.

## Build locally

Requires macOS and Xcode with iOS and watchOS SDKs.

```sh
python3 scripts/generate-project.py
open RiduStation.xcworkspace
```

Core Swift packages live under `Packages/` (`StationDesignKit`, `StationPublicUI`, `StationPublicWidgets`), app targets under `Apps/`, and widget extensions under `Extensions/`.

## License

See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

<!-- Editorial Notes (strip before pushing to Kaush10/ridu-station)
- Replaces synthetic hardware SVG drawings (`hero-light.svg`, `glance-light.svg`, `flow-light.svg`) with real app screenshots (`docs/screenshots/today.png`, `docs/screenshots/agents-codex.png` — capture from sanitized fixture mode before swapping).
- Strict public showcase compliance verified: Today, Agents (Drive Discs with sanitized Yixuan/Remielle fixtures), Codex, Watch, and Widgets ONLY. Zero mentions of restricted tabs, account IDs, or private account data.
-->
