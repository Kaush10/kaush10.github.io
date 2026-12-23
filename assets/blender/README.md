# Studio models

Python scripts that model the `/world/` studio, bake its light and write `public/world/models/`. Units are metres in three.js axes: y is up and z points at the viewer.

```sh
blender --background --factory-startup --python-exit-code 1 --python assets/blender/build.py -- --draft
```

`--draft` bakes with few samples. Leave out `-- --draft` for the files that ship. Blender 5.3 with a supported GPU takes a few minutes.

- `kit.py`: shapes with real bevels, and the step that turns them into meshes.
- `materials.py`: every surface and its texture, drawn in code.
- `room.py`, `desk.py`, `rig.py`, `keyboard.py`, `music.py`, `games.py`: one file per model.
- `build.py`: bakes six light sources apart from each other, so that the page can recolour them, and exports.

`src/components/world/studio.ts` finds moving parts by the names given here. Keep the numbers that `artifacts/music.ts` and `artifacts/games.ts` share with these files in step.
