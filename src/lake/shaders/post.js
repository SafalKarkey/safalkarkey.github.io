import { AIR, GROUND, LIT, NOISE, SURFACE } from "./common.js";

/* Fog on the valley floor, marched through at half size */
export const mistFS = `${GROUND}${AIR}${LIT}${NOISE}${SURFACE}
in vec2 uv;out vec4 o;uniform sampler2D uDepth,uAux;uniform sampler3D uN3;uniform vec3 uRayX,uRayY,uRayZ;uniform vec2 uClipZ;uniform float uMist,uMistTop,uFrame,uCity,uLevel;
void main(){
 vec2 q=uv*2.-1.;vec3 ray=uRayZ+uRayX*q.x+uRayY*q.y;float len=length(ray);vec3 v=ray/len;
 float z=texture(uDepth,uv).r*2.-1.,d=2.*uClipZ.x*uClipZ.y/(uClipZ.y+uClipZ.x-z*(uClipZ.y-uClipZ.x))*len;if(texture(uDepth,uv).r>=.99999)d=9e4;
 float top=uMistTop+190.,bot=1000.,a=0.,b=min(d,52000.);
 if(abs(v.y)>1e-4){float t0=(top-uCam.y)/v.y,t1=(bot-uCam.y)/v.y;a=max(a,min(t0,t1));b=min(b,max(t0,t1));}else if(uCam.y>top){o=vec4(0,0,0,1);return;}
 if(b<=a||uMist<=0.){o=vec4(0,0,0,1);return;}
 float j=ign(gl_FragCoord.xy+5.588238*mod(uFrame,64.)),T=1.;vec3 S=vec3(0),L=toLight();float c=dot(v,L),ph=phM(c)*.75+.045;vec3 sun=sunlight(uMistTop),amb=ambient(vec3(0,1,0))*.1;float mean=0.,ws=0.;
 const float N=30.;float r=(b+300.)/(a+300.);
 for(float i=0.;i<N;i++){
  float t=(a+300.)*pow(r,(i+j)/N)-300.,dt=(t+300.)*(pow(r,1./N)-1.);vec3 p=uCam+v*t;p.y+=t*t*6.77e-8;
  float lift=fbm(p.xz*.00035+uTime*.0016)*2.-1.,roof=uMistTop+lift*95.,k=smoothstep(roof+25.,roof-90.,p.y);if(k<=0.)continue;
  vec3 m=p*vec3(.00042,.0011,.00042)+vec3(uTime*.0011,0,uTime*.0006);float n=texture(uN3,m).r*.68+texture(uN3,m*3.7+.3).r*.32;
  float e=k*smoothstep(.36,.68,n+k*.10)*uMist*.0042;if(e<=1e-6)continue;
  float x=exp(-e*dt),sh=landShadow(p.xz);vec2 ui=(p.xz-RI.xy)/RI.zw;float g=(ui.x>0.&&ui.x<1.&&ui.y>0.&&ui.y<1.)?texture(uAux,ui).g:0.;
  float deep=exp(-max(roof-p.y,0.)*.006);
  vec3 s=sun*sh*ph*(.35+.65*deep)*3.+amb*3.+vec3(1.,.55,.25)*g*uNight*uCity*.00022;
  S+=T*(1.-x)*s;mean+=T*(1.-x)*t;ws+=T*(1.-x);T*=x;if(T<.01){T=0.;break;}
 }
 if(ws>0.){vec4 q=apAt(uv,mean/ws);S=S*q.a+q.rgb*ws;}
 o=vec4(S,T);}`;

export const downFS = `in vec2 uv;out vec4 o;uniform sampler2D uSrc;uniform float uFirst;
vec3 s(vec2 p){vec3 c=texture(uSrc,p).rgb;return min(c,vec3(60.));}
void main(){vec2 t=1./vec2(textureSize(uSrc,0));vec3 a=s(uv)*4.;
 vec3 q[4]=vec3[4](s(uv+t*vec2(-1,-1)),s(uv+t*vec2(1,-1)),s(uv+t*vec2(-1,1)),s(uv+t));
 if(uFirst>.5){vec3 r=vec3(0);float w=0.;for(int i=0;i<4;i++){float k=1./(1.+dot(q[i],vec3(.3,.6,.1)));r+=q[i]*k;w+=k;}o=vec4(r/w,1);return;}
 o=vec4((a+q[0]+q[1]+q[2]+q[3])/8.,1);}`;
export const upFS = `in vec2 uv;out vec4 o;uniform sampler2D uSrc;uniform float uGain;void main(){vec2 t=1./vec2(textureSize(uSrc,0));vec3 c=vec3(0);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=texture(uSrc,uv+t*vec2(x,y)).rgb*float((2-abs(x))*(2-abs(y)));o=vec4(c/16.*uGain,1);}`;

/* Mist laid over the scene, multiplied by exposure so that the bloom sees what the eye would */
export const mergeFS = `in vec2 uv;out vec4 o;uniform sampler2D uSrc,uMistT,uDepth;uniform float uExposure,uMist;
void main(){vec3 c=texture(uSrc,uv).rgb;if(uMist>0.){vec2 t=1./vec2(textureSize(uMistT,0));vec4 m=vec4(0);float w=0.,z=texture(uDepth,uv).r;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 p=uv+t*vec2(x,y);float k=exp(-abs(texture(uDepth,p).r-z)*9000.)*float((2-abs(x))*(2-abs(y)))+1e-4;m+=texture(uMistT,p)*k;w+=k;}m/=w;c=c*m.a+m.rgb;}
 c=min(max(c,0.)*uExposure,vec3(400.));if(!(c.r+c.g+c.b<1e4))c=vec3(0);o=vec4(c,1);}`;

export const finalFS = `${NOISE}in vec2 uv;out vec4 o;uniform sampler2D uSrc,uBloom;uniform float uTime,uFade,uFlash,uBloomGain,uCool;uniform vec2 uShake;
// AgX, after Troy Sobotka; fit by Benjamin Wrensch
vec3 agx(vec3 v){const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
 const mat3 B=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
 v=A*max(v,1e-10);v=clamp((log2(v)+12.47393)/16.5,0.,1.);vec3 x=v*v,y=x*x;v=15.5*y*x-40.14*y*v+31.96*y-6.868*x*v+.4298*x+.1191*v-.00232;
 float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(1.32));v=l+(v-l)*1.22;return clamp(B*v,0.,1.);}
void main(){vec2 p=uv+uShake;vec3 c=texture(uSrc,p).rgb;c=mix(c,texture(uBloom,p).rgb,uBloomGain);
 float l=dot(c,vec3(.2,.7,.1));c=mix(c,vec3(l)*vec3(.74,.93,1.25),uCool*.45*smoothstep(.5,.02,l)); // night vision loses its colour
 c*=mix(vec3(1.05,1.,.92),vec3(1),uCool);vec2 q=uv-.5;c*=1.-dot(q,q)*.62;c*=1.+uFlash*vec3(7.,5.,3.);c=agx(c)*uFade;
 c+=(hash(gl_FragCoord.xy+fract(uTime)*61.)-.5)*(1.6/255.+.006*(1.-c));o=vec4(c,1);}`;
