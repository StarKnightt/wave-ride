# Ready to render: wave ride

> **Changed since this was written (22 December, FINAL-FIX.md):** the leaping dolphins are gone, the drone shot is 2.5 seconds, and the film is 47.7 seconds. The text and stills below show the film before that. What was rendered is in DONE.md.

**To start it:** create `F:\wave-ride\GO.txt`.

```powershell
New-Item F:\wave-ride\GO.txt
```

The final film has not been rendered. Nothing has been pushed and no GitHub repo has been created.

**What it is:** a ride deep in the barrel of a giant reef wave on a bright day. A short drone shot shows its size, then dolphins swim inside the wall beside the board, the tube spits you out into the sun, you carve once, two dolphins leap, and the next big wave stands up ahead. No surfer anywhere. You can also ride it yourself.

**Length:** 50 seconds, 1920x1080 at 60 fps (3,000 frames), with the page's own sound.

**Render time:** about 40 minutes on the RTX 4060. Short tests of three parts with the final settings took 0.66 to 0.78 seconds per frame.
It uses the graphics card the whole time, so don't start it while you're gaming. If it gets cut off, running it again carries on from the last finished part.

## Six stills

These come from the film's own camera, through the same renderer the film will use. Nothing is retouched.

**0.4 s, the opening.** Already deep in the barrel.

![0.4 s](media/render-ready/00-barrel.jpg)

**7 s, the drone.** The board is the small dark shape on the face. The white water on the left is the weakest part.

![7 s](media/render-ready/07-drone.jpg)

**19.4 s, the dolphins.** Kept deeper in the wall as lit silhouettes, as you suggested.

![19.4 s](media/render-ready/19-dolphins.jpg)

**30.6 s, the exit.** The tube spits.

![30.6 s](media/render-ready/30-exit.jpg)

**38.8 s, a leap.** The dolphin is dark and a little stiff here.

![38.8 s](media/render-ready/38-leap.jpg)

**49.6 s, the end.** The next wave.

![49.6 s](media/render-ready/49-next-wave.jpg)

## What is still weak

- **It does not pass for real GoPro footage.** The last critic called it a good game trailer. The barrel and the exit burst come closest.
- **White water in the drone shot** still looks a little like snow.
- **Spray** behind the lip and over the last wave can look like puffs.
- **The leaping dolphins** look placed on the scene more than in it.
- **The colours** are stronger and the contrast softer than in the reference photos.
- **The drops at the exit** can look like snow for a moment.
- **The island** is simple.

## The critic

Four rounds, each by a separate agent that had built none of it: two for the wave, two for the film. That was the limit you set.

| Round | Major | Minor | Its verdict | What I did |
|---|---|---|---|---|
| 1, the wave | 6 | 8 | a good game cinematic | worked on 13, left the camera feel for the film |
| 2, the wave | 5 | 5 | a very good game trailer | worked on 8, left the camera feel and the changing shape for the film |
| 3, the film | 11 | 3 | a good game trailer | worked on all 14 |
| 4, the film | 8 | 6 | a good console game or game trailer | worked on 12, left 2 minor ones: the drone wave is too clean, and drops at the exit look like snow |

**The last round was not clean.** It found 8 major problems. I worked on all 8 afterwards, but **no critic has looked at those fixes**, only me. The dolphins in the wall got much better. The far spray and the leaps are only partly better.

The full list is in [PROGRESS.md](PROGRESS.md).

## Checked on this build

- **60 fps for the film on the page:** measured at 27 moments at 1920x1080 on the RTX 4060. The slowest, in the drone shot, takes 14.9 ms per frame. 60 fps needs under 16.7.
- **60 fps while riding:** 10.0 ms per frame on average, and 99% of 3,137 frames were at or under 15.1 ms.
- **The ride:** all keys, both views, the restart and the three ways to wipe out work, and the dolphins come.
- **World-check:** nothing it calls a must-fix. It notes most shots as more colourful or flatter than the photos.
- **Sound:** -14.9 LUFS with peaks at -0.2 dB. I measured it but can't hear it, so please listen to it yourself.
- **Recorder:** short tests gave H.264 High, yuv420p, 1920x1080 at 60 fps with 48 kHz AAC sound. The final 45 Mbps pass only runs with the full render, so it is untested.

## After GO

I render the film to `media/wave-ride-film-x.mp4`, check it, write DONE.md and commit that locally. At about 45 Mbps the file will be around 280 MB, so it stays on this PC and out of git.
