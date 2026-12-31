import { LEVELS } from "../geo.js";
import { AIR, BEND, GROUND, LIT, NOISE, SURFACE } from "./common.js";
import { AERIAL, FACADE } from "./near.js";

/* One building is 12 bytes, read as three whole numbers (some drivers convert smaller types one by one, very slowly): where it is in its square of the map, its size, its turn and its place in the growth. */
export const CITY_IN = `
const vec2 RI0=vec2(${LEVELS[0].x.toFixed(3)},${LEVELS[0].z.toFixed(3)});
layout(location=0)in uvec3 aB;
#define aP uvec2(aB.x&65535u,aB.x>>16)
#define aS uvec4(aB.y&255u,aB.y>>8&255u,aB.y>>16&255u,aB.y>>24)
#define aY (aB.z&65535u)
#define aO uvec2(aB.z>>16&255u,aB.z>>24)
uniform vec2 uChunk,uPlanSize;uniform float uChunkSize,uCity,uNearOn;uniform int uPart;uniform float uShown;uniform sampler2D uPlan;
float h1(float n){return fract(sin(n*12.9898)*43758.5453);}
vec3 corner(int id,out vec3 n){
 int f=id/6,k=id%6;vec2 q=vec2(k==1||k==2||k==4?1.:-1.,k==2||k==4||k==5?1.:-1.);
 if(f==4){n=vec3(0,1,0);return vec3(q.x,1.,-q.y);}
 float y=q.y*.5+.5;
 if(f==0){n=vec3(0,0,1);return vec3(q.x,y,1);}if(f==1){n=vec3(0,0,-1);return vec3(-q.x,y,-1);}
 if(f==2){n=vec3(1,0,0);return vec3(1,y,-q.x);}n=vec3(-1,0,0);return vec3(-1,y,q.x);}
bool house(int id,out vec3 p,out vec3 n,out vec3 size,out vec3 c,out float seed){
 vec2 at=uChunk+vec2(aP)/65535.*uChunkSize;
 // the true outline is drawn here instead
 if(uNearOn>.5&&texelFetch(uPlan,ivec2(clamp((at-RI0+300.)/410.,vec2(0),uPlanSize-1.)),0).r>.5)return false;
 seed=h1(float(aP.x)*.0137+float(aP.y)*.0071+float(aS.w));
 size=vec3(float(aS.x)*.3,float(aS.w)*.3,float(aS.y)*.3);float a=float(aS.z)/256.*3.14159265,g=float(aY)*.05+1100.;
 float up=clamp((uCity*1.12-float(aO.x)/255.)/.07,0.,1.);up=1.-pow(1.-up,3.);
 // the last of those drawn sink into the ground, so that none appears or goes all at once
 up*=clamp((uShown-float(gl_InstanceID))/(uShown*.15+1.),0.,1.);
 c=corner(id,n);vec3 l=c*size;
 if(uPart==0){l.y=c.y*(size.y+3.)*up-3.;}
 else{
  if(min(size.x,size.z)<2.6||up<1.)return false;
  float s2=h1(seed*91.7);
  if(uPart==1){if(s2<.25)return false;vec3 k=vec3(min(1.7,size.x*.42),2.5,min(1.5,size.z*.42));l=c*k+vec3((size.x-k.x)*(s2>.6?.96:-.96),size.y,(size.z-k.z)*(h1(s2)>.5?.96:-.96));size=k;}
  else{if(s2<.3)return false;vec3 k=vec3(.62,1.35,.62);l=c*k+vec3((h1(s2+.1)-.5)*size.x*1.2,size.y+(h1(s2+.4)>.5?.7:.05),(h1(s2+.2)-.5)*size.z*1.2);size=k;}
 }
 float ca=cos(a),sa=sin(a);p=vec3(at.x+l.x*ca-l.z*sa,g+l.y,at.y+l.x*sa+l.z*ca);n=vec3(n.x*ca-n.z*sa,n.y,n.x*sa+n.z*ca);return up>0.;}
`;

export const cityVS = `${BEND}${CITY_IN}
uniform mat4 uVP;uniform vec3 uCam;out vec3 rel,nn;out vec2 w;flat out vec4 id;flat out vec2 dim;
void main(){vec3 p,n,s,c;float seed;if(!house(gl_VertexID,p,n,s,c,seed)){gl_Position=vec4(2,2,2,1);return;}
 rel=bend(p-uCam);nn=n;bool x=gl_VertexID/6<2;int f=gl_VertexID/6;
 w=f==4?c.xz*s.xz:vec2((x?c.x*s.x:c.z*s.z),c.y*s.y);dim=f==4?s.xz:vec2(x?s.x:s.z,s.y);id=vec4(seed,float(aO.y)/255.,f==4?1.:0.,float(f));gl_Position=uVP*vec4(rel,1.);}`;

export const cityFS = `${GROUND}${AIR}${LIT}${NOISE}${SURFACE}${AERIAL}${FACADE}
in vec3 rel,nn;in vec2 w;flat in vec4 id;flat in vec2 dim;layout(location=0)out vec4 o;uniform int uPart;uniform float uPxAngle;uniform sampler2D uAi;
void main(){
 float d=length(rel),px=d*uPxAngle,gl=0.,ao=1.;vec3 n=normalize(nn),em=vec3(0),al;vec2 xz=rel.xz+uCam.xz;float y=rel.y+dot(rel.xz,rel.xz)*6.77e-8+uCam.y;airX=dFdx(xz);airY=dFdy(xz);float slant=max(px,.6*max(length(dFdx(rel)),length(dFdy(rel))));
 if(uPart==2){al=id.x<.6?vec3(.018,.019,.021):vec3(.30,.31,.32);gl=.35;}
 else if(id.z>.5){al=aerial(texture(uAi,(xz-RI.xy)/RI.zw).rgb,xz,px);vec2 e=dim-abs(w);al*=mix(1.,.72+.28*smoothstep(0.,1.6,min(e.x,e.y)),smoothstep(.8,.2,slant))*(.9+.2*noise(xz*.9));}
 else em=facade(w,dim.x*2.,dim.y,id.x,fract(id.x*7.7+id.w*.37),id.y,slant,al,gl,ao);
 float sh=landShadow(xz)*boxShadow(rel,n);vec3 c=shade(al,n,rel,em,gl,ao,sh,y);c+=al*vec3(1.,.55,.2)*uNight*.0036*(id.z>.5?0.:exp(-w.y*.24));o=vec4(through(c,rel),1.);}`;

export const cityShadowVS = `${CITY_IN}uniform mat4 uBoxVP;uniform vec3 uCam;void main(){vec3 p,n,s,c;float seed;if(!house(gl_VertexID,p,n,s,c,seed)){gl_Position=vec4(2,2,2,1);return;}gl_Position=uBoxVP*vec4(p-uCam,1.);}`;
export const noneFS = "void main(){}";

/* Temples and stupas, the lotus and the flags. The last byte of the colour says how a part behaves. */
const MON_IN = `layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec4 aC;uniform vec3 uAt,uCam;uniform float uTurn,uScale,uRise,uTime;
void place(out vec3 p,out vec3 n){p=aP;n=aN;if(aC.a>.4&&aC.a<.6){float k=sin(uTime*5.+p.x*.7+p.z*.9+p.y*.4);p+=n*k*.28;p.y+=.12*k;}
 p*=uScale;p.y*=uRise;float c=cos(uTurn),s=sin(uTurn);p=vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c)+uAt;n=vec3(n.x*c-n.z*s,n.y,n.x*s+n.z*c);}`;
export const monumentVS = `${BEND}${MON_IN}uniform mat4 uVP;out vec3 rel,nn;out vec4 col;out float up;void main(){vec3 p,n;place(p,n);rel=bend(p-uCam);nn=n;col=aC;up=aP.y;gl_Position=uVP*vec4(rel,1.);}`;
export const monumentShadowVS = `${MON_IN}uniform mat4 uBoxVP;void main(){vec3 p,n;place(p,n);gl_Position=uBoxVP*vec4(p-uCam,1.);}`;
export const monumentFS = `${GROUND}${AIR}${LIT}${NOISE}${SURFACE}
in vec3 rel,nn;in vec4 col;in float up;layout(location=0)out vec4 o;uniform float uBright,uClip;
void main(){if(uClip>0.&&rel.y+uCam.y<uClip)discard;vec3 n=normalize(nn);if(dot(n,rel)>0.)n=-n;vec2 mp=rel.xz+uCam.xz;float my=rel.y+uCam.y,gr=fbm(vec2(mp.x+mp.y,my)*vec2(.5,.35))*.6+noise(vec2((mp.x-mp.y)*3.,my*5.))*.4;vec3 al=col.rgb*col.rgb*mix(1.,.62+.62*gr,step(col.a,.1)+step(.2,col.a)*step(col.a,.35)*.6),L=toLight(),v=normalize(rel);vec2 xz=rel.xz+uCam.xz;float y=rel.y+uCam.y;
 float sh=landShadow(xz)*boxShadow(rel,n);vec3 sun=sunlight(y);float gold=step(.2,col.a)*step(col.a,.35),flag=step(.4,col.a)*step(col.a,.6),glow=step(.9,col.a),petal=step(.7,col.a)*step(col.a,.85);
 vec3 c=al*(sun*(max(dot(n,L),0.)+flag*.5*max(dot(-n,L),0.))*sh+ambient(n)+sun*.08*max(L.y,0.))/PI;
 vec3 r=reflect(v,n);c+=gold*al*(sun*sh*pow(max(dot(r,L),0.),18.)*1.6+ambient(r)*.35);
 c+=petal*al*sun*pow(max(dot(v,L),0.),3.)*.9;
 // floodlit after dark, brighter near the ground
 c+=al*vec3(1.,.72,.42)*uNight*.0021*(.35+.65*exp(-max(up,0.)*.03))*(1.-petal);
 c+=glow*col.rgb*uBright;c+=petal*al*uBright*(.12+.5*smoothstep(.75,.0,up));
 o=vec4(through(c,rel),1.);}`;

/* Street lamps and traffic, drawn as points of light */
export const lampVS = `${GROUND}${AIR}${LIT}${SURFACE}
layout(location=0)in uvec2 aL;
#define aP uvec2(aL.x&65535u,aL.x>>16)
#define aK uvec2(aL.y&255u,aL.y>>8&255u)
uniform mat4 uVP;uniform float uCity,uPx,uFocal;uniform vec4 uField;out vec4 c;
void main(){vec2 p=uField.xy+vec2(aP)/65535.*uField.zw;float y=ground(p)+7.;vec3 r=bend(vec3(p.x,y,p.y)-uCam);gl_Position=uVP*vec4(r,1.);float d=length(r),s=uFocal*4.2/d,k=float(aK.x);
 gl_PointSize=clamp(s,1.6*uPx,26.*uPx);float a=min(s/(1.6*uPx),1.);
 float seed=fract(float(aP.x)*.137+float(aP.y)*.071);vec3 t=k>1.5?vec3(1.,.62,.28):seed>.62?vec3(.9,.95,1.):vec3(1.,.5,.17);
 vec4 q=apAt(apUV(r),d);c=vec4(t*q.a*a*(k>1.5?.95:.6)*.013*uNight*(.7+.6*seed)*step(float(aK.y)/255.,uCity*1.1),1.);if(uNight<.01)gl_Position=vec4(2,2,2,1);}`;
export const carVS = `${GROUND}${AIR}${LIT}${SURFACE}
layout(location=0)in vec4 aCar;uniform highp sampler2D uPath;uniform mat4 uVP;uniform float uCity,uPx,uFocal,uCarKind;out vec4 c;
vec2 at(float i){return texelFetch(uPath,ivec2(int(i)%1024,int(i)/1024),0).xy;}
void main(){float len=aCar.y,s=mod(aCar.z+uTime*aCar.w,len-1.001);if(aCar.w<0.)s=mod(aCar.z*1.7+uTime*aCar.w,len-1.001);float i=floor(s);vec2 a=at(aCar.x+i),b=at(aCar.x+i+1.),d=normalize(b-a+1e-4)*sign(aCar.w);
 vec2 p=mix(a,b,s-i)+vec2(-d.y,d.x)*-3.2;float y=ground(p)+1.5;vec3 r=bend(vec3(p.x,y,p.y)-uCam);gl_Position=uVP*vec4(r,1.);float l=length(r),facing=dot(normalize(-r.xz),d),z=uFocal*(uNight>.05?3.:2.2)/l;
 gl_PointSize=clamp(z,1.4*uPx,18.*uPx);float k=min(z/(1.4*uPx),1.);vec4 q=apAt(apUV(r),l);
 vec3 t=facing>0.?vec3(1.,.93,.8)*(1.+2.*pow(facing,6.)):vec3(1.,.06,.02)*.9;
 c=vec4(t*k*q.a*.016*uNight,1.);if(uNight<.01||uCity<.98)gl_Position=vec4(2,2,2,1);}`;
export const lampFS = `in vec4 c;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);o=vec4(c.rgb*(exp(-r*5.)*1.4+smoothstep(.12,.0,r)),0.)*step(r,1.);}`;

/* The sword: a ribbon of light along the stroke. And its mark on the rock. */
export const bladeVS = `layout(location=0)in vec4 a;out vec2 k;void main(){k=a.zw;gl_Position=vec4(a.xy,0.,1.);}`;
export const bladeFS = `${NOISE}in vec2 k;out vec4 o;uniform float uTime,uPower;void main(){float e=1.-abs(k.x),f=fbm(vec2(k.y*9.-uTime*7.,k.x*2.));float core=smoothstep(.72,.98,e),fl=smoothstep(.0,.9,e*(.45+f))*k.y;
 o=vec4((vec3(1.,.93,.78)*core*3.+vec3(1.,.42,.08)*fl*fl*1.6)*uPower*smoothstep(0.,.25,k.y),0.);}`;
