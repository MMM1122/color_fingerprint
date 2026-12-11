import * as THREE from 'three';
import { Butterflies, butterflyCount } from './butterflies';
import { FawnSprite } from './fawnSprite';
import { DeerMotion } from './deer';
import type { FieldInput, ParticleField } from './particles';

export type Environment = 'forest' | 'associator' | 'projector';
export type ForestSettings = {
  density: number;
  trails: boolean;
  deer: boolean;
  flowers: boolean;
  animation: boolean;
  quality: 'auto' | 'low' | 'high';
};
export const forestDefaults: ForestSettings = {
  density: 1,
  trails: true,
  deer: true,
  flowers: true,
  animation: true,
  quality: 'auto',
};

/** A painted clearing, drifting mist, animated wildlife and near-field dust in one orthographic scene. */
export class Forest {
  readonly group = new THREE.Group();
  private plane = new THREE.PlaneGeometry(1, 1);
  private backdrop: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private butterflies = new Butterflies();
  private motion = new DeerMotion();
  private fawn = new FawnSprite();
  private deer = this.fawn.mesh;
  private haze: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private dust: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private age = 0;
  private breeze = { value: 0 };
  private energy = 0;
  private lastTrail = -1;
  private turn = 1;
  constructor() {
    const tex = new THREE.TextureLoader().load('scenes/forest/moonlit-clearing.jpg');
    tex.colorSpace = THREE.SRGBColorSpace;
    this.backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1, 16, 10),
      new THREE.MeshBasicMaterial({ map: tex, color: 0xbac7be, depthTest: false, depthWrite: false }),
    );
    this.backdrop.renderOrder = -10;
    this.backdrop.material.onBeforeCompile = (shader) => {
      shader.uniforms.breeze = this.breeze;
      shader.vertexShader =
        'uniform float breeze;\n' +
        shader.vertexShader.replace(
          '#include <uv_vertex>',
          `
        #include <uv_vertex>
        float edge=smoothstep(.20,.48,abs(uv.x-.5));
        float nearLeaves=edge*(1.-smoothstep(.10,.44,uv.y));
        float canopy=smoothstep(.65,.95,uv.y);
        vMapUv.x+=sin(breeze*.21+uv.y*9.)*(.0018*nearLeaves+.00055*canopy);
        vMapUv.y+=nearLeaves*.0012*cos(breeze*.18+uv.x*12.);
      `,
        );
    };
    this.haze = new THREE.Mesh(
      this.plane,
      new THREE.ShaderMaterial({
        uniforms: { t: { value: 0 } },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        vertexShader:
          'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `varying vec2 v;uniform float t;void main(){
        float y=v.y-.42-.032*sin(v.x*6.+t*.06)-.014*cos(v.x*11.-t*.08);
        float veil=exp(-y*y*230.)*(.6+.35*sin(v.x*10.-t*.07));
        gl_FragColor=vec4(.46,.59,.55,veil*.13);
      }`,
      }),
    );
    this.haze.renderOrder = -6;
    const dustGeo = new THREE.BufferGeometry();
    const coords = new Float32Array(55 * 3);
    for (let i = 0; i < 55; i++) {
      coords[i * 3] = Math.sin(i * 39.71);
      coords[i * 3 + 1] = Math.sin(i * 17.28) * 0.84;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(coords, 3));
    this.dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: 0xe0d5a4,
        size: 2,
        sizeAttenuation: false,
        opacity: 0.48,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    );
    this.dust.renderOrder = -1;
    this.group.add(this.backdrop, this.haze, this.butterflies.mesh, this.deer, this.dust);
  }
  step(
    field: ParticleField,
    input: FieldInput,
    dt: number,
    settings: ForestSettings,
    width: number,
    budget: number,
  ) {
    const a = field.opts.aspect;
    const still = field.opts.reducedMotion || !settings.animation;
    const energy = input.silent ? 0 : Math.min(1, input.rms / 0.18);
    this.energy += (energy - this.energy) * (1 - Math.exp(-dt / 1.1));
    if (!still) this.age += dt * (0.7 + 0.65 * this.energy);
    this.breeze.value = this.age;
    const w = Math.max(2 * a, (2 * 16) / 9);
    this.backdrop.scale.set(w, (w * 9) / 16, 1);
    this.haze.scale.set(2 * a, 2, 1);
    this.haze.material.uniforms.t.value = this.age;
    this.dust.scale.x = a * 0.97;
    this.dust.position.set(0.017 * a * Math.sin(this.age * 0.16), 0.018 * Math.sin(this.age * 0.12), 0);
    const count = butterflyCount(width, settings.density, budget);
    this.butterflies.step(count, a, dt, this.energy, ((input.midi ?? 65) - 65) / 30, still);
    const step = this.motion.step(dt, this.energy, input.onset && !input.silent, still, a);
    this.deer.visible = settings.deer;
    this.turn += (this.motion.facing - this.turn) * (1 - Math.exp(-dt * 7));
    this.deer.scale.set(0.53 * this.turn, 0.35, 1);
    this.deer.position.set(this.motion.x, -0.39 + this.motion.height, 0);
    this.fawn.update(this.motion, this.age, still);
    if (!still && !input.silent && input.color) {
      if (step && settings.deer) {
        field.woodlandMark('hoof', this.motion.x, -0.55, input.color, 0.028, 2.5);
        if (settings.flowers)
          field.woodlandMark('garden', this.motion.x + 0.018, -0.54, input.color, 0.036, 18);
      }
      if (
        count &&
        (input.onset || (settings.trails && this.energy > 0.12 && this.age - this.lastTrail > 0.7)) &&
        this.age - this.lastTrail > 0.27
      ) {
        const target = (input.space?.pan ?? Math.sin(this.age)) * a;
        let nearest = 0;
        for (let i = 1; i < count; i++)
          if (
            Math.abs(this.butterflies.positions[i].x - target) <
            Math.abs(this.butterflies.positions[nearest].x - target)
          )
            nearest = i;
        const p = this.butterflies.positions[nearest];
        field.woodlandMark('light', p.x, p.y, input.color, 0.055, settings.trails ? 2.6 : 1.3);
        this.lastTrail = this.age;
      }
    }
  }
  dispose() {
    this.group.clear();
    this.butterflies.dispose();
    this.backdrop.material.map?.dispose();
    this.fawn.dispose();
    this.backdrop.material.dispose();
    this.backdrop.geometry.dispose();
    this.haze.material.dispose();
    this.dust.geometry.dispose();
    this.dust.material.dispose();
    this.plane.dispose();
  }
}
