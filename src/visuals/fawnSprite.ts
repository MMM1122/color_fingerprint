import * as THREE from 'three';
import type { DeerMotion } from './deer';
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
  hoof?: number[]; // bottom of the hoof (from the rig script)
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
export const FAWN_LEGS = Object.fromEntries(
  (Object.keys(gait) as LegName[]).map((name) => [name, { ...RIG.legs[name], ...gait[name] }]),
) as Record<LegName, LegSpec>;
/** Swing (radians) and knee lift for one leg. Pure so the gait can be tested without WebGL. */
export function legPose(spec: Pick<LegSpec, 'phase' | 'front'>, stride: number, amplitude: number, tuck: number) {
  const phase = stride + spec.phase;
  const swing = Math.sin(phase) * 0.22 * amplitude;
  // The hoof lifts only while the leg travels forward (the swing phase), never while it bears weight.
  const lift = Math.max(0, Math.cos(phase)) * amplitude;
  const leap = tuck * (spec.front ? 0.55 : -0.45);
  // Hind hooves pick up clearly instead of dragging; front legs keep their original small lift.
  return { angle: swing + leap, bend: lift * (spec.front ? 0.55 : 1) + Math.abs(tuck) * 0.6 };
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
  private bodyGeometry = quad(0, 0, SOURCE.width, SOURCE.height, 24);
  private bodyMaterial = this.material();
  private legs: { spec: LegSpec; mesh: THREE.Mesh; bend: { value: number } }[] = [];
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
      const geometry = quad(ax, ay, aw, ah, 12);
      // Size the quad to its painted extent and move the joint to the origin.
      const size = new THREE.Vector2((right - left) / SOURCE.width, (bottom - top) / SOURCE.height);
      const pivot = toUnit(spec.pivot[0], spec.pivot[1]);
      const center = toUnit((left + right) / 2, (top + bottom) / 2);
      geometry.scale(size.x, size.y, 1);
      geometry.translate(center.x - pivot.x, center.y - pivot.y, 0);
      const bend = { value: 0 };
      const material = this.material();
      // Fold shape as uniforms: three.js shares one compiled program between materials whose
      // onBeforeCompile text matches, so values baked into the source would all come from one leg.
      // The front legs keep exactly the fold they have always shown; the hind legs draw up higher.
      const hindLength = (RIG.legs.hindFar.source[3] - RIG.legs.hindFar.source[1]) / SOURCE.height;
      const shape = {
        value: spec.front
          ? new THREE.Vector3(hindLength, hindLength * 0.32 * 0.5, hindLength * 0.16)
          : new THREE.Vector3(size.y, size.y * 0.06, size.y * 0.3),
      };
      material.onBeforeCompile = (shader) => {
        shader.uniforms.bend = bend;
        shader.uniforms.bob = this.bob;
        shader.uniforms.shape = shape;
        shader.vertexShader =
          'uniform float bend; uniform float bob; uniform vec3 shape;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
          vec3 transformed=position;
          // Distance down the leg from the joint, 0 to 1. The lower leg folds back under the joint.
          float d=clamp(-position.y/shape.x,0.,1.);
          float fold=smoothstep(.3,1.,d)*bend;
          transformed.x-=fold*shape.y;
          transformed.y+=fold*shape.z+bob;
        `,
          );
      };
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(pivot.x, pivot.y, 0);
      mesh.renderOrder = spec.near ? -2 : -4;
      this.legs.push({ spec, mesh, bend });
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
  update(m: Pick<DeerMotion, 'stride' | 'speed' | 'height' | 'state' | 'elapsed'>, time: number, still: boolean) {
    const amplitude = still ? 0 : Math.min(1, m.speed * 7);
    const tuck = Math.min(1, m.height * 6);
    for (const leg of this.legs) {
      const pose = legPose(leg.spec, m.stride, amplitude, tuck);
      leg.mesh.rotation.z = pose.angle;
      leg.bend.value = pose.bend;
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
