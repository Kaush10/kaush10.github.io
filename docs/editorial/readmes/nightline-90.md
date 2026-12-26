# NIGHTLINE 90

A rainy night expressway racer for the browser, running a 40 km loop from Schaumburg past O'Hare, through the Jane Byrne Interchange and Lower Wacker Drive, and up Lake Shore Drive.

[Play NIGHTLINE 90](https://kaushrajesh.com/nightline-90/) · [Project page](https://kaushrajesh.com/projects/nightline-90/)

![NIGHTLINE 90 driving through the Loop in the rain](docs/screenshots/loop.png)

Thread close to traffic to build your chain multiplier, recover boost, and mend chassis damage. Flash your headlights (`H`) at slower cars and they signal and move right when a lane opens. Sign in through [kslop](https://github.com/Kaush10/kslop) to carry your career saves and best-run ghost between devices.

## Controls

| Action | Keyboard | Gamepad | Touch |
| :--- | :--- | :--- | :--- |
| Steer | `A` `D` or arrows | Left stick | Slide left thumb |
| Gas and brake | `W` `S` or arrows | Triggers | Hold Gas or Brake |
| Boost | `Shift` | `A` | Slide up from Gas, or tap Boost |
| Flash headlights | `H` | `X` | Lights |
| Camera view | `C` | `Y` | View button |
| Photo Mode | `P` (press `Enter` to save 4K PNG) | | Photo |
| Pause / Restart | `Esc` / `R` | Menu / View | Pause menu |

## Run locally

```sh
npm install
npm run dev
```

Run `npm test` and `npm run build` to verify the simulation, save migration, and static bundle.

<!-- Editorial Notes (strip before pushing to Kaush10/nightline-90)
- Cuts the previous 150+ line gameplay manual (car upgrade trees, exact meter thresholds, lane split tables) down to ~35 lines anchored on real driving media, core controls, and run commands.
- Capture/confirm real screenshot path `docs/screenshots/loop.png` before swapping live README.
-->
