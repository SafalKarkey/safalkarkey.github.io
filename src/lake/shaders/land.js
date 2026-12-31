import { AIR, GROUND, LIT, NOISE, SURFACE } from "./common.js";
import { SKY } from "./air.js";
import { AERIAL, PAINT } from "./near.js";

export const WILD=`float wood(vec2 p){return smoothstep(.45,.62,fbm(p*.0016)+fbm(p*.011+fbm(p*.0016)*4.)*.25);}`;

/* Slope of the ground (xy) and how much sky it sees (z), once per map */
export const normalFS = `${GROUND}in vec2 uv;out vec4 o;uniform vec4 uRect;uniform sampler2D uH;uniform vec2 uStep;
float h(vec2 q){return bil(uH,q);}
void main(){vec2 m=uStep/uRect.zw;vec3 n=normalize(vec3(h(uv-vec2(m.x,0))-h(uv+vec2(m.x,0)),uStep.x+uStep.y,h(uv-vec2(0,m.y))-h(uv+vec2(0,m.y))));
 float c=h(uv),a=0.;for(int i=0;i<12;i++){float t=6.2831853*float(i)/12.;vec2 d=vec2(cos(t),sin(t));float k=0.;for(int j=1;j<7;j++){float r=uStep.x*float(j*j)*2.2;k=max(k,(h(uv+d*r/uRect.zw)-c)/sqrt(r*r+pow(h(uv+d*r/uRect.zw)-c,2.)));}a+=1.-k*k;}
 o=vec4(n.x*.5+.5,n.z*.5+.5,a/12.,1);}`;

// Is the sun (or the moon) behind a mountain, seen from here?
export const shadowFS = `${GROUND}in vec2 uv;out vec4 o;uniform vec4 uRect;uniform vec3 uL;uniform float uReach;
void main(){vec2 p=uRect.xy+uv*uRect.zw;float y=ground(p)+4.,s=1.;vec2 d=uL.xz/max(length(uL.xz),1e-4);float k=uL.y/max(length(uL.xz),1e-4);
 for(int i=1;i<=72;i++){float t=float(i)/72.;t=t*t*uReach+20.;float gap=y+t*(k+t*6.77e-8)-ground(p+d*t);s=min(s,.5+gap/(t*.011+3.));if(s<=0.||y+t*k>8900.)break;}
 o=vec4(smoothstep(0.,1.,s));}`;

export const landVS = `${GROUND}
layout(location=0)in vec2 g;layout(location=1)in vec4 node;uniform mat4 uVP;uniform vec3 uCam;uniform float uRange;out vec3 rel;out vec2 xz;
vec3 bend(vec3 r){r.y-=dot(r.xz,r.xz)*6.77e-8;return r;}
void main(){
 vec2 p=node.xy+g*node.z;float d=length(vec3(p.x,ground(p),p.y)-uCam),far=node.w*uRange,k=clamp((d/far-.72)/.24,0.,1.);
 vec2 odd=fract(g*16.)*2.;p-=odd*(node.z/32.)*k*step(node.w,1e8); // fold onto the next coarser grid before it takes over
 p=clamp(p,RO.xy,RO.xy+RO.zw);float y=ground(p);xz=p;rel=bend(vec3(p.x,y,p.y)-uCam);gl_Position=uVP*vec4(rel,1.);}`;

export const landFS = `${GROUND}${AIR}${LIT}${NOISE}${SURFACE}${SKY}${AERIAL}${PAINT}
in vec3 rel;in vec2 xz;layout(location=0)out vec4 o;
uniform sampler2D uAi,uAux,uMask;uniform sampler2DArray uN,uAw;uniform float uCity,uLevel,uClip,uWet,uPxAngle,uNearOn;
vec3 nrm(vec4 t){vec2 n=t.xy*2.-1.;return vec3(n.x,sqrt(max(0.,1.-dot(n,n))),n.y);}
void main(){
 float y=rel.y+dot(rel.xz,rel.xz)*6.77e-8+uCam.y,dist=length(rel);if(uClip>0.&&y<uClip-3.)discard;
 vec2 ui=(xz-RI.xy)/RI.zw,um=(xz-RM.xy)/RM.zw,uo=(xz-RO.xy)/RO.zw;
 float wi=inside(ui,RI.zw,1400.),wm=inside(um,RM.zw,9000.);
 vec4 tn=texture(uN,vec3(um,1.));vec3 al=texture(uAw,vec3(um,0.)).rgb;
 if(wm<1.){tn=mix(texture(uN,vec3(uo,2.)),tn,wm);al=mix(texture(uAw,vec3(uo,1.)).rgb,al,wm);}
 vec4 aux=vec4(1,0,0,1);float river=0.,road=0.;
 if(wi>0.){tn=mix(tn,texture(uN,vec3(ui,0.)),wi);al=mix(al,texture(uAi,ui).rgb,wi);aux=mix(aux,texture(uAux,ui),wi);vec2 k=texture(uMask,ui).rg;river=k.r*wi;road=k.g*wi;}
 float px=dist*uPxAngle;{vec2 q=xz;float k=smoothstep(.45,.12,px);if(k>0.)q+=k*((vec2(noise(xz*1.3),noise(xz*1.3+31.))-.5)*.9+(vec2(noise(xz*4.7+3.),noise(xz*4.7+57.))-.5)*.6);airX=dFdx(xz);airY=dFdy(xz);al=aerial(al,q,px);}
 // from here on px is for fine detail: at a slant there is less room for it than the distance says
 px=max(px,.6*max(length(airX),length(airY)));
 float leafy=clamp((al.g-max(al.r,al.b)*.98)*28.,0.,1.)*wi;al*=mix(vec3(1),vec3(1.12,.98,.9),leafy*.75);
 vec3 n=nrm(tn);float sky=tn.z;
 float slope=1.-n.y,snow=smoothstep(.34,.6,dot(al,vec3(.33)))*smoothstep(3600.,4600.,y);
 // The valley before the city: marsh and meadow on the old lake bed, forest above it
 float floor_=smoothstep(1500.,1380.,y)*wi*step(aux.r,.999),grown=smoothstep(aux.b-.02,aux.b+.05,uCity*1.1);
 float wild=floor_*(1.-grown);
 if(wild>0.){float a=fbm(xz*.0016),b=fbm(xz*.011+a*4.),c=noise(xz*.05);
  vec3 g=mix(vec3(.052,.088,.024),vec3(.115,.128,.045),smoothstep(.3,.7,b));g=mix(g,vec3(.018,.04,.014),smoothstep(.45,.62,a+b*.25)*.9);g*=.8+.4*c;
  vec3 mud=mix(vec3(.13,.095,.06),vec3(.07,.052,.034),b);
  float fresh=uWet*smoothstep(1405.,1385.,y);g=mix(g,mud,fresh*smoothstep(.15,.6,b+fresh*.5));al=mix(al,g,wild);}
 // rock of the wall that closed the gorge
 float dm=dam(xz);if(dm>1000.&&dm>y-3.){vec2 e=vec2(12.,0);vec3 dn=normalize(vec3(dam(xz-e)-dam(xz+e),24.,dam(xz-e.yx)-dam(xz+e.yx)));n=dn;float r=fbm(xz*.02+y*.03);al=mix(vec3(.16,.135,.11),vec3(.045,.06,.03),smoothstep(.25,.75,dn.y*.9+r-.45));sky=.9;}
 // roads: laid where the map has them, worn and dusty as they are, keeping some of what the photograph saw
 if(uNearOn>.5&&dist<2600.&&wi>0.){
  float cl=smoothstep(2600.,700.,dist)*(1.-wild),fine=smoothstep(.3,.06,px);vec4 r=roads(xz)*cl;float a=fbm(xz*.35),b=noise(xz*2.1),c=noise(xz*9.);float l=dot(al,vec3(.3,.5,.2));
  if(r.a>0.)al=mix(al,mix(vec3(.21,.155,.10),al*1.05,.45)*(.8+.35*a),r.a*.8);
  if(r.b>0.){vec2 t=abs(fract(xz*vec2(1.6,.8)+vec2(0,floor(xz.x*1.6)*.5))-.5);float j=smoothstep(.5,.44,max(t.x,t.y));al=mix(al,mix(vec3(.19,.17,.15),al,.45)*(.8+.3*a)*mix(1.,.72+.28*j,fine),r.b*.75);}
  if(r.r>0.){float patchy=smoothstep(.5,.62,noise(xz*.23+7.)),edge=1.-smoothstep(.35,1.,r.r);vec3 as=vec3(.092,.089,.086)*(.72+.5*a)*(1.-.22*patchy)*mix(1.,.86+.28*c,fine);as*=mix(1.,.9+.1*b,fine);as=mix(as,al,.30);
   as=mix(as,vec3(.22,.18,.13),clamp(edge*.8+smoothstep(.62,.8,a)*.30,0.,.7));as=mix(as,vec3(.55,.54,.50),r.g*(.35+.5*smoothstep(.25,.6,b*.5+a*.5)));al=mix(al,as,r.r*.92);}
 }
 // grain the photographs are too coarse to show
 float near=smoothstep(5000.,300.,dist)*wi;
 if(near>0.){float a=noise(xz*.11),b=noise(xz*.43);al*=1.+(a*.5+b*.5-.5)*.34*near;float mi=smoothstep(.25,.05,px);if(mi>0.){float t=noise(xz*1.7)*.35+noise(xz*5.3)*.3+noise(xz*13.)*.2+noise(xz*31.)*.15,m2=smoothstep(.09,.02,px);al*=1.+(t-.5)*mix(1.1,1.9,leafy)*mi;al=mix(al,al*vec3(1.35,1.2,.8),leafy*smoothstep(.52,.66,noise(xz*.31)*.6+t*.4)*.6*mi);al*=1.-m2*.35*smoothstep(.62,.75,noise(xz*47.))+m2*.25*smoothstep(.7,.8,noise(xz*39.+9.))*(1.-leafy);vec2 e=vec2(.12,0);n=normalize(n+vec3(noise(xz*5.3)-noise((xz+e)*5.3),0,noise(xz*5.3)-noise((xz+e.yx)*5.3))*mi*mix(.5,1.1,leafy));}vec2 e=vec2(noise(xz*.09+3.)-noise(xz*.09+vec2(3.6,3.)),noise(xz*.09+7.)-noise(xz*.09+vec2(7.,7.6)));n=normalize(n+vec3(e.x,0,e.y)*.22*near*(slope*3.+.1));}
 if(uLevel>0.){float w=smoothstep(uLevel+5.,uLevel,y);al*=mix(1.,.45,w*step(aux.r*255.+1200.,uLevel+3.));}
 vec3 L=toLight();float ndl=dot(n,L);
 float sh=landShadow(xz);if(sh>0.&&dist<9000.)sh*=boxShadow(rel,n);
 vec3 dir=sunlight(y)*max(ndl,0.)*sh;if(snow>0.)dir=mix(dir,sunlight(y)*(max(ndl,0.)*.9+.1*smoothstep(-.3,.4,ndl))*sh,snow);
 al=mix(al,max(al,vec3(.62,.66,.72)),snow*.6);
 vec3 bounce=sunlight(y)*.06*max(L.y,0.)*al;
 vec3 c=al*(dir/PI+ambient(n)/PI*sky*sky)+bounce/PI;
 if(river>.02){vec3 v=normalize(rel),rn=normalize(vec3(noise(xz*.05+uTime*.4)-.5,14.,noise(xz*.05+9.-uTime*.3)-.5));vec3 r=reflect(v,rn);r.y=abs(r.y);float fr=.02+.98*pow(1.-clamp(dot(-v,rn),0.,1.),5.);
  vec3 w=mix(al*.75,vec3(.05,.05,.034),.6)*(dir+ambient(n))/PI+skyAt(r)*fr*.7+sunlight(y)*pow(max(dot(r,L),0.),220.)*sh*2.;c=mix(c,w,river*mix(1.,.6,step(.5,uNearOn)));}
 // lamps wash the streets around them
 c+=road*road*vec3(1.,.55,.2)*uNight*.0011*grown;
 c+=aux.g*vec3(1.,.62,.3)*uNight*.00028*grown;
 o=vec4(through(c,rel),1);}`;

export const waterVS = `${GROUND}
layout(location=0)in vec2 g;layout(location=1)in vec4 node;uniform mat4 uVP;uniform vec3 uCam;uniform float uLevel,uSimOn;uniform vec4 uSimRect;uniform sampler2D uEta;out vec3 rel;out vec2 xz;out float eta;
vec3 bend(vec3 r){r.y-=dot(r.xz,r.xz)*6.77e-8;return r;}
void main(){vec2 p=node.xy+g*node.z;xz=p;float y=uLevel;
 if(uSimOn>.5){p=clamp(p,uSimRect.xy+uSimRect.zw*.004,uSimRect.xy+uSimRect.zw*.996);xz=p;y=bil(uEta,(p-uSimRect.xy)/uSimRect.zw);}
 eta=y;rel=bend(vec3(p.x,y,p.y)-uCam);gl_Position=uVP*vec4(rel,1.);}`;

export const waterFS = `${GROUND}${AIR}${LIT}${NOISE}${SURFACE}${SKY}
in vec3 rel;in vec2 xz;in float eta;layout(location=0)out vec4 o;uniform sampler2D uAux,uReflect,uFlow;uniform float uLevel,uSimOn,uReflectOn,uDraining;uniform vec4 uSimRect,uDawn;uniform vec2 uRes;
vec2 wave(vec2 p,float t){float e=.6;vec2 s=vec2(0);float a=1.;for(int i=0;i<4;i++){float n=noise(p+t),x=noise(p+vec2(e,0)+t),y=noise(p+vec2(0,e)+t);s+=vec2(n-x,n-y)*a;p=mat2(1.5,1.3,-1.3,1.5)*p;t*=1.3;a*=.72;}return s;}
void main(){
 float dist=length(rel),h=eta-ground(xz),foam=0.;vec2 vel=vec2(0);
 vec2 us=(xz-uSimRect.xy)/uSimRect.zw;
 if(uSimOn>.5){vec4 f=texture(uFlow,us);vel=f.yz;float hh=f.x;if(hh<.12)discard;h=min(max(h,0.),hh+3.);if(h<.05)discard;float sp=length(vel);foam=smoothstep(4.,17.,sp)+smoothstep(.6,.1,hh)*.3*smoothstep(1.,5.,sp);}
 else{
  vec2 ui=(xz-RI.xy)/RI.zw;if(ui.x<0.||ui.y<0.||ui.x>1.||ui.y>1.)discard;
  if(uDraining>.5){vec2 e=min(us,1.-us);if(min(e.x,e.y)>.004)discard;}
  if(texture(uAux,ui).r*255.+1200.>uLevel+9.||h<0.)discard;}
 vec3 v=normalize(rel);float calm=1./(1.+dist*.00025);
 vec2 w=(wave(xz*.045,uTime*.35)*.5/(1.+dist*dist*2.5e-7)+wave(xz*.0045,uTime*.06)*.5)*calm*.12;
 float gust=smoothstep(.35,.7,fbm(xz*.0007+uTime*.004));w*=.25+gust;
 if(foam>0.||uSimOn>.5){vec2 d=vel*.5;float ph=fract(uTime*.6),p2=fract(uTime*.6+.5);w+=mix(wave(xz*.05-d*ph*.4,0.),wave(xz*.05-d*p2*.4+5.,0.),abs(ph*2.-1.))*min(length(vel)*.03,.5);}
 vec3 n=normalize(vec3(w.x,1.,w.y));float fr=.02+.98*pow(1.-clamp(dot(-v,n),0.,1.),5.);
 vec3 r=reflect(v,n);r.y=abs(r.y)+.002;vec3 mirror=skyAt(normalize(r));
 if(uReflectOn>.5&&uSimOn<.5){vec2 q=gl_FragCoord.xy/uRes;q.y=q.y;q+=w*vec2(.5,1.4)*calm;vec4 m=texture(uReflect,vec2(q.x,q.y));mirror=mix(mirror,m.rgb,m.a);}
 float sh=landShadow(xz);vec3 L=toLight(),sun=sunlight(eta);
 vec3 deep=vec3(.010,.030,.030),shallow=vec3(.075,.095,.060);float k=exp(-h*.16);
 vec3 body=mix(deep,shallow,k)*(sun*max(L.y,0.)*sh+ambient(vec3(0,1,0)))/PI*1.6;
 vec3 c=body*(1.-fr)+mirror*fr;
 float s=max(dot(normalize(reflect(v,n)),L),0.);c+=sun*sh*(pow(s,900.)*14.+pow(s,90.)*.35)*(fr*.9+.06);
 if(foam>0.){float b=fbm(xz*.05-vel*fract(uTime*.5)*.6);foam*=smoothstep(.2,.65,b+foam*.35);c=mix(c,vec3(.62,.58,.5)*(sun*max(L.y,.15)*sh+ambient(vec3(0,1,0)))/PI,clamp(foam,0.,.92));}
 o=vec4(through(c,rel),1.);}`;

/* Water in the gorge: virtual pipes between neighbouring cells (Mei, Decaudin, Hu, 2007). */
export const bedFS = `${GROUND}in vec2 uv;out vec4 o;uniform vec4 uSimRect;void main(){o=vec4(ground(uSimRect.xy+uv*uSimRect.zw));}`;
export const fluxFS = `in vec2 uv;out vec4 o;uniform sampler2D uBed,uState,uFlux;uniform float uDt,uDx;
void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(uBed,0)-1;float b=texelFetch(uBed,p,0).r,h=texelFetch(uState,p,0).r;vec4 f=texelFetch(uFlux,p,0);
 ivec2 d[4]=ivec2[4](ivec2(-1,0),ivec2(1,0),ivec2(0,-1),ivec2(0,1));
 for(int i=0;i<4;i++){ivec2 q=p+d[i];if(q.x<0||q.y<0||q.x>m.x||q.y>m.y){f[i]=h*uDx*6.;continue;}
  float dh=b+h-texelFetch(uBed,q,0).r-texelFetch(uState,q,0).r;f[i]=max(0.,f[i]*.9995+uDt*9.81*uDx*dh*clamp(h*.2,.0,4.)*.25);}
 float s=f.x+f.y+f.z+f.w;f*=min(1.,h*uDx*uDx/max(s*uDt,1e-6));o=f;}`;
export const depthFS = `in vec2 uv;out vec4 o;uniform sampler2D uBed,uState,uFlux,uFill;uniform float uDt,uDx,uLevel,uStart;
void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(uBed,0)-1;
 if(uStart>.5){o=vec4(texelFetch(uFill,p,0).r>.5?max(uLevel-texelFetch(uBed,p,0).r,0.):0.,0,0,1);return;}
 vec4 s=texelFetch(uState,p,0),f=texelFetch(uFlux,p,0);float b=texelFetch(uBed,p,0).r;
 float l=p.x>0?texelFetch(uFlux,p-ivec2(1,0),0).y:0.,r=p.x<m.x?texelFetch(uFlux,p+ivec2(1,0),0).x:0.,u=p.y>0?texelFetch(uFlux,p-ivec2(0,1),0).w:0.,d=p.y<m.y?texelFetch(uFlux,p+ivec2(0,1),0).z:0.;
 float h=max(0.,s.x+uDt*(l+r+u+d-f.x-f.y-f.z-f.w)/(uDx*uDx));
 vec2 v=vec2(l-f.x+f.y-r,u-f.z+f.w-d)*.5/(uDx*max((h+s.x)*.5,.35));float k=length(v);v*=min(1.,34./max(k,1e-4));
 // the lake beyond the edge of this patch holds its level
 float edge=min(float(p.y),float(m.x-p.x));if(uLevel>0.&&edge<14.&&texture(uFill,uv).r>.5){h=max(uLevel-b,0.);v*=.8;}
 o=vec4(h,mix(s.yz,v,.12),1);}`;
// Carry the surface a few cells into dry ground, so the shoreline is cut by the terrain and not by the grid
export const etaFS = `in vec2 uv;out vec4 o;uniform sampler2D uBed,uState;void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(uBed,0)-1;float h=texelFetch(uState,p,0).r,b=texelFetch(uBed,p,0).r;
 if(h>.12){o=vec4(b+h);return;}float s=0.,w=0.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ivec2 q=clamp(p+ivec2(x,y),ivec2(0),m);float k=texelFetch(uState,q,0).r;if(k>.12){float g=1./float(1+x*x+y*y);s+=g*(k+texelFetch(uBed,q,0).r);w+=g;}}
 o=vec4(w>0.?min(s/w,b-.3):b-6.);}`;

/* Trees near the camera: a grid that moves with it, where a tree stands only if the satellite saw forest there */
export const treeVS = `${GROUND}${NOISE}${WILD}
uniform mat4 uVP;uniform vec3 uCam;uniform vec2 uGridAt;uniform float uCity,uGridStep,uLevel;uniform int uGridN;uniform sampler2D uAi,uAux;out vec3 rel,nn;out vec3 tint;out float up;
void main(){
 gl_Position=vec4(2,2,2,1);vec2 cell=uGridAt+vec2(gl_InstanceID%uGridN,gl_InstanceID/uGridN)-float(uGridN/2),r=vec2(hash(cell+.5),hash(cell+71.3));vec2 p=(cell+r)*uGridStep,ui=(p-RI.xy)/RI.zw;
 float d=distance(p,uGridAt*uGridStep),far=uGridStep*float(uGridN)*.5;if(d>far||ui.x<.01||ui.y<.01||ui.x>.99||ui.y>.99)return;
 vec3 al=textureLod(uAi,ui,1.).rgb;vec4 aux=textureLod(uAux,ui,0.);float green=(al.g-max(al.r,al.b)*.96)*30.+(.075-dot(al,vec3(.33)))*14.;
 float grown=smoothstep(aux.b-.02,aux.b+.05,uCity*1.1),wild=step(aux.r,.999)*(1.-grown),f=mix(clamp(green,0.,1.)*step(aux.a,.35),wood(p),wild);
 float y=ground(p);if(r.x*.999+.001>f||y<uLevel+2.)return;
 float h=mix(6.,13.,hash(cell+13.))*smoothstep(far,far*.7,d),k=hash(cell+29.);bool leaf=k>.22;
 // four rings of six: a round crown for most trees, a narrow one for pines
 int side=gl_VertexID/12,v=gl_VertexID%12;const int R[12]=int[12](0,1,1, 1,1,2,2,1,2, 2,2,3),C[12]=int[12](0,0,1, 0,1,1,1,0,0, 1,0,0);int ring=R[v];
 vec4 rs=leaf?vec4(.10,.31,.34,.02):vec4(.02,.24,.13,.01),ys=leaf?vec4(.10,.32,.66,.95):vec4(.08,.16,.52,1.);
 float a=float(side+C[v])*1.0472+k*6.,lump=.82+.36*hash(cell+float((side+C[v])%6)*7.+float(ring));vec3 q=vec3(cos(a)*rs[ring]*lump,ys[ring],sin(a)*rs[ring]*lump);
 nn=normalize(vec3(cos(a),leaf?float(ring)*1.1-1.4:.5,sin(a))*vec3(ring==3?.1:1.,1.,ring==3?.1:1.));up=q.y;tint=mix(vec3(.020,.042,.014),vec3(.055,.074,.024),hash(cell+3.))*(.7+.6*k);
 rel=vec3(p.x,y,p.y)-uCam+q*h;rel.y-=dot(rel.xz,rel.xz)*6.77e-8;gl_Position=uVP*vec4(rel,1.);}`;
export const treeFS = `${GROUND}${AIR}${LIT}${SURFACE}in vec3 rel,nn,tint;in float up;layout(location=0)out vec4 o;
void main(){vec2 xz=rel.xz+uCam.xz;float y=rel.y+uCam.y,sh=landShadow(xz)*boxShadow(rel,vec3(0,1,0));vec3 n=normalize(nn),L=toLight(),sun=sunlight(y);float ao=.35+.65*up;
 o=vec4(through(tint*(sun*(max(dot(n,L),0.)*.8+.2*max(L.y,0.))*sh+ambient(n))*ao*1.25/PI,rel),1);}`;
