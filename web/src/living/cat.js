// Ported from docs/mobile/design/showcase/src (the mockup). Same scene, same code, so the site and the design stay one thing.
// Draws a cat from the skeleton in rig.js. Skin, muscles and four-toed paws are one smooth surface;
// the coat is real depth on top of it: the ray walks through a layer of separate, combed strands, so
// the outline is soft and the light catches hair, not plastic. The same skeleton with TOON draws the
// small 2D Annie in flat tones.
import * as THREE from 'three';
import { solve, PI, clamp, mix, bump } from './rig.js';
export { routineAt } from './rig.js';

const N = 32; // bones: 4 torso, 20 legs, 8 tail
const FRAG = `precision highp float;
uniform vec4 D[${N}];/*bone, and one over its length squared*/uniform vec3 A[${N}],B[${N}],pO[4],pF[4],pS[4];uniform vec2 R[${N}];uniform vec4 gb[6];uniform vec3 coat,mark,irisC,sd1,sd2,hd,lo,hi,cam,key,keyC,sky,gnd,rimC;uniform mat3 headInv;uniform float far,hs,px,fade,eyeS,fur,fluff,bib,slant,pale,hf,earS;uniform vec3 EC;uniform vec4 face;/*lid,mouth,ears,pupil*/uniform vec2 gaze;uniform mat4 inv,toClip;
varying vec3 wp;
float fk=1.; // 1: the outside of the coat. 0: the skin under it.
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float limb(vec3 p,vec3 a,vec3 b,float ra,float rb){vec3 d=b-a,q=p-a;float h=clamp(dot(q,d)/max(dot(d,d),1e-6),0.,1.);return length(q-d*h)-mix(ra,rb,h);}
float bone(vec3 p,int i){vec3 q=p-A[i];vec4 d=D[i];float h=clamp(dot(q,d.xyz)*d.w,0.,1.);return length(q-d.xyz*h)-mix(R[i].x,R[i].y,h);}
float egg(vec3 p,vec3 r){float k=length(p/r),g=length(p/(r*r));return k*(k-1.)/max(g,1e-4);}
float hash(vec3 p){p=fract(p*vec3(.1031,.1103,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z*7.13);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float earD(vec3 p){float b=face.z;vec3 q=(p-vec3(.084,.092,-.014))/earS;float a=.30+b*.70;q.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*q.xy;float c=b*.75;q.yz=mat2(cos(c),sin(c),-sin(c),cos(c))*q.yz;
  float y=clamp(q.y/.178,0.,1.),w=mix(.090,.010,pow(y,1.05));float o=length(vec2(q.x,q.z*1.30))-w;o=max(o,q.y-.172);o=max(o,-.05-q.y);float h=length(vec2(q.x,(q.z-.048)*1.12))-w*.90;return smax(o*.72,-h*.8,.014)*earS;}
float headD(vec3 q){vec3 p=vec3(abs(q.x),q.yz);
  float d=egg(p-vec3(0.,.008,-.020),vec3(.152,.126,.154));
  d=smin(d,egg(p-vec3(.082,-.034,.022),vec3(.086,.074,.086)),.085);
  d=smin(d,limb(p,vec3(0.,.044,.090),vec3(0.,-.010,.166),.054,.030),.060);
  d=smin(d,egg(p-vec3(.026,-.041,.150),vec3(.044,.034,.044)),.040);
  float jaw=face.y*.085;d=smin(d,limb(p,vec3(0.,-.070-jaw*.35,.07),vec3(0.,-.070-jaw,.140-jaw*.25),.050,.031),.042);
  d=smin(d,limb(p,vec3(.030,.058,.112),vec3(.108,.066-slant*.02,.062),.014,.010),.055);
  d=smax(d,-(length(p-EC-vec3(.002,-.003,.022))-.051*eyeS),.030);
  d=smin(d,earD(p),.034);
  if(face.y>.02){d=smax(d,-egg(p-vec3(0.,-.058-jaw*.50,.152),vec3(.041,.010+jaw*.62,.085)),.012);
    d=min(d,limb(p,vec3(.019,-.048,.172),vec3(.018,-.074,.173),.0058,.0015));d=min(d,limb(p,vec3(.015,-.062-jaw*.92,.156-jaw*.2),vec3(.015,-.040-jaw*.92,.160-jaw*.2),.0048,.0015));}
  return d;}
float eyeBall(vec3 q){return length(vec3(abs(q.x),q.yz)-EC)-.0480*eyeS;}
// Lids follow the eyeball. slant tips the upper one toward the nose: more is sterner, none is soft.
float lidD(vec3 q){vec3 p=vec3(abs(q.x),q.yz)-EC;float r=length(p)-.0512*eyeS,s=.048*eyeS;if(pale>.5){float o=max(.02,1.-smoothstep(0.,.84,face.x));vec2 e=vec2(p.x+.001,p.y-p.x*.10+(1.-o)*s*.45)/(s*vec2(.80,.74*o));return smax(r,-(length(e)-1.)*s*.7*o,.004);}float up=mix(.72,-.40,face.x)*s+p.x*slant-p.x*p.x*(3.+4.*(1.-slant)),dn=mix(-.66,-.36,face.x)*s+p.x*.14+p.x*p.x*5.;return smax(r,-max(max(p.y-up,dn-p.y),abs(p.x+.002)-.0375*eyeS),.004);}
float gH,gL,gE,gT;
float faceD(vec3 p){vec3 q=headInv*(p-hd)/hs;gT=1.-.85*smoothstep(.16,.27,q.y);gT*=mix(1.,.10+.90*smoothstep(.052*eyeS,.112*eyeS,length(vec3(abs(q.x),q.yz)-EC)),pale);gH=headD(q);gL=lidD(q);gE=eyeBall(q);return min(smin(gH,gL,.020),gE)*hs;}
// A paw: a pad of muscle and four round toes.
float pawD(vec3 p,int i){vec3 q=p-pO[i],u=cross(pF[i],pS[i]);q=vec3(abs(dot(q,pS[i])),dot(q,u)*sign(u.y+1e-4),dot(q,pF[i]));
  float d=egg(q-vec3(0.,.004,.006),vec3(.047,.035,.052));float t=egg(q-vec3(.0165,-.003,.056),vec3(.0185,.0215,.029));t=min(t,egg(q-vec3(.0440,-.005,.037),vec3(.0180,.0205,.027)));return smin(d,t,.016);}
float map(vec3 p){float d,dT=1e3,F=fur*fk;gE=gH=gL=9.;
  {vec4 g=gb[0];float b=length(p-g.xyz)-g.w;if(b>.14)dT=b;else{for(int j=0;j<4;j++){vec3 q=p;float fl=1.;if(j<3){vec3 s=j<1?sd1:sd2;q+=s*dot(p-A[j]-D[j].xyz*.5,s)*.24;fl=.885;}dT=smin(dT,bone(q,j)*fl,.13);}dT-=F;}}d=dT;
  for(int k=0;k<4;k++){vec4 g=gb[k+1];float b=length(p-g.xyz)-g.w;if(b>.12){d=min(d,b);continue;}int o=4+k*5;bool fr=k<2;
    float l=smin(bone(p,o),bone(p,o+1),fr?.07:.10),m=bone(p,o+2);if(m<.30){l=smin(l,m,.050);l=smin(l,bone(p,o+3),.050);l=smin(l,bone(p,o+4),.050);if(length(p-pO[k])<.15)l=smin(l,pawD(p,k),.022);}
    d=min(d,smin(dT,l-F*.45,fr?.075:.115));}
  {vec4 g=gb[5];float b=length(p-g.xyz)-g.w;if(b>.12)d=min(d,b);else{float l=1e3;for(int j=24;j<32;j++)l=smin(l,bone(p,j),.030);d=min(d,smin(dT,l-F*(.9+fluff),.060));}}
  float b=length(p-hd)-.46*hs;if(b>.12)d=min(d,b);else{float fd=faceD(p);d=smin(d,fd-F*hf*gT,.070*hs);}return d;}
vec3 tet(int i){return i==0?vec3(1,-1,-1):i==1?vec3(-1,-1,1):i==2?vec3(-1,1,-1):vec3(1,1,1);}
void main(){
  vec3 ro=(inv*vec4(cam,1.)).xyz,rd=normalize((inv*vec4(wp,1.)).xyz-ro);vec3 a=(lo-ro)/rd,b=(hi-ro)/rd,mn=min(a,b),mx=max(a,b);float tn=max(max(mn.x,mn.y),mn.z),tf=min(min(mx.x,mx.y),mx.z);if(tn>tf)discard;
#ifdef TOON
  fk=0.;
#endif
  // One loop does all the measuring, a stage at a time: reach the coat, look under it, find the surface's
  // direction, its nooks, its shadow. (Written out separately this takes graphics drivers ages to prepare.)
  float s=max(tn,0.),d,best=1e3,F0=.01,ao=1.,sh=1.,m=.045,eps=.0040;vec3 x=ro+rd*s,p=x,n=vec3(0.),v=-rd,nc=vec3(0.,-.0155,.1880);int ph=0,nn=0;bool eye=false,nosy=false,mouthy=false,skin=false;float jaw=face.y*.085;
#ifdef TOON
  fk=0.;
#endif
  // Most of the box round her is empty air. Start at the first ball the ray meets; if it meets none, stop here.
  {float a0=1e3,a1=-1.;for(int k=0;k<7;k++){vec4 g=k<6?gb[k]:vec4(hd,.46*hs);vec3 o=ro-g.xyz;float b=dot(o,rd),c=dot(o,o)-(g.w+.05)*(g.w+.05),h=b*b-c;if(h>0.){h=sqrt(h);a0=min(a0,-b-h);a1=max(a1,-b+h);}}if(a1<0.)discard;s=max(s,a0);tf=min(tf,a1);x=ro+rd*s;}
  for(int i=0;i<118;i++){d=map(x);
    if(ph==0){best=min(best,d/(px*s));if(d<.0012){p=x;fk=0.;ph=1;}else if(s>tf)break;else{s+=d*.92;x=ro+rd*s;}}
    else if(ph==1){if(nn==0)F0=max(d,fur*.16);bool fc=length(p-hd)<.25*hs;
      if(!fc||d<.0007||nn>9){if(fc&&d<.003&&gE<2.){vec3 z=headInv*(x-hd)/hs;eye=gE<min(gH,gL)+.0012;nosy=length((z-nc)*vec3(1.,1.2,.8))<.024;mouthy=face.y>.02&&egg(vec3(z.x,z.y+.058+jaw*.5,z.z-.146),vec3(.046,.018+jaw*.66,.104))<.002;}
        skin=eye||nosy||mouthy;
#ifdef TOON
        skin=true;
#endif
        if(skin){p=x;eps=.0014;}else fk=1.;ph=2;nn=0;x=p+tet(0)*eps;}
      else{x+=rd*d*.9;nn++;}}
    else if(ph==2){n+=tet(nn)*d;nn++;if(nn==4){n=normalize(n);
#ifdef TOON
        break;
#endif
        ph=3;nn=1;x=p+n*.052;}else x=p+tet(nn)*eps;}
    else if(ph==3){float h=float(nn)*.052;ao-=(h-d)*(1.35/float(nn));nn++;if(nn==4){ph=4;nn=0;x=p+key*m;}else x=p+n*float(nn)*.052;}
    else{sh=min(sh,9.*(d+.006)/m);m+=clamp(d,.035,.17);nn++;if(sh<.02||m>1.2||nn>5)break;x=p+key*m;}}
#ifdef TOON
  if(ph==0){if(best<1.05){gl_FragColor=vec4(.0930,.1144,.1529,1.);
#include <colorspace_fragment>
    return;}discard;}
#else
  if(ph==0)discard;
#endif
  ao=clamp(ao,.12,1.);sh=clamp(sh,0.,1.)*.86+.14;float low=smoothstep(-.05,.30,p.y);
  // Which bone does this hair grow on, and which way does it lie?
  vec3 q=headInv*(p-hd)/hs;float el=lidD(q);float bd=1e3,along=0.;bool head=false;vec3 flow=vec3(0.),bx,by,bz=vec3(0,0,1),bo=p;int part=0;
  for(int i=0;i<${N};i++){vec3 ab=B[i]-A[i],pa=p-A[i];float L=max(length(ab),1e-4),h=clamp(dot(pa,ab)/(L*L),0.,1.),c=length(pa-ab*h)-mix(R[i].x,R[i].y,h);if(i<4)c-=.018;vec3 dir=ab/L*(i<4?-1.:1.);flow+=dir*exp(-17.*max(c,-.08));if(c<bd){bd=c;part=i;bz=dir;bo=A[i];along=h;}}
  head=skin&&(eye||nosy||mouthy)||egg(q-vec3(0.,.0,0.),vec3(.175,.150,.215))*hs<bd+.012||(q.y>.05&&q.y<.32&&length(vec2(q.z*1.4,max(0.,abs(q.x)-.16)))<.12);vec3 comb=normalize(flow);if(head){part=40;bo=hd;bz=transpose(headInv)*vec3(0.,0.,-1.);comb=transpose(headInv)*normalize(vec3(q.x*1.7,q.y*.9+.10,-.9));}
  bx=normalize(cross(bz,abs(bz.y)<.9?vec3(0,1,0):vec3(1,0,0)));by=cross(bz,bx);float ax=abs(q.x);
  float rag=noise((p-bo)*46.)-.5;
  vec3 c=coat;float bare=0.,gloss=0.;int tone=0;
  // ---- markings ----
  if(head){
    float tip=smoothstep(.212,.242,q.y+rag*.03)*(1.-face.z);c=mix(c,mark*.85,tip*(1.-pale)*.85);if(tip>.5)tone=1;
    float st=smoothstep(.046,.026,ax+rag*.03)*smoothstep(.074,.092,q.y+rag*.02)*smoothstep(.146,.126,q.y+rag*.02)*smoothstep(-.02,.05,q.z);st*=1.-pale;c=mix(c,mark*.75,st*.75);if(st>.5)tone=1;
    vec3 ip=vec3(ax,q.yz)-vec3(.104,.160,.020);float inner=smoothstep(.058,.018,length(ip*vec3(1.1,.62,1.)))*step(-.012,q.z)*smoothstep(.108,.130,q.y);c=mix(c,mix(vec3(.11,.070,.072),vec3(.62,.34,.30),pale),inner*.8);if(inner>.5)tone=2;
    float bw=bib*smoothstep(.066,.040,length(vec2(ax*.85,(q.y+.052)*1.05))+rag*.02)*smoothstep(.02,.09,q.z)+bib*smoothstep(.026,.010,ax+rag*.02)*smoothstep(-.02,.02,q.y)*smoothstep(.125,.07,q.y)*step(0.,q.z);c=mix(c,mark,clamp(bw,0.,1.));
    float lip=(smoothstep(.0050,.0018,abs(q.y+.053-.34*ax+1.5*ax*ax))*smoothstep(.046,.030,ax)+smoothstep(.0038,.0014,ax)*step(-.050,q.y)*step(q.y,-.026))*step(.10,q.z)*(1.-smoothstep(.02,.15,face.y));c*=1.-.80*clamp(lip,0.,1.);
    float tb=pale*(1.-clamp(bw,0.,1.))*.45*smoothstep(.25,.8,sin(ax*95.+q.y*20.+rag*2.))*smoothstep(.035,.075,q.y)*step(q.y,.150);c*=1.-tb;
  } else if(part>=24){float k=smoothstep(0.,.35,float(part)-30.+along+rag*.6);c=mix(c,mark*mix(.75,1.,pale),k);if(k>.5)tone=1;c*=1.-pale*(1.-k)*.35*smoothstep(.2,.8,sin((float(part)+along)*5.2));}
  else{c*=1.-pale*.40*smoothstep(.25,.85,sin(dot(p-bo,bz)*24.+rag*2.4+float(part)*1.3))*(part<4?1.:.7);
    vec3 cc=p-(B[2]+normalize(B[2]-A[0])*.02+vec3(0.,-.10,.02));float ch=bib*smoothstep(.30,.20,length(cc*vec3(1.5,.80,1.))+rag*.05);float sock=part>=4?bib*step(2.5,float((part-4)-((part-4)/5)*5))*smoothstep(.0,.2,along+rag*.4+float((part-4)-((part-4)/5)*5)-3.):0.;c=mix(c,mark,clamp(max(ch,sock),0.,1.));}
  if(head&&skin){
    float nose=smoothstep(.0195,.0150,length((q-nc)*vec3(1.+.9*smoothstep(0.,-.02,q.y+.012),1.30,.8)));c=mix(c,mix(vec3(.060,.052,.056),vec3(.62,.25,.23),pale),nose);gloss=nose*.75;bare=nose;if(nose>.4)tone=1;
    if(mouthy){float m=egg(vec3(q.x,q.y+.058+jaw*.5,q.z-.146),vec3(.042,.014+jaw*.66,.098)),in_=smoothstep(.006,-.004,m);vec3 mc=mix(vec3(.060,.010,.014),vec3(.46,.16,.17),smoothstep(-.066-jaw*.45,-.074-jaw*.85,q.y));c=mix(c,mc,in_);gloss=max(gloss,in_*.6);bare=max(bare,in_);if(in_>.5)tone=3;
      float th=min(limb(vec3(ax,q.yz),vec3(.019,-.048,.172),vec3(.018,-.074,.173),.0058,.0015),limb(vec3(ax,q.yz),vec3(.015,-.062-jaw*.92,.156-jaw*.2),vec3(.015,-.040-jaw*.92,.160-jaw*.2),.0048,.0015)),tt=smoothstep(.0022,.0008,th);c=mix(c,vec3(.72,.69,.60),tt);bare=max(bare,tt);}
  }
  if(head&&pale>.5&&face.x>.60){vec3 lp=vec3(ax,q.yz)-EC;float ln=abs(lp.y-.006+lp.x*lp.x*11.);c=mix(c,vec3(.030,.016,.010),smoothstep(.0120,.0055,ln)*smoothstep(.052,.042,abs(lp.x))*step(0.,lp.z)*smoothstep(.60,.82,face.x));}
  else if(head&&face.x>.80){vec3 lp=vec3(ax,q.yz)-EC;float ln=abs(lp.y+.018-lp.x*.20-lp.x*lp.x*6.);if(abs(lp.x)<.050&&lp.z>0.){c=mix(c,vec3(.0012),smoothstep(.0050,.0015,ln)*smoothstep(.80,.97,face.x));if(ln<.010)tone=1;}}
#ifdef TOON
  {float l=dot(n,normalize(vec3(-.35,.80,.50)))*.5+.5;vec3 col=l>.90?vec3(.0409,.0529,.0802):l>.60?vec3(.0160,.0194,.0307):l>.30?vec3(.0070,.0080,.0116):vec3(.0042,.0048,.0070);
   if(!head&&part>=4&&part<24){int L=(part-4)/5;if(((L==1||L==3)?1.:-1.)*far>.45)col*=.50;}
   if(tone==1)col=l>.55?vec3(.4851,.5395,.6172):vec3(.2874,.3231,.3916);if(tone==2)col=vec3(.0409,.0529,.0802);if(tone==3)col=vec3(.52,.16,.18);
   if(eye){vec3 w=normalize(vec3(ax,q.yz)-EC);float g=sign(q.x);vec3 vh=headInv*v;vec2 u=vec2(w.x*g-gaze.x*.42-.10*g-vh.x*.50,w.y-gaze.y*.30-vh.y*.25)/vec2(mix(.24,.46,face.w),.62);col=length(u)<1.?vec3(.0040,.0044,.0056):vec3(.9047,.9216,.9387);}
   gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
   return;}
#endif
  // ---- light ----
  vec3 amb=mix(gnd,sky,n.y*.5+.5)*mix(.82,1.,pale)*ao*(low*.4+.6),H=normalize(key+v),col=vec3(0.);float nl=dot(n,key),alpha=1.;
  if(eye){
    vec3 w=normalize(vec3(ax,q.yz)-EC);float g=sign(q.x);vec2 u=vec2(w.x*g-gaze.x*.36-.06*g,w.y-gaze.y*.26)/mix(1.,1.40,pale);float r=length(u),an=atan(u.y,u.x);
    float fib=noise(vec3(an*9.,r*5.,2.))*.6+noise(vec3(an*24.,r*9.,5.))*.4;vec3 iris=mix(irisC*1.75,irisC,smoothstep(.10,.62,r));iris*=.66+.58*fib;iris=mix(iris,vec3(.80,.74,.46),smoothstep(.40,.14,r)*.34);iris*=1.-.88*smoothstep(.54,.68,r);
    vec2 sl=vec2(abs(u.x)/mix(.050,.40,face.w),abs(u.y)/mix(.47,.43,face.w));float pu=mix(smoothstep(1.06,.94,sl.x+sl.y*sl.y),smoothstep(1.05,.95,length(sl)),smoothstep(.2,.5,face.w));
    iris=mix(iris,vec3(.0015),pu);float shade=smoothstep(0.,.0105,el)*.55+.45;col=iris*(mix(gnd,sky,.75)*.50+keyC*(.30+.35*max(nl,0.))*sh+.14)*shade;
    col+=keyC*(pow(max(dot(n,H),0.),mix(420.,150.,pale))*(2.4+1.6*pale)+pow(max(dot(n,normalize(vec3(-.35,.65,.75))),0.),200.)*.60)*shade;col+=sky*pow(1.-max(dot(n,v),0.),4.)*.30;
  } else if(skin){
    col=c*(keyC*clamp(nl*.72+.28,0.,1.)*sh+amb*1.25)+keyC*pow(max(dot(n,H),0.),mix(30.,150.,gloss))*gloss*.28*sh;
  } else {
    // ---- the coat: walk the ray through the layer, gathering strands front to back ----
    fk=0.;float F=F0,freq=mix(112.,62.,min(fluff,1.))*(head?1.25:1.),lean=mix(2.4,1.7,fluff);
    float ds=F*clamp(.13/max(.22,dot(n,v)),.13,.42),T=1.;vec3 tn=normalize(comb-n*dot(comb,n)+n*mix(.18,.40,fluff));
    float th=dot(tn,H),vis=smoothstep(-.25,.45,nl)*sh,b1=pow(max(1.-th*th,0.),46.),b2=pow(max(1.-pow(dot(normalize(tn+n*.24),H),2.),0.),9.);vec3 H2=normalize(normalize(vec3(-.3,1.,.25))+v);float b3=pow(max(1.-pow(dot(tn,H2),2.),0.),11.);
    vec3 dif=keyC*clamp(nl*.70+.30,0.,1.)*sh+amb*1.25,shine=vis*keyC*(vec3(.62,.70,.84)*b1*.052+mix(vec3(.80,.62,.48),vec3(1.,.86,.66),pale)*b2*.0085)+sky*b3*.010*ao*smoothstep(-.1,.7,n.y+.2);
    float fr=pow(1.-clamp(dot(n,v),0.,1.),2.6);vec3 edge=(sky*.030*ao+rimC*smoothstep(-.2,.8,dot(n,normalize(vec3(key.x,.5,key.z*.3))))*mix(.060,.16,pale))*fr;
    for(int i=0;i<17;i++){d=map(p);if(d<.0008){float u=noise(vec3(dot(p-bo,bx),dot(p-bo,by),dot(p-bo,bz))*vec3(freq,freq,freq*.14));col+=T*(c*dif*(.30+.30*u));T=0.;break;}
      float h=d/F;if(h<1.){vec3 r=p-bo-comb*(h*h*F*lean);vec3 l=vec3(dot(r,bx),dot(r,by),dot(r,bz));float w0=noise(l*vec3(19.,19.,5.));float u=noise(l*vec3(freq,freq,freq*.07)+vec3(0.,0.,w0*2.)),w=noise(l*vec3(freq*2.3,freq*2.3,freq*.2)+9.),k=u*.62+w*.38;
        float den=smoothstep(h*.62+.12,h*.62+.30,k+.10),al=den*(1.-exp(-ds/F*11.));vec3 hc=c*dif*mix(.42,1.18,h)*(.72+.56*w)+(shine*(.35+1.5*k)+edge*(.5+k))*mix(.35,1.,h);col+=T*al*hc;T*=1.-al;if(T<.02)break;}
      else if(i>3&&h>2.2)break;p+=rd*ds;}
    alpha=1.-T;if(alpha<.02)discard;col/=max(alpha,.001);
  }
  col=col/(1.+max(max(col.r,col.g),col.b)*.10);
  vec4 clip=toClip*vec4(p,1.);gl_FragDepth=clamp(clip.z/clip.w*.5+.5,0.,1.);gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
  gl_FragColor*=alpha*fade;}`;

const V = () => new THREE.Vector3(), C3 = (v, r, g, b) => (v ? new THREE.Color(v) : new THREE.Color().setRGB(r, g, b));
/** Two ready-made cats: Annie, and the long-haired friend she talks to. */
export const FRIEND = { coat: '#a98a68', mark: '#ece5da', iris: '#d39a4a', pale: 1, bib: 1.15, fur: .094, fluff: 1.0, eyes: 1.30, at: [.0640, -.004, .0960], ears: .74, neck: .62, slant: -.05, head: 1.60, fat: 1.22, size: .56 };
export class Cat3D {
  constructor({ neck = 1, at = [.0690, .014, .0980], ears = 1, coat = null, mark = null, iris = null, pale = 0, bib = 0, fur = .023, fluff = 0, eyes = 1.06, slant = .20, toon = false, head = 1.30, fat = 1.12, size = .66 } = {}) {
    Object.assign(this, { toon, neck, headScale: head, fat, size, lines: 800, root: new THREE.Group(), v: Array.from({ length: 4 }, V), e: new THREE.Euler(), m4: new THREE.Matrix4(), soft: pale });
    this.tilt = new THREE.Group(); this.root.add(this.tilt);
    const arr = (n, f) => ({ value: Array.from({ length: n }, f) }), vec = () => ({ value: V() }), col = () => ({ value: new THREE.Color() }), num = (value) => ({ value });
    this.u = { coat: num(C3(coat, .0085, .0086, .0110)), mark: num(C3(mark, .27, .30, .36)), irisC: num(C3(iris, .34, .45, .44)), pale: num(pale), bib: num(bib), fur: num(fur), fluff: num(fluff), hf: num(pale ? .50 : .34), EC: num(new THREE.Vector3(...at)), earS: num(ears), slant: num(toon ? .42 : slant), eyeS: num(toon ? 1.42 : eyes), A: arr(N, V), B: arr(N, V), D: arr(N, () => new THREE.Vector4()), R: arr(N, () => new THREE.Vector2()), pO: arr(4, V), pF: arr(4, V), pS: arr(4, V), gb: arr(6, () => new THREE.Vector4()), sd1: vec(), sd2: vec(), hd: vec(), lo: vec(), hi: vec(), cam: vec(), key: num(new THREE.Vector3(.5, .7, .5).normalize()), keyC: col(), sky: col(), gnd: col(), rimC: col(), headInv: num(new THREE.Matrix3()), hs: num(head), px: num(.002), fade: num(1), far: num(0), face: num(new THREE.Vector4()), gaze: num(new THREE.Vector2()), inv: num(new THREE.Matrix4()), toClip: num(new THREE.Matrix4()) };
    const m = this.skin = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({ uniforms: this.u, defines: toon ? { TOON: 1 } : {}, vertexShader: 'varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: FRAG, side: THREE.BackSide, transparent: true, toneMapped: false, depthTest: !toon, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    m.frustumCulled = false; m.renderOrder = 5; this.tilt.add(m);
    m.onBeforeRender = (r, s, cam) => { const u = this.u, w = this.tilt.matrixWorld; u.inv.value.copy(w).invert(); u.toClip.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(w); u.cam.value.setFromMatrixPosition(cam.matrixWorld); u.px.value = 2 * Math.tan(cam.fov * PI / 360) / this.lines; m.material.uniformsNeedUpdate = true; };
    this.face = new THREE.Group(); this.tilt.add(this.face); this.wm = new THREE.MeshBasicMaterial({ color: pale ? '#ffffff' : '#dfe5ee', transparent: true, opacity: .45 });
    const hair = (pts, r) => { const w = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(...pts.map((q) => new THREE.Vector3(...q))), 12, r, 4), this.wm); w.renderOrder = 6; w.frustumCulled = false; this.face.add(w); };
    if (!toon) for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) { const a = (i - 2.5) * .12, L = .17 + (i % 3) * .03, x = .046 + (i % 2) * .010; hair([[s * x, -.036 - (i % 4) * .006, .176 - (i % 2) * .012], [s * (.046 + L * .55), -.024 - a * .10, .190], [s * (.046 + L), -.058 - a * .50, .130]], .0009); }
      for (let i = 0; i < 2; i++) hair([[s * (.060 + i * .010), .078, .110], [s * (.075 + i * .02), .118, .140], [s * (.100 + i * .022), .140 - i * .008, .125]], .0007);
    }
  }
  light({ dir, key, sky, gnd, rim }) { const u = this.u; this.dir = dir; u.keyC.value.copy(key); u.sky.value.copy(sky); u.gnd.value.copy(gnd); u.rimC.value.copy(rim); }
  pose(t, { p, yaw, blink = true }) {
    const u = this.u, b = solve(p, { fat: this.fat, neck: this.neck }), all = [...b.torso, ...b.legs, ...b.tail], F = u.fur.value * (1 + u.fluff.value) + .02;
    const lo = u.lo.value.set(9, 9, 9), hi = u.hi.value.set(-9, -9, -9), [a, c] = this.v, grow = (v, r) => { lo.min(a.copy(v).addScalar(-r)); hi.max(a.copy(v).addScalar(r)); };
    all.forEach(([f, g, r0, r1], i) => { u.A.value[i].fromArray(f); u.B.value[i].fromArray(g); u.R.value[i].set(r0, r1); { const x = g[0] - f[0], y = g[1] - f[1], z = g[2] - f[2]; u.D.value[i].set(x, y, z, 1 / Math.max(1e-6, x * x + y * y + z * z)); } grow(u.A.value[i], r0 + F); grow(u.B.value[i], r1 + F); });
    b.paw.forEach((w, i) => { u.pO.value[i].fromArray(w.at); u.pF.value[i].fromArray(w.fwd); u.pS.value[i].fromArray(w.side); grow(u.pO.value[i], .12); });
    // A ball round each limb, big enough to hold every bone and its coat: the shader may skip what is far, never what is near.
    [[0, 4], [4, 9], [9, 14], [14, 19], [19, 24], [24, 32]].forEach(([i0, i1], k) => { c.set(0, 0, 0); for (let i = i0; i < i1; i++) c.add(u.A.value[i]).add(u.B.value[i]); c.multiplyScalar(.5 / (i1 - i0)); let r = 0; for (let i = i0; i < i1; i++) r = Math.max(r, c.distanceTo(u.A.value[i]) + u.R.value[i].x, c.distanceTo(u.B.value[i]) + u.R.value[i].y); if (k > 0 && k < 5) r = Math.max(r, c.distanceTo(u.pO.value[k - 1]) + .10); u.gb.value[k].set(c.x, c.y, c.z, r + F); });
    u.sd1.value.fromArray(b.side1); u.sd2.value.fromArray(b.side2); u.hd.value.fromArray(b.hd); u.hs.value = this.headScale; grow(u.hd.value, .46 * this.headScale);
    this.e.set(-p.look[1] * .75, p.look[0] * .95, p.roll, 'YXZ'); u.headInv.value.setFromMatrix4(this.m4.makeRotationFromEuler(this.e)).transpose(); this.face.position.copy(u.hd.value); this.face.rotation.copy(this.e); this.face.scale.setScalar(this.headScale);
    const bl = blink ? Math.max(bump(t % 4.3, 4.14, 4.3), bump((t + 1.7) % 9.7, 9.54, 9.7)) : 0, lid = this.soft ? p.lid * (p.lid > .75 ? 1 : .45) : p.lid; u.face.value.set(Math.max(lid, bl), p.mouth, p.ears, this.soft ? Math.max(.42, p.pupil * .62) : p.pupil); u.gaze.value.set(clamp(p.look[0], -1, 1) * .8, clamp(p.look[1], -1, 1) * .7);
    this.skin.position.addVectors(lo, hi).multiplyScalar(.5); this.skin.scale.subVectors(hi, lo);
    // Rolling over turns all of her, head included, about her own spine, then lets her down onto her back.
    this.root.rotation.set(0, yaw, 0); u.far.value = Math.sin(yaw); const k = clamp(Math.abs(p.spin) / 2.75), pivot = mix(.30, .60, k); this.tilt.rotation.set(p.pitch, 0, p.spin, 'XYZ'); a.set(0, pivot, 0).applyEuler(this.tilt.rotation); this.tilt.position.set(-a.x, pivot - a.y - k * .40, -a.z); this.lift = p.y;
    if (this.dir) u.key.value.copy(this.dir).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -yaw).applyMatrix4(this.m4.makeRotationFromEuler(this.tilt.rotation).transpose()).normalize();
  }
  appear(k) { k = clamp(k); this.root.scale.setScalar(this.size); this.root.visible = k > .01; this.u.fade.value = k; this.wm.opacity = .45 * k; }
}
