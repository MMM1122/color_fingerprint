import * as THREE from 'three';
import type { DeerMotion } from './deer';

/** Skin the illustrated fawn in texture space. Each leg bends at the hip and knee,
 * while a feathered shoulder mask keeps the torso attached to the head and neck. */
export class FawnSprite {
  private texture = new THREE.TextureLoader().load('sprites/deer/fawn.png');
  private geometry = new THREE.PlaneGeometry(1, 1, 56, 48);
  private material = new THREE.MeshBasicMaterial({
    map: this.texture,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
  });
  private pose = { value: new THREE.Vector4() };
  private head = { value: new THREE.Vector2() };
  readonly mesh = new THREE.Mesh(this.geometry, this.material);
  constructor() {
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.mesh.renderOrder = -3;
    this.material.onBeforeCompile = (shader) => {
      shader.uniforms.gait = this.pose;
      shader.uniforms.head = this.head;
      shader.vertexShader =
        'uniform vec4 gait; uniform vec2 head;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        vec3 transformed=position;
        // Image coordinates, origin at top left. UVs follow the artwork as the grid deforms.
        vec2 p=vec2(position.x+.5,.5-position.y);
        float hind=1.-step(.43,p.x);
        float split=mix(.566-.046*(p.y-.58), .317-.11*(p.y-.58),hind);
        float outside=step(split,p.x);
        float phase=gait.x+3.141593*abs(outside-hind);
        float leg=smoothstep(.46,.65,p.y);
        float knee=smoothstep(.68,.96,p.y);
        float swing=sin(phase)*gait.y;
        transformed.x+=leg*(.064*swing+.027*gait.z*(hind*2.-1.));
        transformed.x+=knee*(.026*max(0.,cos(phase))*gait.y-.035*gait.z);
        transformed.y+=leg*(.033*max(0.,cos(phase))*gait.y+.05*gait.z);
        float neck=smoothstep(.56,.73,p.x)*(1.-smoothstep(.23,.44,p.y));
        transformed.x+=neck*head.x*(.38-p.y);
        transformed.y+=neck*head.x*(p.x-.61);
        float ear=(1.-smoothstep(.04,.15,p.y))*smoothstep(.59,.64,p.x)*(1.-smoothstep(.70,.74,p.x));
        transformed.x+=ear*head.y;
        transformed.y+=(1.-leg)*gait.w;
      `,
        );
    };
  }
  update(m: DeerMotion, time: number, still: boolean) {
    const amplitude = Math.min(1, m.speed * 7);
    this.pose.value.set(m.stride, amplitude, m.height * 4, still ? 0 : 0.002 * Math.sin(time * 1.6));
    const look =
      m.state === 'looking around' ? 0.09 * Math.sin(m.elapsed * 1.6) : 0.018 * Math.sin(time * 0.8);
    this.head.value.set(still ? 0 : look, m.state === 'ear twitch' ? 0.014 * Math.sin(m.elapsed * 7) : 0);
  }
  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}
