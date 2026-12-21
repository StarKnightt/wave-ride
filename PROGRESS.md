# wave ride: progress

**Next step:** see the bottom of this file ("Where it stands").

```
WORLD:      a reef pass off a high tropical island, a big hollow left breaking over coral
TIME:       late morning in the trade winds, clean air, small cumulus, sun 41 degrees up behind the wave
HERO SHOT:  deep in the barrel, the wall glowing green-blue, dolphins swimming inside it
DIRECTION:  world-taste no. 6, tropical island noon, with the sun lowered and moved behind the wave so it shines through
CAMERA:     on the board, wide action-camera lens; one drone view to show the size
DIALS:      REALISM 9 · DENSITY 6 · LIFE 7
```

Never: dark, stormy, a surfer, a held empty shot, a downloaded picture, model or sound.

## Planned shots

| Shot | View name | References | What makes it real |
| --- | --- | --- | --- |
| Deep in the barrel | `barrel` | refs/barrel | dark base to bright roof, fine hoops along the tube, white lip curtain |
| Looking up at the lip | `lip` | refs/lip | thin sheet with sky through it, torn white edge, drops |
| The exit | `exit` | refs/exit | open shoulder, choppy flat, island ahead |
| The drone | `drone` | refs/drone, refs/exit | lip mass, plume taller than the wave, reef showing through |
| Dolphins in the wall | (stage 2) | refs/dolphins | dark shapes seen through lit water, countershading, tail beat |

## How it works

- The wave stands still in a frame that travels with the curl: x along the crest (+ = open shoulder), y up, z to the beach.
  Water, foam and spray run through it. `src/core/env.js` has the sun and the speed.
- `src/wave/shape.js` the cross-sections, `field.js` the sheet and a 3D field (distance to water, metres of water the
  sun crossed, sky seen), `water.js` the shading: rays are bent and marched through the wave.
- `src/fx/spray.js` spray as a pure function of time. `src/ocean/` the chop. `src/sky/` sky and clouds. `src/world/island.js`.

## Checks

| Command | What it tells |
| --- | --- |
| `node tools/shot.mjs --name x --size 1920x1080 --views barrel,lip,exit,drone --bench` | stills and frame time |
| `node tools/check.mjs` | world-check against refs/ |

Frame times only count when no game is running on this PC: check `nvidia-smi` first.
