import { PHOTO } from "../geo.js";
import { AIR, BEND, GROUND, LIT, NOISE, SURFACE } from "./common.js";

/* The aerial map, streamed in squares at four scales. Each scale is a texture that wraps round, 4 squares wide;
   uAirMap says which square is in each place, and how far it has faded in. */
export const AERIAL = `
uniform sampler2DArray uAir;uniform sampler2D uAirMap;
// how far the map moves from one pixel to the next: set by main before anything branches
vec2 airX=vec2(2.5,0),airY=vec2(0,2.5);
// lays one scale under what the finer ones have already covered
void airLevel(int l,vec2 p,float size,float k,inout vec4 sum){k*=1.-sum.a;if(k<=.004)return;vec2 t=floor(p/size);ivec2 s=ivec2(mod(t,4.));vec4 o=texelFetch(uAirMap,ivec2(s.x,s.y+l*4),0);if(o.x!=t.x||o.y!=t.y||o.z<=0.)return;
 float m=1./(size*4.);k*=o.z;sum+=vec4(textureGrad(uAir,vec3(p*m,float(l)),airX*m,airY*m).rgb,1.)*k;}
vec3 aerial(vec3 base,vec2 p,float px){
 vec2 e=min(p-vec2(${PHOTO[0]}.,${PHOTO[1]}.),vec2(${PHOTO[2]}.,${PHOTO[3]}.)-p);float in_=smoothstep(0.,250.,min(e.x,e.y));
 if(in_>0.){vec4 c=vec4(0);
  airLevel(0,p,307.2,smoothstep(1.,.75,px),c);airLevel(1,p,614.4,smoothstep(2.,1.5,px),c);airLevel(2,p,1228.8,smoothstep(4.,3.,px),c);airLevel(3,p,2457.6,1.,c);
  base=mix(base,c.rgb/max(c.a,1e-4),c.a*in_);}
 // the haze taken out of the photographs took some red out of the grass with it
 base.r=max(base.r,base.g*.66);base.b=max(base.b,base.g*.36);return base;}
`;

/* Roads painted from above into two maps around the camera, 0.25 m and 1 m to the pixel */
export const PAINT = `
uniform sampler2DArray uRoad;uniform vec4 uRoadAt0,uRoadAt1;
vec4 roads(vec2 p){vec2 a=(p-uRoadAt0.xy)/uRoadAt0.z,b=(p-uRoadAt1.xy)/uRoadAt1.z;float w=uRoadAt0.w*inside(a,vec2(1),.06),v=uRoadAt1.w*inside(b,vec2(1),.06);vec4 c=v>0.?texture(uRoad,vec3(b,1.))*v:vec4(0);c.g*=.35;return w>0.?mix(c,texture(uRoad,vec3(a,0.)),w):c;}
`;
export const roadVS = `layout(location=0)in vec4 aL;layout(location=1)in vec4 aR;uniform vec4 uTo;uniform vec2 uOrg;flat out vec4 l,r;out vec2 p;
void main(){vec2 a=aL.xy+uOrg,b=aL.zw+uOrg,d=b-a;float n=length(d);d=n>.01?d/n:vec2(1,0);vec2 e=vec2(-d.y,d.x),q=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1.,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:-1.);float h=aR.x*.5+2.5;
 p=(q.x>0.?b:a)+d*q.x*h+e*q.y*h;l=vec4(a,b);r=aR;gl_Position=vec4((p-uTo.xy)/uTo.z*2.-1.,0,1);}`;
export const roadFS = `flat in vec4 l,r;in vec2 p;out vec4 o;uniform float uPxM,uPass;
void main(){vec2 d=l.zw-l.xy;float n=length(d);d=n>.01?d/n:vec2(1,0);float t=dot(p-l.xy,d),k=dot(p-l.xy,vec2(-d.y,d.x)),q=length(p-l.xy-d*clamp(t,0.,n)),h=r.x*.5,a=uPxM*.75;
 if(uPass>.5){if(r.y<8.5)discard;o=vec4(1,smoothstep(h*.9-a,h*.9+a,q),1,1);return;}
 if(r.y>8.5)discard;
 float c=smoothstep(h+a,h-a,q);o=vec4(0);
 if(r.y<1.5){o.r=c;o.b=r.x>6.4?smoothstep(h+1.7+a,h+1.7-a,q):0.;
  float m=mod(r.z,4.);if(m>.5&&t>-.05&&t<n+.05){float s=r.w+t,dash=step(mod(s,7.5),3.);float mid=smoothstep(.07+a*.6,.07,abs(k))*(m>1.5?1.:dash);
   if(m>1.5)mid=max(mid,smoothstep(.06+a*.6,.06,abs(abs(k)-h*.5))*dash);o.g=max(mid,smoothstep(.07+a*.6,.07,abs(abs(k)-h+.35)))*c;}}
 else if(r.y<2.5)o.b=c;else o.a=c*.8;}`;

/* Walls and roofs. al is the colour, the return value the light that comes out of windows. */
export const FACADE = `
uniform sampler2D uBrick,uPlaster;uniform float uLit;
vec3 paintOf(float h){float k=fract(h*7.13);vec3 c=h<.20?vec3(.44,.39,.31):h<.36?vec3(.47,.45,.41):h<.47?vec3(.40,.30,.25):h<.56?vec3(.45,.37,.21):h<.63?vec3(.30,.35,.27):h<.70?vec3(.27,.34,.38):h<.86?vec3(.255,.245,.23):vec3(.36,.22,.16);return c*(.74+.42*k);}
vec3 facade(vec2 w,float len,float H,float seed,float side,float old,float px,out vec3 al,out float gloss,out float ao){
 vec2 wt=w+vec2(seed*31.,side*17.);float near=smoothstep(.16,.03,px),fine=smoothstep(.05,.012,px);
 vec3 bt=mix(vec3(.205,.095,.062),texture(uBrick,wt*vec2(.55,.55)).rgb*.72,near),pt=mix(vec3(1),texture(uPlaster,wt*.22).rgb*1.9,near);
 float unfinished=step(.80,fract(seed*13.7)),raw=max(step(side,.5)*step(.32,fract(seed*5.3)),max(unfinished,old*step(.35,fract(seed*3.1))));
 vec3 wall=mix(paintOf(fract(seed*3.77))*pt,bt*(.8+.4*fract(seed*9.)),raw);
 float fl=3.05,top=H-w.y,q=mod(w.y,fl)/fl,floorN=floor(w.y/fl);
 // concrete frame left showing round the brick
 float bays=max(1.,floor(len/3.3)),bw=len/bays,x=w.x+len*.5,cx=abs(fract(x/bw+.5)-.5)*bw,frame=max(smoothstep(.16+px,.16,cx),smoothstep(.115+px/fl,.115,q))*raw*(1.-old);wall=mix(wall,vec3(.24,.225,.205)*pt,frame*.9);
 wall=mix(wall,wall*1.12,smoothstep(.05,.03,q)*(1.-raw));
 // rain, dust and soot
 float streak=noise(vec2(wt.x*2.3,wt.y*.22))*.6+noise(vec2(wt.x*.7,wt.y*.1+9.))*.4;wall*=mix(1.,.55+.62*streak,.75*smoothstep(0.,1.6,w.y));wall=mix(wall,vec3(.21,.175,.13),.45*smoothstep(1.3,0.,w.y));wall*=1.-.28*smoothstep(1.4,0.,top);
 float col=floor(x/bw),h=hash(vec2(col+seed*211.,side*97.+floorN)),hc=hash(vec2(col+seed*57.,side*31.));vec2 half_=vec2(mix(.52,.92,hc),.66);half_.x=min(half_.x,bw*.36);vec2 p=vec2((fract(x/bw)-.5)*bw,mod(w.y,fl)-1.62);
 float under=step((floorN+1.)*fl,H-.15);float blind=1.-under+step(side,.5)*step(.45,fract(seed*5.3))*step(.35,hc)+step(len,2.2)+step(H,2.8);vec3 em=vec3(0);gloss=0.;ao=.52+.48*smoothstep(0.,6.,w.y);
 float shop=step(.5,side)*step(.28,fract(seed*23.))*step(w.y,3.0)*step(3.,len);
 if(shop>.5){float sb=max(1.,floor(len/2.9)),sw=len/sb,sx=(fract(x/sw)-.5)*sw,si=floor(x/sw),k=hash(vec2(si+seed*77.,side));float open=step(.42,k)*(1.-.0),in_=smoothstep(sw*.5-.17+px,sw*.5-.17,abs(sx))*smoothstep(2.35+px,2.35,w.y);
  vec3 sh=k<.14?vec3(.05,.10,.20):k<.26?vec3(.06,.14,.10):vec3(.20,.205,.21);sh*=mix(1.,.72+.4*step(.5,fract(w.y*7.)),fine);vec3 inside_=vec3(.028,.024,.02)+.05*hash(floor(vec2(sx,w.y)*3.)+k)*vec3(1.,.8,.6);
  wall=mix(wall,mix(sh,inside_,open),in_);em+=in_*open*uNight*.0030*vec3(1.,.82,.6)*(.4+.6*k);
  float sign_=smoothstep(2.42-px,2.42,w.y)*smoothstep(2.98+px,2.98,w.y)*step(.35,fract(k*7.));vec3 sc=.32*(.35+.65*cos(6.283*(fract(k*13.)+vec3(0,.33,.67))));sc=mix(sc,vec3(.5),step(.6,fract(k*31.)));wall=mix(wall,abs(sc),sign_*.85);em+=sign_*uNight*.0012*abs(sc)*step(.6,k);return al=wall,em;}
 if(blind<.5&&top>.5){
  float dx=abs(p.x),dy=abs(p.y),out_=smoothstep(half_.x+px,half_.x-px*.2,dx)*smoothstep(half_.y+px,half_.y-px*.2,dy);float far=smoothstep(.55,1.6,px);
  float fr=.065,glass=smoothstep(half_.x-fr+px,half_.x-fr,dx)*smoothstep(half_.y-fr+px,half_.y-fr,dy)*mix(1.,smoothstep(.02,.03+px,abs(dx-half_.x*.02)),near);vec3 fc=fract(seed*17.)<.45?vec3(.095,.05,.028):fract(seed*17.)<.75?vec3(.40,.39,.37):vec3(.06);
  float sill=smoothstep(half_.x+.14+px,half_.x+.14,dx)*smoothstep(.05+px,.05,abs(p.y+half_.y+.05));wall=mix(wall,vec3(.34,.32,.29),sill*(1.-far));wall*=1.-.35*smoothstep(half_.x+.1,half_.x,dx)*smoothstep(-half_.y-.1,-half_.y-.16,p.y)*smoothstep(-half_.y-1.,-half_.y-.1,p.y)*streak;
  vec3 room=mix(vec3(.018,.02,.022),mix(vec3(.22,.19,.15),vec3(.20,.09,.07),fract(h*9.)),step(.45,fract(h*5.))*step(.35*half_.x,abs(p.x+(fract(h*3.)-.5)*half_.x)));room*=mix(1.,.55,smoothstep(half_.y-.3,half_.y,p.y));
  if(fine>0.)room=mix(room,vec3(.05),fine*step(.5,fract(seed*41.))*max(smoothstep(.012+px,.006,abs(fract(p.x/.13)-.5)*.13),smoothstep(.012+px,.006,abs(fract(p.y/.45)-.5)*.45))*.7);
  vec3 win=mix(fc,room,glass);float cover=half_.x*half_.y*4./(bw*fl);wall=mix(mix(wall,win,out_),mix(wall,vec3(.05,.05,.05),cover*.85),far);gloss=mix(glass*out_,cover*.6,far);
  float on=step(1.-uLit*(.5+.8*fract(seed*37.)),h);vec3 lamp=mix(vec3(1.,.58,.26),vec3(.86,.93,1.),step(.6,fract(h*17.+seed*5.)));em=lamp*mix(glass*out_*on*(room.r+.10)*3.2,cover*uLit*.55,far)*.0036*uNight*(.4+fract(h*91.));}
 al=wall;return em;}
vec3 shade(vec3 al,vec3 n,vec3 rel,vec3 em,float gloss,float ao,float sh,float y){
 vec3 L=toLight(),v=normalize(rel),sun=sunlight(y),r=reflect(v,n);r.y=abs(r.y)+.05;float f=.04+.96*pow(1.-clamp(dot(-v,n),0.,1.),5.);
 vec3 c=al*(sun*max(dot(n,L),0.)*sh+ambient(n)*ao+sun*.09*max(L.y,0.)*ao*(1.-n.y*.6))/PI+em;return c+gloss*(ambient(normalize(r))/PI*(f*.9+.05)+sun*sh*pow(max(dot(normalize(r),L),0.),240.)*3.*f);}
`;

/* Buildings from their true outlines */
export const planVS = `${BEND}layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aW;layout(location=3)in vec4 aI;uniform mat4 uVP;uniform vec3 uCam,uOrg;out vec3 rel,nn;out vec2 w;flat out vec4 id;
void main(){rel=bend(aP+uOrg-uCam);nn=aN;w=aW;id=aI;gl_Position=uVP*vec4(rel,1.);}`;
export const planShadowVS = `layout(location=0)in vec3 aP;uniform mat4 uBoxVP;uniform vec3 uCam,uOrg;void main(){gl_Position=uBoxVP*vec4(aP+uOrg-uCam,1.);}`;
// id: seed, side of the house, length of the wall / 60 m, kind; w.y counts from the street
export const planFS = `${GROUND}${AIR}${LIT}${NOISE}${SURFACE}${AERIAL}${FACADE}
in vec3 rel,nn;in vec2 w;flat in vec4 id;layout(location=0)out vec4 o;uniform sampler2D uAi;uniform float uPxAngle;uniform vec3 uOrg;
void main(){float d=length(rel),px=d*uPxAngle;vec3 n=normalize(nn),al,em=vec3(0);vec2 xz=rel.xz+uCam.xz;airX=dFdx(xz);airY=dFdy(xz);
 // seen at a slant, a wall or a roof has less room for detail than its distance says
 float slant=max(px,.6*max(length(dFdx(rel)),length(dFdy(rel))));float y=rel.y+dot(rel.xz,rel.xz)*6.77e-8+uCam.y,gl=0.,ao=1.;int k=int(id.w*255.+.5);
 if(k<100){em=facade(w,id.z*60.,float(k)*.5,id.x,id.y,0.,slant,al,gl,ao);}
 else if(k==200){vec3 a=aerial(texture(uAi,(xz-RI.xy)/RI.zw).rgb,xz,px);float g=noise(xz*1.7)*.5+noise(xz*6.)*.5;vec2 mid=w+uOrg.xz;float cl=smoothstep(.7,.12,slant);if(cl>0.){vec3 m=(aerial(texture(uAi,(xz-RI.xy)/RI.zw).rgb,mid,px)+aerial(a,mid+vec2(1.3,.9),px)+aerial(a,mid-vec2(1.1,1.4),px))/3.;a=mix(a,m*mix(1.,dot(a,vec3(1))/max(dot(m,vec3(1)),.02),.35),cl*.75);}
  float lum=dot(a,vec3(.3,.5,.2)),sat=max(a.r,max(a.g,a.b))-min(a.r,min(a.g,a.b));bool tin=sat>.09||id.y>.5;vec2 q=mat2(cos(id.x*6.),sin(id.x*6.),-sin(id.x*6.),cos(id.x*6.))*xz;
  float st=fbm(xz*.55+id.x*40.),fineg=noise(xz*14.)*.5+noise(xz*31.)*.5;a*=mix(1.,.62+.76*st,cl);
  if(tin)a*=1.+(.22*sin(q.x*34.)*smoothstep(.09,.03,slant)-.10*step(.97,fract(q.y*.42)))*cl;else a*=mix(1.,.86+.28*fineg,smoothstep(.12,.03,slant))*(1.-.16*cl*step(.985,max(fract(q.x*.31),fract(q.y*.27))));al=a;}
 else if(k==201){al=vec3(.25,.24,.22)*(.75+.5*noise(xz*2.));}
 else if(k==202){al=vec3(.016,.017,.019);gl=.35;}
 else if(k==203){al=vec3(.32,.33,.34);gl=.5;}
 else if(k==204){vec2 c=abs(fract(w*vec2(.6,1.))-.5);al=mix(vec3(.012,.016,.035),vec3(.2),step(.47,max(c.x,c.y)));gl=1.;}
 else{al=vec3(.21,.20,.185);ao=.8;}
 float sh=landShadow(xz)*boxShadow(rel,n);vec3 c=shade(al,n,rel,em,gl,ao,sh,y);c+=al*vec3(1.,.55,.2)*uNight*.0036*(k<100?exp(-w.y*.24):0.);o=vec4(through(c,rel),1.);}`;

/* One real tree each: a crown drawn on a square that faces the eye, with leaves cut out of its edge */
const TREE = `layout(location=0)in uint aT;uniform vec3 uCam;uniform vec2 uOrg,uEye;uniform float uTreeFar;out vec2 q;flat out vec4 tr;out vec3 rel;flat out vec3 mid;
bool tree(vec3 X,vec3 Y,out vec3 r){vec2 p=uOrg+vec2(aT&4095u,aT>>12&4095u)/4095.*2460.;float h=float(aT>>24)*.25,s=fract(float(aT)*.00137+float(aT&255u)*.373),d=distance(p,uEye);p+=vec2(fract(s*71.)-.5,fract(s*37.)-.5);h*=1.-smoothstep(uTreeFar*.8,uTreeFar,d+s*uTreeFar*.12);if(h<.6)return false;
 float R=clamp(h*(.30+.16*fract(s*13.)),.9,7.5);int i=gl_VertexID;q=vec2(i==1||i==2||i==4?1.:-1.,i==2||i==4||i==5?1.:-1.);mid=vec3(p.x,ground(p)+h-R*1.05,p.y);r=mid-uCam+(X*q.x+Y*q.y)*R*1.18;tr=vec4(s,h,R,0.);return true;}`;
const LEAF = `float crown(vec2 q,float s,out float z,out float cl){float r=length(q)*1.18,a=noise(q*2.6+s*91.),b=noise(q*6.5+s*37.),c=noise(q*17.+s*13.);cl=a*.5+b*.33+c*.17;float e=.70+.46*(cl-.18);z=sqrt(max(0.,1.-r*r/(e*e)));return e-r;}`;
export const treeNearVS = `${GROUND}${BEND}${TREE}uniform mat4 uVP;uniform vec3 uRight,uBack;void main(){gl_Position=vec4(2,2,2,1);vec3 r;if(!tree(uRight,cross(uBack,uRight),r))return;rel=bend(r);gl_Position=uVP*vec4(rel,1.);}`;
export const treeNearFS = `${GROUND}${AIR}${LIT}${NOISE}${SURFACE}${AERIAL}${LEAF}
in vec2 q;flat in vec4 tr;in vec3 rel;flat in vec3 mid;layout(location=0)out vec4 o;uniform sampler2D uAi;uniform vec3 uRight,uBack;
void main(){float z,cl;if(crown(q,tr.x,z,cl)<0.)discard;vec3 Y=cross(uBack,uRight),n=normalize(uRight*q.x+Y*q.y+uBack*z+(vec3(noise(q*9.+tr.x*50.),noise(q*9.+7.+tr.x*50.),noise(q*9.+13.))-.5)*1.1);
 vec3 a=aerial(texture(uAi,(mid.xz-RI.xy)/RI.zw).rgb,mid.xz,2.5);a=mix(a,vec3(.040,.056,.017),.66);a*=vec3(.8+.5*fract(tr.x*7.),.85+.35*fract(tr.x*11.),.8+.3*fract(tr.x*5.))*(.45+1.1*cl);
 vec3 L=toLight(),v=normalize(rel),sun=sunlight(mid.y);float up=.5+.5*q.y,ao=(.25+.75*up)*(.45+.8*cl),sh=landShadow(mid.xz)*boxShadow(mid-uCam+vec3(0,tr.z*1.1,0),vec3(0,1,0)),nl=dot(n,L);
 vec3 c=a*(sun*(max(nl,0.)*.85+.15)*sh*mix(.4,1.,up)+ambient(vec3(0,1,0))*ao)/PI*1.25;c+=a*vec3(1.2,1.3,.4)*sun*sh*pow(max(dot(v,L),0.),4.)*.16*cl;c+=a*vec3(1.,.55,.2)*uNight*.0016*(1.-up);o=vec4(through(c,rel),1.);}`;
export const treeCastVS = `${GROUND}${TREE}uniform mat4 uBoxVP;uniform vec3 uRight,uBack;void main(){gl_Position=vec4(2,2,2,1);vec3 r;if(!tree(uRight,cross(uBack,uRight),r))return;rel=r;gl_Position=uBoxVP*vec4(r,1.);}`;
export const treeCastFS = `${NOISE}${LEAF}in vec2 q;flat in vec4 tr;in vec3 rel;flat in vec3 mid;void main(){float z,c;if(crown(q,tr.x,z,c)<0.)discard;}`;

/* Traffic by day: cars, buses and a great many motorbikes, on the roads they belong to */
export const autoVS = `${GROUND}${BEND}layout(location=0)in vec4 aCar;uniform highp sampler2D uPath;uniform mat4 uVP;uniform vec3 uCam;uniform float uTime;out vec3 rel,nn;flat out vec3 col;out float glass;
vec2 at(float i){return texelFetch(uPath,ivec2(int(i)%1024,int(i)/1024),0).xy;}
void main(){gl_Position=vec4(2,2,2,1);float len=aCar.y,s=mod(aCar.z*(aCar.w<0.?1.7:1.)+uTime*aCar.w,len-1.001),i=floor(s);vec2 a=at(aCar.x+i);if(distance(a,uCam.xz)>900.)return;vec2 b=at(aCar.x+i+1.),d=normalize(b-a+1e-4)*sign(aCar.w),p=mix(a,b,s-i)+vec2(-d.y,d.x)*-2.1;
 float k=fract(aCar.z*7.31+aCar.x*.123);vec3 z=k<.52?vec3(.36,1.45,.95):k<.90?vec3(.86,1.5,2.0):vec3(1.2,2.9,4.6);glass=0.;
 int v=gl_VertexID%36,part=gl_VertexID/36,f=v/6,j=v%6;vec2 q=vec2(j==1||j==2||j==4?1.:-1.,j==2||j==4||j==5?1.:-1.);vec3 c=f==0?vec3(q,1.):f==1?vec3(-q.x,q.y,-1.):f==2?vec3(1.,q.y,-q.x):f==3?vec3(-1.,q.y,q.x):f==4?vec3(q.x,1.,-q.y):vec3(q.x,-1.,q.y);vec3 n=f==0?vec3(0,0,1):f==1?vec3(0,0,-1):f==2?vec3(1,0,0):f==3?vec3(-1,0,0):f==4?vec3(0,1,0):vec3(0,-1,0);
 c.y=c.y*.5+.5;vec3 l;if(k>=.90){l=part==0?c*vec3(z.x,z.y,z.z)+vec3(0,.35,0):c*vec3(z.x*1.01,.8,z.z*.97)+vec3(0,1.75,0);glass=float(part);if(part==1&&f==4)l.y=z.y;}
 else if(k<.52){l=part==0?c*vec3(.2,.75,z.z)+vec3(0,.2,0):c*vec3(.27,.85,.3)+vec3(0,.75,-.1);}
 else{l=part==0?c*vec3(z.x,.72,z.z)+vec3(0,.28,0):vec3(c.x*z.x*mix(.95,.78,c.y),.98+c.y*.55,c.z*z.z*mix(.62,.42,c.y)-.15);glass=part==1&&f<4?1.:0.;}
 float h=fract(k*91.7);col=k<.52?mix(vec3(.02),vec3(.25,.03,.02),step(.6,h)):k>=.9?(h<.4?vec3(.05,.12,.30):h<.7?vec3(.30,.32,.10):vec3(.06,.22,.12)):h<.42?vec3(.55):h<.62?vec3(.22):h<.75?vec3(.30,.02,.02):h<.88?vec3(.025):vec3(.04,.08,.2);if(k<.52&&part==1)col=vec3(.10+.25*fract(h*7.),.09,.10+.2*fract(h*3.));
 vec2 e=vec2(d.y,-d.x);vec3 P=vec3(p.x+e.x*l.x+d.x*l.z,ground(p)+l.y,p.y+e.y*l.x+d.y*l.z);nn=vec3(e.x*n.x+d.x*n.z,n.y,e.y*n.x+d.y*n.z);rel=bend(P-uCam);gl_Position=uVP*vec4(rel,1.);}`;
export const autoFS = `${GROUND}${AIR}${LIT}${NOISE}${SURFACE}${FACADE}in vec3 rel,nn;flat in vec3 col;in float glass;layout(location=0)out vec4 o;void main(){vec3 n=normalize(nn);vec2 xz=rel.xz+uCam.xz;o=vec4(through(shade(mix(col,vec3(.015),glass),n,rel,vec3(0),.35+.5*glass,1.,landShadow(xz)*boxShadow(rel,n),rel.y+uCam.y),rel),1);}`;
