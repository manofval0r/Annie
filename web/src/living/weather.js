// Ported from docs/mobile/design/showcase/src (the mockup). Same scene, same code, so the site and the design stay one thing.
// A small living hillside: sky, sun that turns into the moon, clouds, hills, real blades of grass in
// the wind, rain or snow, and (when it is her turn) Annie. Every colour comes from one palette per
// condition, so changing the weather is a crossfade between two palettes.
import * as THREE from 'three';
import { Stage, hub, studio, seg, inOut, outCubic, mix, clamp } from './stage.js';
import { Cat3D, routineAt } from './cat.js';
import { skyline } from './places.js';

const P = {
  day:    { top: '#1f6fd0', mid: '#5aa9ee', low: '#cfe9fb', key: '#fff1d0', keyI: 3.1, sky: '#bfe0ff', gnd: '#6f9a4a', hemi: 1.5, g0: '#2f6b2c', g1: '#a9d85a', h0: '#5f9f63', h1: '#8fc3a6', cloud: '#ffffff', cloudS: '#b9d3ee', clouds: .75, stars: 0, moon: 0, x: 2.05, y: 4.1, r: 1.0, wind: .55, rain: 0, snow: 0, glow: .75 },
  wind:   { top: '#2b6ea8', mid: '#7fb4d6', low: '#e4eff2', key: '#fff3dc', keyI: 2.6, sky: '#cfe3f2', gnd: '#7a9a52', hemi: 1.5, g0: '#356b34', g1: '#b6d56a', h0: '#6b9d72', h1: '#9dc2b4', cloud: '#ffffff', cloudS: '#a9bfd2', clouds: 1, stars: 0, moon: 0, x: 2.05, y: 4.1, r: .95, wind: 1.6, rain: 0, snow: 0, glow: .5 },
  sunset: { top: '#2b2a6b', mid: '#c4567a', low: '#ffb35c', key: '#ffb680', keyI: 2.0, sky: '#b87aa6', gnd: '#7a4a3a', hemi: 1.1, g0: '#3a3a2a', g1: '#e0a04c', h0: '#5b3d62', h1: '#a2587a', cloud: '#ffc19a', cloudS: '#a8547e', clouds: .7, stars: .25, moon: 0, x: 1.55, y: 1.75, r: 1.35, wind: .5, rain: 0, snow: 0, glow: 1.1 },
  night:  { top: '#060a1c', mid: '#13224a', low: '#33508a', key: '#9db6ff', keyI: 2.5, sky: '#4562a6', gnd: '#142036', hemi: 1.25, g0: '#0c2030', g1: '#3f7f86', h0: '#132647', h1: '#21396a', cloud: '#4a639c', cloudS: '#1c2d58', clouds: .5, stars: 1, moon: 1, x: 1.9, y: 4.0, r: 1.15, wind: .4, rain: 0, snow: 0, glow: .5 },
  // Times of day for the onboarding, between the ones above.
  dawn:   { top: '#4a4f94', mid: '#ee9a94', low: '#ffe0a6', key: '#ffd2ae', keyI: 2.3, sky: '#e0b4c4', gnd: '#8a6a52', hemi: 1.3, g0: '#4a5a30', g1: '#d8b45c', h0: '#8a6a86', h1: '#c98fa0', cloud: '#ffd9c4', cloudS: '#c07f9a', clouds: .7, stars: .05, moon: 0, x: 0, y: 1.5, r: 1.2, wind: .45, rain: 0, snow: 0, glow: 1.0 },
  gold:   { top: '#3a74b8', mid: '#8cbcdc', low: '#ffe0a8', key: '#ffdca6', keyI: 2.9, sky: '#d2d6e0', gnd: '#8f8a4a', hemi: 1.4, g0: '#3c6a2a', g1: '#ccd15a', h0: '#7c9a5a', h1: '#b9c08c', cloud: '#fff4e0', cloudS: '#dcb898', clouds: .75, stars: 0, moon: 0, x: 1, y: 3, r: 1, wind: .5, rain: 0, snow: 0, glow: .85 },
  dusk:   { top: '#11133c', mid: '#4d3174', low: '#d2687c', key: '#c9a2e6', keyI: 1.7, sky: '#7468b0', gnd: '#2b2642', hemi: 1.15, g0: '#161d36', g1: '#62678e', h0: '#2b2552', h1: '#503d78', cloud: '#8f6eae', cloudS: '#3b3064', clouds: .6, stars: .6, moon: 0, x: 0, y: .7, r: 1.3, wind: .4, rain: 0, snow: 0, glow: .65 },
  // The hours of the other onboarding, from deep night to a clear morning.
  deep:   { top: '#05080f', mid: '#0e1830', low: '#243a5e', key: '#a9bde6', keyI: 2.2, sky: '#3d5484', gnd: '#101a2a', hemi: 1.15, g0: '#0a1820', g1: '#33605f', h0: '#101d33', h1: '#1b2d4d', cloud: '#3b4f78', cloudS: '#182442', clouds: .5, stars: 1, moon: 1, x: 0, y: 3, r: 1, wind: .35, rain: 0, snow: 0, glow: .42 },
  blue:   { top: '#131d38', mid: '#33496f', low: '#8f95a4', key: '#b9c4dc', keyI: 1.8, sky: '#64779c', gnd: '#232c3a', hemi: 1.25, g0: '#13232a', g1: '#566f69', h0: '#25344f', h1: '#42546f', cloud: '#6f7f9c', cloudS: '#2c3a58', clouds: .6, stars: .45, moon: 0, x: 0, y: 1, r: 1, wind: .35, rain: 0, snow: 0, glow: .3 },
  first:  { top: '#33476b', mid: '#8d8e9f', low: '#e9b98d', key: '#f2c8a0', keyI: 2.1, sky: '#a6a7b6', gnd: '#4e4a48', hemi: 1.25, g0: '#26362c', g1: '#93946a', h0: '#4c5a70', h1: '#7f8494', cloud: '#e0bfa8', cloudS: '#77768c', clouds: .65, stars: .06, moon: 0, x: 0, y: 1, r: 1, wind: .4, rain: 0, snow: 0, glow: .75 },
  clear:  { top: '#4b7299', mid: '#93b0c3', low: '#e6e2d4', key: '#fbe9cc', keyI: 2.7, sky: '#c3d0da', gnd: '#75805e', hemi: 1.4, g0: '#33562f', g1: '#a3b56c', h0: '#708f7a', h1: '#a1b6ad', cloud: '#f7f5f0', cloudS: '#bcc6cf', clouds: .75, stars: 0, moon: 0, x: 1, y: 3, r: 1, wind: .5, rain: 0, snow: 0, glow: .6 },
  rain:   { top: '#33445a', mid: '#5f7890', low: '#a9bac6', key: '#d3e2f0', keyI: 1.5, sky: '#a9bfd2', gnd: '#445a48', hemi: 1.5, g0: '#1f4a34', g1: '#7fb06a', h0: '#4a6b68', h1: '#748f98', cloud: '#c3cfda', cloudS: '#62758a', clouds: 1.5, stars: 0, moon: 0, x: 2.2, y: 4.3, r: .9, wind: 1, rain: 1, snow: 0, glow: .12 },
  snow:   { top: '#1d2c52', mid: '#4d6796', low: '#b7c9e6', key: '#dfe9ff', keyI: 2.2, sky: '#b4c7ea', gnd: '#93a6c8', hemi: 1.7, g0: '#8fa5c6', g1: '#f4f8ff', h0: '#8ea5cb', h1: '#b4c6e4', cloud: '#d5dff2', cloudS: '#7387b2', clouds: 1, stars: .35, moon: 1, x: 1.9, y: 4.0, r: 1.05, wind: .45, rain: 0, snow: 1, glow: .4 },
};
export const COL = ['top', 'mid', 'low', 'key', 'sky', 'gnd', 'g0', 'g1', 'h0', 'h1', 'cloud', 'cloudS'];
/** calm: 0 as painted, 1 all the colour taken out. */
export const palette = (n, calm = 0) => { const o = { ...P[n] }; for (const k of COL) { const c = o[k] = new THREE.Color(P[n][k]), l = c.r * .2126 + c.g * .7152 + c.b * .0722; c.lerp(new THREE.Color(l, l, l), calm); } return o; };

const NOISE = `
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float hash3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*noise(p);p=p*2.03+7.1;a*=.5;}return s;}
float noise3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
const OUT = '\n#include <colorspace_fragment>\n';
const sh = (vertexShader, fragmentShader, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, toneMapped: false, ...o });

export const groundY = (x, z) => -.02 * x * x + Math.sin(x * .9 + 1) * .05 + (z < 0 ? z * .035 : -z * .05) ;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

export class Weather {
  constructor(card, { cond = 'night', pop = 44, tree = false, catX = -.15, focus = 0, intro = true, place = 'lagos', routine = null, full = false } = {}) {
    this.cur = palette(cond); this.from = null; this.to = null; this.fade = 1; this.cond = cond; this.catX = catX; this.intro = intro; this.hasCat = 0; this.wantCat = false; this.place = place; this.routine = routine;
    this.u = { t: { value: 0 }, res: { value: new THREE.Vector2(1, 1) } };
    for (const k of COL) this.u[k] = { value: this.cur[k].clone() };
    for (const k of ['stars', 'wind', 'glow', 'rain', 'snow']) this.u[k] = { value: this.cur[k] };
    this.u.sun = { value: new THREE.Vector2(.7, .75) }; this.u.cat = { value: new THREE.Vector3(catX, 0, 0) }; this.u.clipY = { value: 1e5 }; this.u.cat2 = { value: new THREE.Vector3(9, 0, 0) }; this.u.mouse = { value: new THREE.Vector3(9, 9, 0) };

    // Pass 1: the sky, clipped by the card. Pass 2: the world, free to rise above the card's edge.
    this.skyScene = new THREE.Scene(); this.world = new THREE.Scene(); this.world.environment = studio; this.world.environmentIntensity = .22;
    this.skyCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.cam = new THREE.PerspectiveCamera(30, 1, .1, 60);
    this.buildSky(); this.buildCelestial(); this.buildClouds(); this.buildHills(); this.buildGrass(full); this.buildWeather(); if (tree) this.buildTree();
    this.key = new THREE.DirectionalLight('#fff', 3); this.key.position.set(4, 5, 4); this.rim = new THREE.DirectionalLight('#fff', 2); this.rim.position.set(2.5, 3, -4);
    this.hemi = new THREE.HemisphereLight('#fff', '#000', 1.2); this.world.add(this.key, this.rim, this.hemi);
    this.key.castShadow = true; this.key.shadow.mapSize.set(1024, 1024); Object.assign(this.key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -1, near: 1, far: 14 }); this.key.shadow.bias = -.002; this.key.shadow.normalBias = .02;

    this.cat = new Cat3D(); this.cat.root.position.set(catX, groundY(catX, 0) + .02, 0); this.world.add(this.cat.root);
    this.buildFriends(); this.buildUmbrella(); this.setPlace(place);

    const edge = pop + 9; if (!full) card.querySelector('canvas.world').style.clipPath = `polygon(0 ${edge}px,9px ${pop}px,9px 0,calc(100% - 9px) 0,calc(100% - 9px) ${pop}px,100% ${edge}px,100% 100%,0 100%)`;
    const [sky, world] = card.querySelectorAll('canvas.sky, canvas.world');
    world.style.top = -pop + 'px'; world.style.height = `calc(100% + ${pop}px)`;
    const aim = full ? (w, h) => { this.cam.aspect = w / h; this.cam.fov = 30; this.cam.updateProjectionMatrix(); this.aspect = w / h; } : (w, h) => {
      const H = h - pop, a = w / H; this.cam.aspect = a; this.cam.fov = a > 1.2 ? 22 : 30;
      this.cam.position.set(0, .95 + focus, 6.2); this.cam.lookAt(0, .72 + focus, 0);
      this.cam.setViewOffset(w, H, 0, -pop, w, h); this.cam.updateProjectionMatrix(); this.aspect = a;
      this.u.clipY.value = H * (world.height / h);
    };
    this.stage = new Stage(card, [
      { canvas: sky, scene: this.skyScene, camera: this.skyCam, every: 4, resize: (w, h) => this.u.res.value.set(w, h) },
      { canvas: world, scene: this.world, camera: this.cam, resize: aim },
    ], (t, dt) => this.update(t, dt), { length: 6, max: full ? 1.7 : 2 });
    this.pointer(card, world);
  }

  /**
   * With a mouse, the scene answers it. By day the butterfly is the cursor. At night the fireflies come to it,
   * each a little behind the one before, and the cat watches. The grass parts around it. Touch screens keep
   * their own scrolling: this only listens when there is a real pointer that hovers.
   */
  pointer(card, canvas) {
    const P = this.ptr = { on: false, at: -9, nx: 0, ny: 0, speed: 0, pull: 0, grass: 0, tgt: new THREE.Vector3(), gnd: new THREE.Vector3(9, 0, 9), m: [0, 1, 2, 3].map(() => new THREE.Vector3()) };
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -.35); this.floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.05);
    card.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect(); if (!r.width) return; const nx = (e.clientX - r.left) / r.width * 2 - 1, ny = -((e.clientY - r.top) / r.height * 2 - 1);
      P.speed = Math.min(1, Math.hypot(nx - P.nx, ny - P.ny) * 7 + P.speed * .5); P.nx = nx; P.ny = ny; P.on = true; P.at = performance.now();
    });
    card.addEventListener('pointerleave', () => { P.on = false; });
  }
  /** Where the pointer is in the scene, if it is over it and has moved lately. */
  aim() {
    const P = this.ptr; if (!this.ray || !P.on || performance.now() - P.at > 2200) return false;
    this.ray.setFromCamera({ x: P.nx, y: P.ny }, this.cam); if (!this.ray.ray.intersectPlane(this.plane, P.tgt)) return false;
    P.tgt.y = clamp(P.tgt.y, .3, 2.4); P.tgt.x = clamp(P.tgt.x, -3.2, 3.2); if (!this.ray.ray.intersectPlane(this.floor, P.gnd)) P.gnd.set(9, 0, 9); return true;
  }

  set(cond) {
    if (cond === this.cond) return;
    this.from = { ...this.cur }; for (const k of COL) this.from[k] = this.cur[k].clone();
    this.to = palette(cond); this.fade = 0; this.cond = cond; this.stage.drawn = false;
  }

  buildSky() {
    const m = sh('varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', `${NOISE}
      varying vec2 v;uniform vec3 top,mid,low,key,cloud;uniform float t,stars,glow;uniform vec2 sun,res;
      void main(){float y=v.y;vec3 c=mix(low,mid,smoothstep(.28,.62,y));c=mix(c,top,smoothstep(.55,1.05,y));
        vec2 d=(v-sun)*vec2(res.x/res.y,1.);float r=length(d);
        c+=key*glow*(.42*exp(-r*3.4)+.28*exp(-r*9.));
        float w=fbm(vec2(v.x*2.2-t*.012,v.y*5.)+3.);c=mix(c,cloud,smoothstep(.52,.86,w)*.26*smoothstep(.3,.7,y));
        vec2 g=v*vec2(res.x/res.y,1.)*34.;vec2 id=floor(g);float h=hash(id);vec2 o=vec2(hash(id+3.),hash(id+9.))*.7+.15;
        float s=smoothstep(.11*h,0.,length(fract(g)-o))*step(.80,h)*(.55+.45*sin(t*1.6+h*60.));
        c+=s*stars*smoothstep(.36,.75,y);
        c+=(hash(gl_FragCoord.xy)-.5)/200.;gl_FragColor=vec4(c,1.);${OUT}}`, this.u, { depthTest: false, depthWrite: false });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; this.skyScene.add(q);
  }

  buildCelestial() {
    const g = this.orb = new THREE.Group(); this.world.add(g);
    this.ou = { t: this.u.t, edge: { value: 0 } };
    const ball = this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 48), sh(
      'varying vec3 o,n,w;void main(){o=normalize(position);n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', `${NOISE}
      varying vec3 o,n;uniform float t,edge;
      float crater(vec3 p,vec3 c,float r){float d=length(p-normalize(c))/r;return smoothstep(1.,.8,d)*(.55+.45*d)-smoothstep(1.28,1.04,d)*smoothstep(.9,1.04,d)*.5;}
      void main(){float f=max(n.z,0.);
        float a=noise3(o*3.+vec3(0,t*.16,t*.1)),b=noise3(o*7.-vec3(t*.2));
        vec3 sunC=mix(vec3(1.,.36,.05),vec3(1.,.74,.2),smoothstep(.0,.85,f+.35*(a-.5)));sunC=mix(sunC,vec3(1.,.94,.62),smoothstep(.62,1.15,f*.85+a*.4+b*.12));
        vec3 q=vec3(-o.x,o.y,-o.z);
        float k=0.;k+=crater(q,vec3(-.35,.35,.85),.30);k+=crater(q,vec3(.42,.10,.9),.20);k+=crater(q,vec3(.02,-.42,.9),.26);k+=crater(q,vec3(.45,.6,.7),.15);k+=crater(q,vec3(-.62,-.22,.75),.17);k+=crater(q,vec3(.6,-.5,.65),.14);k+=crater(q,vec3(-.1,.78,.6),.12);k+=crater(q,vec3(-.2,-.02,1.),.09);k+=crater(q,vec3(.2,.38,.95),.07);
        float m=noise3(q*2.4+4.)*.6+noise3(q*9.)*.25;
        float lit=smoothstep(-.35,.95,dot(n,normalize(vec3(-.45,.5,.75))));
        vec3 moonC=mix(vec3(.80,.85,.95),vec3(1.,.985,.94),smoothstep(.25,.75,m));moonC*=1.-.30*clamp(k,-.6,1.);moonC*=mix(.40,1.06,lit);moonC+=vec3(.35,.5,.9)*pow(1.-f,3.)*.35;
        float side=smoothstep(-.10,.10,o.z+edge);
        gl_FragColor=vec4(mix(moonC,sunC,side),1.);${OUT}}`, this.ou));
    g.add(ball);
    const rays = this.rays = new THREE.Group(); g.add(rays);
    const rm = new THREE.MeshBasicMaterial({ color: '#ffb52e', toneMapped: false });
    for (let i = 0; i < 12; i++) { const r = new THREE.Mesh(new THREE.CapsuleGeometry(.075, i % 2 ? .16 : .30, 6, 14), rm); const p = new THREE.Group(); r.position.y = 1.42; p.rotation.z = i * Math.PI / 6; p.add(r); rays.add(p); }
    const halo = this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sh('varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      `varying vec2 v;uniform vec3 c;uniform float a,clipY;void main(){if(gl_FragCoord.y>clipY)discard;float r=length(v)*2.;float g=pow(max(0.,1.-r),2.2);gl_FragColor=vec4(c*g*a,0.);}`, { c: { value: new THREE.Color('#ffd27a') }, a: { value: .6 }, clipY: this.u.clipY }, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    halo.visible = false; halo.scale.setScalar(6); halo.position.z = -.6; g.add(halo);
  }

  buildClouds() {
    const m = this.cloudMat = sh('varying vec3 n;varying float y;void main(){n=normalize(normalMatrix*mat3(instanceMatrix)*normal);vec4 p=instanceMatrix*vec4(position,1.);y=p.y;gl_Position=projectionMatrix*modelViewMatrix*p;}',
      `varying vec3 n;varying float y;uniform vec3 cloud,cloudS,key;uniform float a;void main(){float l=smoothstep(-.5,.9,dot(n,normalize(vec3(.35,.8,.45))));vec3 c=mix(cloudS,cloud,l);c+=key*pow(1.-max(n.z,0.),2.5)*.16;gl_FragColor=vec4(c,1.);${OUT}}`, this.u);
    const r = seeded(11), geo = new THREE.SphereGeometry(1, 28, 20); this.clouds = [];
    for (const [x, y, z, s, n] of [[3.0, 2.15, -8.5, .60, 9], [.9, 2.0, -8, .40, 8], [-.8, 2.1, -8.2, .40, 7], [4.4, 1.9, -8.4, .42, 7], [-2.8, 2.5, -8.3, .38, 6]]) {
      const im = new THREE.InstancedMesh(geo, m, n), M = new THREE.Matrix4();
      for (let i = 0; i < n; i++) { const u = i / (n - 1) * 2 - 1, R = (1 - u * u * .72) * (.62 + r() * .35); M.makeScale(R * 1.08, R, R).setPosition(u * 2.0, R * .55 - .2 + r() * .12, (r() - .5) * .7); im.setMatrixAt(i, M); }
      im.frustumCulled = false; const g = new THREE.Group(); g.add(im); g.position.set(x, y, z); g.userData = { x, y, s }; this.world.add(g); this.clouds.push(g);
    }
  }

  buildHills() {
    const mk = (z, base, amp, seed, c) => {
      const W = 20, N = 160, pos = [], idx = []; const f = (x) => base + amp * (Math.sin(x * .55 + seed) + .5 * Math.sin(x * 1.23 + seed * 2.1) + .2 * Math.sin(x * 2.9 + seed));
      for (let i = 0; i <= N; i++) { const x = -W / 2 + W * i / N; pos.push(x, f(x), z, x, -5, z); if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      return new THREE.Mesh(g, sh('varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', `${NOISE}varying vec3 p;uniform vec3 ${c},low,key;uniform float glow;void main(){float k=smoothstep(${(base - 1.6).toFixed(2)},${(base + amp).toFixed(2)},p.y);vec3 c=mix(mix(${c},low,.42),${c},k);c+=key*glow*.07*k;c*=.94+.12*noise(p.xy*vec2(2.,5.));gl_FragColor=vec4(c,1.);${OUT}}`, this.u, { side: THREE.DoubleSide }));
    };
    this.world.add(mk(-7.6, .55, .34, 1.2, 'h1'), mk(-5.4, .18, .22, 4.4, 'h0')); this.towns = {};
    const g = new THREE.PlaneGeometry(14, 13, 60, 52); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) + .9; p.setZ(i, z); p.setY(i, groundY(x, z) - .01); }
    this.world.add(new THREE.Mesh(g, sh('varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', `varying vec3 p;uniform vec3 g0,g1,cat;uniform float snow;void main(){float s=1.-.5*exp(-dot(p.xz-cat.xz,p.xz-cat.xz)*7.);vec3 c=mix(g0*.85,mix(g0,g1,.72),snow);gl_FragColor=vec4(c*s,1.);${OUT}}`, this.u)));
  }

  /** The place decides what stands on the horizon. */
  setPlace(name) {
    this.place = name; if (name !== 'lagos' && name !== 'toronto') { for (const k in this.towns) this.towns[k].visible = false; return; } for (const k in this.towns) this.towns[k].visible = k === name;
    if (!this.towns[name]) { const m = sh('varying vec3 p;attribute float lit;varying float l;void main(){p=position;l=lit;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', `${NOISE}varying vec3 p;varying float l;uniform vec3 h1,h0,low,key;uniform float stars,glow,t;void main(){vec3 c=mix(mix(h1,h0,.35),low,.30+.30*smoothstep(1.9,.4,p.y));if(l<.5)c=mix(h0,low,.12);c+=key*glow*.05;vec2 g=p.xy*vec2(15.,17.),f=fract(g);float w=step(.28,f.x)*step(f.x,.72)*step(.3,f.y)*step(f.y,.74)*step(.45,hash(floor(g)+3.));if(l>1.5)c+=vec3(1.,.72,.36)*w*smoothstep(.2,.9,stars)*.85*(.7+.3*hash(floor(g)));gl_FragColor=vec4(c,1.);${OUT}}`, this.u, { side: THREE.DoubleSide }); this.world.add(this.towns[name] = skyline(name, m)); }
  }

  buildGrass(full) {
    const N = 11000, r = seeded(7), blade = new THREE.PlaneGeometry(1, 1, 1, 5); blade.translate(0, .5, 0);
    const p = blade.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - y ** 1.6)); }
    const g = new THREE.InstancedBufferGeometry(); g.index = blade.index; g.setAttribute('position', p);
    const a = new Float32Array(N * 4), b = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const z = 3.3 - 8.2 * Math.pow(r(), .85), w = 1.3 + (6.2 - z) * .42, x = (r() * 2 - 1) * w;
      const near = 1;
      a.set([x, groundY(x, z) - .02, z, r() * 6.283], i * 4); b.set([(.15 + r() * .19) * near * (z > 1.6 ? .8 : 1), .010 + r() * .010, r()], i * 3);
    }
    g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(b, 3)); g.instanceCount = N;
    const m = new THREE.Mesh(g, sh(`${NOISE}attribute vec4 a;attribute vec3 b;uniform float t,wind,snow;varying float y,h,gust,sh;uniform vec3 cat,cat2,mouse;
      void main(){y=position.y;h=b.z;float c=cos(a.w),s=sin(a.w);vec3 p=vec3(position.x*b.y*c,0.,position.x*b.y*s);
        gust=noise(vec2(a.x*.8-t*(.9+wind*.9),a.z*.7+t*.15));float f=noise(vec2(a.x*4.-t*3.,a.z*4.));
        float lean=(.10+wind*.42)*(gust*1.25+.08)+.10*(f-.5)*(.6+wind)+(h-.5)*.35;float L=b.x*(1.-.35*snow);
        vec2 cd=(a.xz-cat.xz-vec2(0.,.30))*vec2(1.,.62);L*=mix(1.,mix(.36,1.,smoothstep(.30,.72,length(cd))),cat.y*smoothstep(-.35,-.05,a.z-cat.z));vec2 ce=(a.xz-cat2.xz-vec2(0.,.30))*vec2(1.,.62);L*=mix(1.,mix(.36,1.,smoothstep(.30,.72,length(ce))),cat2.y*smoothstep(-.35,-.05,a.z-cat2.z));vec2 dm=a.xz-mouse.xy;float mk=exp(-dot(dm,dm)*5.)*mouse.z;vec2 away=normalize(dm+vec2(1e-4))*mk;L*=1.-mk*.3;float ang=lean*1.15*y;p.x+=sin(ang)*y*L+(c*.10*y*y*L)+away.x*.34*y*y;p.y+=cos(ang)*y*L;p.z+=s*.22*y*y*L+away.y*.34*y*y;
        sh=1.-.55*exp(-dot(a.xz-cat.xz-vec2(-.06,-.04),a.xz-cat.xz-vec2(-.06,-.04))*8.)*cat.y-.5*exp(-dot(a.xz-cat2.xz-vec2(-.06,-.04),a.xz-cat2.xz-vec2(-.06,-.04))*8.)*cat2.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+a.xyz,1.);}`,
      `uniform vec3 g0,g1,key,low;uniform float glow,snow;varying float y,h,gust,sh;void main(){vec3 c=mix(g0*.55,mix(g0,g1,.35+h*.65),smoothstep(0.,.95,y));c+=g1*smoothstep(.52,.95,gust)*y*.38;c+=key*pow(y,3.)*glow*.13;c=mix(c,g1,snow*smoothstep(.25,.8,y)*.85);gl_FragColor=vec4(c*sh,1.);${OUT}}`, this.u, { side: THREE.DoubleSide }));
    m.frustumCulled = false; this.world.add(m);
    // Daisies
    const F = 46, pet = new THREE.SphereGeometry(1, 10, 8), im = new THREE.InstancedMesh(pet, this.flowerMat = new THREE.MeshStandardMaterial({ roughness: .7 }), F * 2), M = new THREE.Matrix4(), C = new THREE.Color();
    for (let i = 0; i < F; i++) { const z = 2.2 - r() * 5, x = (r() * 2 - 1) * (1.2 + (6 - z) * .3), y = groundY(x, z) + .17 + r() * .08, s = .022 + r() * .012; const skip = Math.hypot(x - this.catX, z) < .5 || (full && Math.abs(x) < .75 && z > -.4 && z < 2) ? 0 : 1;
      M.makeScale(s * skip, s * .5 * skip, s * skip).setPosition(x, y, z); im.setMatrixAt(i * 2, M); im.setColorAt(i * 2, C.set(i % 4 ? '#ffffff' : '#ff9db0')); M.makeScale(s * .42 * skip, s * .4 * skip, s * .42 * skip).setPosition(x, y + s * .35, z); im.setMatrixAt(i * 2 + 1, M); im.setColorAt(i * 2 + 1, C.set('#ffc93c')); }
    im.frustumCulled = false; this.flowers = im; this.world.add(im);
  }

  buildWeather() {
    const r = seeded(23), N = 700, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); const a = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) a.set([(r() * 2 - 1) * 4, r(), 3.6 - r() * 8, r()], i * 4); g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = N;
    this.rainM = new THREE.Mesh(g, sh(`attribute vec4 a;uniform float t;varying vec2 v;varying float k;void main(){v=position.xy+.5;k=a.w;float y=4.6-fract(a.y+t*(1.1+a.w*.5))*5.4;gl_Position=projectionMatrix*modelViewMatrix*vec4(a.x+position.x*.012-(position.y)*.06-(4.6-y)*.10,y+position.y*(.26+a.w*.22),a.z,1.);}`,
      `varying vec2 v;varying float k;uniform float rain,clipY;void main(){if(gl_FragCoord.y>clipY)discard;float e=smoothstep(0.,.5,v.x)*smoothstep(1.,.5,v.x);float A=e*v.y*.5*rain*(.4+k*.6);gl_FragColor=vec4(vec3(.82,.9,1.)*A,A);}`, this.u, { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.snowM = new THREE.Mesh(g.clone(), sh(`attribute vec4 a;uniform float t;varying vec2 v;varying float k;void main(){v=position.xy;k=a.w;float y=4.4-fract(a.y+t*(.07+a.w*.06))*5.;float x=a.x+sin(t*.8+a.w*30.)*.22-(4.4-y)*.08;gl_Position=projectionMatrix*modelViewMatrix*vec4(x+position.x*(.035+k*.045),y+position.y*(.035+k*.045),a.z,1.);}`,
      `varying vec2 v;varying float k;uniform float snow,clipY;void main(){if(gl_FragCoord.y>clipY)discard;float A=smoothstep(.5,.12,length(v))*snow*(.55+k*.45);gl_FragColor=vec4(vec3(1.)*A,A);}`, this.u, { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.snowM.geometry.instanceCount = 420;
    for (const m of [this.rainM, this.snowM]) { m.frustumCulled = false; m.renderOrder = 9; this.world.add(m); }
  }

  buildFriends() {
    // By day a butterfly to chase; at night, fireflies.
    const b = this.fly = new THREE.Group(), s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(.02, .09, .12, .12, .13, .05); s.bezierCurveTo(.13, .01, .08, 0, .05, -.01); s.bezierCurveTo(.1, -.03, .09, -.1, .05, -.09); s.bezierCurveTo(.02, -.08, 0, -.04, 0, 0);
    const wg = new THREE.ShapeGeometry(s, 10), wm = new THREE.MeshStandardMaterial({ color: '#ff8a3c', emissive: '#c24a10', emissiveIntensity: .5, side: THREE.DoubleSide, roughness: .6 });
    this.wingL = new THREE.Mesh(wg, wm); this.wingR = new THREE.Mesh(wg, wm); this.wingR.scale.x = -1; const body = new THREE.Mesh(new THREE.CapsuleGeometry(.008, .07, 4, 8), new THREE.MeshStandardMaterial({ color: '#2a1a14' })); b.add(this.wingL, this.wingR, body); this.world.add(b);
    const n = 16, pts = new Float32Array(n * 3); for (let i = 0; i < n; i++) pts[i * 3] = i; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.flies = new THREE.Points(g, sh(`uniform float t,on,px,pull;uniform vec3 m0,m1,m2,m3;varying float k;void main(){float i=position.x;float a=i*2.399;vec3 p=vec3(sin(a+t*.22)*(.5+mod(i,5.)*.32),.28+.3*sin(i*1.7+t*.5)+mod(i,4.)*.16,cos(a*1.3+t*.17)*1.3+.2);float h=mod(i,4.);vec3 mt=h<.5?m0:h<1.5?m1:h<2.5?m2:m3;vec3 o=vec3(sin(t*1.7+i*2.1),.6*sin(t*2.1+i*1.3),cos(t*1.5+i*1.7))*(.10+.05*mod(i,3.));p=mix(p,mt+o,pull*(.5+.45*fract(i*.37)));k=(.35+.65*pow(.5+.5*sin(t*1.5+i*2.1),2.))*on*(1.+pull*.9);vec4 m=modelViewMatrix*vec4(p,1.);gl_PointSize=px*(.85+.4*sin(i));gl_Position=projectionMatrix*m;}`,
      `varying float k;void main(){float r=length(gl_PointCoord-.5)*2.;float g=pow(max(0.,1.-r),2.6)+smoothstep(.2,.08,r);gl_FragColor=vec4(vec3(.93,1.,.5)*g*k,g*k*.4);}`, { t: this.u.t, on: { value: 0 }, px: { value: 26 }, pull: { value: 0 }, m0: { value: new THREE.Vector3() }, m1: { value: new THREE.Vector3() }, m2: { value: new THREE.Vector3() }, m3: { value: new THREE.Vector3() } }, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); this.flies.frustumCulled = false; this.flies.renderOrder = 8; this.world.add(this.flies);
  }

  buildUmbrella() {
    const g = this.umb = new THREE.Group(), R = .62, n = 8, pos = [], col = [], idx = [], C = [new THREE.Color('#ff6f5e'), new THREE.Color('#ffe9dc')], S = 8, T = 10;
    for (let p = 0; p < n; p++) for (let i = 0; i <= S; i++) for (let j = 0; j <= T; j++) { const u = i / S, v = j / T, a = (p + u) * Math.PI * 2 / n, b = v * 1.32, sag = 1 - .10 * Math.sin(u * Math.PI) * v ** 3; pos.push(Math.cos(a) * Math.sin(b) * R * (1 - .03 * Math.sin(u * Math.PI)), Math.cos(b * sag) * R * .72, Math.sin(a) * Math.sin(b) * R); const c = C[p % 2]; col.push(c.r, c.g, c.b); if (i < S && j < T) { const o = p * (S + 1) * (T + 1) + i * (T + 1) + j; idx.push(o, o + T + 1, o + 1, o + 1, o + T + 1, o + T + 2); } }
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); b.setIndex(idx); b.computeVertexNormals();
    const top = new THREE.Mesh(b, new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .35, clearcoat: .7 })); top.castShadow = true;
    const st = new THREE.MeshStandardMaterial({ color: '#d9dee6', metalness: .8, roughness: .3 }), pole = new THREE.Mesh(new THREE.CylinderGeometry(.013, .013, 1.25, 10), st), tip = new THREE.Mesh(new THREE.SphereGeometry(.028, 12, 10), st); pole.position.y = -.16; tip.position.y = R * .74; g.add(top, pole, tip); g.position.set(this.catX + .12, 1.02, .02); this.world.add(g);
  }

  buildTree() {
    const g = this.tree = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#2f6b52', roughness: .9, flatShading: true }), w = new THREE.MeshStandardMaterial({ color: '#f5f9ff', roughness: .8, flatShading: true }); this.bulbs = [];
    for (let i = 0; i < 4; i++) { const r = .62 - i * .13, y = .34 + i * .30, c = new THREE.Mesh(new THREE.ConeGeometry(r, .52, 9), m), s = new THREE.Mesh(new THREE.ConeGeometry(r * .62, .30, 9), w); c.position.y = y; c.rotation.y = i; s.position.y = y + .125; s.rotation.y = i; g.add(c, s);
      for (let k = 0; k < 7 - i; k++) { const a = k / (7 - i) * 6.283 + i, b = new THREE.Mesh(new THREE.SphereGeometry(.036, 12, 10), new THREE.MeshStandardMaterial({ color: ['#ff6b5e', '#ffd166', '#7cc8ff'][(k + i) % 3], emissive: ['#ff3b2e', '#ffb300', '#3aa0ff'][(k + i) % 3], emissiveIntensity: 1.4, roughness: .3 })); b.position.set(Math.cos(a) * r * .86, y - .19, Math.sin(a) * r * .86); g.add(b); this.bulbs.push(b); } }
    const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? .055 : .12; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } const star = this.star = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .03, bevelSize: .012, bevelThickness: .012, bevelSegments: 3 }), new THREE.MeshStandardMaterial({ color: '#ffd45e', emissive: '#ffae00', emissiveIntensity: .9, metalness: .3, roughness: .3 })); star.position.y = 1.62; g.add(star);
    g.position.set(1.18, groundY(1.2, -.9) - .04, -.9); this.world.add(g);
  }

  /** Put the current colours on the sky, the land and the lamps. */
  tint(t) {
    const c = this.cur, u = this.u; u.t.value = t; for (const key of COL) u[key].value.copy(c[key]); for (const key of ['stars', 'wind', 'glow', 'rain', 'snow']) u[key].value = c[key];
    this.key.color.copy(c.key); this.key.intensity = c.keyI; this.rim.color.copy(c.key); this.rim.intensity = c.keyI * 1.1; this.hemi.color.copy(c.sky); this.hemi.groundColor.copy(c.gnd); this.hemi.intensity = c.hemi;
  }
  lightCat(cat, c) {
    const L = (o, k) => new THREE.Color(o).multiplyScalar(k);
    cat.light({ dir: (this.kd ||= new THREE.Vector3()).copy(this.key.position).normalize(), key: L(new THREE.Color(c.key).lerp(new THREE.Color('#dfe6f2'), .55), .55 + c.keyI * .62), sky: L(c.sky, .55 + c.hemi * .35), gnd: L(c.gnd, .55 + c.hemi * .2), rim: L(c.key, c.keyI * .7) });
  }

  update(t, dt) {
    const c = this.cur, u = this.u; u.t.value = t;
    let k = 1;
    if (this.to) {
      this.fade = Math.min(1, this.fade + (dt || .016) / 1.7); k = inOut(this.fade);
      for (const key in this.to) c[key] = this.to[key] instanceof THREE.Color ? this.from[key].clone().lerp(this.to[key], k) : typeof this.to[key] === 'number' ? mix(this.from[key], this.to[key], k) : this.to[key];
      if (this.fade >= 1) { this.to = this.from = null; }
    }
    this.tint(t);

    // The sun and moon are two sides of one ball. It spins in large, turns the right face out, then
    // shrinks back into its place in the sky.
    const i = this.intro ? seg(t, 0, 2.6) : 1, e = inOut(i), turn = outCubic(seg(t, 0, 3.0));
    const wide = this.aspect > 1.2, X = wide ? c.x * 1.12 : c.x, Y = wide ? c.y * .62 + .25 : c.y, R = c.r * (wide ? .62 : 1);
    const arc = this.to ? Math.sin(k * Math.PI) : 0;
    this.orb.position.set(mix(.85, X, e), mix(wide ? 1.6 : 2.2, Y, e) + arc * .35, mix(-3.4, -10, e) + arc * 3);
    this.orb.scale.setScalar(Math.max(.001, R * mix(.82, 1, e) * (1 - c.rain)));
    this.ball.rotation.y = c.moon * Math.PI + (1 - (this.intro ? turn : 1)) * -Math.PI * 5 + Math.sin(t * .3) * .10; this.ball.rotation.x = .08;
    this.ou.edge.value = mix(.5, -.5, c.moon) * e;
    const sunny = clamp(Math.cos(this.ball.rotation.y) * 1.6 + .2);
    this.rays.rotation.z = t * .16; this.rays.children.forEach((p, n) => { const s = sunny * (1 + .09 * Math.sin(t * 2 + n * 1.9)); p.scale.setScalar(Math.max(.001, .55 + .45 * s)); p.children[0].scale.setScalar(Math.max(.001, s)); });
    this.halo.material.uniforms.c.value.set(sunny > .5 ? '#ffc766' : '#9db8ff'); this.halo.material.uniforms.a.value = .25 + c.glow * .4;
    const v = this.orb.position.clone().project(this.cam); u.sun.value.set(v.x * .5 + .5, v.y * .5 + .5);

    const n = this.clouds.length; this.clouds.forEach((g, j) => { const on = clamp(c.clouds * n * .8 - j + .4); g.scale.setScalar(Math.max(.001, g.userData.s * (.4 + .6 * on) * (on > .02 ? 1 : 0) * (c.clouds > 1.1 ? 1.35 : 1) * (wide ? .72 : 1))); const span = 9.5, dx = ((g.userData.x + 4.75 + t * (.035 + c.wind * .10) * (1 + j * .12)) % span) - 4.75; g.position.x = dx; g.scale.multiplyScalar(Math.max(.001, smoothstep(-1.2, 1.1, dx))); g.position.y = (wide ? g.userData.y * .62 + .3 : g.userData.y) + smoothstep(1, 1.4, c.clouds) * (wide ? .8 : 1.5) * (j % 3 ? 1 : .55) + Math.sin(t * .5 + j) * .04; });

    this.flowers.visible = c.snow < .5; this.rainM.visible = c.rain > .01; this.snowM.visible = c.snow > .01;

    // Annie: follows the butterfly (or a firefly), and every few seconds goes for it.
    this.hasCat += ((this.wantCat ? 1 : 0) - this.hasCat) * Math.min(1, (dt || 1) * 7); if (Math.abs(this.hasCat - (this.wantCat ? 1 : 0)) < .01) this.hasCat = this.wantCat ? 1 : 0;
    const day = c.moon < .5 && c.rain < .4 && c.snow < .4, name = this.routine || (c.rain > .4 ? 'rain' : c.snow > .4 ? 'snow' : c.moon > .5 ? 'night' : 'play');
    const peek = routineAt(name, t, [0, 0]), near = this.catX + peek.x, chase = peek.move === 'crouch' || peek.move === 'jump' || peek.move === 'bat';
    const a = t * .85, side = peek.move === 'bat' ? .30 : -.62, bx = this.catX + mix(Math.sin(a) * .72 + .1, side, chase ? .8 : 0), by = mix(.98 + Math.sin(a * 2.3) * .15, peek.move === 'bat' ? .82 : .62 + (peek.move === 'jump' ? peek.u * .7 : 0), chase ? .85 : 0), bz = .35 + Math.cos(a * .9) * .2;
    const hov = this.aim(), P = this.ptr, f = this.flyAt ||= new THREE.Vector3(bx, by, bz), fk = hub.frozen !== null ? 1 : Math.min(1, (dt || 0) * (hov ? 9 : 4)); f.x += ((hov ? P.tgt.x : bx) - f.x) * fk; f.y += ((hov ? P.tgt.y : by) - f.y) * fk; f.z += ((hov ? P.tgt.z : bz) - f.z) * fk; P.speed *= Math.exp(-(dt || 0) * 5);
    this.fly.visible = day; this.fly.position.copy(f); this.fly.rotation.set(.5, Math.cos(a) * .9, -Math.cos(a) * .25); const fl = Math.sin(t * (21 + P.speed * 20)) * .95; this.wingL.rotation.y = -fl; this.wingR.rotation.y = fl; this.fly.scale.setScalar(this.hasCat * 1.15 + .001);
    this.flies.material.uniforms.on.value = clamp(c.moon - c.snow * 1.2); { const U = this.flies.material.uniforms, want = hov && U.on.value > .2 ? 1 : 0, ease = hub.frozen !== null ? 1 : Math.min(1, (dt || .016) * (want ? 4 : 2)); if (want && P.pull < .02) P.m.forEach((m) => m.copy(P.tgt)); P.pull += (want - P.pull) * ease; if (want) P.m.forEach((m, i) => m.lerp(P.tgt, hub.frozen !== null ? 1 : Math.min(1, (dt || .016) * [14, 7, 4, 2.4][i]))); U.pull.value = P.pull; U.m0.value.copy(P.m[0]); U.m1.value.copy(P.m[1]); U.m2.value.copy(P.m[2]); U.m3.value.copy(P.m[3]); P.grass += ((hov ? 1 : 0) - P.grass) * (hub.frozen !== null ? 1 : Math.min(1, (dt || .016) * 5)); u.mouse.value.set(P.gnd.x, P.gnd.z, P.grass); } this.flies.material.uniforms.px.value = this.stage ? this.stage.passes[1].canvas.width / 38 : 26;
    const look = c.rain > .4 ? [Math.sin(t * .5) * .4, .3] : [clamp((f.x - near) * 1.25 - peek.yaw * .6, -1, 1), clamp((f.y - .70) * 1.4, -.4, .9)];
    const now = routineAt(name, t, look), x = this.catX + now.x; this.cat.root.position.set(x, groundY(x, 0) + .015 + now.p.y * this.cat.size, 0); u.cat.value.set(x, this.hasCat * (1 - clamp(now.p.y * 1.2) * .7), 0);
    this.cat.lines = this.stage ? this.stage.passes[1].canvas.height : 800;
    this.lightCat(this.cat, c);
    if (this.hasCat > .01) this.cat.pose(t, now); this.cat.appear(this.hasCat);
    this.umb.visible = c.rain > .02 && this.hasCat > .05; this.umb.scale.setScalar(Math.max(.001, c.rain * this.hasCat)); this.umb.rotation.set(0, t * .25, -.10 + Math.sin(t * 1.3) * .03 * (1 + c.wind)); this.umb.position.y = groundY(this.catX, 0) + 1.05 * mix(.5, 1, c.rain);
    if (this.tree) { this.bulbs.forEach((b, j) => { b.material.emissiveIntensity = .5 + 1.5 * (.5 + .5 * Math.sin(t * 2.4 + j * 1.7)); }); this.star.rotation.y = Math.sin(t * .7) * .6; }
  }
}
