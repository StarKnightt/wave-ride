# Wave ride: done (22 December 2026)

The film is rendered and the page is finished. Everything is committed locally. Nothing is pushed and there is no GitHub repo yet.

## The film (47.7 s, 1920x1080, 60 fps, with the page's own sound)

| File | Use it for | Size |
|---|---|---|
| `F:\wave-ride\media\wave-ride-film-x.mp4` | **posting on X** (H.264 High yuv420p, 46 Mbps, AAC 48 kHz 256k, faststart) | 263 MB |

It stays on this PC and out of git, because GitHub refuses files over 100 MB.

## Run it

Open `F:\wave-ride\index.html` in Chrome or Edge. Or:

```powershell
cd F:\wave-ride
pnpm dev      # live development server
pnpm build    # rebuilds index.html after a change
pnpm record   # renders the film again (about 30 minutes of full GPU)
```

Add `?hud=0` to the address for a clean picture with no buttons.

**Riding:** A or left arrow climbs, D or right arrow drops, W pumps for speed, Space crouches, C camera, R starts over, M sound.

## Your last fixes

1. **The leaping dolphins are gone,** with their splashes and sounds. The carve and two seconds of open sun fill the time.
2. **The drone shot is 2.5 s** (5.2 to 7.7 s). It is seen from farther away and the white water runs out of the frame on the left.
3. **The sound follows the new timing.** Picture and sound now read the same cut list.
4. **Every cut is checked,** and that led to three changes you did not ask for:
   - Two cuts inside the tube, at 12.7 and 26.1 s, looked like the picture hopping. Those shots now flow into each other, so the film has three cuts left.
   - The board skipped 3 metres at 41.4 s. That was in the film before. Fixed.
   - Behind that skip was a hair-wide gap in the water. Closed.

The dolphins inside the wall are exactly as they were: I compared their positions and movement with the version before.

## Checked

- **The film file:** 2,862 frames, no black or frozen frames, no silent gaps, no jump where the rendered pieces join. The only sudden changes are the three cuts.
- **Sync:** the sound in the file matches the page's soundtrack to the sample, and the spit and the carve land on their sounds.
- **Colours:** four frames of the film match the page.
- **Sound level:** -15.1 LUFS, peak -0.7 dB.
- **60 fps on the RTX 4060:** at 27 moments of the film the page needs 14.6 ms per frame or less at 1920x1080; 60 fps allows 16.7.
- **Riding:** 9.9 ms per frame on average, 99% at or under 15.1 ms. All keys, both views, the restart and the wipeouts work.
- **World-check:** nothing it calls a must-fix.
- **The page** opens straight from disk without errors.

## Not checked

- **The critic's last round was not clean.** Round 4, the limit you set, still found 8 major problems and called it a good console game or game trailer. I worked on all 8, but no critic has judged those fixes or this last cut, only me.
- **Nobody has listened to the sound.** I only measured it. Please listen once before you post.
- **Only this PC has run it.**
- **The GitHub Pages setup** has not run, because that needs the repo.

## What is still weak, biggest first

1. **It looks like very good computer graphics,** not like GoPro footage. The barrel and the burst at the exit come closest.
2. **White water in the drone shot** is still a little like snow, and a few loose puffs hang above it.
3. **Spray** behind the lip and over the last wave can look like puffs, and the drops at the exit like snow for a moment.
4. **The next wave** at the end is smooth and glassy.
5. **The island** is simple.
6. **The colours** are stronger and the contrast softer than in the reference photos.

## To publish

1. Create an empty repo called `StarKnightt/wave-ride`.
2. In its Settings, under Pages, set the source to **GitHub Actions**. Do this before the push, or the first deploy fails.
3. Push `main`. The page then goes live at https://starknightt.github.io/wave-ride/
