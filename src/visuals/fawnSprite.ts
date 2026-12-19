import * as THREE from 'three';
import { STRIDE_PER_UNIT, type DeerMotion } from './deer';
import RIG from './fawnRig.json';

/**
 * The illustrated fawn as an articulated rig. `scripts/fawn-rig.py` cuts the painting into a body and
 * four lower legs (cut at the hind hocks and the front elbows) and packs them into one atlas. Each leg is
 * its own quad that rotates about its joint and bends only its own pixels, so moving legs can no longer
 * stretch neighbouring legs or the background into smeared "ghost" legs.
 */
const SOURCE = { width: RIG.body[2], height: RIG.body[3] };
const ATLAS = { width: RIG.width, height: RIG.height };
type LegName = 'hindFar' | 'hindNear' | 'frontNear' | 'frontFar';
interface LegSpec {
  atlas: number[]; // x, y, width, height in the atlas
  source: number[]; // left, top, right, bottom in the painting
  pivot: number[]; // joint in the painting
  hoof: number[]; // bottom of the hoof in the painting
  phase: number; // lateral-sequence walk: hind near, front near, hind far, front far
  front: boolean;
  near: boolean;
}
const gait: Record<LegName, Pick<LegSpec, 'phase' | 'front' | 'near'>> = {
  hindNear: { phase: 0, front: false, near: true },
  frontNear: { phase: Math.PI / 2, front: true, near: true },
  hindFar: { phase: Math.PI, front: false, near: false },
  frontFar: { phase: (3 * Math.PI) / 2, front: true, near: false },
};
/** Where each leg sits in a trot: diagonal pairs move together (near hind with far front). */
const TROT_PHASE: Record<LegName, number> = { hindNear: 0, frontNear: Math.PI, hindFar: Math.PI, frontFar: 2 * Math.PI };
export const FAWN_LEGS = Object.fromEntries(
  (Object.keys(gait) as LegName[]).map((name) => [name, { ...RIG.legs[name], ...gait[name], trotPhase: TROT_PHASE[name] }]),
) as Record<LegName, LegSpec & { trotPhase: number }>;

/** World height of the painting; the forest scales the rig to this. */
export const FAWN_HEIGHT = 0.35;
/** Painting pixels the body travels in one full gait cycle. */
const CYCLE_PX = ((2 * Math.PI) / STRIDE_PER_UNIT) * (SOURCE.height / FAWN_HEIGHT);
const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Swing angle (radians, in painting pixels) and knee fold (0 to 1) for one leg. While a hoof bears weight it
 * slides back at exactly the body's ground speed, so it stays planted; then it lifts, folds and eases forward.
 * `trot` blends from the four-beat walk (0) to the diagonal trot (1). Pure so the gait can be tested without WebGL.
 */
export function legPose(
  spec: Pick<LegSpec, 'phase' | 'front' | 'pivot' | 'hoof'> & { trotPhase?: number },
  stride: number,
  amplitude: number,
  tuck: number,
  trot = 0,
) {
  const offset = spec.phase + ((spec.trotPhase ?? spec.phase) - spec.phase) * trot;
  const u = (((stride + offset) / (2 * Math.PI)) % 1 + 1) % 1;
  const stance = 0.62 - 0.12 * trot; // share of the cycle each hoof is on the ground
  const reach = stance * CYCLE_PX; // hoof travel relative to the body while planted
  let x: number;
  let lift = 0;
  if (u < stance) x = reach / 2 - (reach * u) / stance;
  else {
    const s = (u - stance) / (1 - stance);
    x = -reach / 2 + reach * smooth(s);
    lift = Math.sin(Math.PI * s);
  }
  // Rotate the joint-to-hoof line so the hoof lands exactly `x` pixels from where it was painted.
  const dx = spec.hoof[0] - spec.pivot[0];
  const dy = spec.hoof[1] - spec.pivot[1];
  const length = Math.hypot(dx, dy);
  const rest = Math.atan2(dx, dy);
  const target = Math.asin(Math.max(-0.95, Math.min(0.95, (dx + x * amplitude) / length)));
  const swing = amplitude ? target - rest : 0;
  const leap = tuck * (spec.front ? 0.55 : -0.45);
  // Rotating a leg raises or sinks its hoof; stretch it a touch so a planted hoof stays on the ground line.
  // A lifted hind leg also draws up a little, standing in for the hock and hip flexing above the cut.
  const level = Math.cos(rest) / Math.cos(rest + swing + leap);
  const draw = 1 - (spec.front ? 0.02 : 0.07) * lift * amplitude;
  return { angle: swing + leap, bend: Math.min(1, lift * amplitude * (0.35 + 0.3 * trot) + Math.abs(tuck) * 0.8), stretch: level * draw };
}
const toUnit = (x: number, y: number) => new THREE.Vector2(x / SOURCE.width - 0.5, 0.5 - y / SOURCE.height);

function rect(x: number, y: number, w: number, h: number) {
  // UVs with flipY: v runs from the bottom of the atlas.
  return { u0: x / ATLAS.width, u1: (x + w) / ATLAS.width, v0: 1 - (y + h) / ATLAS.height, v1: 1 - y / ATLAS.height };
}
function quad(x: number, y: number, w: number, h: number, segments: number) {
  const g = new THREE.PlaneGeometry(1, 1, 1, segments);
  const r = rect(x, y, w, h);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, r.u0 + uv.getX(i) * (r.u1 - r.u0), r.v0 + uv.getY(i) * (r.v1 - r.v0));
  return g;
}

export class FawnSprite {
  private texture = new THREE.TextureLoader().load('sprites/deer/fawn-rig.png');
  private head = { value: new THREE.Vector2() };
  private bob = { value: 0 };
  private painting = { value: new THREE.Vector2(SOURCE.width, SOURCE.height) };
  private bodyGeometry = quad(0, 0, SOURCE.width, SOURCE.height, 24);
  private bodyMaterial = this.material();
  private legs: { spec: (typeof FAWN_LEGS)[LegName]; mesh: THREE.Mesh; bend: { value: number }; angle: { value: number }; stretch: { value: number } }[] = [];
  private trot = 0;
  readonly mesh = new THREE.Group();
  constructor() {
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.bodyMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.head = this.head;
      shader.uniforms.bob = this.bob;
      shader.vertexShader =
        'uniform vec2 head; uniform float bob;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        vec3 transformed=position;
        vec2 p=vec2(position.x+.5,.5-position.y);
        float neck=smoothstep(.56,.73,p.x)*(1.-smoothstep(.23,.44,p.y));
        transformed.x+=neck*head.x*(.38-p.y);
        transformed.y+=neck*head.x*(p.x-.61);
        float ear=(1.-smoothstep(.04,.15,p.y))*smoothstep(.59,.64,p.x)*(1.-smoothstep(.70,.74,p.x));
        transformed.x+=ear*head.y;
        transformed.y+=bob;
      `,
        );
    };
    const body = new THREE.Mesh(this.bodyGeometry, this.bodyMaterial);
    body.renderOrder = -3;
    const order: LegName[] = ['hindFar', 'frontFar', 'hindNear', 'frontNear'];
    for (const name of order) {
      const spec = FAWN_LEGS[name];
      const [ax, ay, aw, ah] = spec.atlas;
      const [left, top, right, bottom] = spec.source;
      const geometry = quad(ax, ay, aw, ah, 32);
      // Size the quad to its painted extent and move the joint to the origin.
      const size = new THREE.Vector2((right - left) / SOURCE.width, (bottom - top) / SOURCE.height);
      const pivot = toUnit(spec.pivot[0], spec.pivot[1]);
      const center = toUnit((left + right) / 2, (top + bottom) / 2);
      geometry.scale(size.x, size.y, 1);
      geometry.translate(center.x - pivot.x, center.y - pivot.y, 0);
      const bend = { value: 0 };
      const angle = { value: 0 };
      const stretch = { value: 1 };
      const material = this.material();
      // Per-leg constants are uniforms, not baked into the source: three.js shares one compiled program
      // between materials whose onBeforeCompile text matches, so baked values would all come from one leg.
      const shape = {
        // Leg length in painting pixels, the knee down the leg (0 at the joint, 1 at the hoof: the front
        // carpus or the hind fetlock) and how far it folds.
        value: new THREE.Vector3(size.y * SOURCE.height, spec.front ? 0.36 : 0.76, spec.front ? 0.95 : 0.35),
      };
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { bend, angle, stretch, shape, bob: this.bob, painting: this.painting });
        shader.vertexShader =
          'uniform float bend; uniform float angle; uniform float stretch; uniform float bob; uniform vec3 shape; uniform vec2 painting;\n' +
          'vec2 turn(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
          vec3 transformed=position;
          // Work in painting pixels so rotations stay rigid instead of shearing with the sprite's aspect.
          vec2 q=position.xy*painting;
          float d=clamp(-q.y/shape.x,0.,1.);
          // The lower leg folds back about the knee, blended over a short span so the bend stays smooth.
          float w=smoothstep(shape.y-.1,shape.y+.1,d);
          vec2 k=vec2(0.,-shape.y*shape.x);
          q=k+turn(q-k,-bend*shape.z*w);
          q=turn(q,angle);
          q.y*=stretch;
          transformed.xy=q/painting;
          transformed.y+=bob;
        `,
          );
      };
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(pivot.x, pivot.y, 0);
      mesh.renderOrder = spec.near ? -2 : -4;
      this.legs.push({ spec, mesh, bend, angle, stretch });
      this.mesh.add(mesh);
    }
    this.mesh.add(body);
  }
  private material() {
    return new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
    });
  }
  update(m: Pick<DeerMotion, 'stride' | 'speed' | 'height' | 'state' | 'elapsed'>, time: number, still: boolean, dt = 1 / 60) {
    // Full stride as soon as the fawn is really moving; legs settle back to the painted pose as it stops.
    const amplitude = still ? 0 : Math.min(1, m.speed / 0.03);
    const tuck = Math.min(1, m.height * 6);
    this.trot += ((m.state === 'trotting' ? 1 : 0) - this.trot) * (1 - Math.exp(-dt * 3));
    for (const leg of this.legs) {
      const pose = legPose(leg.spec, m.stride, amplitude, tuck, this.trot);
      leg.angle.value = pose.angle;
      leg.bend.value = pose.bend;
      leg.stretch.value = pose.stretch;
    }
    // A slight rise and fall with each footfall, plus breathing at rest.
    this.bob.value = still ? 0 : 0.004 * Math.abs(Math.sin(m.stride)) * amplitude + 0.002 * Math.sin(time * 1.6);
    const look =
      m.state === 'looking around' ? 0.09 * Math.sin(m.elapsed * 1.6) : 0.018 * Math.sin(time * 0.8);
    this.head.value.set(still ? 0 : look, m.state === 'ear twitch' ? 0.014 * Math.sin(m.elapsed * 7) : 0);
  }
  dispose() {
    this.bodyGeometry.dispose();
    this.bodyMaterial.dispose();
    for (const leg of this.legs) {
      leg.mesh.geometry.dispose();
      (leg.mesh.material as THREE.Material).dispose();
    }
    this.texture.dispose();
  }
}
