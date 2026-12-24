/* Real people and cars. Every body is a full animated figure: positions of all its frames live in one texture, so hundreds can walk at once.
   Bodies made from the public-domain MakeHuman base mesh. */
export const VAT=`
attribute float vid;attribute vec4 an;attribute vec3 bn;uniform highp sampler2D tP;uniform highp sampler2D tN;
vec3 vq(highp sampler2D t,float r){return texelFetch(t,ivec2(int(vid+.5),int(r+.5)),0).xyz;}
vec3 vatP(){vec3 p=mix(vq(tP,an.x),vq(tP,an.y),an.z);if(an.w>.001)p=mix(p,mix(vq(tP,bn.x),vq(tP,bn.y),bn.z),an.w);return p;}
vec3 vatN(){vec3 p=mix(vq(tN,an.x),vq(tN,an.y),an.z);if(an.w>.001)p=mix(p,mix(vq(tN,bn.x),vq(tN,bn.y),bn.z),an.w);return normalize(p);}`;
export function crowd(J,X){
 const un=(s,T)=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new T(u.buffer)};
 const P={},K={};
 const tex=(d,w,h)=>{const t=new X.DataTexture(d,w,h,X.RGBAFormat,X.FloatType);t.minFilter=t.magFilter=X.NearestFilter;t.generateMipmaps=false;t.needsUpdate=true;return t};
 for(const n in J.c){const c=J.c[n],q=un(c.p,Uint16Array),T=un(c.t,Uint16Array),V=c.v,F=c.f,A=new Float32Array(V*F*4),N=new Float32Array(V*F*4),sx=c.hi.map((h,i)=>(h-c.lo[i])/65535);
  for(let i=0;i<V*F;i++){for(let k=0;k<3;k++)A[i*4+k]=q[i*3+k]*sx[k]+c.lo[k];A[i*4+3]=1}
  for(let f=0;f<F;f++){const o=f*V*4;for(let i=0;i<T.length;i+=3){const a=o+T[i]*4,b=o+T[i+1]*4,d=o+T[i+2]*4,ux=A[b]-A[a],uy=A[b+1]-A[a+1],uz=A[b+2]-A[a+2],vx=A[d]-A[a],vy=A[d+1]-A[a+1],vz=A[d+2]-A[a+2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;for(const e of[a,b,d]){N[e]+=x;N[e+1]+=y;N[e+2]+=z}}
   for(let i=0;i<V;i++){const e=o+i*4,l=Math.hypot(N[e],N[e+1],N[e+2])||1;N[e]/=l;N[e+1]/=l;N[e+2]/=l;N[e+3]=1}}
  const vid=new Float32Array(V);for(let i=0;i<V;i++)vid[i]=i;
  P[n]={V,F,T,a:c.a,stride:c.s,h:c.hi[1],col:un(c.c,Uint8Array),vid,pos:A.slice(0,V*4),tP:tex(A,V,F),tN:tex(N,V,F)}}
 for(const n in J.k){const c=J.k[n],q=un(c.p,Int16Array),v=new Float32Array(q.length),m=un(c.n,Int8Array),nn=new Float32Array(m.length);for(let i=0;i<q.length;i++){v[i]=q[i]/8000;nn[i]=m[i]/127}K[n]={V:c.v,p:v,n:nn,m:new Float32Array(un(c.m,Uint8Array)),T:un(c.t,Uint16Array)}}
 const geoP=(n,N)=>{const c=P[n],g=new X.BufferGeometry(),p=new Float32Array(c.V*3);for(let i=0;i<c.V;i++)for(let k=0;k<3;k++)p[i*3+k]=c.pos[i*4+k];g.setAttribute('position',new X.BufferAttribute(p,3));g.setAttribute('normal',new X.BufferAttribute(new Float32Array(c.V*3).fill(.577),3));g.setAttribute('vid',new X.BufferAttribute(c.vid,1));g.setAttribute('kc',new X.BufferAttribute(c.col,4,true));g.setIndex(new X.BufferAttribute(c.T,1));
  const an=new X.InstancedBufferAttribute(new Float32Array(N*4),4),bn=new X.InstancedBufferAttribute(new Float32Array(N*3),3);an.setUsage(X.DynamicDrawUsage);bn.setUsage(X.DynamicDrawUsage);g.setAttribute('an',an);g.setAttribute('bn',bn);return g};
 const geoK=n=>{const c=K[n],g=new X.BufferGeometry();g.setAttribute('position',new X.BufferAttribute(c.p,3));g.setAttribute('normal',new X.BufferAttribute(c.n,3));g.setAttribute('mid',new X.BufferAttribute(c.m,1));g.setIndex(new X.BufferAttribute(c.T,1));return g};
 /* a light copy for far away: same points, fewer triangles */
 const thin=(p,st,T,h,m)=>{const key=new Map(),r=new Uint16Array(p.length/st),O=[];for(let i=0;i<r.length;i++){const k=Math.round(p[i*st]/h)+','+Math.round(p[i*st+1]/h)+','+Math.round(p[i*st+2]/h)+(m?','+m[i]:'');if(!key.has(k))key.set(k,i);r[i]=key.get(k)}const seen=new Set();for(let i=0;i<T.length;i+=3){const a=r[T[i]],b=r[T[i+1]],c=r[T[i+2]];if(a===b||b===c||a===c)continue;const q=[a,b,c].sort((x,y)=>x-y).join();if(seen.has(q))continue;seen.add(q);O.push(a,b,c)}return new Uint16Array(O)};
 for(const n in P)P[n].L=thin(P[n].pos,4,P[n].T,P[n].h>1.4?.115:.08);for(const n in K)K[n].L=thin(K[n].p,3,K[n].T,.2,K[n].m);
 const lowP=(n,N)=>{const g=geoP(n,N);g.setIndex(new X.BufferAttribute(P[n].L,1));return g},lowK=n=>{const g=geoK(n);g.setIndex(new X.BufferAttribute(K[n].L,1));return g};
 /* ph counts whole steps cycles; w blends towards clip b */
 const fr=(c,k,ph,once)=>{const[s,n]=c.a[k];let q=once?Math.max(0,Math.min(n-1.001,ph*(n-1))):((ph%1)+1)%1*n;const i=q|0;return[s+i,s+(once?Math.min(n-1,i+1):(i+1)%n),q-i]};
 const anim=(g,n,i,a,pa,b,pb,w,once)=>{const c=P[n],u=fr(c,a,pa),v=b?fr(c,b,pb,once):[0,0,0],A=g.attributes.an.array,B=g.attributes.bn.array;A[i*4]=u[0];A[i*4+1]=u[1];A[i*4+2]=u[2];A[i*4+3]=b?w:0;B[i*3]=v[0];B[i*3+1]=v[1];B[i*3+2]=v[2]};
 return{P,K,geoP,geoK,lowP,lowK,anim,flush:g=>{g.attributes.an.needsUpdate=g.attributes.bn.needsUpdate=true}}}
