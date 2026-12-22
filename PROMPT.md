Before you start: install the skill this prompt uses with `npx -y skills add StarKnightt/world-taste -y`, then read its SKILL.md and follow it.

build "wave ride": surf inside a giant breaking wave on a bright sunny day, in the browser with three.js. pov from the board, riding deep in the barrel with the lip pouring over, light glowing green-blue through the water wall, spray everywhere, then shooting out of the tube into sunshine. it should look like real gopro surf footage, not a game.

the play: press play to watch the film (45-55 s), or ride it yourself: a/d or arrows to carve up and down the face, w to pump for speed, space to crouch deeper into the barrel, c switches pov / drone, r restarts. desktop only, no phone controls. you can wipe out if you fall behind the curl: a big white-water tumble, then reset.
the film: 0-3 s already deep in the barrel, the opening of the tube bright ahead; then pull out to a drone shot showing how huge the wave is; back in the barrel, wild dolphins swim inside the clear wave wall right beside you, lit by the sun behind them (this is the moment people share, make it perfect); spit out of the tube in a burst of spray; one carve under a blue sky; end on the next big wave rising ahead of the board. no human surfer anywhere: the drone shot shows only the board and its wake, far away and small.
the look: photoreal, tropical reef break, crystal turquoise water, real foam, caustics, sun through the lip. never dark, never stormy.
sound made in code: the roar of the barrel, spray hiss, the board, dolphin clicks and splashes, a calm open sea after the exit.
everything is code: no downloaded images, textures, 3d models or sound files. references are only for the critic. github repo name: StarKnightt/wave-ride. copy the star-toast block and ?hud=0 recording mode from F:\coast-run with the repo name changed. 60 fps on an rtx 4060 at 1920x1080. README like F:\coast-run\README.md with play link https://starknightt.github.io/wave-ride/, controls and my support buttons, and a .github pages workflow like coast-run.
wave first (do this before anything else):
- build only the breaking wave, the barrel, the light through the water, foam and spray. no dolphins, no controls, no film, no sound yet.
- compare it with the real barrel photos in refs/ and fix it until it holds up. up to 2 critic passes here, and they count toward the 4 rounds.
- then write WAVE-CHECK.md with 4 honest 1920x1080 stills in stills/wave-check/ (deep in the barrel, looking up at the lip, the exit, the drone view), measured fps, and what still looks fake. commit it.
- stop there and wait until WAVE-GO.txt exists in this folder. wait with one long-running shell loop that sleeps, not by checking again and again yourself. WAVE-GO.txt may contain notes: follow them. only then build the rest.

rules:
- use my world-taste skill (github.com/StarKnightt/world-taste): read SKILL.md and its references first, pick the art direction, plan the shots, run refs.mjs to pull 10-20 real reference images into refs/<shot>/ (check each, reject near misses), run world-check after every big change and go through the slop list. references are only for the critic, never shipped.
- critic loop: a separate critic agent (not you) compares frames from the planned shots side by side with the references and lists what looks fake or boring, worst first. MAX 4 rounds. log each round in PROGRESS.md.
- something new on screen every 3 seconds. the first frame must stop the scroll. never dark, never a held empty shot, no slow opening.
- use pnpm.
- git: run git init here. commit only as the identity in my global git config. never pass --author or -c user.*, never set GIT_AUTHOR_* or GIT_COMMITTER_*. do not push and do not create the github repo.
- i'm away and can't answer questions. make your own calls and keep going. keep PROGRESS.md up to date with the exact next step in case the power goes out.
- render gate: i play games on this pc. do NOT render the final video until i say so. write RENDER-READY.md (what it is, length, expected render time, 6 honest stills, the critic table) and wait, checking every 60 s, until GO.txt exists in this folder.
- after GO: render frame by frame at 1920x1080 60 fps with the page's own sound, h264 high yuv420p about 45 mbps, aac 48k 256k, faststart, to media/. keep media out of git. write DONE.md (how to run, what's checked, what's weak). then stop.
