import { DAM, LEVELS } from "../geo.js";

const f = (x) => { const s = String(Number(x.toFixed(4))); return /[.e]/.test(s) ? s : `${s}.`; };
const [I, M, O] = LEVELS;
const rect = (l) => `vec4(${f(l.x)},${f(l.z)},${f(l.sx)},${f(l.sz)})`;

export const NOISE = `
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),u=p-i;u=u*u*(3.-2.*u);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;

/* The height of the ground anywhere: three nested maps, blended where they meet, plus the wall of rock that once
   closed the gorge. uCut opens a notch in it, uErode wears the rest away. */
export const GROUND = `
uniform sampler2D uHi,uHm,uHo;uniform float uCut,uErode;
const vec4 RI=${rect(I)},RM=${rect(M)},RO=${rect(O)};
float bil(sampler2D t,vec2 uv){ivec2 s=textureSize(t,0);vec2 p=clamp(uv,0.,1.)*vec2(s)-.5;vec2 i=floor(p),w=p-i;ivec2 a=ivec2(i),m=s-1;
 return mix(mix(texelFetch(t,clamp(a,ivec2(0),m),0).r,texelFetch(t,clamp(a+ivec2(1,0),ivec2(0),m),0).r,w.x),mix(texelFetch(t,clamp(a+ivec2(0,1),ivec2(0),m),0).r,texelFetch(t,clamp(a+1,ivec2(0),m),0).r,w.x),w.y);}
float inside(vec2 uv,vec2 size,float band){vec2 e=min(uv,1.-uv)*size;return smoothstep(0.,band,min(e.x,e.y));}
const vec2 DC=vec2(${f(DAM.at[0])},${f(DAM.at[1])}),DA=vec2(${f(DAM.along[0])},${f(DAM.along[1])});
float dam(vec2 p){
 vec2 d=p-DC;float s=dot(d,DA),t=dot(d,vec2(-DA.y,DA.x));
 if(abs(s)>1500.||abs(t)>1100.)return -1e4;
 float n=sin(s*.013+t*.004)*9.+sin(s*.031-t*.011)*5.+sin(t*.023+s*.007)*8.;
 float h=1424.+n+s*s*.00009-max(abs(t+n)-70.,0.)*.5;
 // an old stream bed on top shows where the wall will open
 h-=14.*exp(-s*s/9000.);
 float w=s-26.*sin(t*.012);
 h=min(h,mix(1500.,1150.,uCut)+abs(w)*mix(6.,1.1,uErode)+(1.-uCut)*400.);
 return h-uErode*uErode*260.;}
float ground(vec2 p){
 vec2 ui=(p-RI.xy)/RI.zw,um=(p-RM.xy)/RM.zw;
 float wi=inside(ui,RI.zw,1400.),wm=inside(um,RM.zw,9000.);
 float h;
 if(wi>=1.)h=bil(uHi,ui);
 else{
  if(wm>0.)h=bil(uHm,um);
  if(wm<1.){float o=bil(uHo,(p-RO.xy)/RO.zw);h=wm>0.?mix(o,h,wm):o;}
  if(wi>0.)h=mix(h,bil(uHi,ui),wi);
 }
 return max(h,dam(p));}
`;

/* Sky and air after Hillaire, "A Scalable and Production Ready Sky and Atmosphere Rendering Technique" (2020).
   Kilometres in here, metres everywhere else. */
export const AIR = `
const float RG=6360.,RT=6460.,PI=3.14159265;
const vec3 RAY=vec3(5.802,13.558,33.1)*1e-3,OZO=vec3(.650,1.881,.085)*1e-3;
uniform float uHaze;
vec2 sphere(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(-1.);h=sqrt(h);return vec2(-b-h,-b+h);}
void medium(float h,out vec3 sr,out float sm,out vec3 ext){
 sr=RAY*exp(-h/8.);
 // the haze of the hills lies above the valley floor, 1.3 km up
 sm=(3.996e-3*exp(-h/1.4)+.022*exp(-max(h-1.3,0.)/.55))*uHaze;
 ext=sr+sm*1.11+OZO*max(0.,1.-abs(h-25.)/15.);}
vec2 trUV(float h,float mu){float H=sqrt(RT*RT-RG*RG),r=RG+h,rho=sqrt(max(r*r-RG*RG,0.)),d=max(0.,-r*mu+sqrt(max(r*r*(mu*mu-1.)+RT*RT,0.))),a=RT-r,b=rho+H;
 return vec2((d-a)/(b-a),rho/H);}
float phR(float c){return .0596831*(1.+c*c);}
float phM(float c){const float g=.78;float k=.1193662*(1.-g*g)/(2.+g*g);return k*(1.+c*c)/pow(1.+g*g-2.*g*c,1.5);}
`;

export const LIT = `
uniform sampler2D uTr;
vec3 transmit(float h,float mu){vec2 s=trUV(max(h,.01),mu);float r=RG+max(h,.01),hz=-sqrt(max(1.-RG*RG/(r*r),0.));
 return texture(uTr,s).rgb*smoothstep(-.012,.006,mu-hz);}
`;

/* Everything a lit surface needs. Light is relative to noon sunlight; the exposure brings night up to view. */
export const SURFACE = `
uniform vec3 uCam,uSun,uMoon;uniform float uSunE,uMoonE,uTime,uNight,uGlow;
uniform sampler2D uAP,uAmb,uSh,uShM;uniform mat4 uVPmain;uniform float uAPfar;
uniform highp sampler2DShadow uBox;uniform mat4 uBoxVP;uniform float uBoxOn;
vec3 toLight(){return uSunE>0.?uSun:uMoon;}
float landShadow(vec2 p){vec2 ui=(p-RI.xy)/RI.zw;float w=inside(ui,RI.zw,1400.);float s=w<1.?texture(uShM,(p-RM.xy)/RM.zw).r:0.;
 vec2 um=(p-RM.xy)/RM.zw;if(w<1.)s=mix(1.,s,inside(um,RM.zw,6000.));return w>0.?mix(s,texture(uSh,ui).r,w):s;}
float boxShadow(vec3 rel,vec3 n){
 if(uBoxOn<.5)return 1.;
 vec4 q=uBoxVP*vec4(rel+n*1.5,1.);vec3 c=q.xyz*.5+.5;vec2 e=min(c.xy,1.-c.xy);float k=min(e.x,e.y);if(k<0.||c.z>1.)return 1.;
 float s=0.;vec2 t=1./vec2(textureSize(uBox,0));
 for(int i=0;i<4;i++)s+=texture(uBox,vec3(c.xy+t*(vec2(i&1,i>>1)*1.6-.8),c.z-.0006));
 return mix(1.,s*.25,smoothstep(0.,.08,k));}
vec3 sunlight(float y){return uSunE>0.?transmit(y*.001,uSun.y)*uSunE:transmit(y*.001,uMoon.y)*uMoonE*vec3(.75,.88,1.1);}
vec3 ambient(vec3 n){vec3 up=texture(uAmb,vec2(.25,.5)).rgb,side=texture(uAmb,vec2(.75,.5)).rgb;return mix(side*.5,up*.84,.5+.5*n.y);}
vec2 apUV(vec3 rel){vec4 c=uVPmain*vec4(normalize(rel),1.);return c.w>0.?clamp(c.xy/c.w*.5+.5,0.,1.):vec2(.5,0.);}
vec4 apAt(vec2 uv,float d){float s=sqrt(clamp(d/uAPfar,0.,1.))*32.-1.;float a=floor(max(s,0.)),f=max(s,0.)-a;
 vec2 q=vec2(clamp(uv.x*64.,.5,63.5),uv.y);vec4 x=texture(uAP,vec2((a*64.+q.x)/2048.,q.y)),y=texture(uAP,vec2((min(a+1.,31.)*64.+q.x)/2048.,q.y));
 vec4 r=mix(x,y,f);return s<0.?mix(vec4(0,0,0,1),r,s+1.):r;}
// the air within a few kilometres is drawn clearer than it is, to keep the colours of the city
vec3 through(vec3 c,vec3 rel){float d=length(rel),k=mix(.5,1.,smoothstep(5e3,6e4,d));vec4 a=apAt(apUV(rel),d);return c*mix(sqrt(a.a),a.a,k)+a.rgb*k;}
vec3 bend(vec3 rel){rel.y-=dot(rel.xz,rel.xz)*6.77e-8;return rel;}
`;
export const BEND = "vec3 bend(vec3 rel){rel.y-=dot(rel.xz,rel.xz)*6.77e-8;return rel;}";
