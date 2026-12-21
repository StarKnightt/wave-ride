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

export class World {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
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
    this.water = new Water({ sheet, field, sim: this.sim, sky: this.sky, shape: noise3.shape, silk, froth, caustics, noise2D });
    this.spray = new Spray({ lip, field, atlas });
    this.island = new Island(noise2D);
    this.scene.add(this.sky.mesh, this.island.mesh, this.water.sea, this.water.wave, this.spray.group);
    progress(0.9, 'filling the barrel'); await breathe();
  }

  update(time, camera) {
    U.time.value = time;
    U.drift.value.set(RUN[0] * time, RUN[1] * time);
    U.camPos.value.copy(camera.position);
    this.sim.update(time);
    this.sky.update(camera);
    this.water.update(camera);
    this.island.update();
  }
}
