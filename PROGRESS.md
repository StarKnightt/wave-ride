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

### Round 3 (the film): "a good game trailer", 11 major, 3 minor

| # | Worst first | What was done |
| --- | --- | --- |
| 1 | MAJOR water on the lens is a ripple filter | uneven tongues of water, soft blur |
| 2 | MAJOR dolphin's tail and rear | new tail stock, flukes grow out of it |
| 3 | MAJOR dolphin's head | deeper forehead, jaw line, eye patch |
| 4 | MAJOR lip edge like torn paper | thick, round, full of air at the edge |
| 5 | MAJOR drone looks like a 3D model | uneven crest, the lip throws and a section breaks ahead during the shot, more spray |
| 6 | MAJOR next wave a glass slab | uneven height, foam at its foot, crest feathers |
| 7 | MAJOR jumping dolphins pasted in | spread out in time, with splashes |
| 8 | MAJOR board cut off and floating | reframed, water round the rails |
| 9 | MAJOR mist with hard edges in the squeeze | fades near the camera |
| 10 | MAJOR carve spray is cotton balls | smaller drops, thrown sheets |
| 11 | MAJOR lens drops are grey discs | they bend the picture |
| 12-14 | tube shots alike, white squiggles, flat island | camera heights differ, squiggles thinned, island shaded |

### Round 4 (the film, the last one allowed): "a good console game or game trailer", 8 major, 6 minor

| # | Worst first | What was done |
| --- | --- | --- |
| 1 | MAJOR main dolphin toy-like | deeper in the wall as a lit silhouette (as WAVE-GO says), new beak, fins and flippers, darker skin |
| 2 | MAJOR no sun in the key moment | sun patch and shafts behind them, light on the back only |
| 3 | MAJOR wall airbrushed, hairy | glassy and rough patches |
| 4 | MAJOR next wave like gelatin | less light net, broken crest, holes in the lip closed |
| 5 | MAJOR distant spray cotton balls | drawn out along the wind; still puffy in places |
| 6 | MAJOR jumping dolphins pasted in | side on, more drops; still dark and stiff |
| 7 | MAJOR board does not touch the water | foam and shade where it meets the wall |
| 8 | MAJOR island a green game hill | haze, trees, rock |
| 9 | same tube framing | lower camera in the squeeze |
| 10 | last shot starts slowly | the wave is taller from the start |
| 11 | lens drops game-like | fewer, bigger, softer |
| 12 | dark block in the exit | it was water on the lens: weaker and shorter |
| 13 | drone wave too clean, chalk-line wake | not fixed |
| 14 | exit drops like snow, wall foam flickers | not fixed |

**Round 4 was not clean, and no critic has seen the fixes made after it.**

## Last fixes before the render (FINAL-FIX.md, 22 December)

| Asked | What was done |
| --- | --- |
| no leaping dolphins | gone, with their splashes and sounds. The carve and two seconds of open sun fill the time |
| drone about 2.5 s | 5.2 to 7.7 s, seen from farther away, the white water runs out of the frame on the left |
| sound in sync | `REEL` in src/film/film.js is the cut list. Picture, sound levels and sound events all go through it |
| every cut checked for jumps | the two cuts inside the tube (12.7 and 26.1 s) looked like hops, so those shots now flow into each other |

The check also found a jump that was there before: the board skipped 3 metres at 41.4 s. Fixed, and the hair-wide gap in the water it had
been hiding is closed. The dolphins in the wall match the version before in every number. The film is 47.7 s, 2,862 frames.

## Dolphins on the open water (DOLPHINS-OUT.md, 22 December)

For the ride only. Five dolphins keep pace on the flat water (src/life/sea-pod.js is how they behave, src/life/outside.js how they are drawn).
One critic round:

| Said | What was done |
| --- | --- |
| MAJOR the splash is a white slab with straight edges | two ragged lobes thrown to the sides, smaller and thinner pieces, foam no longer cut off at the foot of the wave |
| MAJOR a hard white band on breathing dolphins | thin broken bubbles instead |
| breathing backs look matt | tighter wet highlights |
| too blurred under water | less blur, darker backs |
| little water off the body in flight | strings and rags of water in the first half second |
| they crowd each other and dart sideways | they keep apart, sideways speed is limited |
| leaps seen from behind or off screen | leaps are picked to cross the view. Some still peak off screen |

The same critic looked again: both majors gone, no new ones.

## Where it stands

Done. The film is rendered (media/wave-ride-film-x.mp4, 47.7 s) and checked, and DONE.md is written. All commits are local, nothing is pushed.

**Next step:** none. Publishing is described in DONE.md.
