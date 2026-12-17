// The chat before anything is in it. The app's own background, nothing painted over it, and 3D Annie
// sitting in it. The light on her is the light outside: moonlight at night, warm in the morning. She
// looks where you touch, looks down when you type, and jumps from one side to the other now and then.
import * as THREE from 'three';
import { Stage } from './stage.js';
import { Cat3D } from './cat.js';
import { Actor } from './journey.js';

const LIGHT = [[5, '#9fb4e6', '#7f97d8', -.8], [9, '#ffe2bd', '#ffbe8a', .9], [16, '#fff3df', '#dfe9ff', .5], [19, '#ffcf9a', '#ff9d62', 1], [24, '#a9bdea', '#86a4ff', -.8]];
export const hello = (h = new Date().getHours()) => (h < 5 ? 'Still up?' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Late one?');

export class Empty {
  constructor(el, { typing }) {
    this.el = el; this.typing = typing; this.wantCat = false; this.look = [0, .05]; this.aim = [0, .05];
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(24, 1, .1, 30); this.cat = new Cat3D({ size: .94 }); this.scene.add(this.cat.root);
    const ring = (frag, w, h) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color() }, a: { value: 1 } }, vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 v;uniform vec3 c;uniform float a;void main(){float r=length(v);float k=${frag};gl_FragColor=vec4(c,k*a);\n#include <colorspace_fragment>\n}` }));
    this.glow = ring('pow(max(0.,1.-r),1.7)', 3.8, 3.2); this.glow.position.set(0, .72, -1.4); this.floor = ring('pow(max(0.,1.-r),1.3)', 1.9, 1.0); this.floor.rotation.x = -Math.PI / 2; this.floor.position.y = .003; this.scene.add(this.glow, this.floor);
    this.me = new Actor(this.cat, -.10, -.2); this.me.show = 0;
    const L = { x: -.36, f: .32 }, R = { x: .36, f: -.34 };
    this.me.play([], { x: -.36, f: .32, do: [['sit', 5, L], ['groom', 5, L], ['glare', 4, L], ['crouch', .9, { x: -.36, f: 1.44 }], ['jump', 0, { x: .36, f: 1.44 }], ['sit', 4, R], ['loaf', 9, R], ['yawn', 1.8, R], ['sit', 5, R], ['crouch', .9, { x: .36, f: -1.44 }], ['jump', 0, { x: -.36, f: -1.44 }]] });
    const phone = el.closest('#screen'); phone.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); if (!r.width) return; this.aim = [Math.max(-1, Math.min(1, (e.clientX - r.left) / r.width * 2 - 1 - this.me.x)), Math.max(-.6, Math.min(.7, .55 - (e.clientY - r.top) / r.height))]; this.aimed = performance.now(); });
    el.addEventListener('click', () => { if (!this.me.plan) this.me.act('pleased', 1.6); });
    this.stage = new Stage(el, [{ canvas: el.querySelector('canvas'), scene: this.scene, camera: this.cam, resize: (w, h) => { this.cam.aspect = w / h; this.cam.position.set(0, 1.0, 5.9); this.cam.lookAt(0, .72, 0); this.cam.updateProjectionMatrix(); } }], (t, dt) => this.update(t, dt), { length: 3, max: 2 });
  }
  /** Where she is, in pixels from the phone's corner: the small Annie takes over from here. */
  where(phone) { const v = new THREE.Vector3(this.me.x, .1, 0).project(this.cam), r = this.el.getBoundingClientRect(), p = phone.getBoundingClientRect(); return { x: r.left - p.left + (v.x * .5 + .5) * r.width, y: r.top - p.top + (.5 - v.y * .5) * r.height }; }
  update(t, dt) {
    const h = new Date().getHours(), [, key, rim, side] = LIGHT.find((l) => h < l[0]), dark = document.documentElement.dataset.app === 'dark', K = (c, k) => new THREE.Color(c).multiplyScalar(k);
    this.cat.light({ dir: new THREE.Vector3(side, 1.0, .75).normalize(), key: K(key, dark ? 4.2 : 2.6), sky: K(dark ? '#93a7cf' : '#dfe8f6', dark ? 1.7 : 1.3), gnd: K(dark ? '#3a4356' : '#b9bcc4', .9), rim: K(rim, dark ? 4.5 : 1.4) });
    this.glow.material.uniforms.c.value.set(dark ? rim : '#b9c4d8'); this.glow.material.uniforms.a.value = dark ? .20 : .34; this.floor.material.uniforms.c.value.set(dark ? '#000000' : '#3a4150'); this.floor.material.uniforms.a.value = dark ? .85 : .42; this.floor.position.x = this.me.x;
    const ty = this.typing(), idle = performance.now() - (this.aimed || 0) > 4000, aim = ty ? [.1, -.45] : idle ? [Math.sin(t * .4) * .35, .05] : this.aim; for (const i of [0, 1]) this.look[i] += (aim[i] - this.look[i]) * Math.min(1, dt * 5);
    this.me.want = this.wantCat ? 1 : 0; const p = this.me.step(dt, this.look); this.cat.root.position.set(this.me.x, p.y * this.cat.size, 0); this.cat.lines = this.stage ? this.stage.passes[0].canvas.height : 800; this.cat.pose(t, { p, yaw: this.me.f }); this.cat.appear(this.me.show); this.floor.material.uniforms.a.value *= this.me.show * (1 - Math.min(.7, p.y));
  }
}
