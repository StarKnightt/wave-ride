// Puts the sea, the wave, the sky and the spray together.
import * as THREE from 'three/webgpu';
import { config } from './config.js';
import { U } from './core/uniforms.js';
import { RUN } from './core/env.js';
import { makeNoise2D, makeFoamTexture } from './core/noise.js';
import { makeSilk, makeCaustics, makeSprayAtlas } from './core/textures.js';
import { makeCloudNoise } from './sky/cloudnoise.js';
import { Sky } from './sky/dome.js';
import { OceanSim } from './ocean/sim.js';
import { bakeSheet, bakeField, bakeLip } from './wave/field.js';
import { Water } from './wave/water.js';
import { Spray } from './fx/spray.js';
import { Island } from './world/island.js';
import { Dolphins } from './life/dolphins.js';
import { Outside } from './life/outside.js';
import { Board } from './life/board.js';
import { putBoard } from './life/rider.js';
import { calmWarp, freeWarp, packWarp } from './wave/warp.js';

export class World {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.warp = calmWarp();
  }

  async build(progress = () => {}) {
    const r = this.renderer, breathe = () => new Promise((k) => setTimeout(k));
    progress(0.05, 'stirring the sea'); await breathe();
    const noise2D = makeNoise2D(r), froth = makeFoamTexture(r), silk = makeSilk(r), caustics = makeCaustics(r), atlas = makeSprayAtlas(r);
    const noise3 = await makeCloudNoise(r);
    progress(0.2, 'raising the clouds'); await breathe();
    this.sky = new Sky(r, noise3);
    await this.sky.bake((f) => progress(0.2 + 0.4 * f, 'raising the clouds'));
    progress(0.62, 'shaping the wave'); await breathe();
    this.sim = new OceanSim(r, config.fftSize);
    const sheet = bakeSheet(config.sheet);
    const lip = bakeLip();
    await breathe();
    progress(0.72, 'letting the sun through'); await breathe();
    const field = bakeField();
    this.dolphins = new Dolphins({ field, noise2D, caustics });
    this.water = new Water({ pod: this.dolphins.target.texture, sheet, field, sim: this.sim, sky: this.sky, shape: noise3.shape, silk, froth, caustics, noise2D });
    this.outside = new Outside({ geometry: this.dolphins.geometry, field, noise2D, caustics, froth, atlas, sim: this.sim });
    this.dolphins.within.add(this.outside.under);
    this.spray = new Spray({ lip, field, atlas });
    this.island = new Island(noise2D);
    this.board = new Board({ field, noise2D, caustics, silk, froth });
    this.froth = froth;
    this.scene.add(this.sky.mesh, this.island.mesh, this.dolphins.open, this.board.mesh, this.water.sea, this.water.wave, this.spray.group, this.outside.body, this.outside.drops);
    progress(0.9, 'filling the barrel'); await breathe();
  }

  /** @param warp how the wave is bent now; left out, it goes its own way */
  update(time, camera, warp = freeWarp(time, this.warp), pod = [], ride = null) {
    this.board.mesh.visible = !!ride && !ride.hidden;
    if (ride) putBoard(this.board, ride.board, ride.past);
    else { U.board.value.w = 0; U.track.value.y = 0; }
    this.spray.update({ board: !!ride && !ride.hidden && !ride.flat, open: !!ride?.flat });
    warp.time = time;
    packWarp(warp, U.warp.value);
    U.time.value = time;
    U.drift.value.set(RUN[0] * time, RUN[1] * time);
    U.camPos.value.copy(camera.position);
    // the swimmers are drawn with a wider lens: bent rays reach further than the eye's own
    const wide = this.wide ??= new THREE.PerspectiveCamera();
    wide.fov = (2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * 1.45) * 180) / Math.PI;
    wide.aspect = camera.aspect; wide.near = 0.08; wide.far = 200;
    wide.updateProjectionMatrix();
    wide.position.copy(camera.position); wide.quaternion.copy(camera.quaternion);
    wide.updateMatrixWorld();
    U.viewProj.value.multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse);
    this.dolphins.set(pod);
    this.outside.set(ride?.school ?? null, this.dolphins.count, time);
    this.sim.update(time);
    this.sky.update(camera);
    this.water.update(camera);
    this.island.update();
    this.dolphins.render(this.renderer, wide, this.outside.count > 0);
  }
}
