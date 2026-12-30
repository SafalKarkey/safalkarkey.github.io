import { AIR, LIT, NOISE } from "./common.js";

export const transmittanceFS = `${AIR}
in vec2 uv;out vec4 o;
void main(){
 float H=sqrt(RT*RT-RG*RG),rho=H*uv.y,r=sqrt(rho*rho+RG*RG),a=RT-r,d=a+uv.x*(rho+H-a);
 float mu=d<=0.?1.:clamp((H*H-rho*rho-d*d)/(2.*r*d),-1.,1.);
 vec3 p=vec3(0,r,0),v=vec3(sqrt(1.-mu*mu),mu,0),t=vec3(0),sr,e;float sm,L=max(0.,sphere(p,v,RT).y);
 for(int i=0;i<40;i++){medium(length(p+v*L*(float(i)+.5)/40.)-RG,sr,sm,e);t+=e*L/40.;}
 o=vec4(exp(-t),1);}`;

export const multiFS = `${AIR}${LIT}
in vec2 uv;out vec4 o;
void main(){
 float mu=uv.x*2.-1.,h=uv.y*uv.y*99.9+.01;vec3 s=vec3(sqrt(max(0.,1.-mu*mu)),mu,0),p0=vec3(0,RG+h,0),L=vec3(0),F=vec3(0);
 for(int i=0;i<64;i++){
  float a=2.39996*float(i),y=1.-(float(i)+.5)/32.,q=sqrt(1.-y*y);vec3 v=vec3(q*cos(a),y,q*sin(a));
  float g=sphere(p0,v,RG).x,far=g>0.?g:sphere(p0,v,RT).y,dt=far/20.;vec3 T=vec3(1),sr,e;float sm;
  for(int k=0;k<20;k++){vec3 p=p0+v*dt*(float(k)+.5);float r=length(p);medium(r-RG,sr,sm,e);vec3 x=exp(-e*dt),sc=sr+sm,w=T*(1.-x)/max(e,vec3(1e-7));
   L+=w*sc*transmit(r-RG,dot(p,s)/r)*.0795775;F+=w*sc;T*=x;}
  if(g>0.){vec3 p=p0+v*g;float m=max(dot(normalize(p),s),0.);L+=T*transmit(0.,m)*m*.25/PI;}
 }
 L/=64.;F/=64.;o=vec4(L/(1.-F),1);}`;

// Shared by the sky map and the aerial perspective: light gathered along a ray, from the sun and the moon together.
const GATHER = `
uniform sampler2D uMs;uniform vec3 uSun,uMoon;uniform float uSunE,uMoonE,uGlow;
vec3 source(vec3 p,vec3 v,vec3 sr,float sm,vec3 s,float mie){float r=length(p),h=r-RG,mu=dot(p,s)/r,c=dot(v,s);
 return transmit(h,mu)*(sr*phR(c)+sm*mie)+texture(uMs,vec2(mu*.5+.5,sqrt(clamp(h/99.9,0.,1.)))).rgb*(sr+sm);}
void gather(vec3 p,vec3 v,float dt,float ph,inout vec3 L,inout vec3 T){
 vec3 sr,e;float sm;float h=length(p)-RG;medium(max(h,0.),sr,sm,e);
 vec3 S=source(p,v,sr,sm,uSun,phM(dot(v,uSun)))*max(uSunE,uGlow)+source(p,v,sr,sm,uMoon,phM(dot(v,uMoon)))*uMoonE*vec3(.75,.88,1.1);
 S+=(sr+sm)*vec3(.42,.68,1.)*4.2e-5; // starlight and airglow
 vec3 x=exp(-e*dt);L+=T*S*(1.-x)/max(e,vec3(1e-7));T*=x;}
`;

export const skyFS = `${AIR}${LIT}${GATHER}
in vec2 uv;out vec4 o;uniform float uAlt;
void main(){
 float a=uv.x*2.*PI,l=uv.y*2.-1.,el=sign(l)*l*l*PI*.5;vec3 v=vec3(cos(el)*cos(a),sin(el),cos(el)*sin(a)),p0=vec3(0,RG+uAlt,0);
 float g=sphere(p0,v,RG).x,far=g>0.?g:sphere(p0,v,RT).y;vec3 L=vec3(0),T=vec3(1);float t0=0.;
 for(int i=0;i<32;i++){float t=(float(i)+1.)/32.;t=t*t*far;float dt=t-t0;gather(p0+v*(t0+dt*.4),v,dt,0.,L,T);t0=t;}
 o=vec4(L,1);}`;

// 32 slices of the view, near to far, side by side
export const aerialFS = `${AIR}${LIT}${GATHER}
in vec2 uv;out vec4 o;uniform float uAlt,uAPfar;uniform vec3 uRayX,uRayY,uRayZ;
void main(){
 float x=uv.x*32.,s=floor(x);vec2 q=vec2((x-s)*64./63.-.5/63.,uv.y)*2.-1.;vec3 v=normalize(uRayZ+uRayX*q.x+uRayY*q.y),p0=vec3(0,RG+uAlt,0),L=vec3(0),T=vec3(1);
 float t0=0.;int n=int(s)+1;
 for(int i=0;i<n;i++){float t=float(i+1)/32.;t=t*t*uAPfar*.001;float dt=(t-t0)*.5;for(int k=0;k<2;k++){vec3 p=p0+v*(t0+dt*(float(k)+.5));if(length(p)<RG+.6)p=normalize(p)*(RG+.6);gather(p,v,dt,0.,L,T);}t0=t;}
 o=vec4(L,dot(T,vec3(.3,.45,.25)));}`;

export const SKY = `uniform sampler2D uSky;
vec3 skyAt(vec3 v){float el=asin(clamp(v.y,-1.,1.));return texture(uSky,vec2(atan(v.z,v.x)/6.2831853,.5+.5*sign(el)*sqrt(abs(el)/1.5707963))).rgb;}`;

// Light from the whole sky: on flat ground, and on a wall
export const ambientFS = `${SKY}in vec2 uv;out vec4 o;
void main(){vec3 s=vec3(0);for(int i=0;i<96;i++){float a=2.39996*float(i),y=(float(i)+.5)/96.,q=sqrt(1.-y*y);vec3 c=skyAt(vec3(q*cos(a),y,q*sin(a)));s+=uv.x<.5?c*y*2.:c;}
 o=vec4(s/96.*3.14159,1);}`;

/* Sun disc, moon with its true phase, and thin high cloud. Stars are drawn separately. */
export const backdropFS = `${AIR}${LIT}${SKY}${NOISE}
in vec2 uv;layout(location=0)out vec4 o;uniform vec3 uRayX,uRayY,uRayZ,uSun,uMoon,uCam;uniform float uSunE,uMoonE,uTime,uGlow,uCirrus;uniform mat4 uSkyM;
void main(){
 vec2 q=uv*2.-1.;vec3 v=normalize(uRayZ+uRayX*q.x+uRayY*q.y),c=skyAt(v);float alt=uCam.y*.001;
 vec3 T=transmit(alt,v.y);
 float up=step(-sqrt(2.*alt/RG)-.002,v.y);
 // Milky Way: a band along the galactic plane, brightest towards the centre
 if(uSunE<.02&&up>0.){
  vec3 e=vec3(dot(uSkyM[0].xyz,v),dot(uSkyM[1].xyz,v),dot(uSkyM[2].xyz,v));
  float b=dot(e,vec3(-.8677,-.1981,.4560)),l=dot(e,vec3(-.0549,-.8734,-.4838));vec2 g=vec2(atan(dot(e,vec3(.4941,-.4448,.7470)),l),b);
  float n=fbm(g*vec2(5.,11.)+3.),dust=fbm(g*vec2(9.,22.)+17.),core=exp(-g.x*g.x*.55);
  float band=exp(-b*b*(22.+n*50.))*(.35+1.5*core)*(.45+n);
  band*=1.-smoothstep(.42,.72,dust)*exp(-b*b*180.)*.85;
  c+=T*band*mix(vec3(.72,.84,1.),vec3(1.,.86,.7),core)*8.5e-5*smoothstep(.02,.0,uSunE+uGlow*.02);
 }
 float d=dot(v,uSun);
 if(uSunE>0.){float r=acos(min(d,1.)),e=.0062;c+=T*uSunE*smoothstep(e,e*.9,r)*mix(.45,1.,sqrt(max(0.,1.-r*r/(e*e))))*260.;c+=T*uSunE*.02*exp(-r*42.);}
 float m=dot(v,uMoon);
 if(m>.9995){
  // drawn at twice its true size, as it feels
  const float R=.0098;vec3 x=normalize(cross(vec3(0,1,0),uMoon)),y=cross(uMoon,x);vec2 k=vec2(dot(v,x),dot(v,y))/R;float r2=dot(k,k);
  if(r2<1.){vec3 n=x*k.x+y*k.y-uMoon*sqrt(1.-r2);float lit=smoothstep(-.04,.12,dot(n,uSun));
   float sea=smoothstep(.42,.66,fbm(k*1.7+vec2(4.3,1.2))),a=mix(1.,.55,sea)*(.88+.24*fbm(k*9.));
   float edge=smoothstep(1.,.93,sqrt(r2));c=mix(c,c+T*(lit*a*vec3(1.,.96,.88)+.012*vec3(.6,.75,1.))*max(3.2e-3,.02*uGlow),edge);}
  }
 c+=T*uMoonE*vec3(.8,.9,1.)*exp(-acos(min(m,1.))*22.)*.25*step(uSunE,.01);
 // ice cloud at 9 km
 if(v.y>.01&&uCirrus>0.){float t=(9.-alt)/v.y;vec2 p=v.xz*t*.03+vec2(uTime*.0006,0);float w=fbm(p*1.1+fbm(p*.7)*1.8);w=smoothstep(.46,.86,w*(.72+.5*fbm(p*vec2(9.,3.))))*uCirrus*smoothstep(.01,.16,v.y);
  vec3 L=transmit(9.,uSun.y)*max(uSunE,uGlow)*(phM(d)*.5+.09)*1.6+skyAt(vec3(0,1,0))*.8+transmit(9.,uMoon.y)*uMoonE*.14;c=mix(c,L,w*.75);}
 o=vec4(c,1);}`;

export const starVS = `${AIR}${LIT}
layout(location=0)in vec2 a;layout(location=1)in vec2 b;uniform mat4 uVP,uSkyM;uniform float uAlt,uPx,uTime,uSunE,uGlow;uniform vec2 uRes;out vec4 c;
void main(){float ra=a.x*6.2831853,de=a.y*1.5707963,mag=b.x*8.-1.5,ci=b.y*2.4-.4;vec3 v=mat3(uSkyM)*vec3(cos(de)*cos(ra),cos(de)*sin(ra),sin(de));
 gl_Position=uVP*vec4(v*1e5,1.);gl_Position.z=gl_Position.w*.9999995;
 float f=pow(10.,-.4*mag),tw=1.+.35*sin(uTime*(5.+fract(ra*91.)*7.)+ra*700.)*smoothstep(.7,.05,v.y);
 float s=clamp(1.7+f*2.2,1.7,5.)*uPx;gl_PointSize=s;
 vec3 k=mix(mix(vec3(.62,.75,1.),vec3(1.,.97,.93),smoothstep(-.3,.5,ci)),vec3(1.,.72,.45),smoothstep(.5,1.7,ci));
 c=vec4(k*transmit(uAlt,v.y)*pow(f,.72)*tw*2.2e-2/(s*s/(uPx*uPx))*4.,1.)*step(-.03,v.y);}`;
export const starFS = `in vec4 c;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;o=c*smoothstep(1.,.0,dot(p,p));}`;
