/* [oclusao] ver calcular.mjs */
(()=>{ /* roda na pagina: prepara a cena de numeros e devolve __oc(x,y,z) = Uint8Array de bits */
 const T=THREE,R=__dbg.renderer,D=__dbg.scene.getObjectByName('MAPA_dion'),N=512,sc=new T.Scene(),bits=[];let n=0;const sempre=[];
 const ID='uniform vec3 uI;\n';
 const mat=(id,m0)=>{const alfa=m0&&m0.map&&(m0.alphaTest>0),m=new T.MeshBasicMaterial({map:alfa?m0.map:null,alphaTest:alfa?m0.alphaTest:0,side:T.DoubleSide,fog:false,toneMapped:false,blending:T.NoBlending});const v=new T.Vector3((id&255)/255,((id>>8)&255)/255,((id>>16)&255)/255);m.onBeforeCompile=s=>{s.uniforms.uI={value:v};s.fragmentShader=ID+s.fragmentShader.replace(/}\s*$/,'float dz=floor(min(1.0/gl_FragCoord.w,890.0)*72.0+1.0);gl_FragColor=vec4(uI.xy,mod(dz,256.0)/255.0,floor(dz/256.0)/255.0);}');};m.customProgramCacheKey=()=>'ido'+(alfa?1:0);return m;};
 D.updateMatrixWorld(true);D.traverse(o=>{if(!o.isMesh)return;const pi=o.userData.pi;if(!pi||pi.length!==1)return;n=Math.max(n,pi[0]+1);const m0=o.material;if(m0.transparent){sempre.push(pi[0]);return;}const m=new T.Mesh(o.geometry,mat(pi[0]+1,m0));m.matrixAutoUpdate=false;m.matrix.copy(o.matrixWorld);m.matrixWorldAutoUpdate=false;m.matrixWorld.copy(o.matrixWorld);sc.add(m);});
 let ter=0;__dbg.scene.traverse(o=>{if(o.isMesh&&/MUNDO_TERRENO/.test(o.name)){ter++;const m=new T.Mesh(o.geometry,mat(0,null));m.matrixAutoUpdate=false;m.matrixWorldAutoUpdate=false;m.matrix.copy(o.matrixWorld);m.matrixWorld.copy(o.matrixWorld);m.frustumCulled=o.frustumCulled;sc.add(m);}});
 const rt=new T.WebGLRenderTarget(N*3,N*2,{magFilter:T.NearestFilter,minFilter:T.NearestFilter,generateMipmaps:false}),cam=new T.PerspectiveCamera(90,1,.15,900),buf=new Uint8Array(N*3*N*2*4),u32=new Uint32Array(buf.buffer);
 const DIR=[[1,0,0,0,1,0],[-1,0,0,0,1,0],[0,0,1,0,1,0],[0,0,-1,0,1,0],[0,1,0,0,0,1],[0,-1,0,0,0,1]],v=new T.Vector3(),cc=new T.Color();
 /* personagens: celulas de chao de 8 m; pontos do corpo a cada 2 m, em cada piso */
 let TP=null,TC=0;window.__ocAlvos=(x0,z0,nx,nz,P)=>{const L=[];TC=nx*nz;for(let c=0;c<TC;c++)for(let i=0;i<16;i++){const x=x0+(c%nx)*P-P/2+1+(i%4)*2,z=z0+(c/nx|0)*P-P/2+1+(i>>2)*2,p=MapaVivo.pisos('dion',x,z).sort((a,b)=>a-b).slice(0,3);for(const y of p)for(const h of [.4,1.3,2.5])L.push(x,y+h,z,c);}TP=new Float32Array(L);return TP.length/4;};
 const EIX=DIR.map(d=>[d[1]*d[5]-d[2]*d[4],d[2]*d[3]-d[0]*d[5],d[0]*d[4]-d[1]*d[3]]);
 window.__ocVe=(x,y,z)=>{const o=new Uint8Array((TC+7)>>3);for(let i=0;i<TP.length;i+=4){const c=TP[i+3];if(o[c>>3]&(1<<(c&7)))continue;const a=TP[i]-x,b=TP[i+1]-y,g=TP[i+2]-z,A=Math.abs(a),B=Math.abs(b),C=Math.abs(g),f=A>=B&&A>=C?(a>0?0:1):C>=B?(g>0?2:3):(b>0?4:5),d=DIR[f],e=EIX[f],w=f<2?A:f<4?C:B;if(w<.2){o[c>>3]|=1<<(c&7);continue;}
  const px=Math.min(N-1,((a*e[0]+b*e[1]+g*e[2])/w+1)*.5*N|0),py=Math.min(N-1,((a*d[3]+b*d[4]+g*d[5])/w+1)*.5*N|0),q=u32[(py+(f/3|0)*N)*N*3+px+(f%3)*N],dz=q>>>16;if(dz===0||w<=(dz-1)/72+.5)o[c>>3]|=1<<(c&7);}return o;};
 window.__ocInfo={n,sempre,ter,malhas:sc.children.length};
 window.__oc=(x,y,z)=>{const oa=R.autoClear,oc=R.outputColorSpace,ca=R.getClearAlpha(),sh=R.shadowMap.enabled;R.getClearColor(cc);R.setClearColor(0,0);R.outputColorSpace=T.LinearSRGBColorSpace;R.shadowMap.enabled=false;R.autoClear=false;R.setRenderTarget(rt);R.clear();cam.position.set(x,y,z);
  for(let f=0;f<6;f++){const d=DIR[f];cam.up.set(d[3],d[4],d[5]);cam.lookAt(v.set(x+d[0],y+d[1],z+d[2]));cam.updateMatrixWorld(true);rt.viewport.set((f%3)*N,(f/3|0)*N,N,N);R.setRenderTarget(rt);R.render(sc,cam);}
  R.readRenderTargetPixels(rt,0,0,N*3,N*2,buf);R.setRenderTarget(null);R.autoClear=oa;R.outputColorSpace=oc;R.setClearColor(cc,ca);R.shadowMap.enabled=sh;
  const o=new Uint8Array((n+7)>>3);let ant=0;for(let i=0;i<u32.length;i++){const q=u32[i];if(q!==ant){ant=q;const id=(q&0xffff)-1;if(id>=0&&id<n)o[id>>3]|=1<<(id&7);}}return o;};
 return JSON.stringify(__ocInfo).slice(0,300);})()
