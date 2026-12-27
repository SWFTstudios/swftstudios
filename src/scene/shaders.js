// Shared GLSL: the sky, and the water that reflects it.
// uDay is 0 at night on the Hudson and 1 on open ocean.

export const WAVES = [ // direction x, z, length, height, speed
  [0.86, 0.5, 5.2, 0.085, 1.5], [-0.42, 0.91, 3.1, 0.055, 1.9], [0.12, 0.99, 7.8, 0.1, 1.2], [-0.93, 0.36, 2.0, 0.03, 2.3], [0.55, -0.83, 1.35, 0.018, 2.8]
];

// The same waves on the CPU, so things float where the water really is
export function waveAt(x, z, t, chop) {
  let h = 0, dx = 0, dz = 0;
  for (const [a, b, len, amp, sp] of WAVES) {
    const k = 6.2832 / len, ph = (a * x + b * z) * k + t * sp;
    h += amp * Math.sin(ph); dx += amp * k * a * Math.cos(ph); dz += amp * k * b * Math.cos(ph);
  }
  return [h * chop, dx * chop, dz * chop];
}
const waveGLSL = WAVES.map(([a, b, l, h, s]) => {
  const k = (6.2832 / l).toFixed(4);
  return `ph=dot(p,vec2(${a.toFixed(3)},${b.toFixed(3)}))*${k}+uTime*${s.toFixed(2)}; r.x+=${h.toFixed(4)}*sin(ph); r.yz+=${h.toFixed(4)}*${k}*vec2(${a.toFixed(3)},${b.toFixed(3)})*cos(ph);`;
}).join("\n");

export const NOISE = `
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float v=0.,a=.5; for(int i=0;i<4;i++){ v+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return v; }
`;

export const SKY = `
uniform float uDay, uTime;
const vec3 SUN=vec3(.42,.33,-.845);
const vec3 MOON=vec3(-.30,.36,-.884);
vec3 sky(vec3 d, float clouds){
  float h=max(d.y,0.);
  // Night: a dark river sky with the city's glow on the horizon
  vec3 n=mix(vec3(.050,.066,.105),vec3(.004,.007,.016),pow(h,.42));
  n+=vec3(.20,.105,.060)*exp(-h*11.)*exp(-pow((d.x-.08)*1.7,2.))*.75;
  float m=max(dot(d,normalize(MOON)),0.);
  n+=vec3(.50,.60,.80)*(smoothstep(.99955,.9998,m)*1.6+pow(m,420.)*.35+pow(m,14.)*.045);
  if(clouds>0.){ vec2 s=vec2(atan(d.x,-d.z)*sqrt(1.-h*h),asin(h))*62.; float st=hash(floor(s)+7.); vec2 f=fract(s)-.5;
    n+=step(.975,st)*smoothstep(.055,.0,length(f+(st-.985)*20.))*smoothstep(.06,.4,h)*(st-.975)*40.*(.6+.4*sin(uTime*2.+st*900.)); }
  // Day: clear, with a warm sun low on the right
  vec3 y=mix(vec3(.36,.66,.92),vec3(.020,.145,.52),pow(h,.42));
  float s=max(dot(d,normalize(SUN)),0.);
  y+=vec3(1.,.86,.62)*(pow(s,900.)*9.+pow(s,60.)*.30+pow(s,7.)*.06);
  if(clouds>0. && d.y>.0){ vec2 q=d.xz/(d.y+.16); float c=smoothstep(.50,.86,fbm(q*vec2(.8,1.5)+vec2(uTime*.012,3.)));
    y=mix(y,vec3(.92,.95,.98),c*.55*smoothstep(.015,.16,d.y)); }
  return mix(n,y,uDay);
}`;

export const domeVert = `varying vec3 vD; void main(){ vD=(modelMatrix*vec4(position,1.)).xyz-cameraPosition; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export const domeFrag = `precision highp float; varying vec3 vD; ${NOISE}${SKY}
void main(){ vec3 d=normalize(vD); gl_FragColor=vec4(sky(vec3(d.x,abs(d.y),d.z),1.),1.); }`;

const waveFn = `vec3 waves(vec2 p){ vec3 r=vec3(0.); float ph; ${waveGLSL} return r; }`;

export const waterVert = `
uniform float uTime,uChop; uniform mat4 uMirror; varying vec3 vW; varying vec4 vM; varying float vH;
${waveFn}
void main(){
  vec4 w=modelMatrix*vec4(position,1.);
  float far=smoothstep(60.,16.,length(w.xz-cameraPosition.xz));
  vec3 q=waves(w.xz)*uChop; vH=q.x; w.y+=q.x*far;
  vW=w.xyz; vM=uMirror*vec4(w.x,0.,w.z,1.);
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
export const waterFrag = `
precision highp float;
uniform float uChop,uWake,uRefl; uniform sampler2D tMirror; varying vec3 vW; varying vec4 vM; varying float vH;
${NOISE}${SKY}${waveFn}
void main(){
  vec3 v=cameraPosition-vW; float dist=length(v); v/=dist;
  vec2 g=waves(vW.xz).yz*uChop;
  // Small ripples ride on the big waves and fade with distance, so the far water never shimmers
  float near=exp(-dist*.055), amt=(.20+.62*min(uChop,1.2));
  vec2 p=vW.xz; float e=.05; vec2 a=p*1.55+vec2(uTime*.32,uTime*.24), b=p*3.9-vec2(uTime*.42,-uTime*.30);
  float n0=noise(a)+.45*noise(b), nx=noise(a+vec2(e*1.55,0.))+.45*noise(b+vec2(e*3.9,0.)), nz=noise(a+vec2(0.,e*1.55))+.45*noise(b+vec2(0.,e*3.9));
  g+=vec2(nx-n0,nz-n0)/e*.21*amt*near;
  vec2 c=p*9.+uTime*vec2(.7,-.5); g+=(vec2(noise(c),noise(c+17.))-.5)*.20*amt*near;
  // The wake: a wave leaving the line where the blade went in
  if(uWake>=0.){ float l=abs(vW.z+vW.x*.12-.2), front=uWake*3.4; float env=exp(-pow((l-front)*1.5,2.))*exp(-uWake*1.1);
    g.y+=sin((l-front)*7.)*env*1.25*sign(vW.z+vW.x*.12-.2); }
  vec3 N=normalize(vec3(-g.x,1.,-g.y));
  float f=.02+.98*pow(1.-max(dot(N,v),0.),5.);
  vec3 r=reflect(-v,N); r.y=abs(r.y);
  vec3 refl=sky(normalize(r),0.);
  vec2 muv=vM.xy/vM.w+N.xz*vec2(.085,.13)*clamp(6./dist,.12,1.);
  vec4 m=texture2D(tMirror,clamp(muv,.002,.998)); refl=mix(refl,m.rgb,m.a*uRefl);
  // Body color: ink at night, open blue with light coming through the crests by day
  vec3 deep=mix(vec3(.004,.010,.018),vec3(.004,.085,.29),uDay), shallow=mix(vec3(.010,.030,.045),vec3(.01,.33,.56),uDay);
  float lift=clamp(vH*3.2+.38+(g.x+g.y)*.28,0.,1.);
  vec3 body=mix(deep,shallow,lift*lift);
  vec3 col=mix(body,refl,f);
  vec3 L=normalize(mix(MOON,SUN,uDay)); vec3 H=normalize(L+v);
  float sp=pow(max(dot(N,H),0.),mix(240.,420.,uDay)); col+=mix(vec3(.42,.52,.70)*.30,vec3(1.,.90,.72)*5.,uDay)*sp;
  if(uDay>.5) col+=vec3(.85,.93,1.)*smoothstep(.16,.30,vH)*smoothstep(.52,.75,noise(p*5.+uTime*.3))*.35*near;
  float fog=1.-exp(-pow(dist*.016,2.)); col=mix(col,sky(normalize(vec3(-v.x,.004,-v.z)),0.),fog);
  gl_FragColor=vec4(col,1.);
}`;

export const cityVert = `varying vec3 vP,vN; void main(){ vP=position; vN=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export const cityFrag = `precision highp float; varying vec3 vP,vN; uniform float uTime; ${NOISE}
void main(){
  vec2 q=vec2(abs(vN.x)>.6?vP.z:vP.x,vP.y); vec2 g=q*vec2(5.2,4.2), id=floor(g), f=fract(g);
  // Every building keeps its own hours, and whole floors stay lit together
  float b=hash(vec2(floor(vP.x*.62),3.)), fl=hash(vec2(id.y,b*91.)), on=step(mix(.52,.95,b)-step(.88,fl)*.32,hash(id+floor(vP.x*.7)*13.)), w=smoothstep(.10,.2,f.x)*smoothstep(.9,.8,f.x)*smoothstep(.2,.3,f.y)*smoothstep(.85,.75,f.y);
  vec3 warm=mix(vec3(1.,.62,.28),vec3(.72,.84,1.),step(.72,hash(id*1.7+3.)));
  vec3 c=mix(vec3(.030,.036,.058),vec3(.012,.016,.028),clamp(vP.y*.08,0.,1.));
  if(abs(vN.y)<.5) c+=warm*on*w*(.12+.95*pow(hash(id+9.),2.2));
  else c*=.6;
  // Glass faces hold a little of the sky, and the river air softens the feet
  c+=vec3(.020,.026,.044)*step(.55,b)*smoothstep(0.,14.,vP.y)*(1.-w*.4);
  c=mix(c,vec3(.105,.078,.082),.55*exp(-max(vP.y,0.)*.30));
  if(vP.y>19.) c=vec3(1.,.12,.05)*(1.4+sin(uTime*2.4));
  gl_FragColor=vec4(c,1.);
}`;

export const sprayVert = `attribute vec4 aSeed; uniform float uWake,uPx; varying float vA;
void main(){
  float t=uWake-aSeed.w*.22; float x=(aSeed.x-.5)*13.;
  vec3 v=vec3((aSeed.y-.3)*2.2,1.4+aSeed.z*4.2,(fract(aSeed.x*37.)-.5)*3.4);
  vec3 p=vec3(x,0.,-.2-x*.12)+v*t+vec3(0.,-4.9*t*t,0.);
  vA=(uWake<0.||t<0.||p.y<-.1)?0.:clamp(1.3-t,0.,1.);
  vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=vA>0.?uPx*(.010+.045*aSeed.z*fract(aSeed.y*13.))/-m.z:0.;
}`;
export const sprayFrag = `precision highp float; varying float vA; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.12,d)*vA; if(a<.01)discard; gl_FragColor=vec4(vec3(.92,.97,1.)*1.15*a,a); }`;

export const quadVert = `varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;

// Final picture. During the cut the night is a still, cut along the blade's line;
// each half is sampled across the time the shutter is open, so it blurs like film.
export const finalFrag = `precision highp float; varying vec2 vUv;
uniform sampler2D tMain,tNight,tBlade; uniform vec2 uRes; uniform float uOpen,uOpen0,uBlade,uTime,uSplit,uShade;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec4 halfAt(vec2 uv,float o){
  // The line runs from 68% down at the left edge to 32% down at the right
  float asp=uRes.x/uRes.y; vec4 best=vec4(0.);
  for(int s=0;s<2;s++){
    float k=s==0?1.:-1.; vec2 off=vec2(-.09*k,.80*k)*o; float a=.087*o;
    vec2 q=(uv-.5-off)*vec2(asp,1.); q=mat2(cos(a),-sin(a),sin(a),cos(a))*q; q=q/vec2(asp,1.)+.5;
    float side=(q.y-mix(.32,.68,q.x))*k;
    if(side>0.&&q.x>-.02&&q.x<1.02&&q.y>-.02&&q.y<1.02){ vec3 c=texture2D(tNight,clamp(q,0.,1.)).rgb; c+=vec3(.55,.75,1.)*exp(-side*170.)*smoothstep(0.,.05,o)*.9; best=vec4(c,1.); }
  }
  return best;
}
void main(){
  vec3 c=texture2D(tMain,vUv).rgb;
  if(uSplit>.5){ vec4 s=vec4(0.); float j=hash(gl_FragCoord.xy+uTime);
    for(int i=0;i<TAPS;i++){ float o=mix(uOpen0,uOpen,(float(i)+j)/float(TAPS)); s+=halfAt(vUv,o); }
    s/=float(TAPS); c=mix(c,s.rgb/max(s.a,.001),s.a); }
  if(uBlade>.5){ vec4 b=texture2D(tBlade,vUv); c=c*(1.-b.a)+b.rgb; }
  vec2 q=vUv-.5; c*=1.-dot(q,q)*.42;
  float left=uShade*smoothstep(.60,.05,vUv.x), top=(1.-uShade)*smoothstep(.45,.75,vUv.y);
  c=mix(c,c*vec3(.30,.38,.55),max(left,top)*.85);  // quiet water behind the words
  c=aces(c*1.05); c=pow(c,vec3(1./2.2));
  c+=(hash(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.022;
  gl_FragColor=vec4(c,1.);
}`;
