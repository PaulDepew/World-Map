// The land, the sea and the table they rest on.
import * as THREE from '../vendor/three.js';
import { WORLD, SUN, U, GLSL, patch, heightAt } from './core.js';

const CHUNK = 16;

function grid(n) {
  const g = new THREE.PlaneGeometry(CHUNK, CHUNK, n, n);
  g.rotateX(-Math.PI / 2);
  g.translate(CHUNK / 2, 0, CHUNK / 2);
  // A skirt hides the seams where two levels of detail meet.
  const p = [...g.attributes.position.array];
  const ix = [...g.index.array];
  const row = n + 1;
  const edge = [];
  for (let i = 0; i < n; i++)
    edge.push([i, i + 1], [n * row + i + 1, n * row + i], [(i + 1) * row, i * row], [i * row + n, (i + 1) * row + n]);
  for (const [a, b] of edge) {
    const k = p.length / 3;
    p.push(p[a * 3], -1, p[a * 3 + 2], p[b * 3], -1, p[b * 3 + 2]);
    ix.push(a, k, b, b, k, k + 1, a, b, k, b, k + 1, k);
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  o.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      new Float32Array(p.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  o.setIndex(ix);
  return o;
}

export const TOWNS = { value: Array.from({ length: 5 }, () => new THREE.Vector3(-99, -99, 1)) };
// The whole of the ground, mixed from some fifty readings of its maps. Too dear to do for every dot of every picture, so it is done once, onto a sheet.
const PAINT = /* glsl */ `
      vec2 uv=vP/WS; vec2 e=vec2(1.)/vec2(2048.,1048.); float cs=WS.x/2048.;
      float h=rawH(vP), hx=rawH(vP+vec2(cs,0.))-rawH(vP-vec2(cs,0.)), hz=rawH(vP+vec2(0.,cs))-rawH(vP-vec2(0.,cs));
      vec4 n1=texture2D(tNoise,vP*.05), n2=texture2D(tNoise,vP*.21), n3=texture2D(tNoise,vP*.83), n4=texture2D(tNoise,vP*2.6);
      vec3 N=normalize(vec3(-hx,2.*cs,-hz)); float slope=1.-N.y;
      vec4 lt=texture2D(tLight,uv); ao=lt.g; sun=lt.r; vec4 mk=texture2D(tMask,uv), gd=texture2D(tGround,uv), cst=texture2D(tCoast,uv); float forest=lt.b, rocky=cst.b, marsh=cst.g;
      float snow=mk.g, ash=mk.r, glass=mk.b; float worn=smoothstep(.34,.60,gd.r+(n3.r-.5)*.52+(n4.g-.5)*.30), farm;
      // Close textures, blended with a larger copy of themselves so that nothing repeats
      vec3 tg=tile(vP*.40,0.), tg2=tile(vP.yx*.093+.37,0.), tl=tile(vP*.52,3.), ts=tile(vP*.36+n1.rg*.3,2.), tc=tile(vP*1.15,8.), td=tile(vP*.6,6.);
      vec3 W=pow(abs(N),vec3(5.)); W/=W.x+W.y+W.z; vec3 rx=tile(vec2(vP.y,-h)*.27,1.), ry=tile(vP*.27,1.), rz=tile(vec2(vP.x,-h)*.27,1.), rb=tile(vec2(vP.x+vP.y,-h*1.3)*.071,1.);
      float rl=rx.r*W.x+ry.r*W.y+rz.r*W.z; vec3 rn=vec3(0.,rx.z,rx.y)*W.x+vec3(ry.y,0.,ry.z)*W.y+vec3(rz.y,rz.z,0.)*W.z;
      vec3 m=texture2D(tMacro,uv+(n1.rg-.5)*.010).rgb; float lum=dot(m,vec3(.3,.59,.11));
      // One family of greens and ochres; the old map only leans it one way or the other
      float dry=smoothstep(-.03,.09,m.r-m.g*.96), lush=smoothstep(.10,.26,m.g-m.r);
      vec3 grass=mix(mix(vec3(.118,.122,.058),vec3(.205,.172,.088),dry),vec3(.080,.112,.056),lush*.75)*mix(.80,1.22,smoothstep(.2,.7,lum));
      float gl=tg.r*.62+tg2.r*.55; grass*=.42+1.02*gl; grass=mix(grass,grass*vec3(.80,.90,.72),smoothstep(.40,.75,n1.g)*.7); grass=mix(grass,vec3(.140,.105,.066)*(.5+td.r),smoothstep(.60,.82,n2.r+n1.r*.25-.1)*.45);
      vec2 dn=tg.yz*.55+tg2.yz*.35;
      // Farmland: strips under the plough, each at its own angle
      vec2 fc=vP*.72+(n1.rg-.5)*.7; vec2 fi=floor(fc); float fr=fract(sin(dot(fi,vec2(12.98,78.23)))*43758.5); farm=step(.40+fr*.28,texture2D(tGround,((fi+.5-(n1.rg-.5)*.7)/.72)/WS).g);  // a field is either worked or it is not
      vec2 fl=fract(fc)-.5; float an=fr*3.1; float rows=sin((vP.x*cos(an)+vP.y*sin(an))*38.)*.5+.5; float hedge=smoothstep(.40,.47,max(abs(fl.x),abs(fl.y))+(n4.r-.5)*.05);
      vec3 crop=fr<.26?vec3(.255,.198,.085):fr<.44?vec3(.120,.132,.054):fr<.58?vec3(.200,.178,.092):fr<.70?vec3(.092,.116,.050):fr<.80?vec3(.265,.235,.080):fr<.90?vec3(.150,.150,.070):vec3(.122,.090,.058); crop=crop*(.62+.55*rows*.5+.4*gl); crop=mix(crop,vec3(.055,.070,.034),hedge); grass=mix(grass,crop,farm*.9); dn+=vec2(cos(an),sin(an))*(rows-.5)*farm*.5;
      // Wild roses in the grass of the Scarlet Fields
      float field=exp(-pow(length((vP-vec2(97.,94.))/vec2(38.,12.)),4.)); grass=mix(grass,vec3(.215,.045,.040)*(.5+gl),field*(1.-farm)*smoothstep(.55,.68,n2.g*.42+n4.r*.30+n3.r*.34)*.62);
      grass=mix(grass,mix(vec3(.060,.056,.034),vec3(.115,.090,.052),tl.r)*(.65+.6*tl.r),smoothstep(.10,.6,forest)*(1.-farm*.95)*.82); dn=mix(dn,tl.yz*.8,smoothstep(.1,.6,forest)*.8);
      // Lavender and heather on the high moor of the Breakwaters: planted rows here, wild drifts there
      float moor=smoothstep(.12,.55,gd.b+(n2.r-.5)*.4), dw=sin(vP.x*.85+sin(vP.y*.62)*1.5)*sin(vP.y*.95+sin(vP.x*.55)*1.7), drift=smoothstep(-.02,.30,dw+(n2.g-.5)*.8); vec2 mp=vec2(vP.x+sin(vP.y*.9)*.35,vP.y+sin(vP.x*.8)*.35)*.40, mq=floor(mp), mf=abs(fract(mp)-.5); float ma=mod(mq.x*3.+mq.y*7.,5.)*.628, mr=sin((vP.x*cos(ma)+vP.y*sin(ma))*20.), planted=moor*smoothstep(-.12,-.22,dw)*smoothstep(.465,.44,max(mf.x,mf.y));
      vec3 bloom_=mix(vec3(.120,.086,.165),vec3(.150,.100,.175),n3.r)*(.45+gl); grass=mix(grass,mix(grass*.92,bloom_,drift*.62),moor); grass=mix(grass,mix(vec3(.074,.066,.042)*(.6+gl),vec3(.085,.078,.090)*(.6+gl),smoothstep(-.3,.6,mr)),planted*.85); dn+=vec2(cos(ma),sin(ma))*mr*planted*.45;
      grass=mix(grass,vec3(.062,.070,.044)*(.6+.8*gl),marsh*.8);
      // T'Arhriel: the old burn still shows through the grass, faintly
      vec2 tv=vP-vec2(75.90,61.50); float ta=atan(tv.y,tv.x+1e-5), scorch=(1.-smoothstep(.5,2.1,length(tv)+(n2.r-.5)*1.6+sin(ta*7.+n1.g*9.)*.25))*.42; vec3 burn=mix(vec3(.030,.028,.034),vec3(.125,.116,.112),n3.r*.6+gl*.4)*(.50+.50*smoothstep(.6,2.8,length(tv))); grass=mix(grass,burn,scorch);
      // Rock
      vec4 bed=texture2D(tNoise,vec2((vP.x+vP.y)*.018,h*1.15)); float red=smoothstep(.03,.14,m.r-m.g); vec3 rock=mix(vec3(.105,.098,.090),vec3(.300,.280,.255),smoothstep(.15,.80,rl*.65+rb.r*.45)); rock*=mix(1.,.62+.80*smoothstep(.3,.7,bed.b),smoothstep(.22,.5,slope)*(.35+.65*max(gd.b,rocky*.7))); rock=mix(rock,rock*vec3(1.22,.90,.74),red*.85); rock=mix(rock,vec3(.060,.056,.068)*(.5+1.3*rl),ash*.9);
      float rk=smoothstep(.085,.235,slope+(n2.r-.5)*.11+(rl-.45)*.14+smoothstep(3.2,6.2,h)*.09); c=mix(grass,rock,rk); vec3 dN=mix(vec3(dn.x,0.,dn.y),rn*1.25,rk);
      // Snow settles on what faces up
      float sn=clamp(snow*1.1+smoothstep(4.3,6.6,h+(n2.r-.5)*1.5)*(1.-ash*.9)*(1.-red*.45),0.,1.); sn=smoothstep(.34,.60,sn*(1.18-slope*1.9)+(n2.g-.5)*.36+(rl-.45)*.22*rk+(n3.a-.5)*.10); c=mix(c,vec3(.50,.535,.575)*(.86+.20*n2.b),sn); dN=mix(dN,vec3(ts.y,0.,ts.z)*.22,sn);
      // The Sea of Glass: wind-combed sand with fused, mirrored pans
      vec3 sand=mix(vec3(.275,.210,.135),vec3(.420,.335,.225),ts.r); pan=smoothstep(.55,.63,n1.g*.7+n2.r*.35)*glass; vec3 des=mix(sand,vec3(.085,.125,.138),pan*.8); float gs=glass*(1.-rk)*(1.-sn)*.94; c=mix(c,des,gs); dN=mix(dN,vec3(ts.y,0.,ts.z)*(.75-.6*pan),gs);
      // Where people have walked
      vec3 dirt=mix(vec3(.130,.102,.072),vec3(.225,.185,.138),td.r); float pave=0.; for(int i=0;i<5;i++) pave=max(pave,1.-smoothstep(uTowns[i].z*.30,uTowns[i].z*.72,length(vP-uTowns[i].xy)+(n2.r-.5)*2.4));
      dirt=mix(dirt,mix(vec3(.090,.082,.072),vec3(.245,.228,.200),tc.r),pave); float wo=worn*(1.-sn*.7)*(1.-rk*.6); c=mix(c,dirt,wo*.9); dN=mix(dN,mix(vec3(td.y,0.,td.z)*.4,vec3(tc.y,0.,tc.z)*.9,pave),wo*.9);
      // The shore: swept sand in the lee, broken rock where the swell lands
      float lee=1.-smoothstep(.34,.62,rocky+(n2.r-.5)*.22), hb=h+(n2.g-.5)*.07; float inl=smoothstep(.5,1.7,(cst.r*2.-1.)*abs(cst.r*2.-1.)*26.24); float beach=lee*(1.-smoothstep(.10,.24,hb))*(1.-marsh)*(1.-inl); float bank=inl*(1.-smoothstep(.02,.085,hb))*(1.-marsh); c=mix(c,mix(dirt*.62,c*.7,.35),bank*.85); float bars=inl*smoothstep(.30,.85,1.-abs(rocky-.5)*2.)*(1.-smoothstep(.07,.19,hb))*(1.-marsh); c=mix(c,mix(sand*.62,vec3(.215,.200,.178)*(.45+1.1*tc.r),.6)*mix(.6,1.,smoothstep(.0,.05,h)),bars); dN=mix(dN,vec3(tc.y,0.,tc.z)*.8,bars); vec3 bs=mix(sand*vec3(1.06,1.06,1.08),vec3(.46,.47,.47),snow*.8); bs*=mix(.52,1.,smoothstep(.0,.055,h)); c=mix(c,bs,beach); dN=mix(dN,vec3(ts.y,0.,ts.z)*.6,beach);
      float crag=(1.-lee)*(1.-smoothstep(.16,.52,hb-slope*.4)); vec3 cr=rock*mix(.42,1.,smoothstep(.02,.16,h)); cr=mix(cr,vec3(.050,.056,.034),smoothstep(.10,.02,h)*.5); c=mix(c,mix(cr,cr*(.6+.8*tc.r),.5*W.y),crag); dN=mix(dN,rn*1.3,crag);
      // Fire in the mountain above Tsisaqua
      float vd=length(vP-vec2(${((2002 * 1.30396) / 10).toFixed(1)},${((372 * 1.30396) / 10).toFixed(1)}));
      lava=(1.-smoothstep(.35,.75,vd))+smoothstep(.60,.72,n2.r)*smoothstep(3.6,.8,vd)*.8;
      float close=1.-smoothstep(70.,200.,uFocus.z)*.6; N=normalize(N+dN*.95*close); gN=N; lum=dot(c,vec3(.3,.59,.11)); c=mix(c,lum*vec3(1.06,1.,.90),.14);
`;
// Reading the sheet back, with a little grain close to.
const sheet = { tSheet: { value: null }, tSheetN: { value: null }, uGrain: { value: 1 } };
const SHEET = /* glsl */ `
      vec2 uv=vP/WS; vec4 sh=texture2D(tSheet,uv), sn_=texture2D(tSheetN,uv), lt=texture2D(tLight,uv); c=sh.rgb*sh.rgb; lava=sh.a*2.; sun=lt.r; ao=lt.g; vec3 N; N.xz=sn_.xy*2.-1.; N.y=sqrt(max(.02,1.-dot(N.xz,N.xz)));
      if(uGrain>.01){ float st=smoothstep(.86,.70,N.y); vec3 g1=tile(vP*.40,0.), g2=tile(vP*.27,1.); float g=mix(g1.r,g2.r,st); c*=mix(1.,.55+.95*g,uGrain); N=normalize(N+mix(vec3(g1.y,0.,g1.z)*.5,vec3(g2.y,0.,g2.z)*.8,st)*uGrain); } gN=N;`;
/** Paints the ground once. `size` is how wide the sheet is. */
export function paintGround(renderer, size) {
  const h = Math.round((size * WORLD.d) / WORLD.w);
  const t = new THREE.WebGLRenderTarget(size, h, {
    count: 2,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    anisotropy: 4,
  });
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      uniforms: { ...U, uTowns: TOWNS },
      vertexShader: `out vec2 vP; void main(){ vP=(position.xy*.5+.5)*vec2(${WORLD.w.toFixed(1)},${WORLD.d.toFixed(1)}); gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `${GLSL} in vec2 vP; layout(location=0) out vec4 oC; layout(location=1) out vec4 oN; uniform vec3 uTowns[5]; void main(){ vec3 c,gN; float pan=0.,sun,ao,lava;\n${PAINT}\n oC=vec4(sqrt(max(c,0.)),clamp(lava*.5,0.,1.)); oN=vec4(gN.xz*.5+.5,0.,1.); }`,
    }),
  );
  const scene = new THREE.Scene();
  const cam = new THREE.Camera();
  quad.frustumCulled = false;
  scene.add(quad);
  const f = U.uFocus.value.z;
  U.uFocus.value.z = 40;
  const auto = renderer.autoClear;
  renderer.autoClear = false;
  renderer.setRenderTarget(t);
  t.scissorTest = true;
  const rows = 8;
  for (let i = 0; i < rows; i++) {
    const a = Math.floor((h * i) / rows);
    const b = Math.floor((h * (i + 1)) / rows);
    t.scissor.set(0, a, size, b - a);
    renderer.setRenderTarget(t);
    renderer.render(scene, cam);
  }
  t.scissorTest = false;
  renderer.setRenderTarget(null);
  renderer.autoClear = auto;
  U.uFocus.value.z = f;
  sheet.tSheet.value = t.textures[0];
  sheet.tSheetN.value = t.textures[1];
  quad.material.dispose();
  return t;
}
const landMaterial = (near) =>
  patch(new THREE.MeshLambertMaterial(), (s) => {
    Object.assign(s.uniforms, sheet);
    s.uniforms.uTowns = TOWNS;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vP; varying float vR,vH;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
      vec3 transformed=position; vP=(modelMatrix*vec4(position,1.)).xz; vR=reveal(vP);
      vH=rawH(vP); transformed.y=ground(vP,vR)+(position.y<-.5?-.5:0.);`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vP; varying float vR,vH; vec3 gBaked; vec3 gN; uniform vec3 uTowns[5]; uniform sampler2D tSheet,tSheetN; uniform float uGrain;',
      )
      .replace(
        '#include <color_fragment>',
        `vec3 c; float pan=0.,sun,ao,lava; float R=reveal(vP);
${near ? PAINT : SHEET}
      gBaked=vec3(sun*cloudShade(vP),ao,lava); diffuseColor.rgb=c;`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal=normalize((viewMatrix*vec4(gN,0.)).xyz); vec3 nonPerturbedNormal=normal;',
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
      reflectedLight.directDiffuse*=gBaked.x; reflectedLight.indirectDiffuse*=mix(.35,1.,gBaked.y); reflectedLight.directDiffuse*=mix(.7,1.,gBaked.y);
      vec3 V=normalize(cameraPosition-vec3(vP.x,vH,vP.y)); vec3 Hh=normalize(V+vec3(${SUN.x.toFixed(3)},${SUN.y.toFixed(3)},${SUN.z.toFixed(3)}));
      reflectedLight.directDiffuse+=vec3(1.,.85,.6)*pow(max(dot(gN,Hh),0.),90.)*pan*1.2*gBaked.x*(1.-uNight*.7);
      totalEmissiveRadiance+=vec3(3.2,.62,.08)*gBaked.z*(.75+.25*sin(uTime*1.7+vP.x*3.));`,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
      outgoingLight=edgeSmoke(outgoingLight,lampParch(parchment(vP)),R,vP);
      #include <opaque_fragment>`,
      );
  });

export function makeLand(scene) {
  const levels = [grid(96), grid(40), grid(20), grid(10)];
  const fine = landMaterial(true);
  const mat = landMaterial(false);
  const chunks = [];
  const group = new THREE.Group();
  for (let z = 0; z < WORLD.d; z += CHUNK)
    for (let x = 0; x < WORLD.w; x += CHUNK) {
      const m = new THREE.Mesh(levels[3], mat);
      m.position.set(x, 0, z);
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      m.updateMatrixWorld();
      m.userData.box = new THREE.Box3(new THREE.Vector3(x, -2, z), new THREE.Vector3(x + CHUNK, 14, z + CHUNK));
      chunks.push(m);
      group.add(m);
    }
  scene.add(group);
  const f = new THREE.Frustum();
  const pv = new THREE.Matrix4();
  return (camera, dist, tier) => {
    sheet.uGrain.value = 1 - THREE.MathUtils.smoothstep(dist, 30, 90);
    f.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const m of chunks) {
      m.visible = f.intersectsBox(m.userData.box);
      if (!m.visible) continue;
      const d = m.userData.box.distanceToPoint(camera.position);
      const k = [0.5, 0.8, 1][tier];
      m.geometry = levels[d < 24 * k ? 0 : d < 75 * k ? 1 : d < 170 * k ? 2 : 3];
      m.material = tier > 1 && d < 26 ? fine : mat;
    }
  };
}

const MAELSTROM = [309.3, 11.6];

export function makeSea(scene) {
  const g = new THREE.PlaneGeometry(WORLD.w, WORLD.d, 150, 76);
  g.rotateX(-Math.PI / 2);
  g.translate(WORLD.w / 2, 0, WORLD.d / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uSun: { value: SUN } },
    vertexShader: `${GLSL} varying vec3 vW; varying float vM; void main(){vec3 p=position; float r=reveal(p.xz); vM=length(p.xz-vec2(${MAELSTROM}));
      p.y-=1.45*pow(clamp(1.-vM/7.,0.,1.),1.7)*r; vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: /* glsl */ `${GLSL} uniform vec3 uSun; varying vec3 vW; varying float vM;
    void main(){ vec2 p=vW.xz; float R=reveal(p); vec3 parch=lampParch(parchment(p));
      if(R<.004){gl_FragColor=vec4(parch,1.);return;}
      vec4 cst=texture2D(tCoast,p/WS); float c=cst.r*2.-1.; float sd=c*c*sign(c)*26.24; float rocky=cst.b; float h=rawH(p); float dep=max(-h*2.8,0.)+max(-sd-1.5,0.)*.55;
      float t=uTime; vec4 a=texture2D(tNoise,p*.045+vec2(t*.006,t*.003)), b=texture2D(tNoise,mat2(.92,-.39,.39,.92)*p*.117-vec2(t*.011,-t*.006)), d=texture2D(tNoise,mat2(.80,.60,-.60,.80)*p*.37+vec2(-t*.02,t*.026)), f=texture2D(tNoise,mat2(.55,-.835,.835,.55)*p*1.13+vec2(t*.05,t*.03));
      vec3 col=mix(mix(vec3(.105,.150,.135),vec3(.044,.082,.088),rocky),vec3(.020,.056,.076),smoothstep(.1,3.2,dep+(a.r-.5)*1.4)); col=mix(col,vec3(.008,.021,.034),smoothstep(2.,15.,dep+(a.g-.5)*9.));
      col*=mix(.84+.30*b.b,.98,smoothstep(55.,190.,uFocus.z)*.8); col=mix(col,col*vec3(.86,1.08,1.06),smoothstep(.55,.8,a.g)*.4);
      float north=smoothstep(26.,4.,p.y); col=mix(col,vec3(.10,.17,.21),north*.35);
      // Maelstrom: the sea folding into itself
      float g=smoothstep(10.,1.,vM); vec2 q=p-vec2(${MAELSTROM}); float an=atan(q.y,q.x); float arm=sin(an*3.+log(vM+.4)*7.-t*1.1+d.r*2.2);
      col=mix(col,vec3(.006,.016,.03),smoothstep(3.6,.3,vM)); 
      vec3 N=normalize(vec3((b.r-.5)*.55+(d.r-.5)*.62+(f.r-.5)*.3,1.,(b.g-.5)*.55+(d.g-.5)*.62+(f.g-.5)*.3)); N=normalize(N+vec3(q.x,0.,q.y)*g*.06);
      float far=smoothstep(55.,190.,uFocus.z); N=normalize(mix(N,vec3(0.,1.,0.),far*.82));
      vec3 V=normalize(cameraPosition-vW); float fr=pow(clamp(1.-dot(N,V),0.,1.),4.); float sh=cloudShade(p)*texture2D(tLight,p/WS).r;
      vec3 sky=mix(mix(vec3(.30,.36,.41),vec3(.62,.34,.22),uDusk),vec3(.025,.045,.10),uNight); 
      float key=mix(1.,.30,uNight); vec3 sunc=mix(mix(vec3(1.,.93,.8),vec3(1.,.55,.28),uDusk),vec3(.45,.58,.95),uNight);
      vec3 lit=col*(.5+.75*max(dot(N,uSun),0.)*sh)*mix(1.,.36,uNight)*mix(vec3(1.),vec3(1.1,.82,.72),uDusk)+sky*fr*.55;
      float sp=clamp(dot(reflect(-uSun,N),V),1e-4,1.); lit+=sunc*(pow(sp,46.)*.30+pow(sp,340.)*2.2)*sh*key;
      // Surf crawling up the beaches
      float sea=smoothstep(-.4,-1.2,sd)*1.; float w=dep*mix(4.2,7.5,rocky)-t*mix(.62,1.1,rocky)+(b.r-.5)*4.; float surf=smoothstep(.74,1.,sin(w))*smoothstep(mix(1.9,.9,rocky),.12,dep)*smoothstep(.36,.62,d.r+f.a*.3)*mix(.75,1.,rocky)*step(sd,.6);
      surf+=smoothstep(mix(.10,.42,rocky),.02,dep)*mix(.45,.95,rocky)*smoothstep(.34,.62,f.r*.7+d.g*.45+sin(t*.9+a.r*9.)*.07*rocky)*mix(.35,1.,step(sd,.6));
      surf+=smoothstep(.45,.95,arm)*g*smoothstep(.35,.6,d.g+.12)*smoothstep(.2,1.4,vM)*.8; surf+=smoothstep(.60,.95,d.r*.5+b.g*.55)*.07;
      lit=mix(lit,vec3(.80,.86,.86)*mix(vec3(1.),vec3(.28,.36,.55),uNight)*mix(vec3(1.),vec3(1.1,.8,.66),uDusk),clamp(surf,0.,1.)*.60);
      gl_FragColor=vec4(edgeSmoke(lit,parch,R,p),1.); }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  scene.add(m);
  return m;
}

/** Hirdwell's lake, high in the mountains: still, very blue, and with something moving in it that is not a reflection. */
export const LAKE = { x: 112.95, z: 36.45, rx: 1.22, rz: 0.96, y: 4.98 };
export function makeLake(scene) {
  const { x, z, rx, rz, y } = LAKE;
  const g = new THREE.CircleGeometry(1, 40);
  g.rotateX(-Math.PI / 2);
  g.scale(rx * 1.22, 1, rz * 1.22);
  g.translate(x, 0, z);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uSun: { value: SUN } },
    vertexShader: `${GLSL} varying vec3 vW; varying float vR; void main(){vec3 p=position; vR=reveal(p.xz); p.y=${y.toFixed(3)}*smoothstep(.12,1.,vR); vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: /* glsl */ `${GLSL} uniform vec3 uSun; varying vec3 vW; varying float vR;
    void main(){ vec2 p=vW.xz; float dep=(${y.toFixed(3)}-rawH(p))*2.4; if(vR<.55||dep<0.) discard; float t=uTime;
      vec4 a=texture2D(tNoise,p*.23+vec2(t*.008,-t*.005)), b=texture2D(tNoise,p*.71-vec2(t*.013,t*.009)), d=texture2D(tNoise,p*1.9+vec2(-t*.02,t*.016));
      vec3 N=normalize(vec3((b.r-.5)*.34+(d.r-.5)*.20,1.,(b.g-.5)*.34+(d.g-.5)*.20)), V=normalize(cameraPosition-vW); float fr=pow(clamp(1.-dot(N,V),0.,1.),4.);
      vec3 col=mix(vec3(.062,.170,.205),vec3(.008,.062,.150),smoothstep(.06,.85,dep+(a.r-.5)*.25));
      vec3 sky=mix(mix(vec3(.34,.44,.54),vec3(.62,.36,.26),uDusk),vec3(.03,.06,.14),uNight), sunc=mix(mix(vec3(1.,.95,.85),vec3(1.,.58,.32),uDusk),vec3(.45,.6,1.),uNight);
      vec3 lit=col*(.62+.70*max(dot(N,uSun),0.))*mix(1.,.42,uNight)*mix(vec3(1.),vec3(1.05,.85,.78),uDusk)+sky*fr*.7;
      float sp=clamp(dot(reflect(-uSun,N),V),1e-4,1.); lit+=sunc*(pow(sp,60.)*.22+pow(sp,420.)*1.6);
      float echo=smoothstep(.60,.80,a.g*.62+b.b*.30+.13*sin(t*.35+p.x*2.1+a.r*7.))*smoothstep(.15,.7,dep); lit+=vec3(.10,.42,.62)*echo*(.30+.75*uNight+.35*uDusk);
      lit=mix(lit,vec3(.72,.84,.90)*mix(1.,.35,uNight),smoothstep(.085,.0,dep)*.45); gl_FragColor=vec4(lit,smoothstep(0.,.07,dep)*.96); }`,
    transparent: true,
    depthWrite: false,
  });
  const m = new THREE.Mesh(g, mat);
  g.computeBoundingSphere();
  g.boundingSphere.center.y = y;
  scene.add(m);
  return m;
}

/** The dark table and the bronze frame around the map. */
export function makeTable(scene) {
  const g = new THREE.PlaneGeometry(1400, 1100);
  g.rotateX(-Math.PI / 2);
  g.translate(WORLD.w / 2, -1.9, WORLD.d / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `${GLSL} varying vec2 vP; void main(){vP=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: `${GLSL} varying vec2 vP; void main(){ vec2 e=max(-vP,vP-WS); float d=max(e.x,e.y); vec4 g=texture2D(tNoise,vP.yx*vec2(.004,.02)), k=texture2D(tNoise,vP*.05);
      float plank=smoothstep(.0,.012,abs(fract(vP.y/26.)-.5)-.0); vec3 c=mix(vec3(.022,.015,.011),vec3(.065,.04,.025),g.b*.8+k.b*.3)*mix(.4,1.,plank); c*=smoothstep(130.,10.,d)*.95+.05; c*=smoothstep(0.,14.,d)*.8+.2; gl_FragColor=vec4(lampParch(c),1.);}`,
  });
  scene.add(new THREE.Mesh(g, mat));
  const bronze = new THREE.MeshStandardMaterial({ color: 0x6b5230, metalness: 0.75, roughness: 0.42 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x17120e, metalness: 0.3, roughness: 0.7 });
  const bar = (w, h, d, x, y, z, m) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    scene.add(b);
  };
  const { w, d } = WORLD;
  for (const s of [0, 1]) {
    bar(w + 14, 2.4, 6, w / 2, -0.7, s ? d + 3 : -3, dark);
    bar(6, 2.4, d + 12, s ? w + 3 : -3, -0.7, d / 2, dark);
    for (const o of [0.5, 5.6]) {
      bar(w + o * 2 + 0.5, 0.5, 0.5, w / 2, 0.6, s ? d + o : -o, bronze);
      bar(0.5, 0.5, d + o * 2, s ? w + o : -o, 0.6, d / 2, bronze);
    }
  }
  const stud = new THREE.CylinderGeometry(3.6, 4, 1.4, 8);
  for (const x of [-3, w + 3])
    for (const z of [-3, d + 3]) {
      const b = new THREE.Mesh(stud, bronze);
      b.position.set(x, 0.6, z);
      scene.add(b);
      const j = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.7),
        new THREE.MeshStandardMaterial({ color: 0x4aa3b8, emissive: 0x1a6a80, emissiveIntensity: 1.2, roughness: 0.2 }),
      );
      j.position.set(x, 1.6, z);
      scene.add(j);
    }
}
export { heightAt };
