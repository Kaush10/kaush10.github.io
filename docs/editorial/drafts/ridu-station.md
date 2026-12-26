# Ridu Station

**Summary:** A local-first SwiftUI companion for Zenless Zone Zero on iPhone and Apple Watch, built around daily Battery Charge tracking, Drive Disc grading, and a searchable Codex.

- **Role:** Creator, Designer, and SwiftUI Engineer
- **Year:** 2026
- **Scope:** Native SwiftUI iOS and watchOS app, `StationDesignKit`, custom Metal visor shader, WidgetKit, Live Activities, and local-only HoYoLAB sync
- **Links:** [Website](https://kaushrajesh.com/ridu-station/) · [Source](https://github.com/Kaush10/ridu-station)

---

I built Ridu Station because I kept opening Zenless Zone Zero just to check my Battery Charge and do cap math in my head. I wanted a native iPhone and Apple Watch tool that felt like a piece of hardware from the game rather than a web wrapper, stayed completely local on device, and opened straight to the few numbers you actually check every day.

The app is written natively in SwiftUI, WidgetKit, and watchOS, backed by my own `StationDesignKit` package and a custom `VisorHatch.metal` shader for the opening visor boot sequence. Designing directly between Paper specs and SwiftUI on real iPhones meant tuning details you only notice in your hand. I dialed back flash brightness so the chrome highlight does not clip, trimmed subtraction borders that looked too chunky, pulled default typography back to SF Pro where stylized display text hurt legibility, and made the daily engagement bar play its fill animation once when your progress increases instead of replaying every time you open the screen.

On Today, most of the daily signal sits inside a three-detent Top Drawer topped with a segmented LCD drum. Pull down once for Battery Charge, exact time to full, and one-tap HoYoLAB check-in, and pull down again for activity history. Below the drawer, the main chart tracks the Inter-Knot Pass across 29 daily cycling tickets, and switching between active event cards and the pass clears screen-glow effects cleanly so the pass reads like a card instead of a lit monitor.

In Agents, the Drive Disc screen arranges all six graded disc slots around the equipped W-Engine above active set bonuses, such as four-piece Yunkui Tales with two-piece Branch & Blade Song on Yixuan or four-piece Feathered Fate with two-piece Freedom Blues on Remielle. A bare SSS grade never tells you what to farm next, so tapping into a build isolates the weakest disc and shows exactly where substat rolls landed, including wasted rolls into flat HP and remaining upgrade headroom. Beside Agents, the Codex organizes W-Engines, Drive Disc sets, Bangboos, and Agents into searchable shelves with owned counts at the top. Opening a W-Engine like Qingming Birdcage shows base stats, who has it equipped, and passive scaling from R1 to R5.

Privacy and restraint shaped the rest of the architecture. There is no Ridu Station backend server. The iPhone talks directly to HoYoLAB and public catalog feeds, your session token stays inside the iPhone Keychain, and Home Screen widgets, Lock Screen complications, and the Apple Watch companion read only the latest synced game snapshot and timestamp. Live Activities stay off until they are actually useful, with the Battery Charge Live Activity appearing only during the final four hours before cap.

---

<!-- Evidence & Verification Notes
- Sources:
  - Local `ridu-station` repository: `README.md`, `Packages/StationDesignKit`, `Packages/StationPublicUI` (`TodayScreen.swift`, `TodayInstrument.swift`, `TodayEngagementRow.swift`, `TodayPass.swift`, `VisorHatch.metal`, `VisorBootChoreography.swift`, `DriveDiscInspectBoard.swift`, `WEngineInspectBoard.swift`, `CodexInstrument.swift`), `Apps/RiduStationWatch`.
  - Verified Mac Claude design prompts (Dec 6 to Dec 7, 2026): flash brightness tuning, chrome shine motion, subtraction border weight & SF Pro readability call, removing white CRT glow between events card and pass card, one-shot engagement fill animation when progress increases without replaying, deeper saturation tuning for Top Drawer battery slab.
  - Current `src/content/projects/ridu-station/copy.json` (sanitized fixture examples: Yixuan with 4pc Yunkui Tales + 2pc Branch & Blade Song, Remielle with 4pc Feathered Fate + 2pc Freedom Blues, Qingming Birdcage R1 to R5, 29 daily cycling tickets, 4-hour Battery Live Activity threshold).
- Strict public showcase compliance check:
  - Covered ONLY Today, Agents (Drive Discs), Codex, Watch, Widgets, and `StationDesignKit`.
  - ZERO mentions of restricted tabs, account IDs, or private account data.
- Open items for Kaush before live publish:
  1. Confirm keeping the sanitized fixture examples (`Yixuan`, `Remielle`, `Qingming Birdcage`).
-->
