# Wave check

Only the wave, the barrel, light through the water, foam, spray, sky and a far island. No board, dolphins, film, controls or
sound yet. All four stills are straight from the page at 1920x1080, same moment (t = 20 s), nothing retouched.

| Deep in the barrel | Looking up at the lip |
| --- | --- |
| ![barrel](stills/wave-check/barrel.png) | ![lip](stills/wave-check/lip.png) |

| The exit | The drone view |
| --- | --- |
| ![exit](stills/wave-check/exit.png) | ![drone](stills/wave-check/drone.png) |

## Speed

RTX 4060, 1920x1080, "high" setting, headless Chrome on WebGPU, adapter confirmed as NVIDIA. No game was running, only the
usual desktop programs. 60 fps allows 16.7 ms.

| View | ms per frame |
| --- | --- |
| barrel | 7.0 |
| lip | 5.4 |
| exit | 5.5 |
| drone | 9.8 |
| from the flats | 9.1 |

world-check in a live page: 133 fps, slowest 5% of frames at 15 ms, nothing under "Must fix". It still says barrel and exit
are more saturated than the reference photos, and that lip and exit have less contrast.

## What the critic said (a separate agent, 2 of 4 rounds used)

- Round 1: "a good game cinematic", 6 major faults, first of all a wall that looked like smeared paint.
- Round 2: "a very good game trailer", 5 major faults: streaky wall, torn edges in the wall, cotton white water, a fluffy
  rope along the lip, broken lip corner.
- I worked on all of those after round 2, but **no critic has seen the result yet**. The stills above are from after that work.
  Every point is in PROGRESS.md.

## What still looks fake

1. **White water.** It has lumps and shadow now, but up close it is still closer to snow than to exploding water. Weakest part.
2. **The wall is still streaky** from close up. The fine ribs are right, the soft blotches behind them are too soft.
3. **The lip's edge** is smoother than a real one. It needs fingers and hanging threads. In places the spray hides this, in
   places it does not.
4. **A faint line across the wall** where the ray through the water runs out of steps (see lip, lower left; exit, left).
5. **The wave holds its pose.** Water, foam and spray run through it, but the shape itself hardly changes over a few seconds.
6. **The island** is one green with soft detail.
7. **Too clean for a GoPro:** no lens distortion, no drops on the lens, no shake. Planned with the board and the film.

## To go on

Put a file called WAVE-GO.txt in this folder. Anything written in it I will follow first.
