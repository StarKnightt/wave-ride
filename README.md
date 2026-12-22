# Wave Ride

Surf inside a giant breaking wave on a bright day, in a browser tab. You ride deep in the barrel with the lip pouring over, sunlight
glowing blue-green through the wall of water and wild dolphins swimming inside it beside you, then shoot out of the tube into the sun.
On a ride a second pod keeps you company on the open water, and leaps.
Watch the 48 second film, or ride it yourself. The wave, the light, the spray, the dolphins, the island and the sound are
all made in code, with three.js on WebGPU. No downloaded pictures, models or sounds.

![Moments from the film: the barrel, the drone, the dolphins, the exit, the carve, the next wave](media/reel.webp)

*Frames from the film, which `tools/record.mjs` draws one at a time from the page itself. Nothing is
retouched or composited.*

<p align="center">
  <a href="https://starknightt.github.io/wave-ride/"><img src="https://img.shields.io/badge/ride_it-live-2fb7c4" alt="Ride it live"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2fb7c4" alt="MIT license"></a>
  <a href="https://github.com/StarKnightt/wave-ride/stargazers"><img src="https://img.shields.io/github/stars/StarKnightt/wave-ride?style=flat&color=2fb7c4" alt="GitHub stars"></a>
</p>

<p align="center">
  <a href="https://buymeacoffee.com/prasenx"><img src="https://raw.githubusercontent.com/StarKnightt/StarKnightt/main/assets/support/bmc-button.png" alt="Buy me a coffee" height="44"></a>&nbsp;&nbsp;<a href="https://github.com/sponsors/StarKnightt"><img src="https://raw.githubusercontent.com/StarKnightt/StarKnightt/main/assets/support/github-sponsor.svg" alt="Sponsor on GitHub" height="44"></a>
</p>

**Play it: https://starknightt.github.io/wave-ride/**

**Read the brief it was built from: [PROMPT.md](PROMPT.md).** Unedited.

It needs WebGPU, so use a current Chrome or Edge on a computer. It was built and measured on an RTX 4060. Riding needs a
keyboard, so there are no phone controls.

| | |
|---|---|
| ![Inside the tube, the opening ahead and the lip falling on the right](media/stills/12-the-lip.jpg) | ![Three dolphins swimming inside the wall of the wave](media/stills/22-dolphins.jpg) |
| ![Out of the tube, blue sky and the island ahead](media/stills/33-out-in-the-sun.jpg) | ![A hard carve, spray off the rail, reef showing through the water](media/stills/36-carve.jpg) |

## Running it locally

`index.html` is one self-contained file. Open it from disk in Chrome or Edge.

To change it:

```
git clone https://github.com/StarKnightt/wave-ride.git
cd wave-ride
pnpm install
pnpm dev        # live development server
pnpm build      # rebuilds index.html
```

GitHub Pages serves the root `index.html` from `main`.

## Controls

Press play to watch the film, or ride it yourself.

| Key | What it does |
|---|---|
| **A** or left arrow | Carve up the face |
| **D** or right arrow | Carve down the face |
| **W** | Pump for speed |
| **Space** | Crouch and let the curl catch up, deeper into the barrel. During the film, pause |
| **Mouse** | Look around. Click the water if the mouse is not locked |
| **C** | Board or drone view |
| **R** | Start over |
| **Esc** | Pause menu |
| **M** | Sound on and off |

Too high and the lip takes you over. Too low and it lands on you. Too slow and the wave catches you from behind.
Stay in the barrel and the dolphins come into the wall beside you. Five more swim on the open water ahead and to the right from the
start. They come up to breathe, and every 5 to 8 seconds one or two of them leap. Turn your head with the mouse to follow them.

| URL option | Effect |
|---|---|
| `hud=0` | Recording mode: the film with no interface at all |
| `t=20` | Opens frozen on that second of the film |
| `cam=dolphins` | With `hud=0`, holds on one moment: `barrel`, `drone`, `lip`, `arrive`, `dolphins`, `away`, `rush`, `exit`, `face`, `carve`, `open`, `next` or `ending` |
| `q=low` / `q=high` / `q=film` | Forces a quality setting |

## How it works

### The wave

It stands still in a frame that travels with the curl, and the water, foam and spray run through it. Its cross-sections are drawn as
curves and joined into one sheet, which then bends over time: the lip throws, the tube squeezes and opens, sections break ahead.

### Light through the water

A 3D field holds how far every point is from the water's skin, how much water the sun crossed to reach it, and how much sky it sees.
Each pixel of the wall bends its line of sight at the surface and marches on through the wave, collecting that light on the way.

### The dolphins

One body built from cross-sections, with a tail beat that runs down the spine. They are drawn to a picture of their own, and the wall looks
them up along the bent ray. So the ripples bend them, the water colours them, and they soften with depth.

On a ride five more swim outside, on the flat water. Each vertex is drawn where its light would leave the surface, so they are seen
through clear water as they would be from above it. A leap is a real throw: speed and gravity set its height and length, and the whole
flight is tried against the wave beforehand, so nobody jumps through the lip. The film does not have them.

### Spray

Every drop is a function of time: thrown, carried by the wind, gone. So any frame can be drawn on its own.

### The ride

Worked out 120 times a second, whatever the screen does. It describes a moment in the same form as the film, and the same code draws both.

### Sound without samples

The roar of the barrel, the hiss of spray, the board, the clicks and whistles of the dolphins and the calm sea after the exit are built from
oscillators and noise through Web Audio. On a ride, splashes and breaths come from where the dolphin is, and fade with distance.

There are about 5,800 lines of JavaScript in `src/`.

## Performance

Measured on an RTX 4060 and a Ryzen 5 7600X at 1920×1080 in headless Chromium with the frame limiter off, on
22 December 2026. 60 fps needs every frame under 16.7 ms.

| Part of the film | Time to draw a frame |
|---|---:|
| In the barrel (0 to 5 s) | 10.2 to 11.0 ms |
| The drone (5 to 8 s) | 9.8 to 14.6 ms |
| The tube squeezes (8 to 13 s) | 10.2 to 11.7 ms |
| The dolphins (13 to 26 s) | 7.7 to 10.7 ms |
| Out of the tube (26 to 33 s) | 7.8 to 11.3 ms |
| The carve and the open sun (33 to 39 s) | 8.1 to 8.3 ms |
| The next wave (39 to 48 s) | 6.7 to 12.6 ms |

Each figure is an average over one second, at 27 moments of the film, so a single slow frame would not show in it.

Riding, with the dolphins on the open water, was measured three times while another program was using the same graphics card. A frame took
11.7 to 14.4 ms on average, and 99 of 100 took 20 to 30 ms or less, so some frames miss 60 fps under that load. The version before these
dolphins took 11.7 ms and 25 ms under the same kind of load. With the card to itself that older version took 9.9 ms and 15.1 ms. The new one has
not been measured with the card to itself. If a machine cannot hold the frame rate, the page lowers its resolution.

## What is not good enough yet

- **It still looks like very good computer graphics,** not like footage from a real camera. The last critic said a good game trailer.
- **White water** in the drone shot is still a little like snow.
- **The spray** behind the lip and over the last wave can look like puffs.
- **The dolphins on the open water** are mostly 9 to 17 metres away and often seen from behind, so they are small in the picture. Some leaps
  peak outside the view unless you turn your head. The foam where one lands can look flat and hard-edged for a moment, and a back breaking
  the surface can show ragged pale patches for a frame or two.
- **The island** is simple if you look at it for long.
- **The colours** are stronger and the contrast softer than in the reference photos.
- **Only one graphics card has run it.** How it does on others is unknown.

## Rendering the film

`pnpm record` renders it: 48 seconds at 60 fps, drawn frame by frame with no screen recording. Every frame is drawn at 2880×1620, eight times
across the shutter for real motion blur, and scaled down to 1920×1080. The soundtrack is rendered by the same code that plays it live. An
interrupted render carries on where it stopped. It waits for a file called `GO.txt` in the project folder.

## Tools

The test tools drive the page in headless Chromium and refuse to run on a software renderer. They were
written for Windows with an NVIDIA GPU. Install their browser once with
`pnpm exec playwright install chromium`.

| Command | What it does |
|---|---|
| `pnpm record` | Renders the film. Needs ffmpeg with NVENC |
| `pnpm ride` | Rides the wave, tries every key and every way to wipe out, and reports frame times |
| `pnpm check` | Screenshots from the film's moments, measured and set beside reference photos. The photos are not in the repository |
| `pnpm audio` | Measures the soundtrack |
| `node tools/film.mjs --t 0.6,20,36` | Pictures of any moment of the film. `--bench` measures frame times |
| `node tools/ride-stills.mjs --plan '[{"name":"a","t":7.4,"yaw":-0.4}]'` | Pictures of any moment of a ride, from any head angle or the drone |
| `node tools/dolphin-check.mjs` | Rides for minutes without drawing and measures how near the open-water dolphins come to the board, the lip and each other |

## How it was built

Claude built it in Claude Code from the brief in [PROMPT.md](PROMPT.md), using the
[world-taste](https://github.com/StarKnightt/world-taste) skill for art direction. A separate critic compared the shots with real photographs,
four rounds in all. The last round called it a good console game or game trailer and found 8 major problems. All were worked on
afterwards, but no critic has judged those fixes. The dolphins on the open water came later and had a critic of their own.

## Credits

Built with [three.js](https://threejs.org) (MIT), Vite and Playwright.

The 26 reference photos were used only as local visual targets. They are not part of the page, and `refs/`
is not committed or shipped. All are from Wikimedia Commons (licence texts:
https://creativecommons.org/licenses/):

| Photo | By | Licence |
|---|---|---|
| [Teahupoo1](https://commons.wikimedia.org/wiki/File:Teahupoo1.jpg) | The Last Minute | CC BY 2.0 |
| [Inside the barrel at Crescent (4833043628)](https://commons.wikimedia.org/wiki/File:Inside_the_barrel_at_Crescent_%284833043628%29.jpg) | Axion23 | CC BY 2.0 |
| [Inside of the small wave (Unsplash)](https://commons.wikimedia.org/wiki/File:Inside_of_the_small_wave_%28Unsplash%29.jpg) | Tim Marshall timmarshall | CC0 |
| [Tunnel Wave](https://commons.wikimedia.org/wiki/File:Tunnel_Wave.jpg) | Red-back spider | CC BY-SA 4.0 |
| [Boelge stor](https://commons.wikimedia.org/wiki/File:Boelge_stor.jpg) | Malene Thyssen | CC BY-SA 3.0 |
| [Ondego](https://commons.wikimedia.org/wiki/File:Ondego.jpg) | Marcus REVERTEGAT | CC BY 3.0 |
| [Sangenjo, La Lanzada 10](https://commons.wikimedia.org/wiki/File:Sangenjo,_La_Lanzada_10.jpg) | LBM1948 | CC BY-SA 4.0 |
| [Surf sur la Vague de Teahupoo (Tahiti) (Ifremer 00783-89468 - 49350)](https://commons.wikimedia.org/wiki/File:Surf_sur_la_Vague_de_Teahupoo_%28Tahiti%29_%28Ifremer_00783-89468_-_49350%29.jpg) | Olivier Dugornay (IFREMER) | CC BY 4.0 |
| [Surf sur la Vague de Teahupoo (Tahiti) (Ifremer 00783-89468 - 49347)](https://commons.wikimedia.org/wiki/File:Surf_sur_la_Vague_de_Teahupoo_%28Tahiti%29_%28Ifremer_00783-89468_-_49347%29.jpg) | Olivier Dugornay (IFREMER) | CC BY 4.0 |
| [Surf sur la Vague de Teahupoo (Tahiti) (Ifremer 00783-89468 - 49349)](https://commons.wikimedia.org/wiki/File:Surf_sur_la_Vague_de_Teahupoo_%28Tahiti%29_%28Ifremer_00783-89468_-_49349%29.jpg) | Olivier Dugornay (IFREMER) | CC BY 4.0 |
| [Catching the Wave](https://commons.wikimedia.org/wiki/File:Catching_the_Wave.jpg) | Michael Angelo Luna | CC BY-SA 4.0 |
| [Porto Covo July 2011-6](https://commons.wikimedia.org/wiki/File:Porto_Covo_July_2011-6.jpg) | Alvesgaspar | CC BY-SA 3.0 |
| ["Big Beach" (^387 explore 08-17-2021) - Flickr - Kirt Edblom](https://commons.wikimedia.org/wiki/File:%22Big_Beach%22_%28%5E387_explore_08-17-2021%29_-_Flickr_-_Kirt_Edblom.jpg) | Kirt Edblom | CC BY-SA 2.0 |
| [Dolphins-surfing](https://commons.wikimedia.org/wiki/File:Dolphins-surfing.jpg) | Triki-wiki at en.wikipedia | Public domain |
| [A dolphin surfing the waves](https://commons.wikimedia.org/wiki/File:A_dolphin_surfing_the_waves.jpg) | Alessandro Caproni | CC BY 2.0 |
| [Delphinus delphis - SE Tasmania](https://commons.wikimedia.org/wiki/File:Delphinus_delphis_-_SE_Tasmania.jpg) | JJ Harrison | CC BY-SA 3.0 |
| [Grand’Anse2011](https://commons.wikimedia.org/wiki/File:Grand%E2%80%99Anse2011.jpg) | Jean-Marie Hullot | CC BY 3.0 |
| [Henry Espinoza Panta smashing a wave at Lobitos](https://commons.wikimedia.org/wiki/File:Henry_Espinoza_Panta_smashing_a_wave_at_Lobitos.jpg) | Freddy Sinarahua | CC BY-SA 4.0 |
| [Dolphin leaping out of the ocean (5656231914)](https://commons.wikimedia.org/wiki/File:Dolphin_leaping_out_of_the_ocean_%285656231914%29.jpg) | Liam Quinn from Canada | CC BY-SA 2.0 |
| [Dolphin leap](https://commons.wikimedia.org/wiki/File:Dolphin_leap.JPG) | Sbork | CC BY-SA 3.0 |
| [Tursiops truncatus 01](https://commons.wikimedia.org/wiki/File:Tursiops_truncatus_01.jpg) | NASA | Public domain |
| [Tursiops truncatus 178353051](https://commons.wikimedia.org/wiki/File:Tursiops_truncatus_178353051.jpg) | JUAN ROMERO | CC BY-SA 4.0 |
| [Common Bottlenose Dolphin (Tursiops truncatus) Catalina jumping](https://commons.wikimedia.org/wiki/File:Common_Bottlenose_Dolphin_%28Tursiops_truncatus%29_Catalina_jumping.jpg) | Kiloueka | CC0 |
| [010 Atlantic bottlenose dolphin jumping at Pelican point Photo by Giles Laurent](https://commons.wikimedia.org/wiki/File:010_Atlantic_bottlenose_dolphin_jumping_at_Pelican_point_Photo_by_Giles_Laurent.jpg) | Giles Laurent | CC BY-SA 4.0 |
| [Dolphin surfacing with water droplets off São Miguel - 2026-05-24 - A6701143](https://commons.wikimedia.org/wiki/File:Dolphin_surfacing_with_water_droplets_off_S%C3%A3o_Miguel_-_2026-05-24_-_A6701143.jpg) | Norbert Nagel | CC BY-SA 4.0 |
| [Dolphin group surfacing off São Miguel - 2026-05-24 - A6701108](https://commons.wikimedia.org/wiki/File:Dolphin_group_surfacing_off_S%C3%A3o_Miguel_-_2026-05-24_-_A6701108.jpg) | Norbert Nagel | CC BY-SA 4.0 |

## Licence

MIT. See [LICENSE](LICENSE).

Built by [Prasenjit Nayak](https://prasen.dev) ([@prasenx](https://x.com/prasenx)).
