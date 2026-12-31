import {folk as realFolk} from './folk.js';
import * as THREE from './three.js';
import {OrbitControls} from './OrbitControls.js';
import {crowd,VAT} from './crowd.js';

const V3=THREE.Vector3, rnd=(s=>()=>(s=Math.imul(s^s>>>15,2246822519)+0x9e3779b9|0,((s^s>>>13)>>>0)/4294967296))(77);
const lerp=(a,b,t)=>a+(b-a)*t, clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), ease=t=>t*t*(3-2*t);
export const phone=matchMedia('(max-width:760px),(pointer:coarse)').matches;

export async function build(canvas,onProgress,root=''){
  let mode='orbit';const S={};                                    // public state
  const ren=new THREE.WebGLRenderer({canvas,antialias:true,stencil:true,powerPreference:'high-performance'});
  let ratio=Math.min(devicePixelRatio||1,phone?1.6:1.75); ren.setPixelRatio(ratio);
  ren.shadowMap.enabled=true; ren.shadowMap.type=THREE.PCFShadowMap; ren.shadowMap.autoUpdate=false;
  ren.toneMapping=THREE.ACESFilmicToneMapping;
  const scene=new THREE.Scene(), cam=new THREE.PerspectiveCamera(38,1,1,6000);
  scene.fog=new THREE.FogExp2(0xffffff,.00048);

  /* ---------- files ---------- */
  const names=['A','B','C','X','H','S','W','E'], tex=['ground.jpg','far.jpg','glow.jpg','leaf.png','palm.png','noise.jpg','A.jpg','B.jpg','C.jpg','X.jpg','H.jpg','S.jpg','W.jpg','grc.png'];
  let done=0; const total=names.length+tex.length+2, tick=()=>onProgress(++done/total);
  const get=(u,f)=>fetch(u).then(r=>{if(!r.ok)throw Error(u+' '+r.status);return r[f]()}).then(r=>(tick(),r));
  const loadTex=u=>new Promise((ok,no)=>new THREE.TextureLoader().load(u,t=>{tick();ok(t)},undefined,()=>no(Error(u))));
  const ac=new AbortController();let D,LJ,bins,tx;const FP=await fetch(root+'data/fp.json').then(r=>r.ok?r.json():null).catch(()=>null);try{
  [D,LJ,bins,tx]=await Promise.all([get(root+'data/site.json','json'),get(root+'data/life.json','json'),Promise.all(names.map(n=>get(root+'data/'+n+'.json','json').then(j=>Uint8Array.from(atob(j[0]),c=>c.charCodeAt(0)).buffer))),Promise.all(tex.map(n=>loadTex(root+'data/'+n)))]);}catch(e){ren.dispose();ren.forceContextLoss();throw e}
  const T={}; tex.forEach((n,i)=>{T[n.split('.')[0]]=tx[i]});
  for(const k of ['ground','far','leaf','palm']) T[k].colorSpace=THREE.SRGBColorSpace;
  for(const k of ['ground','far']) T[k].anisotropy=ren.capabilities.getMaxAnisotropy();
  T.noise.wrapS=T.noise.wrapT=THREE.RepeatWrapping; T.noise.anisotropy=4;
  T.grc.wrapS=T.grc.wrapT=THREE.RepeatWrapping;T.grc.anisotropy=8;
  for(const k of ['A','B','C','X','H','S','W']){T[k].flipY=true;T[k].channel=1}

  /* ---------- shared light values ---------- */
  const U={uNight:{value:0},uTime:{value:0},uNoise:{value:T.noise},uGrc:{value:T.grc},uWarm:{value:new THREE.Color(1,.62,.28)},uBd:{value:0},uRd:{value:0},uSt:{value:new THREE.Vector4(1,1,1,1)},uFl:{value:0},uSp:{value:-1},uWv:{value:0}};S.U=U;S.THREE=THREE;

  /* ---------- building material: one draw per building group ---------- */
  function mat(lm){
    const m=new THREE.MeshStandardMaterial({roughness:.92,metalness:0,side:THREE.DoubleSide,vertexColors:true});
    m.onBeforeCompile=s=>{
      Object.assign(s.uniforms,U,{uLm:{value:lm||T.noise},uHas:{value:lm?1:0}});
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float mid;attribute vec2 lmuv;varying float vMid;varying vec2 vLm;varying vec3 vWp;varying float vSeed;\n#ifdef USE_INSTANCING\nattribute vec4 ip;attribute float it;\n#endif\nvarying vec4 vIp;varying float vIt;')
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          vMid=mid;vLm=lmuv;vec4 wq=vec4(position,1.);vSeed=0.;vIp=vec4(1.);vIt=-1.;
          #ifdef USE_INSTANCING
            wq=instanceMatrix*wq;vSeed=fract(instanceMatrix[3].x*.137+instanceMatrix[3].z*.071);vIp=ip;vIt=it;
          #endif
          vWp=(modelMatrix*wq).xyz;`);
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D uLm,uNoise,uGrc;uniform float uHas,uNight;uniform vec3 uWarm;varying float vMid;varying vec2 vLm;varying vec3 vWp;varying float vSeed;\nvec4 lmv;float gMat;vec3 vcol,bdE;uniform float uBd,uRd,uFl,uTime,uSp;uniform vec4 uSt;varying vec4 vIp;varying float vIt;')
        .replace('#include <color_fragment>',`gMat=floor(vMid*255./40.+.5);vcol=vColor.rgb;
          if(gMat>4.5){ // approved GRC / cast aluminium screen: 575 mm tile, vertex colour carries local metres
            vec2 q=vcol.rg*8./.575*(vcol.b>.5?1.:1.4);vec2 fw=fwidth(q);float lod=max(fw.x,fw.y);float g=mix(texture2D(uGrc,q).r,.60,smoothstep(.25,.9,lod));
            if(g<.45)discard;vcol=vcol.b>.5?vec3(.80,.75,.65):vec3(.30,.175,.09);gMat=0.;}vec2 hq=vec2(clamp(vLm.x,.001,.999)*.5,vLm.y);lmv=uHas>.5?vec4(texture2D(uLm,hq).r,texture2D(uLm,hq+vec2(.5,0.)).r,0.,1.):vec4(1.,0.,0.,1.); // left half: soft shade, right half: night light
          vec3 fn=normalize(cross(dFdx(vWp),dFdy(vWp)));vec3 an=abs(fn);
          vec2 wu=an.y>.6?vWp.xz:(an.x>an.z?vWp.zy:vWp.xy);
          float n1=texture2D(uNoise,wu*.42).r,n2=texture2D(uNoise,wu*.045).g,n3=texture2D(uNoise,wu*.013).g;
          if(gMat<.5){diffuseColor.rgb=vcol*mix(vec3(1.),vec3(1.,.935,.835),smoothstep(.55,.62,vcol.r))*(.80+.22*n1+.20*n2+.10*n3);if(an.y<.4)diffuseColor.rgb*=mix(.86,1.,smoothstep(0.,1.1,vWp.y));}
          else if(gMat<1.5)diffuseColor.rgb=vec3(.022,.032,.04);
          else if(gMat<2.5)diffuseColor.rgb=vec3(.93,.92,.90);
          else if(gMat<3.5)diffuseColor.rgb=vec3(.7,.6,.45);
          else diffuseColor.rgb=vec3(.03,.33,.42);
          bdE=vec3(0.);
          if(uBd>.5&&vIt>-.5&&vWp.y>.12&&(uSp<0.||gl_FragCoord.x<uSp)){ // the compound builds itself: concrete, then lines of pipes and cables, then finishing, then glass. What is missing is a red ghost
            float hh=vWp.y/7.9;vec4 q=clamp(uSt*1.35-vSeed*.35,0.,1.)*vIp;float an2=an.y;bool red=uRd>.01&&hh>vIt;
            if(red){float ln=step(.5,fract(vWp.y*2.2-uTime*.25)),gr=step(.86,max(fract(wu.x*.55),fract(wu.y*.55)));if(max(ln*.55,gr)<.5||uRd<fract(sin(dot(floor(gl_FragCoord.xy*.5),vec2(12.9,78.2)))*43758.5))discard;diffuseColor.rgb=vec3(.10,.006,.004);bdE=vec3(1.15,.085,.05)*(.42+.75*gr);gMat=0.;}
            else{
              if(hh>q.x)discard;
              float fe=smoothstep(.035,0.,q.x-hh)*step(.004,uSt.x)*step(uSt.x,.995);bdE+=vec3(1.6,.85,.22)*fe*1.6;
              vec3 cn=vec3(.30,.295,.285)*(.72+.35*n1+.22*n2);float jn=smoothstep(.03,.0,abs(fract(vWp.y/1.2)-.5)*.3)*.0;
              bool fin=hh<=q.z;if(!fin){if(gMat>.5&&gMat<1.5)diffuseColor.rgb=vec3(.02);else if(gMat<.5||gMat>1.5)diffuseColor.rgb=cn;}
              if(gMat>.5&&gMat<1.5){if(hh>q.w){diffuseColor.rgb=vec3(.012);gMat=0.;}else bdE+=vec3(1.,.66,.30)*uFl*1.5;}
              float f2=smoothstep(.03,0.,abs(q.z-hh))*step(.004,uSt.z)*step(uSt.z,.995);bdE+=vec3(1.5,1.1,.5)*f2;
              float ml=max(smoothstep(.055,.02,abs(fract(wu.x*.62+.5)-.5)),smoothstep(.05,.018,abs(fract(wu.y*.62+.5)-.5)));float mk=step(hh,q.y)*step(.004,uSt.y)*(1.-uSt.z*step(hh,q.z));vec3 mc=mix(vec3(.12,.42,1.5),vec3(.06,1.15,.95),step(.5,fract(floor(wu.x*.62)*.5)));float pu=.55+.9*exp(-pow((fract(vWp.y*.16+wu.x*.05-uTime*.5)-.5)*5.,2.));bdE+=mc*ml*mk*pu*1.25;
            }}`)
        .replace('#include <roughnessmap_fragment>','float roughnessFactor=gMat>.5&&gMat<1.5||gMat>3.5?.07:roughness;')
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          if(gMat<.5&&vcol.r>.55&&an.y<.5){vec2 q1=wu*vec2(.55,.9);float e=.004;float h0=texture2D(uNoise,q1).r+.6*texture2D(uNoise,wu*2.1).b,hx=texture2D(uNoise,q1+vec2(e,0.)).r+.6*texture2D(uNoise,wu*2.1+vec2(e*2.,0.)).b,hy=texture2D(uNoise,q1+vec2(0.,e)).r+.6*texture2D(uNoise,wu*2.1+vec2(0.,e*2.)).b;
            float fd=smoothstep(110.,12.,distance(cameraPosition,vWp));vec3 tx=normalize(dFdx(-vViewPosition)),ty=normalize(dFdy(-vViewPosition));normal=normalize(normal+((h0-hx)*tx+(h0-hy)*ty)*1.5*fd*mix(.28,1.,smoothstep(2.,16.,distance(cameraPosition,vWp))));}`)
        .replace('#include <emissivemap_fragment>',`
          totalEmissiveRadiance+=bdE;float r0=fract(sin(floor(vcol.r*255.+.5)*1.731+floor(vSeed*977.+.5)*.713)*437.5);
          vec3 wl=uWarm*uNight*(uSp>=0.&&gl_FragCoord.x<uSp?.10:1.)*(uSp>=0.&&gl_FragCoord.x>=uSp?2.3:1.);
          if(gMat>.5&&gMat<1.5&&vcol.b>.3)totalEmissiveRadiance+=wl*(r0>.34?.55+.75*r0:.03)*mix(vec3(1.),vec3(1.05,1.12,1.5),step(.86,r0));
          else if(gMat>2.5&&gMat<3.5)totalEmissiveRadiance+=wl*5.;
          else if(gMat>3.5)totalEmissiveRadiance+=vec3(.05,.55,.62)*uNight*.9;
          else totalEmissiveRadiance+=diffuseColor.rgb*wl*lmv.g*2.1+(gMat>1.5&&gMat<2.5?vec3(.9,.7,.45)*uNight*.10:vec3(0.));`)
        .replace('#include <aomap_fragment>','float aoq=mix(.30,1.,lmv.r);reflectedLight.indirectDiffuse*=aoq;reflectedLight.indirectSpecular*=mix(.4,1.,aoq);reflectedLight.directDiffuse*=mix(.72,1.,lmv.r);');
    };
    return m;
  }
  function geo(buf,mirror){
    const [nv,ni]=new Uint32Array(buf,0,2), st=24, dv=new DataView(buf,8,nv*st), p=new Float32Array(nv*3), n=new Int8Array(nv*3), c=new Uint8Array(nv*3), m=new Uint8Array(nv), u=new Uint16Array(nv*2);
    for(let i=0;i<nv;i++){const o=i*st;for(let k=0;k<3;k++){p[i*3+k]=dv.getFloat32(o+k*4,true);n[i*3+k]=dv.getInt8(o+12+k);c[i*3+k]=dv.getUint8(o+16+k)}if(c[i*3]===133&&c[i*3+2]===48||c[i*3]===102&&c[i*3+2]===31||c[i*3]===209&&c[i*3+2]===191){c[i*3]=76;c[i*3+1]=45;c[i*3+2]=23}m[i]=dv.getUint8(o+19);u[i*2]=dv.getUint16(o+20,true);u[i*2+1]=dv.getUint16(o+22,true);if(mirror){p[i*3]*=-1;n[i*3]*=-1}}
    const ix=new Uint32Array(buf.slice(8+nv*st,8+nv*st+ni*4)); if(mirror)for(let i=0;i<ni;i+=3){const t=ix[i];ix[i]=ix[i+1];ix[i+1]=t}
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('normal',new THREE.BufferAttribute(n,3,true));g.setAttribute('color',new THREE.BufferAttribute(c,3,true));g.setAttribute('mid',new THREE.BufferAttribute(m,1,true));g.setAttribute('lmuv',new THREE.BufferAttribute(u,2,true));g.setIndex(new THREE.BufferAttribute(ix,1));return g;
  }
  const B={}; names.forEach((n,i)=>B[n]=bins[i]);
  const solid=o=>{o.castShadow=o.receiveShadow=true;scene.add(o);return o};
  for(const k of ['H','S','W','E']) solid(new THREE.Mesh(geo(B[k]),mat(T[k]&&k!=='E'?T[k]:null)));

  /* ---------- villas ---------- */
  const shr=[],villas=D.v.map(([id,t,x,z,a,f,c])=>({id,t,x,z,a,f:!!f,c})), pick=[]; S.villas=villas;
  for(const t of ['A','B','C','X']){const M=mat(T[t]);for(const f of [false,true]){
    const L=villas.filter(v=>v.t===t&&v.f===f); if(!L.length)continue;
    const G=geo(B[t],f),m=new THREE.Matrix4(),sp=[];
    { // the drawn shrubs become leafy bushes
      const p=G.attributes.position.array,c=G.attributes.color.array,mi=G.attributes.mid.array,I=G.index.array,keep=[],seen=new Set();
      for(let i=0;i<I.length;i+=3){const v=I[i],r=c[v*3],g=c[v*3+1],b=c[v*3+2];if(mi[v]<20&&(g>r*1.12||b>g*1.08)&&Math.abs(p[v*3+1]-p[I[i+1]*3+1])+Math.abs(p[v*3+1]-p[I[i+2]*3+1])>.02){const k=Math.round(p[v*3]/.7)+','+Math.round(p[v*3+2]/.7);if(!seen.has(k)){seen.add(k);sp.push([p[v*3],p[v*3+2]])}}else keep.push(I[i],I[i+1],I[i+2])}
      G.setIndex(keep)}
    const im=new THREE.InstancedMesh(G,M,L.length);
    L.forEach(v=>{const a=-(v.a+(v.f?Math.PI:0)),C=Math.cos(a),N=Math.sin(a);sp.forEach(q=>shr.push([v.x+q[0]*C+q[1]*N,v.z-q[0]*N+q[1]*C]))});
    // plan axes: local x = (cos a, sin a); local y is down the plan, flipped when mirrored
    L.forEach((v,i)=>{const r=v.f?Math.PI:0;m.makeRotationY(-(v.a+r));m.setPosition(v.x,0.02,v.z);im.setMatrixAt(i,m);v.im=im;v.i=i});
    {const N=L.length,ip=new THREE.InstancedBufferAttribute(new Float32Array(N*4).fill(1),4),it=new THREE.InstancedBufferAttribute(new Float32Array(N).fill(1),1);G.setAttribute('ip',ip);G.setAttribute('it',it);im.userData.ip=ip;im.userData.it=it}im.userData.L=L; im.frustumCulled=false; pick.push(im); solid(im);}}

  /* ---------- ground ---------- */
  const [gx0,gz0,gx1,gz1]=D.b,[fx0,fz0,fx1,fz1]=D.f;
  const gm=new THREE.MeshStandardMaterial({roughness:.96,map:T.ground});
  gm.onBeforeCompile=s=>{Object.assign(s.uniforms,U,{uGlow:{value:T.glow},uFar:{value:T.far},uB:{value:new THREE.Vector4(...D.b)},uF:{value:new THREE.Vector4(...D.f)}});
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>','#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D uGlow,uFar,uNoise;uniform float uSp;uniform vec4 uB,uF;uniform float uNight;uniform vec3 uWarm;varying vec3 vWp;vec2 gq;float inn;')
      .replace('#include <map_fragment>',`gq=(vWp.xz-uB.xy)/(uB.zw-uB.xy);vec2 fq=(vWp.xz-uF.xy)/(uF.zw-uF.xy);
        vec2 e=smoothstep(vec2(0.),vec2(.03),gq)*smoothstep(vec2(0.),vec2(.03),1.-gq);inn=e.x*e.y;vec2 h=smoothstep(vec2(0.),vec2(.10),fq)*smoothstep(vec2(0.),vec2(.10),1.-fq);
        vec3 c0=vec3(.56,.435,.315),cf=texture2D(uFar,vec2(fq.x,1.-fq.y)).rgb,cg=texture2D(map,vec2(gq.x,1.-gq.y)).rgb;
        vec3 c=mix(mix(c0,cf,h.x*h.y),cg,inn);
        float a=texture2D(uNoise,vWp.xz*.31).b,b=texture2D(uNoise,vWp.xz*.06).g,d=texture2D(uNoise,vWp.xz*.9).b,far=smoothstep(260.,40.,distance(cameraPosition,vWp));
        float gr=clamp((c.g-max(c.r,c.b))*9.,0.,1.);
        c*=1.+(a-.5)*.5*(.4+.6*far)+(b-.5)*.22+(d-.5)*far*(.35+gr*.6);diffuseColor.rgb=c*1.02;`)
      .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=(diffuseColor.rgb+.02)*uWarm*uNight*inn*texture2D(uGlow,vec2(gq.x,1.-gq.y)).r*2.6*(uSp>=0.?(gl_FragCoord.x<uSp?.10:2.1):1.);');};
  const gr=new THREE.Mesh(new THREE.PlaneGeometry(9000,9000,1,1).rotateX(-Math.PI/2),gm);gr.receiveShadow=true;scene.add(gr);

  /* ---------- sea ---------- */
  const a=new V3(D.sh[0],0,D.sh[1]),b=new V3(D.sh[2],0,D.sh[3]),sd=b.clone().sub(a).normalize(),sn=new V3(sd.z,0,-sd.x);if(sn.z>0)sn.negate();
  const seaU={uWv:U.uWv,uTime:U.uTime,uNoise:U.uNoise,uSun:{value:new V3(0,1,0)},uSunC:{value:new THREE.Color()},uSky:{value:new THREE.Color()},uHor:{value:new THREE.Color()},uA:{value:a},uN:{value:sn},uL:{value:1},uFogD:{value:.00048}};
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(9000,5000,1,1).rotateX(-Math.PI/2),new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:seaU,
    vertexShader:'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader:`uniform float uTime,uL,uFogD,uWv;uniform sampler2D uNoise;uniform vec3 uSun,uSunC,uSky,uHor,uA,uN;varying vec3 w;
      void main(){float d=dot(w-uA,uN);float t=uTime;vec2 p=w.xz;float dist=distance(cameraPosition,w);
        float edge=d+uWv+(texture2D(uNoise,p*.004+vec2(t*.002,0.)).g-.5)*14.+sin(t*.5+dot(p,vec2(.01,.013)))*2.2;
        vec2 e=vec2(.35,0.);
        #define H(q) (texture2D(uNoise,(q)*.022+t*vec2(.006,.004)).r+texture2D(uNoise,(q)*.055-t*vec2(.009,.011)).r*.6)
        float h=H(p),hx=H(p+e.xy*4.),hz=H(p+e.yx*4.);float k=1.1*smoothstep(2600.,60.,dist)+.14;vec3 n=normalize(vec3((h-hx)*k,1.,(h-hz)*k));
        vec3 v=normalize(cameraPosition-w),r=reflect(-v,n);r.y=abs(r.y);
        float f=.03+.97*pow(1.-max(dot(n,v),0.),5.);
        vec3 deep=vec3(.006,.10,.17),shal=vec3(.07,.44,.45);vec3 c=mix(shal,deep,smoothstep(0.,150.,edge))*uL;
        vec3 sky=mix(uHor,uSky,smoothstep(0.,.55,r.y));c=mix(c,sky,clamp(f,0.,.85));
        c+=uSunC*pow(max(dot(r,uSun),0.),260.)*3.;c+=uSunC*pow(max(dot(r,uSun),0.),22.)*.10;
        float fo=texture2D(uNoise,p*.05+t*.01).b;float s1=smoothstep(3.2,.0,abs(edge-3.))*smoothstep(.45,.75,fo),s2=smoothstep(2.6,0.,abs(edge-15.-sin(t*.35)*3.))*smoothstep(.52,.8,fo)*.5;
        c=mix(c,vec3(.95)*(uL*.9+.1),clamp(s1+s2,0.,.85));
        float al=smoothstep(-1.,9.,edge)*.97;c=mix(uHor,c,exp(-pow(dist*uFogD,2.)));gl_FragColor=vec4(c,al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));
  sea.position.copy(a).add(b).multiplyScalar(.5).addScaledVector(sn,2452).setY(.12);S.shore={a,b,sn,sd};sea.rotation.y=-Math.atan2(sd.z,sd.x);sea.renderOrder=2;scene.add(sea);

  /* ---------- sky ---------- */
  const skyU={uTop:{value:new THREE.Color()},uHor:seaU.uHor,uSun:seaU.uSun,uSunC:seaU.uSunC,uNoise:U.uNoise,uTime:U.uTime,uNight:U.uNight,uCl:{value:new THREE.Color()}};
  const skyM=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,depthTest:false,uniforms:skyU,vertexShader:'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader:`varying vec3 d;uniform vec3 uTop,uHor,uSun,uSunC,uCl;uniform sampler2D uNoise;uniform float uTime,uNight;
      void main(){vec3 n=normalize(d);float y=max(n.y,0.);vec3 c=mix(uHor,uTop,pow(smoothstep(0.,.75,y),.6));float s=max(dot(n,uSun),0.);
        c+=uSunC*(pow(s,900.)*6.+pow(s,60.)*.35+pow(s,8.)*.16)*step(-.12,uSun.y);
        vec2 q=n.xz/(n.y+.18);float a=texture2D(uNoise,q*.055+uTime*.0004).g,b=texture2D(uNoise,q*vec2(.21,.13)-uTime*.0006).r;float k=smoothstep(.52,.86,a*.68+b*.38)*smoothstep(.02,.22,y);
        c=mix(c,uCl+uSunC*.25*pow(s,5.),k*.62);
        float st=step(.9977,fract(sin(dot(floor(n*230.),vec3(12.98,78.2,37.7)))*43758.5))*smoothstep(.08,.5,y)*(1.-k);c+=st*uNight*uNight*.8;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const sky=new THREE.Mesh(new THREE.SphereGeometry(10,32,20),skyM);sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky);

  /* ---------- lights ---------- */
  const sun=new THREE.DirectionalLight(0xffffff,3),hemi=new THREE.HemisphereLight(0xffffff,0x998877,1);
  sun.castShadow=true;sun.shadow.mapSize.setScalar(self.__sh||(phone?3072:Math.min(6144,ren.capabilities.maxTextureSize)));sun.shadow.bias=-.0004;sun.shadow.normalBias=.35;sun.shadow.radius=1.6;
  Object.assign(sun.shadow.camera,{left:-420,right:420,top:330,bottom:-330,near:100,far:2200});scene.add(sun,sun.target,hemi);
  const pm=new THREE.PMREMGenerator(ren),envS=new THREE.Scene();const envSky=new THREE.Mesh(sky.geometry,skyM);envSky.frustumCulled=false;envS.add(envSky);let envT=null;

  /* ---------- trees ---------- */
  const wind=(m,k)=>{m.customProgramCacheKey=()=>'wind'+k;m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime;').replace('#include <begin_vertex>',`#include <begin_vertex>
      #ifdef USE_INSTANCING
      float ph=instanceMatrix[3].x*.3+instanceMatrix[3].z*.2;transformed.xz+=sin(uTime*1.3+ph+position.y*.7)*${k}*max(0.,position.y-1.2)*.35;
      #endif`)}};
  const leafM=new THREE.MeshLambertMaterial({map:T.leaf,alphaTest:.42,alphaToCoverage:true,side:THREE.DoubleSide,vertexColors:true}),palmM=new THREE.MeshLambertMaterial({map:T.palm,alphaTest:.4,alphaToCoverage:true,side:THREE.DoubleSide,vertexColors:true}),barkM=new THREE.MeshLambertMaterial({color:0x7d7264});
  wind(leafM,'.035');wind(palmM,'.03');
  function cards(n,R,H,cy,sz){ // leaf cards on a soft crown, shaded as one round volume
    const P=[],N=[],Uv=[],C=[],I=[],q=new THREE.Quaternion(),e=new THREE.Euler();
    for(let i=0;i<n;i++){const y=1-2*(i+.5)/n,r=Math.sqrt(1-y*y),f=i*2.39996,k=.62+.38*rnd(),c=new V3(Math.cos(f)*r*R*k,y*H*k+cy,Math.sin(f)*r*R*k),o=new V3(c.x/R,(c.y-cy)/H,c.z/R).normalize();
      e.set((rnd()-.5)*2.2-.9,rnd()*6.3,(rnd()-.5)*1.4);q.setFromEuler(e);const s=sz*(.8+rnd()*.5),b=P.length/3,l=.55+.5*clamp((c.y-cy)/H*.5+.5,0,1)+rnd()*.12;
      for(const [x,z] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const v=new V3(x*s,0,z*s).applyQuaternion(q);P.push(c.x+v.x,c.y+v.y,c.z+v.z);const m=o.clone().multiplyScalar(R).add(v).setY((o.y*H+v.y)+.6*H).normalize();N.push(m.x,m.y,m.z);Uv.push(x*.5+.5,z*.5+.5);C.push(l,l,l)}
      I.push(b,b+1,b+2,b,b+2,b+3)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(Uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.setIndex(I);return g}
  function fronds(h){const P=[],N=[],Uv=[],C=[],I=[];for(let i=0;i<17;i++){const f=i*2.4,up=.95-i*.075,L=2.9+rnd()*.5,b=P.length/3,dx=Math.cos(f),dz=Math.sin(f);let r=0,y=h;for(let k=0;k<=5;k++){const t=k/5,an=up-t*1.75;if(k){r+=Math.cos(an)*L/5;y+=Math.sin(an)*L/5}const w=.62;for(const s of[-1,1]){P.push(dx*r-dz*s*w,y-(Math.abs(s)*.16),dz*r+dx*s*w);N.push(dx*.3,.95,dz*.3);Uv.push(t,s*.5+.5);const l=.6+.4*t;C.push(l,l,l)}if(k)I.push(b+k*2-2,b+k*2-1,b+k*2+1,b+k*2-2,b+k*2+1,b+k*2)}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(Uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.setIndex(I);return g}
  const trunk=(r0,r1,h)=>new THREE.CylinderGeometry(r1,r0,h,6,1,true).translate(0,h/2,0);
  function plant(L,crown,tr,cm,tint){if(!L.length)return;const m=new THREE.Matrix4(),q=new THREE.Quaternion(),c=new THREE.Color();
    const a=new THREE.InstancedMesh(crown,cm,L.length),b=new THREE.InstancedMesh(tr,barkM,L.length);
    L.forEach(([x,z,s],i)=>{q.setFromAxisAngle(new V3(0,1,0),rnd()*6.3);m.compose(new V3(x,0,z),q,new V3(s,s*(.88+rnd()*.26),s));a.setMatrixAt(i,m);b.setMatrixAt(i,m);a.setColorAt(i,tint(c))});
    for(const o of[a,b]){o.frustumCulled=false;solid(o)}}
  const prom=D.r.prom,near=(x,z)=>{let d=1e9;for(let i=0;i<prom.length;i+=4)d=Math.min(d,Math.hypot(prom[i][0]-x,prom[i][1]-z));return d};
  const G1=[],G2=[],PL=[];D.t.forEach(([x,z,k],i)=>{const d=near(x,z);if((d<26&&rnd()<.38))PL.push([x,z,.95+rnd()*.35]);else(rnd()<.55?G1:G2).push([x,z,.62+k*.42+rnd()*.24])});
  const green=c=>c.setHSL(.15+rnd()*.07,.24+rnd()*.14,.80+rnd()*.16).multiplyScalar(1.35);
  plant(G1,cards(phone?30:52,2.15,1.45,3.9,.78),trunk(.17,.10,3.6),leafM,green);plant(G2,cards(phone?24:42,1.75,1.7,3.5,.70),trunk(.14,.08,2.9),leafM,green);
  plant(D.g.map(([x,z])=>[x,z,1.5]),cards(60,2.3,1.5,3.9,.8),trunk(.17,.1,3.4),leafM,green);
  {const g=cards(phone?12:22,.46,.34,.36,.19),m=new THREE.Matrix4(),q=new THREE.Quaternion(),c=new THREE.Color(),I=new THREE.InstancedMesh(g,leafM,shr.length);shr.forEach(([x,z],i)=>{const k=.8+rnd()*.5;q.setFromAxisAngle(new V3(0,1,0),rnd()*6.3);m.compose(new V3(x,.05,z),q,new V3(k,k*(.85+rnd()*.3),k));I.setMatrixAt(i,m);I.setColorAt(i,green(c))});I.frustumCulled=false;solid(I);if(phone)I.castShadow=false;S.shr=shr.length}
  plant(PL,fronds(6.2),trunk(.24,.17,6.3),palmM,c=>c.setHSL(.17+rnd()*.03,.25,.85).multiplyScalar(1.2));
  const pinkM=leafM.clone();wind(pinkM,'.035');pinkM.map=(()=>{const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.drawImage(T.leaf.image,0,0,256,256);const d=x.getImageData(0,0,256,256);for(let i=0;i<d.data.length;i+=4){const g=d.data[i+1]/150;d.data[i]=Math.min(255,215*g+30);d.data[i+1]=Math.min(255,92*g);d.data[i+2]=Math.min(255,120*g+10)}x.putImageData(d,0,0);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t})();
  plant(D.p.map(([x,z])=>[x,z,1.6]),cards(64,2.2,1.6,3.7,.78),trunk(.17,.1,3.2),pinkM,c=>c.setRGB(1.25,1.45,1.4));

  /* ---------- small things made of boxes ---------- */
  function kit(parts){const P=[],N=[],C=[],E=[];for(const [g,col,em] of parts){const h=g.index?g.toNonIndexed():g,p=h.attributes.position,n=h.attributes.normal,c=new THREE.Color(col);for(let i=0;i<p.count;i++){P.push(p.getX(i),p.getY(i),p.getZ(i));N.push(n.getX(i),n.getY(i),n.getZ(i));C.push(c.r,c.g,c.b);E.push(em||0)}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.setAttribute('em',new THREE.Float32BufferAttribute(E,1));return g}
  const kitM=(o={})=>{const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.55,...o});m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float em;varying float vE;').replace('#include <begin_vertex>','#include <begin_vertex>\nvE=em;')
      .replace('#include <color_vertex>','vColor=vec4(color,1.);\n#ifdef USE_INSTANCING_COLOR\nif(em<-.5)vColor.rgb*=instanceColor.rgb;\n#endif');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uNight;varying float vE;').replace('#include <emissivemap_fragment>','if(vE>.5)totalEmissiveRadiance+=vColor.rgb*(vE>2.5?uNight*3.5:vE>1.5?uNight*6.:.0);')};return m};
  const box=(w,h,d,x,y,z)=>new THREE.BoxGeometry(w,h,d).translate(x,y,z),cyl=(r,h,x,y,z,s=10)=>new THREE.CylinderGeometry(r,r,h,s).rotateX(Math.PI/2).translate(x,y,z);
  function prof(pts,w0,w1,ym){const s=new THREE.Shape();pts.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));const g=new THREE.ExtrudeGeometry(s,{depth:2,bevelEnabled:false}).translate(0,0,-1);const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i),t=clamp((y-ym)/.55,0,1),ex=1-.10*clamp((Math.abs(p.getX(i))-1.7)/.6,0,1);p.setZ(i,p.getZ(i)*lerp(w0,w1,t)/2*ex)}g.computeVertexNormals();return g}
  const wheels=(xs,z,r=.34)=>xs.flatMap(x=>[-1,1].flatMap(s=>[[cyl(r,.22,x,r,s*z),0x111213],[cyl(r*.6,.24,x,r,s*z,8),0x9a9da0]]));
  const CW=crowd(LJ[0],THREE),shU={uL:{value:new V3(0,1,0)},uA:{value:.4}};
  // the true outline of every person and car, laid on the ground away from the sun; each pixel darkens once
  const shadowOf=(g,im,vat,tu)=>{const m=new THREE.ShaderMaterial({uniforms:{...shU,...(tu||{})},transparent:true,depthWrite:false,stencilWrite:true,stencilRef:1,stencilFunc:THREE.NotEqualStencilFunc,stencilZPass:THREE.ReplaceStencilOp,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
      vertexShader:(vat?VAT:'')+'uniform vec3 uL;varying float vh;void main(){vec4 w=modelMatrix*instanceMatrix*vec4('+(vat?'vatP()':'position')+',1.);float h=max(0.,w.y-.06);vh=h;w.xz-=uL.xz/max(.22,uL.y)*h;w.y=.085;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:'uniform float uA;varying float vh;void main(){if(uA<.02)discard;gl_FragColor=vec4(.06,.05,.09,uA);}'});
    const o=new THREE.InstancedMesh(g,m,im.count);o.instanceMatrix=im.instanceMatrix;o.frustumCulled=false;o.renderOrder=1;scene.add(o);return o};
  const carM=()=>{const m=new THREE.MeshStandardMaterial({roughness:.3,metalness:.1,envMapIntensity:1.25});m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float mid;varying float vM;').replace('#include <begin_vertex>','#include <begin_vertex>\nvM=mid;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uNight;varying float vM;')
     .replace('#include <color_fragment>',`float k=floor(vM+.5);vec3 pc=vec3(1.);
#ifdef USE_COLOR
pc=vColor.rgb;
#endif
#ifdef USE_INSTANCING_COLOR
pc=vColor.rgb;
#endif
diffuseColor.rgb=k<.5?pc:k<1.5?vec3(.012,.016,.02):k<2.5?vec3(.016):k<3.5?vec3(.6):k<4.5?vec3(.72,.76,.8):k<5.5?vec3(.42,.012,.01):k<6.5?vec3(.018):k<7.5?vec3(.42,.43,.45):vec3(.8,.8,.77);`)
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=k<.5?.24:k<1.5?.04:k<2.5?.6:k<3.5?.16:k<5.5?.1:k<6.5?.85:k<7.5?.26:.5;').replace('#include <metalnessmap_fragment>','float metalnessFactor=k<.5?.12:k>2.5&&k<3.5?1.:k>6.5&&k<7.5?.9:0.;')
     .replace('#include <emissivemap_fragment>','if(k>3.5&&k<4.5)totalEmissiveRadiance+=vec3(1.,.9,.7)*uNight*5.;else if(k>4.5&&k<5.5)totalEmissiveRadiance+=vec3(1.,.04,.02)*(.05+uNight*2.2);else if(k<.5)totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.62,.28)*uNight*.16;')};return m};
  const cloth=c=>{const m=new THREE.MeshStandardMaterial({roughness:.86,side:THREE.DoubleSide,envMapIntensity:.8});m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.uniforms.tP={value:c.tP};s.uniforms.tN={value:c.tN};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 kc;varying vec4 vK;'+VAT).replace('#include <beginnormal_vertex>','vec3 objectNormal=vatN();').replace('#include <begin_vertex>','vec3 transformed=vatP();vK=kc;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vK;uniform float uNight;uniform vec3 uWarm;').replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=diffuseColor.rgb*uWarm*uNight*.42;').replace('#include <color_fragment>','vec3 tc=vec3(1.);\n#ifdef USE_INSTANCING_COLOR\ntc=vColor.rgb;\n#endif\n#ifdef USE_COLOR\ntc=vColor.rgb;\n#endif\ndiffuseColor.rgb=vK.rgb*mix(vec3(1.),tc,vK.a);')};m.customProgramCacheKey=()=>'cloth';return m};
  const lampG=kit([[new THREE.CylinderGeometry(.05,.09,4.6,6).translate(0,2.3,0),0x3a2f26],[box(.9,.06,.06,.4,4.5,0),0x3a2f26],[box(.24,.42,.24,.75,4.2,0),0xffc27a,3],[box(.3,.05,.3,.75,4.44,0),0x3a2f26]]);
  const inst=(g,m,n,sh=true)=>{const o=new THREE.InstancedMesh(g,m,n);o.frustumCulled=false;o.castShadow=sh;scene.add(o);return o};
  const mm=new THREE.Matrix4(),place=(o,i,x,z,a,s=1,y=.02)=>{mm.makeRotationY(-a);if(s!==1)mm.scale(new V3(s,s,s));mm.setPosition(x,y,z);o.setMatrixAt(i,mm)};
  const lamps=inst(lampG,kitM(),D.l.length);D.l.forEach(([x,z,a],i)=>place(lamps,i,x,z,a));

  /* ---------- paths ---------- */
  function path(P){const p=P.map(q=>[q[0],q[1]]),L=[0];for(let i=1;i<p.length;i++)L.push(L[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));let k=0;
    return{len:L.at(-1),at(d){d=clamp(d,0,L.at(-1)-.001);if(L[k]>d)k=0;while(L[k+1]<d)k++;const t=(d-L[k])/(L[k+1]-L[k]||1),q=p[k],r=p[k+1];return[lerp(q[0],r[0],t),lerp(q[1],r[1],t),Math.atan2(r[1]-q[1],r[0]-q[0])]}}}
  const smooth=(P,n=3)=>{for(let k=0;k<n;k++){const o=[P[0]];for(let i=0;i<P.length-1;i++){const a=P[i],b=P[i+1];o.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25],[a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75])}o.push(P.at(-1));P=o}return P};
  const side=(P,w)=>P.map((p,i)=>{const a=P[Math.max(0,i-2)],b=P[Math.min(P.length-1,i+2)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return[p[0]-(b[1]-a[1])/l*w,p[1]+(b[0]-a[0])/l*w]});
  const uturn=(a,b)=>{const c=[(a[0]+b[0])/2,(a[1]+b[1])/2],r=Math.hypot(a[0]-b[0],a[1]-b[1])/2,f=Math.atan2(a[1]-c[1],a[0]-c[0]),o=[];for(let i=1;i<8;i++){const t=f-Math.PI*i/8;o.push([c[0]+r*Math.cos(t),c[1]+r*Math.sin(t)])}return o};
  const main=[...D.r.north.slice().reverse(),...D.r.ring.slice(2)],go=side(main,1.75),back=side(main.slice().reverse(),1.75);
  const loop=path([...go,...uturn(go.at(-1),back[0]),...back,...uturn(back.at(-1),go[0]),go[0]]);
  const goLen=path(go).len;
  const RC=[48,139.8],arc=(a0,a1,r)=>{const o=[],n=Math.max(4,Math.ceil(Math.abs(a1-a0)/.2));for(let i=0;i<=n;i++){const t=a0+(a1-a0)*i/n;o.push([RC[0]+r*Math.cos(t),RC[1]+r*Math.sin(t)])}return o};
  const Gx=p=>[(p[0]/1.1613+700-1560)*.25,(p[1]/1.1613+1480-1160)*.25];
  const inR=smooth([[1800,345],[1640,415],[1560,452],[1470,440],[1405,400],[1345,362],[1290,330]].map(Gx)),outR=smooth([[1252,350],[1262,372],[1318,415],[1372,448],[1430,490],[1530,532],[1640,518],[1800,430]].map(Gx));
  const gateIn=path([...inR,...arc(.62,-5.05,11.8),...outR]);
  S.drive=[path([...go.slice(0,1)])];

  // near ones are drawn in full, far ones light; the lists are sorted again every frame
  const pool=(mk,lk,mt,N,tu,near)=>{const L=[[mk,1],[lk,0]].map(([g0,full])=>{const g=g0(),o=inst(g,mt,N,false);o.setColorAt(0,new THREE.Color(1,1,1));const sh=shadowOf(g,o,!!tu,tu);return{g,o,sh,n:0}});
    return{L,begin(){L[0].n=L[1].n=0},put(m,c,an){const dx=m.elements[12]-cam.position.x,dy=cam.position.y,dz=m.elements[14]-cam.position.z,d=dx*dx+dy*dy+dz*dz;if(mode==='walk'&&d<6)return;const l=L[d<near*near?0:1],i=l.n++;l.o.setMatrixAt(i,m);l.o.setColorAt(i,c);an&&an(l.g,i)},end(){for(const l of L){l.o.count=l.sh.count=l.n;l.o.visible=l.sh.visible=l.n>0;l.o.instanceMatrix.needsUpdate=l.o.instanceColor.needsUpdate=true;tu&&CW.flush(l.g)}}}};
  const carN=phone?46:74,carMt=carM(),carK=['suv','sedan'].map(k=>pool(()=>CW.geoK(k),()=>CW.lowK(k),carMt,carN,null,phone?38:75)),carL=Array.from({length:carN},()=>({m:new THREE.Matrix4(),c:new THREE.Color()}));
  const cars={count:carN,setMatrixAt(i,m){carL[i].m.copy(m).elements[13]=.055},getMatrixAt(i,m){m.copy(carL[i].m)},setColorAt(i,c){carL[i].c.copy(c)},up(){carK.forEach(p=>p.begin());carL.forEach((c,i)=>carK[i*7%5<3?0:1].put(c.m,c.c));carK.forEach(p=>p.end())}},col=[0xf4f4f2,0xdedfe0,0xaeb3b8,0x24282d,0x15171a,0x7c1f1f,0x2b4a78,0xc9b998,0xffffff,0x565b60],cc=new THREE.Color();
  const nl=phone?18:26,ng=5,parked=cars.count-nl-ng;for(let i=0;i<cars.count;i++)cars.setColorAt(i,cc.setHex(col[Math.floor(rnd()*col.length)]));
  { // parked under the shades
    const rows=[[[440,200],[262,355]],[[628,168],[345,405]],[[780,160],[434,448]],[[1144,493],[880,712]]],spots=[];
    for(const [p,q] of rows){const a=Gx(p),b=Gx(q),L=Math.hypot(b[0]-a[0],b[1]-a[1]),t=[(b[0]-a[0])/L,(b[1]-a[1])/L];for(let d=4;d<L-4;d+=2.9)for(const s of[-1,1])if(rnd()<.62)spots.push([a[0]+t[0]*d-t[1]*3.4*s,a[1]+t[1]*d+t[0]*3.4*s,Math.atan2(t[1],t[0])+Math.PI/2*s])}
    for(let i=spots.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[spots[i],spots[j]]=[spots[j],spots[i]]}
    for(let i=0;i<parked;i++){const s=spots[i%spots.length];place(cars,nl+ng+i,s[0],s[1],s[2])}}
  const shM=new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:.30,depthWrite:false,map:(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,6,32,32,31);g.addColorStop(0,'#fff');g.addColorStop(1,'#000');x.fillStyle=g;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})()});shM.alphaMap=shM.map;shM.map=null;
  const blob=inst(new THREE.PlaneGeometry(5.6,2.9).rotateX(-Math.PI/2),shM,cars.count+1,false);for(let i=0;i<parked;i++){cars.getMatrixAt(nl+ng+i,mm);mm.elements[13]=.07;blob.setMatrixAt(nl+ng+i,mm)}

  /* ---------- crisp roads, promenade and cycle track on top of the plan picture ---------- */
  function ribbon(P,w0,w1,y,kind){const L=side(P,w0),R=side(P,w1),V=[],Q=[],I=[];let d=0;P.forEach((p,i)=>{if(i)d+=Math.hypot(p[0]-P[i-1][0],p[1]-P[i-1][1]);V.push(L[i][0],y,L[i][1],R[i][0],y,R[i][1]);Q.push(w0,d,w1,d);if(i){const b=i*2;I.push(b-2,b-1,b+1,b-2,b+1,b)}});
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(V,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(Q,2));g.setAttribute('normal',new THREE.Float32BufferAttribute(V.map((_,i)=>i%3===1?1:0),3));g.setIndex(I);
    const m=new THREE.MeshStandardMaterial({roughness:.93,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});m.customProgramCacheKey=()=>'ribbon-'+kind;m.onBeforeCompile=s=>{Object.assign(s.uniforms,U,{uGlow:{value:T.glow},uB:{value:new THREE.Vector4(...D.b)}});
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vQ;varying vec3 vWp;').replace('#include <begin_vertex>','#include <begin_vertex>\nvQ=uv;vWp=position;');
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D uGlow,uNoise;uniform vec4 uB;uniform float uNight;uniform vec3 uWarm;varying vec2 vQ;varying vec3 vWp;\nfloat bar(float x,float w){float a=fwidth(x);return 1.-smoothstep(w-a,w+a,abs(x));}')
        .replace('#include <map_fragment>',`float n=texture2D(uNoise,vWp.xz*.85).b,n2=texture2D(uNoise,vWp.xz*.05).g;vec3 c;
          ${kind==='road'?`c=vec3(.125,.123,.12)*(.72+.5*n+.18*n2);float ds=smoothstep(.0,.03,mod(vQ.y,9.)-5.6);c=mix(c,vec3(.72),bar(vQ.x,.075)*ds*.9);float e=abs(vQ.x);c=mix(c,vec3(.62),bar(e-3.32,.06)*.8);c=mix(c,vec3(.44,.39,.33)*(.85+.3*n),smoothstep(3.62,3.66,e));`
          :kind==='prom'?`vec2 g=vec2(vQ.x/.9,vQ.y/.6);g.x+=.5*mod(floor(g.y),2.);vec2 f=abs(fract(g)-.5);vec2 aw=fwidth(g);float fade=clamp(1.-max(aw.x,aw.y)*1.6,0.,1.);float j=max(smoothstep(.47-aw.x,.49,f.x),smoothstep(.455-aw.y,.48,f.y))*fade;float h=fract(sin(dot(floor(g),vec2(12.7,78.3)))*4375.5);c=mix(vec3(.36,.30,.235),vec3(.43,.365,.29),mix(.5,h,fade))*(.82+.36*n);c*=1.-j*.42;c=mix(c,vec3(.56,.48,.37)*(.9+.2*n),smoothstep(2.72,2.76,abs(vQ.x)));`
          :`float u=vQ.x-7.9;c=(u>0.?vec3(.30,.085,.07):vec3(.055,.135,.28))*(.78+.44*n);c=mix(c,vec3(.7),bar(u,.05)*.9);float e=abs(u);c=mix(c,vec3(.7),bar(e-1.48,.04)*.8);`}
          diffuseColor.rgb=c;`)
        .replace('#include <emissivemap_fragment>','vec2 gq=(vWp.xz-uB.xy)/(uB.zw-uB.xy);totalEmissiveRadiance+=(diffuseColor.rgb+.02)*uWarm*uNight*texture2D(uGlow,vec2(gq.x,1.-gq.y)).r*2.6;')};
    const o=new THREE.Mesh(g,m);o.receiveShadow=true;o.frustumCulled=false;scene.add(o);return o}
  ribbon(main,-3.95,3.95,.05,'road');ribbon(prom.slice(3),-3.0,3.0,.045,'prom');
  { // the blue and red track runs outside the ring road, away from the entrances
    const ok=main.map((p,i)=>!(p[1]>72&&p[0]>-190&&p[0]<190)&&!(Math.hypot(p[0]+196,p[1]+162)<30)),run=[];main.forEach((p,i)=>{if(ok[i])(ok[i-1]?run.at(-1):run[run.push([])-1]).push(p)});run.filter(q=>q.length>20).forEach(q=>ribbon(q,6.4,9.4,.045,'track'))}

  /* ---------- people ---------- */
  const promP=path(prom),PZ=[[230,-152,17],[262,-128,14],[205,-172,10],[-228,120,12],[-190,70,9],[36,28,10],[150,-52,10]],TH=[0xffffff,0xffffff,0xf4efe2,0xfafafa],AB=[0xffffff,0xffffff,0x9aa0b8,0xc8a890],GU=[0x5f86ad,0xffffff,0x7d9a78,0xb0563f,0x3e4a63,0xe0c89a],KD=[0xd8492f,0x3b7dc4,0xf0b93a,0x57a86c,0xe58ab0];
  const folk={},man=(k,n)=>folk[k]=folk[k]||pool(()=>CW.geoP(k,n),()=>CW.lowP(k,n),cloth(CW.P[k]),n,{tP:{value:CW.P[k].tP},tN:{value:CW.P[k].tN}},phone?22:42);
  const mq=new THREE.Matrix4(),sv=new V3(),placeP=(k,x,z,a,s,c,an,y=.05)=>{mq.makeRotationY(Math.PI/2-a);if(s!==1)mq.scale(sv.set(s,s,s));mq.setPosition(x,y,z);folk[k].put(mq,c,an)};
  let FL=null;const W=[];{const nw=phone?26:52,ng2=phone?9:18,add=(k,o)=>W.push({k,...o}),pick=()=>{const q=rnd();return q<.42?'thobe':q<.66?'abaya':'guest'};
    // walkers: alone, as couples and as families, keeping to the sides of the promenade
    for(let i=0;i<nw;i++){const v=(rnd()<.5?-1:1)*(1.05+rnd()*.35),d=rnd()*promP.len,o=Math.sign(v)*(.9+rnd()*1.3),q=rnd();if(q<.5){add('thobe',{d,v,o});add('abaya',{d:d+.1,v,o:o+Math.sign(o)*.85});if(q<.28){add('child',{d:d-.15,v,o:o-Math.sign(o)*.7})}i+=1}else if(q<.62&&i<nw-2)add('player',{d,v:v*2.5,o:o*.4});else add(pick(),{d,v,o})}
    // people standing and talking in small groups, facing each other
    for(let i=0;i<ng2;i++){const p=PZ[i%PZ.length],a=rnd()*6.3,R=Math.sqrt(rnd())*p[2],x=p[0]+Math.cos(a)*R,z=p[1]+Math.sin(a)*R,n=2+Math.floor(rnd()*2.4),t=rnd()*6.3,k0=pick();for(let j=0;j<n;j++){const b=t+j/n*6.283;add(rnd()<.7?k0:pick(),{x:x+Math.cos(b)*.62,z:z+Math.sin(b)*.62,a:b+Math.PI+(rnd()-.5)*.5})}}
    // children playing
    for(let i=0;i<(phone?5:10);i++){const p=PZ[i%PZ.length];add('child',{c:[p[0]+(rnd()-.5)*6,p[1]+(rnd()-.5)*6],r:1.6+rnd()*2.4,a:rnd()*6.3,v:(rnd()<.5?-1:1)*(2+rnd()*.7)})}}
  const TC={thobe:TH,abaya:AB,guest:GU,child:KD,player:[0x2f6db5,0xe8e8e8,0x30353c]};for(const k in TC)man(k,W.filter(w=>w.k===k).length+(k==='player'?17:8));W.forEach(w=>{const C=TC[w.k];w.col=new THREE.Color(C[Math.floor(rnd()*C.length)]);w.ph=rnd();w.s=.95+rnd()*.09});
  // football: two teams of eight and a referee
  const fA=[(640-1560)*.25,(1030-1160)*.25],fB=[(888-1560)*.25,(1140-1160)*.25],fC=[(690-1560)*.25,(1462-1160)*.25],pt=(u,v)=>[fA[0]+(fB[0]-fA[0])*u+(fC[0]-fB[0])*v,fA[1]+(fB[1]-fA[1])*u+(fC[1]-fB[1])*v];
  S.pt=pt;S.pitch=pt(.5,.5);const F0=pt(.5,.08),F1=pt(.5,.92);
  const team=[0xc4201a,0xf6f6f6].map((c,t)=>[new THREE.Color(c),new THREE.Color(t?0x2f9a4f:0xe08a1c)]),base=[[.5,.03],[.25,.2],[.75,.2],[.5,.27],[.2,.42],[.8,.42],[.42,.5],[.6,.46]],PLY=[0,1].flatMap(t=>base.map(([u,v],i)=>({t,i,hu:u,hv:t?1-v:v,u,v:t?1-v:v,a:0})));
  const ballM=new THREE.Mesh(new THREE.SphereGeometry(.24,12,8),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.4}));scene.add(ballM);const ball={u:.5,v:.5,fu:.5,fv:.5,tu:.5,tv:.5,t:1,T:1,h:0,o:0};
  function football(dt){const t0=U.uTime.value;ball.t+=dt/ball.T;if(ball.t>=1){const own=PLY[ball.o],mates=PLY.filter(p=>p.t===(rnd()<.8?own.t:1-own.t)&&p!==own),w=mates.map(p=>1/(.08+Math.abs(Math.hypot((p.u-ball.u)*62,(p.v-ball.v)*105)-19)/19)+(own.t?ball.v-p.v:p.v-ball.v)*3);let r=rnd()*w.reduce((a,b)=>a+Math.max(.1,b),0),j=0;while(j<w.length-1&&(r-=Math.max(.1,w[j]))>0)j++;const m=mates[j];ball.fu=ball.u;ball.fv=ball.v;ball.tu=clamp(m.u+(rnd()-.5)*.06,.05,.95);ball.tv=clamp(m.v+(own.t?-.04:.04),.05,.95);const d=Math.hypot((ball.tu-ball.fu)*62,(ball.tv-ball.fv)*105);ball.T=.7+d/15;ball.h=d>22?3.2:.2;ball.t=0;ball.o=PLY.indexOf(m)}
    const e=1-(1-ball.t)**1.5;ball.u=lerp(ball.fu,ball.tu,e);ball.v=lerp(ball.fv,ball.tv,e);const q=pt(ball.u,ball.v);ballM.position.set(q[0],.26+ball.h*4*ball.t*(1-ball.t),q[1]);
    PLY.forEach((p,k)=>{const on=k===ball.o,tu=on?ball.tu:p.hu+(ball.u-.5)*.35,tv=on?ball.tv:p.i?p.hv+(ball.v-.5)*.55:p.hv,dx=(tu-p.u)*62,dz=(tv-p.v)*105,d=Math.hypot(dx,dz),v=Math.min(d*1.4,on?7:4.2)*dt;if(d>.3){p.u+=dx/d*v/62;p.v+=dz/d*v/105;const a=pt(p.u,p.v),b=pt(p.u+dx/62*.01,p.v+dz/105*.01);p.a=Math.atan2(b[1]-a[1],b[0]-a[0])}const s=pt(p.u,p.v);const mv=d>.3?v/Math.max(dt,1e-4):0;p.m=(p.m||0)+((mv>.6?1:0)-(p.m||0))*Math.min(1,dt*5);p.ph=(p.ph||k*.13)+Math.max(mv,1.2)*dt/2.5;placeP('player',s[0],s[1],p.a,1,team[p.t][p.i?0:1],(g,i)=>CW.anim(g,'player',i,'run',p.ph,'idle',t0*.25+k*.17,1-p.m))})}

  /* ---------- boats and gulls ---------- */
  const boatG=kit([[prof([[-4.5,1.2],[-4,.1],[3.4,.1],[5.4,1.4]],1.6,2.6,.6),0xf8f8f6],[new THREE.CylinderGeometry(.06,.08,13,6).translate(.4,7,0),0xd8d8d8]]),sailS=new THREE.Shape([[.2,2],[.2,13],[-4.2,2.2]].map(p=>new THREE.Vector2(...p))),jibS=new THREE.Shape([[.7,2],[.7,11.5],[4.9,1.9]].map(p=>new THREE.Vector2(...p)));
  const boats=[[150,.4,240],[330,2.2,-60],[520,1.1,90]].map(([d,r,s])=>{const g=new THREE.Group();g.add(new THREE.Mesh(boatG,kitM()));for(const q of[sailS,jibS])g.add(new THREE.Mesh(new THREE.ShapeGeometry(q),new THREE.MeshStandardMaterial({color:0xffffff,side:THREE.DoubleSide,roughness:.8,emissive:0x222222})));g.userData={d,r,s};scene.add(g);return g});
  const wing=new THREE.BufferGeometry();wing.setAttribute('position',new THREE.Float32BufferAttribute([0,0,.25,0,0,-.2,1.1,.25,-.15,0,0,.25,-1.1,.25,-.15,0,0,-.2],3));const gulls=inst(wing,new THREE.MeshBasicMaterial({color:0xf3f1ec,side:THREE.DoubleSide}),18,false);

  const c9=villas.filter(v=>v.c===9),c9c=[c9.reduce((s,v)=>s+v.x,0)/c9.length,c9.reduce((s,v)=>s+v.z,0)/c9.length];S.c9=c9c;
  /* ---------- time of day ---------- */
  const H=h=>new THREE.Color().setHex(h),K=[ // t, elevation, azimuth, sun, sun power, top, horizon, cloud, hemisphere sky/ground, power, night, exposure, fog
    {t:0,el:41,az:122,s:H(0xfff1dc),p:3.6,top:H(0x2a69b8),hor:H(0xb9d2e6),cl:H(0xffffff),h:H(0xbcd6f5),g:H(0xd0ab7c),hp:.80,n:0,ex:.80},
    {t:.5,el:9,az:222,s:H(0xffab62),p:3.3,top:H(0x4a6fae),hor:H(0xffc494),cl:H(0xffc6a2),h:H(0xa9b7e0),g:H(0xb08560),hp:.62,n:.35,ex:.86},
    {t:.68,el:1.5,az:236,s:H(0xff7d42),p:1.0,top:H(0x2b3f7c),hor:H(0xf08a68),cl:H(0xd98a86),h:H(0x7c86c4),g:H(0x5b4a50),hp:.72,n:.85,ex:1.05},
    {t:1,el:34,az:150,s:H(0x9db8ff),p:.42,top:H(0x050d26),hor:H(0x1a2c55),cl:H(0x1c2747),h:H(0x4a62a8),g:H(0x1e2030),hp:.42,n:1,ex:1.12}];
  let tod=-1,want=0,envAt=-9;const mix=(a,b,k)=>a.clone().lerp(b,k);
  function setTime(t){tod=t;let i=0;while(i<K.length-2&&t>K[i+1].t)i++;const A=K[i],B=K[i+1],k=clamp((t-A.t)/(B.t-A.t),0,1),night=i===2;
    const el=(night?(k<.5?lerp(A.el,-6,k*2):lerp(4,B.el,k*2-1)):lerp(A.el,B.el,k))*Math.PI/180,az=(night?(k<.5?A.az:B.az):lerp(A.az,B.az,k))*Math.PI/180,p=night?(k<.5?A.p*(1-k*2):B.p*(k*2-1)):lerp(A.p,B.p,k);
    const E1=trueSun&&trueSun.el>-3?Math.max(1.2,trueSun.el)*Math.PI/180:el,A1=trueSun&&trueSun.el>-3?trueSun.az*Math.PI/180:az,dir=new V3(Math.cos(E1)*Math.sin(A1),Math.sin(E1),-Math.cos(E1)*Math.cos(A1));sun.target.position.set(20,0,10);sun.position.copy(sun.target.position).addScaledVector(dir,1000);sun.color.copy(night?(k<.5?A.s:B.s):mix(A.s,B.s,k));sun.intensity=Math.max(0,p);
    seaU.uSun.value.copy(dir);seaU.uSunC.value.copy(sun.color).multiplyScalar(clamp(p/3,0,1)*(night&&k>.5?.35:1));skyU.uTop.value.copy(mix(A.top,B.top,k));seaU.uSky.value.copy(skyU.uTop.value);seaU.uHor.value.copy(mix(A.hor,B.hor,k));skyU.uCl.value.copy(mix(A.cl,B.cl,k));
    hemi.color.copy(mix(A.h,B.h,k));hemi.groundColor.copy(mix(A.g,B.g,k));hemi.intensity=lerp(A.hp,B.hp,k);U.uNight.value=lerp(A.n,B.n,k);ren.toneMappingExposure=lerp(A.ex,B.ex,k);seaU.uL.value=t<.5?lerp(1,.42,t*2):lerp(.42,.09,clamp((t-.5)/.4,0,1));scene.fog.color.copy(seaU.uHor.value);shM.opacity=lerp(.42,.25,U.uNight.value);
  }
  // reflections and sun shadows are costly, so they follow the light in small steps instead of every frame
  let shAt=-9,wait=0;
  function refresh(dt){wait+=dt;const settled=Math.abs(tod-want)<.0005,de=Math.abs(tod-envAt),ds=Math.abs(tod-shAt);
    if(de>.05||(settled&&de>0&&wait>.6)){envAt=tod;const o=envT;envT=pm.fromScene(envS,0,.1,100);scene.environment=envT.texture;scene.environmentIntensity=lerp(.30,.26,U.uNight.value);o&&o.dispose();shAt=-9;wait=0;if(settled)envAt=tod}
    if(shAt<-1||(wait>.09&&ds>.006)||(settled&&ds>0&&wait>.3)){shAt=tod;ren.shadowMap.needsUpdate=true;wait=0}}
  S.time=t=>{want=t};S.getTime=()=>tod;

  /* ---------- camera ---------- */
  const ctl=new OrbitControls(cam,canvas);Object.assign(ctl,{enableDamping:true,dampingFactor:.055,minDistance:14,maxDistance:1150,maxPolarAngle:1.49,screenSpacePanning:false,rotateSpeed:.55,zoomSpeed:.8,panSpeed:.8,zoomToCursor:true});
  let fly=null,ft=0,seg=0,sd0=0,idle=0,yaw=0,pitch=0;const keys=new Set();
  const stop=()=>{fly=null;if(mode!=='orbit'&&mode!=='walk'){mode='orbit';ctl.target.copy(look);S.onMode&&S.onMode('orbit')}};
  const look=new V3();
  const fit=()=>cam.aspect<.8?1.55:cam.aspect<1.2?1.22:1;
  S.go=(tx,tz,dist,az,el,sec=2.8,ty=3)=>{stop();if(mode==='walk')S.walk(false);dist*=fit();const t=new V3(tx,ty,tz),p=new V3(tx+dist*Math.cos(el)*Math.sin(az),ty+dist*Math.sin(el),tz+dist*Math.cos(el)*Math.cos(az)),far=cam.position.distanceTo(p);fly={a:cam.position.clone(),b:p,c:ctl.target.clone(),d:t,k:0,s:sec*clamp(.6+far/600,.6,1.5),up:Math.min(110,far*.16)}};
  S.vals=(id,a,k)=>{const q=S.villas.find(z=>z.id===id);if(!q)return;q.im.userData.ip.setXYZW(q.i,a[0],a[1],a[2],a[3]);q.im.userData.it.setX(q.i,k);q.im.userData.ip.needsUpdate=q.im.userData.it.needsUpdate=true};S.shade=on=>{pick.forEach(o=>o.castShadow=on);ren.shadowMap.needsUpdate=true};
  S.home=(s=3)=>cam.aspect<.8?S.go(20,10,500,-1.12,.78,s):S.go(42,38,690,.42,.62,s);
  S.villa=v=>{const f=v.a+Math.PI;let dx,dz; // stand on the street side
    if(v.t==='X'){dx=Math.cos(f);dz=Math.sin(f)}else{const s=v.t==='C'?1:-1;const uy=[-Math.sin(v.a)*(v.f?-1:1),Math.cos(v.a)*(v.f?-1:1)];dx=uy[0]*s;dz=uy[1]*s}
    S.sel=v;S.go(v.x,v.z,45,Math.atan2(dx,dz)+.42,.46,2.6,.5);ring.position.set(v.x,.25,v.z);ring.visible=true;ring.scale.setScalar(v.t==='X'?1.35:1)};
  const ring=new THREE.Mesh(new THREE.RingGeometry(13.6,14.3,72).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xffd58a,transparent:true,opacity:.9,depthWrite:false}));ring.visible=false;scene.add(ring);S.unselect=()=>{ring.visible=false;S.sel=null};
  const tour=[[[520,120,-520],[250,5,-150],.0],[[372,34,-300],[235,6,-165],.05],[[262,17,-190],[170,5,-95],.12],[[168,14,-85],[80,4,10],.2],[[70,15,24],[-60,4,40],.28],[[-60,20,62],[-215,3,60],.36],[[-150,34,150],[-224,1,38],.42],[[-250,30,170],[-130,6,205],.48],[[-60,46,300],[10,8,205],.52],[[110,20,238],[40,8,150],.56],[[80,9,176],[20,7,125],.62],[[30,14,92],[36,4,20],.7],[[40,40,-30],[140,4,-60],.8],[[150,60,-10],[240,4,-150],.9],[[330,120,80],[120,0,-40],1],[[190,300,430],[40,0,10],1]].map(([p,l,t])=>({p:new V3(...p),l:new V3(...l),t}));
  const cp=new THREE.CatmullRomCurve3(tour.map(k=>k.p),false,'centripetal'),cl=new THREE.CatmullRomCurve3(tour.map(k=>k.l),false,'centripetal'),TD=62;
  S.tour=()=>{S.unselect();if(mode==='walk')S.walk(false);stop();mode='tour';ft=0;S.onMode&&S.onMode('tour')};
  S.stop=stop;S.mode=()=>mode;
  /* arriving at a villa: down from the street, past the neighbours, to its own front door */
  const OF={"A": [-2.5411, 11.7342], "B": [6.7062, 4.9998], "C": [-8.6801, -6.7905], "X": [7.533, 8.0038]},KM=.25/.2655,AR={A:{p:[[13.5,36,6.5],[12.5,29,2.6],[11.8,24,1.75],[11.4,20,1.7],[11.2,16.6,1.68],[10.7,14,1.68],[9.4,12.95,1.68],[7.3,12.9,1.68]],d:[5.7,12.9]},B:{p:[[13,30,6.5],[9.6,23,2.6],[7.0,18.4,1.75],[5.95,14.6,1.7],[5.98,12,1.68],[6.4,10.4,1.68],[6.5,9.2,1.68]],d:[6.5,7.8]},C:{p:[[6.5,31,6.5],[9.6,24,2.6],[10.9,19,1.75],[11.2,15,1.7],[11.35,12.6,1.68],[11.35,11.5,1.68]],d:[11.35,10.2]},X:{p:[[12,37,7],[7.4,30,2.8],[5.1,25,1.75],[4.95,21,1.7],[5.35,18.5,1.68],[7.6,17.75,1.68],[8.1,17.35,1.68]],d:[8.15,15.9]}};
  let arr=null,dead=false,trueSun=null,sunK=0,envL=0;const w2=(v,x,y)=>{const q={A:[x,-y],B:[-x,-y],C:[x,y],X:[-y,-x]}[v.t],a=q[0]*KM+OF[v.t][0],b=q[1]*KM+OF[v.t][1],s=v.f?-1:1,c=Math.cos(v.a),n=Math.sin(v.a);return[v.x+a*c-b*n*s,v.z+a*n+b*c*s]};
  S.arrive=(id,sec,done)=>{const v=S.villas.find(q=>q.id===id);if(!v)return false;S.unselect();stop();const A=AR[v.t];
    // start where nothing stands in the way: not over a neighbour, not inside a tree
    const RC={A:[-4.2,10.7,-1,26.5],B:[-3.2,18.2,-3,18.3],C:[-3,18.8,-3.2,19],X:[-6,20.3,-2.6,25.6]},inv=(o,x,z)=>{const dx=x-o.x,dz=z-o.z,c=Math.cos(o.a),n=Math.sin(o.a),a=(dx*c+dz*n-OF[o.t][0])/KM,b=((o.f?-1:1)*(dz*c-dx*n)-OF[o.t][1])/KM;return{A:[a,-b],B:[-a,-b],C:[a,b],X:[-b,-a]}[o.t]};
    const nb=S.villas.filter(o=>o!==v&&Math.hypot(o.x-v.x,o.z-v.z)<75),tr=D.t.filter(q=>Math.hypot(q[0]-v.x,q[1]-v.z)<60),mk=(k,sx,nr)=>A.p.map((q,i)=>{const b=A.p[2],f=i<2?k:1,w=w2(v,b[0]+(q[0]-b[0])*(i<2?sx:1)-(v.t==='A'&&i<7?nr*(i<6?1:.3):0),b[1]+(q[1]-b[1])*f);return new V3(w[0],i<2?lerp(1.8,q[2]*.96,Math.min(1,k*1.15)):q[2]*.96,w[1])});
    const cost=P=>{const cv=new THREE.CatmullRomCurve3(P,false,'centripetal');let c=0;for(let i=0;i<=14;i++){const q=cv.getPoint(i/14*.6);for(const o of nb){const l=inv(o,q.x,q.z),R=RC[o.t];if(l[0]>R[0]&&l[0]<R[1]&&l[1]>R[2]&&l[1]<R[3]&&!(o.t==='B'&&l[0]<-.6&&l[1]>8.8)&&!(o.t==='C'&&l[0]<3.6&&l[1]>12.6&&l[0]>-2.4))c+=5}for(const t of tr){const d=Math.hypot(t[0]-q.x,t[1]-q.z);if(d<3)c+=3-d}}const a=P[0],b=w2(v,7,14);for(const t of tr)for(let k=0;k<.5;k+=.06){const d=Math.hypot(t[0]-lerp(a.x,b[0],k),t[1]-lerp(a.z,b[1],k));if(d<2.6){c+=(2.6-d)*1.2*(1-k);}}return c};
    let P=null,bc=1e9;for(const k of[1,.8,.6,.42,.25])for(const sx of[1,2.6,-1.4,4.5,-3.5])for(const nr of v.t==='A'?[0,1.1,2.1]:[0]){const q=mk(k,sx,nr),c=cost(q)+nr*.5+(1-k)*.9+Math.abs(sx-1)*.12;if(c<bc-1e-6){bc=c;P=q}}S.arCost=bc;S.arN=nb.map(o=>[o.id,P.map(q=>inv(o,q.x,q.z).map(x=>+x.toFixed(1)))]).filter(q=>q[1].some(l=>{const o=S.villas.find(z=>z.id===q[0]),R=RC[o.t];return l[0]>R[0]&&l[0]<R[1]&&l[1]>R[2]&&l[1]<R[3]}));
    {const a=w2(v,5,10),b=w2(v,5,11);K[0].az=(Math.atan2(b[0]-a[0],-(b[1]-a[1]))+(v.f?-.62:.62)*(v.t==='A'?1.5:1)*(v.t==='A'||v.t==='C'?-1:1))*180/Math.PI;K[0].el=39;K[0].ex=.94;setTime(0);want=0;envAt=-9;refresh(1);ren.shadowMap.needsUpdate=true}
    const dr=w2(v,...A.d),cc=w2(v,...({A:[4,10],B:[7,6],C:[8.5,7],X:[8,9]}[v.t]));
    const f=A.p[2][1]+1.6,x0=A.p[2][0],l0=w2(v,x0-17,f),l1=w2(v,x0+17,f),len=Math.hypot(l1[0]-l0[0],l1[1]-l0[1]),wc=h=>new THREE.Color(h),ad=(k,u,vv,o,c)=>W.push({k,ln:[...l0,...l1],len,d:u*len,v:vv,o,ph:rnd(),s:1,col:wc(c)});
    const drawn=()=>{ad('thobe',.30,1.1,.4,0xffffff);ad('abaya',.305,1.1,1.25,0xffffff);ad('child',.29,1.1,2.0,0xd8492f);ad('guest',.16,-1.2,2.4,0x5f86ad);ad('thobe',.55,-1.05,-1.2,0xffffff);st('thobe',gx,gy+1.2,gx+.2,gy-.2,0xffffff);st('guest',gx+.15,gy-.1,gx,gy+1.2,0x7d9a78)};
    const st=(k,x,y,tx,ty,c)=>{const a=w2(v,x,y),b=w2(v,tx,ty);W.push({k,x:a[0],z:a[1],a:Math.atan2(b[1]-a[1],b[0]-a[0]),ph:rnd(),s:1,col:wc(c)})},[gx,gy]={A:[13.7,19.6],B:[9.4,15.6],C:[13,14.4],X:[2.7,20.6]}[v.t];
    /* real people from the small film; the drawn figures come only if the film cannot play */
    if(FL){FL.kill();scene.remove(FL.g);FL=null}if(still)drawn();else{const L=shU.uL.value.copy(sun.position).sub(sun.target.position).normalize(),F=FL=realFolk(THREE,root+'data/ppl1.mp4',{host:canvas.parentNode,gy:.05,sun:[-L.x/L.y,-L.z/L.y],tint:[1.02,.975,.915]}),dx=(l1[0]-l0[0])/len,dz=(l1[1]-l0[1])/len,ow=w2(v,x0,f+1),o0=w2(v,x0,f),sg=Math.sign((ow[0]-o0[0])*-dz+(ow[1]-o0[1])*dx)||1,R0=len/2,at=(k,u,o,vv=0,q)=>F.add(k,{x:(u-.5)*len,z:o*sg,v:vv,R:R0,...q});F.g.position.set((l0[0]+l1[0])/2,.05,(l0[1]+l1[1])/2);F.g.rotation.y=Math.atan2(-dz,dx);F.g.updateMatrixWorld(true);
     at('man',.22,.4,1);at('elder',.19,.9,1,{q:1.1});at('abaya',.66,1.7,-1);at('boy',.69,2.2,-1,{q:1.1});at('guest',.9,-.7,-1);const pl=(k,x,y,dim)=>{const a=w2(v,x,y),q=F.g.worldToLocal(new V3(a[0],.05,a[1]));F.add(k,{x:q.x,z:q.z,y:0,v:0,dim})};pl('hello',gx+(v.t==='X'?-.9:v.t==='B'?-.5:.9),gy+.7,v.t==='B'?0:.62);at('ball',v.t==='X'?.86:.14,4.2);
     scene.add(F.g);F.load();setTimeout(()=>{if(!dead&&FL===F&&!(F.film&&!F.film.paused)){F.kill();scene.remove(F.g);FL=null;drawn()}},5000)}
    const cv=new THREE.CatmullRomCurve3(P,false,'centripetal');cv.arcLengthDivisions=400;arr={w:4,ex:ren.toneMappingExposure,cv,t:0,sec,d:new V3(dr[0],1.55,dr[1]),c:new V3(cc[0],3.2,cc[1]),done,mx:0,my:0};mode='arrive';ctl.enabled=false;cam.fov=cam.aspect<.8?70:52;cam.updateProjectionMatrix();cam.position.copy(P[0]);look.copy(arr.c);cam.lookAt(look);return true};
  /* the true sun over Al Khafji (28.43 N, 48.49 E, UTC+3): d = day of the year, h = local clock hour. The top of the site plan is taken as north. */
  const NORTH=0; // degrees that true north lies clockwise from the top of the site plan; to be confirmed on site
  S.sunAt=(d,h)=>{const R=Math.PI/180,g=2*Math.PI/365*(d-1+(h-12)/24),eq=229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)-.014615*Math.cos(2*g)-.040849*Math.sin(2*g)),de=.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)+.000907*Math.sin(2*g)-.002697*Math.cos(3*g)+.00148*Math.sin(3*g),ha=((h*60+eq+4*48.49-180)/4-180)*R,la=28.43*R,se=Math.sin(la)*Math.sin(de)+Math.cos(la)*Math.cos(de)*Math.cos(ha),el=Math.asin(se),az=Math.atan2(-Math.sin(ha),Math.tan(de)*Math.cos(la)-Math.sin(la)*Math.cos(ha));return{el:el/R,az:((az/R)+720-NORTH)%360,t:((az/R)+360)%360}};
  S.sun=(d,h)=>{const q=S.sunAt(d,h),e=q.el;trueSun=q;sun.shadow.normalBias=.35+Math.max(0,30-Math.max(e,2))*.028;want=tod=e>14?0:e>2?lerp(.55,0,(e-2)/12):e>-6?lerp(.80,.55,(e+6)/8):1;setTime(tod);const k=Math.round(e)+Math.round(q.az/3)*100;if(k!==sunK){sunK=k;shAt=-9;envAt=Math.abs(tod-envL)>.08?-9:envAt;if(envAt===-9)envL=tod}return q};S.sunOff=t=>{trueSun=null;sun.shadow.normalBias=.35;sunK=0;S.time(t||0)};
  const AN=x=>String(x).replace(/\d/g,c=>'٠١٢٣٤٥٦٧٨٩'[c]),hm=(h,ar)=>{const m=Math.round(h*60),H=Math.floor(m/60)%24,q=(H%12||12)+':'+String(m%60).padStart(2,'0');return ar?AN(q)+(H<12?' ص':' م'):q+(H<12?' am':' pm')};
  S.sunDay=d=>{let a=null,b=null;for(let h=3;h<21;h+=1/60){const u=S.sunAt(d,h).el>-.83;if(u&&a==null)a=h;if(u)b=h}return[a,b]};
  /* does another villa, or a wing of this one, stand between the window and the sun? walls only: trees and garden walls are not counted */
  let WF=null;const shadeOf=(a,y,near)=>{if(!FP)return()=>false;WF=WF||villas.map(v=>({v,R:FP[v.t].flatMap((fl,f)=>fl.map(r=>{const p=[];for(let i=0;i<r.length;i+=2)p.push(w2(v,r[i],r[i+1]));return{h:f?7.3:3.9,p}}))}));const L=WF.filter(w=>Math.hypot(w.v.x-a[0],w.v.z-a[1])<near).flatMap(w=>w.R);
    return(dx,dz,te)=>{for(const r of L){const top=(r.h-y)/te;if(top<=0)continue;for(let i=0,n=r.p.length;i<n;i++){const A=r.p[i],B=r.p[(i+1)%n],ex=B[0]-A[0],ez=B[1]-A[1],d=dx*ez-dz*ex;if(Math.abs(d)<1e-9)continue;const ox=A[0]-a[0],oz=A[1]-a[1],t=(ox*ez-oz*ex)/d,u=(ox*dz-oz*dx)/d;if(t>.7&&t<top&&u>=0&&u<=1)return true}}return false}};
  /* when the sun can reach a window: q=[x,y,nx,ny,...] in the drawing of the villa; neighbours count when f, the floor, is given */
  S.sunSpans=(id,q,d,f)=>{const v=S.villas.find(z=>z.id===id),a=w2(v,q[0],q[1]),b=w2(v,q[0]+q[2],q[1]+q[3]),nx=b[0]-a[0],nz=b[1]-a[1],L=[],sh=f==null?()=>false:shadeOf(a,f*3.39+(q[5]+q[6])/2*.96,60);for(let h=4;h<20;h+=1/12){const s=S.sunAt(d,h),z=s.az*Math.PI/180;if(s.el>2&&Math.sin(z)*nx-Math.cos(z)*nz>.09&&!sh(Math.sin(z),-Math.cos(z),Math.tan(s.el*Math.PI/180))){const l=L[L.length-1];l&&h-l[1]<.1?l[1]=h:L.push([h,h])}}return L.filter(x=>x[1]-x[0]>.2)};S.sunHours=(id,q,d,ar,f)=>S.sunSpans(id,q,d,f).map(x=>x.map(y=>hm(y,ar)));
  /* the date and hour controls */
  S.sunUI=(host,o={})=>{const n=new Date(),doy=Math.round((Date.UTC(n.getFullYear(),n.getMonth(),n.getDate())-Date.UTC(n.getFullYear(),0,1))/864e5)+1,A=o.ar,D=A?[['اليوم',doy],['٢١ مارس',80],['٢١ يونيو',172],['٢١ ديسمبر',355]]:[['Today',doy],['21 March',80],['21 June',172],['21 December',355]];let d=o.day||doy,h=o.h||16;
    host.classList.add('sunui');host.innerHTML=`<div class="sud" role="group" aria-label="${A?'التاريخ':'Date'}">${D.map((x,i)=>`<button type="button" data-d="${x[1]}" aria-pressed="${x[1]===d&&!i}">${x[0]}</button>`).join('')}</div><div class="suh"><button type="button" class="sup" aria-pressed="false" aria-label="${A?'شغّل اليوم':'Play the day'}"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg></button><b></b><input type="range" min="4.5" max="20" step=".05" aria-label="${A?'الساعة':'Hour of the day'}"></div><p></p>`;
    const I=host.querySelector('input'),B=host.querySelector('.suh b'),P=host.querySelector('p'),W=A?['الشمال','الشمال الشرقي','الشرق','الجنوب الشرقي','الجنوب','الجنوب الغربي','الغرب','الشمال الغربي']:['north','north-east','east','south-east','south','south-west','west','north-west'];I.value=h;
    const go=()=>{h=+I.value;const q=S.sun(d,h),[a,b]=S.sunDay(d);B.textContent=hm(h,A);const w=W[Math.round(q.t/45)%8];P.textContent=A?(q.el>0?`الشمس بارتفاع ${AN(Math.round(q.el))}° من جهة ${w}. `:'الشمس غائبة. ')+`الشروق ${hm(a,1)} والغروب ${hm(b,1)}.`+(o.extra?' '+o.extra(d):''):(q.el>0?`Sun ${Math.round(q.el)}° high, from the ${w}. `:'The sun is down. ')+`Sunrise ${hm(a)}, sunset ${hm(b)}.`+(o.extra?' '+o.extra(d):'')};
    let pl=0;const PB=host.querySelector('.sup'),IC=[PB.innerHTML,'<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>'],halt=()=>{pl=0;PB.innerHTML=IC[0];PB.setAttribute('aria-pressed','false')},run=()=>{const id=pl=Date.now(),[a,b]=S.sunDay(d),A0=a-.35,B0=b+.45;let t0=performance.now(),last=0;PB.innerHTML=IC[1];PB.setAttribute('aria-pressed','true');const fr=n=>{if(pl!==id)return;if(!host.isConnected||host.hidden)return halt();if(n-last>60){last=n;const k=(n-t0)/18000;I.value=A0+(B0-A0)*Math.min(1,k);go();if(k>=1)return halt()}requestAnimationFrame(fr)};requestAnimationFrame(fr)};PB.onclick=()=>pl?halt():run();I.oninput=()=>{halt();go()};host.onclick=e=>{const b=e.target.closest('[data-d]');if(!b)return;d=+b.dataset.d;host.querySelectorAll('[data-d]').forEach(x=>x.setAttribute('aria-pressed',x===b));go()};go();return{go}};
  /* what you see from a room: just outside its own window */
  S.view=(id,q,f)=>{const v=S.villas.find(z=>z.id===id);if(!v||!q)return false;S.unselect();stop();const a=w2(v,q[0],q[1]),b=w2(v,q[0]+q[2]*10,q[1]+q[3]*10);arr={vw:1,p:new V3(a[0],f*3.39+Math.min(1.55,Math.max(q[5]+.75,1.45))*.96,a[1]),h:Math.atan2(b[1]-a[1],b[0]-a[0]),up:f>0,mx:0,my:0,sx:0,sy:0};arr.p.x+=Math.cos(arr.h)*.35;arr.p.z+=Math.sin(arr.h)*.35;mode='arrive';ctl.enabled=false;cam.fov=cam.aspect<.8?72:50;return true};
  S.arrP=()=>[arr.cv.getPointAt(0),arr.c.clone()];S.arT=()=>!arr?0:arr.w>0?-1:arr.t;S.look=(x,y)=>{if(arr){arr.mx=x;arr.my=y}};S.kill=()=>{dead=true;run=false;if(FL)FL.kill();ac.abort();try{scene.traverse(o=>{o.geometry&&o.geometry.dispose();for(const m of[].concat(o.material||[])){for(const k in m)m[k]&&m[k].isTexture&&m[k].dispose();m.dispose()}});scene.clear();ctl.dispose();ren.dispose();ren.forceContextLoss()}catch(e){}};

  S.walk=on=>{if(on){S.unselect();stop();mode='walk';ctl.enabled=false;const p=promP.at(promP.len*.80);cam.position.set(p[0],1.72,p[1]);yaw=-p[2]-Math.PI/2;pitch=.03}else if(mode==='walk'){mode='orbit';ctl.enabled=true;const d=new V3();cam.getWorldDirection(d);ctl.target.copy(cam.position).addScaledVector(d,30).setY(2);cam.position.y=12}S.onMode&&S.onMode(mode)};
  S.press=(k,on)=>on?keys.add(k):keys.delete(k);
  let drag=null,moved=0;
  const glob=S.glob=(t,f)=>addEventListener(t,f,{signal:ac.signal});
  canvas.addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY];moved=0;idle=0;if(mode==='tour')stop();fly=null});
  glob('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag[0],dy=e.clientY-drag[1];moved+=Math.abs(dx)+Math.abs(dy);if(mode==='walk'){yaw+=dx*.0036;pitch=clamp(pitch+dy*.003,-.7,.9)}drag=[e.clientX,e.clientY]});
  const rc=new THREE.Raycaster(),mp=new THREE.Vector2();
  glob('pointerup',e=>{if(drag&&moved<7&&e.target===canvas&&mode!=='walk'){const r=canvas.getBoundingClientRect();mp.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);rc.setFromCamera(mp,cam);const h=rc.intersectObjects(pick,false)[0];h?S.onPick(h.object.userData.L[h.instanceId]):S.onPick(null)}drag=null});
  canvas.addEventListener('wheel',()=>{idle=0;fly=null;if(mode==='tour')stop()},{passive:true});
  glob('keydown',e=>{if(/INPUT|SELECT/.test(e.target.tagName))return;const k={ArrowUp:'f',w:'f',W:'f',ArrowDown:'b',s:'b',S:'b',ArrowLeft:'l',a:'l',A:'l',ArrowRight:'r',d:'r',D:'r'}[e.key];if(k&&mode==='walk'){keys.add(k);e.preventDefault()}});
  glob('keyup',e=>{const k={ArrowUp:'f',w:'f',W:'f',ArrowDown:'b',s:'b',S:'b',ArrowLeft:'l',a:'l',A:'l',ArrowRight:'r',d:'r',D:'r'}[e.key];k&&keys.delete(k)});glob('blur',()=>keys.clear());

  const size=()=>{const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;ren.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()};const ro=new ResizeObserver(size);ro.observe(canvas);ac.signal.addEventListener('abort',()=>ro.disconnect());size();
  const cp0=new V3(),pA=new V3(),cl0=new V3(),still=matchMedia('(prefers-reduced-motion:reduce)').matches;

  function chase(o,dt,back,h,ahead,first){const [x,z,a]=o,cx=Math.cos(a),cz=Math.sin(a),p=new V3(x-cx*back+cz*back*.2,h,z-cz*back-cx*back*.2),l=new V3(x+cx*ahead,1.4,z+cz*ahead),k=first?1:1-Math.exp(-dt*1.7);cam.position.lerp(p,k);look.lerp(l,first?1:1-Math.exp(-dt*2.6));cam.lookAt(look)}
  const spd=(d,L,v)=>v*clamp(Math.min(d+1.2,L-d+.6)/9,.12,1);
  function step(dt){
    const t=U.uTime.value+=dt;
    if(Math.abs(want-tod)>.0005){const d=want-tod;setTime(Math.abs(d)<.004?want:tod+Math.sign(d)*Math.min(Math.abs(d),dt*.33))}
    refresh(dt);
    // traffic: every car keeps the same speed on one closed circuit, so gaps never close
    const v=8.2,gap=loop.len/nl;for(let i=0;i<nl;i++){const d=(t*v+i*gap+(i%3)*gap*.18)%loop.len,q=loop.at(d);place(cars,i,q[0],q[1],q[2],1);mm.elements[13]=.07;blob.setMatrixAt(i,mm)}
    for(let i=0;i<ng;i++){const q=gateIn.at((t*7+i*gateIn.len/ng)%gateIn.len);place(cars,nl+i,q[0],q[1],q[2]);mm.elements[13]=.07;blob.setMatrixAt(nl+i,mm)}
    for(const k in folk)folk[k].begin();
    for(const w of W){if(w.ln){w.d+=Math.abs(w.v)*dt;if(w.d>w.len){w.d-=w.len;w.v=-w.v}const u=w.v>0?w.d/w.len:1-w.d/w.len,L=w.ln,e=clamp(Math.min(w.d,w.len-w.d)/1.5,.001,1),h=Math.atan2(L[3]-L[1],L[2]-L[0])+(w.v<0?Math.PI:0);w.ph+=Math.abs(w.v)*dt/CW.P[w.k].stride;placeP(w.k,lerp(L[0],L[2],u)-Math.sin(h)*w.o,lerp(L[1],L[3],u)+Math.cos(h)*w.o,h,w.s*e,w.col,(g,i)=>CW.anim(g,w.k,i,'walk',w.ph))}
      else if(w.x!=null)placeP(w.k,w.x,w.z,w.a,w.s,w.col,(g,i)=>CW.anim(g,w.k,i,'idle',t*.16+w.ph));
      else if(w.c){w.a+=w.v/w.r*dt;w.ph+=Math.abs(w.v)*dt/1.75;placeP(w.k,w.c[0]+Math.cos(w.a)*w.r,w.c[1]+Math.sin(w.a)*w.r,w.a+(w.v>0?1.57:-1.57),w.s,w.col,(g,i)=>CW.anim(g,w.k,i,'run',w.ph))}
      else{w.d=(w.d+w.v*dt+promP.len)%promP.len;const q=promP.at(w.d),run=w.k==='player';w.ph+=Math.abs(w.v)*dt/CW.P[w.k].stride;const h=q[2]+(w.v<0?Math.PI:0);if(w.h==null)w.h=h;w.h+=Math.atan2(Math.sin(h-w.h),Math.cos(h-w.h))*Math.min(1,dt*5);placeP(w.k,q[0]-Math.sin(q[2])*w.o,q[1]+Math.cos(q[2])*w.o,w.h,w.s,w.col,(g,i)=>CW.anim(g,w.k,i,run?'run':'walk',w.ph))}}
    ballM.visible=!S.nf;if(!S.nf)football(dt);for(const k in folk)folk[k].end();
    shU.uL.value.copy(sun.position).sub(sun.target.position).normalize();shU.uA.value=.44*(1-U.uNight.value);
    boats.forEach((g,i)=>{const u=g.userData,s=((u.s+t*(1.6+i*.5)*(i%2?-1:1)+700)%1400+1400)%1400-700;g.position.copy(a).add(b).multiplyScalar(.5).addScaledVector(sn,u.d).addScaledVector(sd,s).setY(.1+Math.sin(t*.8+i)*.12);g.rotation.set(Math.sin(t*.7+i)*.05,-Math.atan2(sd.z,sd.x)+(i%2?Math.PI:0),.06)});
    for(let i=0;i<18;i++){const f=t*.16+i*.35,R=60+i*4,x=250+Math.cos(f)*R,z=-230+Math.sin(f)*R*.6;mm.makeRotationY(-f);mm.scale(new V3(1,1+Math.sin(t*7+i)*1.6,1));mm.setPosition(x,38+i%5*3,z);gulls.setMatrixAt(i,mm)}gulls.instanceMatrix.needsUpdate=true;
    mm.makeScale(0,0,0);blob.setMatrixAt(cars.count,mm);
    cars.up();blob.instanceMatrix.needsUpdate=true;
    if(FL)FL.step(dt,cam,mode==='arrive'&&arr&&!arr.vw?1:0);
    if(S.cf){S.cf(dt,cam,look);cam.lookAt(look)}
    else if(mode==='tour'){ft+=dt;const u=ease(clamp(ft/TD,0,1))*.35+clamp(ft/TD,0,1)*.65;cp.getPoint(u,cp0);cl.getPoint(u,cl0);const k=ft<2.5&&!still?1-Math.exp(-dt*(1.2+ft*3)):1;cam.position.lerp(cp0,k);look.lerp(cl0,k);cam.lookAt(look);const i=u*(tour.length-1),j=Math.min(tour.length-2,Math.floor(i));want=lerp(tour[j].t,tour[j+1].t,i-j);S.onTime&&S.onTime(want);if(ft>=TD){stop()}}
    else if(mode==='arrive'&&arr&&arr.vw){arr.sx+=(arr.mx-arr.sx)*Math.min(1,dt*2.6);arr.sy+=(arr.my-arr.sy)*Math.min(1,dt*2.6);const h=arr.h+arr.sx*.95+Math.sin(t*.12)*.03;cam.position.copy(arr.p);cam.position.y+=Math.sin(t*.5)*.006;look.set(arr.p.x+Math.cos(h)*20,arr.p.y+(arr.up?-1.4:.6)-(cam.aspect<.8?2.6:0)-arr.sy*7,arr.p.z+Math.sin(h)*20);cam.lookAt(look)}
    else if(mode==='arrive'&&arr){if(arr.w>0)arr.w--;else arr.t=Math.min(1,arr.t+dt/arr.sec);const q=arr.t,u=q<.5?2*q*q:1-2*(1-q)*(1-q),e=lerp(q,u,.72);arr.cv.getPointAt(clamp(e,0,1),cp0);cam.position.copy(cp0);cam.position.y+=Math.sin(t*7.2)*.012*clamp((e-.35)*4,0,1)*(1-e);arr.cv.getPointAt(Math.min(1,e+.2),pA);pA.sub(cp0);if(pA.lengthSq()<1)pA.copy(arr.d).sub(cp0);pA.normalize().multiplyScalar(cp0.distanceTo(arr.d)).add(cp0);pA.y=lerp(pA.y,arr.d.y,.8);cl0.lerpVectors(arr.c,pA,ease(clamp(e*1.7-.1,0,1))).lerp(arr.d,ease(clamp((e-.72)/.26,0,1)));ren.toneMappingExposure=arr.ex*(1+1.5*ease(clamp((e-.8)/.2,0,1)));arr.sx=(arr.sx||0)+(arr.mx-(arr.sx||0))*Math.min(1,dt*3);arr.sy=(arr.sy||0)+(arr.my-(arr.sy||0))*Math.min(1,dt*3);{const k=1-q*q,dx=cl0.x-cp0.x,dz=cl0.z-cp0.z,an=arr.sx*.45*k,c=Math.cos(an),n=Math.sin(an);cl0.x=cp0.x+dx*c-dz*n;cl0.z=cp0.z+dx*n+dz*c;cl0.y-=arr.sy*Math.hypot(dx,dz)*.22*k}look.copy(cl0);cam.lookAt(look);if(arr.t>=1&&arr.done){const f=arr.done;arr.done=null;f()}}
    else if(mode==='walk'){const f=(keys.has('f')?1:0)-(keys.has('b')?1:0),r=(keys.has('r')?1:0)-(keys.has('l')?1:0);yaw-=r*dt*1.25;const s=f*dt*4.4;cam.position.x-=Math.sin(yaw)*s;cam.position.z-=Math.cos(yaw)*s;cam.position.x=clamp(cam.position.x,-360,370);cam.position.z=clamp(cam.position.z,-250,300);cam.position.y=1.72+(f?Math.sin(t*9)*.025:0);cam.rotation.set(pitch,yaw,0,'YXZ');look.copy(cam.position)}
    else if(mode==='orbit'){if(fly){fly.k=Math.min(1,fly.k+(still?1:dt/fly.s));const e=fly.k<.5?4*fly.k**3:1-(-2*fly.k+2)**3/2;cam.position.lerpVectors(fly.a,fly.b,e);cam.position.y+=Math.sin(Math.PI*e)*fly.up;ctl.target.lerpVectors(fly.c,fly.d,e);cam.lookAt(ctl.target);if(fly.k>=1)fly=null}
      else{idle+=dt;ctl.autoRotate=idle>9&&!still&&!S.sel;ctl.autoRotateSpeed=.28;ctl.target.y=clamp(ctl.target.y,0,30);ctl.target.x=clamp(ctl.target.x,-480,560);ctl.target.z=clamp(ctl.target.z,-420,420);ctl.update(dt);if(cam.position.y<2)cam.position.y=2}
      look.copy(ctl.target)}
    if(ring.visible)ring.material.opacity=.55+.35*Math.sin(t*3);
    cam.near=clamp(cam.position.y*.05,.15,4);cam.updateProjectionMatrix();
  }
  S.step=step;S.cam=cam;S.ctl=ctl;S.ren=ren;S.scene=scene;S.draw=()=>ren.render(scene,cam);S.loop=loop;
  cam.position.set(330,260,520);ctl.target.set(40,3,10);setTime(0);want=0;refresh(1);step(.016);
  let last=performance.now(),acc=0,fr=0,run=true;S.pause=p=>{run=!p};
  function frame(n){if(dead)return;requestAnimationFrame(frame);if(!run||document.hidden){last=n;return}const raw=(n-last)/1000;last=n;step(Math.min(mode==='arrive'?.25:.1,raw));ren.render(scene,cam);
    S.adj(raw)}
  S.adj=raw=>{acc+=raw;if(++fr===45){const f=fr/acc;if(f<27&&ratio>.75){ratio=Math.max(.75,ratio*.84);ren.setPixelRatio(ratio);size()}else if(f>56&&ratio<Math.min(devicePixelRatio||1,1.75)){ratio=Math.min(ratio*1.08,1.75);ren.setPixelRatio(ratio);size()}fr=0;acc=0;S.fps=f}}
  requestAnimationFrame(frame);
  return S;
}

/* the view from a room's window, with the real sun of the day: S is a running scene, box an empty element over its canvas */
let WIN=null;const wcss=`.wv{position:absolute;inset:0;z-index:4;pointer-events:none;color:#fdf8ef;font:500 15px/1.4 inherit}.wv button,.wv input{font:inherit;color:inherit;cursor:pointer}.wv button{min-height:44px;border:0;background:none;white-space:nowrap}.wv button:focus-visible,.wv input:focus-visible{outline:3px solid #f1c987;outline-offset:2px}
.wvf{position:absolute;inset:0;border:solid #e4d6bf;border-width:26px 34px 34px;box-shadow:inset 0 0 0 9px #6d4a2c,inset 0 0 0 11px #4a311d,inset 0 22px 60px 10px rgba(30,18,6,.32)}.wvf::before{content:"";position:absolute;inset:-26px -34px -34px;box-shadow:inset 0 0 90px rgba(70,45,15,.38)}.wvf::after{content:"";position:absolute;left:50%;top:0;bottom:0;width:13px;margin-left:-7px;background:linear-gradient(90deg,#4a311d,#7a5433 45%,#4a311d);box-shadow:0 0 10px rgba(0,0,0,.25)}
.wvt{position:absolute;inset-inline-start:62px;top:52px;text-shadow:0 1px 14px rgba(0,0,0,.75)}.wvt b{display:block;font:600 40px/1.05 "Cormorant Garamond","Cinzel",Georgia,serif}.wvt span{font-size:15px;font-weight:600}.wvx{pointer-events:auto;position:absolute;inset-inline-end:62px;top:52px;padding:0 18px!important;border-radius:999px;background:rgba(28,23,17,.86)!important;font-weight:700!important}
.wvx i{font-style:normal}.wvx b{display:none}.wvb{pointer-events:auto;position:absolute;left:50%;bottom:58px;transform:translateX(-50%);width:min(620px,calc(100% - 96px));background:rgba(28,23,17,.86);border-radius:20px;overflow:hidden}.wvr{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;padding:8px 10px 0}.wvr button{flex:none;padding:0 13px;border-radius:12px;font-weight:600}.wvr [aria-pressed=true],.wv .sud [aria-pressed=true]{background:#f1c987;color:#1c1a17}
.wv .sunui{display:grid;gap:4px;justify-items:center;padding:6px 16px 12px;width:auto}.wv .sud{display:flex;max-width:100%;overflow-x:auto;scrollbar-width:none}.wv .sud button{padding:0 13px;border-radius:12px;font-weight:600}.wv .suh{direction:ltr;display:flex;align-items:center;gap:14px;width:100%}.wv .suh b{flex:none;width:84px;font-size:20px;font-weight:600;font-variant-numeric:tabular-nums}.wv .suh input{flex:1;height:44px;margin:0;accent-color:#f1c987}.wv .sunui p{margin:0;font-size:14.5px;text-align:center;text-wrap:balance}
.sup{flex:none;width:44px;padding:0!important;border-radius:50%!important;background:rgba(255,255,255,.14)!important;display:grid;place-items:center}.wvp{pointer-events:auto;position:absolute;inset-inline-end:62px;top:106px;padding:0 18px!important;border-radius:999px;background:rgba(28,23,17,.86)!important;font-weight:700!important}@media(max-width:760px){.wvp{inset-inline-end:28px;top:80px}}.wvn{display:block;padding:0 16px 11px;margin-top:-4px;font-size:12.5px;line-height:1.35;text-align:center;color:#e6dac6}@media(max-height:700px) and (min-width:761px){.wvb{left:auto;right:58px;transform:none;width:430px;bottom:48px}.wvt{top:42px}.wvx{top:42px}}@media(max-width:760px){.wvf{border-width:12px 12px 14px;box-shadow:inset 0 0 0 6px #6d4a2c,inset 0 0 0 7px #4a311d}.wvf::before{inset:-12px -12px -14px}.wvf::after{display:none}.wvt{inset-inline-start:28px;top:28px}.wvt b{font-size:30px}.wvx{inset-inline-end:28px;top:26px}.wvx i{display:none}.wvx b{display:inline}.wv .sunui{padding:6px 10px 10px}.wv .sud button{padding:0 9px;font-size:14px}.wvb{bottom:26px;width:calc(100% - 44px)}}`;
export async function windowView(S,box,{id,room,root='',close,label='Back',ar=false,names=null}){WIN=WIN||await(await fetch(root+'data/win.json')).json();const v=S.villas.find(z=>z.id===id),L=v&&Object.entries(WIN[v.t]);if(!L)return null;const pf=document.activeElement;if(!document.getElementById('wvcss')){const c=document.createElement('style');c.id='wvcss';c.textContent=wcss;document.head.appendChild(c)}
  let K='',SHC={};const SH=d=>SHC[K+d]||(SHC[K+d]=S.sunHours(id,q,d,ar,+K.split('|')[1]));const N=L.filter(([k])=>!/Stairs|Closet|athroom|Washroom|Service|Maid|Corridor/.test(k)||k===room),e=document.createElement('div');e.className='wv';if(ar)e.dir='rtl';const nm=k=>{const n=k.split('|')[0];return names&&names[n]||n};e.innerHTML=`<div class="wvf"></div><div class="wvt"><b></b><span></span></div><button type="button" class="wvx" aria-label="${label}"><i>${label}</i><b>${ar?'رجوع':'Back'}</b></button><button type="button" class="wvp">${ar?'احفظ الصورة':'Save picture'}</button><div class="wvb"><div class="wvr" role="group" aria-label="Room"></div><div class="wvs"></div><small class="wvn">${ar?'تصورنا ثلاثي الأبعاد، من نافذة واحدة لكل غرفة. الاتجاهات قيد التأكيد في الموقع.':'Our 3D view, from one window of each room. Directions are still to be confirmed on site.'}</small></div>`;box.appendChild(e);
  let q=null,SU=null;const R=e.querySelector('.wvr');N.forEach(([k])=>{const b=document.createElement('button');b.type='button';b.dataset.k=k;b.textContent=nm(k);R.appendChild(b)});
  const set=k=>{K=k;q=WIN[v.t][k];S.view(id,q,+k.split('|')[1]);const f=k.split('|')[1];e.querySelector('.wvt b').textContent=nm(k);e.querySelector('.wvt span').textContent=ar?`\u2068${id}\u2069، ${f==='1'?'الدور الأول':'الدور الأرضي'}، من النافذة`:`${id}, ${f==='1'?'first floor':'ground floor'}, from the window`;R.querySelectorAll('button').forEach(b=>{const w=b.dataset.k===k;b.setAttribute('aria-pressed',w);w&&b.scrollIntoView({block:'nearest',inline:'center'})});SU&&SU.go()};
  R.onclick=x=>{const b=x.target.closest('button');b&&set(b.dataset.k)};set(N.some(x=>x[0]===room)?room:N[N.length-1][0]);
  SU=S.sunUI(e.querySelector('.wvs'),{h:15,ar,extra:d=>{const h=SH(d);return ar?(h.length?`تصل الشمس إلى هذه النافذة من ${h.map(x=>x.join(' إلى ')).join(' ثم من ')}، بعد حساب ظل الفلل المجاورة.`:'لا تصل الشمس مباشرة إلى هذه النافذة في هذا اليوم.'):h.length?`This window gets sun ${h.map(x=>x.join(' to ')).join(' and ')}, with the shade of nearby villas counted.`:'No direct sun on this window on this day.'}});
  const mv=x=>{if(x.pointerType!=='touch'||x.buttons)S.look((x.clientX/innerWidth-.5)*2,(x.clientY/innerHeight-.5)*2)};S.glob('pointermove',mv);/* the view as a picture to keep or send: same frame, with villa, room, date and the honest note */
  const shot=()=>{const g=S.ren.domElement;S.draw();const W=g.width,H=Math.round(g.height>g.width*1.3?g.height*.72:g.height),u=Math.min(W,H)/100,b=u*3.4,cap=u*19,c=document.createElement('canvas');c.width=W+b*2;c.height=H+b*2+cap;const x=c.getContext('2d'),F=(z,w)=>`${w||500} ${u*z}px ${getComputedStyle(e).fontFamily}`;x.fillStyle='#e4d6bf';x.fillRect(0,0,c.width,c.height);x.drawImage(g,0,0,W,H,b,b,W,H);x.lineWidth=u*.9;x.strokeStyle='#6d4a2c';x.strokeRect(b,b,W,H);x.fillStyle='#2b2218';x.direction=ar?'rtl':'ltr';x.textAlign='start';const X=ar?c.width-b*1.4:b*1.4,Y=H+b*2;let z=6.4;x.font=F(z,700);const T=[nm(K)+', '+id,e.querySelector('.sud [aria-pressed=true]')?.textContent.trim()===(ar?'اليوم':'Today')?new Date().toLocaleDateString(ar?'ar-EG':'en-GB',{day:'numeric',month:'long'})+', '+e.querySelector('.suh b').textContent:(e.querySelector('.sud [aria-pressed=true]')?.textContent||'')+', '+e.querySelector('.suh b').textContent,ar?'تصورنا ثلاثي الأبعاد. الاتجاهات قيد التأكيد في الموقع.':'SBARC, Al Khafji. Our 3D view, directions to be confirmed on site.'],fit=(t,s,w)=>{x.font=F(s,w);const m=x.measureText(t).width;if(m>c.width-b*2.8)x.font=F(s*(c.width-b*2.8)/m,w)};fit(T[0],6.4,700);x.fillText(T[0],X,Y+u*4.6);fit(T[1],4,500);x.fillText(T[1],X,Y+u*10.3);x.fillStyle='#5d4c38';fit(T[2],3.3,500);x.fillText(T[2],X,Y+u*15.4);
    c.toBlob(async B=>{if(!B)return;const n=`${id} ${K.split('|')[0]}.jpg`,f=new File([B],n,{type:'image/jpeg'});if(matchMedia('(pointer:coarse)').matches&&navigator.canShare&&navigator.canShare({files:[f]}))try{await navigator.share({files:[f]});return}catch(r){if(r.name==='AbortError')return}const l=document.createElement('a');l.href=URL.createObjectURL(B);l.download=n;l.click();setTimeout(()=>URL.revokeObjectURL(l.href),9000)},'image/jpeg',.92)};
  const kd=x=>{if(x.key==='Escape'){x.preventDefault();x.stopPropagation();end()}},end=()=>{removeEventListener('pointermove',mv);removeEventListener('keydown',kd);e.remove();if(pf&&pf.isConnected)pf.focus({preventScroll:true});close&&close()};S.glob('keydown',kd);e.querySelector('.wvp').onclick=shot;e.querySelector('.wvx').onclick=end;e.querySelector('.wvx').focus();return{end,set}}
