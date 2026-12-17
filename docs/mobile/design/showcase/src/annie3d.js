// Draws Annie from the skeleton in rig.js. One shader, two looks: a short-haired black cat with real
// fur shine for the 3D scenes, and a few flat tones with an outline for the small 2D Annie.
import * as THREE from 'three';
import { solve, PI, clamp, mix, bump } from './rig.js';
export { routineAt } from './rig.js';

const N = 32; // bones: 4 torso, 20 legs, 8 tail
const FRAG = `precision highp float;
uniform vec3 A[${N}],B[${N}];uniform vec2 R[${N}];uniform vec4 gb[6];uniform vec3 coat,mark,irisC;uniform vec3 sd1,sd2,hd,lo,hi,cam,key,keyC,sky,gnd,rimC;uniform mat3 headInv;uniform float hs,px,fade,eyeS;uniform vec4 face;/*lid,mouth,ears,pupil*/uniform vec2 gaze;uniform mat4 inv,toClip;
varying vec3 wp;
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float limb(vec3 p,vec3 a,vec3 b,float ra,float rb){vec3 d=b-a,q=p-a;float h=clamp(dot(q,d)/max(dot(d,d),1e-6),0.,1.);return length(q-d*h)-mix(ra,rb,h);}
float egg(vec3 p,vec3 r){float k=length(p/r),g=length(p/(r*r));return k*(k-1.)/max(g,1e-4);}
float hash(vec3 p){p=fract(p*vec3(.1031,.1103,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z*7.13);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
const vec3 EC=vec3(.0700,.016,.1000);
float earD(vec3 p){ // a thin, tall, hollow triangle
  float b=face.z;vec3 q=p-vec3(.082,.098,-.012);float a=.27+b*.70;q.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*q.xy;float c=b*.75;q.yz=mat2(cos(c),sin(c),-sin(c),cos(c))*q.yz;
  float y=clamp(q.y/.190,0.,1.),w=mix(.092,.006,pow(y,.92));float o=length(vec2(q.x,q.z*1.35))-w;o=max(o,q.y-.186);o=max(o,-.05-q.y);
  float h=length(vec2(q.x,(q.z-.046)*1.15))-w*.92;return smax(o*.72,-h*.8,.012);}
float headD(vec3 q){vec3 p=vec3(abs(q.x),q.yz);
  float d=egg(p-vec3(0.,.010,-.018),vec3(.154,.128,.156));
  d=smin(d,egg(p-vec3(.086,-.036,.026),vec3(.084,.074,.084)),.075);
  d=smin(d,limb(p,vec3(0.,.050,.098),vec3(0.,-.008,.176),.050,.027),.050);
  d=smin(d,egg(p-vec3(.027,-.043,.158),vec3(.043,.034,.044)),.034);
  float jaw=face.y*.085;d=smin(d,limb(p,vec3(0.,-.075-jaw*.35,.07),vec3(0.,-.076-jaw,.150-jaw*.25),.050,.029),.036);
  d=smin(d,limb(p,vec3(.028,.062,.122),vec3(.108,.076,.070),.018,.012),.045);
  d=smax(d,-(length(p-EC-vec3(.002,-.004,.022))-.051*eyeS),.026);
  d=smin(d,earD(p),.028);
  if(face.y>.02){d=smax(d,-egg(p-vec3(0.,-.062-jaw*.50,.160),vec3(.043,.010+jaw*.62,.085)),.012);
    d=min(d,limb(p,vec3(.020,-.050,.180),vec3(.019,-.080,.181),.0065,.0015));d=min(d,limb(p,vec3(.016,-.066-jaw*.92,.164-jaw*.2),vec3(.016,-.042-jaw*.92,.168-jaw*.2),.0055,.0015));}
  return d;}
float eyeBall(vec3 q){return length(vec3(abs(q.x),q.yz)-EC)-.0480*eyeS;}
// Lids follow the eyeball. The upper one slants down toward the nose: that is where the glare comes from.
float lidD(vec3 q){vec3 p=vec3(abs(q.x),q.yz)-EC;float r=length(p)-.0510*eyeS;float s=.048*eyeS;float up=mix(.66,-.40,face.x)*s+p.x*.50-p.x*p.x*5.;float dn=mix(-.60,-.36,face.x)*s+p.x*.16+p.x*p.x*4.;float slit=max(p.y-up,dn-p.y);return smax(r,-slit,.004);}
float faceD(vec3 p){vec3 q=headInv*(p-hd)/hs;float d=headD(q);d=smin(d,lidD(q),.016);return min(d,eyeBall(q))*hs;}
float chain(vec3 p,int a,int b,float k){float d=1e3;for(int i=a;i<b;i++)d=smin(d,limb(p,A[i],B[i],R[i].x,R[i].y),k);return d;}
float torso(vec3 p){float d=1e3;for(int i=0;i<4;i++){vec3 s=i<1?sd1:sd2;float w=i<3?.26:0.,x=dot(p-(A[i]+B[i])*.5,s);d=smin(d,limb(p+s*x*w,A[i],B[i],R[i].x,R[i].y)/(1.+w*.55),.10);}return d;}
float map(vec3 p){float d;vec4 g=gb[0];float b=length(p-g.xyz)-g.w;d=b>.14?b:torso(p);
  for(int i=0;i<4;i++){g=gb[i+1];b=length(p-g.xyz)-g.w;if(b>.10){d=min(d,b);continue;}int o=4+i*5;float l=limb(p,A[o],B[o],R[o].x,R[o].y);l=smin(l,chain(p,o+1,o+5,.028),.055);d=smin(d,l,i<2?.060:.075);}
  g=gb[5];b=length(p-g.xyz)-g.w;if(b>.10)d=min(d,b);else d=smin(d,chain(p,24,32,.012),.050);
  b=length(p-hd)-.36*hs;if(b>.10)d=min(d,b);else d=smin(d,faceD(p),.032*hs);return d;}
void main(){
  vec3 ro=(inv*vec4(cam,1.)).xyz,rd=normalize((inv*vec4(wp,1.)).xyz-ro);vec3 a=(lo-ro)/rd,b=(hi-ro)/rd,mn=min(a,b),mx=max(a,b);float tn=max(max(mn.x,mn.y),mn.z),tf=min(min(mx.x,mx.y),mx.z);if(tn>tf)discard;
  float s=max(tn,0.),d=1.,best=1e3,bs=s;for(int i=0;i<80;i++){d=map(ro+rd*s);float c=d/(px*s);if(c<best){best=c;bs=s;}if(d<.0009||s>tf)break;s+=d*.80;}
  bool hit=d<.003;
#ifdef TOON
  if(!hit){if(best<1.05){gl_FragColor=vec4(.0930,.1144,.1529,1.);
#include <colorspace_fragment>
    return;}discard;}
#endif
  if(!hit)s=bs;
  vec3 p=ro+rd*s;
  // Which bone is this hair on, and which way does it lie?
  vec3 q=headInv*(p-hd)/hs;float dh=headD(q),el=lidD(q),eb=eyeBall(q),bd=1e3;vec3 comb=vec3(0,0,-1),lc=p,flow=vec3(0.);int part=0;float along=0.;
  for(int i=0;i<${N};i++){vec3 ab=B[i]-A[i],pa=p-A[i];float L=max(length(ab),1e-4),h=clamp(dot(pa,ab)/(L*L),0.,1.),c=length(pa-ab*h)-mix(R[i].x,R[i].y,h);if(i<4)c-=.015;flow+=ab/L*(i<4?-1.:1.)*exp(-34.*max(c,-.05));if(c<bd){bd=c;part=i;comb=ab/L*(i<4?-1.:1.);vec3 x=normalize(cross(comb,abs(comb.y)<.9?vec3(0,1,0):vec3(1,0,0))),y=cross(comb,x);lc=vec3(dot(pa,x),dot(pa,y),dot(pa,comb));along=h;}}
  comb=normalize(flow);bool head=min(dh,min(el,eb))*hs<bd+.004;if(head){part=40;lc=q*1.3;comb=transpose(headInv)*normalize(vec3(q.x*1.6,q.y*.9+.10,-.9));}
  float s1=noise(lc*vec3(62.,62.,7.)),s2=noise(lc*vec3(125.,125.,12.)+7.),str=s1*.6+s2*.4;
  if(head){s1=noise(vec3(q.x*130.,q.y*110.,q.z*26.));s2=noise(vec3(q.xy*64.,q.z*14.)+5.);str=s1*.55+s2*.45;}
  float cover=1.;
  if(!hit){cover=1.-smoothstep(-.2,1.9,best-str*1.5+.25);if(cover<.02)discard;}
  vec2 e=vec2(1.,-1.)*.0016;vec3 n=normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));
  vec3 v=-rd;float ax=abs(q.x);
  vec3 c=coat,silver=mark;float pale=smoothstep(.02,.2,dot(coat,vec3(.33)));float gloss=0.,bare=0.,ragged=(str-.5)*.05;int mark=0;
  if(head){
    float tip=smoothstep(.225,.252,q.y+ragged*.5)*(1.-face.z);c=mix(c,silver*.85,tip*.85);
    float st=smoothstep(.050,.028,ax+ragged)*smoothstep(.078,.094,q.y+ragged*.4)*smoothstep(.150,.130,q.y+ragged*.4)*smoothstep(-.02,.05,q.z);c=mix(c,silver*.8,st*.80);if(max(tip,st)>.5)mark=1;
    vec3 ip=vec3(ax,q.yz)-vec3(.094,.175,.020);float inner=smoothstep(.060,.018,length(ip*vec3(1.2,.60,1.)))*step(0.,q.z+.012)*smoothstep(.115,.135,q.y);c=mix(c,mix(vec3(.085,.062,.068),vec3(.50,.26,.22),pale),inner*.75);if(inner>.5)mark=2;
    float nose=smoothstep(.0200,.0155,length((q-vec3(0.,-.0135,.2000))*vec3(1.0+.9*smoothstep(.0,-.02,q.y+.010),1.30,.8)));c=mix(c,mix(vec3(.050,.052,.062),vec3(.38,.16,.14),pale),nose);gloss=max(gloss,nose*.75);bare=max(bare,nose);if(nose>.4)mark=1;
    float lip=smoothstep(.0042,.0012,abs(q.y+.052-.10*ax+1.2*ax*ax))*smoothstep(.055,.035,ax)*step(.12,q.z)*.7+smoothstep(.003,.001,ax)*step(-.052,q.y)*step(q.y,-.024)*step(.15,q.z);c=mix(c,vec3(.0015),clamp(lip,0.,1.)*(1.-smoothstep(.05,.2,face.y)));
    if(face.y>.02){float jaw=face.y*.085,m=egg(vec3(q.x,q.y+.062+jaw*.5,q.z-.154),vec3(.045,.014+jaw*.66,.098));float in_=smoothstep(.006,-.004,m);vec3 mc=mix(vec3(.060,.010,.014),vec3(.46,.15,.16),smoothstep(-.070-jaw*.45,-.078-jaw*.85,q.y));c=mix(c,mc,in_);gloss=max(gloss,in_*.6);bare=max(bare,in_);if(in_>.5)mark=3;
      float th=min(limb(vec3(ax,q.yz),vec3(.020,-.050,.180),vec3(.019,-.080,.181),.0065,.0015),limb(vec3(ax,q.yz),vec3(.016,-.066-jaw*.92,.164-jaw*.2),vec3(.016,-.042-jaw*.92,.168-jaw*.2),.0055,.0015));float tt=smoothstep(.0022,.0008,th);c=mix(c,vec3(.72,.69,.60),tt);bare=max(bare,tt);}
  } else if(part>=24){float k=smoothstep(0.,.35,float(part)-30.+along+ragged*6.);c=mix(c,silver*.75,k);if(k>.5)mark=1;}
  else if(part>=4){int l=(part-4)-((part-4)/5)*5;if(l==4){float g=abs(fract(lc.x*26.+.5)-.5);c*=mix(.35,1.,smoothstep(.03,.16,g));}}
  if(head&&face.x>.80){vec3 lp=vec3(ax,q.yz)-EC;float ln=smoothstep(.0034,.0010,abs(lp.y+.018-lp.x*.30-lp.x*lp.x*5.))*step(abs(lp.x),.046)*step(0.,lp.z);c=mix(c,vec3(.0012),ln*smoothstep(.80,.97,face.x));if(abs(lp.y+.018-lp.x*.30-lp.x*lp.x*5.)<.010&&abs(lp.x)<.052&&lp.z>0.)mark=1;}
  bool eye=head&&eb<min(dh,el)+.0004;
#ifdef TOON
  {float l=dot(n,normalize(vec3(-.35,.80,.50)))*.5+.5;vec3 col=l>.90?vec3(.0409,.0529,.0802):l>.60?vec3(.0160,.0194,.0307):l>.30?vec3(.0070,.0080,.0116):vec3(.0042,.0048,.0070);
   if(mark==1)col=l>.55?vec3(.4851,.5395,.6172):vec3(.2874,.3231,.3916);if(mark==2)col=vec3(.0409,.0529,.0802);if(mark==3)col=vec3(.52,.16,.18);
   if(eye){vec3 w=normalize(vec3(ax,q.yz)-EC);float g=sign(q.x);vec3 vh=headInv*v;vec2 u=vec2(w.x*g-gaze.x*.42-.10*g-vh.x*.50,w.y-gaze.y*.30-vh.y*.25)/vec2(mix(.24,.46,face.w),.62);col=length(u)<1.?vec3(.0040,.0044,.0056):vec3(.9047,.9216,.9387);}
   gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
   return;}
#endif
  float ao=1.;for(int i=1;i<4;i++){float h=float(i)*.050;ao-=(h-map(p+n*h))*(1.5/float(i));}ao=clamp(ao,.10,1.);float low=smoothstep(-.05,.30,p.y);
  float sh=1.,m=.022;for(int i=0;i<9;i++){float h=map(p+key*m);sh=min(sh,10.*h/m);m+=clamp(h,.028,.16);if(sh<.02||m>1.2)break;}sh=clamp(sh,0.,1.)*.88+.12;
  vec3 col;
  if(eye){
    vec3 w=normalize(vec3(ax,q.yz)-EC);float g=sign(q.x);vec2 u=vec2(w.x*g-gaze.x*.36-.06*g,w.y-gaze.y*.26);float r=length(u),an=atan(u.y,u.x);
    float fib=noise(vec3(an*9.,r*5.,2.))*.6+noise(vec3(an*24.,r*9.,5.))*.4;vec3 iris=mix(irisC*1.7,irisC,smoothstep(.10,.62,r));iris*=.62+.62*fib;iris=mix(iris,vec3(.78,.74,.50),smoothstep(.34,.10,r)*.30);iris*=1.-.88*smoothstep(.52,.66,r);
    vec2 sl=vec2(abs(u.x)/mix(.050,.36,face.w),abs(u.y)/mix(.47,.40,face.w));float slit=smoothstep(1.06,.94,sl.x+sl.y*sl.y),disc=smoothstep(1.05,.95,length(sl)),pu=mix(slit,disc,smoothstep(.2,.5,face.w));
    iris=mix(iris,vec3(.0015),pu);float shade=smoothstep(0.,.0105,el)*.62+.38;
    vec3 amb=mix(gnd,sky,.75);col=iris*(amb*.50+keyC*(.30+.35*max(dot(n,key),0.))*sh+.14)*shade;
    vec3 hv=normalize(key+v);col+=keyC*(pow(max(dot(n,hv),0.),420.)*2.4+pow(max(dot(n,normalize(vec3(-.35,.65,.75))),0.),240.)*.55)*shade;col+=sky*pow(1.-max(dot(n,v),0.),4.)*.30;
  } else {
    n=normalize(n+(vec3(s1,s2,noise(lc*vec3(90.,90.,20.)+3.))-.5)*.22*(1.-bare));
    vec3 T=normalize(comb-n*dot(comb,n)+n*.16+(str-.5)*.5*cross(n,comb));
    c*=mix(mix(.78+.44*str,.50+1.0*str,pale),1.,bare);if(!head&&part<24)c*=1.-pale*(1.-bare)*.42*smoothstep(.15,.75,sin(lc.z*34.+s2*1.6+float(part)*1.7));if(head)c*=1.-pale*(1.-bare)*.38*smoothstep(.2,.8,sin(ax*120.+q.y*30.))*smoothstep(.04,.09,q.y)*step(q.y,.17);
    float nl=dot(n,key),wr=clamp(nl*.72+.28,0.,1.);vec3 amb=mix(gnd,sky,n.y*.5+.5)*ao*(low*.4+.6);
    col=c*(keyC*wr*sh+amb*1.25);
    // Hair shine (Kajiya-Kay): light runs across the lie of the coat in bands, not spots.
    vec3 H=normalize(key+v);float th=dot(T,H),sn=sqrt(max(1.-th*th,0.)),vis=smoothstep(-.25,.45,nl)*sh;float b1=pow(sn,90.),b2=pow(max(1.-pow(dot(normalize(T+n*.22),H),2.),0.),16.);
    col+=(1.-bare)*vis*keyC*(vec3(.62,.70,.84)*b1*.034+vec3(.72,.66,.62)*b2*.0036)*(.60+.80*str);
    vec3 H2=normalize(normalize(vec3(-.3,1.,.25))+v);float t2=dot(T,H2);col+=(1.-bare)*sky*pow(max(1.-t2*t2,0.),22.)*.011*(.60+.80*str)*ao*smoothstep(-.1,.7,n.y+.2);
    float fr=1.-clamp(dot(n,v),0.,1.);col+=(1.-bare)*(sky*.020*ao+rimC*smoothstep(-.2,.8,dot(n,normalize(vec3(key.x,.5,key.z*.3))))*.048)*pow(fr,3.4)*(.5+str);
    col+=keyC*pow(max(dot(n,H),0.),mix(30.,150.,gloss))*gloss*.30*sh;
  }
  col=col/(1.+max(max(col.r,col.g),col.b)*.10);
  vec4 clip=toClip*vec4(p,1.);gl_FragDepth=clamp(clip.z/clip.w*.5+.5,0.,1.);gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
  gl_FragColor*=cover*fade;}`;

const V = () => new THREE.Vector3();
export class Cat3D {
  constructor({ coat = null, mark = null, iris = null, toon = false, head = 1.30, fat = 1.16, size = .66 } = {}) {
    Object.assign(this, { toon, headScale: head, fat, size, lines: 800, root: new THREE.Group(), v: Array.from({ length: 4 }, V), e: new THREE.Euler(), m4: new THREE.Matrix4() });
    this.tilt = new THREE.Group(); this.root.add(this.tilt);
    const arr = (n, f) => ({ value: Array.from({ length: n }, f) }), vec = () => ({ value: V() }), col = () => ({ value: new THREE.Color() });
    this.u = { coat: { value: coat ? new THREE.Color(coat) : new THREE.Color().setRGB(.0075, .0078, .0105) }, mark: { value: mark ? new THREE.Color(mark) : new THREE.Color().setRGB(.27, .30, .36) }, irisC: { value: iris ? new THREE.Color(iris) : new THREE.Color().setRGB(.36, .45, .49) }, A: arr(N, V), B: arr(N, V), R: arr(N, () => new THREE.Vector2()), gb: arr(6, () => new THREE.Vector4()), sd1: vec(), sd2: vec(), hd: vec(), lo: vec(), hi: vec(), cam: vec(), key: { value: new THREE.Vector3(.5, .7, .5).normalize() }, keyC: col(), sky: col(), gnd: col(), rimC: col(), headInv: { value: new THREE.Matrix3() }, hs: { value: head }, px: { value: .002 }, fade: { value: 1 }, eyeS: { value: toon ? 1.42 : 1 }, face: { value: new THREE.Vector4() }, gaze: { value: new THREE.Vector2() }, inv: { value: new THREE.Matrix4() }, toClip: { value: new THREE.Matrix4() } };
    const m = this.skin = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({ uniforms: this.u, defines: toon ? { TOON: 1 } : {}, vertexShader: 'varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: FRAG, side: THREE.BackSide, transparent: true, toneMapped: false, depthTest: !toon, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    m.frustumCulled = false; m.renderOrder = 5; this.tilt.add(m);
    m.onBeforeRender = (r, s, cam) => { const u = this.u, w = this.tilt.matrixWorld; u.inv.value.copy(w).invert(); u.toClip.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(w); u.cam.value.setFromMatrixPosition(cam.matrixWorld); u.px.value = 2 * Math.tan(cam.fov * PI / 360) / this.lines; m.material.uniformsNeedUpdate = true; };
    this.face = new THREE.Group(); this.tilt.add(this.face); this.wm = new THREE.MeshBasicMaterial({ color: '#dfe5ee', transparent: true, opacity: .55 });
    const hair = (pts, r) => { const w = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(...pts.map((q) => new THREE.Vector3(...q))), 12, r, 4), this.wm); w.renderOrder = 6; w.frustumCulled = false; this.face.add(w); };
    if (!toon) for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i++) { const a = (i - 3) * .13, L = .20 + (i % 3) * .035, x = .048 + (i % 2) * .010; hair([[s * x, -.040 - (i % 4) * .007, .182 - (i % 2) * .012], [s * (.048 + L * .55), -.030 - a * .10, .200], [s * (.048 + L), -.060 - a * .55, .140]], .0011); }
      for (let i = 0; i < 3; i++) hair([[s * (.060 + i * .010), .082, .125], [s * (.075 + i * .02), .135, .155], [s * (.105 + i * .025), .170 - i * .008, .140]], .0009);
    }
  }
  light({ dir, key, sky, gnd, rim }) { const u = this.u; this.dir = dir; u.keyC.value.copy(key); u.sky.value.copy(sky); u.gnd.value.copy(gnd); u.rimC.value.copy(rim); }
  pose(t, { p, yaw, blink = true }) {
    const u = this.u, b = solve(p, { fat: this.fat }), all = [...b.torso, ...b.legs, ...b.tail];
    const lo = u.lo.value.set(9, 9, 9), hi = u.hi.value.set(-9, -9, -9), [a, c] = this.v, grow = (v, r) => { lo.min(a.copy(v).addScalar(-r)); hi.max(a.copy(v).addScalar(r)); };
    all.forEach(([f, g, r0, r1], i) => { u.A.value[i].fromArray(f); u.B.value[i].fromArray(g); u.R.value[i].set(r0, r1); grow(u.A.value[i], r0 + .03); grow(u.B.value[i], r1 + .03); });
    // A ball round each limb, big enough to hold every bone in it: the shader may skip what is far, never what is near.
    [[0, 4], [4, 9], [9, 14], [14, 19], [19, 24], [24, 32]].forEach(([i0, i1], k) => { c.set(0, 0, 0); for (let i = i0; i < i1; i++) c.add(u.A.value[i]).add(u.B.value[i]); c.multiplyScalar(.5 / (i1 - i0)); let r = 0; for (let i = i0; i < i1; i++) r = Math.max(r, c.distanceTo(u.A.value[i]) + u.R.value[i].x, c.distanceTo(u.B.value[i]) + u.R.value[i].y); u.gb.value[k].set(c.x, c.y, c.z, r + .02); });
    u.sd1.value.fromArray(b.side1); u.sd2.value.fromArray(b.side2); u.hd.value.fromArray(b.hd); u.hs.value = this.headScale; grow(u.hd.value, .36 * this.headScale);
    this.e.set(-p.look[1] * .75, p.look[0] * .95, p.roll, 'YXZ'); u.headInv.value.setFromMatrix4(this.m4.makeRotationFromEuler(this.e)).transpose(); this.face.position.copy(u.hd.value); this.face.rotation.copy(this.e); this.face.scale.setScalar(this.headScale);
    const bl = blink ? Math.max(bump(t % 4.3, 4.14, 4.3), bump((t + 1.7) % 9.7, 9.54, 9.7)) : 0; u.face.value.set(Math.max(p.lid, bl), p.mouth, p.ears, p.pupil); u.gaze.value.set(clamp(p.look[0], -1, 1) * .8, clamp(p.look[1], -1, 1) * .7);
    this.skin.position.addVectors(lo, hi).multiplyScalar(.5); this.skin.scale.subVectors(hi, lo);
    // Rolling over turns all of her, head included, about her own spine, then lets her down onto her back.
    this.root.rotation.set(0, yaw, 0); const k = clamp(Math.abs(p.spin) / 2.75), pivot = mix(.30, .60, k); this.tilt.rotation.set(p.pitch, 0, p.spin, 'XYZ'); a.set(0, pivot, 0).applyEuler(this.tilt.rotation); this.tilt.position.set(-a.x, pivot - a.y - k * .40, -a.z); this.lift = p.y;
    if (this.dir) u.key.value.copy(this.dir).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -yaw).applyMatrix4(this.m4.makeRotationFromEuler(this.tilt.rotation).transpose()).normalize();
  }
  appear(k) { k = clamp(k); this.root.scale.setScalar(this.size); this.root.visible = k > .01; this.u.fade.value = k; this.wm.opacity = .55 * k; }
}
