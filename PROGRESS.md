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

## Critic rounds (a separate agent, never me)

### Round 1 (wave only): "a good game cinematic"

| # | Worst first | What was done |
| --- | --- | --- |
| 1 | MAJOR wall is smeared paint | fine ribs only on the surface, what is seen through it bends with the broad shapes only |
| 2 | MAJOR white water is cotton | bigger lumps, dark hollows, less mist in front |
| 3 | MAJOR lip has no thickness | less powder, turquoise edge shows |
| 4 | MAJOR no strong sun | sun seen through the lip, glitter on the flats |
| 5 | MAJOR roof and curtain look like sky | roof tinted and thickened, threads of foam down the inside of the curtain |
| 6 | MAJOR outline is a clean curve | real lumps in the shape, crest rises and dips |
| 7 | back of the lip like combed hair | softer strands |
| 8 | grey cut-outs on the flats | they were mirrored clouds with hard edges: blurred and tinted |
| 9 | seam between lower and upper wall | reef pattern fades with distance through the water |
| 10 | foam thin and repetitive | sharper lace, more of it near the break |
| 11 | spray all one size | wider range, thrown in bunches |
| 12 | white water meets the flats in a straight line | loose foam ahead of it, uneven front |
| 13 | island like a backdrop | ridge shading, blue haze, broken beach |
| 14 | too clean for a GoPro | left for the film stage |

### Round 2 (wave only): "a very good game trailer"

| # | Worst first | What was done |
| --- | --- | --- |
| 1 | MAJOR streaky wall | streak contrast nearly halved, more mirror in the skin |
| 2 | MAJOR torn edges in the wall | the ray started from the displaced skin but was marched through the undisplaced field; now both agree |
| 3 | MAJOR white water a tidy wedge | uneven front and height, taller bursts in bunches, neutral shadows |
| 4 | MAJOR lip edge a fluffy rope | mist cut and bunched, clear edge shows between |
| 5 | MAJOR broken lip corner | both skins of the lip now move the same way |
| 6 | flat light | darker base, sun core clips |
| 7 | too clean, no camera | left for the film stage |
| 8 | flats like a texture | higher chop, foam gathered in patches |
| 9 | the wave holds one pose | bursts vary; the shape itself still open |
| 10 | clay clouds, plain island | fewer, frayed clouds; island still plain |

Fixes after round 2 have not been judged by a critic yet.

## Where it stands

WAVE-GO.txt received (22 December, notes in it). Built since: the wave bends over time (`src/wave/warp.js`), dolphins inside the wall
(`src/life/`), the board with its wake and spray, the film (`src/film/film.js`, 50 s, a pure function of time), the lens (`src/post/post.js`).
Look at any moment: `node tools/film.mjs --name x --t 0.6,20,36 --size 1920x1080`.

**Next step, in this order:** the ride and the wipeout (`src/ride/`), sound (`src/audio/`), page with star-toast and ?hud=0, README and
.github/workflows/pages.yml, record tool, critic rounds 3 and 4 (a separate agent, with strips of 6-8 frames per shot), world-check,
frame times, RENDER-READY.md, then wait for GO.txt. Never push.
