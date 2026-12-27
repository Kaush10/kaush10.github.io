# Studio models

Python scripts that model the `/world/` studio, bake its light and write `public/world/models/`. Units are metres in three.js axes: y is up and z points at the viewer.

```sh
blender --background --factory-startup --python-exit-code 1 --python assets/blender/build.py -- --draft
```

`--draft` bakes small and rough, for a look at a change. Leave out `-- --draft` for the files that ship. Blender 5.3 with a supported GPU takes a few minutes.

- `kit.py`: shapes with real bevels, and the step that turns them into meshes.
- `plan.py`: where the walls, the stations and the lamps are. It reads `src/components/world/room.json`, and so does the page.
- `joinery.py`: cabinets, reeds, records and books that more than one wall uses.
- `materials.py`: every surface and its texture, drawn in code.
- `room.py`, `furniture.py`, `desk.py`, `rig.py`, `keyboard.py`, `music.py`, `games.py`: one file per model.
- `stages.py`: the laptop, display, phones and handheld on `/work/`, rendered by `scripts/render-stages.mjs`. `screens/` holds the first frame of each film, and ThorDDD's two wallpapers.
- `film.py`: puts the light and the screens into a film of the laptops themselves, which `stages.py` draws for Vinskal.
- `build.py`: bakes six light sources apart from each other, so that the page can recolour them, and exports.

What stands on a side wall is a child of a frame called `music` or `games`, with x along the wall and z out of it. `src/components/world/studio.ts` finds moving parts by the names given here.
