import{f as co,a as ca,b as ha,c as gt,l as _t,D as Do,g as ua,d as da,e as Lo,h as fa,i as pa,Q as ma,O as ga,A as va,C as xa,j as wa,R as ya,P as ba,k as Fo,m as Ma,n as Sa,o as ka,p as Ta,r as za,q as Pa,s as qi}from"./index-AKCdqjVK.js";import{X as Vt,r as wt,m as ko,Y as Ae,Z as xt,l as hi,V as U,b as vt,J as Xt,a as jt,o as qt,B as ct,k as L,q as St,N as pt,_ as ri,$ as li,D as It,a0 as Pi,a1 as Di,a2 as xn,a3 as wn,x as Wt,a4 as Li,a5 as Fi,c as et,a6 as us,d as ee,a7 as Bi,a8 as yn,e as Lt,L as je,a9 as me,aa as ne,w as Zt,R as es,ab as ds,ac as Ge,v as ts,ad as Aa,ae as Be,C as Se,P as Nt,M as ht,af as Ca,ag as Ra,ah as Ei,ai as Is,aj as Et,ak as ho,al as We,am as Da,n as bn,an as ss,H as La,F as Fa,G as bt,I as uo,s as Ds,ao as Ls,t as fs,ap as Ba,aq as Ea,h as At,ar as Le,K as Mn,as as Ia,at as fi,au as ti,av as Bo,aw as fo,ax as Sn,ay as _a,az as Na,aA as kn,Q as Gt,aB as Ua,aC as po,aD as Tn,aE as zn,aF as Ii,y as ps,aG as Pn,aH as Ha,aI as Oa,aJ as oi,aK as An,aL as he,aM as Ve,aN as Wa,aO as mo,aP as go,O as Fe,aQ as Ga,aR as Cn,aS as ja,aT as Va,aU as Ya,aV as Xa,aW as Zi,z as qa,aX as Za,U as Ka,aY as $a,aZ as Qa,a_ as Ja,a$ as tr,b0 as er,b1 as sr,b2 as Rn,b3 as Dn,b4 as Eo,b5 as Io,b6 as _o,b7 as No,b8 as Ln,b9 as ir,ba as To,bb as or,bc as nr,bd as Fn,be as ar,bf as rr,E as lr,bg as cr,bh as hr,bi as ur,bj as dr,bk as fr,bl as pr,bm as mr,bn as gr,W as vr,A as Uo,bo as xr,u as wr,bp as yr,bq as br}from"./three-vendor-DI3Tmdxg.js";import"./react-vendor-DKo69y6-.js";class Mr{constructor(t,s,e){this.terrain=t,this.world=s,this.crowd=e,this.uniforms.uVisorTracks.value=t.traffic,this.uniforms.uVisorPowder.value=t.ruttedSnow;const i=this.objects.material;i.transparent=!0,i.onBeforeCompile=n=>{n.fragmentShader=n.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        if(vColor.r>vColor.g*2.7)diffuseColor.a*=.27;
      `)};for(const n of[this.objects,this.guests]){n.frustumCulled=!1,n.instanceMatrix.setUsage(Vt);const o=n.geometry,r=o.attributes.position,a=new Float32Array(r.count*3);for(let l=0;l<r.count;l++){const c=r.getY(l),h=n===this.objects?o.attributes.normal.getY(l)>.8?2.8:c>0?1:.37:c<.72?.06:c>1.52?.14:.86;a.fill(h,l*3,l*3+3)}o.setAttribute("color",new wt(a,3)),this.scene.add(n)}}camera=new ko(108,1.75,.18,170);target=new Ae(336,192);uniforms={uVisorView:{value:this.target.texture},uVisorTracks:{value:null},uVisorPowder:{value:null},uVisorRay:{value:new xt},uVisorWeight:{value:0}};scene=new hi;head=new U;forward=new U;view=new U;aim=new U;clear=new vt;guests=new Xt(new jt(.24,.14,1.64,6,3).translate(0,.83,0),new qt({vertexColors:!0}),128);objects=new Xt(new ct,new qt({vertexColors:!0}),768);pose=new xt;color=new vt;time=-1;localObjects(){let t=0;const s=this.head,e=this.objects;for(const i of this.world.structures){if(t>=e.instanceMatrix.count)break;if((s.x-i.x)**2+(s.z-i.z)**2>25600)continue;const n=this.terrain.getHeight(i.x,i.z)-1,o=Math.max(1,i.top-n);this.pose.set(2*i.c*i.w,0,2*i.s*i.d,i.x,0,o,0,n+o*.5,-2*i.s*i.w,0,2*i.c*i.d,i.z,0,0,0,1),e.setMatrixAt(t,this.pose),e.setColorAt(t++,this.color.setRGB(.12,.1,.086))}this.color.setRGB(.83,.157,.048);for(const{ax:i,az:n,bx:o,bz:r}of this.world.fenceSegments){if(t>=e.instanceMatrix.count)break;const a=(i+o)*.5,l=(n+r)*.5;if((a-s.x)**2+(l-s.z)**2>9216)continue;const c=this.terrain.getHeight(i,n),h=this.terrain.getHeight(o,r),u=o-i,d=r-n,m=.044/Math.max(.01,Math.hypot(u,d));this.pose.set(u,0,-d*m,a,h-c,1.4,0,(c+h)*.5+.72,d,0,u*m,l,0,0,0,1),e.setMatrixAt(t,this.pose),e.setColorAt(t++,this.color)}e.count=t,t&&(e.instanceMatrix.needsUpdate=!0,e.instanceColor.needsUpdate=!0),this.crowd.writeReflections(this.guests,this.head)}capture(t,s,e,i,n){const o=this.uniforms;if(o.uVisorWeight.value=0,!n||!e.container.visible||e.container.position.distanceToSquared(s.position)>64)return;e.getHeadWorldPosition(this.head),this.view.subVectors(s.position,this.head);const r=this.view.length();if(r<.42||r>7.4)return;this.forward.set(0,0,-1).applyQuaternion(e.container.quaternion);const a=this.view.dot(this.forward)/r;if(a<.12||(o.uVisorWeight.value=L.smoothstep(a,.12,.58)*(1-L.smoothstep(r,5.1,7.4)),i-this.time<1/15&&this.camera.position.distanceToSquared(this.head)<2.25))return;this.time=i,this.camera.position.copy(this.head),this.forward.y=L.clamp(this.forward.y*.54,-.54,.28),this.camera.lookAt(this.aim.copy(this.head).add(this.forward)),this.camera.updateMatrixWorld(),o.uVisorRay.value.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse),this.localObjects();const l=t.getRenderTarget(),c=t.shadowMap.needsUpdate;t.getClearColor(this.clear);const h=t.getClearAlpha();try{t.shadowMap.needsUpdate=!1,t.setClearColor(0,0),t.setRenderTarget(this.target),t.render(this.scene,this.camera)}finally{t.setClearColor(this.clear,h),t.setRenderTarget(l),t.shadowMap.needsUpdate=c}}dispose(){this.target.dispose();for(const t of[this.objects,this.guests])t.dispose(),t.geometry.dispose(),t.material.dispose()}}function Sr(y){if(y.length<2)return;const t=y[0];let s=0;for(const c of y){const h=c.geometry,u=h.attributes;if(c.skeleton!==t.skeleton||!c.bindMatrix.equals(t.bindMatrix)||!c.bindMatrixInverse.equals(t.bindMatrixInverse)||!c.matrixWorld.equals(t.matrixWorld)||!u.skinIndex||!u.skinWeight||!h.index||h.morphAttributes.position?.length||c.children.length)return;const{start:d,count:m}=h.drawRange;s+=Math.min(h.index.count-d,m)}if(s<3)return;const e=[],i=[],n=[],o=[];for(const c of y){const{attributes:h,index:u,drawRange:{start:d,count:m}}=c.geometry,p=Math.min(u.count,d+m),f=new Int32Array(h.position.count).fill(-1);for(let g=d;g<p;g++){const x=u.getX(g);if(f[x]<0){f[x]=i.length/3,i.push(h.position.getX(x),h.position.getY(x),h.position.getZ(x));for(let w=0;w<4;w++)n.push(h.skinIndex.getComponent(x,w)),o.push(h.skinWeight.getComponent(x,w))}e.push(f[x])}}const r=new St;r.setAttribute("position",new pt(i,3)),r.setAttribute("skinIndex",new ri(n,4)),r.setAttribute("skinWeight",new pt(o,4)),r.setIndex(e);const a=t.geometry;let l=!1;return{parts:y,geometry:r,begin(){if(!(!t.visible||!y.every(c=>c.visible&&c.matrixWorld.equals(t.matrixWorld)))){l=!0,t.geometry=r;for(let c=1;c<y.length;c++)y[c].visible=!1}},end(){if(l){l=!1,t.geometry=a;for(let c=1;c<y.length;c++)y[c].visible=!0}}}}function Bn(y){y.vertexShader=`attribute float _touring;
`+y.vertexShader.replace("#include <project_vertex>",`
    #include <project_vertex>
    #ifdef USE_INSTANCING
      if(_touring>.5&&dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz)<1.)
        gl_Position=vec4(2.,2.,2.,1.);
    #endif`)}function En(y=!1){const t=new li(y?{colorWrite:!1,side:It}:{depthPacking:Pi});return t.onBeforeCompile=Bn,t}function kr(y,t){if(!(!t||t.byteLength<256||t.byteLength%2))try{const s=JSON.parse(new TextDecoder().decode(new Uint8Array(t,0,256))),e=new Map;let i=256;for(const[o,r,a,l=a]of s){if(!Number.isSafeInteger(l)||l<=0||l>a||l%3||!Number.isSafeInteger(a)||a<=0||a%3)return;const c=new Uint16Array(t,i,a);if(c.some(h=>h>=r))return;e.set(o,{count:r,ix:c,cast:l}),i+=2*a}if(i!==t.byteLength)return;const n=[];for(const{geo:o,mat:r}of y){let a=2166136261;if(!o.index)return;for(const h of o.index.array)a=Math.imul(a^h,16777619);const l=e.get(a);if(!l||l.count!==o.attributes.position.count)return;const c=new St;for(const[h,u]of Object.entries(o.attributes))c.setAttribute(h,u);c.morphAttributes=o.morphAttributes,c.morphTargetsRelative=o.morphTargetsRelative,c.setIndex(new wt(l.ix,1)),c.userData.sunIndices=l.cast,n.push({geo:c,mat:r})}return n}catch{return}}function Tr(y){const{position:t,normal:s,color:e}=y.attributes,i=y.index,n=new Map,o=[],r=t.count;function a(M,k){if(M>k){const z=M;M=k,k=z}const P=M*r+k;let A=n.get(P);return A!==void 0||(A=r+o.length/2,o.push(M,k),n.set(P,A)),A}const l=new Uint32Array(i.count*4);for(let M=0;M<i.count;M+=3){const k=i.getX(M),P=i.getX(M+1),A=i.getX(M+2),z=a(k,P),T=a(P,A),R=a(A,k);l.set([k,z,R,z,P,T,R,T,A,z,T,R],M*4)}const c=r+o.length/2,h=new St;h.setIndex(new wt(c>65535?l:Uint16Array.from(l),1));const u=y.attributes._touring;if(u){const M=new Uint8Array(c);for(let k=0;k<r;k++)M[k]=u.getX(k);for(let k=0;k<o.length;k+=2)M[r+k/2]=M[o[k]];h.setAttribute("_touring",new wt(M,1))}const d=e.itemSize,m=new Uint16Array(c*d);for(let M=0;M<r;M++){const k=M*d;m[k]=Math.round(e.getX(M)*65535),m[k+1]=Math.round(e.getY(M)*65535),m[k+2]=Math.round(e.getZ(M)*65535),d===4&&(m[k+3]=Math.round(e.getW(M)*65535))}for(let M=r;M<c;M++){const k=o[(M-r)*2],P=o[(M-r)*2+1];for(let A=0;A<d;A++)m[d*M+A]=m[d*k+A]+m[d*P+A]+1>>1}h.setAttribute("color",new wt(m,d,!0));const p=new U,f=p.clone(),g=p.clone(),x=p.clone(),w=p.clone(),v=p.clone(),b=[],S=[];for(let M=-1;M<(y.morphAttributes.position?.length??0);M++){const k=new Float32Array(c*3),P=new Float32Array(c*3);for(let A=0;A<r;A++)p.fromBufferAttribute(t,A),g.fromBufferAttribute(s,A),M!==-1&&(p.add(v.fromBufferAttribute(y.morphAttributes.position[M],A)),g.add(v.fromBufferAttribute(y.morphAttributes.normal[M],A))),p.toArray(k,A*3),g.normalize().toArray(P,A*3);for(let A=0;A<o.length;A+=2){const z=o[A]*3,T=o[A+1]*3,R=(r+A/2)*3;p.fromArray(k,z),f.fromArray(k,T),g.fromArray(P,z),x.fromArray(P,T),w.subVectors(f,p);const C=.124*L.smoothstep(g.dot(x),.28,.92)*(1-L.smoothstep(w.lengthSq(),.0121,.038));p.lerp(f,.5).addScaledVector(g,-C*g.dot(w)).addScaledVector(x,C*x.dot(w)).toArray(k,R),g.dot(x)>-.996&&g.add(x).normalize(),g.toArray(P,R)}if(M!==-1)for(let A=0;A<k.length;A++)k[A]-=b[0].array[A],P[A]-=S[0].array[A];b.push(new wt(k,3)),S.push(new wt(P,3))}return h.setAttribute("position",b.shift()),h.setAttribute("normal",S.shift()),h.morphTargetsRelative=!0,h.morphAttributes.position=b,h.morphAttributes.normal=S,h}class zr{constructor(t,s,e,i,n){this.rig=t,this.sun=s,this.crowd=i,this.main=n;const o=new Di(1280,1280,xn);o.compareFunction=wn,o.minFilter=o.magFilter=Wt,this.target.depthTexture=o,e.initRenderTarget(this.target)}camera=new Li(-4.25,4.25,4.25,-4.25,.1,80);target=new Ae(1280,1280);depth=new li({colorWrite:!1,side:It});guestDepth=En(!0);focus=new U;frustum=new Fi;playerDepth=!1;coarse=!1;attachments=[];batches=[];enabled={value:!1};vp={value:new xt};original=new Set;meshes=[];surfaces=[];attachReceivers(){this.attachments.length=0,this.rig.trickGroup.updateWorldMatrix(!0,!0),this.rig.trickGroup.traverse(e=>{if(!(e instanceof et)||!e.castShadow)return;const i=e.geometry,n=i.userData.sunRange;if(n){let r=0,a=0;e.onBeforeShadow=()=>{this.coarse&&(r=i.drawRange.start,a=i.drawRange.count,i.setDrawRange(n.start,n.count))},e.onAfterShadow=()=>{this.coarse&&i.setDrawRange(r,a)};return}if(e.customDepthMaterial?.name)return;i.boundingSphere||i.computeBoundingSphere();const o=e instanceof us?1:e.matrixWorld.getMaxScaleOnAxis();i.boundingSphere.radius*2*o<.51&&this.attachments.push(e)});for(const e of this.batches)e.geometry.dispose();this.batches.length=0;const t=new Map;this.rig.trickGroup.traverse(e=>{!(e instanceof us)||e.customDepthMaterial?.name||e.children.length||e.geometry.morphAttributes.position?.length||!e.visible||(t.has(e.skeleton)||t.set(e.skeleton,[]),t.get(e.skeleton).push(e))}),this.rig.detail.shadowMode(!0);try{for(const e of t.values()){const i=Sr(e);i&&this.batches.push(i)}}finally{this.rig.detail.shadowMode(!1)}const s=new Set;for(const e of[this.rig.trickGroup,this.crowd.riders])e.traverse(i=>{if(i instanceof et)for(const n of Array.isArray(i.material)?i.material:[i.material])s.has(n)||!n.userData.__tlPatched||(s.add(n),this.patch(n,!0))})}patch(t,s=!1){const e=t.onBeforeCompile,i=t.customProgramCacheKey();t.customProgramCacheKey=()=>i+(s?"-rider-self":"-rider-sun"),t.onBeforeCompile=(n,o)=>{e.call(t,n,o),n.uniforms.uNearSun={value:this.target.depthTexture},n.uniforms.uNearVP=this.vp,n.uniforms.uNearOn=this.enabled,n.fragmentShader=`
        uniform highp sampler2DShadow uNearSun;
        uniform mat4 uNearVP;
        uniform bool uNearOn;
      `+n.fragmentShader.replace("vec4 tlSkySample =",`
        if(uNearOn){
          vec3 p = (uNearVP*vec4(vTlWorldPos,1.)).xyz*.5+.5;
          if(all(greaterThan(p,vec3(0.))) && all(lessThan(p,vec3(1.)))){
            p.z-=${s?".000165":".000035"};
            // Translate a 1:2:1 tent continuously over texel centres.
            // Combine adjacent weights with the comparison sampler.
            // Four lookups cover all sixteen texels with no rotation
            // of the filter as a thin edge moves across the snow.
            vec2 uv=p.xy*1280.;
            vec2 f=fract(uv-.5), centre=uv-f;
            vec2 a=3.-2.*f, b=1.+2.*f;
            vec2 lo=(centre-(1.-f)/a)/1280.;
            vec2 hi=(centre+1.+f/b)/1280.;
            float left=texture(uNearSun,vec3(lo,p.z))*a.x+
                       texture(uNearSun,vec3(hi.x,lo.y,p.z))*b.x;
            float right=texture(uNearSun,vec3(lo.x,hi.y,p.z))*a.x+
                        texture(uNearSun,vec3(hi,p.z))*b.x;
            float lit=(left*a.y+right*b.y)*.0625;
            tlSunVis *= ${s?".13+.87*lit":"lit"};
          }
        }
        vec4 tlSkySample =`)}}moveCaster=t=>{if(!(t instanceof et))return;t.castShadow&&(this.original.add(t),t.castShadow=!1),this.meshes.push(t),this.surfaces.push(t.material);const s=t.customDepthMaterial;t.material=s?.name?s:this.depth};render(t,s,e){const i=this.rig.container,n=this.rig.trickGroup,o=e&&this.sun.y>.05,r=this.crowd.guestFocus,a=s.position.distanceToSquared(i.position),l=o&&i.visible&&a<1024&&(!r||a<196),c=l||o&&!!r,h=l?this.crowd.nearGuest:!!r;(c!==this.enabled.value||this.playerDepth!==l)&&(this.enabled.value=c,t.shadowMap.needsUpdate=!0,l||this.restoreCasters(),this.playerDepth=l);const u=(this.main.camera.right-this.main.camera.left)/this.main.mapSize.x,d=!l&&a>1764&&u>(this.coarse?.51:.56);if(d!==this.coarse){for(const v of this.attachments)v.castShadow=!d;this.coarse=d,t.shadowMap.needsUpdate=!0}if(!c)return;this.focus.copy(l?i.position:r),this.focus.y+=.89,this.camera.position.copy(this.focus).addScaledVector(this.sun,12),this.camera.lookAt(this.focus),this.camera.updateMatrixWorld(),this.vp.value.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse);const m=t.getRenderTarget(),p=t.shadowMap.needsUpdate,f=this.crowd.riders,g=n.overrideMaterial,x=f.overrideMaterial,w=t.autoClear;try{if(t.shadowMap.needsUpdate=!1,n.overrideMaterial=null,t.setRenderTarget(this.target),l){n.traverseVisible(this.moveCaster),this.rig.detail.shadowMode(!0);for(const v of this.batches)v.begin();t.render(n,this.camera)}else t.clear();h&&(t.autoClear=!1,this.crowd.guestPass("shadow",this.frustum.setFromProjectionMatrix(this.vp.value)),f.overrideMaterial=this.guestDepth,t.render(f,this.camera))}finally{if(l){for(let v=0;v<this.meshes.length;v++)this.meshes[v].material=this.surfaces[v];this.meshes.length=this.surfaces.length=0;for(const v of this.batches)v.end();this.rig.detail.shadowMode(!1)}t.autoClear=w,h&&this.crowd.guestPass("colour"),f.overrideMaterial=x,t.setRenderTarget(m),n.overrideMaterial=g,t.shadowMap.needsUpdate=p}}restoreCasters(){for(const t of this.original)t.castShadow=!0;this.original.clear()}dispose(){if(this.restoreCasters(),this.coarse)for(const t of this.attachments)t.castShadow=!0;this.attachments.length=0;for(const t of this.batches)t.geometry.dispose();this.batches.length=0,this.target.dispose(),this.depth.dispose(),this.guestDepth.dispose()}}function pi(y,t,s,e,i){const n=s-t,o=.5*(s-y)-n,r=.5*(e-t)-n;return i*(1-i)*((1-i)*o-i*r)}const le=(y,t,s)=>y+(t-y)*s;function mi(y,t,s,e,i,n){return i+n<=1?y+(t-y)*i+(s-y)*n:e+(s-e)*(1-i)+(t-e)*(1-n)}function In(y,t,s,e,i,n,o,r){const a=Math.max(0,e-n),l=Math.min(1,e+n),c=Math.max(0,i-n),h=Math.min(1,i+n),u=y[t],d=y[t+1]-o,m=y[t+s]-r,p=y[t+s+1]-o-r;let f=Math.max(mi(u,d,m,p,a,c),mi(u,d,m,p,a,h),mi(u,d,m,p,l,c),mi(u,d,m,p,l,h));const g=Math.max(a,1-h),x=Math.min(l,1-c);return g<=x&&(f=Math.max(f,m+(d-m)*(d>m?x:g))),f+e*o+i*r}class Pr{constructor(t,s,e,i){this.cols=t,this.split=s,this.raw=e;const n=t-1,o=this.stride=s+1,r=this.offset=new Int32Array(t*t).fill(-1);let a=0;for(let c=1;c<n-1;c++)for(let h=1;h<n-1;h++){const u=c*t+h;(i[u]||i[u+1]||i[u+t]||i[u+t+1])&&(r[u]=a,a+=o*o)}const l=this.heights=new Float32Array(a);for(let c=1;c<n-1;c++)for(let h=1;h<n-1;h++){const u=c*t+h,d=r[u];if(d<0)continue;const m=c%32!==0&&r[u-t]>=0,p=(c+1)%32!==0&&r[u+t]>=0,f=h%32!==0&&r[u-1]>=0,g=(h+1)%32!==0&&r[u+1]>=0,x=u+t;for(let w=0;w<o;w++){const v=w/s,b=le(e[u],e[x],v)+(f?pi(e[u-t],e[u],e[x],e[x+t],v):0),S=le(e[u+1],e[x+1],v)+(g?pi(e[u-t+1],e[u+1],e[x+1],e[x+t+1],v):0);for(let M=0;M<o;M++){const k=M/s,P=m?pi(e[u-1],e[u],e[u+1],e[u+2],k):0,A=p?pi(e[x-1],e[x],e[x+1],e[x+2],k):0;l[d+o*w+M]=le(b,S,k)+le(P,A,v)}}}}offset;heights;stride;sample(t,s,e){const i=s*this.split,n=e*this.split,o=Math.min(this.split-1,Math.floor(i)),r=Math.min(this.split-1,Math.floor(n)),a=t+r*this.stride+o,l=a+this.stride,c=i-o,h=n-r,u=this.heights;return c+h<=1?u[a]+c*(u[a+1]-u[a])+h*(u[l]-u[a]):u[l+1]+(1-c)*(u[l]-u[l+1])+(1-h)*(u[a+1]-u[l+1])}ceiling(t,s,e,i,n,o,r){const a=this.split,l=this.stride,c=this.heights,h=Math.max(0,Math.floor((s-i)*a)),u=Math.min(a-1,Math.floor((s+i)*a)),d=Math.max(0,Math.floor((e-i)*a)),m=Math.min(a-1,Math.floor((e+i)*a));let p=-1/0;for(let f=d;f<=m;f++)for(let g=h;g<=u;g++)p=Math.max(p,In(c,t+f*l+g,l,s*a-g,e*a-f,i*a,o/(n*a),r/(n*a)));return p}extend(t){const s=this.raw,e=t.attributes,i=s.length+this.heights.length,n=new wt(new Float32Array(i*3),3),o=new wt(new Float32Array(i*3),3),r=new wt(new Float32Array(i*2),2);n.array.set(e.position.array),o.array.set(e.normal.array),r.array.set(e.uv.array);const a=(c,h,u,d,m)=>{const p=h+u,f=h+this.cols*u;return le(le(c[h],c[p],d),le(c[f],c[f+u],d),m)},l=new U;for(let c=0;c<this.offset.length;c++){const h=this.offset[c];if(h<0)continue;const u=c+this.cols,d=n.getY(c)-s[c],m=n.getY(c+1)-s[c+1],p=n.getY(u)-s[u],f=n.getY(u+1)-s[u+1];for(let g=0;g<=this.split;g++)for(let x=0;x<=this.split;x++){const w=x/this.split,v=g/this.split,b=h+g*this.stride+x,S=b+s.length,M=le(le(d,m,w),le(p,f,w),v);n.setXYZ(S,le(n.getX(c),n.getX(c+1),w),this.heights[b]+M,le(n.getZ(c),n.getZ(u),v)),r.setXY(S,le(r.getX(c),r.getX(c+1),w),le(r.getY(c),r.getY(u),v)),l.set(a(o.array,c*3,3,w,v),a(o.array,c*3+1,3,w,v),a(o.array,c*3+2,3,w,v)).normalize(),o.setXYZ(S,l.x,l.y,l.z)}}t.setAttribute("position",n).setAttribute("normal",o).setAttribute("uv",r)}tile(t){const s=this.split;let e=0;for(let o=0;o<t.length;o+=6)this.offset[t[o]]>=0&&e++;if(!e)return t;const i=new Uint32Array(t.length+e*(s*s-1)*6);let n=0;for(let o=0;o<t.length;o+=6){const r=t[o],a=this.offset[r],l=a<0?1:s,c=a<0?this.cols:this.stride,h=a<0?r:this.offset.length+a;for(let u=0;u<l;u++)for(let d=0;d<l;d++){const m=h+u*c+d,p=m+c;i[n++]=m,i[n++]=p,i[n++]=m+1,i[n++]=p,i[n++]=p+1,i[n++]=m+1}}return i}}const Ar=y=>y==="jiangjunshan"?2048:1360,Cr=new Set(["jiangjunshan","silkroad","kunlun","baiyun","jikepulin","koktokay","nalati","qinggeli","sayram","shennongjia","tianchi","hl_yabuli","hl_jihua","jl_beidahu","jl_songhuahu","jl_wanfeng","jl_changbaishan_wanda","jl_changbaishan_luneng","jl_miaoxiangshan","jl_lianhuashan","ln_dongbeiya"]);class Rr{texture=new ee(new Uint8Array(1),1,1,Bi);constructor(t=!1){this.texture.anisotropy=t?2:5,this.texture.magFilter=Wt,this.texture.minFilter=yn,this.texture.generateMipmaps=!0,this.texture.needsUpdate=!0}async load(t){const s=t.split("/").pop();if(!Cr.has(s))return;const e=Ar(s);try{const i=await fetch(t+"/winter_cover.bin"+(s==="jiangjunshan"?"?v=6":""));if(!i.ok)return;let n=await i.arrayBuffer();if(n.byteLength!==e*e){const o=new Blob([n]).stream().pipeThrough(new DecompressionStream("gzip"));n=await new Response(o).arrayBuffer()}if(n.byteLength!==e*e)return;this.texture.image={width:e,height:e,data:new Uint8Array(n)},this.texture.needsUpdate=!0}catch{}}}const Dr=`
  uniform sampler2D uWinterCover;
  varying vec2 vSurvey;
  vec2 projectSnow(vec2 xz) {
    if(textureSize(uWinterCover,0).x!=2048)return xz/13600.;
    vec2 d=max(abs(xz)-5120.,vec2(0.));
    return (xz+sign(xz)*(2.*d/(1.+sqrt(1.+d/1024.))-d))/20480.;
  }`,_n=(y=!1)=>`
  ${y?"varying vec2 vSurvey;":""}
  uniform sampler2D uWinterCover;
  vec3 winterMask(vec2 xz,vec2 drift) {
    float width=float(textureSize(uWinterCover,0).x);
    vec2 uv=${y?"vSurvey":"xz*(.1/width)"};
    float edge=max(abs(uv.x),abs(uv.y));
    // Let the coarse snowline break against small local ridges.
    // Derivatives follow the ground, independent of the fine displacement.
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    vec2 local=uv+.5+drift/width;
    float s=textureGrad(uWinterCover,local,dx*.69,dy*.69).r;
    // Estimate the regional snow cover before remapping the spectral
    // samples. This retains narrow rock ribs in otherwise white valleys.
    // The reference follows the pixel footprint in the distance.
    // On a foreshortened hillside a large step along the slope can
    // coexist with a sub-texel step across it. Use the short axis
    // bounded by the anisotropic filter, not the full long axis,
    // when deciding how much spectral contrast is still resolved.
    vec2 spans=vec2(dot(dx,dx),dot(dy,dy))*width*width;
    float major=max(spans.x,spans.y);
    float footprint=max(min(spans.x,spans.y),major*.25);
    float mean=textureLod(uWinterCover,local,max(2.13,1.16+.5*log2(max(.01,footprint)))).r;
    float contrast=clamp(s-mean,-.115,.253)*smoothstep(.01,.028,mean);
    float valid=smoothstep(.001,.026,s)*(1.-smoothstep(.378,.492,edge));
    float bare=max(0.,s-.02745)*1.02823;
    if(width==2048.){
      // Redistribute the narrow reflectance range over Altay's snow,
      // retaining clean snow as well as the small, dark gullies.
      bare=mix(bare,smoothstep(.096,.526,bare),.36);
      ${y?`
        // Average snow and rock before applying contrast when a pixel
        // spans an entire slope. Avoid contour bands at grazing angles.
        valid*=1.-.69*smoothstep(6.,56.,footprint);`:""}
    }
    return vec3(bare,valid,contrast*valid);
  }`,As=22,Ms=14,Ue=As+1,Ss=9.46;class Lr{cells=new Map;key(t,s){return Math.floor(t/32)*65536+Math.floor(s/32)}add(t,s,e,i){const n=t.elements,o=Math.hypot(n[0],n[2]),r=n[13]+.376*o,a=new U(0,0,-10.16).applyMatrix4(t),l=r-s.getBaseHeight(a.x,a.z),c=L.clamp(4.5+l*1.84/o,5.8,13.1),h=new Float32Array(Ue*(Ms+1)),u={x:a.x,z:a.z,c:n[0]/(o*o),s:n[8]/(o*o),length:c,h},d=e.length/3,m=new U;for(let f=0;f<=Ms;f++)for(let g=0;g<=As;g++){const x=f/Ms,w=(2*g/As-1)*Ss,v=x*c;m.set(w,0,-10.16-v).applyMatrix4(t);const b=s.getBaseHeight(m.x,m.z),S=Math.exp(-((Math.abs(w)-3.25)**2)*.48),M=.43*Math.sin(m.x*.82+m.z*.31)+.27*Math.sin(2.15*w-.41*v),k=L.smoothstep(x,.034,.34),P=Math.abs(w)+k*(.43*M+.35*x),A=1-L.smootherstep(P,4.63+2.37*(1-x*x),Ss),z=1-L.smootherstep(x,.023,.891+.102*S+.081*M),T=.028*Math.exp(-((Math.abs(w)-3.25)**2))+.009*Math.sin(m.x*.83+m.z*1.48),R=r-o*(T+.058*v),C=f*Ue+g,B=d+C,D=A*z,E=Math.max(P/Ss,x),F=.007+.076*L.smoothstep(E,.88,1);h[C]=b+D*Math.max(.064,R-b)-(1-D)*F,e.push(m.x,h[C],m.z),g<As&&f<Ms&&i.push(B,B+1,B+Ue,B+1,B+Ue+1,B+Ue)}const p=Math.hypot(c,Ss)*o+3;for(let f=Math.floor((u.x-p)/32);f<=Math.floor((u.x+p)/32);f++)for(let g=Math.floor((u.z-p)/32);g<=Math.floor((u.z+p)/32);g++){const x=f*65536+g;let w=this.cells.get(x);w||this.cells.set(x,w=[]),w.push(u)}}nearby(t,s){const e=this.cells.get(this.key(t,s));if(!e)return!1;for(const i of e){const n=t-i.x,o=s-i.z;if(Math.abs(n*i.c-o*i.s)>Ss+4)continue;const r=-(n*i.s+o*i.c);if(r>-4&&r<i.length+4)return!0}return!1}height(t,s,e){const i=this.cells.get(this.key(t,s));if(!i)return e;for(const n of i){const o=t-n.x,r=s-n.z,a=((o*n.c-r*n.s)/Ss+1)*As*.5,l=-(o*n.s+r*n.c)*Ms/n.length;if(a<0||a>=As||l<0||l>=Ms)continue;const c=Math.floor(a),h=Math.floor(l),u=h*Ue+c,d=n.h,m=a-c,p=l-h,f=m+p<=1?d[u]+m*(d[u+1]-d[u])+p*(d[u+Ue]-d[u]):d[u+Ue+1]*(m+p-1)+d[u+Ue]*(1-m)+d[u+1]*(1-p);e=Math.max(e,f)}return e}}function Ai(y,t){const s=.51+.23*Math.sin(1.33*y+.79*t)+.14*Math.sin(5.4*t-1.22*y),e=.09*Math.cos(4.7*y+2.31*t)+.075*Math.sin(11.6*y-7.1*t);return Math.min(1,Math.max(0,s+e))}class Fr{field;origin=new U;pixels;x0=NaN;z0=NaN;ends=new Float64Array(4);previousPressure=new Float32Array(2);previousRadius=0;pitch;size;constructor(t=!1){const s=this.size=t?128:256;this.pitch=t?.054:.041,this.pixels=new Uint32Array(s*s).fill(8421504);const e=this.field=new ee(new Uint8Array(this.pixels.buffer),s,s);e.minFilter=e.magFilter=Wt,e.wrapS=e.wrapT=Lt,e.needsUpdate=!0,this.origin.set(1e6,1e6,1/(s*this.pitch))}clear(){this.x0=this.z0=NaN,this.pixels.fill(8421504),this.field.needsUpdate=!0}stamp(t,s,e,i,n,o,r,a,l,c,h){const u=this.size,d=u-1,m=this.pixels,p=1/this.pitch,f=Math.floor(t*p)-u/2,g=Math.floor(s*p)-u/2,x=f-this.x0,w=g-this.z0;if(!(Math.abs(x)<u&&Math.abs(w)<u))m.fill(8421504);else{const A=w>0?this.z0+u:g,z=x>0?this.x0+u:f;for(let T=0;T<Math.abs(w);T++){const R=(A+T&d)*u;m.fill(8421504,R,R+u)}for(let T=0;T<u;T++)for(let R=0;R<Math.abs(x);R++)m[T*u+(z+R&d)]=8421504}this.x0=f,this.z0=g,this.origin.set((f+u/2)/p,(g+u/2)/p,p/u);const v=Math.tanh(a*3.36),b=Math.min(1,l*3.35),M=(Ai(t,s)-.5)*(1-.92*c),P=((n?.048:.108)*(1-.81*Math.abs(v))+b*(n?.069:.143))*(1+.85*M)*p;for(let A=0;A<(n?2:1);A++){const z=(n?A?r:o:0)+(n?.04:.105)*v,T=(t+e*z)*p-.5,R=(s+i*z)*p-.5,C=Math.min(1,(.23+c*.58+Math.abs(v)*.37+(n?(A?-1:1)*v*.32:0))*(1+1.09*M));if(h){const B=this.ends[A*2],D=this.ends[A*2+1],E=T-B,F=R-D,I=this.previousPressure[A],_=this.previousRadius,N=Math.max(P,_)*1.57+2+3.4*Math.abs(v),Y=Math.max(1e-5,E*E+F*F),V=Math.ceil(Math.min(B,T)-N),H=Math.max(B,T)+N,X=Math.ceil(Math.min(D,R)-N),W=Math.max(D,R)+N;for(let K=X;K<=W;K++)for(let Z=V;Z<=H;Z++){const q=Math.min(1,Math.max(0,((Z-B)*E+(K-D)*F)/Y)),j=Z-B-E*q,O=K-D-F*q,G=j*j+O*O;if(G>=N*N)continue;const J=Math.sqrt(G),Q=Math.max(0,-(j*e+O*i)*v/Math.max(.1,J)),$=.47*Math.sin(Z*.87+K*.47)+.53*Math.sin(Z*.12-K*.17),tt=I+(C-I)*q,st=(_+(P-_)*q)*(1+.2*$+.36*Q),at=Q*(.24+.62*b+.41*c),nt=(.94+.74*$)*at,it=(J-st)/1.42,ot=it/(1+nt);if(ot>1.14)continue;const rt=(K&d)*u+(Z&d),dt=1-L.smoothstep(it,-.83,.64),lt=L.smoothstep(ot,.09,.58)*(1-L.smoothstep(ot,.58,1.14)),mt=j*e+O*i,ft=Math.max(0,1-Math.abs(Math.abs(mt)-st*.78)/1.14)*(.59+.41*$)*(.65+.35*Math.abs(v))*(1-.58*Q),yt=n?1:.47+(.32*Math.abs(v)+.13*b)*(.84+.53*$),kt=(dt*(.84+.15*$)*yt-(.21+.69*Q)*(.98+.23*$)*lt)*tt,Ct=(128-(m[rt]&255))/128;if(kt>0?Ct>=kt:Ct>0||Ct<=kt)continue;const zt=L.clamp((.57-ot)*4.7,-1,1),Yt=(.67*Math.max(0,1-(it+.12)**2*1.92)+(.37+.29*Q)*zt*lt)*tt/Math.max(.17,J),Kt=128-Math.round(kt*121),se=Math.round(255*tt*ft);m[rt]=Kt|128+Math.round(119*Yt*j)<<8|128+Math.round(119*Yt*O)<<16|se<<24}}this.ends[2*A]=T,this.ends[2*A+1]=R,this.previousPressure[A]=C}this.previousRadius=P,this.field.needsUpdate=!0}}function Br(y,t,s){let e=s?55293:30417;const i=()=>((e=Math.imul(e,1664525)+1013904223)>>>0)/4294967296,n=t/24,o=s*t/2,r=new Float32Array(t*t/2),a=new Float32Array(r.length),l=L.smoothstep;for(let d=0;d<56;d++){const m=i()>.43?1:-1,p=[-.97,-.63,-.19,.24,1.17][d%5]*(s?-1:1)+(i()-.5)*.49;let f=(i()-.5)*1.47,g=.21+.41*i();const x=.35+.206*i(),w=.093+.074*i(),v=.54+.45*i();let b=(i()-.5)*1.13;const S=.81+i()*.28,M=(i()-.5)*.17;for(let k=0;k<31;k++){b+=(p+M-b)*.19+(i()-.5)*.258,f+=Math.sin(b)*x,g+=Math.cos(b)*x;const P=k%2===0?1:-1,A=b+P*(.087+.24*i())+(i()-.5)*.24,z=Math.sin(A),T=Math.cos(A),R=t*.5+(f+P*w*T)*n,C=(g-P*w*z)*n,B=v*l(g,0,.68)*(1-l(Math.max(Math.abs(f),g),7.58,11.3));if(!B)continue;const D=Math.ceil(.27*n),E=.42+i()*.67,F=.27+i()*.78;for(let I=Math.round(C)-D;I<=Math.round(C)+D;I++)if(!(I<0||I>=t/2))for(let _=Math.round(R)-D;_<=Math.round(R)+D;_++){if(_<0||_>=t)continue;const N=(_-R)/n,Y=(I-C)/n,V=Math.abs(N*T-Y*z)/S,H=(N*z+Y*T)*m/S,X=Math.hypot(Math.max(0,Math.abs(H)-.113),V)-.069+.012*l(-H,-.02,.09)+.009*(i()-.5);if(X>.041)continue;const W=l(Math.abs(H+.038),.012,.027),K=(1-l(X,-.018,.008))*(.29+.71*W),Z=1-l(Math.abs(X-.015),.004,.029),q=.77+.16*Math.cos(171*H)+.19*i(),j=I*t+_;r[j]+=B*(1-l(X,-.026,.041));const O=109*K*q*(H<-.04?E:F);a[j]=a[j]*(1-.7*K)+B*(51*Z-O)}}}const c=48,h=c/t,u=new Float32Array(c*c/2);for(let d=0;d<t/2;d++)for(let m=0;m<t;m++)u[Math.floor(d*h)*c+Math.floor(m*h)]+=r[d*t+m]*h*h;for(let d=0;d<t/2;d++)for(let m=0;m<t;m++){const p=Math.max(0,m*h-.5),f=Math.max(0,d*h-.5),g=Math.floor(p),x=Math.floor(f),w=x*c+g,v=g<c-1?w+1:w,b=x<c/2-1?c:0,S=(u[w]*(1-p+g)+u[v]*(p-g))*(1-f+x)+(u[w+b]*(1-p+g)+u[v+b]*(p-g))*(f-x),M=l(S,.106,1.21),k=a[d*t+m]*(1-.87*M)-M*17;y[4*((t-1-o-d)*t+m)+2]=128+Math.max(-97,Math.min(46,k))}}class Er{entries=[new me(1e6,1e6,0,1),new me(1e6,1e6,0,1)];set(t,s,e,i){const n=Math.cos(e.rotation.y),o=Math.sin(e.rotation.y);this.entries[s].set(e.position.x+o*i,e.position.z+n*i,o,n);const{data:r,width:a}=t.image;Br(new Uint8ClampedArray(r.buffer,r.byteOffset,r.byteLength),a,s),t.needsUpdate=!0}}function Ir(y,t){for(let s=0;s<y.length;s+=4*t)for(let e=0;e<t;e++){const i=s+4*(e===0?t-1:e-1),n=s+4*(e===t-1?0:e+1);y[s+4*e+3]=128+y[n+1]-y[i+1]}}function _r(){const y=document.createElement("canvas"),t=1024;y.width=y.height=t;const s=y.getContext("2d",{willReadFrequently:!0});s.fillStyle="#808080",s.fillRect(0,0,t,t);let e=60032;const i=()=>(e=Math.imul(e,1664525)+1013904223>>>0)/4294967296;s.lineCap="round";for(let a=0;a<31;a++){const l=i()*t,c=i()*t,h=i()*Math.PI*2,u=.55+i()*.61,d=30+i()*130,m=(1+Math.floor(i()*2))*Math.PI*2/t,p=i()>.6,f=(p?2:4.5)*u,g=.22+i()*.51,x=i()<.5?1:-1;for(const w of p?[-3.8,3.8]:[0])for(const v of[-1,0,1]){const b=new Path2D;for(let k=0;k<=t;k+=3){const P=l+Math.sin(h+k*m)*d+w+.49*(i()-.5)+Math.sin(k*.069+h)*.84;b.lineTo(P+v*t,k)}const S=s.createLinearGradient(0,0,0,t);for(let k=0;k<=24;k++){const P=k/24,A=.46+.42*Math.sin(2*Math.PI*(P+c/t));S.addColorStop(P,"rgba(17,29,46,"+g*A+")")}const M=s.createLinearGradient(0,0,0,t);for(let k=0;k<=72;k++){const P=k/72,A=.35+.32*Math.cos(P*t*m+h)+.22*Math.sin(30*Math.PI*P+h),z=g*(.08+Math.max(0,A)*.87);M.addColorStop(P,"rgba(255,255,255,"+z+")")}s.save(),s.translate(x*f*.43,0),s.lineWidth=f*(p?1.89:1.74),s.strokeStyle=M,s.stroke(b),s.restore(),s.lineWidth=f,s.strokeStyle=S,s.stroke(b)}}const n=s.getImageData(0,0,t,t);s.fillStyle="#808080",s.fillRect(0,0,t,t);for(let a=0;a<78;a++){let l=i()*t,c=i()*t,h=i()*Math.PI*2;const u=12+i()*39,d=(i()-.5)*.076,m=11+i()*5;for(let p=0;p<u;p++){const f=p%2?1:-1;h+=d+(i()-.5)*.17,l+=Math.cos(h)*m,c+=Math.sin(h)*m;const g=l+Math.sin(h)*f*3.5,x=c-Math.cos(h)*f*3.5;s.save(),s.translate((g+2*t)%t,(x+2*t)%t),s.rotate(h-f*.17),s.globalAlpha=.29+i()*.49,s.fillStyle="#efefef",s.fillRect(-4,-2.5,10,4.8),s.fillStyle="#303030",s.fillRect(-4.2,-1.65,3,3.5),s.fillRect(-.6,-1.7,5,3.6),s.fillStyle="#777777",s.fillRect(1,-1.7,.84,3.6),s.restore()}}const o=s.getImageData(0,0,t,t).data;for(let a=0;a<o.length;a+=4)n.data[a]=o[a];Ir(n.data,t);const r=new ee(new Uint8Array(n.data.buffer),t,t);return r.flipY=r.generateMipmaps=!0,r.minFilter=je,r.magFilter=Wt,r.needsUpdate=!0,r.wrapS=r.wrapT=Lt,r.anisotropy=2,r}function Nr(){const t=document.createElement("canvas");t.width=512,t.height=512;const s=t.getContext("2d"),e=s.createImageData(512,512),i=e.data,n=(c,h,u,d)=>{const m=(c%u+u)%u,p=(h%u+u)%u;let f=Math.imul(m*374761393+p*668265263+d*1442695041,1274126177);f=(f^f>>>16)>>>0;const g=f/4294967296*Math.PI*2;return[Math.cos(g),Math.sin(g)]},o=(c,h,u,d)=>{const m=c*u,p=h*u,f=Math.floor(m),g=Math.floor(p),x=m-f,w=p-g,v=x*x*x*(x*(x*6-15)+10),b=w*w*w*(w*(w*6-15)+10),[S,M]=n(f,g,u,d),[k,P]=n(f+1,g,u,d),[A,z]=n(f,g+1,u,d),[T,R]=n(f+1,g+1,u,d),C=S*x+M*w,B=k*(x-1)+P*w,D=A*x+z*(w-1),E=T*(x-1)+R*(w-1),F=C+v*(B-C),I=D+v*(E-D);return F+b*(I-F)},r=new Float32Array(512*512);for(let c=0;c<512;c++){const h=c/512;for(let u=0;u<512;u++){const d=u/512,m=o(d,h,4,11)*.44,p=o(d,h,8,29)*.27,f=o(d,h,16,53)*.17,g=o(d,h,32,97)*.12;r[c*512+u]=m+p+f+g}}const a=7.2;for(let c=0;c<512;c++){const h=(c-1+512)%512,u=(c+1)%512;for(let d=0;d<512;d++){const m=(d-1+512)%512,p=(d+1)%512,f=(r[c*512+p]-r[c*512+m])*a,g=(r[u*512+d]-r[h*512+d])*a,x=1/Math.sqrt(f*f+g*g+1),w=-f*x,v=-g*x,b=x,S=(c*512+d)*4;i[S]=Math.floor((w*.5+.5)*255),i[S+1]=Math.floor((v*.5+.5)*255),i[S+2]=Math.floor((b*.5+.5)*255),i[S+3]=255}}s.putImageData(e,0,0);const l=new ne(t);return l.wrapS=Lt,l.wrapT=Lt,l.magFilter=Wt,l.minFilter=je,l.generateMipmaps=!0,l.anisotropy=16,l.repeat.set(320,320),l.needsUpdate=!0,l}function Ur(){const t=document.createElement("canvas");t.width=512,t.height=512;const s=t.getContext("2d"),e=document.createElement("canvas");e.width=512,e.height=512;const i=e.getContext("2d");s.fillStyle="#9aa6b4",s.fillRect(0,0,512,512),i.fillStyle="#000000",i.fillRect(0,0,512,512);let n=9001;const o=()=>(n=n*1664525+1013904223>>>0,n/4294967296),r=14,a=14,l=512/a,c=512/r;for(let d=0;d<r;d++){s.fillStyle="#758292",s.fillRect(0,d*c,512,4),s.fillStyle="#b4c0ce",s.fillRect(0,d*c+4,512,2);for(let m=0;m<a;m++){const p=m*l+6,f=d*c+9,g=l-12,x=c-14,w=o();if(s.fillStyle=w>.82?"#738590":w>.39?"#2c3c4f":"#40515c",s.fillRect(p,f,g,x),w<.38&&(s.fillStyle="#9a9894",s.fillRect(p+1,f+1,g-2,x*(.24+w))),s.fillStyle="#475c74",s.fillRect(p+g*.48,f,2,x),o()>.54){const v=o();i.fillStyle=v>.7?"#ffedd0":v>.25?"#ffc478":"#ffa74f",i.fillRect(p+1,f+1,g-2,x-2)}}}const h=new ne(t);h.wrapS=Lt,h.wrapT=Lt,h.colorSpace=Zt,h.anisotropy=8;const u=new ne(e);return u.wrapS=Lt,u.wrapT=Lt,u.colorSpace=Zt,u.anisotropy=8,{wallTex:h,emitTex:u}}function Hr(y,t,s,e,i){const r=document.createElement("canvas");r.width=512,r.height=160;const a=r.getContext("2d");if(a.fillStyle="#11151d",a.fillRect(0,0,512,160),a.fillStyle=s,a.fillRect(0,0,22,160),a.strokeStyle="rgba(255,255,255,0.22)",a.lineWidth=4,a.strokeRect(2,2,508,156),i){a.font='700 13px "JetBrains Mono", "Inter", monospace';const c=`★ ${i}`,h=a.measureText(c).width,u=10,d=512-h-u*2-14,m=14,p=h+u*2,f=24;a.fillStyle="rgba(230, 59, 46, 0.92)",a.fillRect(d,m,p,f),a.fillStyle="#ffffff",a.textBaseline="middle",a.fillText(c,d+u,m+f*.5+.5)}a.fillStyle="#f8fafc",a.font='bold 48px "Noto Sans SC", "Inter", sans-serif',a.textBaseline="middle",a.fillText(y,44,68),a.fillStyle="#cbd5e1",a.font='600 17px "JetBrains Mono", monospace',a.fillText(`${t.toUpperCase()} · ${e}`,44,124);const l=new ne(r);return l.colorSpace=Zt,l.anisotropy=8,l.needsUpdate=!0,l}const vo={value:new me(0,1,0,0)},Nn=`
  uniform vec4 uAlpineSun;
  vec3 throughAir(vec3 radiance,vec3 world,vec3 sky,float density) {
    vec3 ray=world-cameraPosition;
    float d=length(ray);
    if(d<82.)return radiance;
    // Elevations are relative to the minimum DEM height at this resort.
    // Use the analytic limit on level rays, including nearly flat valleys.
    vec2 h=clamp(vec2(cameraPosition.y,world.y)*.00143,-.21,5.);
    float dh=h.y-h.x;
    float column=abs(dh)<.04?exp(-.5*(h.x+h.y)):(exp(-h.x)-exp(-h.y))/dh;
    float depth=density*d*(.48+1.21*column)*smoothstep(82.,590.,d);
    vec3 dir=ray/d;
    float cosine=clamp(dot(dir,uAlpineSun.xyz),-1.,1.);
    float forward=1./(1.+9.*(1.-cosine));
    float daylight=smoothstep(.02,.28,sky.b);
    float warm=uAlpineSun.w;
    // Blue skylight in shadow. At grazing solar angles finer dust
    // scatters more warm light towards an observer looking up-sun.
    vec3 air=mix(sky,vec3(.38,.552,.824),daylight*(.57-.47*warm));
    air*=.88+.14*cosine*cosine;
    air+=daylight*forward*mix(vec3(.43,.395,.29),vec3(.97,.43,.175),warm);
    vec3 extinction=mix(vec3(.78,.96,1.21),vec3(.94,1.,1.07),min(1.,.81*column));
    vec3 transmission=exp(-depth*extinction);
    vec3 colour=mix(air,radiance,transmission);
    // Dissolve only the open edge of the outer survey into the sky.
    float horizon=smoothstep(16500.,26800.,d);
    return mix(colour,mix(air,vec3(.65,.748,.86),daylight*.87),horizon);
  }
`;function xo(){const y=new ee(new Uint8Array([255,255,255,255]),1,1,es);return y.needsUpdate=!0,y}function Ho(){return xo()}const Ft={uTlSunVis:{value:xo()},uTlHeight:{value:null},uTlSkyVis:{value:xo()},uTlBounds:{value:new me(-4200,-4200,8400,8400)},uTlSunStrength:{value:1},uTlAoStrength:{value:1},uTlDebug:{value:0}},Or=`
varying vec3 vTlWorldPos;
`,Wr=`
#ifdef USE_INSTANCING
  vTlWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vTlWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif
`;function Ci(y){y.fragmentShader=y.fragmentShader.replace("#include <lights_fragment_end>",`
    #if NUM_DIR_LIGHTS > 0 && defined(TERRAIN_IRRADIANCE)
      vec3 upAxis=viewMatrix[1].xyz;
      float incidence=max(0.,dot(directionalLights[0].direction,upAxis));
      float lowerHemisphere=clamp(.5-.5*dot(normal,upAxis),0.,1.);
      vec3 snowFlux=directionalLights[0].color*incidence*tlSnowSun*vec3(.73,.78,.83);
      float lowAngle=1.-saturate(dot(normal,geometryViewDir));
      float mirrorY=dot(reflect(-geometryViewDir,normal),upAxis);
      float returnLobe=mix(1.-smoothstep(-.76,.76,mirrorY),lowerHemisphere,.44);
      irradiance+=snowFlux*lowerHemisphere*.77;
      reflectedLight.indirectSpecular+=snowFlux*returnLobe*RECIPROCAL_PI
        *(.54+.36*lowAngle*lowAngle)*material.specularColor;
    #endif
    #include <lights_fragment_end>`)}const Gr=`
varying vec3 vTlWorldPos;
uniform sampler2D uTlSunVis;
uniform sampler2D uTlSkyVis;
uniform vec4 uTlBounds;
uniform float uTlSunStrength;
uniform float uTlAoStrength;
uniform float uTlDebug;
`,jr=`
  if (uTlDebug > 0.5) {
    if (uTlDebug < 1.5) {
      gl_FragColor.rgb = vec3(tlSunVis);
    } else if (uTlDebug < 2.5) {
      gl_FragColor.rgb = vec3(tlSkySample.r * 1.5);
    } else if (uTlDebug < 3.5) {
      gl_FragColor.rgb = vec3(tlExposure);
    } else {
      gl_FragColor.rgb = vec3(tlSkySample.b);
    }
  }
`,Oo=`
  vec2 tlUv = clamp((vTlWorldPos.xz - uTlBounds.xy) / uTlBounds.zw, 0.0, 1.0);
  float tlSunVis = mix(1.0, texture2D(uTlSunVis, tlUv).r, uTlSunStrength);
  // A body can shadow itself while the snow beside it is still sunlit.
  #define TERRAIN_IRRADIANCE
  float tlSnowSun=tlSunVis;
  vec4 tlSkySample = texture2D(uTlSkyVis, tlUv);
  // R = combined ambient factor stored as 0..1 for a 0..1.5 range; keep luminous shadow floor (0.68..1.08) so shaded snow stays airy & soft
  float tlSkyVis = mix(1.0, clamp(tlSkySample.r * 1.5, 0.68, 1.08), uTlAoStrength);
  float tlExposure = tlSkySample.g;
`;let ks=null;function Vr(){if(ks)return ks;const y=ds.lights_fragment_begin,t="getDirectionalLightInfo( directionalLight, directLight );";return y.includes(t)?(ks=y.replace(t,`${t}
		directLight.color *= tlSunVis;`),ks):(console.warn("[TerrainLighting] directional light hook not found; baked sun visibility disabled."),ks=y,ks)}const Yr=ds.shadowmap_pars_fragment.replace("return mix( 1.0, shadow, shadowIntensity );",`vec2 margin = abs(shadowCoord.xy*2.-1.);
   float penumbra = 1.-smoothstep(.81,.995,max(margin.x,margin.y));
   return mix(1.,shadow,shadowIntensity*penumbra);`),Xr=`
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    uniform highp sampler2DShadow uSnowDepth;
    float getSnowShadow(vec2 size,float intensity,float bias,float radius,vec4 clip) {
      vec3 p=clip.xyz/clip.w;
      p.z+=bias;
      vec2 margin=abs(p.xy*2.-1.);
      float edge=max(margin.x,margin.y);
      #ifdef SNOW_FOOTPRINT
        // A pixel on the far side of a roll can span several metres
        // downhill but only a few centimetres across it. Integrate over
        // that interval, following receiver depth as well as map XY.
        vec3 dx=dFdx(p),dy=dFdy(p);
        vec3 axis=dot(dx.xy,dx.xy)>dot(dy.xy,dy.xy)?dx:dy;
        vec2 span=axis.xy*size;
        float width2=dot(span,span);
      #endif
      if(edge>=.995 || p.z>1.)return 1.;
      #ifdef SNOW_FOOTPRINT
        if(width2>16.){
          // Fade in just beyond the width of the 3x3 PCF kernel.
          // Stop a grazing projection crossing the entire shadow map.
          axis*=min(1.,180.*inversesqrt(width2))*smoothstep(16.,49.,width2);
          float integral=0.;
          for(int j=0;j<8;j++){
            float u=(float(j)+.5)*.125-.5;
            vec2 lateral=vec2((j%2==0?-.41:.41),(j%4<2?.39:-.39))/size;
            integral+=texture(uSnowDepth,p+axis*u+vec3(lateral,0.));
          }
          return mix(1.,integral*.125,intensity*(1.-smoothstep(.81,.995,edge)));
        }
      #endif
      vec2 uv=p.xy*size;
      vec2 f=fract(uv+.5);
      vec2 centre=uv-f;
      vec2 a=2.-f, b=1.+f;
      vec2 first=(centre-(1.-f)/a)/size;
      vec2 last=(centre+1.+f/b)/size;
      float lo=texture(uSnowDepth,vec3(first,p.z))*a.x+
               texture(uSnowDepth,vec3(last.x,first.y,p.z))*b.x;
      float hi=texture(uSnowDepth,vec3(first.x,last.y,p.z))*a.x+
               texture(uSnowDepth,vec3(last,p.z))*b.x;
      float shadow=(lo*a.y+hi*b.y)*(1./9.);
      return mix(1.,shadow,intensity*(1.-smoothstep(.81,.995,edge)));
    }
  #endif
`;function Un(y,t={}){if(y.userData.__tlPatched)return y;y.userData.__tlPatched=!0;const s=y.onBeforeCompile,e=y.customProgramCacheKey?y.customProgramCacheKey():"",i=t.ao!==!1,n=t.receiveCity?Oo.replace("uTlSunVis, tlUv).r","uTlSunVis, tlUv).g"):Oo;return y.onBeforeCompile=function(o,r){if(s.call(this,o,r),o.uniforms.uTlSunVis=Ft.uTlSunVis,o.uniforms.uTlSkyVis=Ft.uTlSkyVis,o.uniforms.uTlBounds=Ft.uTlBounds,o.uniforms.uTlSunStrength=Ft.uTlSunStrength,o.uniforms.uTlAoStrength=Ft.uTlAoStrength,o.uniforms.uTlDebug=Ft.uTlDebug,o.vertexShader.includes("#include <project_vertex>")&&(o.vertexShader=o.vertexShader.replace("void main() {",`${Or}
void main() {`).replace("#include <project_vertex>",`#include <project_vertex>
${Wr}`)),o.fragmentShader=o.fragmentShader.replace("#include <shadowmap_pars_fragment>",Yr),o.fragmentShader.includes("#include <lights_fragment_begin>")){let a=o.fragmentShader.replace("void main() {",`${Gr}
void main() {`),l=Vr();const c="getShadow( directionalShadowMap[ i ],";t.snowDepth&&l.includes(c)&&(o.uniforms.uSnowDepth={value:t.snowDepth},a=(t.shadowFootprint?`#define SNOW_FOOTPRINT
`:"")+Xr+a,l=l.replace(c,"getSnowShadow(")),a=a.replace("#include <lights_fragment_begin>",`${n}
${l}`),i&&(a=a.replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
  reflectedLight.indirectDiffuse *= tlSkyVis;
  reflectedLight.indirectSpecular *= tlSkyVis;`)),o.uniforms.uAlpineSun=vo,o.fragmentShader=Nn+a.replace("#include <fog_fragment>",`
        #if defined(USE_FOG) && defined(FOG_EXP2)
          gl_FragColor.rgb=throughAir(gl_FragColor.rgb,vTlWorldPos,fogColor,fogDensity);
        #else
          #include <fog_fragment>
        #endif`)}if(t.shadowFootprint)for(const a of["vertexShader","fragmentShader"])o[a]=o[a].replace(/varying vec3 (vWorldNorm|vWorldPos|vTlWorldPos|vViewPosition);/g,"centroid varying vec3 $1;");o.fragmentShader.includes("#include <opaque_fragment>")&&(o.fragmentShader=o.fragmentShader.replace("#include <opaque_fragment>",`#include <opaque_fragment>
${jr}`))},y.customProgramCacheKey=()=>`${e}|terrainLight${i?"+ao":""}${t.receiveCity?"+city":""}${t.snowDepth?"+depth":""}${t.shadowFootprint?"+footprint":""}`,y.needsUpdate=!0,y}function Wo(y){let t=0;const s=new Set;return y.traverse(e=>{const i=e;if(!i.isMesh||!i.material)return;const n=Array.isArray(i.material)?i.material:[i.material];for(const o of n)!o||s.has(o)||(s.add(o),!(o.isMeshStandardMaterial||o.isMeshPhysicalMaterial||o.isMeshLambertMaterial||o.isMeshPhongMaterial))||(Un(o),t++)}),t}const Hn=`
  // Same 16 m central projection as ridge_material.mjs. At the edges
  // solve d = q + q*q/1474.56 for q without subtracting similar numbers.
  // Fitted slope directions and signed openness replace a tiled sample.
  vec3 surveySlope(vec2 xz,vec3 n){
    if(textureSize(uErosion,0).x!=1280)return vec3(n.xz,0.);
    vec2 d=max(abs(xz)-5120.,vec2(0.));
    vec2 uv=(xz+sign(xz)*(2.*d/(1.+sqrt(1.+d/368.64))-d))/20480.+.5;
    vec3 e=textureGrad(uErosion,uv,dFdx(uv)*.79,dFdy(uv)*.79).rgb-.5;
    vec2 slope=clamp(e.rg*2.024,-.974,.974);
    vec2 sq=slope*slope;
    return vec3(slope*sqrt((1.-sq.yx)/(1.-sq.x*sq.y)),e.b);
  }
  vec3 wallSample(sampler2D relief, vec3 pos, vec3 n, vec2 scale, vec2 warp) {
    vec2 normal2=n.xz*n.xz;
    vec2 w=normal2*normal2;
    float xWeight=(w.x+.00085)/(w.x+w.y+.0017);
    vec2 yz=vec2(pos.z+.14*pos.x,pos.y-.164*pos.z);
    vec2 xy=vec2(pos.x-.23*pos.z,pos.y+.107*pos.x);
    // Estimate the pixel footprint on the wall before warping the UV.
    // Otherwise a small wrinkle selects a coarse mip over a whole ridge.
    vec3 a=textureGrad(relief,xy*scale+warp,dFdx(xy)*scale,dFdy(xy)*scale).rgb;
    vec3 b=textureGrad(relief,yz*scale+warp.yx+.25,dFdx(yz)*scale,dFdy(yz)*scale).rgb;
    return mix(a,b,xWeight);
  }
`;let Ki=null;function ms(){if(Ki)return Ki;const y=256,t=new Uint8Array(y*y*4),s=(n,o,r,a)=>{const l=(n%r+r)%r,c=(o%r+r)%r;let h=Math.imul(l+a*37,374761393)+Math.imul(c+a*101,668265263);return h=Math.imul(h^h>>>13,1274126177),((h^h>>>16)>>>0)/4294967295},e=(n,o,r,a)=>{const l=n*r,c=o*r,h=Math.floor(l),u=Math.floor(c);let d=l-h,m=c-u;d=d*d*(3-2*d),m=m*m*(3-2*m);const p=s(h,u,r,a),f=s(h+1,u,r,a),g=s(h,u+1,r,a),x=s(h+1,u+1,r,a);return(p*(1-d)+f*d)*(1-m)+(g*(1-d)+x*d)*m};for(let n=0;n<y;n++){const o=n/y;for(let r=0;r<y;r++){const a=r/y,l=e(a,o,16,1),c=.5*e(a,o,8,3)+.25*e(a,o,16,7)+.125*e(a,o,32,13)+.0625*e(a,o,64,29),h=e(a,o,8,41),u=e(a+h*.14,o-h*.09,16,53),d=e(a+u*.06,o+u*.06,32,67),m=Math.pow(Math.max(.001,Math.min(1,h*.56+u*.32+d*.12)),.78),p=1-Math.abs(c*2-1),f=(n*y+r)*4;t[f]=Math.round(l*255),t[f+1]=Math.round(Math.min(1,c*1.06)*255),t[f+2]=Math.round(m*255),t[f+3]=Math.round(Math.max(0,Math.min(1,p))*255)}}const i=new ee(t,y,y,es);return i.wrapS=Lt,i.wrapT=Lt,i.minFilter=je,i.magFilter=Wt,i.generateMipmaps=!0,i.needsUpdate=!0,Ki=i,i}class qr{constructor(t=!1){this.mobilePerf=t,this.winterCover=new Rr(t),this.imprint=new Fr(t),this.meshSegs=t?384:640;const s=new ee(new Uint16Array(4),1,1,es,Ge);s.needsUpdate=!0,this.shaderUniforms={uSplatMap:{value:null},uTrailFlowMap:{value:s},uNoiseTex:{value:ms()},uFlowBounds:{value:new me(-2e3,-2e3,4e3,4e3)},uWorldSize:{value:8400},uHeatmapOpacity:{value:0},uNightFactor:{value:.42},uSunDir:{value:new U(-.9,.16,.15).normalize()},uSunColor:{value:new vt(16751432)},uSnowSparkleTime:{value:0},uAlbedoScale:{value:.88}}}meta;heights;splatData;splatSize=1024;flowMaskCpu=null;flowMaskSize=0;flowBoundsCpu=new me(-2e3,-2e3,4e3,4e3);meshSegs=640;pisteSurface;meshVertexHeights;heightModifier=null;heightOverride=null;splatTexture;winterCover;traffic=_r();doors=new Er;district;imprint;aprons=new Lr;rockRelief=new ts;scree=new ts;ruttedSnow=new ts;powderRelief=new ts;snowNormalMap;mesh;shaderUniforms;riderShadow;snowDepth;async load(t="/data",s){const e=t.replace(/\/$/,""),i=async(x,w)=>{x.image=await new Ca().loadAsync(w),x.wrapS=x.wrapT=Lt,x.anisotropy=x===this.rockRelief?this.mobilePerf?1:2:this.mobilePerf?2:4,x.needsUpdate=!0},[n,o,r]=await Promise.all([co(`${e}/terrain_meta.json`,400,s?.onMeta),ca(`${e}/heightmap.bin`,21e5,s?.onHeightmap),ha(`${e}/terrain_splat.png?v=ne2`,86e4,s?.onSplat),this.winterCover.load(e),i(this.scree,e+"/slopes.jpg?v=3").catch(()=>i(this.scree,gt("/textures/scree.jpg"))),i(this.rockRelief,gt("/textures/aerial_rocks_02.jpg")),i(this.ruttedSnow,gt("/textures/snow_01.jpg")),i(this.powderRelief,gt("/textures/snow_02.jpg"))]);this.meta=n,this.shaderUniforms.uWorldSize.value=n.worldSize;const a=new Uint16Array(o),l=n.gridSize*n.gridSize,c=new Float32Array(l),h=n.maxElev-n.minElev;for(let x=0;x<l;x++){const w=n.minElev+a[x]/65535*h;c[x]=w-n.baseElev}const u=n.gridSize,d=new Float32Array(l),m=new Float32Array(l);for(let x=0;x<u;x++){const w=x*u;for(let v=0;v<u;v++){const b=Math.max(0,v-1),S=Math.min(u-1,v+1);d[w+v]=(c[w+b]+6*c[w+v]+c[w+S])*.125}}for(let x=0;x<u;x++){const w=Math.max(0,x-1)*u,v=x*u,b=Math.min(u-1,x+1)*u;for(let S=0;S<u;S++)m[v+S]=(d[w+S]+6*d[v+S]+d[b+S])*.125}this.heights=m,this.splatSize=r.width;const p=document.createElement("canvas");p.width=r.width,p.height=r.height;const f=p.getContext("2d");f.drawImage(r,0,0),this.splatData=f.getImageData(0,0,r.width,r.height).data;const g=new ts(r);g.colorSpace=Aa,g.wrapS=Be,g.wrapT=Be,g.minFilter=je,g.magFilter=Wt,g.anisotropy=this.mobilePerf?1:8,g.flipY=!1,g.needsUpdate=!0,this.splatTexture=g,this.shaderUniforms.uSplatMap.value=g,this.buildTerrainMesh()}loadImage(t){return new Promise((s,e)=>{const i=new Image;i.crossOrigin="anonymous",i.onload=()=>s(i),i.onerror=e,i.src=t})}setHeightModifier(t){this.heightModifier=t}parkIntersects;setHeightOverride(t,s){this.heightOverride=t,this.parkIntersects=s}upperPlane(t,s,e,i){if(!this.meshVertexHeights||this.heightModifier||e>3||this.aprons?.nearby(t,s)||this.heightOverride&&(!this.parkIntersects||this.parkIntersects(t,s,e)))return!1;const n=this.meshSegs,o=n/this.meta.worldSize,r=n+1,a=t*o+n*.5,l=s*o+n*.5,c=e*o;if(a-c<0||l-c<0||a+c>=n-.001||l+c>=n-.001)return!1;const h=Math.floor(a-c),u=Math.floor(a+c),d=Math.floor(l-c),m=Math.floor(l+c),p=this.meshVertexHeights,f=Math.max(.25,e),g=(this.getBaseHeight(t+f,s)-this.getBaseHeight(t-f,s))/(f*2),x=(this.getBaseHeight(t,s+f)-this.getBaseHeight(t,s-f))/(f*2);let w=-1/0;for(let v=d;v<=m;v++)for(let b=h;b<=u;b++){const S=v*r+b,M=this.pisteSurface?.offset[S]??-1,k=M>=0?this.pisteSurface.ceiling(M,a-b,l-v,c,o,g,x):In(p,S,r,a-b,l-v,c,g/o,x/o);w=Math.max(w,k)}return i.set(g,w+1e-4,x),!0}getHeightFieldSource(){const t=this.meta.worldSize*.5;return{heights:this.heights,gridSize:this.meta.gridSize,worldSize:this.meta.worldSize,minX:-t,minZ:-t}}getRawDemHeight(t,s){const{worldSize:e,gridSize:i}=this.meta,n=e*.5,o=L.clamp((t+n)/e*(i-1),0,i-1.001),r=L.clamp((s+n)/e*(i-1),0,i-1.001),a=Math.floor(o),l=Math.floor(r),c=o-a,h=r-l,u=l*i,d=(l+1)*i,m=this.heights[u+a],p=this.heights[u+a+1],f=this.heights[d+a],g=this.heights[d+a+1];return m*(1-c)*(1-h)+p*c*(1-h)+f*(1-c)*h+g*c*h}getBaseHeight(t,s){if(!this.meshVertexHeights)return this.getRawDemHeight(t,s);const e=this.meshSegs,i=e+1,n=this.meta.worldSize*.5,o=L.clamp((t+n)/this.meta.worldSize*e,0,e),r=L.clamp((s+n)/this.meta.worldSize*e,0,e),a=Math.min(e-1,Math.floor(o)),l=Math.min(e-1,Math.floor(r)),c=o-a,h=r-l,u=l*i,d=(l+1)*i,m=this.pisteSurface?.offset[u+a]??-1;if(m>=0)return this.pisteSurface.sample(m,c,h);const p=this.meshVertexHeights[u+a],f=this.meshVertexHeights[u+a+1],g=this.meshVertexHeights[d+a],x=this.meshVertexHeights[d+a+1];return c+h<=1?p+c*(f-p)+h*(g-p):x+(1-c)*(g-x)+(1-h)*(f-x)}getHeight(t,s){const e=this.getBaseHeight(t,s),i=this.heightOverride?this.heightOverride(t,s,e):this.heightModifier?e+this.heightModifier(t,s):e;return this.aprons?this.aprons.height(t,s,i):i}getElevationMeters(t,s){return this.getHeight(t,s)+this.meta.baseElev}getNormal(t,s,e=new U,i=2.2){const n=this.getHeight(t-i,s),o=this.getHeight(t+i,s),r=this.getHeight(t,s-i),a=this.getHeight(t,s+i);return e.set(n-o,2*i,r-a).normalize(),e}getSlopeDeg(t,s){const e=this.getNormal(t,s);return L.radToDeg(Math.acos(L.clamp(e.y,-1,1)))}samplePisteMask(t,s){const e=this.sampleSplat(t,s)[0];if(!this.flowMaskCpu||this.flowMaskSize===0)return e;const i=(t-this.flowBoundsCpu.x)/this.flowBoundsCpu.z,n=(s-this.flowBoundsCpu.y)/this.flowBoundsCpu.w;if(i<=0||i>=1||n<=0||n>=1)return e;const o=Math.min(this.flowMaskSize-1,Math.max(0,Math.floor(i*this.flowMaskSize))),r=Math.min(this.flowMaskSize-1,Math.max(0,Math.floor(n*this.flowMaskSize)));return Math.max(e,this.flowMaskCpu[r*this.flowMaskSize+o])}sampleSplat(t,s){const e=this.meta.worldSize*.5,i=Math.floor(L.clamp((t+e)/this.meta.worldSize*(this.splatSize-1),0,this.splatSize-1)),o=(Math.floor(L.clamp((s+e)/this.meta.worldSize*(this.splatSize-1),0,this.splatSize-1))*this.splatSize+i)*4;return[this.splatData[o]/255,this.splatData[o+1]/255,this.splatData[o+2]/255,this.splatData[o+3]/255]}createSnowNormalTexture(){const s=new Uint8Array(262144);for(let i=0;i<256;i++)for(let n=0;n<256;n++){const o=n/256*Math.PI*2,r=i/256*Math.PI*2,a=Math.cos(o*4+Math.sin(r*2)*.65)*.34+Math.cos(o*12+r*4)*.18+Math.cos(o*24-r*12)*.08,l=Math.sin(r*3+Math.cos(o*3)*.6)*.3+Math.sin(r*10-o*8)*.16+Math.sin(r*20+o*14)*.08,c=a*.68,h=l*.68,u=Math.sqrt(Math.max(.08,1-c*c-h*h)),d=(i*256+n)*4;s[d]=Math.floor((c*.5+.5)*255),s[d+1]=Math.floor((h*.5+.5)*255),s[d+2]=Math.floor((u*.5+.5)*255),s[d+3]=255}const e=new ee(s,256,256,es);return e.wrapS=Lt,e.wrapT=Lt,e.magFilter=Wt,e.minFilter=je,e.generateMipmaps=!0,e.anisotropy=8,e.repeat.set(680,680),e.needsUpdate=!0,e}gradeTrails(t){const s=this.mesh.geometry,e=s.attributes.position,i=48,n=new Map;for(const a of t){if(a.grooming==="backcountry"||a.points.length<2||a.pisteType!=="downhill"&&a.pisteType!=="snow_park"&&a.pisteType!=="ski_jump")continue;const l=Math.min(25,Math.max(13.5,a.width*.46)),c=new Se(a.points.map(u=>new U(u[0],u[1],u[2]))),h=Math.max(10,Math.floor(a.length/8));for(let u=0;u<=h;u++){const d=c.getPointAt(u/h),m=a.osmWays?d.y:this.getRawDemHeight(d.x,d.z),p=Math.floor(d.x/i),f=Math.floor(d.z/i),g=`${p},${f}`;let x=n.get(g);x||(x=[],n.set(g,x)),x.push({x:d.x,z:d.z,y:m,halfW:l,trailId:a.id})}}const o=new Uint8Array(e.count);let r=!1;for(let a=0;a<e.count;a++){const l=e.getX(a),c=e.getZ(a),h=this.meshVertexHeights[a],u=Math.floor(l/i),d=Math.floor(c/i);let m=0,p=0,f=0,g=99,x=0;for(let w=-1;w<=1;w++)for(let v=-1;v<=1;v++){const b=n.get(`${u+w},${d+v}`);if(b)for(let S=0;S<b.length;S++){const M=b[S],k=Math.hypot(l-M.x,c-M.z),P=M.halfW+16;if(k>P)continue;const A=k/M.halfW;if(A<g&&(g=A),A<1.05&&x++,k<M.halfW+8){const z=1-L.smoothstep(k,M.halfW*.25,M.halfW+8),T=1/(k+3)*z;m+=T,p+=M.y*T,z>f&&(f=z)}}}if(g<1.52&&(o[a]=1),m>0||g<1.65){let w=h;if(m>0){const v=p/m,b=L.clamp(v-h,-3.5,3.5);w=h+b*f*.48}if(x<=1&&g>.88&&g<1.55){const v=1-Math.abs(g-1.18)/.36;if(v>0){const b=v*v*(3-2*v);w+=b*.48}}Math.abs(w-h)>.002&&(e.setY(a,w),this.meshVertexHeights[a]=w,r=!0)}}r&&(e.needsUpdate=!0,s.computeVertexNormals()),this.pisteSurface=new Pr(this.meshSegs+1,this.mobilePerf?4:5,this.meshVertexHeights,o),this.buildTrailFlowMap(t)}buildTrailFlowMap(t){const e=new Map;let i=1/0,n=-1/0,o=1/0,r=-1/0;for(const f of t){if(f.grooming==="backcountry"||f.points.length<2||f.pisteType!=="downhill"&&f.pisteType!=="snow_park"&&f.pisteType!=="ski_jump")continue;const g=Math.min(25,Math.max(13.5,f.width*.46)),x=new Se(f.points.map(b=>new U(b[0],b[1],b[2]))),w=Math.max(10,Math.floor(f.length/12));let v=x.getPointAt(0);for(let b=1;b<=w;b++){const S=x.getPointAt(b/w),M=S.x-v.x,k=S.z-v.z,P=M*M+k*k;if(P>.25){const A=1/Math.sqrt(P),z={ax:v.x,az:v.z,dx:M,dz:k,len2:P,rx:-k*A,rz:M*A,halfW:g},T=g+22,R=Math.min(v.x,S.x)-T,C=Math.max(v.x,S.x)+T,B=Math.min(v.z,S.z)-T,D=Math.max(v.z,S.z)+T;R<i&&(i=R),C>n&&(n=C),B<o&&(o=B),D>r&&(r=D);const E=Math.floor(R/64),F=Math.floor(C/64),I=Math.floor(B/64),_=Math.floor(D/64);for(let N=E;N<=F;N++)for(let Y=I;Y<=_;Y++){const V=`${N},${Y}`;let H=e.get(V);H||(H=[],e.set(V,H)),H.push(z)}}v=S}}if(!isFinite(i))return;i-=40,o-=40;const a=Math.max(200,n-i+80),l=Math.max(200,r-o+80),c=768,h=new Uint16Array(c*c*4),u=new Float32Array(c*c),d=Ra.toHalfFloat,m=d(0);for(let f=0;f<c;f++){const g=o+(f+.5)/c*l,x=Math.floor(g/64);for(let w=0;w<c;w++){const v=i+(w+.5)/c*a,b=Math.floor(v/64),S=e.get(`${b},${x}`),M=(f*c+w)*4;if(!S){h[M]=m,h[M+1]=m,h[M+2]=m,h[M+3]=m;continue}let k=9999,P=0,A=1,z=0,T=0;for(let R=0;R<S.length;R++){const C=S[R],B=L.clamp(((v-C.ax)*C.dx+(g-C.az)*C.dz)/C.len2,0,1),D=C.ax+C.dx*B,E=C.az+C.dz*B,F=v-D,I=g-E,_=Math.hypot(F,I);if(_>C.halfW+18)continue;_<k&&(k=_,P=F*C.rx+I*C.rz,A=C.rx,z=C.rz);const N=1-L.smoothstep(_,C.halfW-2,C.halfW+4.5);N>T&&(T=N)}h[M]=d(T),u[f*c+w]=T,h[M+1]=d(k<999?P:0),h[M+2]=d(k<999?A:0),h[M+3]=d(k<999?z:0)}}this.flowMaskCpu=u,this.flowMaskSize=c,this.flowBoundsCpu.set(i,o,a,l);const p=new ee(h,c,c,es,Ge);p.wrapS=Be,p.wrapT=Be,p.minFilter=Wt,p.magFilter=Wt,p.generateMipmaps=!1,p.flipY=!1,p.needsUpdate=!0,this.shaderUniforms.uTrailFlowMap.value.dispose(),this.shaderUniforms.uTrailFlowMap.value=p,this.shaderUniforms.uFlowBounds.value.set(i,o,a,l)}applyKickerUnderbedClearance(t){const e=this.mesh.geometry.attributes.position;let i=!1;for(let n=0;n<e.count;n++){const o=e.getX(n),r=e.getZ(n),a=t(o,r);if(a>1.15){const l=Math.min(.28,(a-1.15)*.25);e.setY(n,this.meshVertexHeights[n]-l),i=!0}}i&&(e.needsUpdate=!0)}applyHalfpipeUnderbedClearance(t){const s=this.mesh.geometry,e=s.attributes.position;let i=!1;for(let n=0;n<e.count;n++){const o=e.getX(n),r=e.getZ(n),a=e.getY(n),l=t(o,r,this.meshVertexHeights[n]);l!==null&&l<a&&(e.setY(n,l),i=!0)}i&&(e.needsUpdate=!0,s.computeVertexNormals())}buildTerrainMesh(){const t=this.meshSegs,s=new Nt(this.meta.worldSize,this.meta.worldSize,t,t);s.rotateX(-Math.PI/2);const e=s.attributes.position;this.meshVertexHeights=new Float32Array(e.count);for(let r=0;r<e.count;r++){const a=e.getX(r),l=e.getZ(r),c=this.getRawDemHeight(a,l);e.setY(r,c),this.meshVertexHeights[r]=c}s.computeVertexNormals();const i=Nr();this.snowNormalMap=i;const n=new ht({color:16777215,roughness:.9,metalness:0});n.onBeforeCompile=r=>{this.mobilePerf&&(r.fragmentShader=r.fragmentShader.replace("#include <lights_fragment_maps>",ds.lights_fragment_maps.replace("getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )","(iblIrradiance * RECIPROCAL_PI)"))),r.uniforms.uWinterCover={value:this.winterCover.texture},r.uniforms.uCutMap={value:this.imprint.field},r.uniforms.uCutOrigin={value:this.imprint.origin},r.uniforms.uDistrict={value:this.district},r.uniforms.uWear={value:this.traffic},r.uniforms.uDoors={value:this.doors.entries},r.uniforms.uErosion={value:this.scree},r.uniforms.uRockRelief={value:this.rockRelief},r.uniforms.uTracked={value:this.ruttedSnow},r.uniforms.uPowder={value:this.powderRelief},r.uniforms.uSplatMap=this.shaderUniforms.uSplatMap,r.uniforms.uTrailFlowMap=this.shaderUniforms.uTrailFlowMap,r.uniforms.uNoiseTex=this.shaderUniforms.uNoiseTex,r.uniforms.uFlowBounds=this.shaderUniforms.uFlowBounds,r.uniforms.uWorldSize=this.shaderUniforms.uWorldSize,r.uniforms.uHeatmapOpacity=this.shaderUniforms.uHeatmapOpacity,r.uniforms.uNightFactor=this.shaderUniforms.uNightFactor,r.uniforms.uSunDir=this.shaderUniforms.uSunDir,r.uniforms.uSunColor=this.shaderUniforms.uSunColor,r.uniforms.uSnowSparkleTime=this.shaderUniforms.uSnowSparkleTime,r.uniforms.uAlbedoScale=this.shaderUniforms.uAlbedoScale,r.vertexShader=r.vertexShader.replace("#include <common>",`#include <common>
          varying vec3 vWorldPos;
          varying vec3 vWorldNorm;`).replace("#include <worldpos_vertex>",`#include <worldpos_vertex>
          vec4 wp = modelMatrix * vec4(transformed, 1.0);
          vWorldPos = wp.xyz;
          vWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`),r.fragmentShader=r.fragmentShader.replace("#include <common>",`#include <common>
          ${_n()}
          uniform sampler2D uSplatMap;
          uniform sampler2D uTrailFlowMap;
          uniform sampler2D uNoiseTex;
          uniform sampler2D uDistrict;
          uniform sampler2D uCutMap;
          uniform vec3 uCutOrigin;
          uniform sampler2D uWear;
          uniform vec4 uDoors[2];
          uniform sampler2D uRockRelief;
          uniform sampler2D uErosion;
          ${Hn}
          uniform sampler2D uTracked;
          uniform sampler2D uPowder;
          uniform vec4 uFlowBounds;
          uniform float uWorldSize;
          uniform float uHeatmapOpacity;
          uniform float uNightFactor;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform float uSnowSparkleTime;
          uniform float uAlbedoScale;
          varying vec3 vWorldPos;
          varying vec3 vWorldNorm;

          float hash21(vec2 p) {
            p = fract(p * vec2(234.34, 435.345));
            p += dot(p, p + 34.23);
            return fract(p.x * p.y);
          }

          // Translate each sample independently on a triangular lattice.
          // Derivatives are taken before the jumps to keep mip selection smooth.
          vec3 packedCell(vec2 p, vec2 id, vec2 dx, vec2 dy) {
            vec2 shift = vec2(hash21(id+9.71), hash21(id.yx+29.31));
            vec2 flip = sign(shift-.5);
            vec3 s = textureGrad(uTracked, p*flip+shift, dx*flip, dy*flip).rgb;
            s.rg = (s.rg-.5)*flip+.5;
            return s;
          }
          vec3 trackedSnow(vec2 p) {
            vec2 grid = mat2(1.,0.,-.57735,1.1547)*p*1.42;
            vec2 base = floor(grid);
            vec2 f = fract(grid);
            float reverse = step(1., f.x+f.y);
            vec2 a = mix(f, 1.-f, reverse);
            vec3 w = vec3(1.-a.x-a.y,a.x,a.y);
            w *= w;
            w /= max(dot(w,vec3(1.)),.001);
            vec2 dx = dFdx(p), dy = dFdy(p);
            return packedCell(p,base+reverse,dx,dy)*w.x
              + packedCell(p,base+vec2(1.-reverse,reverse),dx,dy)*w.y
              + packedCell(p,base+vec2(reverse,1.-reverse),dx,dy)*w.z;
          }

          // Hardware-accelerated tileable RGBA Noise LUT lookups (replaces 168 per-pixel hashes!)
          float vnoise(vec2 p) {
            return texture2D(uNoiseTex, p * 0.0625).r;
          }

          float fbm(vec2 p) {
            return texture2D(uNoiseTex, p * 0.125).g;
          }

          float powderPillowH(vec2 p) {
            return texture2D(uNoiseTex, p * 0.0425).b;
          }`).replace("#include <color_fragment>",`#include <color_fragment>
          vec2 splatUV = (vWorldPos.xz + uWorldSize * 0.5) / uWorldSize;
          vec4 splat = texture2D(uSplatMap, clamp(splatUV, 0.001, 0.999));

          // Sample curve-aligned Trail Flow Map for razor-sharp groomed piste boundaries & true trail-parallel corduroy!
          vec2 flowUV = (vWorldPos.xz - uFlowBounds.xy) / uFlowBounds.zw;
          vec4 flowData = vec4(0.0);
          if (flowUV.x > 0.002 && flowUV.x < 0.998 && flowUV.y > 0.002 && flowUV.y < 0.998) {
            flowData = texture2D(uTrailFlowMap, flowUV);
          }
          float flowPiste = flowData.r;
          float signedLat = flowData.g;
          vec2 trailPerp = length(flowData.ba) > 0.1 ? normalize(flowData.ba) : vec2(1.0, 0.0);

          float trailCoverage = max(splat.r * .55, flowPiste);
          float trafficZone=texture2D(uDistrict,splatUV,-.52).r;
          float rockMask = splat.g;
          float forestMask = splat.b;
          float urbanMask = splat.a;

          // The angular value is needed only for bare rock and the slope overlay.
          float camD = length(cameraPosition - vWorldPos);

          // Multi-scale aperiodic rotated FBM snow detail (ZERO distant fish-scale Moiré!)
          float nMacro = fbm(vWorldPos.xz * 0.0045);
          float nMid = fbm(vWorldPos.xz * 0.028 + vec2(nMacro * 1.4));
          // The survey covers the entire maintained run, including its
          // windblown shoulders. Only the narrower groomer footprint can
          // deposit a berm. Treating 55% coverage as a ridge painted a
          // solid grey strip even in the middle of a cleared slope.
          float deposit = clamp((nMid-.5)*.62+(nMacro-.5)*.31,-.16,.16);
          float shoulder = splat.r*(.76+deposit*(1.-splat.r));
          float pisteMask = max(shoulder,flowPiste);
          float nFineFade = 1.0 - smoothstep(35.0, 140.0, camD);
          vec2 flakeField = camD<140.?texture2D(uNoiseTex,vWorldPos.xz*.0425).rb:vec2(.5);
          float nFine = mix(0.5, flakeField.r, nFineFade);

          // Macro alpine aspect shading: north-facing slopes read cooler glacier-blue
          float northAspect = clamp(dot(vWorldNorm, normalize(vec3(0.25, 0.15, -0.95))), 0.0, 1.0);

          // 1. OFF-PISTE FLUFFY ALTAY POWDER ("蓬松粉雪"): soft pillow domes, airy powdery micro-grain, matte diffuse contrast!
          float pNearFade = 1.0 - smoothstep(14.0, 72.0, camD);
          float pPillow = mix(0.5, flakeField.y, pNearFade);
          float pMicroGrain = mix(.5,pPillow,1.-smoothstep(6.,30.,camD));
          vec3 powderHollow = mix(vec3(0.56, 0.65, 0.78), vec3(0.49, 0.59, 0.75), northAspect * 0.55);
          vec3 powderPuff = vec3(0.90, 0.92, 0.96);
          float puffMix = clamp(nMacro * 0.34 + nMid * 0.24 + pPillow * 0.34 + (pMicroGrain - 0.5) * 0.14, 0.0, 1.0);
          vec3 powderSnow = mix(powderHollow, powderPuff, puffMix);

          // 2. GROOMED PISTE CORDUROY ("机压面条雪"): pure, uniform curve-aligned combed ribs (100% fwidth AA, ZERO coarse zebra lane bands!)
          // Narrow ribs with an irregular dusting of wind-blown grains. Reduce
          // grazing contrast where flow texels disagree at trail junctions.
          // The two snow scans have different grain and footprints. Orient the
          // packed layer diagonally, varying coverage independently of the comb.
          vec2 driftUV = mat2(.882,.471,-.471,.882) * vWorldPos.xz;
          vec3 packedScan = vec3(.5);
          vec3 powderScan = vec3(.5);
          if (camD<112.) {
            vec2 packedUV=driftUV*.245+vec2(.09*nFine,.24*nMid);
            ${this.mobilePerf?`
            // Blend windblown powder into the groomer scan. Rotate its
            // tangent-space slope into the track frame before blending.
            powderScan=texture2D(uPowder,vWorldPos.xz*.332+vec2(.08*nMid)).rgb;
            vec3 under=texture2D(uTracked,packedUV).rgb;
            vec3 wind=vec3(mat2(.882,.471,-.471,.882)*(powderScan.rg-.5)+.5,powderScan.b);
            packedScan=mix(under,wind,.68*smoothstep(.29,.76,nMid*.69+nFine*.31));`:`packedScan=trackedSnow(packedUV);
              powderScan=texture2D(uPowder,vWorldPos.xz*.332+vec2(.08*nMid)).rgb;`}
          }

          float wear = smoothstep(.16,.81,nFine*.44+nMid*.28+(.90-packedScan.b)*.54);
          float nearSnow = 1.-smoothstep(19.,110.,camD);
          float traffic = max(trafficZone,clamp(.06+wear*.68,0.,1.)*smoothstep(.09,.64,pisteMask));
          vec3 surfaceScan = mix(powderScan,packedScan,traffic);
          float dust = surfaceScan.b-.5;
          // Reuse measured lateral distance. Pick the uphill axis from
          // the direction field without multiplying world coordinates by its gradient.
          float wearLine = 0.;
          vec2 tooth=vec2(0.);
          if (camD<100.) {
            float along = abs(trailPerp.x)>.71 ? vWorldPos.z : vWorldPos.x;
            vec2 tUv = vec2(signedLat,along)/42. + vec2(.031*nMid,.048*nMacro);
            vec2 cutBank=texture2D(uWear,tUv).ga-128./255.;
            float prior=cutBank.x;
            vec3 trafficMark=texture2D(uWear,driftUV*.024).rga-128./255.;
            float crossmark = trafficMark.g;
            float trafficMask = smoothstep(.13,.8,flowPiste);
            float passes=prior*trafficMask+crossmark*(.79*max(trafficMask,pisteMask)+2.33*trafficZone);
            wearLine=(passes+trafficMark.r*smoothstep(.025,.28,trafficZone)*1.16)*nearSnow;
            // The signed cut slope shares the mip chain with its height.
            // Screen derivatives of filtered height produce alternating
            // two-pixel columns as long grooves move past the camera.
            vec2 sx=dFdx(vWorldPos.xz),sy=dFdy(vWorldPos.xz);
            float reach=max(dot(sx,sx),dot(sy,sy));
            float grains=1.-smoothstep(.0016,.036,reach);
            vec2 crossAxis=vec2(.882,-.471);
            tooth=(trailPerp*cutBank.y*trafficMask+crossAxis*trafficMark.z*
                   (.79*max(trafficMask,pisteMask)+2.33*trafficZone))*(.293*grains);
            tooth*=inversesqrt(1.+33.*dot(tooth,tooth));
            wearLine-=.052*grains*abs(prior)*trafficMask;
          }
          // The other channels retain the original piste scratches and
          // lift traffic. Only fetch tread relief near a registered hall.
          float sole=0.;
          vec2 lipSlope=vec2(0.);
          for(int i=0;i<2;i++){
            vec4 door=uDoors[i];
            if(distance(cameraPosition.xz,door.xy)<122.){
              mat2 axis=mat2(door.w,door.z,-door.z,door.w);
              vec2 path=axis*(vWorldPos.xz-door.xy);
              vec2 dx=axis*dFdx(vWorldPos.xz)/24.,dy=axis*dFdy(vWorldPos.xz)/24.;
              if(abs(path.x)<11.62&&path.y>0.&&path.y<11.62){
                vec2 tc=vec2(.5,float(i)*.5)+path/24.;
                float p=textureGrad(uWear,tc,dx,dy).b;
                sole=(.502-p)*nearSnow;
                if(camD<41.){
                  vec2 q=vec2(textureGrad(uWear,tc+vec2(.0016,0.),dx,dy).b,
                              textureGrad(uWear,tc+vec2(0.,.0016),dx,dy).b);
                  lipSlope=(vec2(p)-q)*axis*(1.-smoothstep(13.,41.,camD));
                }
              }
            }
          }
          vec2 cutPos=abs(vWorldPos.xz-uCutOrigin.xy)*uCutOrigin.z;
          float cutDistance=max(cutPos.x,cutPos.y);
          vec3 imprint=vec3(0.);
          float steel=0.;
          if(cutDistance<.49){
            vec4 cutField=texture2D(uCutMap,vWorldPos.xz*uCutOrigin.z);
            float inside=1.-smoothstep(.35,.49,cutDistance);
            imprint=(.50196-cutField.rgb)*2.*inside;
            steel=cutField.a*inside;
          }
          float groove=imprint.x;
          float compress=smoothstep(.016,.55,abs(groove)+.35*steel);
          float cordPhase = signedLat * 93.1 + 1.94*dust + .63*(nFine-.5);
          float seam = 1. - smoothstep(.008,.06,abs(fract(signedLat / 4.6 + .5) - .5)*4.6);
          seam *= (1.-smoothstep(6.,28.,camD)) * flowPiste;
          float cordAA = (1.-smoothstep(.6,2.8,fwidth(cordPhase))) * (1.-smoothstep(10.,40.,camD))
            * smoothstep(.20,.71,flowPiste) * (1.-.91*wear);
          cordAA*=1.-compress;
          float cordWave = sin(cordPhase);
          float cordSlope = cos(cordPhase);

          // Tactile combed corduroy rib highlight vs cool recessed groove shadow (uniform matte snow, NO dark/light zebra blocks!)
          float cordTone = mix(0.5, cordWave * 0.5 + 0.5, cordAA);
          vec3 cordGrooveCol = vec3(0.84, 0.88, 0.93);
          vec3 cordCrestCol = vec3(0.95, 0.96, 0.98);
          vec3 pisteBase = mix(cordGrooveCol, cordCrestCol, clamp(0.46 + 0.44 * cordTone, 0.0, 1.0));
          // Only subtle scraped blue-snow tint on extreme >32 deg black-diamond steeps
          float steepScrape = (1.-smoothstep(.743145,.857167,vWorldNorm.y))*pisteMask;
          vec3 pisteSnow = mix(pisteBase, vec3(0.76, 0.84, 0.94), steepScrape * 0.22);

          pisteSnow *= 1.0 + .055 * (nFine - .5) + .075 * (pMicroGrain - .5) - .068 * seam;
          // Distinct cool-shaded snowcat shoulder berm where groomed corduroy meets fluffy off-piste powder!
          float pisteEdge = smoothstep(.07,.43,flowPiste)*(1.-smoothstep(.43,.9,flowPiste))*nearSnow;
          vec3 col = mix(powderSnow, pisteSnow, smoothstep(0.20, 0.62, pisteMask));
          col = mix(col, vec3(.58,.68,.82), pisteEdge*(.23+.31*nFine));
          // Snow remains mottled beyond the range of individual grooves.
          col *= 1.+(.58*deposit-.033)*pisteMask*(1.-nearSnow);

          col *= 1.+nearSnow*(.244*dust+.07*(nFine-.5)) + wearLine*.97;
          col *= 1.-sole*vec3(.52,.47,.39);
          // 3. Detailed Altay/Tianshan/Kunlun granite & slate alpine cliff strata + couloir crevices!
          vec2 erosionSlope=vec2(0.);
          float cliffMix=0.;
          vec3 rockSample=vec3(.5),strataSample=vec3(.5);
          float outside = (1.-smoothstep(.06,.62,pisteMask))*(1.-smoothstep(.10,.66,urbanMask));
          // At a groomed pixel every rock contribution is exactly zero.
          // Mobile GPUs can skip the filtered samples in entire tiles.
          if (pisteMask < .62 && urbanMask < .66) {
          // Evaluate the ledge thresholds on the cosine directly.
          // Keep the angle in degrees in the separate grade overlay.
          float gradeCos=vWorldNorm.y;
          vec3 ridge=surveySlope(vWorldPos.xz,vWorldNorm);
          vec3 channel=vec3(clamp(ridge.rg-vWorldNorm.xz,-.18,.18),ridge.b);
          float surveyFade=smoothstep(90.,270.,camD);
          vec2 grade=mix(vWorldNorm.xz,ridge.rg,surveyFade*.89);
          float scarp=smoothstep(.063,.38,length(grade)+.127*ridge.b);
          erosionSlope=(grade-vWorldNorm.xz)+channel.rg*(.12+.19*scarp);
          float cut=mix(channel.b,clamp(ridge.b*1.7,-.5,.5),.68*surveyFade);
          float rockN = fbm(vWorldPos.xz * 0.036 + vec2(vWorldPos.y * 0.085));
          float rockCrag = 1.0 - abs(fbm(vWorldPos.xz * 0.016 - vec2(vWorldPos.y * 0.04)) * 2.0 - 1.0);
          float strataPhase = vWorldPos.y * 0.48 + rockN * 5.2;
          float strataAA = 1.0 - smoothstep(0.75, 2.8, fwidth(strataPhase));
          float strata = mix(0.5, sin(strataPhase) * 0.5 + 0.5, strataAA);
          vec3 darkGranite = vec3(0.08, 0.10, 0.14);
          vec3 lightSlate = vec3(0.30, 0.30, 0.32);
          vec3 rockCol = mix(darkGranite, lightSlate, clamp(rockN * 0.52 + strata * 0.28 + rockCrag * 0.26, 0.0, 1.0));
          // Snow-dusted ledges clinging to horizontal rock strata
          float snowLedge = smoothstep(0.66, 0.88, strata) * smoothstep(.788011,.927184,gradeCos);
          rockCol = mix(rockCol, vec3(0.84, 0.88, 0.94), snowLedge * 0.55);
          cliffMix = clamp(rockMask * 1.18 + (1.-smoothstep(.819152,.927184,gradeCos)) * (1.0 - pisteMask * 0.94) * 0.98, 0.0, 1.0);
          cliffMix *= smoothstep(0.20, 0.64, rockN + rockCrag * 0.28 + 0.18);
          vec2 fault = vec2(dot(vWorldPos.xz, vec2(.86,.51)), vWorldPos.y + .21*vWorldPos.z);
          vec2 rockUV = vWorldPos.xz*.0044 + vec2(.00062,.003)*vWorldPos.y;
          rockSample = textureGrad(uRockRelief,rockUV+vec2(.054*nMid,.118*nMacro),
            dFdx(rockUV)*.78,dFdy(rockUV)*.78).rgb;
          strataSample = wallSample(uRockRelief,vWorldPos,vWorldNorm,vec2(.011,.019),vec2(rockN,nMid)*.051);
          // Fine talus along the exposed ledges. Keep the underlying DEM and pistes intact.
          float seams = dot(rockSample.rg-.5,vec2(.38,-.52))+dot(strataSample.rg-.5,vec2(.61,.37));
          float broken = .73*(.52-rockSample.b)+.74*(.48-strataSample.b)+.37*(.5-rockN)+.42*seams;
          float bare = smoothstep(.27,.62,length(vWorldNorm.xz+.72*erosionSlope)+broken+.23*(nMacro-.5));
          vec2 talusUV=fault*vec2(.027,.058);
          vec3 talus=textureGrad(uRockRelief,talusUV+.021*rockSample.rg,dFdx(talusUV),dFdy(talusUV)).rgb;
          float chip=.93*(talus.b-.5)+dot(talus.rg-.5,vec2(.42,-.55));
          float exposure=.21*cliffMix+.49*bare+.64*broken+.25*seams+
            scarp*(.64*cut+.54*erosionSlope.x+.27*erosionSlope.y);
          // Break up isolated splat-map marks, exposing ledges at different
          // heights within each DEM cell while keeping groomed trails clear.
          // Bare rock follows the actual fall line. Small, isolated albedo
          // patches on snow flats are covered by deposition.
          float deposition=smoothstep(.075,.36,length(vWorldNorm.xz)+.118*cut);
          float scour=dot(grade,vec2(-.43,.68))*.16;
          float fracture=dot(channel.rg,vec2(.61,.47))+.61*channel.b;
          cliffMix=smoothstep(.238,.475,exposure+chip*.93+fracture*.26+scour)*outside*
            (.09+.91*deposition);
          col*=1.+outside*deposition*(fracture*.21+.18*cut);
          col*=1.+outside*scarp*(cut*.38-.18*abs(cut));
          col *= 1.+outside*(chip*(.082+.33*bare)+.21*seams);
          rockCol *= vec3(.89,.78,.69)*(.22+.95*rockSample.b+.46*strataSample.b);
          col *= 1.-outside*(.20*(.58-rockSample.b)+.36*max(broken,0.)+.19*forestMask);
          vec3 survey=winterMask(vWorldPos.xz,
            (channel.rg+strataSample.rg-.5)*(.39*scarp));
          // Thin snow reveals bands of earth. Wind-scoured shoulders can
          // still break through on the scale of individual ledges.
          float exposureMap=clamp(survey.x*(.82+.36*deposition)+.14*chip+.07*fracture+.38*survey.z,0.,1.);
          float ledges=cliffMix*(.11+.56*exposureMap+.23*scarp);
          float outcrop=smoothstep(.18,.565,exposureMap+scarp*(.23*chip+.16*fracture));
          float mapped=max(ledges, mix(exposureMap,outcrop,.59*scarp)*outside*(.45+.39*scarp));
          col*=1.-survey.y*outside*survey.x*vec3(.41,.46,.51);
          col*=1.+clamp((rockSample.b-strataSample.b)*(.52+.51*scarp),-.34,.19)*outside;
          cliffMix=mix(cliffMix,mapped,survey.y);
          col = mix(col, rockCol, cliffMix);
          col *= 1.-outside*surveyFade*survey.z*1.21;
          }

          // 4. Deep conifer shade under Siberian alpine forest
          col = mix(col, vec3(0.32, 0.40, 0.46), forestMask * 0.54 * (1.0 - pisteMask));

          // 5. Valley urban winter ground & icy Kran River / Sapphire Frozen Sayram Lake ("赛里木湖蓝冰")
          float isUrban = smoothstep(0.14, 0.60, urbanMask) * (1.0 - smoothstep(0.75, 0.92, urbanMask));
          float isRiver = smoothstep(0.76, 0.94, urbanMask);
          vec3 urbanCol = mix(vec3(0.23, 0.27, 0.33), vec3(0.49, 0.54, 0.61), nFine * 0.5 + 0.25);
          vec3 riverCol=vec3(0.);
          if (isRiver > .0) {
          float iceCrack = pow(1.0 - abs(sin(vWorldPos.x * 0.016 + nMid * 4.2) * cos(vWorldPos.z * 0.014 - nMacro * 3.8)), 16.0);
          riverCol = mix(vec3(0.06, 0.22, 0.42), vec3(0.24, 0.54, 0.78), nMid * 0.58 + 0.22) + vec3(0.62, 0.78, 0.92) * iceCrack * 0.32;
          }
          col = mix(col, urbanCol, isUrban * 0.82);
          float districtContrast=1.+.24*smoothstep(160.,1310.,camD);
          col *= 1.-min(.69,trafficZone*(.99+.13*(nMid-.5)+.20*dust)*districtContrast)*(1.-.73*flowPiste);
          // Roads continue across the ice at mapped crossings. GroundWear
          // already stores both snow shoulders and the ploughed wheel beds.
          if(isRiver>.0){
            float deck=smoothstep(.108,.33,trafficZone);
            vec3 road=mix(vec3(.34,.39,.46),vec3(.082,.107,.137),smoothstep(.21,.69,trafficZone));
            riverCol=mix(riverCol,road,deck);
          }
          col = mix(col, riverCol, isRiver * 0.95);
          float crust=smoothstep(.26,.69,nFine*.49+flakeField.y*.51+1.27*dust);
          // Compression changes the grain and specular lobe more than
          // albedo. Let the opposing slopes of the cut take the light.
          float scuff=groove*(.04+.48*crust)+steel*(.03+.85*crust);
          col*=1.-scuff*vec3(.197,.183,.143);
          col*=1.+compress*clamp(dust*.81+wearLine,-.15,.13);

          // 6. Optional interactive Slope Steepness Heatmap
          if (uHeatmapOpacity > 0.01) {
            float slopeDeg=degrees(acos(clamp(vWorldNorm.y,-1.,1.)));
            vec3 heat = vec3(0.14, 0.72, 0.42);
            heat = mix(heat, vec3(0.16, 0.60, 0.94), smoothstep(10.0, 18.0, slopeDeg));
            heat = mix(heat, vec3(0.94, 0.44, 0.10), smoothstep(18.0, 26.0, slopeDeg));
            heat = mix(heat, vec3(0.86, 0.10, 0.34), smoothstep(26.0, 35.0, slopeDeg));
            col = mix(col, heat, uHeatmapOpacity * (0.48 + 0.36 * trailCoverage));
          }

          diffuseColor.rgb = col * uAlbedoScale;`).replace("#include <normal_fragment_maps>",`// Tactile 3D Snow Relief:
          // - Groomed Piste: real 3D combed "面条雪" corduroy rib normals + snowcat pass seams!
          // - Off-Piste Backcountry: soft billowy fluffy snow-pillow 3D normals (zero distant tiling!)
          // 1) 3D Combed "面条雪" Corduroy Rib Normal Perturbation along exact curve-aligned trailPerp!
          vec2 snowN = mix(powderScan.rg-.5,mat2(.882,-.471,.471,.882)*(packedScan.rg-.5),traffic);
          vec3 worldBump = vec3(snowN.x,0.,-snowN.y)*nearSnow*(.53+.42*traffic);
          worldBump*=1.-.46*compress;
          worldBump.xz+=imprint.yz*(.33+.19*steel+.13*crust)+.45*lipSlope-tooth*(1.-.81*compress);
          vec2 fissures = (rockSample.rg-.5)*.79+(strataSample.rg-.5)*.48;
          worldBump += vec3(fissures.x,0.,-fissures.y)*outside*(.32+.74*cliffMix);
          worldBump += vec3(erosionSlope.x,0.,erosionSlope.y)*outside;
          if (cordAA > 0.01) {
            float ribGrad = cordSlope * cordAA * .112 + (pMicroGrain - .5) * .064;
            worldBump += vec3(trailPerp.x, 0.0, trailPerp.y) * ribGrad;
          }

          // 2) Off-Piste Fluffy Snow-Pillow 3D Normal Perturbation (billowy soft pillows < 68m!)
          float powderMask = (1.0 - smoothstep(0.15, 0.60, pisteMask)) * (1.0 - cliffMix);
          worldBump += vec3(powderScan.r-.5,0.,.5-powderScan.g)*powderMask*pNearFade*.52;

          // 3) Mid-to-Far Surrounding Mountain Crag, Couloir & Wind-Sculpted Ridge Normal Relief (40m..6500m!)
          // Eliminates blurry smooth surrounding hills by chiseling granite rock faces & alpine snow ridges at every distance!
          float macroFade = smoothstep(24.0, 120.0, camD) * (1.0 - smoothstep(4200.0, 7800.0, camD));
          float offPisteMacro = (1.0 - smoothstep(0.18, 0.65, pisteMask)) * macroFade;
          worldBump += vec3(rockSample.r-.5,0.,.5-rockSample.g)*offPisteMacro*.56;

          if (dot(worldBump, worldBump) > 0.0001) {
            vec3 viewBump = (viewMatrix * vec4(worldBump, 0.0)).xyz;
            vec3 nSum = normal + viewBump;
            if (dot(nSum, nSum) > 0.001) {
              normal = normalize(nSum);
            }
          }`).replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
          // In shadow, tilted faces see nearby sunlit snow as well as
          // sky. The broad return uses the terrain occlusion and grade.
          // Keep the local rider shadow and marked pistes unchanged.
          float bankView=(.152+.67*min(.66,length(vWorldNorm.xz))+.28*max(0.,1.-tlSkyVis));
          float bankFlux=bankView*(1.-tlSunVis)*smoothstep(.01,.22,uSunDir.y)
            *(1.-uNightFactor)*outside*(1.-.74*cliffMix)*smoothstep(65.,195.,camD);
          reflectedLight.indirectDiffuse*=vec3(1.)+vec3(1.13,1.03,.91)*bankFlux;`).replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
          // AUTHENTIC MATTE SNOW ROUGHNESS (ZERO GLOSSY ICE LOOK!):
          // - Off-piste fluffy Altay powder: 0.96 ultra-matte velvety diffuse!
          // - Groomed dry corduroy piste: 0.85 crisp matte packed snow (slight groove variation)!
          float pisteRough = 0.85 + (0.5 - cordTone) * 0.06 - steepScrape * 0.16;
          roughnessFactor = mix(0.96, pisteRough, smoothstep(0.20, 0.65, pisteMask));
          roughnessFactor = mix(roughnessFactor, 0.95, cliffMix)-.41*max(0.,sole);
          roughnessFactor = mix(roughnessFactor, .42, min(1.,steel+.26*compress));
          roughnessFactor = mix(roughnessFactor, 0.16, isRiver);`).replace("#include <dithering_fragment>",`// Fluffy Powder Velvety Rim Scatter + Pinpoint Circular Dry-Snow Micro-Sparkles (100% NaN-safe!)
          vec3 toCamW = cameraPosition - vWorldPos;
          float camDist = camD;
          vec3 viewDirW = toCamW / max(camDist, 0.001);

          // 1) Soft velvety powder sheen (Oren-Nayar / fuzzy snow edge transmission on fluffy off-piste pillows!)
          vec3 surfaceN=normalize(vWorldNorm);
          float rimFresnel = pow(max(1.0 - max(dot(surfaceN, viewDirW), 0.0), 0.0001), 2.4);
          float fluffyPowderRim = (1.0 - smoothstep(0.20, 0.65, pisteMask)) * (1.0 - cliffMix) * rimFresnel * (1.0 - uNightFactor * 0.78);
          gl_FragColor.rgb += mix(vec3(0.86, 0.91, 0.98), uSunColor, 0.25) * fluffyPowderRim * 0.12 * tlSunVis;

          // 2) Golden-Hour Grazing Sheen & Subsurface Scatter on 3D Corduroy & Powder Crests (Altay "橘子海夕阳" snow glow!)
          float lowSun = (1.0 - smoothstep(0.03, 0.30, uSunDir.y)) * (1.0 - smoothstep(0.50, 0.92, uNightFactor));
          float sunBacklit = pow(max(dot(-viewDirW, uSunDir), 0.0001), 4.2);
          float snowSSS = sunBacklit * (0.22 + 0.68 * rimFresnel) * (1.0 - uNightFactor * 0.85);
          // Warm champagne-gold grazing reflection along 3D combed corduroy ribs when skiing toward the setting sun
          vec3 reflSun = reflect(-uSunDir, surfaceN);
          float grazeSpec = 0.;
          if(lowSun>0.)grazeSpec=pow(clamp(dot(reflSun,viewDirW),.0001,1.),5.5)*lowSun*(.35+.65*cordTone);
          vec3 sunsetGold = mix(uSunColor, vec3(1.0, 0.62, 0.32), lowSun * 0.42);
          gl_FragColor.rgb += sunsetGold * (snowSSS * (0.09 + lowSun * 0.10) + grazeSpec * 0.11 * (1.0 - cliffMix)) * tlSunVis;

          // 3) Tiny circular pinpoint dry-snow crystal micro-sparkles (~1.9cm, NEVER blocky squares!)
          if (camDist < 42.0 && tlSunVis>.001 && uNightFactor<.999) {
            vec2 spCoord = vWorldPos.xz * 52.0;
            vec2 cell = floor(spCoord);
            vec2 localF = fract(spCoord) - 0.5;
            float dotShape = 1. - smoothstep(.02, .32, length(localF));
            float rnd = hash21(cell);
            vec3 halfRaw = uSunDir + viewDirW;
            vec3 halfVec = halfRaw / max(length(halfRaw), 0.001);
            float specAlign = pow(clamp(dot(surfaceN, halfVec), 0.0001,1.), 10.0);
            float sparkleThresh = mix(0.976, 0.986, smoothstep(0.2, 0.7, pisteMask));
            float sparkle = step(sparkleThresh, rnd) * dotShape * (0.35 + 0.65 * specAlign) * (1.0 - camDist / 42.0) * (1.0 - uNightFactor * 0.78);
            gl_FragColor.rgb += vec3(1.0, 0.97, 0.92) * sparkle * 0.69 * tlSunVis *
              smoothstep(.02,.26,dot(surfaceN,uSunDir)) * (1. - uNightFactor);
          }

          // Blazing Jiangjunshan Night Skiing Stadium Floodlight Corridors (bright groomed pistes vs dark midnight backcountry!)
          float stadiumOn = smoothstep(0.48, 0.95, uNightFactor);
          if (stadiumOn > 0.01) {
            // Crisp periodic 54m stadium light pools along groomed runs + soft 6m spill onto snowcat shoulder berms
            float poolWave = 0.5 + 0.5 * sin(vWorldPos.x * 0.115 + vWorldPos.z * 0.085);
            float lampPool = 0.78 + 0.30 * poolWave;
            float pisteLit = smoothstep(0.10, 0.58, trailCoverage);
            float bermSpill = smoothstep(0.01, 0.36, trailCoverage) * (1.0 - pisteLit);
            // Modulate floodlight brightness gently by 3D combed corduroy ribs so "面条雪" pops crisply at night without zebra banding!
            float nightCord = 0.80 + 0.36 * cordTone;
            vec3 stadiumCol = vec3(0.95, 0.90, 0.80) * lampPool * nightCord;
            // Bright crisp floodlit piste + gentle warm spill on shoulder; off-piste stays deep dark midnight blue!
            gl_FragColor.rgb += stadiumCol * (pisteLit * 0.44 + bermSpill * 0.14) * stadiumOn;
          }
          // True IEEE-754 finite sanitizer (unlike clamp(NaN), negation of finite range catches NaN & +-Inf on ALL Metal/ANGLE GPUs!)
          vec3 rawRgb = gl_FragColor.rgb;
          gl_FragColor.rgb = vec3(
            (rawRgb.r >= 0.0 && rawRgb.r < 6.0) ? rawRgb.r : (rawRgb.r >= 6.0 ? 6.0 : 0.0),
            (rawRgb.g >= 0.0 && rawRgb.g < 6.0) ? rawRgb.g : (rawRgb.g >= 6.0 ? 6.0 : 0.0),
            (rawRgb.b >= 0.0 && rawRgb.b < 6.0) ? rawRgb.b : (rawRgb.b >= 6.0 ? 6.0 : 0.0)
          );
          #include <dithering_fragment>`)},Un(n,{receiveCity:!0,snowDepth:this.snowDepth,shadowFootprint:!this.mobilePerf}),this.riderShadow?.patch(n);const o=new et(s,n);o.receiveShadow=!0,o.castShadow=!1,o.name="JiangjunshanTerrain",this.mesh=o}}let Ti=null;const zi=new Map;function wo(y,t){return zi.has(y)||y.addEventListener("dispose",()=>zi.delete(y)),zi.set(y,t),y.envMapIntensity=t,Ti&&y.envMap!==Ti&&(y.envMap=Ti,y.needsUpdate=!0),y}function Zr(y){Ti=y;for(const[t,s]of zi){const e=t;e.envMap!==y&&(e.envMap=y,e.envMapIntensity=s,e.needsUpdate=!0)}}function Kr(y){let t=0;const s=new Set;return y.traverse(e=>{const i=e;if(!i.isMesh||!i.material)return;const n=Array.isArray(i.material)?i.material:[i.material];for(const o of n){if(!o||s.has(o))continue;s.add(o);const r=o,a=o.isMeshPhysicalMaterial===!0;if(!r.isMeshStandardMaterial&&!a)continue;const l=(r.name||"").toLowerCase();let c=0;l==="alpineglass"?c=.22:l.includes("lens")?c=.68:l.includes("glass")||l.includes("window")||l.includes("chrome")?c=1.35:(l.includes("helmet")||l.includes("steel")||l.includes("galv")||l.includes("carbon"))&&(c=.9),c>0&&(wo(r,c),t++)}}),t}let Xs;function _i(){return Xs||(Xs=new Ei().load(gt("/textures/winter_light.jpg")),Xs.wrapS=Lt,Xs.colorSpace=Zt),Xs}const Ni=`
  uniform sampler2D uWinter;
  // The first non-sky feature in the field reference is a tower at
  // (217,337) in the 2048 x 1024 source. Cap at row 314 including
  // room for bilinear taps and mips, both on the dome and the lens.
  float winterSkyY(float altitude){
    return .571+.425*clamp(altitude,0.,1.);
  }
  vec3 winterRadiance(vec3 d) {
    vec2 p = vec2(atan(d.z,d.x)*.15915494+.5, asin(clamp(d.y,-1.,1.))*.31830989+.5);
    // The atan wrap is one revolution, not a full-width pixel footprint.
    // Keep mip gradients on the shorter arc, including the 2x2 fragment
    // quads straddling the seam during a camera pan.
    vec2 dx=dFdx(p),dy=dFdy(p);
    dx.x-=floor(dx.x+.5);
    dy.x-=floor(dy.x+.5);
    return textureGrad(uWinter,p,dx,dy).rgb;
  }
`;function $r(y,t){const s=new DataView(y),e=s.getUint32(0,!0),i=s.getUint32(4,!0),n=8+Math.ceil(e/16)*2;if(i<4||i>65535||n+i*2!==y.byteLength)throw Error("Invalid ridge mesh");const o=new Uint8Array(y,8,n-8),r=new Uint16Array(y,n),a=new Float32Array(i*3),l=1024,c=l+1,h=c*c-1,u=new Uint16Array(h+1),d=t.outerWorldSize/l,m=t.outerWorldSize/2,p=t.innerWorldSize/2,f=[];let g=0,x=0;function w(S){if(u[S])return u[S]-1;const M=S%c*d-m,k=Math.floor(S/c)*d-m;let P=r[x]/8-t.baseElev;const A=Math.max(Math.abs(M),Math.abs(k));P-=36*(1-L.smoothstep(A,p-380,p+260)),P-=180*L.smoothstep(Math.hypot(M,k),m*.88,m*1.15);const z=x++;return a[3*z]=M,a[3*z+1]=P,a[3*z+2]=k,u[S]=z+1,z}function v(S,M,k,P){if(P<20){const C=g++;if(o[C>>3]&1<<(C&7)){const B=S+M>>1;w(B),v(k,S,B,P+1),v(M,k,B,P+1);return}}const A=u[S]-1,z=u[M]-1,T=u[k]-1;Math.max(Math.abs(a[A*3]),Math.abs(a[A*3+2]),Math.abs(a[z*3]),Math.abs(a[z*3+2]),Math.abs(a[T*3]),Math.abs(a[T*3+2]))>=p-340&&f.push(A,z,T)}if(w(0),w(h),w(l),w(h-l),v(0,h,l,0),v(h,0,h-l,0),g!==e||x!==i)throw Error("Malformed ridge tree");const b=new St;return b.setAttribute("position",new wt(a,3)),b.setIndex(f),b.userData.adaptive=!0,b.computeVertexNormals(),b}function Qr(y,t,s,e){const i=new Float32Array(e*e).fill(NaN),n=(e-1)/s,o=(e-1)/2,r=y.attributes.position,a=y.index.array,l=new Float32Array(r.count),c=new Float32Array(r.count);for(let g=0;g<l.length;g++)l[g]=r.getX(g)*n+o,c[g]=r.getZ(g)*n+o;for(let g=0;g<a.length;g+=3){const x=a[g],w=a[g+1],v=a[g+2],b=l[x],S=c[x],M=l[w]-b,k=c[w]-S,P=l[v]-b,A=c[v]-S,z=1/(M*A-k*P),T=r.getY(x),R=r.getY(w)-T,C=r.getY(v)-T,B=Math.ceil(Math.min(b,l[w],l[v])),D=Math.floor(Math.max(b,l[w],l[v])),E=Math.floor(Math.max(S,c[w],c[v]));for(let F=Math.ceil(Math.min(S,c[w],c[v]));F<=E;F++)for(let I=B;I<=D;I++){const _=((I-b)*A-(F-S)*P)*z,N=((F-S)*M-(I-b)*k)*z;_>=-1e-6&&N>=-1e-6&&_+N<=1.000001&&(i[F*e+I]=T+_*R+N*C)}}const h=t.attributes.position,u=Math.sqrt(h.count),d=2*Math.abs(h.getX(0))*n,m=o-d/2,p=o+d/2,f=(u-1)/d;for(let g=Math.ceil(m);g<=p;g++)for(let x=Math.ceil(m);x<=p;x++){const w=(x-m)*f,v=(g-m)*f,b=Math.min(u-2,Math.floor(w)),S=Math.min(u-2,Math.floor(v)),M=w-b,k=v-S,P=S*u+b,A=h.getY(P+1),z=h.getY(P+u);i[g*e+x]=M+k<1?h.getY(P)*(1-M-k)+M*A+k*z:h.getY(P+u+1)*(M+k-1)+(1-M)*z+(1-k)*A}return i.includes(NaN)?void 0:i}function Jr(y,t,s){const e=y.attributes.position,i=t.attributes.position,n=Math.sqrt(i.count)-1,o=Math.abs(i.getX(0)),r=y.userData.adaptive?1024:Math.sqrt(e.count)-1,a=y.userData.adaptive?2:1,l=s/r,c=Math.fround((Math.ceil(((o+l*.12)/l+r*.5)/a)*a-r*.5)*l),h=new Float32Array((e.count+4*n)*3),u=[[],[],[],[]],d=[],m=(v,b)=>b===0?e.getX(v):b===1?e.getZ(v):b===2?-e.getX(v):-e.getZ(v),p=new Float32Array(e.count);for(let v=0;v<e.count;v++){const b=e.getX(v),S=e.getZ(v),M=Math.max(Math.abs(b),Math.abs(S));p[v]=M,h[3*v]=b,h[3*v+1]=e.getY(v)+36*(1-L.smoothstep(M,o-380,o+260)),h[3*v+2]=S,M===c&&(S===-c&&u[0].push(v),b===c&&u[1].push(v),S===c&&u[2].push(v),b===-c&&u[3].push(v))}const f=y.index.array,g=[];for(let v=0;v<f.length;v+=3){const b=f[v],S=f[v+1],M=f[v+2];if(!(Math.max(p[b],p[S],p[M])<=c)){if(Math.min(p[b],p[S],p[M])<c)return!1;g.push(b,S,M)}}for(let v=0;v<4;v++){const b=u[v].sort((A,z)=>m(A,v)-m(z,v));if(b.length<2||m(b[0],v)!==-c||m(b[b.length-1],v)!==c)return!1;const S=n+1;for(let A=0;A<n;A++){const z=v===0?A:v===1?n+A*S:v===2?i.count-1-A:(n-A)*S,T=e.count+d.length;d.push(z),h[T*3]=i.getX(z),h[T*3+1]=i.getY(z),h[T*3+2]=i.getZ(z)}let M=0,k=0;const P=A=>e.count+(v*n+A)%(4*n);for(;M<n||k+1<b.length;)k+1===b.length||M<n&&(M+1)/n<=(m(b[k+1],v)/c+1)*.5?(g.push(P(M),P(M+1),b[k]),M++):(g.push(P(M),b[k+1],b[k]),k++)}y.setAttribute("position",new wt(h,3)),y.setIndex(g),y.deleteAttribute("normal"),y.computeVertexNormals();const x=y.attributes.normal,w=t.attributes.normal;for(let v=0;v<d.length;v++){const b=d[v];x.setXYZ(e.count+v,w.getX(b),w.getY(b),w.getZ(b))}return!0}class Ui{frustum=new Fi;eye=new U;offsets=new Float64Array(6);box=new Is;initialized=!1;angular=.06;travel=21;changed(t,s,e=!1){let i=e||!this.initialized||this.eye.distanceToSquared(s)>this.travel*this.travel;for(let n=0;n<6&&!i;n++){const o=t.planes[n];i=o.normal.distanceToSquared(this.frustum.planes[n].normal)>this.angular*this.angular||Math.abs(o.distanceToPoint(s)-this.offsets[n])>1}if(!i)return!1;this.initialized=!0,this.eye.copy(s),this.frustum.copy(t);for(let n=0;n<6;n++)this.offsets[n]=t.planes[n].distanceToPoint(s);return!0}intersectsSphere(t){const s=t.radius;t.radius+=this.travel+1+this.angular*this.eye.distanceTo(t.center);const e=this.frustum.intersectsSphere(t);return t.radius=s,e}intersects(t){const{min:s,max:e}=t,i=this.eye,n=Math.max(Math.abs(i.x-s.x),Math.abs(i.x-e.x)),o=Math.max(Math.abs(i.y-s.y),Math.abs(i.y-e.y)),r=Math.max(Math.abs(i.z-s.z),Math.abs(i.z-e.z)),a=Math.sqrt(n*n+o*o+r*r);return this.frustum.intersectsBox(this.box.copy(t).expandByScalar(this.travel+1+this.angular*a))}}class we{constructor(t,s,e=1/0){this.mesh=t,this.range=e;const i=t.geometry;this.casts=t.castShadow;const n=new Map,o=a=>{const l=Math.floor(a.x/s)+Math.floor(a.z/s)*65536;let c=n.get(l);return c||(c={box:new Is,ids:[]},n.set(l,c),this.cells.push(c)),c},r=new U;if(t.frustumCulled=!1,t instanceof Xt){i.computeBoundingBox();const a=new Is,l=new xt,c=t.instanceMatrix.array.slice(),h=t.instanceColor?.array.slice();t.instanceMatrix.setUsage(Vt),t.instanceColor?.setUsage(Vt);for(let u=0;u<t.count;u++){t.getMatrixAt(u,l),a.copy(i.boundingBox).applyMatrix4(l);const d=o(a.getCenter(r));d.box.union(a),d.ids.push(u)}this.pack=u=>{let d=0;const m=t.instanceMatrix.array,p=t.instanceColor?.array;for(const f of u)if(f.active)for(const g of f.ids){for(let x=0;x<16;x++)m[d*16+x]=c[g*16+x];if(h&&p)for(let x=0;x<3;x++)p[d*3+x]=h[g*3+x];d++}if(t.count=d,t.visible=d>0,d){const f=t.instanceMatrix,g=t.instanceColor;f.clearUpdateRanges(),f.addUpdateRange(0,d*16),f.needsUpdate=!0,g&&(g.clearUpdateRanges(),g.addUpdateRange(0,d*3),g.needsUpdate=!0)}}}else{const a=i.index,l=i.attributes.position;a.setUsage(Vt);for(let c=0;c<a.count;c+=3){const h=o(r.fromBufferAttribute(l,a.getX(c)));for(let u=c;u<c+3;u++){const d=a.getX(u);h.ids.push(d),h.box.expandByPoint(r.fromBufferAttribute(l,d))}}this.pack=c=>{let h=0;for(const u of c)u.active&&(a.array.set(u.ids,h),h+=u.ids.length);i.setDrawRange(0,h),t.visible=h>0,h&&(a.clearUpdateRanges(),a.addUpdateRange(0,h),a.needsUpdate=!0)}}for(const a of this.cells)a.bounds=a.box.clone().expandByScalar(.14),a.box.expandByScalar(this.casts?85:2);this.casts&&(t.onBeforeShadow=()=>this.limit(this.lightCount),t.onAfterShadow=()=>this.limit(this.cameraCount))}cells=[];guard=new Ui;pack;previousRange=0;candidates=[];ordered=[];casts;cameraCount=0;lightCount=0;limit(t){this.mesh instanceof Xt?this.mesh.count=t:this.mesh.geometry.setDrawRange(0,t)}refine(t,s,e,i){if(!this.candidates.length)return;let n=!1,o=!1;for(const l of this.candidates){const c=l.bounds,h=this.casts&&s.intersectsBox(c),d=t.intersectsBox(c)&&!i?.hiddenBySlope(e,c)?2:h?1:0;d!==l.mask&&(n=!0),l.mask=d,o||=h}if(this.mesh.castShadow=o,!n)return;const r=this.ordered;r.length=0;let a=0;for(const l of this.candidates)l.mask===2&&(r.push(l),a+=l.ids.length);this.cameraCount=a;for(const l of this.candidates)l.mask===1&&(r.push(l),a+=l.ids.length);this.lightCount=a,this.pack(r),this.cameraCount!==a&&this.limit(this.cameraCount)}update(t,s,e=1){if(s&&!this.guard.changed(t,s,e!==this.previousRange))return;this.previousRange=e;let i=!1;for(const n of this.cells){const o=s?(this.range===1/0||n.box.distanceToPoint(s)<=this.range*e+21)&&this.guard.intersects(n.box):t.intersectsBox(n.box);o!==n.active&&(i=!0),n.active=o}if(i){this.candidates.length=0,this.cameraCount=0;for(const n of this.cells)n.active&&(n.mask=void 0,this.candidates.push(n),this.cameraCount+=n.ids.length);this.lightCount=this.cameraCount,this.mesh.castShadow=this.casts,this.pack(this.candidates)}}}class ci extends et{constructor(){const t=ci.SkyShader,s=new Et({name:t.name,uniforms:We.clone(t.uniforms),vertexShader:t.vertexShader,fragmentShader:t.fragmentShader,side:ho,depthWrite:!1});super(new ct(1,1,1),s),this.isSky=!0}}ci.SkyShader={name:"SkyShader",uniforms:{turbidity:{value:2},rayleigh:{value:1},mieCoefficient:{value:.005},mieDirectionalG:{value:.8},sunPosition:{value:new U},up:{value:new U(0,1,0)}},vertexShader:`
		uniform vec3 sunPosition;
		uniform float rayleigh;
		uniform float turbidity;
		uniform float mieCoefficient;
		uniform vec3 up;

		varying vec3 vWorldPosition;
		varying vec3 vSunDirection;
		varying float vSunfade;
		varying vec3 vBetaR;
		varying vec3 vBetaM;
		varying float vSunE;

		// constants for atmospheric scattering
		const float e = 2.71828182845904523536028747135266249775724709369995957;
		const float pi = 3.141592653589793238462643383279502884197169;

		// wavelength of used primaries, according to preetham
		const vec3 lambda = vec3( 680E-9, 550E-9, 450E-9 );
		// this pre-calculation replaces older TotalRayleigh(vec3 lambda) function:
		// (8.0 * pow(pi, 3.0) * pow(pow(n, 2.0) - 1.0, 2.0) * (6.0 + 3.0 * pn)) / (3.0 * N * pow(lambda, vec3(4.0)) * (6.0 - 7.0 * pn))
		const vec3 totalRayleigh = vec3( 5.804542996261093E-6, 1.3562911419845635E-5, 3.0265902468824876E-5 );

		// mie stuff
		// K coefficient for the primaries
		const float v = 4.0;
		const vec3 K = vec3( 0.686, 0.678, 0.666 );
		// MieConst = pi * pow( ( 2.0 * pi ) / lambda, vec3( v - 2.0 ) ) * K
		const vec3 MieConst = vec3( 1.8399918514433978E14, 2.7798023919660528E14, 4.0790479543861094E14 );

		// earth shadow hack
		// cutoffAngle = pi / 1.95;
		const float cutoffAngle = 1.6110731556870734;
		const float steepness = 1.5;
		const float EE = 1000.0;

		float sunIntensity( float zenithAngleCos ) {
			zenithAngleCos = clamp( zenithAngleCos, -1.0, 1.0 );
			return EE * max( 0.0, 1.0 - pow( e, -( ( cutoffAngle - acos( zenithAngleCos ) ) / steepness ) ) );
		}

		vec3 totalMie( float T ) {
			float c = ( 0.2 * T ) * 10E-18;
			return 0.434 * c * MieConst;
		}

		void main() {

			vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
			vWorldPosition = worldPosition.xyz;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			gl_Position.z = gl_Position.w; // set z to camera.far

			vSunDirection = normalize( sunPosition );

			vSunE = sunIntensity( dot( vSunDirection, up ) );

			vSunfade = 1.0 - clamp( 1.0 - exp( ( sunPosition.y / 450000.0 ) ), 0.0, 1.0 );

			float rayleighCoefficient = rayleigh - ( 1.0 * ( 1.0 - vSunfade ) );

			// extinction (absorption + out scattering)
			// rayleigh coefficients
			vBetaR = totalRayleigh * rayleighCoefficient;

			// mie coefficients
			vBetaM = totalMie( turbidity ) * mieCoefficient;

		}`,fragmentShader:`
		varying vec3 vWorldPosition;
		varying vec3 vSunDirection;
		varying float vSunfade;
		varying vec3 vBetaR;
		varying vec3 vBetaM;
		varying float vSunE;

		uniform float mieDirectionalG;
		uniform vec3 up;

		// constants for atmospheric scattering
		const float pi = 3.141592653589793238462643383279502884197169;

		const float n = 1.0003; // refractive index of air
		const float N = 2.545E25; // number of molecules per unit volume for air at 288.15K and 1013mb (sea level -45 celsius)

		// optical length at zenith for molecules
		const float rayleighZenithLength = 8.4E3;
		const float mieZenithLength = 1.25E3;
		// 66 arc seconds -> degrees, and the cosine of that
		const float sunAngularDiameterCos = 0.999956676946448443553574619906976478926848692873900859324;

		// 3.0 / ( 16.0 * pi )
		const float THREE_OVER_SIXTEENPI = 0.05968310365946075;
		// 1.0 / ( 4.0 * pi )
		const float ONE_OVER_FOURPI = 0.07957747154594767;

		float rayleighPhase( float cosTheta ) {
			return THREE_OVER_SIXTEENPI * ( 1.0 + pow( cosTheta, 2.0 ) );
		}

		float hgPhase( float cosTheta, float g ) {
			float g2 = pow( g, 2.0 );
			float inverse = 1.0 / pow( 1.0 - 2.0 * g * cosTheta + g2, 1.5 );
			return ONE_OVER_FOURPI * ( ( 1.0 - g2 ) * inverse );
		}

		void main() {

			vec3 direction = normalize( vWorldPosition - cameraPosition );

			// optical length
			// cutoff angle at 90 to avoid singularity in next formula.
			float zenithAngle = acos( max( 0.0, dot( up, direction ) ) );
			float inverse = 1.0 / ( cos( zenithAngle ) + 0.15 * pow( 93.885 - ( ( zenithAngle * 180.0 ) / pi ), -1.253 ) );
			float sR = rayleighZenithLength * inverse;
			float sM = mieZenithLength * inverse;

			// combined extinction factor
			vec3 Fex = exp( -( vBetaR * sR + vBetaM * sM ) );

			// in scattering
			float cosTheta = dot( direction, vSunDirection );

			float rPhase = rayleighPhase( cosTheta * 0.5 + 0.5 );
			vec3 betaRTheta = vBetaR * rPhase;

			float mPhase = hgPhase( cosTheta, mieDirectionalG );
			vec3 betaMTheta = vBetaM * mPhase;

			vec3 Lin = pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * ( 1.0 - Fex ), vec3( 1.5 ) );
			Lin *= mix( vec3( 1.0 ), pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * Fex, vec3( 1.0 / 2.0 ) ), clamp( pow( 1.0 - dot( up, vSunDirection ), 5.0 ), 0.0, 1.0 ) );

			// nightsky
			float theta = acos( direction.y ); // elevation --> y-axis, [-pi/2, pi/2]
			float phi = atan( direction.z, direction.x ); // azimuth --> x-axis [-pi/2, pi/2]
			vec2 uv = vec2( phi, theta ) / vec2( 2.0 * pi, pi ) + vec2( 0.5, 0.0 );
			vec3 L0 = vec3( 0.1 ) * Fex;

			// composition + solar disc
			float sundisk = smoothstep( sunAngularDiameterCos, sunAngularDiameterCos + 0.00002, cosTheta );
			L0 += ( vSunE * 19000.0 * Fex ) * sundisk;

			vec3 texColor = ( Lin + L0 ) * 0.04 + vec3( 0.0, 0.0003, 0.00075 );

			vec3 retColor = pow( texColor, vec3( 1.0 / ( 1.2 + ( 1.2 * vSunfade ) ) ) );

			gl_FragColor = vec4( retColor, 1.0 );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>

		}`};const Go={morning:{elevation:16,azimuth:118,turbidity:3.2,rayleigh:1.6,mieCoefficient:.0045,mieDirectionalG:.82,sunColor:16768696,sunIntensity:3.4,hemiSky:8694237,hemiGround:12503251,hemiIntensity:1.47,fogColor:12111848,fogDensity:8e-5,exposure:.86,nightFactor:0,cloudTint:15397628,cloudRim:16766888,cloudOpacity:.72,envIntensity:.18},noon:{elevation:36,azimuth:195,turbidity:1.6,rayleigh:1.85,mieCoefficient:.0018,mieDirectionalG:.8,sunColor:16775403,sunIntensity:3.6,hemiSky:8233682,hemiGround:14082542,hemiIntensity:1.78,fogColor:10076134,fogDensity:46e-6,exposure:.84,nightFactor:0,cloudTint:16054527,cloudRim:16777215,cloudOpacity:.52,envIntensity:.18},sunset:{elevation:7.5,azimuth:286,turbidity:6.4,rayleigh:2.85,mieCoefficient:.008,mieDirectionalG:.88,sunColor:16754268,sunIntensity:3.15,hemiSky:11057378,hemiGround:9866408,hemiIntensity:1.78,fogColor:13936794,fogDensity:52e-6,exposure:.99,nightFactor:.22,cloudTint:7634083,cloudRim:16751181,cloudOpacity:.68,envIntensity:.28},night:{elevation:-8,azimuth:270,turbidity:1.5,rayleigh:.6,mieCoefficient:.002,mieDirectionalG:.7,sunColor:6128841,sunIntensity:.62,hemiSky:1716568,hemiGround:857898,hemiIntensity:.42,fogColor:396312,fogDensity:125e-6,exposure:1.06,nightFactor:1,cloudTint:923950,cloudRim:2835310,cloudOpacity:.3,envIntensity:.1}};function ni(y="#ffffff",t="rgba(255,255,255,0.45)"){const e=document.createElement("canvas");e.width=64,e.height=64;const i=e.getContext("2d"),n=i.createRadialGradient(64/2,64/2,1,64/2,64/2,64/2);n.addColorStop(0,y),n.addColorStop(.35,t),n.addColorStop(1,"rgba(255,255,255,0)"),i.fillStyle=n,i.fillRect(0,0,64,64);const o=new ne(e);return o.needsUpdate=!0,o}class tl{constructor(t,s,e=!1){this.scene=t,this.renderer=s,this.mobilePerf=e,this.pmrem=new Da(s),this.pmrem.compileEquirectangularShader(),this.sky=new ci,this.sky.scale.setScalar(28e3),this.sky.userData.noAO=!0,this.sky.renderOrder=1e3,t.add(this.sky),this.sunLight=new bn(16751432,2.9),this.sunLight.castShadow=!0;const i=e?2048:4096;this.shadowMapSize=i,this.sunLight.shadow.mapSize.set(i,i);{const n=Math.min(i,s.capabilities.maxTextureSize),o=this.snowDepth=new Di(n,n);o.compareFunction=wn,o.magFilter=o.minFilter=Wt;const r=new Ae(n,n,{depthTexture:o,minFilter:ss,magFilter:ss});this.sunLight.shadow.map=r}this.sunLight.shadow.camera.near=200,this.sunLight.shadow.camera.far=3200,this.sunLight.shadow.bias=e?-55e-5:-35e-5,this.sunLight.shadow.normalBias=e?.065:.045,this.setShadowFrustum(1400),t.add(this.sunLight),t.add(this.sunLight.target),this.hemiLight=new La(6062791,2897492,.68),t.add(this.hemiLight),this.fog=new Fa(12100532,84e-6),t.fog=this.fog,this.starField=this.buildStarField(),t.add(this.starField),this.sunsetUniforms={uSunDir:{value:new U(-.9,.08,.25).normalize()},uSunsetStrength:{value:1},uDayStrength:{value:0},uAltFactor:{value:.2}},this.sunsetDome=this.buildSunsetHorizonDome(),this.sunsetDome.userData.noAO=!0,t.add(this.sunsetDome),this.sunGlow=this.buildSunGlow(),this.sunGlow.userData.noAO=!0,t.add(this.sunGlow),this.cloudUniforms={uTime:{value:0},uSunDir:{value:new U(-.9,.08,.25).normalize()},uCloudTint:{value:new vt(5660810)},uCloudRim:{value:new vt(16745784)},uOpacity:{value:.72},uSunsetStrength:{value:1}},this.cloudDome=this.buildCloudDome(),this.cloudDome.userData.noAO=!0,t.add(this.cloudDome),this.peakUniforms={uSunDir:{value:new U(-.9,.08,.25).normalize()},uSunColor:{value:new vt(16748092)},uSunsetStrength:{value:1},uNightFactor:{value:.36},uFogColor:{value:new vt(13210754)},uAirDensity:{value:this.fog.density},uWaterLevelY:{value:-99999},uBaseElev:{value:865},uOuterSunVis:{value:Ho()},uOuterSkyVis:{value:Ho()},uOuterBounds:{value:new me(-28e3,-28e3,56e3,56e3)},uOuterLightStrength:{value:1}},this.horizonPeaks=new bt,t.add(this.horizonPeaks),this.applyPreset("sunset")}sky;sunLight;snowDepth;hemiLight;sunDir=new U;sunColor=new vt(16751432);fog;starField;sunGlow;sunsetDome;sunsetUniforms;cloudDome;cloudUniforms;horizonPeaks;peakUniforms;outerHeights=null;outerGridSize=0;outerWorldSize=0;pmrem;envRT=null;nightFactor=.42;currentPresetMode="sunset";activeWeather=null;geoLatDeg=47.83;geoLonDeg=88.14;geoPeakElevM=1325;lastSolarAzimuthDeg=226.1;lastSolarElevationDeg=6.5;mobilePerf=!1;shadowMapSize=4096;currentShadowExtent=0;tmpShadowTarget=new U;tmpLightRight=new U;tmpLightUp=new U;tmpWorldUp=new U(0,1,0);setGeoContext(t,s,e=88.14){this.geoLatDeg=t,this.geoLonDeg=e,this.geoPeakElevM=s,this.applyPreset(this.currentPresetMode)}computeRealSolarPosition(t){const s=L.clamp(this.geoLatDeg,-66,66),e=s>=0,i=new Date,n=new Date(i.getFullYear(),0,0),o=Math.floor((i.getTime()-n.getTime())/864e5),a=(e?o>=305||o<=80:o>=125&&o<=265)?-23.44*Math.cos(L.degToRad(360/365*(o+10))):e?-21.2:21.5,l=L.degToRad(s),c=L.degToRad(a),h=L.clamp(90-Math.abs(s-a),12,76);if(t==="noon")return{elevDeg:h,azimuthDeg:s>=a?180:0};if(t==="night")return{elevDeg:-8,azimuthDeg:270};const u=t==="sunset"?Math.min(6.5,h*.45):L.clamp(h*.58,9.5,16),d=L.degToRad(u),m=Math.max(1e-4,Math.cos(l)*Math.cos(d)),p=L.clamp((Math.sin(c)-Math.sin(l)*Math.sin(d))/m,-1,1),f=L.radToDeg(Math.acos(p));return this.geoLonDeg,{elevDeg:u,azimuthDeg:t==="sunset"?360-f:f}}buildSunsetHorizonDome(){const t=new uo(22500,64,32),s=new Et({uniforms:{...this.sunsetUniforms,uWinter:{value:_i()}},vertexShader:`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,fragmentShader:Ni+`
        uniform vec3 uSunDir;
        uniform float uSunsetStrength;
        uniform float uDayStrength;
        uniform float uAltFactor;
        varying vec3 vDir;

        void main() {
          if (uSunsetStrength <= 0.01 && uDayStrength <= 0.01) discard;
          vec3 d = normalize(vDir);
          if (d.y < -.16) discard;

          vec3 sDir = normalize(uSunDir);
          vec2 dHoriz = normalize(vec2(d.x, d.z) + vec2(1e-5));
          vec2 sHoriz = normalize(vec2(sDir.x, sDir.z) + vec2(1e-5));
          float azAlign = clamp(dot(dHoriz, sHoriz) * 0.5 + 0.5, 0.0, 1.0);
          float sunDot = max(dot(d, sDir), 0.0);

          // 1) Crisp High-Altitude Cobalt-Sapphire Daytime Alpine Sky (ACES-calibrated so noon sky NEVER washes white!)
          vec3 dayZenith = mix(vec3(0.038, 0.16, 0.48), vec3(0.022, 0.11, 0.40), uAltFactor);
          vec3 dayMid = mix(vec3(0.10, 0.31, 0.68), vec3(0.07, 0.25, 0.62), uAltFactor);
          vec3 dayHorizon = mix(vec3(0.28, 0.52, 0.82), vec3(0.22, 0.45, 0.78), uAltFactor * 0.5);
          vec3 dayCol = mix(dayHorizon, dayMid, smoothstep(-0.04, 0.10, d.y));
          dayCol = mix(dayCol, dayZenith, smoothstep(0.08, 0.42, d.y));
          float daySunGlow = pow(max(sunDot, 0.0001), 28.0) * 0.55 + pow(max(sunDot, 0.0001), 5.0) * 0.14;
          float daySunDisc = smoothstep(0.9991, 0.99985, sunDot) * 1.45;
          float compass = atan(dHoriz.y,dHoriz.x)-atan(sHoriz.y,sHoriz.x)+.63;
          float up = winterSkyY(d.y);
          vec3 clouds = winterRadiance(vec3(cos(compass),up,sin(compass)));
          vec3 naturalSky = pow(max(clouds,vec3(.0)),vec3(.4545));
          float haze = 1.-smoothstep(-.04,.25,d.y);
          dayCol = mix(dayCol,naturalSky,.62);
          dayCol = mix(dayCol,vec3(.81,.862,.96),haze*.51);
          dayCol += vec3(1.15, 1.06, 0.92) * (daySunGlow + daySunDisc);

          // 2) Signature Golden-Tangerine & Rose Sunset Sky ("橘子海夕阳 & 蓝调天穹")
          float hBand = exp(-max(d.y + 0.01, 0.0) * 7.2);
          float midBand = exp(-max(d.y - 0.06, 0.0) * 3.8) * smoothstep(-0.04, 0.06, d.y);
          float zenithBand = smoothstep(0.12, 0.56, d.y);

          vec3 moltenGold = vec3(1.28, 0.56, 0.14);
          vec3 tangerine = vec3(1.06, 0.34, 0.14);
          vec3 roseMagenta = vec3(0.66, 0.27, 0.46);
          vec3 cobaltBlueHour = vec3(0.10, 0.20, 0.44);

          float solarFocus = pow(max(azAlign, 0.0001), 2.0);
          vec3 horizonCol = mix(roseMagenta, tangerine, solarFocus);
          horizonCol = mix(horizonCol, moltenGold, pow(max(sunDot, 0.0001), 4.0));

          vec3 skyGrad = mix(horizonCol, roseMagenta * 0.95, clamp(d.y * 2.8, 0.0, 1.0));
          skyGrad = mix(skyGrad, cobaltBlueHour, zenithBand);

          // Soft molten-gold solar orb + silky radial Mie aureole (zero hard edge or bloom clipping)
          float sunCore = smoothstep(0.99935, 0.99988, sunDot) * 1.45;
          float sunInnerHalo = pow(max(sunDot, 0.0001), 96.0) * 0.58;
          float sunAureole = pow(max(sunDot, 0.0001), 22.0) * 0.44 + pow(max(sunDot, 0.0001), 5.0) * 0.20;
          vec3 sunsetCol = skyGrad + vec3(1.32, 0.66, 0.22) * (sunCore + sunInnerHalo + sunAureole);

          float sunsetAlpha = clamp((hBand * (0.88 + 0.12 * solarFocus) + midBand * 0.72 + zenithBand * 0.78 + sunAureole * 0.45) * uSunsetStrength, 0.0, 0.98);
          vec3 finalCol = mix(dayCol, sunsetCol, clamp(uSunsetStrength, 0.0, 1.0));
          float alpha = clamp(max(uDayStrength * 0.96, sunsetAlpha), 0.0, 0.98);
          gl_FragColor = vec4(finalCol,alpha*smoothstep(-.16,-.055,d.y));
        }
      `,transparent:!0,depthWrite:!1,side:ho,fog:!1}),e=new et(t,s);return e.renderOrder=-2,e}buildCloudDome(){const t=new uo(16500,48,24,0,Math.PI*2,0,Math.PI*.48),s=new Et({uniforms:{...this.cloudUniforms,uCloudNoise:{value:ms()}},vertexShader:`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,fragmentShader:`
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uCloudTint;
        uniform vec3 uCloudRim;
        uniform float uOpacity;
        uniform float uSunsetStrength;
        varying vec3 vDir;

        uniform sampler2D uCloudNoise;
        float fbm(vec2 p) {
          vec2 q = mat2(.8, .6, -.6, .8) * p;
          return texture2D(uCloudNoise, p * .125).g * .79
               + texture2D(uCloudNoise, q * .42).g * .21;
        }
        void main() {
          vec3 d = normalize(vDir);
          if (d.y < 0.04) discard;
          // Project dome onto high-altitude cloud plane (y = 3.2km)
          vec2 uv = (d.xz / (d.y + 0.16)) * 1.45;
          vec2 wind = vec2(uTime * 0.008, uTime * 0.003);
          float n1 = fbm(uv + wind);
          float n2 = fbm(uv * 2.1 - wind * 1.4 + vec2(n1 * 0.85));
          float density = smoothstep(0.42, 0.80, n1 * 0.6 + n2 * 0.48);
          // Fade gently near horizon so clouds merge seamlessly with alpine haze
          float horizonFade = smoothstep(0.04, 0.24, d.y);
          float alpha = density * horizonFade * uOpacity * 0.48;
          if (alpha < 0.01) discard;

          // Molten tangerine-gold & rose forward Mie scattering rim toward sunset sun!
          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          float rim = pow(max(sunDot, 0.0001), 3.2) * 0.92 + pow(max(sunDot, 0.0001), 14.0) * 0.78;
          float underGlow = (1.0 - smoothstep(0.04, 0.32, d.y)) * uSunsetStrength * 0.55;
          vec3 warmCoral = vec3(1.0, 0.48, 0.28);
          vec3 rimCol = mix(uCloudRim, warmCoral, underGlow * 0.55);
          vec3 col = mix(uCloudTint, rimCol, clamp(rim + underGlow + (1.0 - density) * 0.36, 0.0, 1.0));
          // A second sample toward the sun gives the underside depth and a lit edge.
          float occluder = fbm(uv + wind + .19*uSunDir.xz);
          float relief = clamp(.95 + (n1 - occluder) * 1.1 - density*.18,.60,1.16);
          col *= mix(vec3(.92,.96,1.),vec3(1.),relief*.8) * relief;
          gl_FragColor = vec4(col, alpha);
        }
      `,transparent:!0,depthWrite:!1,side:ho,fog:!1}),e=new et(t,s);return e.renderOrder=-1,e}horizonVisibility;async loadRealOuterVista(t,s,e,i){const n=t.replace(/\/$/,"");try{const[o,r,a]=await Promise.all([fetch(`${n}/outer_vista_meta.json`).then(w=>w.json()),fetch(`${n}/outer_vista_dem.bin`).then(w=>w.arrayBuffer()),fetch(`${n}/ridge_mesh.bin`).then(w=>w.ok?w.arrayBuffer():null).catch(()=>null)]);for(;this.horizonPeaks.children.length>0;){const w=this.horizonPeaks.children[0];this.horizonPeaks.remove(w),w.geometry?.dispose(),w.material&&w.material.dispose()}const l=o.gridSize,c=new Uint16Array(r),h=o.maxElev-o.minElev,u=o.outerWorldSize*.5,d=o.innerWorldSize*.5,m=new Float32Array(l*l);for(let w=0;w<l*l;w++)m[w]=o.minElev+c[w]/65535*h-o.baseElev;this.outerHeights=m,this.outerGridSize=l,this.outerWorldSize=o.outerWorldSize,this.peakUniforms.uOuterBounds.value.set(-u,-u,o.outerWorldSize,o.outerWorldSize);const p=()=>{const w=new Float32Array(l*l*3),v=[];for(let M=0;M<l;M++){const k=-u+M/(l-1)*o.outerWorldSize;for(let P=0;P<l;P++){const A=-u+P/(l-1)*o.outerWorldSize,z=M*l+P;let R=o.minElev+c[z]/65535*h-o.baseElev;const C=Math.max(Math.abs(A),Math.abs(k));if(C<d+260){const D=1-L.smoothstep(C,d-380,d+260);R-=D*36}const B=Math.hypot(A,k);if(B>u*.88){const D=L.smoothstep(B,u*.88,u*1.15);R-=D*180}w[z*3]=A,w[z*3+1]=R,w[z*3+2]=k}}const b=d-420;for(let M=0;M<l-1;M++){const k=-u+(M+.5)/(l-1)*o.outerWorldSize;for(let P=0;P<l-1;P++){const A=-u+(P+.5)/(l-1)*o.outerWorldSize;if(Math.abs(A)<b&&Math.abs(k)<b)continue;const z=M*l+P,T=z+1,R=(M+1)*l+P,C=R+1;v.push(z,R,T,T,R,C)}}const S=new St;return S.setAttribute("position",new wt(w,3)),S.setIndex(v),S.computeVertexNormals(),S};let f;try{f=a?$r(a,o):p()}catch(w){console.warn("Using regular horizon DEM",w),f=p()}this.peakUniforms.uBaseElev.value=o.baseElev,this.peakUniforms.uWaterLevelY.value=o.waterLevelElev!==null&&o.waterLevelElev!==void 0?o.waterLevelElev-o.baseElev:-99999;const g=new Et({uniforms:{...this.peakUniforms,uAlpineSun:vo,uWinterCover:{value:i},uErosion:{value:e},uRelief:{value:s},uRidgeNoise:{value:ms()}},vertexShader:`
          ${Dr}
          centroid varying vec3 vNormalW;
          centroid varying vec3 vWorldPos;
          void main() {
            vNormalW = normalize(mat3(modelMatrix) * normal);
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vSurvey=projectSnow(wp.xz);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,fragmentShader:`
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform float uSunsetStrength;
          uniform float uNightFactor;
          uniform vec3 uFogColor;
          uniform float uAirDensity;
          ${Nn}
          uniform float uWaterLevelY;
          uniform float uBaseElev;
          uniform sampler2D uOuterSunVis;
          uniform sampler2D uOuterSkyVis;
          uniform vec4 uOuterBounds;
          uniform float uOuterLightStrength;
          centroid varying vec3 vNormalW;
          centroid varying vec3 vWorldPos;

          uniform sampler2D uRelief;
          uniform sampler2D uErosion;
          uniform sampler2D uRidgeNoise;
          ${_n(!0)}
          ${Hn}
          float fbm(vec2 p) {
            return texture2D(uRidgeNoise, p * .125).g;
          }

          void main() {
            vec3 baseN = normalize(vNormalW);
            vec3 face=surveySlope(vWorldPos.xz,baseN);
            vec2 surveyBend=face.rg-baseN.xz;
            vec2 oriented=mix(baseN.xz,face.rg,.966);
            baseN=normalize(vec3(oriented.x,sqrt(max(.035,1.-dot(oriented,oriented))),oriented.y));
            vec3 sDir = normalize(uSunDir);
            float absElevM = vWorldPos.y + uBaseElev;

            // Subtle realistic alpine crag & strata micro-relief on real Z11 satellite slopes
            vec2 pXZ = vWorldPos.xz * 0.0012;
            float nMacro = fbm(pXZ + vec2(absElevM * 0.0015));
            float nCrag = 1.0 - abs(fbm(pXZ * 3.0 - vec2(absElevM * 0.0038)) * 2.0 - 1.0);
            // Broad glacial folds and finer broken faces use independent projections.
            vec2 rockUV = vWorldPos.xz * .0013 + vec2(.00034,.00073)*absElevM;
            vec3 detail = textureGrad(uRelief,rockUV+vec2(.081*nMacro,.064*nCrag),
              dFdx(rockUV)*.78,dFdy(rockUV)*.78).rgb;
            vec3 fold = texture2D(uRelief, mat2(.6,.8,-.8,.6)*rockUV*.28).rgb;
            // Light catches small shoulders inside a DEM face. The fine
            // relief rotates independently of the larger wind-scoured flutes.
            // Keep the relief anchored to this valley. Repeating the
            // elevation survey as a detail tile duplicated whole ravines.
            vec3 spines=vec3(clamp(surveyBend,-.19,.19),.36*face.b+.19*(fold.b-.5));
            // Openness is a lighting cue. Preserve the surveyed gradient at
            // breaks of slope without drawing a bright and a dark contour
            // around every convex roll in the distance.
            float ridgeLine=clamp(face.b*.96,-.34,.3);
            float slope = length(baseN.xz);
            float exposure = smoothstep(.11,.45,slope+.20*(nMacro-.51)+.12*(fold.b-.45));
            vec2 relief = (detail.rg-.5)*.64 + (fold.rg-.5)*.36;
            vec2 fineSlope=spines.rg*(.062+exposure*.22);
            vec3 n = normalize(baseN+vec3(fineSlope.x,0.,fineSlope.y)+vec3(relief.x,0.,-relief.y)*(.21+exposure*.84));
            vec3 fissure = textureGrad(uRelief,rockUV*3.13+vec2(.033*detail.b,.061*nMacro),
              dFdx(rockUV)*2.63,dFdy(rockUV)*2.63).rgb;
            float broken = .78*(.49-detail.b)+.52*(fold.b-.5)+.43*(.51-fissure.b);
            float rib = dot(detail.rg-.5,vec2(.52,-.37))+dot(fissure.rg-.5,vec2(.48,.52));
            // Cut talus into sloping ledges. Wind-packed gullies retain
            // snow even where a neighbouring spur is bare.
            vec3 chip=wallSample(uRelief,vWorldPos,baseN,vec2(.0047,.0097),.13*fold.rg);
            float spurs=(chip.b-.51)*.94+dot(chip.rg-.5,vec2(.43,-.69));
            float branch=.54*spines.b+.34*dot(spines.rg,vec2(.65,.76));
            float scour=dot(baseN.xz,vec2(-.43,.68))*.16;
            float cliffMask = smoothstep(.407,.629,.36*length(n.xz)+.62*slope+broken*.66+rib*.92+
                spurs*(.43+1.37*exposure)+scour+(.13+exposure*.48)*ridgeLine+.37*branch);
            cliffMask *= mix(.036,.83,exposure);
            // Keep the oblique survey registered across the horizon seam.
            // A large displacement is tens of metres at the edge of the map.
            vec3 measured=winterMask(vWorldPos.xz,(spines.rg+chip.rg-.5)*(.39*exposure));
            // A mixed survey pixel usually contains some snow. At a
            // grazing angle, thresholding its footprint as one exposed
            // cliff turns a whole gully into a black stripe. Resolve loose
            // debris separately from steep, contiguous rock faces.
            float coverage=clamp(measured.x+.24*measured.z+.1*spurs+.063*branch,0.,1.);
            float mantle=smoothstep(.164,.845,coverage);
            float escarpment=smoothstep(.30,.658,slope+.14*branch);
            float stone=max(coverage*(.22+.28*exposure),mantle*(.69+.21*escarpment));
            float fissures=cliffMask*(.12+.33*escarpment+.42*mantle);
            cliffMask=mix(cliffMask,max(stone,fissures),measured.y);
            // Beyond the survey keep snow in hollows and on high ridges.
            // Resolve rock along drainage lines below the skyline.
            float summit=smoothstep(175.,960.,vWorldPos.y);
            cliffMask*=1.-(1.-measured.y)*(.34+.36*summit)*(1.-smoothstep(.22,.58,ridgeLine+scour));
            cliffMask*=.61+.39*smoothstep(-.13,.13,ridgeLine+.5*branch+.19*spurs);

            n=normalize(n+vec3(chip.r-.5,0.,.5-chip.g)*(.14+.6*exposure));
            n = normalize(n+vec3(fissure.r-.5,0.,.5-fissure.g)*(.26+.77*exposure));
            vec3 darkRock = mix(vec3(.084,.082,.084),vec3(.151,.112,.078),smoothstep(-.27,.32,scour+branch+broken))*(.53+detail.b+fold.b*.45);
            vec3 winterSnow = mix(vec3(.62,.72,.86), vec3(.95,.96,.99),
                clamp(.22+nMacro*.51+detail.b*.34,0.,1.));
            // Broken ledges should not lose their contrast in the
            // broad snow-covered part of a DEM cell.
            vec3 albedo = mix(winterSnow, darkRock, cliffMask * .92);
            albedo*=1.+clamp((detail.b-fissure.b)*(.42+.9*exposure),-.32,.24);
            albedo*=1.-measured.y*measured.x*vec3(.29,.32,.36)-.79*measured.z;
            albedo *= 1.+(.119+.24*exposure)*ridgeLine+.16*branch*exposure;
            albedo *= 1.+clamp(rib,-.21,.19)*(.21+.56*exposure);
            albedo *= (.74+.23*fold.b+.08*nCrag+.17*fissure.b)*(1.+spurs*(.15+.43*exposure));
            // Real Frozen Sapphire Sayram Lake basin when elevation is at 2073.5m water level!
            float isLake = step(vWorldPos.y, uWaterLevelY + 2.5) * step(-50000.0, uWaterLevelY);
            if (isLake > 0.5) {
              float iceWave = fbm(vWorldPos.xz * 0.0008);
              float crack = pow(max(1.0 - abs(sin(vWorldPos.x * 0.006 + iceWave * 3.2) * cos(vWorldPos.z * 0.006 - iceWave * 2.6)), 0.0), 16.0);
              albedo = mix(vec3(0.08, 0.26, 0.52), vec3(0.24, 0.52, 0.78), iceWave) + vec3(0.65, 0.82, 0.96) * crack * 0.30;
              n = vec3(0.0, 1.0, 0.0);
            }

            float ndl = max(dot(n, sDir), 0.0);
            vec2 oUv = clamp((vWorldPos.xz - uOuterBounds.xy) / uOuterBounds.zw, 0.0, 1.0);
            float oSun = mix(1.0, texture2D(uOuterSunVis, oUv).r, uOuterLightStrength);
            float oSky = mix(1.0, texture2D(uOuterSkyVis, oUv).r * 1.5, uOuterLightStrength);
            vec3 shadowAmbient = mix(vec3(0.38, 0.48, 0.68), vec3(0.07, 0.10, 0.19), uNightFactor);
            shadowAmbient = mix(shadowAmbient, vec3(0.44, 0.42, 0.60), uSunsetStrength * 0.58);
            shadowAmbient *= mix(1.0, clamp(oSky, 0.53, 1.11), 0.88);
            // Snowbanks facing the valley floor receive bounced light.
            // Dark slots receive less of the cool sky than exposed ridges.
            float trough=clamp(-ridgeLine*1.7-.45*branch,0.,.43)*exposure;
            shadowAmbient*=1.-.61*trough;
            float returnFlux=(.12+.66*min(.59,slope)+.37*trough)
              *(1.-oSun)*smoothstep(.01,.22,sDir.y)*(1.-uNightFactor);
            shadowAmbient+=vec3(.41,.435,.54)*returnFlux*(1.-.7*cliffMask);
            shadowAmbient+=vec3(.096,.085,.08)*(slope+trough*.4)*(1.-uNightFactor)*(1.-cliffMask);

            vec3 sunTint = mix(uSunColor, vec3(1.0, 0.54, 0.30), uSunsetStrength * 0.55);
            float sunCatch = ndl * (1.0 - uNightFactor * 0.86) * oSun;
            vec3 lit = albedo * (shadowAmbient + sunTint * sunCatch * (1.18 + uSunsetStrength * 0.55));

            vec3 finalCol=throughAir(lit,vWorldPos,uFogColor,uAirDensity);
            gl_FragColor = vec4(finalCol, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,fog:!1}),x=new et(f,g);x.receiveShadow=!1,x.castShadow=!1,x.userData.noAO=!0,x.renderOrder=950,x.name="RealOuterVista56km",this.horizonVisibility=void 0,this.horizonPeaks.add(x)}catch(o){console.warn("Outer 56km satellite vista unavailable for",n,o)}}joinTerrain(t){const s=this.horizonPeaks.children[0];if(s){if(Jr(s.geometry,t,this.outerWorldSize)&&s.geometry.userData.adaptive){const e=this.mobilePerf?513:1025,i=Qr(s.geometry,t,this.outerWorldSize,e);i&&(this.outerHeights=i,this.outerGridSize=e)}this.horizonVisibility=new we(s,3500)}}update(t,s){this.cloudUniforms.uTime.value=t,s&&(this.sky.position.set(s.x,0,s.z),this.sunsetDome.position.set(s.x,0,s.z),this.cloudDome.position.set(s.x,0,s.z),this.starField.position.set(s.x,0,s.z),this.sunGlow.visible&&(this.sunGlow.position.copy(this.sunDir).multiplyScalar(12e3),this.sunGlow.position.x+=s.x,this.sunGlow.position.z+=s.z))}getOuterHeightFieldSource(){if(!this.outerHeights)return null;const t=this.outerWorldSize*.5;return{heights:this.outerHeights,gridSize:this.outerGridSize,worldSize:this.outerWorldSize,minX:-t,minZ:-t}}setOuterLightTextures(t,s){this.peakUniforms.uOuterSunVis.value=t,this.peakUniforms.uOuterSkyVis.value=s}setOuterLightStrength(t){this.peakUniforms.uOuterLightStrength.value=t}setShadowResolution(t){if(this.shadowMapSize===t)return;this.shadowMapSize=t;const s=this.currentShadowExtent;this.currentShadowExtent=0,s>0&&this.setShadowFrustum(s);const e=this.sunLight.shadow;e.mapSize.set(t,t),e.map?.setSize(t,t)}setShadowFrustum(t){const s=t<=250?1050:200,e=t<=250?1950:3200,i=this.sunLight.shadow.camera;if(Math.abs(t-this.currentShadowExtent)<.001&&Math.abs(i.near-s)<1&&Math.abs(i.far-e)<1)return;this.currentShadowExtent=t;const n=t*2/this.shadowMapSize;this.sunLight.shadow.bias=-L.clamp(n*.68,.014,1.28)/(e-s),this.sunLight.shadow.normalBias=L.clamp(n*.88,.016,.69),i.left=-t,i.right=t,i.top=t,i.bottom=-t,i.near=s,i.far=e,i.updateProjectionMatrix()}focusShadowOn(t,s,e=!1){if(this.setShadowFrustum(s),this.tmpShadowTarget.copy(t),e||this.mobilePerf||s<=250){const i=s*2/this.shadowMapSize;this.tmpLightRight.crossVectors(this.tmpWorldUp,this.sunDir),this.tmpLightRight.lengthSq()<1e-5?this.tmpLightRight.set(1,0,0):this.tmpLightRight.normalize(),this.tmpLightUp.crossVectors(this.sunDir,this.tmpLightRight).normalize();const n=Math.round(this.tmpShadowTarget.dot(this.tmpLightRight)/i)*i,o=Math.round(this.tmpShadowTarget.dot(this.tmpLightUp)/i)*i,r=this.tmpShadowTarget.dot(this.sunDir);this.tmpShadowTarget.set(0,0,0).addScaledVector(this.tmpLightRight,n).addScaledVector(this.tmpLightUp,o).addScaledVector(this.sunDir,r)}this.sunLight.target.position.copy(this.tmpShadowTarget),this.sunLight.position.copy(this.tmpShadowTarget).addScaledVector(this.sunDir,1500),this.sunLight.target.updateMatrixWorld()}buildStarField(){const s=new Float32Array(6e3),e=new Float32Array(2e3*3);for(let r=0;r<2e3;r++){const a=Math.random()*Math.PI*2,l=Math.acos(.06+Math.random()*.94),c=14e3;s[r*3]=c*Math.sin(l)*Math.cos(a),s[r*3+1]=c*Math.cos(l),s[r*3+2]=c*Math.sin(l)*Math.sin(a);const h=.78+Math.random()*.22;e[r*3]=h,e[r*3+1]=h,e[r*3+2]=Math.min(1,h+.14)}const i=new St;i.setAttribute("position",new wt(s,3)),i.setAttribute("color",new wt(e,3));const n=ni("#ffffff","rgba(200,225,255,0.4)"),o=new Ds({size:62,map:n,vertexColors:!0,transparent:!0,opacity:0,fog:!1,depthWrite:!1,blending:Ls});return new fs(i,o)}buildSunGlow(){const s=document.createElement("canvas");s.width=256,s.height=256;const e=s.getContext("2d"),i=e.createRadialGradient(256/2,256/2,2,256/2,256/2,256/2);i.addColorStop(0,"rgba(255, 250, 230, 1.0)"),i.addColorStop(.12,"rgba(255, 210, 135, 0.8)"),i.addColorStop(.38,"rgba(255, 135, 55, 0.22)"),i.addColorStop(1,"rgba(255, 100, 30, 0.0)"),e.fillStyle=i,e.fillRect(0,0,256,256);const n=new ne(s),o=new Ba({map:n,blending:Ls,transparent:!0,depthWrite:!1,fog:!1}),r=new Ea(o);return r.scale.set(2200,2200,1),r}applyPreset(t){this.currentPresetMode=t;const s=Go[t];this.nightFactor=s.nightFactor,this.sunColor.setHex(s.sunColor);const e=this.sky.material.uniforms,i=L.clamp((this.geoPeakElevM-1200)/2300,0,1);e.turbidity.value=Math.max(1.2,s.turbidity*(1-.24*i)),e.rayleigh.value=s.rayleigh*(1+.14*i),e.mieCoefficient.value=s.mieCoefficient*(1-.2*i),e.mieDirectionalG.value=s.mieDirectionalG;const n=this.computeRealSolarPosition(t),o=n.elevDeg,r=n.azimuthDeg;this.lastSolarElevationDeg=o,this.lastSolarAzimuthDeg=r;const a=L.degToRad(Math.max(-10,o)),l=L.degToRad(r),c=Math.cos(a),h=new U(Math.sin(l)*c,Math.sin(a),-Math.cos(l)*c).normalize();if(e.sunPosition.value.copy(h),t==="night")this.sunDir.set(-.55,.62,-.55).normalize(),this.sky.visible=!1,this.scene.background=new vt(396312),this.starField.material.opacity=.92,this.sunGlow.visible=!1;else{this.sunDir.copy(h),this.sky.visible=!0,this.scene.background=null,this.starField.material.opacity=t==="sunset"?.22:0,this.sunGlow.visible=!0,this.sunGlow.position.copy(h).multiplyScalar(12e3);const p=t==="sunset"?1950:1800;this.sunGlow.scale.set(p,p,1);const f=this.sunGlow.material;f.color.setHex(t==="sunset"?16749124:16777215),f.opacity=t==="sunset"?.42:.76}const u=t==="sunset"?1:t==="morning"?.3:0,d=t==="noon"?.95:t==="morning"?.88:0;this.sunsetUniforms.uSunDir.value.copy(this.sunDir),this.sunsetUniforms.uSunsetStrength.value=u,this.sunsetUniforms.uDayStrength.value=d,this.sunsetUniforms.uAltFactor.value=i,this.sunsetDome.visible=u>.01||d>.01,this.cloudUniforms.uSunDir.value.copy(this.sunDir),this.cloudUniforms.uCloudTint.value.setHex(s.cloudTint),this.cloudUniforms.uCloudRim.value.setHex(s.cloudRim),this.cloudUniforms.uOpacity.value=s.cloudOpacity,this.cloudUniforms.uSunsetStrength.value=u,this.peakUniforms.uSunDir.value.copy(this.sunDir),vo.value.set(this.sunDir.x,this.sunDir.y,this.sunDir.z,u),this.peakUniforms.uSunColor.value.setHex(s.sunColor),this.peakUniforms.uSunsetStrength.value=u,this.peakUniforms.uNightFactor.value=s.nightFactor,this.peakUniforms.uFogColor.value.setHex(s.fogColor),this.sunLight.color.setHex(s.sunColor),this.sunLight.intensity=s.sunIntensity,this.hemiLight.color.setHex(s.hemiSky),this.hemiLight.groundColor.setHex(s.hemiGround),this.hemiLight.intensity=s.hemiIntensity,this.fog.color.setHex(s.fogColor),this.peakUniforms.uAirDensity.value=this.fog.density=s.fogDensity,this.renderer.toneMappingExposure=s.exposure,this.envRT&&(this.envRT.dispose(),this.envRT=null);const m=new hi;if(t==="night")m.background=new vt(858160);else{const p=new ci;p.scale.setScalar(100),Object.keys(e).forEach(f=>{p.material.uniforms[f].value=e[f].value}),m.add(p)}this.envRT=this.pmrem.fromScene(m,.04),this.scene.environment=this.envRT.texture,this.scene.environmentIntensity=s.envIntensity,Zr(this.envRT.texture),this.activeWeather&&this.applyWeather(this.activeWeather)}applyWeather(t){this.activeWeather=t;const s=Go[this.currentPresetMode];let e=1,i=1,n=s.cloudOpacity;t.condition==="clear"?(e=.85,i=1.04,n=Math.min(s.cloudOpacity,.42)):t.condition==="light_snow"?(e=1.38,i=.88,n=Math.max(s.cloudOpacity,.78)):t.condition==="heavy_snow"?(e=2.35,i=.64,n=.96):t.condition==="windy"&&(e=1.55,i=.9,n=Math.max(s.cloudOpacity,.72));const o=.82+(t.humidityPct??52)/100*.36,r=1-L.clamp((this.geoPeakElevM-1300)/3500,0,.28),a=this.currentPresetMode==="sunset";this.peakUniforms.uAirDensity.value=this.fog.density=s.fogDensity*(a?Math.min(e,1.28):e)*o*r,this.sunLight.intensity=s.sunIntensity*(a?Math.max(i,.86):i),this.cloudUniforms.uOpacity.value=this.currentPresetMode==="night"?n*.48:a?Math.min(n,.68):n,a&&(this.sunsetUniforms.uSunsetStrength.value=t.condition==="heavy_snow"?.58:.96)}dispose(){this.sunLight.shadow.dispose(),this.pmrem.dispose(),this.envRT&&this.envRT.dispose()}}function el(y){const{position:t}=y.attributes;let s=0;for(let e=1;e<t.count;e++)t.getY(e)>t.getY(s)&&(s=e);return[t,...y.morphAttributes.position].map(e=>new U().fromBufferAttribute(e,s))}class sl{transform;crown=new U;set(t,s,e,i,n){this.transform=t,this.crown.copy(s[0]);for(let o=0;o<5;o++)this.crown.addScaledVector(s[o+1],e[5*n+o]);this.crown.addScaledVector(s[6],i[n*2]).addScaledVector(s[7],i[n*2+1])}}class il{previous;pose=new xt;crown=new U;delta=new U;project(t,s,e,i,n,o){const r=t?.transform;if(!r||!t||r.elements[5]<.61)return this.previous=void 0,!1;const a=r===this.previous&&this.delta.setFromMatrixPosition(r).distanceToSquared(o.setFromMatrixPosition(this.pose))<5.76&&t.crown.distanceToSquared(this.crown)<.25;return a&&(i.copy(r).invert().multiply(s),n.multiplyMatrices(e,this.pose),o.subVectors(this.crown,t.crown)),this.pose.copy(r),this.previous=r,this.crown.copy(t.crown),a}}const gi=["Hips","Spine1","Spine2","Head","LeftArm","RightArm","LeftForeArm","RightForeArm","LeftHand","RightHand","LeftLeg","RightLeg","LeftFoot","RightFoot"];class Cs{static count=gi.length;last;valid=0;projected=new Float32Array(gi.length*2);clip=new me;project(t,s,e,i,n,o,r){const a=t===this.last?this.valid:0;if(this.valid=0,this.last=t??void 0,!t||!s||!n)return!1;let l=!1;for(let c=0;c<gi.length;c++){const h=gi[c],u=t.bones[h],d=c*4,m=c*2;if(o[d+3]=0,!u)continue;const p=u.matrixWorld.elements,f=this.clip.set(p[12],p[13]+(h==="Head"?.106:0),p[14],1);if(o[d]=f.x-s.x,o[d+1]=f.y-s.y,o[d+2]=f.z-s.z,f.applyMatrix4(e),f.w<.24||f.w>18)continue;this.valid|=1<<c;const g=f.x*.5/f.w,x=f.y*.5/f.w,w=this.projected[m]-g,v=this.projected[m+1]-x;this.projected[m]=g,this.projected[m+1]=x,!(!(a&1<<c)||w*w+v*v>.0324)&&(o[d+3]=1,r[m]=w,r[m+1]=v,l||=n*n*((w*i.x)**2+(v*i.y)**2)>.16)}return l}}const ai={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform float opacity;

		uniform sampler2D tDiffuse;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );
			gl_FragColor = opacity * texel;


		}`};class Ns{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}}const ol=new Li(-1,1,1,-1,0,1);class nl extends St{constructor(){super(),this.setAttribute("position",new pt([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new pt([0,2,0,0,2,0],2))}}const al=new nl;class Hi{constructor(t){this._mesh=new et(al,t)}dispose(){this._mesh.geometry.dispose()}render(t){t.render(this._mesh,ol)}get material(){return this._mesh.material}set material(t){this._mesh.material=t}}class On extends Ns{constructor(t,s){super(),this.textureID=s!==void 0?s:"tDiffuse",t instanceof Et?(this.uniforms=t.uniforms,this.material=t):t&&(this.uniforms=We.clone(t.uniforms),this.material=new Et({name:t.name!==void 0?t.name:"unspecified",defines:Object.assign({},t.defines),uniforms:this.uniforms,vertexShader:t.vertexShader,fragmentShader:t.fragmentShader})),this.fsQuad=new Hi(this.material)}render(t,s,e){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=e.texture),this.fsQuad.material=this.material,this.renderToScreen?(t.setRenderTarget(null),this.fsQuad.render(t)):(t.setRenderTarget(s),this.clear&&t.clear(t.autoClearColor,t.autoClearDepth,t.autoClearStencil),this.fsQuad.render(t))}dispose(){this.material.dispose(),this.fsQuad.dispose()}}class jo extends Ns{constructor(t,s){super(),this.scene=t,this.camera=s,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(t,s,e){const i=t.getContext(),n=t.state;n.buffers.color.setMask(!1),n.buffers.depth.setMask(!1),n.buffers.color.setLocked(!0),n.buffers.depth.setLocked(!0);let o,r;this.inverse?(o=0,r=1):(o=1,r=0),n.buffers.stencil.setTest(!0),n.buffers.stencil.setOp(i.REPLACE,i.REPLACE,i.REPLACE),n.buffers.stencil.setFunc(i.ALWAYS,o,4294967295),n.buffers.stencil.setClear(r),n.buffers.stencil.setLocked(!0),t.setRenderTarget(e),this.clear&&t.clear(),t.render(this.scene,this.camera),t.setRenderTarget(s),this.clear&&t.clear(),t.render(this.scene,this.camera),n.buffers.color.setLocked(!1),n.buffers.depth.setLocked(!1),n.buffers.color.setMask(!0),n.buffers.depth.setMask(!0),n.buffers.stencil.setLocked(!1),n.buffers.stencil.setFunc(i.EQUAL,1,4294967295),n.buffers.stencil.setOp(i.KEEP,i.KEEP,i.KEEP),n.buffers.stencil.setLocked(!0)}}class rl extends Ns{constructor(){super(),this.needsSwap=!1}render(t){t.state.buffers.stencil.setLocked(!1),t.state.buffers.stencil.setTest(!1)}}class ll{constructor(t,s){if(this.renderer=t,this._pixelRatio=t.getPixelRatio(),s===void 0){const e=t.getSize(new At);this._width=e.width,this._height=e.height,s=new Ae(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:Ge}),s.texture.name="EffectComposer.rt1"}else this._width=s.width,this._height=s.height;this.renderTarget1=s,this.renderTarget2=s.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new On(ai),this.copyPass.material.blending=Le,this.clock=new Mn}swapBuffers(){const t=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=t}addPass(t){this.passes.push(t),t.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(t,s){this.passes.splice(s,0,t),t.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(t){const s=this.passes.indexOf(t);s!==-1&&this.passes.splice(s,1)}isLastEnabledPass(t){for(let s=t+1;s<this.passes.length;s++)if(this.passes[s].enabled)return!1;return!0}render(t){t===void 0&&(t=this.clock.getDelta());const s=this.renderer.getRenderTarget();let e=!1;for(let i=0,n=this.passes.length;i<n;i++){const o=this.passes[i];if(o.enabled!==!1){if(o.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(i),o.render(this.renderer,this.writeBuffer,this.readBuffer,t,e),o.needsSwap){if(e){const r=this.renderer.getContext(),a=this.renderer.state.buffers.stencil;a.setFunc(r.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,t),a.setFunc(r.EQUAL,1,4294967295)}this.swapBuffers()}jo!==void 0&&(o instanceof jo?e=!0:o instanceof rl&&(e=!1))}}this.renderer.setRenderTarget(s)}reset(t){if(t===void 0){const s=this.renderer.getSize(new At);this._pixelRatio=this.renderer.getPixelRatio(),this._width=s.width,this._height=s.height,t=this.renderTarget1.clone(),t.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=t,this.renderTarget2=t.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(t,s){this._width=t,this._height=s;const e=this._width*this._pixelRatio,i=this._height*this._pixelRatio;this.renderTarget1.setSize(e,i),this.renderTarget2.setSize(e,i);for(let n=0;n<this.passes.length;n++)this.passes[n].setSize(e,i)}setPixelRatio(t){this._pixelRatio=t,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}}class cl extends Ns{constructor(t,s,e=null,i=null,n=null){super(),this.scene=t,this.camera=s,this.overrideMaterial=e,this.clearColor=i,this.clearAlpha=n,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this._oldClearColor=new vt}render(t,s,e){const i=t.autoClear;t.autoClear=!1;let n,o;this.overrideMaterial!==null&&(o=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(t.getClearColor(this._oldClearColor),t.setClearColor(this.clearColor,t.getClearAlpha())),this.clearAlpha!==null&&(n=t.getClearAlpha(),t.setClearAlpha(this.clearAlpha)),this.clearDepth==!0&&t.clearDepth(),t.setRenderTarget(this.renderToScreen?null:e),this.clear===!0&&t.clear(t.autoClearColor,t.autoClearDepth,t.autoClearStencil),t.render(this.scene,this.camera),this.clearColor!==null&&t.setClearColor(this._oldClearColor),this.clearAlpha!==null&&t.setClearAlpha(n),this.overrideMaterial!==null&&(this.scene.overrideMaterial=o),t.autoClear=i}}const hl={uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new vt(0)},defaultOpacity:{value:0}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform sampler2D tDiffuse;
		uniform vec3 defaultColor;
		uniform float defaultOpacity;
		uniform float luminosityThreshold;
		uniform float smoothWidth;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );

			float v = luminance( texel.xyz );

			vec4 outputColor = vec4( defaultColor.rgb, defaultOpacity );

			float alpha = smoothstep( luminosityThreshold, luminosityThreshold + smoothWidth, v );

			gl_FragColor = mix( outputColor, texel, alpha );

		}`};class _s extends Ns{constructor(t,s,e,i){super(),this.strength=s!==void 0?s:1,this.radius=e,this.threshold=i,this.resolution=t!==void 0?new At(t.x,t.y):new At(256,256),this.clearColor=new vt(0,0,0),this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let n=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);this.renderTargetBright=new Ae(n,o,{type:Ge}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let h=0;h<this.nMips;h++){const u=new Ae(n,o,{type:Ge});u.texture.name="UnrealBloomPass.h"+h,u.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(u);const d=new Ae(n,o,{type:Ge});d.texture.name="UnrealBloomPass.v"+h,d.texture.generateMipmaps=!1,this.renderTargetsVertical.push(d),n=Math.round(n/2),o=Math.round(o/2)}const r=hl;this.highPassUniforms=We.clone(r.uniforms),this.highPassUniforms.luminosityThreshold.value=i,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new Et({uniforms:this.highPassUniforms,vertexShader:r.vertexShader,fragmentShader:r.fragmentShader}),this.separableBlurMaterials=[];const a=[3,5,7,9,11];n=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);for(let h=0;h<this.nMips;h++)this.separableBlurMaterials.push(this.getSeparableBlurMaterial(a[h])),this.separableBlurMaterials[h].uniforms.invSize.value=new At(1/n,1/o),n=Math.round(n/2),o=Math.round(o/2);this.compositeMaterial=this.getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=s,this.compositeMaterial.uniforms.bloomRadius.value=.1;const l=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=l,this.bloomTintColors=[new U(1,1,1),new U(1,1,1),new U(1,1,1),new U(1,1,1),new U(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors;const c=ai;this.copyUniforms=We.clone(c.uniforms),this.blendMaterial=new Et({uniforms:this.copyUniforms,vertexShader:c.vertexShader,fragmentShader:c.fragmentShader,blending:Ls,depthTest:!1,depthWrite:!1,transparent:!0}),this.enabled=!0,this.needsSwap=!1,this._oldClearColor=new vt,this.oldClearAlpha=1,this.basic=new qt,this.fsQuad=new Hi(null)}dispose(){for(let t=0;t<this.renderTargetsHorizontal.length;t++)this.renderTargetsHorizontal[t].dispose();for(let t=0;t<this.renderTargetsVertical.length;t++)this.renderTargetsVertical[t].dispose();this.renderTargetBright.dispose();for(let t=0;t<this.separableBlurMaterials.length;t++)this.separableBlurMaterials[t].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this.basic.dispose(),this.fsQuad.dispose()}setSize(t,s){let e=Math.round(t/2),i=Math.round(s/2);this.renderTargetBright.setSize(e,i);for(let n=0;n<this.nMips;n++)this.renderTargetsHorizontal[n].setSize(e,i),this.renderTargetsVertical[n].setSize(e,i),this.separableBlurMaterials[n].uniforms.invSize.value=new At(1/e,1/i),e=Math.round(e/2),i=Math.round(i/2)}render(t,s,e,i,n){t.getClearColor(this._oldClearColor),this.oldClearAlpha=t.getClearAlpha();const o=t.autoClear;t.autoClear=!1,t.setClearColor(this.clearColor,0),n&&t.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this.fsQuad.material=this.basic,this.basic.map=e.texture,t.setRenderTarget(null),t.clear(),this.fsQuad.render(t)),this.highPassUniforms.tDiffuse.value=e.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this.fsQuad.material=this.materialHighPassFilter,t.setRenderTarget(this.renderTargetBright),t.clear(),this.fsQuad.render(t);let r=this.renderTargetBright;for(let a=0;a<this.nMips;a++)this.fsQuad.material=this.separableBlurMaterials[a],this.separableBlurMaterials[a].uniforms.colorTexture.value=r.texture,this.separableBlurMaterials[a].uniforms.direction.value=_s.BlurDirectionX,t.setRenderTarget(this.renderTargetsHorizontal[a]),t.clear(),this.fsQuad.render(t),this.separableBlurMaterials[a].uniforms.colorTexture.value=this.renderTargetsHorizontal[a].texture,this.separableBlurMaterials[a].uniforms.direction.value=_s.BlurDirectionY,t.setRenderTarget(this.renderTargetsVertical[a]),t.clear(),this.fsQuad.render(t),r=this.renderTargetsVertical[a];this.fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,t.setRenderTarget(this.renderTargetsHorizontal[0]),t.clear(),this.fsQuad.render(t),this.fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,n&&t.state.buffers.stencil.setTest(!0),this.renderToScreen?(t.setRenderTarget(null),this.fsQuad.render(t)):(t.setRenderTarget(e),this.fsQuad.render(t)),t.setClearColor(this._oldClearColor,this.oldClearAlpha),t.autoClear=o}getSeparableBlurMaterial(t){const s=[];for(let e=0;e<t;e++)s.push(.39894*Math.exp(-.5*e*e/(t*t))/t);return new Et({defines:{KERNEL_RADIUS:t},uniforms:{colorTexture:{value:null},invSize:{value:new At(.5,.5)},direction:{value:new At(.5,.5)},gaussianCoefficients:{value:s}},vertexShader:`varying vec2 vUv;
				void main() {
					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
				}`,fragmentShader:`#include <common>
				varying vec2 vUv;
				uniform sampler2D colorTexture;
				uniform vec2 invSize;
				uniform vec2 direction;
				uniform float gaussianCoefficients[KERNEL_RADIUS];

				void main() {
					float weightSum = gaussianCoefficients[0];
					vec3 diffuseSum = texture2D( colorTexture, vUv ).rgb * weightSum;
					for( int i = 1; i < KERNEL_RADIUS; i ++ ) {
						float x = float(i);
						float w = gaussianCoefficients[i];
						vec2 uvOffset = direction * invSize * x;
						vec3 sample1 = texture2D( colorTexture, vUv + uvOffset ).rgb;
						vec3 sample2 = texture2D( colorTexture, vUv - uvOffset ).rgb;
						diffuseSum += (sample1 + sample2) * w;
						weightSum += 2.0 * w;
					}
					gl_FragColor = vec4(diffuseSum/weightSum, 1.0);
				}`})}getCompositeMaterial(t){return new Et({defines:{NUM_MIPS:t},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`varying vec2 vUv;
				void main() {
					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
				}`,fragmentShader:`varying vec2 vUv;
				uniform sampler2D blurTexture1;
				uniform sampler2D blurTexture2;
				uniform sampler2D blurTexture3;
				uniform sampler2D blurTexture4;
				uniform sampler2D blurTexture5;
				uniform float bloomStrength;
				uniform float bloomRadius;
				uniform float bloomFactors[NUM_MIPS];
				uniform vec3 bloomTintColors[NUM_MIPS];

				float lerpBloomFactor(const in float factor) {
					float mirrorFactor = 1.2 - factor;
					return mix(factor, mirrorFactor, bloomRadius);
				}

				void main() {
					gl_FragColor = bloomStrength * ( lerpBloomFactor(bloomFactors[0]) * vec4(bloomTintColors[0], 1.0) * texture2D(blurTexture1, vUv) +
						lerpBloomFactor(bloomFactors[1]) * vec4(bloomTintColors[1], 1.0) * texture2D(blurTexture2, vUv) +
						lerpBloomFactor(bloomFactors[2]) * vec4(bloomTintColors[2], 1.0) * texture2D(blurTexture3, vUv) +
						lerpBloomFactor(bloomFactors[3]) * vec4(bloomTintColors[3], 1.0) * texture2D(blurTexture4, vUv) +
						lerpBloomFactor(bloomFactors[4]) * vec4(bloomTintColors[4], 1.0) * texture2D(blurTexture5, vUv) );
				}`})}}_s.BlurDirectionX=new At(1,0);_s.BlurDirectionY=new At(0,1);const vi={defines:{PERSPECTIVE_CAMERA:1,SAMPLES:16,NORMAL_VECTOR_TYPE:1,DEPTH_SWIZZLING:"x",SCREEN_SPACE_RADIUS:0,SCREEN_SPACE_RADIUS_SCALE:100,SCENE_CLIP_BOX:0},uniforms:{tNormal:{value:null},tDepth:{value:null},tNoise:{value:null},resolution:{value:new At},cameraNear:{value:null},cameraFar:{value:null},cameraProjectionMatrix:{value:new xt},cameraProjectionMatrixInverse:{value:new xt},cameraWorldMatrix:{value:new xt},radius:{value:.25},distanceExponent:{value:1},thickness:{value:1},distanceFallOff:{value:1},scale:{value:1},sceneBoxMin:{value:new U(-1,-1,-1)},sceneBoxMax:{value:new U(1,1,1)}},vertexShader:`

		varying vec2 vUv;

		void main() {
			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
		}`,fragmentShader:`
		varying vec2 vUv;
		uniform highp sampler2D tNormal;
		uniform highp sampler2D tDepth;
		uniform sampler2D tNoise;
		uniform vec2 resolution;
		uniform float cameraNear;
		uniform float cameraFar;
		uniform mat4 cameraProjectionMatrix;
		uniform mat4 cameraProjectionMatrixInverse;		
		uniform mat4 cameraWorldMatrix;
		uniform float radius;
		uniform float distanceExponent;
		uniform float thickness;
		uniform float distanceFallOff;
		uniform float scale;
		#if SCENE_CLIP_BOX == 1
			uniform vec3 sceneBoxMin;
			uniform vec3 sceneBoxMax;
		#endif
		
		#include <common>
		#include <packing>

		#ifndef FRAGMENT_OUTPUT
		#define FRAGMENT_OUTPUT vec4(vec3(ao), 1.)
		#endif

		vec3 getViewPosition(const in vec2 screenPosition, const in float depth) {
			vec4 clipSpacePosition = vec4(vec3(screenPosition, depth) * 2.0 - 1.0, 1.0);
			vec4 viewSpacePosition = cameraProjectionMatrixInverse * clipSpacePosition;
			return viewSpacePosition.xyz / viewSpacePosition.w;
		}

		float getDepth(const vec2 uv) {  
			return textureLod(tDepth, uv.xy, 0.0).DEPTH_SWIZZLING;
		}

		float fetchDepth(const ivec2 uv) {   
			return texelFetch(tDepth, uv.xy, 0).DEPTH_SWIZZLING;
		}

		float getViewZ(const in float depth) {
			#if PERSPECTIVE_CAMERA == 1
				return perspectiveDepthToViewZ(depth, cameraNear, cameraFar);
			#else
				return orthographicDepthToViewZ(depth, cameraNear, cameraFar);
			#endif
		}

		vec3 computeNormalFromDepth(const vec2 uv) {
			vec2 size = vec2(textureSize(tDepth, 0));
			ivec2 p = ivec2(uv * size);
			float c0 = fetchDepth(p);
			float l2 = fetchDepth(p - ivec2(2, 0));
			float l1 = fetchDepth(p - ivec2(1, 0));
			float r1 = fetchDepth(p + ivec2(1, 0));
			float r2 = fetchDepth(p + ivec2(2, 0));
			float b2 = fetchDepth(p - ivec2(0, 2));
			float b1 = fetchDepth(p - ivec2(0, 1));
			float t1 = fetchDepth(p + ivec2(0, 1));
			float t2 = fetchDepth(p + ivec2(0, 2));
			float dl = abs((2.0 * l1 - l2) - c0);
			float dr = abs((2.0 * r1 - r2) - c0);
			float db = abs((2.0 * b1 - b2) - c0);
			float dt = abs((2.0 * t1 - t2) - c0);
			vec3 ce = getViewPosition(uv, c0).xyz;
			vec3 dpdx = (dl < dr) ? ce - getViewPosition((uv - vec2(1.0 / size.x, 0.0)), l1).xyz : -ce + getViewPosition((uv + vec2(1.0 / size.x, 0.0)), r1).xyz;
			vec3 dpdy = (db < dt) ? ce - getViewPosition((uv - vec2(0.0, 1.0 / size.y)), b1).xyz : -ce + getViewPosition((uv + vec2(0.0, 1.0 / size.y)), t1).xyz;
			return normalize(cross(dpdx, dpdy));
		}

		vec3 getViewNormal(const vec2 uv) {
			#if NORMAL_VECTOR_TYPE == 2
				return normalize(textureLod(tNormal, uv, 0.).rgb);
			#elif NORMAL_VECTOR_TYPE == 1
				return unpackRGBToNormal(textureLod(tNormal, uv, 0.).rgb);
			#else
				return computeNormalFromDepth(uv);
			#endif
		}

		vec3 getSceneUvAndDepth(vec3 sampleViewPos) {
			vec4 sampleClipPos = cameraProjectionMatrix * vec4(sampleViewPos, 1.);
			vec2 sampleUv = sampleClipPos.xy / sampleClipPos.w * 0.5 + 0.5;
			float sampleSceneDepth = getDepth(sampleUv);
			return vec3(sampleUv, sampleSceneDepth);
		}
		
		void main() {
			float depth = getDepth(vUv.xy);
			if (depth >= 1.0) {
				discard;
				return;
			}
			vec3 viewPos = getViewPosition(vUv, depth);
			vec3 viewNormal = getViewNormal(vUv);

			float radiusToUse = radius;
			float distanceFalloffToUse = thickness;
			#if SCREEN_SPACE_RADIUS == 1
				float radiusScale = getViewPosition(vec2(0.5 + float(SCREEN_SPACE_RADIUS_SCALE) / resolution.x, 0.0), depth).x;
				radiusToUse *= radiusScale;
				distanceFalloffToUse *= radiusScale;
			#endif

			#if SCENE_CLIP_BOX == 1
				vec3 worldPos = (cameraWorldMatrix * vec4(viewPos, 1.0)).xyz;
				float boxDistance = length(max(vec3(0.0), max(sceneBoxMin - worldPos, worldPos - sceneBoxMax)));
				if (boxDistance > radiusToUse) {
					discard;
					return;
				}
			#endif
			
			vec2 noiseResolution = vec2(textureSize(tNoise, 0));
			vec2 noiseUv = vUv * resolution / noiseResolution;
			vec4 noiseTexel = textureLod(tNoise, noiseUv, 0.0);
			vec3 randomVec = noiseTexel.xyz * 2.0 - 1.0;
			vec3 tangent = normalize(vec3(randomVec.xy, 0.));
			vec3 bitangent = vec3(-tangent.y, tangent.x, 0.);
			mat3 kernelMatrix = mat3(tangent, bitangent, vec3(0., 0., 1.));

			const int DIRECTIONS = SAMPLES < 30 ? 3 : 5;
			const int STEPS = (SAMPLES + DIRECTIONS - 1) / DIRECTIONS;
			float ao = 0.0;
			for (int i = 0; i < DIRECTIONS; ++i) {
				
				float angle = float(i) / float(DIRECTIONS) * PI;
				vec4 sampleDir = vec4(cos(angle), sin(angle), 0., 0.5 + 0.5 * noiseTexel.w); 
				sampleDir.xyz = normalize(kernelMatrix * sampleDir.xyz);

				vec3 viewDir = normalize(-viewPos.xyz);
				vec3 sliceBitangent = normalize(cross(sampleDir.xyz, viewDir));
				vec3 sliceTangent = cross(sliceBitangent, viewDir);
				vec3 normalInSlice = normalize(viewNormal - sliceBitangent * dot(viewNormal, sliceBitangent));
				
				vec3 tangentToNormalInSlice = cross(normalInSlice, sliceBitangent);
				vec2 cosHorizons = vec2(dot(viewDir, tangentToNormalInSlice), dot(viewDir, -tangentToNormalInSlice));
				
				for (int j = 0; j < STEPS; ++j) {
					vec3 sampleViewOffset = sampleDir.xyz * radiusToUse * sampleDir.w * pow(float(j + 1) / float(STEPS), distanceExponent);	

					vec3 sampleSceneUvDepth = getSceneUvAndDepth(viewPos + sampleViewOffset);
					vec3 sampleSceneViewPos = getViewPosition(sampleSceneUvDepth.xy, sampleSceneUvDepth.z);
					vec3 viewDelta = sampleSceneViewPos - viewPos;
					if (abs(viewDelta.z) < thickness) {
						float sampleCosHorizon = dot(viewDir, normalize(viewDelta));
						cosHorizons.x += max(0., (sampleCosHorizon - cosHorizons.x) * mix(1., 2. / float(j + 2), distanceFallOff));
					}		

					sampleSceneUvDepth = getSceneUvAndDepth(viewPos - sampleViewOffset);
					sampleSceneViewPos = getViewPosition(sampleSceneUvDepth.xy, sampleSceneUvDepth.z);
					viewDelta = sampleSceneViewPos - viewPos;
					if (abs(viewDelta.z) < thickness) {
						float sampleCosHorizon = dot(viewDir, normalize(viewDelta));
						cosHorizons.y += max(0., (sampleCosHorizon - cosHorizons.y) * mix(1., 2. / float(j + 2), distanceFallOff));
					}
				}

				vec2 sinHorizons = sqrt(1. - cosHorizons * cosHorizons);
				float nx = dot(normalInSlice, sliceTangent);
				float ny = dot(normalInSlice, viewDir);
				float nxb = 1. / 2. * (acos(cosHorizons.y) - acos(cosHorizons.x) + sinHorizons.x * cosHorizons.x - sinHorizons.y * cosHorizons.y);
				float nyb = 1. / 2. * (2. - cosHorizons.x * cosHorizons.x - cosHorizons.y * cosHorizons.y);
				float occlusion = nx * nxb + ny * nyb;
				ao += occlusion;
			}

			ao = clamp(ao / float(DIRECTIONS), 0., 1.);		
		#if SCENE_CLIP_BOX == 1
			ao = mix(ao, 1., smoothstep(0., radiusToUse, boxDistance));
		#endif
			ao = pow(ao, scale);

			gl_FragColor = FRAGMENT_OUTPUT;
		}`},xi={defines:{PERSPECTIVE_CAMERA:1},uniforms:{tDepth:{value:null},cameraNear:{value:null},cameraFar:{value:null}},vertexShader:`
		varying vec2 vUv;

		void main() {
			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
		}`,fragmentShader:`
		uniform sampler2D tDepth;
		uniform float cameraNear;
		uniform float cameraFar;
		varying vec2 vUv;

		#include <packing>

		float getLinearDepth( const in vec2 screenPosition ) {
			#if PERSPECTIVE_CAMERA == 1
				float fragCoordZ = texture2D( tDepth, screenPosition ).x;
				float viewZ = perspectiveDepthToViewZ( fragCoordZ, cameraNear, cameraFar );
				return viewZToOrthographicDepth( viewZ, cameraNear, cameraFar );
			#else
				return texture2D( tDepth, screenPosition ).x;
			#endif
		}

		void main() {
			float depth = getLinearDepth( vUv );
			gl_FragColor = vec4( vec3( 1.0 - depth ), 1.0 );

		}`},$i={uniforms:{tDiffuse:{value:null},intensity:{value:1}},vertexShader:`
		varying vec2 vUv;

		void main() {
			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
		}`,fragmentShader:`
		uniform float intensity;
		uniform sampler2D tDiffuse;
		varying vec2 vUv;

		void main() {
			vec4 texel = texture2D( tDiffuse, vUv );
			gl_FragColor = vec4(mix(vec3(1.), texel.rgb, intensity), texel.a);
		}`};function ul(y=5){const t=Math.floor(y)%2===0?Math.floor(y)+1:Math.floor(y),s=dl(t),e=s.length,i=new Uint8Array(e*4);for(let o=0;o<e;++o){const r=s[o],a=2*Math.PI*r/e,l=new U(Math.cos(a),Math.sin(a),0).normalize();i[o*4]=(l.x*.5+.5)*255,i[o*4+1]=(l.y*.5+.5)*255,i[o*4+2]=127,i[o*4+3]=255}const n=new ee(i,t,t);return n.wrapS=Lt,n.wrapT=Lt,n.needsUpdate=!0,n}function dl(y){const t=Math.floor(y)%2===0?Math.floor(y)+1:Math.floor(y),s=t*t,e=Array(s).fill(0);let i=Math.floor(t/2),n=t-1;for(let o=1;o<=s;){if(i===-1&&n===t?(n=t-2,i=0):(n===t&&(n=0),i<0&&(i=t-1)),e[i*t+n]!==0){n-=2,i++;continue}else e[i*t+n]=o++;n++,i--}return e}const wi={defines:{SAMPLES:16,SAMPLE_VECTORS:Wn(16,2,1),NORMAL_VECTOR_TYPE:1,DEPTH_VALUE_SOURCE:0},uniforms:{tDiffuse:{value:null},tNormal:{value:null},tDepth:{value:null},tNoise:{value:null},resolution:{value:new At},cameraProjectionMatrixInverse:{value:new xt},lumaPhi:{value:5},depthPhi:{value:5},normalPhi:{value:5},radius:{value:4},index:{value:0}},vertexShader:`

		varying vec2 vUv;

		void main() {
			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
		}`,fragmentShader:`

		varying vec2 vUv;

		uniform sampler2D tDiffuse;
		uniform sampler2D tNormal;
		uniform sampler2D tDepth;
		uniform sampler2D tNoise;
		uniform vec2 resolution;
		uniform mat4 cameraProjectionMatrixInverse;
		uniform float lumaPhi;
		uniform float depthPhi;
		uniform float normalPhi;
		uniform float radius;
		uniform int index;
		
		#include <common>
		#include <packing>

		#ifndef SAMPLE_LUMINANCE
		#define SAMPLE_LUMINANCE dot(vec3(0.2125, 0.7154, 0.0721), a)
		#endif

		#ifndef FRAGMENT_OUTPUT
		#define FRAGMENT_OUTPUT vec4(denoised, 1.)
		#endif

		float getLuminance(const in vec3 a) {
			return SAMPLE_LUMINANCE;
		}

		const vec3 poissonDisk[SAMPLES] = SAMPLE_VECTORS;

		vec3 getViewPosition(const in vec2 screenPosition, const in float depth) {
			vec4 clipSpacePosition = vec4(vec3(screenPosition, depth) * 2.0 - 1.0, 1.0);
			vec4 viewSpacePosition = cameraProjectionMatrixInverse * clipSpacePosition;
			return viewSpacePosition.xyz / viewSpacePosition.w;
		}
		
		float getDepth(const vec2 uv) {
		#if DEPTH_VALUE_SOURCE == 1    
			return textureLod(tDepth, uv.xy, 0.0).a;
		#else
			return textureLod(tDepth, uv.xy, 0.0).r;
		#endif
		}

		float fetchDepth(const ivec2 uv) {
			#if DEPTH_VALUE_SOURCE == 1    
				return texelFetch(tDepth, uv.xy, 0).a;
			#else
				return texelFetch(tDepth, uv.xy, 0).r;
			#endif
		}

		vec3 computeNormalFromDepth(const vec2 uv) {
			vec2 size = vec2(textureSize(tDepth, 0));
			ivec2 p = ivec2(uv * size);
			float c0 = fetchDepth(p);
			float l2 = fetchDepth(p - ivec2(2, 0));
			float l1 = fetchDepth(p - ivec2(1, 0));
			float r1 = fetchDepth(p + ivec2(1, 0));
			float r2 = fetchDepth(p + ivec2(2, 0));
			float b2 = fetchDepth(p - ivec2(0, 2));
			float b1 = fetchDepth(p - ivec2(0, 1));
			float t1 = fetchDepth(p + ivec2(0, 1));
			float t2 = fetchDepth(p + ivec2(0, 2));
			float dl = abs((2.0 * l1 - l2) - c0);
			float dr = abs((2.0 * r1 - r2) - c0);
			float db = abs((2.0 * b1 - b2) - c0);
			float dt = abs((2.0 * t1 - t2) - c0);
			vec3 ce = getViewPosition(uv, c0).xyz;
			vec3 dpdx = (dl < dr) ?  ce - getViewPosition((uv - vec2(1.0 / size.x, 0.0)), l1).xyz
									: -ce + getViewPosition((uv + vec2(1.0 / size.x, 0.0)), r1).xyz;
			vec3 dpdy = (db < dt) ?  ce - getViewPosition((uv - vec2(0.0, 1.0 / size.y)), b1).xyz
									: -ce + getViewPosition((uv + vec2(0.0, 1.0 / size.y)), t1).xyz;
			return normalize(cross(dpdx, dpdy));
		}

		vec3 getViewNormal(const vec2 uv) {
		#if NORMAL_VECTOR_TYPE == 2
			return normalize(textureLod(tNormal, uv, 0.).rgb);
		#elif NORMAL_VECTOR_TYPE == 1
			return unpackRGBToNormal(textureLod(tNormal, uv, 0.).rgb);
		#else
			return computeNormalFromDepth(uv);
		#endif
		}

		void denoiseSample(in vec3 center, in vec3 viewNormal, in vec3 viewPos, in vec2 sampleUv, inout vec3 denoised, inout float totalWeight) {
			vec4 sampleTexel = textureLod(tDiffuse, sampleUv, 0.0);
			float sampleDepth = getDepth(sampleUv);
			vec3 sampleNormal = getViewNormal(sampleUv);
			vec3 neighborColor = sampleTexel.rgb;
			vec3 viewPosSample = getViewPosition(sampleUv, sampleDepth);
			
			float normalDiff = dot(viewNormal, sampleNormal);
			float normalSimilarity = pow(max(normalDiff, 0.), normalPhi);
			float lumaDiff = abs(getLuminance(neighborColor) - getLuminance(center));
			float lumaSimilarity = max(1.0 - lumaDiff / lumaPhi, 0.0);
			float depthDiff = abs(dot(viewPos - viewPosSample, viewNormal));
			float depthSimilarity = max(1. - depthDiff / depthPhi, 0.);
			float w = lumaSimilarity * depthSimilarity * normalSimilarity;
		
			denoised += w * neighborColor;
			totalWeight += w;
		}
		
		void main() {
			float depth = getDepth(vUv.xy);	
			vec3 viewNormal = getViewNormal(vUv);	
			if (depth == 1. || dot(viewNormal, viewNormal) == 0.) {
				discard;
				return;
			}
			vec4 texel = textureLod(tDiffuse, vUv, 0.0);
			vec3 center = texel.rgb;
			vec3 viewPos = getViewPosition(vUv, depth);

			vec2 noiseResolution = vec2(textureSize(tNoise, 0));
			vec2 noiseUv = vUv * resolution / noiseResolution;
			vec4 noiseTexel = textureLod(tNoise, noiseUv, 0.0);
      		vec2 noiseVec = vec2(sin(noiseTexel[index % 4] * 2. * PI), cos(noiseTexel[index % 4] * 2. * PI));
    		mat2 rotationMatrix = mat2(noiseVec.x, -noiseVec.y, noiseVec.x, noiseVec.y);
		
			float totalWeight = 1.0;
			vec3 denoised = texel.rgb;
			for (int i = 0; i < SAMPLES; i++) {
				vec3 sampleDir = poissonDisk[i];
				vec2 offset = rotationMatrix * (sampleDir.xy * (1. + sampleDir.z * (radius - 1.)) / resolution);
				vec2 sampleUv = vUv + offset;
				denoiseSample(center, viewNormal, viewPos, sampleUv, denoised, totalWeight);
			}
		
			if (totalWeight > 0.) { 
				denoised /= totalWeight;
			}
			gl_FragColor = FRAGMENT_OUTPUT;
		}`};function Wn(y,t,s){const e=fl(y,t,s);let i="vec3[SAMPLES](";for(let n=0;n<y;n++){const o=e[n];i+=`vec3(${o.x}, ${o.y}, ${o.z})${n<y-1?",":")"}`}return i}function fl(y,t,s){const e=[];for(let i=0;i<y;i++){const n=2*Math.PI*t*i/y,o=Math.pow(i/(y-1),s);e.push(new U(Math.cos(n),Math.sin(n),o))}return e}class pl{constructor(t=Math){this.grad3=[[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]],this.grad4=[[0,1,1,1],[0,1,1,-1],[0,1,-1,1],[0,1,-1,-1],[0,-1,1,1],[0,-1,1,-1],[0,-1,-1,1],[0,-1,-1,-1],[1,0,1,1],[1,0,1,-1],[1,0,-1,1],[1,0,-1,-1],[-1,0,1,1],[-1,0,1,-1],[-1,0,-1,1],[-1,0,-1,-1],[1,1,0,1],[1,1,0,-1],[1,-1,0,1],[1,-1,0,-1],[-1,1,0,1],[-1,1,0,-1],[-1,-1,0,1],[-1,-1,0,-1],[1,1,1,0],[1,1,-1,0],[1,-1,1,0],[1,-1,-1,0],[-1,1,1,0],[-1,1,-1,0],[-1,-1,1,0],[-1,-1,-1,0]],this.p=[];for(let s=0;s<256;s++)this.p[s]=Math.floor(t.random()*256);this.perm=[];for(let s=0;s<512;s++)this.perm[s]=this.p[s&255];this.simplex=[[0,1,2,3],[0,1,3,2],[0,0,0,0],[0,2,3,1],[0,0,0,0],[0,0,0,0],[0,0,0,0],[1,2,3,0],[0,2,1,3],[0,0,0,0],[0,3,1,2],[0,3,2,1],[0,0,0,0],[0,0,0,0],[0,0,0,0],[1,3,2,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[1,2,0,3],[0,0,0,0],[1,3,0,2],[0,0,0,0],[0,0,0,0],[0,0,0,0],[2,3,0,1],[2,3,1,0],[1,0,2,3],[1,0,3,2],[0,0,0,0],[0,0,0,0],[0,0,0,0],[2,0,3,1],[0,0,0,0],[2,1,3,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[2,0,1,3],[0,0,0,0],[0,0,0,0],[0,0,0,0],[3,0,1,2],[3,0,2,1],[0,0,0,0],[3,1,2,0],[2,1,0,3],[0,0,0,0],[0,0,0,0],[0,0,0,0],[3,1,0,2],[0,0,0,0],[3,2,0,1],[3,2,1,0]]}dot(t,s,e){return t[0]*s+t[1]*e}dot3(t,s,e,i){return t[0]*s+t[1]*e+t[2]*i}dot4(t,s,e,i,n){return t[0]*s+t[1]*e+t[2]*i+t[3]*n}noise(t,s){let e,i,n;const o=.5*(Math.sqrt(3)-1),r=(t+s)*o,a=Math.floor(t+r),l=Math.floor(s+r),c=(3-Math.sqrt(3))/6,h=(a+l)*c,u=a-h,d=l-h,m=t-u,p=s-d;let f,g;m>p?(f=1,g=0):(f=0,g=1);const x=m-f+c,w=p-g+c,v=m-1+2*c,b=p-1+2*c,S=a&255,M=l&255,k=this.perm[S+this.perm[M]]%12,P=this.perm[S+f+this.perm[M+g]]%12,A=this.perm[S+1+this.perm[M+1]]%12;let z=.5-m*m-p*p;z<0?e=0:(z*=z,e=z*z*this.dot(this.grad3[k],m,p));let T=.5-x*x-w*w;T<0?i=0:(T*=T,i=T*T*this.dot(this.grad3[P],x,w));let R=.5-v*v-b*b;return R<0?n=0:(R*=R,n=R*R*this.dot(this.grad3[A],v,b)),70*(e+i+n)}noise3d(t,s,e){let i,n,o,r;const l=(t+s+e)*.3333333333333333,c=Math.floor(t+l),h=Math.floor(s+l),u=Math.floor(e+l),d=1/6,m=(c+h+u)*d,p=c-m,f=h-m,g=u-m,x=t-p,w=s-f,v=e-g;let b,S,M,k,P,A;x>=w?w>=v?(b=1,S=0,M=0,k=1,P=1,A=0):x>=v?(b=1,S=0,M=0,k=1,P=0,A=1):(b=0,S=0,M=1,k=1,P=0,A=1):w<v?(b=0,S=0,M=1,k=0,P=1,A=1):x<v?(b=0,S=1,M=0,k=0,P=1,A=1):(b=0,S=1,M=0,k=1,P=1,A=0);const z=x-b+d,T=w-S+d,R=v-M+d,C=x-k+2*d,B=w-P+2*d,D=v-A+2*d,E=x-1+3*d,F=w-1+3*d,I=v-1+3*d,_=c&255,N=h&255,Y=u&255,V=this.perm[_+this.perm[N+this.perm[Y]]]%12,H=this.perm[_+b+this.perm[N+S+this.perm[Y+M]]]%12,X=this.perm[_+k+this.perm[N+P+this.perm[Y+A]]]%12,W=this.perm[_+1+this.perm[N+1+this.perm[Y+1]]]%12;let K=.6-x*x-w*w-v*v;K<0?i=0:(K*=K,i=K*K*this.dot3(this.grad3[V],x,w,v));let Z=.6-z*z-T*T-R*R;Z<0?n=0:(Z*=Z,n=Z*Z*this.dot3(this.grad3[H],z,T,R));let q=.6-C*C-B*B-D*D;q<0?o=0:(q*=q,o=q*q*this.dot3(this.grad3[X],C,B,D));let j=.6-E*E-F*F-I*I;return j<0?r=0:(j*=j,r=j*j*this.dot3(this.grad3[W],E,F,I)),32*(i+n+o+r)}noise4d(t,s,e,i){const n=this.grad4,o=this.simplex,r=this.perm,a=(Math.sqrt(5)-1)/4,l=(5-Math.sqrt(5))/20;let c,h,u,d,m;const p=(t+s+e+i)*a,f=Math.floor(t+p),g=Math.floor(s+p),x=Math.floor(e+p),w=Math.floor(i+p),v=(f+g+x+w)*l,b=f-v,S=g-v,M=x-v,k=w-v,P=t-b,A=s-S,z=e-M,T=i-k,R=P>A?32:0,C=P>z?16:0,B=A>z?8:0,D=P>T?4:0,E=A>T?2:0,F=z>T?1:0,I=R+C+B+D+E+F,_=o[I][0]>=3?1:0,N=o[I][1]>=3?1:0,Y=o[I][2]>=3?1:0,V=o[I][3]>=3?1:0,H=o[I][0]>=2?1:0,X=o[I][1]>=2?1:0,W=o[I][2]>=2?1:0,K=o[I][3]>=2?1:0,Z=o[I][0]>=1?1:0,q=o[I][1]>=1?1:0,j=o[I][2]>=1?1:0,O=o[I][3]>=1?1:0,G=P-_+l,J=A-N+l,Q=z-Y+l,$=T-V+l,tt=P-H+2*l,st=A-X+2*l,at=z-W+2*l,nt=T-K+2*l,it=P-Z+3*l,ot=A-q+3*l,rt=z-j+3*l,dt=T-O+3*l,lt=P-1+4*l,mt=A-1+4*l,ut=z-1+4*l,ft=T-1+4*l,yt=f&255,kt=g&255,Ct=x&255,zt=w&255,Yt=r[yt+r[kt+r[Ct+r[zt]]]]%32,Kt=r[yt+_+r[kt+N+r[Ct+Y+r[zt+V]]]]%32,se=r[yt+H+r[kt+X+r[Ct+W+r[zt+K]]]]%32,ae=r[yt+Z+r[kt+q+r[Ct+j+r[zt+O]]]]%32,re=r[yt+1+r[kt+1+r[Ct+1+r[zt+1]]]]%32;let ke=.6-P*P-A*A-z*z-T*T;ke<0?c=0:(ke*=ke,c=ke*ke*this.dot4(n[Yt],P,A,z,T));let Te=.6-G*G-J*J-Q*Q-$*$;Te<0?h=0:(Te*=Te,h=Te*Te*this.dot4(n[Kt],G,J,Q,$));let $t=.6-tt*tt-st*st-at*at-nt*nt;$t<0?u=0:($t*=$t,u=$t*$t*this.dot4(n[se],tt,st,at,nt));let Ut=.6-it*it-ot*ot-rt*rt-dt*dt;Ut<0?d=0:(Ut*=Ut,d=Ut*Ut*this.dot4(n[ae],it,ot,rt,dt));let Qt=.6-lt*lt-mt*mt-ut*ut-ft*ft;return Qt<0?m=0:(Qt*=Qt,m=Qt*Qt*this.dot4(n[re],lt,mt,ut,ft)),27*(c+h+u+d+m)}}class de extends Ns{constructor(t,s,e,i,n,o,r){super(),this.width=e!==void 0?e:512,this.height=i!==void 0?i:512,this.clear=!0,this.camera=s,this.scene=t,this.output=0,this._renderGBuffer=!0,this._visibilityCache=new Map,this.blendIntensity=1,this.pdRings=2,this.pdRadiusExponent=2,this.pdSamples=16,this.gtaoNoiseTexture=ul(),this.pdNoiseTexture=this.generateNoise(),this.gtaoRenderTarget=new Ae(this.width,this.height,{type:Ge}),this.pdRenderTarget=this.gtaoRenderTarget.clone(),this.gtaoMaterial=new Et({defines:Object.assign({},vi.defines),uniforms:We.clone(vi.uniforms),vertexShader:vi.vertexShader,fragmentShader:vi.fragmentShader,blending:Le,depthTest:!1,depthWrite:!1}),this.gtaoMaterial.defines.PERSPECTIVE_CAMERA=this.camera.isPerspectiveCamera?1:0,this.gtaoMaterial.uniforms.tNoise.value=this.gtaoNoiseTexture,this.gtaoMaterial.uniforms.resolution.value.set(this.width,this.height),this.gtaoMaterial.uniforms.cameraNear.value=this.camera.near,this.gtaoMaterial.uniforms.cameraFar.value=this.camera.far,this.normalMaterial=new Ia,this.normalMaterial.blending=Le,this.pdMaterial=new Et({defines:Object.assign({},wi.defines),uniforms:We.clone(wi.uniforms),vertexShader:wi.vertexShader,fragmentShader:wi.fragmentShader,depthTest:!1,depthWrite:!1}),this.pdMaterial.uniforms.tDiffuse.value=this.gtaoRenderTarget.texture,this.pdMaterial.uniforms.tNoise.value=this.pdNoiseTexture,this.pdMaterial.uniforms.resolution.value.set(this.width,this.height),this.pdMaterial.uniforms.lumaPhi.value=10,this.pdMaterial.uniforms.depthPhi.value=2,this.pdMaterial.uniforms.normalPhi.value=3,this.pdMaterial.uniforms.radius.value=8,this.depthRenderMaterial=new Et({defines:Object.assign({},xi.defines),uniforms:We.clone(xi.uniforms),vertexShader:xi.vertexShader,fragmentShader:xi.fragmentShader,blending:Le}),this.depthRenderMaterial.uniforms.cameraNear.value=this.camera.near,this.depthRenderMaterial.uniforms.cameraFar.value=this.camera.far,this.copyMaterial=new Et({uniforms:We.clone(ai.uniforms),vertexShader:ai.vertexShader,fragmentShader:ai.fragmentShader,transparent:!0,depthTest:!1,depthWrite:!1,blendSrc:fo,blendDst:ti,blendEquation:fi,blendSrcAlpha:Bo,blendDstAlpha:ti,blendEquationAlpha:fi}),this.blendMaterial=new Et({uniforms:We.clone($i.uniforms),vertexShader:$i.vertexShader,fragmentShader:$i.fragmentShader,transparent:!0,depthTest:!1,depthWrite:!1,blending:Sn,blendSrc:fo,blendDst:ti,blendEquation:fi,blendSrcAlpha:Bo,blendDstAlpha:ti,blendEquationAlpha:fi}),this.fsQuad=new Hi(null),this.originalClearColor=new vt,this.setGBuffer(n?n.depthTexture:void 0,n?n.normalTexture:void 0),o!==void 0&&this.updateGtaoMaterial(o),r!==void 0&&this.updatePdMaterial(r)}dispose(){this.gtaoNoiseTexture.dispose(),this.pdNoiseTexture.dispose(),this.normalRenderTarget.dispose(),this.gtaoRenderTarget.dispose(),this.pdRenderTarget.dispose(),this.normalMaterial.dispose(),this.pdMaterial.dispose(),this.copyMaterial.dispose(),this.depthRenderMaterial.dispose(),this.fsQuad.dispose()}get gtaoMap(){return this.pdRenderTarget.texture}setGBuffer(t,s){t!==void 0?(this.depthTexture=t,this.normalTexture=s,this._renderGBuffer=!1):(this.depthTexture=new Di,this.depthTexture.format=_a,this.depthTexture.type=Na,this.normalRenderTarget=new Ae(this.width,this.height,{minFilter:ss,magFilter:ss,type:Ge,depthTexture:this.depthTexture}),this.normalTexture=this.normalRenderTarget.texture,this._renderGBuffer=!0);const e=this.normalTexture?1:0,i=this.depthTexture===this.normalTexture?"w":"x";this.gtaoMaterial.defines.NORMAL_VECTOR_TYPE=e,this.gtaoMaterial.defines.DEPTH_SWIZZLING=i,this.gtaoMaterial.uniforms.tNormal.value=this.normalTexture,this.gtaoMaterial.uniforms.tDepth.value=this.depthTexture,this.pdMaterial.defines.NORMAL_VECTOR_TYPE=e,this.pdMaterial.defines.DEPTH_SWIZZLING=i,this.pdMaterial.uniforms.tNormal.value=this.normalTexture,this.pdMaterial.uniforms.tDepth.value=this.depthTexture,this.depthRenderMaterial.uniforms.tDepth.value=this.normalRenderTarget.depthTexture}setSceneClipBox(t){t?(this.gtaoMaterial.needsUpdate=this.gtaoMaterial.defines.SCENE_CLIP_BOX!==1,this.gtaoMaterial.defines.SCENE_CLIP_BOX=1,this.gtaoMaterial.uniforms.sceneBoxMin.value.copy(t.min),this.gtaoMaterial.uniforms.sceneBoxMax.value.copy(t.max)):(this.gtaoMaterial.needsUpdate=this.gtaoMaterial.defines.SCENE_CLIP_BOX===0,this.gtaoMaterial.defines.SCENE_CLIP_BOX=0)}updateGtaoMaterial(t){t.radius!==void 0&&(this.gtaoMaterial.uniforms.radius.value=t.radius),t.distanceExponent!==void 0&&(this.gtaoMaterial.uniforms.distanceExponent.value=t.distanceExponent),t.thickness!==void 0&&(this.gtaoMaterial.uniforms.thickness.value=t.thickness),t.distanceFallOff!==void 0&&(this.gtaoMaterial.uniforms.distanceFallOff.value=t.distanceFallOff,this.gtaoMaterial.needsUpdate=!0),t.scale!==void 0&&(this.gtaoMaterial.uniforms.scale.value=t.scale),t.samples!==void 0&&t.samples!==this.gtaoMaterial.defines.SAMPLES&&(this.gtaoMaterial.defines.SAMPLES=t.samples,this.gtaoMaterial.needsUpdate=!0),t.screenSpaceRadius!==void 0&&(t.screenSpaceRadius?1:0)!==this.gtaoMaterial.defines.SCREEN_SPACE_RADIUS&&(this.gtaoMaterial.defines.SCREEN_SPACE_RADIUS=t.screenSpaceRadius?1:0,this.gtaoMaterial.needsUpdate=!0)}updatePdMaterial(t){let s=!1;t.lumaPhi!==void 0&&(this.pdMaterial.uniforms.lumaPhi.value=t.lumaPhi),t.depthPhi!==void 0&&(this.pdMaterial.uniforms.depthPhi.value=t.depthPhi),t.normalPhi!==void 0&&(this.pdMaterial.uniforms.normalPhi.value=t.normalPhi),t.radius!==void 0&&t.radius!==this.radius&&(this.pdMaterial.uniforms.radius.value=t.radius),t.radiusExponent!==void 0&&t.radiusExponent!==this.pdRadiusExponent&&(this.pdRadiusExponent=t.radiusExponent,s=!0),t.rings!==void 0&&t.rings!==this.pdRings&&(this.pdRings=t.rings,s=!0),t.samples!==void 0&&t.samples!==this.pdSamples&&(this.pdSamples=t.samples,s=!0),s&&(this.pdMaterial.defines.SAMPLES=this.pdSamples,this.pdMaterial.defines.SAMPLE_VECTORS=Wn(this.pdSamples,this.pdRings,this.pdRadiusExponent),this.pdMaterial.needsUpdate=!0)}render(t,s,e){switch(this._renderGBuffer&&(this.overrideVisibility(),this.renderOverride(t,this.normalMaterial,this.normalRenderTarget,7829503,1),this.restoreVisibility()),this.gtaoMaterial.uniforms.cameraNear.value=this.camera.near,this.gtaoMaterial.uniforms.cameraFar.value=this.camera.far,this.gtaoMaterial.uniforms.cameraProjectionMatrix.value.copy(this.camera.projectionMatrix),this.gtaoMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(this.camera.projectionMatrixInverse),this.gtaoMaterial.uniforms.cameraWorldMatrix.value.copy(this.camera.matrixWorld),this.renderPass(t,this.gtaoMaterial,this.gtaoRenderTarget,16777215,1),this.pdMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(this.camera.projectionMatrixInverse),this.renderPass(t,this.pdMaterial,this.pdRenderTarget,16777215,1),this.output){case de.OUTPUT.Off:break;case de.OUTPUT.Diffuse:this.copyMaterial.uniforms.tDiffuse.value=e.texture,this.copyMaterial.blending=Le,this.renderPass(t,this.copyMaterial,this.renderToScreen?null:s);break;case de.OUTPUT.AO:this.copyMaterial.uniforms.tDiffuse.value=this.gtaoRenderTarget.texture,this.copyMaterial.blending=Le,this.renderPass(t,this.copyMaterial,this.renderToScreen?null:s);break;case de.OUTPUT.Denoise:this.copyMaterial.uniforms.tDiffuse.value=this.pdRenderTarget.texture,this.copyMaterial.blending=Le,this.renderPass(t,this.copyMaterial,this.renderToScreen?null:s);break;case de.OUTPUT.Depth:this.depthRenderMaterial.uniforms.cameraNear.value=this.camera.near,this.depthRenderMaterial.uniforms.cameraFar.value=this.camera.far,this.renderPass(t,this.depthRenderMaterial,this.renderToScreen?null:s);break;case de.OUTPUT.Normal:this.copyMaterial.uniforms.tDiffuse.value=this.normalRenderTarget.texture,this.copyMaterial.blending=Le,this.renderPass(t,this.copyMaterial,this.renderToScreen?null:s);break;case de.OUTPUT.Default:this.copyMaterial.uniforms.tDiffuse.value=e.texture,this.copyMaterial.blending=Le,this.renderPass(t,this.copyMaterial,this.renderToScreen?null:s),this.blendMaterial.uniforms.intensity.value=this.blendIntensity,this.blendMaterial.uniforms.tDiffuse.value=this.pdRenderTarget.texture,this.renderPass(t,this.blendMaterial,this.renderToScreen?null:s);break;default:console.warn("THREE.GTAOPass: Unknown output type.")}}renderPass(t,s,e,i,n){t.getClearColor(this.originalClearColor);const o=t.getClearAlpha(),r=t.autoClear;t.setRenderTarget(e),t.autoClear=!1,i!=null&&(t.setClearColor(i),t.setClearAlpha(n||0),t.clear()),this.fsQuad.material=s,this.fsQuad.render(t),t.autoClear=r,t.setClearColor(this.originalClearColor),t.setClearAlpha(o)}renderOverride(t,s,e,i,n){t.getClearColor(this.originalClearColor);const o=t.getClearAlpha(),r=t.autoClear;t.setRenderTarget(e),t.autoClear=!1,i=s.clearColor||i,n=s.clearAlpha||n,i!=null&&(t.setClearColor(i),t.setClearAlpha(n||0),t.clear()),this.scene.overrideMaterial=s,t.render(this.scene,this.camera),this.scene.overrideMaterial=null,t.autoClear=r,t.setClearColor(this.originalClearColor),t.setClearAlpha(o)}setSize(t,s){this.width=t,this.height=s,this.gtaoRenderTarget.setSize(t,s),this.normalRenderTarget.setSize(t,s),this.pdRenderTarget.setSize(t,s),this.gtaoMaterial.uniforms.resolution.value.set(t,s),this.gtaoMaterial.uniforms.cameraProjectionMatrix.value.copy(this.camera.projectionMatrix),this.gtaoMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(this.camera.projectionMatrixInverse),this.pdMaterial.uniforms.resolution.value.set(t,s),this.pdMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(this.camera.projectionMatrixInverse)}overrideVisibility(){const t=this.scene,s=this._visibilityCache;t.traverse(function(e){s.set(e,e.visible),(e.isPoints||e.isLine)&&(e.visible=!1)})}restoreVisibility(){const t=this.scene,s=this._visibilityCache;t.traverse(function(e){const i=s.get(e);e.visible=i}),s.clear()}generateNoise(t=64){const s=new pl,e=t*t*4,i=new Uint8Array(e);for(let o=0;o<t;o++)for(let r=0;r<t;r++){const a=o,l=r;i[(o*t+r)*4]=(s.noise(a,l)*.5+.5)*255,i[(o*t+r)*4+1]=(s.noise(a+t,l)*.5+.5)*255,i[(o*t+r)*4+2]=(s.noise(a,l+t)*.5+.5)*255,i[(o*t+r)*4+3]=(s.noise(a+t,l+t)*.5+.5)*255}const n=new ee(i,t,t,es,kn);return n.wrapS=Lt,n.wrapT=Lt,n.needsUpdate=!0,n}}de.OUTPUT={Off:-1,Default:0,Diffuse:1,Depth:2,Normal:3,AO:4,Denoise:5};class ml extends de{constructor(t,s,e,i,n=!0){super(t,s,e,i);for(const r of[this.gtaoRenderTarget,this.pdRenderTarget])r.depthBuffer=!1,n&&(r.texture.format=Bi);this.pdMaterial.defines.SAMPLE_LUMINANCE="a.r";const o=this.blendMaterial;o.blending=Le,o.uniforms.tScene={value:null},o.fragmentShader=`
      uniform sampler2D tScene,tDiffuse;
      uniform float intensity;
      varying vec2 vUv;
      void main(){
        float ao=texture2D(tDiffuse,vUv).r;
        // A non-finite texel must not reach the HDR bloom chain.
        float safeAo=ao>=0. && ao<=1.?ao:1.;
        gl_FragColor=texture2D(tScene,vUv)*vec4(vec3(mix(1.,safeAo,intensity)),1.);
      }`}render(t,s,e,i,n){if(this.output!==de.OUTPUT.Default)return super.render(t,s,e,i,n);this.output=de.OUTPUT.Off;try{super.render(t,s,e,i,n)}finally{this.output=de.OUTPUT.Default}const o=this.blendMaterial;o.uniforms.tScene.value=e.texture,o.uniforms.tDiffuse.value=this.pdRenderTarget.texture,o.uniforms.intensity.value=this.blendIntensity,this.renderPass(t,o,this.renderToScreen?null:s)}dispose(){this.blendMaterial.dispose(),this.gtaoMaterial.dispose(),super.dispose()}}const gl={uniforms:{tDiffuse:{value:null},tPrevious:{value:null},uTemporal:{value:0},uSunScreenPos:{value:new At(.5,.7)},uSunVisible:{value:0},uSunTint:{value:new vt(16751693)},uSpeedBlur:{value:0},uDepth:{value:null},uClipToLast:{value:new xt},uToRider:{value:new xt},uShutter:{value:0},uPassing:{value:!1},uToGuest:{value:new xt},uGuestLast:{value:new xt},uGuestFlex:{value:new U},uMoving:{value:!1},uJoint:{value:new Float32Array(4*Cs.count)},uSweep:{value:new Float32Array(2*Cs.count)},uPoleNow:{value:new Float32Array(8)},uPoleLast:{value:new Float32Array(8)},uPoleScale:{value:new At},uFrame:{value:new At},uTime:{value:0},uNightFactor:{value:.35},uContrast:{value:.02},uSaturation:{value:.925},uVignette:{value:.08},uGrain:{value:.013}},vertexShader:`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,fragmentShader:`
    uniform sampler2D tDiffuse;
    uniform sampler2D tPrevious;
    uniform float uTemporal;
    uniform vec2 uSunScreenPos;
    uniform float uSunVisible;
    uniform vec3 uSunTint;
    uniform float uSpeedBlur;
    uniform sampler2D uDepth;
    uniform mat4 uClipToLast;
    uniform mat4 uToRider;
    uniform float uShutter;
    uniform bool uPassing;
    uniform mat4 uToGuest,uGuestLast;
    uniform vec3 uGuestFlex;
    uniform bool uMoving;
    uniform vec4 uJoint[${Cs.count}];
    uniform vec2 uSweep[${Cs.count}];
    uniform vec4 uPoleNow[2],uPoleLast[2];
    uniform vec2 uPoleScale;
    uniform vec2 uFrame;
    uniform float uTime;
    uniform float uNightFactor;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    // True IEEE-754 finite sanitizer: prevents NaN/Inf from turning into black boxes on Apple Metal / ANGLE GPUs
    vec3 sanitizeColor(vec3 c) {
      return vec3(
        (c.r >= 0.0 && c.r < 8.0) ? c.r : (c.r >= 8.0 ? 8.0 : 0.0),
        (c.g >= 0.0 && c.g < 8.0) ? c.g : (c.g >= 8.0 ? 8.0 : 0.0),
        (c.b >= 0.0 && c.b < 8.0) ? c.b : (c.b >= 8.0 ? 8.0 : 0.0)
      );
    }

    void main() {
      vec2 center = vec2(0.5, 0.46);
      vec2 toEdge = vUv - center;
      float distFromCenter = length(vec2(toEdge.x * 1.12, toEdge.y));

      // Camera shutter in scene-linear space. Reproject a point at its
      // recorded depth into the last view. The moving rider has a separate
      // frame of reference and must not inherit the ground's velocity.
      vec3 col=sanitizeColor(texture2D(tDiffuse,vUv).rgb);
      // Four coverage samples still leave steps along a moving, high
      // contrast seam. Integrate those edges along their screen tangent.
      // The rider must never borrow the previous pose to smooth a contour.
      const vec3 luma=vec3(.22,.7,.08);
      float level=dot(col,luma);
      vec2 slope=vec2(dFdx(level),dFdy(level));
      if(uShutter>.0001) {
        float depth=texture2D(uDepth,vUv).r;
        vec4 clip=vec4(vUv*2.-1.,depth*2.-1.,1.);
        vec4 previous=uClipToLast*clip;
        vec4 relative=uToRider*clip;
        vec2 offset=.5*(previous.xy/max(previous.w,.001)-clip.xy);
        vec3 pos=relative.xyz/max(relative.w,.000001);
        float separation=length(vec3(pos.x,pos.y-.91,pos.z));
        float follow=smoothstep(1.28,1.88,separation);
        vec2 motion=offset*uShutter*follow;
        float actor=0.;
        if(uMoving && separation<1.54){
          // Reconstruct local image velocity with a compact kernel in
          // rider space. Depth separates a crossing glove from the chest.
          // Nearly coplanar snow keeps the camera's own velocity.
          vec2 sum=vec2(0.);
          float norm=0.;
          for(int k=0;k<${Cs.count};k++){
            vec3 v=pos-uJoint[k].xyz;
            float w=max(0.,1.-dot(v,v)*5.2)*uJoint[k].w;
            w=w*w*w;
            sum+=uSweep[k]*w;
            norm+=w;
          }
          actor=smoothstep(.018,.24,norm)*smoothstep(.015,.17,pos.y);
          motion=mix(motion,sum*(uShutter/max(.0001,norm)),actor);
        }
        float pass=0.;
        if(uPassing && relative.w>.092){
          vec4 g=uToGuest*clip;
          vec3 local=g.xyz/max(.00001,g.w);
          float len=length(local.xz);
          pass=(1.-smoothstep(.62,.87,len))*smoothstep(.055,.23,local.y)
            *(1.-smoothstep(1.82,1.98,local.y));
          if(pass>.001){
            vec4 prior=uGuestLast*vec4(local+uGuestFlex*smoothstep(.22,1.52,local.y),1.);
            if(prior.w>.16){
              vec2 sweep=.5*(prior.xy/prior.w-clip.xy)*uShutter;
              motion=mix(motion,sweep,pass);
            }else pass=0.;
          }
        }
        // Camera motion supplies a second, independent subpixel sample of
        // rails, fences, treelines and window frames. Clip old samples to
        // the current neighbourhood, particularly at disocclusions. The
        // athlete moves independently of the view and never uses history.
        float edgeContrast=length(slope)/(.14+level);
        if(separation<2.8 && edgeContrast>.11){
          vec2 crossEdge=vec2(slope.y,-slope.x)/max(length(slope),.0001);
          vec2 d=crossEdge*.82/uFrame;
          vec3 sides=sanitizeColor(.5*(texture2D(tDiffuse,vUv-d).rgb+texture2D(tDiffuse,vUv+d).rgb));
          // Limit along-edge filtering at corners and thin dark markings.
          float delta=abs(dot(sides-col,luma))/(.1+level);
          float subpixel=.43*smoothstep(.11,.39,edgeContrast)*(1.-smoothstep(.29,.98,delta));
          col=mix(col,sides,subpixel*(1.-smoothstep(1.8,2.8,separation)));
        }
        vec2 lastUV=vUv+offset;
        float travel=length(offset*uFrame);
        if(uTemporal>.0 && pass<.05 && separation>3.1 && previous.w>0. && travel<24. &&
           all(greaterThan(lastUV,vec2(0.))) && all(lessThan(lastUV,vec2(1.)))){
          vec2 d=.79/uFrame;
          vec3 a=texture2D(tDiffuse,vUv+vec2(d.x,0.)).rgb;
          vec3 b=texture2D(tDiffuse,vUv-vec2(d.x,0.)).rgb;
          vec3 c=texture2D(tDiffuse,vUv+vec2(0.,d.y)).rgb;
          vec3 e=texture2D(tDiffuse,vUv-vec2(0.,d.y)).rgb;
          vec3 lo=min(min(a,b),min(c,e)), hi=max(max(a,b),max(c,e));
          vec3 former=sanitizeColor(texture2D(tPrevious,lastUV).rgb);
          vec3 safe=clamp(former,min(lo,col),max(hi,col));
          float miss=length(former-safe)/(.14+length(col));
          float match=(1.-smoothstep(.035,.29,miss))*(1.-smoothstep(9.,24.,travel));
          float distanceGate=smoothstep(3.1,7.,separation);
          // Both sides of a thin metal edge have the same contrast sign.
          // Reuse the clamp neighbourhood to give the line fractional
          // coverage, leaving single steps such as wall boundaries alone.
          vec2 pair=vec2(dot(a-col,luma)*dot(b-col,luma),dot(c-col,luma)*dot(e-col,luma));
          float crossing=smoothstep(.013,.175,max(pair.x,pair.y)/((.14+level)*(.14+level)));
          float moving=distanceGate*smoothstep(.04,.48,travel);
          float amount=(.43+.19*crossing)*match*moving;
          // Recover low-contrast terrain detail lost in reconstruction.
          // Never enhance thin silhouettes, highlights or disocclusions.
          vec3 detail=col-.25*(a+b+c+e);
          float range=dot(hi-lo,luma)/(.17+level);
          float textureGain=.52*smoothstep(125.,540.,separation)*
            (1.-smoothstep(.14,.47,range))*smoothstep(.012,.051,range);
          vec3 line=pair.x>pair.y?.5*(a+b):.5*(c+e);
          vec3 covered=mix(col,line,.22*crossing*moving);
          col=sanitizeColor(mix(covered,safe,amount)+clamp(detail,-.05,.05)*textureGain*(1.-crossing));
        }
        // The tip moves much faster than the hand in a pole plant. Use
        // the projected rigid segment to recover its own velocity, even
        // when the shaft is thinner than the half-resolution depth sample.
        float poleWeight=0.;
        if(uPoleScale.x+uPoleScale.y>0.){
          vec2 screen=vUv*uFrame;
          for(int j=0;j<2;j++){
            float scale=uPoleScale[j];
            if(scale<=0.)continue;
            vec4 line=uPoleNow[j];
            vec2 delta=line.zw-line.xy;
            float t=clamp(dot(screen-line.xy,delta)/max(.01,dot(delta,delta)),0.,1.);
            vec2 onLine=line.xy+t*delta;
            float width=1.+scale*(.009+.024*(1.-smoothstep(.012,.063,abs(t-.881))));
            float d=distance(onLine,screen);
            if(d<width+5.){
              vec2 sweep=(mix(uPoleLast[j].xy,uPoleLast[j].zw,t)-onLine)*uShutter;
              float radius=width+min(4.8,length(sweep)*.45);
              float strength=smoothstep(.026,.132,t)*(1.-smoothstep(width*.43,radius+1.,d));
              if(strength>poleWeight){
                motion=mix(motion,sweep/uFrame,strength);
                poleWeight=strength;
              }
            }
          }
        }
        float span=length(motion*uFrame);
        if(span>.4 && span<70.) {
          // Short exposures keep distant piste signs and fast turns readable.
          motion*=min(1.,(4.4+2.4*uSpeedBlur+3.3*poleWeight+5.8*pass)/span);
          vec3 acc=col;
          float weight=1.;
          for(int i=-2;i<=2;i++){
            if(i==0)continue;
            vec2 at=clamp(vUv+float(i)*.25*motion,.0001,.9999);
            float z=texture2D(uDepth,at).r;
            float relativeDepth=(z-depth)/max(1.-depth,.0003);
            float confidence=1.-smoothstep(.07,.42,abs(relativeDepth));
            // A thin moving foreground edge exposes its background
            // during the shutter. Retain that light at the sky end of
            // a fence post as well as at its snow end. Avoid importing
            // foreground colour into the background across a silhouette.
            float reveal=smoothstep(3.,6.,separation)*smoothstep(.1,.53,relativeDepth);
            confidence=max(confidence,.63*reveal);
            confidence=max(confidence,max(.58*actor,.87*pass)*smoothstep(.1,.41,relativeDepth));
            confidence=mix(confidence,1.,poleWeight);
            acc+=sanitizeColor(texture2D(tDiffuse,at).rgb)*confidence;
            weight+=confidence;
          }
          col=mix(col,acc/weight,smoothstep(.4,1.2,span));
        }
      }

      // Resolve exposure and output space in the final pass. Velocity samples
      // are averaged in scene-linear light, before the camera response curve.
      gl_FragColor = vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      col = gl_FragColor.rgb;

      // 2. Cinema Golden Sunset Anamorphic Streak & Warm Solar Halo (rich sunset glow without washing out snow contours!)
      if (uSunVisible > 0.01) {
        vec2 dSun = vUv - uSunScreenPos;
        vec2 dAspect = vec2(dSun.x * 1.65, dSun.y);
        float rSun = length(dAspect);
        float halo = exp(-rSun * 3.8) * 0.115 + exp(-rSun * 14.0) * 0.085;
        float anamorphic = exp(-abs(dSun.y) * 30.0) * exp(-abs(dSun.x) * 2.5) * 0.095;
        col += uSunTint * (halo + anamorphic) * uSunVisible;
      }

      // 3. Gentle toe-safe filmic grading (even softer at dusk/sunset so shadows stay luminous & breathable!)
      vec3 sCurve = smoothstep(vec3(0.0), vec3(1.0), col);
      float effContrast = clamp(uContrast * (1.0 - uNightFactor * 0.45), 0.0, 0.5);
      vec3 graded = mix(col, sCurve, effContrast);
      // Soft highlight roll-off so sunlit snow retains corduroy micro-shading
      graded = mix(graded, graded / (1.0 + max(graded - 0.86, 0.0) * 0.55), step(0.86, graded));
      graded = clamp(graded, 0.0, 1.0);
      float gLuma = dot(graded, vec3(0.2126, 0.7152, 0.0722));
      graded = mix(vec3(gLuma), graded, uSaturation);
      // Subtle cool alpine shadow tint vs warm sunlit peak highlight tint
      vec3 shadowTint = mix(vec3(0.97, 0.99, 1.02), vec3(0.95, 0.97, 1.03), uNightFactor);
      vec3 highTint = mix(vec3(1.02, 1.00, 0.98), vec3(0.99, 1.00, 1.02), uNightFactor);
      graded *= mix(shadowTint, highTint, smoothstep(0.18, 0.78, gLuma));

      // 4. Subtle Cinema Optical Vignette & Micro Film Grain (anti-banding)
      float vig = 1.0 - smoothstep(0.55, 1.18, distFromCenter) * (uVignette + uSpeedBlur * 0.12);
      graded *= vig;
      float grain = (hash12(vUv * 1200.0 + fract(uTime)) - 0.5) * uGrain;
      graded += grain;

      gl_FragColor = vec4(max(vec3(0.0), graded), 1.0);
    }
  `};class vl{constructor(t,s,e,i,n,o=!1){if(this.renderer=t,this.scene=s,this.camera=e,this.bypass=o,this.width=i,this.height=n,o)return;const r=t.capabilities.isWebGL2;this.renderTarget=new Ae(i,n,{type:Ge,samples:r?4:0}),this.composer=new ll(t,this.renderTarget),this.composer.renderTarget1.samples=0,this.composer.renderTarget1.depthBuffer=!1,this.composer.addPass(new cl(s,e)),this.gtaoPass=new ml(s,e,i,n,t.extensions.has("EXT_color_buffer_float"));const a=new Di(i,n,xn);this.composer.renderTarget2.depthTexture=a,this.gtaoPass.setGBuffer(a),this.gtaoPass.updateGtaoMaterial({radius:1.5,distanceExponent:1.7,thickness:1,scale:.9,samples:12,distanceFallOff:1,screenSpaceRadius:!1}),this.gtaoPass.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:6,radiusExponent:1.5,rings:2,samples:12}),this.gtaoPass.blendIntensity=.24,this.composer.addPass(this.gtaoPass),this.applyAoSize(),this.bloomPass=new _s(new At(Math.max(256,Math.floor(i*.5)),Math.max(256,Math.floor(n*.5))),.16,.45,.94);const l=this.bloomPass;for(const h of[l.renderTargetBright,...l.renderTargetsHorizontal,...l.renderTargetsVertical])h.depthBuffer=!1;const c=this.bloomPass.materialHighPassFilter;c?.fragmentShader?.includes("vec4 texel = texture2D( tDiffuse, vUv );")&&(c.fragmentShader=c.fragmentShader.replace("vec4 texel = texture2D( tDiffuse, vUv );",`vec4 texel = texture2D( tDiffuse, vUv );
        texel.rgb = vec3(
          (texel.r >= 0.0 && texel.r < 32.0) ? texel.r : (texel.r >= 32.0 ? 32.0 : 0.0),
          (texel.g >= 0.0 && texel.g < 32.0) ? texel.g : (texel.g >= 32.0 ? 32.0 : 0.0),
          (texel.b >= 0.0 && texel.b < 32.0) ? texel.b : (texel.b >= 32.0 ? 32.0 : 0.0)
        );`),c.needsUpdate=!0),this.composer.addPass(this.bloomPass),this.bloomPass.setSize(Math.max(256,i>>1),Math.max(256,n>>1)),this.cinemaPass=new On(gl),this.composer.addPass(this.cinemaPass)}composer=null;bloomPass=null;cinemaPass=null;gtaoPass=null;renderTarget=null;previous=null;canReuse=!1;tmpVec=new U;bypass;riderShadow;panes;reusePanes=!1;width=1;height=1;aoScale=.5;pixelRatio=0;exposure=new Cs;passing=new il;poleProjection=new xt;polePoint=new me;priorPoleMask=0;lastTime=-1;lastPosition=new U;lastRotation=new Gt;lastProjection=new xt;lastFov=0;invViewProjection=new xt;applyAoSize(){if(!this.gtaoPass)return;const t=this.renderer.getPixelRatio();this.gtaoPass.setSize(Math.max(64,Math.floor(this.width*t*this.aoScale)),Math.max(64,Math.floor(this.height*t*this.aoScale)))}setAmbientOcclusion(t,s=.24,e=.5){this.gtaoPass&&(this.gtaoPass.enabled!==t&&(this.canReuse=!1),!t&&this.previous&&(this.previous.dispose(),this.previous=null,this.cinemaPass.uniforms.tPrevious.value=null),this.gtaoPass.enabled=t,this.gtaoPass.blendIntensity=s,e!==this.aoScale&&(this.aoScale=e,this.applyAoSize()))}setSize(t,s){if(this.width===t&&this.height===s&&this.pixelRatio===this.renderer.getPixelRatio()||(this.width=t,this.height=s,this.bypass||!this.composer||!this.bloomPass))return;const e=this.renderer.getPixelRatio();this.pixelRatio!==e&&(this.composer.setPixelRatio(e),this.pixelRatio=e),this.composer.setSize(t,s),this.canReuse=!1,this.previous?.dispose(),this.previous=null,this.bloomPass.setSize(Math.max(256,Math.floor(t*.5)),Math.max(256,Math.floor(s*.5))),this.applyAoSize()}configureMood(t,s,e,i){this.bypass||!this.bloomPass||!this.cinemaPass||(this.bloomPass.strength=t,this.bloomPass.threshold=s,this.cinemaPass.uniforms.uSunTint.value.copy(e),this.cinemaPass.uniforms.uNightFactor.value=i)}setGrading(t){if(!this.cinemaPass)return;const s=this.cinemaPass.uniforms;t.contrast!==void 0&&(s.uContrast.value=t.contrast),t.saturation!==void 0&&(s.uSaturation.value=t.saturation),t.vignette!==void 0&&(s.uVignette.value=t.vignette),t.grain!==void 0&&(s.uGrain.value=t.grain)}update(t,s,e,i,n,o,r,a,l){if(this.bypass||!this.cinemaPass)return;const c=this.cinemaPass.uniforms;c.uTime.value=o;const h=o-this.lastTime,u=h>0&&h<.08&&this.lastPosition.distanceToSquared(t.position)<16&&this.lastRotation.angleTo(t.quaternion)<.12&&Math.abs(t.fov-this.lastFov)<3;this.reusePanes=u||h===0&&this.lastPosition.distanceToSquared(t.position)<.01&&this.lastRotation.angleTo(t.quaternion)<.01&&t.fov===this.lastFov,c.uShutter.value=u&&r&&this.gtaoPass?.enabled?Math.min(.44,(1/200+e*.003)/h):0,c.uDepth.value=this.gtaoPass?.depthTexture??null,this.renderer.getDrawingBufferSize(c.uFrame.value),r&&c.uShutter.value>0&&(this.invViewProjection.multiplyMatrices(t.matrixWorld,t.projectionMatrixInverse),c.uClipToLast.value.multiplyMatrices(this.lastProjection,this.invViewProjection),c.uToRider.value.makeTranslation(-r.x,-r.y,-r.z).multiply(this.invViewProjection)),c.uPassing.value=this.passing.project(c.uShutter.value>0?l:void 0,this.invViewProjection,this.lastProjection,c.uToGuest.value,c.uGuestLast.value,c.uGuestFlex.value),this.lastTime=o,this.lastFov=t.fov,this.lastPosition.copy(t.position),this.lastRotation.copy(t.quaternion),this.lastProjection.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse);const d=c.uPoleScale.value;d.set(0,0);let m=0;if(c.uMoving.value=this.exposure.project(a,r,this.lastProjection,c.uFrame.value,c.uShutter.value,c.uJoint.value,c.uSweep.value),a?.poleL&&c.uShutter.value>0){const v=c.uFrame.value,b=c.uPoleLast.value,S=c.uPoleNow.value;b.set(S);for(let M=0;M<2;M++){const k=M?a.poleR:a.poleL;if(!k?.visible)continue;this.poleProjection.multiplyMatrices(this.lastProjection,k.matrixWorld);const P=this.polePoint.set(0,0,0,1).applyMatrix4(this.poleProjection);if(P.w<.21||P.w>16)continue;const A=4*M;S[A]=(.5+.5*P.x/P.w)*v.x,S[A+1]=(.5+.5*P.y/P.w)*v.y,P.set(0,-1.18,0,1).applyMatrix4(this.poleProjection),!(P.w<.21)&&(S[A+2]=(.5+.5*P.x/P.w)*v.x,S[A+3]=(.5+.5*P.y/P.w)*v.y,m|=1<<M,this.priorPoleMask&1<<M&&d.setComponent(M,.5*v.y*t.projectionMatrix.elements[5]/P.w))}}this.priorPoleMask=m;const f=this.tmpVec.set(0,0,-1).applyQuaternion(t.quaternion).dot(s);if(f>.15&&e<.85){this.tmpVec.copy(t.position).addScaledVector(s,1e4),this.tmpVec.project(t);const v=this.tmpVec.x*.5+.5,b=this.tmpVec.y*.5+.5;this.cinemaPass.uniforms.uSunScreenPos.value.set(v,b);const S=1-L.smoothstep(Math.hypot(v-.5,b-.5),.45,1.15);this.cinemaPass.uniforms.uSunVisible.value=L.smoothstep(f,.15,.72)*S*(1-e*.75)}else this.cinemaPass.uniforms.uSunVisible.value=0;const g=L.clamp((i-42)/52,0,1),x=g*g*(3-2*g),w=Math.min(1.12,x*.94+(n&&i>55?.18:0));this.cinemaPass.uniforms.uSpeedBlur.value=L.lerp(this.cinemaPass.uniforms.uSpeedBlur.value,w,.14)}render(){if(this.bypass||!this.composer){this.renderer.render(this.scene,this.camera);return}this.riderShadow?.render(this.renderer,this.camera,!!this.gtaoPass?.enabled);const t=this.composer.renderTarget1,s=this.cinemaPass.uniforms,e=!!this.gtaoPass?.enabled&&t.width*t.height<=32e5;s.uTemporal.value=e&&this.canReuse&&this.previous?1:0,s.tPrevious.value=s.uTemporal.value?this.previous.texture:null,this.panes&&(this.panes.previous.value=s.tPrevious.value,this.panes.valid.value=this.reusePanes?s.uTemporal.value:0),this.composer.readBuffer=this.composer.renderTarget2,this.composer.writeBuffer=t,this.composer.render(),this.panes?.viewProjection.value.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse),e&&(this.composer.renderTarget1=this.previous??t.clone(),this.previous=t),this.canReuse=e}dispose(){for(const t of this.composer?.passes??[])t.dispose();this.riderShadow?.dispose(),this.previous?.dispose(),this.composer?.dispose()}}function pe(y,t=!1){const s=y[0].index!==null,e=new Set(Object.keys(y[0].attributes)),i=new Set(Object.keys(y[0].morphAttributes)),n={},o={},r=y[0].morphTargetsRelative,a=new St;let l=0;for(let c=0;c<y.length;++c){const h=y[c];let u=0;if(s!==(h.index!==null))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+c+". All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them."),null;for(const d in h.attributes){if(!e.has(d))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+c+'. All geometries must have compatible attributes; make sure "'+d+'" attribute exists among all geometries, or in none of them.'),null;n[d]===void 0&&(n[d]=[]),n[d].push(h.attributes[d]),u++}if(u!==e.size)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+c+". Make sure all geometries have the same number of attributes."),null;if(r!==h.morphTargetsRelative)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+c+". .morphTargetsRelative must be consistent throughout all geometries."),null;for(const d in h.morphAttributes){if(!i.has(d))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+c+".  .morphAttributes must be consistent throughout all geometries."),null;o[d]===void 0&&(o[d]=[]),o[d].push(h.morphAttributes[d])}if(t){let d;if(s)d=h.index.count;else if(h.attributes.position!==void 0)d=h.attributes.position.count;else return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+c+". The geometry must have either an index or a position attribute"),null;a.addGroup(l,d,c),l+=d}}if(s){let c=0;const h=[];for(let u=0;u<y.length;++u){const d=y[u].index;for(let m=0;m<d.count;++m)h.push(d.getX(m)+c);c+=y[u].attributes.position.count}a.setIndex(h)}for(const c in n){const h=Vo(n[c]);if(!h)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the "+c+" attribute."),null;a.setAttribute(c,h)}for(const c in o){const h=o[c][0].length;if(h===0)break;a.morphAttributes=a.morphAttributes||{},a.morphAttributes[c]=[];for(let u=0;u<h;++u){const d=[];for(let p=0;p<o[c].length;++p)d.push(o[c][p][u]);const m=Vo(d);if(!m)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the "+c+" morphAttribute."),null;a.morphAttributes[c].push(m)}}return a}function Vo(y){let t,s,e,i=-1,n=0;for(let l=0;l<y.length;++l){const c=y[l];if(t===void 0&&(t=c.array.constructor),t!==c.array.constructor)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes."),null;if(s===void 0&&(s=c.itemSize),s!==c.itemSize)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes."),null;if(e===void 0&&(e=c.normalized),e!==c.normalized)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes."),null;if(i===-1&&(i=c.gpuType),i!==c.gpuType)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.gpuType must be consistent across matching attributes."),null;n+=c.count*s}const o=new t(n),r=new wt(o,s,e);let a=0;for(let l=0;l<y.length;++l){const c=y[l];if(c.isInterleavedBufferAttribute){const h=a/s;for(let u=0,d=c.count;u<d;u++)for(let m=0;m<s;m++){const p=c.getComponent(u,m);r.setComponent(u+h,m,p)}}else o.set(c.array,a);a+=c.count*s}return i!==void 0&&(r.gpuType=i),r}function Yo(y,t){if(t===Ua)return console.warn("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles."),y;if(t===po||t===Tn){let s=y.getIndex();if(s===null){const o=[],r=y.getAttribute("position");if(r!==void 0){for(let a=0;a<r.count;a++)o.push(a);y.setIndex(o),s=y.getIndex()}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible."),y}const e=s.count-2,i=[];if(t===po)for(let o=1;o<=e;o++)i.push(s.getX(0)),i.push(s.getX(o)),i.push(s.getX(o+1));else for(let o=0;o<e;o++)o%2===0?(i.push(s.getX(o)),i.push(s.getX(o+1)),i.push(s.getX(o+2))):(i.push(s.getX(o+2)),i.push(s.getX(o+1)),i.push(s.getX(o)));i.length/3!==e&&console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles.");const n=y.clone();return n.setIndex(i),n.clearGroups(),n}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:",t),y}const Gn=.416;function xl(){const y=[[.379,-.21],[Gn,.46],[.399,.75],[.414,1.42],[.396,1.81],[.391,1.99],[.344,2.048],[.189,2.053]],t=10,s=new zn([...y,[.106,14.5]].map(([a,l])=>new At(a,l)),t),e=s.attributes.position;for(let a=0;a<e.count;a++){const l=e.getX(a),c=e.getZ(a),h=e.getY(a);h>1.86&&h<2.05&&e.setY(a,h+.011*Math.sin(l*18+c*8)-.009)}s.computeVertexNormals();const i=s.attributes.normal,n=new U,o=n.clone();for(let a=0;a<=t;a++)for(let l=7;l<=8;l++){const c=a*9+l;n.set(e.getX(c),.0012,e.getZ(c)).normalize(),i.setXYZ(c,n.x,n.y,n.z)}for(let a=0;a<7;a++){const l=a+9*t;n.fromBufferAttribute(i,a).add(o.fromBufferAttribute(i,l)).normalize();for(const c of[a,l])i.setXYZ(c,n.x,n.y,n.z)}const r=new ht({roughness:.52,metalness:.67});return r.name="FloodlightPadding",r.onBeforeCompile=a=>{const l=`varying vec4 vPad;
`;a.vertexShader=l+a.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      vPad=vec4(position,fract(dot(instanceMatrix[3].xz,vec2(.313,.476))));
    `),a.fragmentShader=l+a.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        float h=vPad.y;
        vec2 panel=vPad.xz;
        float pad=1.-step(2.052,h);
        vec3 cover=mix(vec3(.61,.057,.012),vec3(.84,.121,.029),vPad.w);
        float band=min(abs(h-.748),abs(h-1.804));
        float aa=max(.002,fwidth(h));
        float tie=1.-smoothstep(.028,.029+aa,band);
        float reflector=1.-smoothstep(.027,.03+aa,abs(h-1.624));
        // Full-height overlap seam faces away from the piste.
        float edge=(1.-smoothstep(.004,.012+aa,abs(panel.x-.011)))*step(panel.y,0.);
        float fold=sin(27.*panel.x+panel.y*14.+h*6.+sin(9.*h+vPad.w));
        cover*=1.-.39*edge-.13*fold*(1.-smoothstep(.006,.32,band));
        cover=mix(cover,vec3(.55,.57,.53),.87*reflector);
        cover=mix(cover,vec3(.023,.026,.036),.94*tie);
        float snow=smoothstep(2.009,2.044,h+.014*fold);
        cover=mix(cover,vec3(.67,.74,.83),snow*.91);
        cover*=mix(.47,1.,smoothstep(.22,.61,h));
        vec3 steel=mix(vec3(.047,.062,.079),vec3(.149,.169,.18),.2+.51*vPad.w);
        diffuseColor.rgb=mix(steel,cover,pad);
      `).replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
 roughnessFactor+=.24*pad;`).replace("#include <metalnessmap_fragment>",`#include <metalnessmap_fragment>
 metalnessFactor*=1.-pad;`)},{geometry:s,material:r}}class wl{constructor(t,s,e,i,n,o,r){this.poles=s,this.heads=e;const a=new zn([[.397,-.21],[.407,1.99],[.189,2.053],[.106,14.5]].map(([c,h])=>new At(c,h)),6),l=pe([new ct(2.25,.117,.158).translate(0,-.34,0),...[-1,1].map(c=>new ct(1.026,.632,.53).translate(.52*c,0,-.017))]);this.detailed=new Uint8Array(s.length),this.banks=[[a,l],[i,o]].map(c=>c.map((h,u)=>{const d=new Xt(h,u?r:n,s.length);return d.frustumCulled=!1,d.castShadow=!0,d.instanceMatrix.setUsage(Vt),t.add(d),d}))}guard=new Ui;guardScale=0;sphere=new Ii(new U,8.1);detailed;banks;update(t,s,e){const i=Math.max(107,.151*e);if(!this.guard.changed(t,s,Math.abs(i-this.guardScale)>i*.075))return;this.guardScale=i;let n=0,o=0;const r=this.sphere;r.radius=8.1+85;for(let a=0;a<this.poles.length;a++){if(r.center.setFromMatrixPosition(this.poles[a]).y+=7.2,!this.guard.intersectsSphere(r))continue;const l=i*(this.detailed[a]?1.17:1)+21,c=this.detailed[a]=r.center.distanceToSquared(s)<l*l?1:0,h=this.banks[c],u=c?o++:n++;h[0].setMatrixAt(u,this.poles[a]),h[1].setMatrixAt(u,this.heads[a])}for(let a=0;a<2;a++)for(const l of this.banks[a])l.count=a?o:n,l.visible=l.count>0,l.visible&&(l.instanceMatrix.clearUpdateRanges(),l.instanceMatrix.addUpdateRange(0,l.count*16),l.instanceMatrix.needsUpdate=!0)}}const yi=96,De=28,Ts=De*2+4;class yl{constructor(t,s){this.terrain=t,this.poles=s;const e=new St,i=[];for(let o=0;o<yi;o++){for(let a=0;a<De-1;a++){const l=o*Ts+a*2;i.push(l,l+1,l+2,l+2,l+1,l+3)}const r=o*Ts+2*De;i.push(r,r+1,r+2,r+2,r+1,r+3)}e.setAttribute("position",this.pos.setUsage(Vt)),e.setAttribute("uv",this.uv.setUsage(Vt)),e.setIndex(i);const n=new Et({transparent:!0,side:It,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-1,uniforms:{uMap:{value:new xt},uBounds:Ft.uTlBounds,uSun:Ft.uTlSunVis,uFade:{value:0}},vertexShader:`
        uniform mat4 uMap;
        uniform vec4 uBounds;
        varying vec2 vLight, vMast, vLand;
        varying float vDistance;
        void main(){
          vLight=(uMap*vec4(position,1.)).xy*2.-1.;
          vLand=(position.xz-uBounds.xy)/uBounds.zw;
          vMast=uv;
          vDistance=distance(position,cameraPosition);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,fragmentShader:`
        uniform sampler2D uSun;
        uniform float uFade;
        varying vec2 vLight, vMast, vLand;
        varying float vDistance;
        void main(){
          vec2 border=abs(vLight);
          float outside=smoothstep(.78,.99,max(border.x,border.y));
          float rim=1.-smoothstep(.16,.98,abs(vMast.x));
          float distanceFade=1.-smoothstep(126.,225.,vDistance);
          float mask=rim*outside*distanceFade*texture2D(uSun,vLand).r;
          // Short-range sky occlusion remains even behind a convex
          // shoulder, where the long projected shadow is out of view.
          float contact=1.-smoothstep(.33,.92,length(vMast+vec2(0.,2.)));
          float alpha=vMast.y<0.?contact*.36*distanceFade:mask*vMast.y;
          gl_FragColor=vec4(.066,.103,.17,alpha*uFade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`});n.forceSinglePass=!0,this.mesh=new et(e,n),this.mesh.frustumCulled=!1,this.mesh.userData.noAO=!0,this.mesh.visible=!1}mesh;last=new U(1e8,0,0);dir=new U;pos=new wt(new Float32Array(3*yi*Ts),3);uv=new wt(new Float32Array(2*yi*Ts),2);focus(t,s,e,i){const{mesh:n}=this;if(i>.83||s.y<.053){n.visible=!1;return}if(n.material.uniforms.uMap.value=e,n.material.uniforms.uFade.value=1-i,n.visible=!0,this.last.distanceToSquared(t)<36**2&&this.dir.distanceToSquared(s)<1e-7)return;this.dir.copy(s),this.last.copy(t);const o=1/Math.max(.001,Math.hypot(s.x,s.z)),r=-s.x*o,a=-s.z*o,l=s.y*o,c=(u,d)=>this.terrain.getBaseHeight(u,d);let h=0;for(let u=0;u<this.poles.length&&h<yi;u+=3){const d=this.poles[u],m=this.poles[u+1],p=this.poles[u+2];if((d-t.x)**2+(p-t.z)**2>335**2)continue;let f=0;for(;f<74&&m-f*l>c(d+r*f,p+a*f);)f+=2;let g=Math.max(0,f-2),x=f;for(let v=0;v<7;v++){const b=(g+x)*.5;m-b*l>c(d+r*b,p+a*b)?g=b:x=b}const w=f<74;for(let v=0;v<De;v++){const b=v>=De-4,S=b?x+[-.37,-.26,.35,.67][v-De+4]:(x-.55)*v/(De-5),M=S/Math.max(x,1),k=1-L.smoothstep(S*l,1.18,2.14),P=b&&w?1.05:.28+.18*M+.29*k,A=(b&&w?.53:.58-.32*M)*(v===De-1?0:1),z=h*Ts+2*v;for(let T=0;T<2;T++){const R=T*2-1,C=d+r*S-R*a*P,B=p+a*S+R*r*P;this.pos.setXYZ(z+T,C,c(C,B)+.033,B),this.uv.setXY(z+T,R,A)}}for(let v=0;v<4;v++){const b=v&1?1:-1,S=v&2?1:-1,M=h*Ts+2*De+v,k=d+b*.97,P=p+S*.97;this.pos.setXYZ(M,k,c(k,P)+.033,P),this.uv.setXY(M,b,S-2)}h++}n.geometry.setDrawRange(0,h*De*6),this.pos.needsUpdate=this.uv.needsUpdate=!0}}function bl(y=!1){let t=18527;const s=()=>((t=Math.imul(t,1664525)+1013904223)>>>0)/4294967296,e=document.createElement("canvas");e.width=1024,e.height=384;const i=e.getContext("2d");i.lineCap="round",i.scale(.5,1);const n=[],o=[],r=[],a=new U,l=a.clone(),c=a.clone(),h=a.clone(),u=new vt(4800058),d=new vt(12174800);function m(b,S,M,k){a.subVectors(S,b).normalize(),l.set(1,0,0).cross(a).normalize(),c.crossVectors(a,l);const P=n.length/3,A=M>.086?7:4;for(let z=0;z<A;z++){const T=z*2*Math.PI/A,R=Math.cos(T),C=Math.sin(T),B=L.smoothstep(R*l.y+C*c.y,.28,.76)*(.41+s()*.52),D=u.clone().lerp(d,B).multiplyScalar(.79+s()*.47);for(const[I,_]of[[b,M],[S,k]])h.copy(I).addScaledVector(l,_*R).addScaledVector(c,_*C),n.push(h.x,h.y,h.z),o.push(D.r,D.g,D.b);const E=P+2*z,F=P+2*((z+1)%A);r.push(E,F,E+1,F,F+1,E+1)}for(let z=0;z<4;z++){const T=z*.85+.26,R=32*Math.cos(T),C=32*Math.sin(T),B=z*256+128+b.x*R+b.z*C,D=383-b.y*32,E=z*256+128+S.x*R+S.z*C,F=383-S.y*32;if(i.strokeStyle=M>.055?"#4a413c":"#72655b",i.lineWidth=1.28+33*(M+k),i.beginPath(),i.moveTo(B,D),i.lineTo(E,F),i.stroke(),M<.026){i.lineWidth=.94;for(let I=0;I<4;I++)i.beginPath(),i.moveTo(E,F),i.lineTo(E+(s()-.5)*17,F-s()*13),i.stroke()}}}const p=new U;for(let b=0;b<11;b++){const S=b/11,M=p.clone().add(new U(.088*Math.sin(b*.79),.941,(s()-.5)*.21));if(m(p,M,.202-.169*S,.188-.169*S),b>1)for(let k=0;k<2;k++){const P=b*2.36+3.25*k+s()*.53,A=.87+.87*s(),z=(1.56+s()*.87)*(1-.76*S),T=p.clone().lerp(M,k*.51),R=T.clone().add(new U(z*Math.cos(P),A,z*Math.sin(P)));m(T,R,.095-.067*S,.042-.026*S);for(let C=0;C<6;C++){const B=P+(C%2?1:-1)*(.46+s()*.92),D=.29+s()*.68,E=T.clone().lerp(R,.33+C*.134),F=E.clone().add(new U(D*Math.cos(B),(.28+.91*s())*(1-.5*S),D*Math.sin(B)));m(E,F,.033,.011);for(let I=0;I<3;I++){const _=E.clone().lerp(F,.43+.28*I),N=_.clone().add(new U(.43*(s()-.5),.13+.37*s(),.53*(s()-.5)));m(_,N,.014,.004)}}}p.copy(M)}for(const b of[1,3]){let S=function(M,k,P,A,z,T){const R=M+Math.sin(P)*A,C=k-Math.cos(P)*A;if(i.beginPath(),i.strokeStyle=T>3?"#645144":"#836e63",i.moveTo(M,k),i.lineTo(R,C),i.lineWidth=z,i.stroke(),!T)return;const B=(s()-.5)*.53;S(R,C,.82*P+B,A*(.65+s()*.29),Math.max(.93,z*.77),T-1),S(R,C,.71*P+B+(B<0?.58:-.58),A*(.49+s()*.33),Math.max(.97,z*.62),T-1)};i.save(),i.translate(128+256*b,383),i.beginPath(),i.rect(-126,-380,252,380),i.clip();for(const M of[-1,1])for(let k=0;k<=b;k++)S(0,-21-k*26,M*(.17+s()*.49),36+s()*28,3.32,6);i.restore()}for(let b=0;b<4;b++){let S=function(T,R,C,B,D,E){const F=T+Math.sin(C)*B,I=R-Math.cos(C)*B;if(i.strokeStyle=E>=3?"#51443e":E>1?"#685447":"#796552",i.lineWidth=D,i.beginPath(),i.moveTo(T,R),i.lineTo(F,I),i.stroke(),E>=3&&Math.abs(C)>.63&&(i.lineWidth=D*.38,i.strokeStyle="#b0b6bb",i.beginPath(),i.moveTo(T,R-D*.37),i.lineTo(F,I-D*.37),i.stroke()),!E)return;const _=(s()-.5)*.52,N=F*.005;S(F,I,C*.79+_-N*.37,B*(.69+s()*.21),Math.max(.98,D*.76),E-1);const Y=(s()<.5?-1:1)*(.32+s()*.61);S(F,I,.68*C+Y-N,B*(.48+.37*s()),Math.max(.94,D*.58),E-1)};i.save(),i.translate(128+(b+4)*256,383),i.beginPath(),i.rect(-121,-382,242,382),i.clip();const M=[-.031,.067,-.054,.038][b],k=[.27,.53,.34,.21][b],P=[.42,.98,.62,.89][b],A=[343,303,355,281][b];let z=0;for(let T=0;T<12;T++){const R=-T*A/12,C=z+M*A/12+(s()-.5)*4;i.lineWidth=2+10*(1-T/12),i.strokeStyle="#493f39",i.beginPath(),i.moveTo(z,R),i.lineTo(C,R-A/12),i.stroke();const B=T/12;if(B>=k&&T<11){const D=T%2?1:-1,E=Math.min(52,(1-B)*A*.28);S(z,R,D*P*(.45+.76*s())+M,E,4.8-B*2,6),T%3===1&&S(z,R,-D*P*.59,E*.89,3.7,5)}z=C}if(b!==1)for(const T of[-1,1])S(0,-26-s()*33,M+T*P*(.23+.35*s()),58+s()*12,6.4,6);i.restore()}const f=new St;f.setIndex(r),f.setAttribute("position",new pt(n,3)),f.setAttribute("color",new pt(o,3)),f.computeVertexNormals();const g={geo:f,mat:new ps({vertexColors:!0})},x=new Nt(8,12,1,2).translate(0,6,0),w=new ne(e);w.colorSpace=Zt;const v=new ps({map:w,alphaTest:.108,alphaToCoverage:y,side:It});return v.onBeforeCompile=b=>{const S=`varying vec2 vBark;
`;b.fragmentShader=S+b.fragmentShader.replace("#include <alphatest_fragment>",`
      #ifdef ALPHA_TO_COVERAGE
        // Use the filtered twig footprint as a fraction of MSAA samples.
        // Discard the empty margins between atlas cells.
        float density=diffuseColor.a;
        if(density<.049)discard;
        diffuseColor.a=min(1.,(density-.033)*(1.79+.38*vBark.x));
      #else
        #include <alphatest_fragment>
        float density=diffuseColor.a;
      #endif
      // Thin, unresolved branches show snow and skylight between the twigs.
      float cover=smoothstep(.038,.61,density);
      vec3 frost=vec3(.31,.335,.38)*(.73+.38*vBark.y);
      diffuseColor.rgb=mix(frost,diffuseColor.rgb,cover)*(.71+.54*vBark.x);
    `).replace("#include <normal_fragment_begin>",`
      #include <normal_fragment_begin>
      // A crown scatters light around its trunk. A vertical card normal
      // used to turn white or black as the road changed direction.
      normal=normalize(mix(normal,viewMatrix[1].xyz,.58+.13*vBark.y));
    `),b.vertexShader=S+b.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      float shape=fract(instanceMatrix[3].x*.17+instanceMatrix[3].z*.293);
      float variant=fract(instanceMatrix[3].x*.0581-instanceMatrix[3].z*.041);
      vBark=vec2(shape,variant);
      float branch=smoothstep(1.9,8.4,position.y);
      float wind=fract(dot(instanceMatrix[3].xz,vec2(.3477,-.4518)));
      transformed.xz*=.79+branch*(variant-.18)*.91;
      transformed.xz+=branch*vec2(wind-.5,variant-.5)*1.54;
      transformed.y*=.87+.26*wind;
      // Crossed views of the same growth form. Separate width, height
      // and profile hashes avoid coupling the tallest trees to one cut.
      float face=step(.7,abs(normal.x));
      float profile=floor(8.*shape);
      if(profile<4.)profile=mod(profile+face*(1.+2.*step(.6,variant)),4.);
      vMapUv.x=(clamp(vMapUv.x,.024,.976)+profile)*.125;
    `)},{close:g,far:{geo:pe([x,x.clone().rotateY(Math.PI/2)]),mat:v}}}class Fs{constructor(t,s,e,i,n,o,r){this.owner=t,this.x=s,this.z=e,this.w=n,this.d=o,this.top=r,this.c=Math.cos(i),this.s=Math.sin(i),this.extentX=Math.abs(this.c)*n+Math.abs(this.s)*o,this.extentZ=Math.abs(this.s)*n+Math.abs(this.c)*o}c;s;extentX;extentZ;overlaps(t,s=0){const e=t.x-this.x,i=t.z-this.z,n=Math.abs(this.c*t.c+this.s*t.s),o=Math.abs(this.c*t.s-this.s*t.c);return Math.abs(e*this.c-i*this.s)<this.w+t.w*n+t.d*o+s&&Math.abs(e*this.s+i*this.c)<this.d+t.d*n+t.w*o+s&&Math.abs(e*t.c-i*t.s)<t.w+this.w*n+this.d*o+s&&Math.abs(e*t.s+i*t.c)<t.d+this.d*n+this.w*o+s}contains(t,s,e){const i=t-this.x,n=s-this.z;return Math.abs(i*this.c-n*this.s)<this.w+e&&Math.abs(i*this.s+n*this.c)<this.d+e}cameraFraction(t,s,e){const i=t.x-this.x,n=t.z-this.z,o=i*this.c-n*this.s,r=i*this.s+n*this.c,a=s.x-t.x,l=s.z-t.z,c=a*this.c-l*this.s,h=a*this.s+l*this.c,u=this.w+e,d=this.d+e;if(Math.abs(c)<1e-8&&Math.abs(o)>u||Math.abs(h)<1e-8&&Math.abs(r)>d)return 1;const m=Math.abs(c)<1e-8?0:((c>0?-u:u)-o)/c,p=Math.abs(h)<1e-8?0:((h>0?-d:d)-r)/h,f=Math.abs(c)<1e-8?1:((c>0?u:-u)-o)/c,g=Math.abs(h)<1e-8?1:((h>0?d:-d)-r)/h,x=t.y>this.top+e?s.y>=t.y?1:(this.top+e-t.y)/(s.y-t.y):0,w=Math.max(0,m,p,x);return w>Math.min(1,f,g)||t.y+(s.y-t.y)*w>this.top+e+.001?1:w}push(t,s,e){if(t.y>this.top+.08)return 0;const i=t.x-this.x,n=t.z-this.z,o=i*this.c-n*this.s,r=i*this.s+n*this.c,a=this.w+e-Math.abs(o),l=this.d+e-Math.abs(r);if(a<=0||l<=0)return 0;const c=a<l,h=(c?o:r)<0?-1:1,u=h*(c?this.c:this.s),d=h*(c?-this.s:this.c),m=Math.min(a,l)+.015;t.x+=u*m,t.z+=d*m;const p=Math.max(0,-s.x*u-s.z*d);return s.x+=u*p*1.12,s.z+=d*p*1.12,p}}const jn=[{east:1063.5,north:1434.4,wings:[[1006,-1459,1091,-1452,21,7],[1098,-1449,1156,-1417,16,6],[997,-1445,961,-1393,21,5]]},{east:1183.6,north:1399.5,wings:[[1163,-1406,1199,-1402,19,5],[1177,-1390,1206,-1387,9,3]]},{east:1041.8,north:1394.2,wings:[[1048,-1431,1041,-1361,31,7],[993,-1388,1023,-1386,14,4],[1063,-1380,1092,-1378,14,5]]}],Ml=[[[0,.22,.04,.97,2,.36],[.22,.74,.1,.94,0,.29],[.74,1,.01,.98,1,.95]],[[0,.61,.06,.9,0,1.32],[.61,1,.11,.98,2,.86]],[[0,.35,.08,.88,0,.49],[.35,1,.04,.98,1,1.56]],[[0,.64,.08,.92,0,1.58],[.64,1,.21,.98,2,.55]],[[0,1,.03,.97,0,1.08]],[[0,.29,.08,.88,3,.41],[.29,.82,.18,.96,0,.39],[.82,1,.04,.89,2,.32]],[[0,1,.09,.96,0,1.42]],[[0,.31,0,.88,1,.32],[.31,1,.08,.96,0,.39]]],Sl=new Map(jn.flatMap(y=>y.wings).map((y,t)=>[y,Ml[t]])),Ri=new WeakMap;function kl(y,t){const s=[];for(const e of y){const i=jn.find(n=>n.east===e[0]&&n.north===-e[2]);if(!i){s.push(e);continue}for(const n of i.wings){const[o,r,a,l,c,h]=n,u=(o+a)*.5,d=(r+l)*.5,m=[u,t(u,d),d,Math.hypot(a-o,l-r),h*3.3,c,Math.atan2(l-r,a-o)];Ri.set(m,Sl.get(n)),s.push(m)}}return s}function Tl(y){const t=[],s=new Map;for(const e of y.slice().sort((i,n)=>n[4]-i[4])){const[i,n,o,r,a,l,c]=e,h=Math.hypot(r,l)*.5+1,u=[];for(let d=Math.floor((i-h)/96);d<=Math.floor((i+h)/96);d++)for(let m=Math.floor((o-h)/96);m<=Math.floor((o+h)/96);m++){const p=d*65536+m;let f=s.get(p);f||(f=[],s.set(p,f)),u.push(f)}for(const d of[1,.94,.85,.74,.62,.5]){if(Math.min(r,l)*d<2.9)break;const m=new Fs("city",i,o,-c,r*d*.5,l*d*.5,n+a);if(u.some(g=>g.some(x=>m.overlaps(x,.69))))continue;u.forEach(g=>g.push(m));const p=[i,n,o,r*d,a,l*d,c],f=Ri.get(e);f&&Ri.set(p,f),t.push(p);break}}return t}function zl(y,t){const s=[],e=[],i=[];for(const[n,o]of y.entries()){const[r,a,l,c,h,u,d]=o,m=c>u,p=m?c:u,f=m?u:c,g=m?d:d+Math.PI/2,x=Math.cos(g),w=Math.sin(g),v=Math.min(6,h*.32),b=p>39&&f>12&&h>12?Math.min(3,Math.ceil(p/39)):0,S=(P,A,z,T,R,C,B)=>{const D=r+x*P-w*A,E=l+w*P+x*A;s.push([D,z,E,T,R,C,g]);const F=Math.sin(D*1.731+E*3.98)*4312.71,I=F-Math.floor(F),_=B===void 0&&!b&&h<12.5&&f<25&&I<.74,N=B??(_?Math.min(1.86,f*(.126+I*.118)):.25);e.push([D,z+R-.02,E,T+.41,N,C+.41,g]),i.push(_?I+.01:B&&B>.85?.65+.21*I:0)};let M=a-6;if(t&&p>26)for(const P of[-p*.5,p*.5])for(const A of[-f*.5,f*.5])M=Math.min(M,t(r+x*P-w*A,l+w*P+x*A)-.75);const k=Ri.get(o);if(k){S(0,0,M,p,a-M+3.42,f,.23);for(const[P,A,z,T,R,C]of k){const B=p*((P+A-1)*.5),D=f*((z+T-1)*.5),E=p*(A-P),F=f*(T-z),I=a+h-3.3*R;if(S(B,D,a+3.42,E,I-a-3.42,F,C),C>.6||E<10||F<8)continue;const _=z+T>=1?-1:1,N=Math.min(E*.38,9.8),Y=E*.27-N*.25;S(B+Y*_,D+F*.14,I+.048,N,1.55,Math.min(F*.38,5.7),.31),E>23&&S(B-E*.29*_,D-F*.21,I+.048,3.1,.94,2.15,.25)}continue}S(0,0,M,p,a-M+(b?v:h),f);for(let P=0;P<b;P++){const A=P===0?0:Math.min(7,(h-v)*.27)*(.4+.6*Math.sin(n*3.9+P)**2),z=.5+.5*Math.sin(1.65*r-.11*l+P*2.17),T=p/b*(.78+.18*z),R=p*((P+.5)/b-.5),C=f*.091*Math.cos(n+P*2.2);S(R,C,a+v+.09,T,h-v-A-.09,f*(.61+.18*Math.cos(P+.77*n))),(P===0||z>.31)&&S(R+T*(.245-.51*z),C,a+h-A+.09,T*(.21+.18*z),1.21+.53*z,Math.min(7,f*.26))}!b&&h>17&&f>8&&S(p*.13,0,a+h+.09,Math.min(11,p*.42),1.55,Math.min(7,f*.45))}return{walls:s,roofs:e,pitch:i}}function Pl(){const y=[[-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5],[-.5,.12,-.5],[.5,.12,-.5],[.5,.12,.5],[-.5,.12,.5],[-.435,1,0],[.435,1,0]],t=[],s=[],e=[];function i(o,...r){const a=t.length/3;for(const l of r)t.push(...y[l]),e.push(o,o,o);for(let l=1;l<r.length-1;l++)s.push(a,a+l,a+l+1)}i(1,4,8,9,5),i(.94,7,6,9,8),i(.91,4,7,8),i(.97,5,9,6);for(let o=0;o<4;o++){const r=(o+1)%4;i(.39,o,o+4,r+4,r)}i(.22,0,1,2,3);const n=new St;return n.setAttribute("position",new pt(t,3)),n.setAttribute("color",new pt(e,3)),n.setIndex(s),n.computeVertexNormals(),n}function Xo(y,t){const s=[],e=[],i=[],n=[],o=t?5:13,r=t?[-.65,.63,1]:[-.65,.09,.22,.34,.55,.69,.78,.94,1];for(let l=-1;l<=1;l++){const c=s.length/3,h=y*8+l*3.7,u=(l===0?1:.72)+.17*Math.cos(h),d=l*.566,m=Math.cos(h*3)*.18;for(const[f,g]of r.entries()){const x=L.smoothstep(g,.66,1);for(let w=0;w<=o;w++){const v=2*Math.PI*(w%o)/o,b=.87+.13*Math.sin(v*4+h)+.092*Math.sin(g*17+h),S=(1-.19*g-.29*x)*b,M=d+.44*Math.cos(v)*S,k=g*u+.18*M+.067*Math.sin(h+v*3+g),P=m+.78*Math.sin(v)*S-.09*g;s.push(M,k,P),i.push(w/o+h,g*.53);const A=.77+.17*Math.cos(v*3+h)+.19*Math.sin(h-g*19);if(e.push(.125*A+.62*x,.105*A+.68*x,.101*A+.77*x),w&&f){const z=s.length/3-1;n.push(z-o-2,z-1,z,z-o-2,z,z-o-1)}}}const p=c+(r.length-1)*(o+1);for(let f=1;f<o-1;f++)n.push(p,p+f+1,p+f)}const a=new St;return a.setAttribute("position",new pt(s,3)),a.setAttribute("color",new pt(e,3)),a.setAttribute("uv",new pt(i,2)),a.setIndex(n),a.computeVertexNormals(),a}function Al(y){const t=new ps({vertexColors:!0});return t.name="DistantLedge",t.customProgramCacheKey=()=>"projected-ledge",t.onBeforeCompile=s=>{s.uniforms.uViewHeight=y,s.vertexShader=`uniform float uViewHeight;
`+s.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        vec4 centre=modelViewMatrix*instanceMatrix[3];
        float halfHeight=length(instanceMatrix[1].xyz);
        float px=halfHeight*projectionMatrix[1][1]*.5*uViewHeight/max(.1,-centre.z);
        float resolved=smoothstep(.82,3.48,px);
        // The top curves down to match the footprint. Averaging the
        // surface colour first avoids a bright speck on the last facet.
        transformed*=smoothstep(.45,1.18,px);
        transformed.y-=1.74*(1.-resolved);
        vColor.rgb=mix(vec3(.213,.224,.233),vColor.rgb,resolved);
      `)},t}function Cl(y){const t=new ht({vertexColors:!0,roughness:.91,normalMap:y});return t.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace("#include <normal_fragment_maps>",ds.normal_fragment_maps.replace("vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;",`vec3 face=texture2D(normalMap,vNormalMapUv).rgb;
         vec2 xy=(face.rg-.5)*1.44;
         vec3 mapN=vec3(xy,sqrt(max(.12,1.-dot(xy,xy))));
         diffuseColor.rgb*=.37+1.24*face.b;
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.77,.79,.81),
             smoothstep(.57,.77,face.b+face.g*.28)*.44);`))},t}function Rl(y,t){const s=2*(t+1),e=new St,i=new wt(new Float32Array(3*s),3),n=new wt(new Float32Array(3*s),3),o=new wt(new Int8Array(s),1),r=[],a=new U,l=new U;for(let c=0;c<=t;c++){y.getPointAt(c/t,a),y.getTangentAt(c/t,l);const h=c*2;for(let u=h;u<=h+1;u++)i.setXYZ(u,a.x,a.y,a.z),n.setXYZ(u,l.x,l.y,l.z),o.setX(u,u===h?-1:1);c<t&&r.push(h,h+1,h+2,h+2,h+1,h+3)}return e.setAttribute("position",i),e.setAttribute("normal",n),e.setAttribute("ropeSide",o),e.setAttribute("railRadius",new pt(new Float32Array(s),1)),e.setIndex(r),e}function Dl(y,t,s){const e=y.find(({geo:x})=>x.attributes.position.count===5472)?.geo;if(!e||!t.length)return;const{position:i,color:n}=e.attributes;if(!n)return;const o=[];for(let x=0;x<i.count;x++)if(!(i.getY(x)<=9.44)){if(Math.abs(Math.abs(i.getX(x))-5.86)>.036||Math.abs(i.getZ(x))>9.32||i.getY(x)>10.42)return;o.push(x)}if(o.length!==480)return;const r=new pt(new Float32Array(n.count*n.itemSize),n.itemSize);for(let x=0;x<n.count;x++)r.setXYZ(x,n.getX(x),n.getY(x),n.getZ(x)),n.itemSize===4&&r.setW(x,n.getW(x));for(const x of o)r.setX(x,-1);e.setAttribute("color",r);const a=[],l=[],c=[],h=[],u=[],d=new U,m=d.clone(),p=d.clone(),f=(x,w,v,b,S,M,k)=>{d.set(w,v,b).applyMatrix4(x),m.set(w,v+S,b+M).applyMatrix4(x),p.subVectors(m,d).normalize();const P=k*Math.hypot(x.elements[0],x.elements[2]),A=c.length;for(const z of[d,m])a.push(z.x,z.y,z.z,z.x,z.y,z.z),l.push(p.x,p.y,p.z,p.x,p.y,p.z),c.push(-1,1),h.push(P,P);u.push(A,A+1,A+2,A+2,A+1,A+3)};for(const[x,w]of t.entries())for(const v of[-5.86,5.86]){const b=s[x]===3?11.13:10.886;f(w,v,b,-9.34,0,18.68,.056),f(w,v,10.38,-9.31,0,18.62,.039);for(let S=-4;S<=4;S++)f(w,v,9.485,2.31*S,b-9.485,0,.04)}const g=new St;return g.setAttribute("position",new pt(a,3)),g.setAttribute("normal",new pt(l,3)),g.setAttribute("ropeSide",new Pn(c,1)),g.setAttribute("railRadius",new pt(h,1)),g.setIndex(u),g}function Ll(y){const t=new ht({color:2304820,roughness:.43,metalness:.72,transparent:!0,depthWrite:!1,side:It,forceSinglePass:!0});return t.onBeforeCompile=s=>{s.uniforms.uBufferHeight=y;const e=`varying vec3 vWire;
`;s.vertexShader=e+`uniform float uBufferHeight; attribute float ropeSide,railRadius;
`+s.vertexShader.replace("#include <project_vertex>",`
        #include <project_vertex>
        vec3 lateral=cross(-mvPosition.xyz,transformedNormal);
        lateral*=inversesqrt(max(dot(lateral,lateral),.0000001));
        float focal=.5*uBufferHeight*projectionMatrix[1][1];
        // Expand the raster envelope by one pixel on either side.
        // Pass metres so perspective correction preserves the span.
        float radius=railRadius>0.?railRadius:.058;
        vWire=vec3(ropeSide*(radius+abs(mvPosition.z)/focal),focal,railRadius);
        mvPosition.xyz+=lateral*vWire.x;
        gl_Position=projectionMatrix*mvPosition;`),s.fragmentShader=e+s.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        // Exact overlap of the projected diameter with a one-pixel box.
        // An unresolved rope fades continuously between sample centres.
        float density=vWire.y*gl_FragCoord.w;
        float radius=vWire.z>0.?vWire.z:.058;
        vec2 edge=(vWire.x+vec2(-radius,radius))*density;
        if(vWire.z>0.) {
          diffuseColor.rgb=vec3(.066,.089,.102);
          diffuseColor.a*=smoothstep(.0027,.0048,gl_FragCoord.w);
        }
        float coverage=min(.5,edge.y)-max(-.5,edge.x);
        if(coverage<.002)discard;
        diffuseColor.a*=coverage;`).replace("#include <normal_fragment_begin>",`
        #include <normal_fragment_begin>
        vec3 axis=normalize(vNormal);
        vec3 right=cross(vViewPosition,axis);
        right*=inversesqrt(max(.000001,dot(right,right)));
        float x=clamp(vWire.x/(radius+.38/density),-.985,.985);
        normal=right*x+cross(axis,right)*sqrt(1.-x*x);`)},t}function qo(y){const s=new Float32Array(147456),e=new Uint8Array(384*384*4),i=new Uint8Array(e.length),n=a=>{const l=Math.imul(a^a>>>16,73244475);return((l^l>>>16)>>>0)/4294967296};for(let a=0;a<384;a++){const l=Math.floor(a/(y?32:16)),c=Math.floor(n(l*31+48)*384);for(let h=0;h<384;h++){const u=a*384+h,d=(h+c)%(y?64:384),m=a%(y?32:16),p=Math.min(d,(y?64:384)-d,m,(y?32:16)-m),f=n(u*13+324)-.5,g=Math.sin(d*.049+l)*1.4+Math.cos(d*.098+m*.31),x=y?f*.22+Math.sin(h*.27+a*.11)*.06:f*.052+Math.sin(g+m*2.8)*.055+Math.cos(g*.6+m)*.044,w=n(l*863+(y?Math.floor((h+c)%384/64):0)+53),v=(.68+w*.25+x)*(p<1?.41:p<2?.86:1);s[u]=x*.38+Math.min(p/2,1)*(.27+w*.22);const b=Math.min(255,v*255);e[u*4]=b,e[u*4+1]=b*(.94+w*.06),e[u*4+2]=b*(y?1:.89+w*.11),e[u*4+3]=255}}for(let a=0;a<384;a++)for(let l=0;l<384;l++){const c=a*384+l,h=s[a*384+(l+384-1)%384]-s[a*384+(l+1)%384],u=s[(a+384-1)%384*384+l]-s[(a+1)%384*384+l],d=127/Math.sqrt(1+h*h+u*u);i[c*4]=128+h*d,i[c*4+1]=128+u*d,i[c*4+2]=128+d,i[c*4+3]=255}const o=a=>{const l=new ee(a,384,384);return l.wrapS=l.wrapT=Lt,l.magFilter=Wt,l.minFilter=je,l.generateMipmaps=!0,l.anisotropy=4,l.repeat.set(.25,.25),l.needsUpdate=!0,l},r=o(e);return{map:r,normalMap:o(i),roughnessMap:r}}class Fl{useHistory=!1;previous={value:null};viewProjection={value:new xt};valid={value:0};boxes={value:new Float32Array(64)};count={value:0};last=new U(1e6,1e6,1e6);candidates=[];set(t,s){this.candidates=t.map(e=>({box:e,base:s(e.x,e.z)-1,dist:1/0})),this.last.setScalar(1e6)}focus(t){if(this.last.distanceToSquared(t)<25)return;this.last.copy(t);let s=1/0;for(const i of this.candidates){const n=i.box;i.dist=(t.x-n.x)**2+(t.z-n.z)**2+(t.y-n.top)**2,s=Math.min(s,i.dist)}if(this.count.value=0,s>205**2)return;this.candidates.sort((i,n)=>i.dist-n.dist);const e=this.boxes.value;for(const{box:i,base:n,dist:o}of this.candidates){if(o>235**2||this.count.value>=8)break;const r=8*this.count.value++;e[r]=i.x,e[r+1]=i.z,e[r+2]=i.w,e[r+3]=i.d,e[r+4]=i.c,e[r+5]=i.s,e[r+6]=n,e[r+7]=i.top}}}const Bl=`
  uniform sampler2D uPaneScene;
  uniform sampler2D uPaneDEM;
  uniform mat4 uPaneVP;
  uniform vec4 uPaneBounds;
  uniform float uPaneReady;
  float paneGround(vec2 xz){
    ivec2 end=textureSize(uPaneDEM,0)-1;
    vec2 uv=clamp((xz-uPaneBounds.xy)/uPaneBounds.zw,0.,.99999)*vec2(end);
    ivec2 p=ivec2(uv);
    vec2 f=fract(uv);
    return mix(mix(texelFetch(uPaneDEM,p,0).r,texelFetch(uPaneDEM,p+ivec2(1,0),0).r,f.x),
               mix(texelFetch(uPaneDEM,p+ivec2(0,1),0).r,texelFetch(uPaneDEM,p+ivec2(1),0).r,f.x),f.y);
  }
  vec4 reflectedSnow(vec3 origin,vec3 dir){
    if(uPaneReady<.5||dir.y>-.09)return vec4(0.);
    float height=origin.y-paneGround(origin.xz);
    float t=height/-dir.y;
    if(t<.5||t>95.)return vec4(0.);
    // Secant correction for sloping forecourts. Reject uphill backfaces
    // and hits leaving the viewport. Offscreen rays retain the sky probe.
    float gap=origin.y+t*dir.y-paneGround(origin.xz+t*dir.xz);
    float distanceToSnow=height/max(.03,(height-gap)/t);
    vec4 clip=uPaneVP*vec4(origin+dir*distanceToSnow,1.);
    if(clip.w<.3)return vec4(0.);
    vec2 xy=clip.xy/clip.w;
    float edge=max(abs(xy.x),abs(xy.y));
    float weight=(1.-smoothstep(.79,.995,edge))*smoothstep(.09,.27,-dir.y)
      *smoothstep(1.35,3.8,distanceToSnow)*(1.-smoothstep(39.,76.,distanceToSnow));
    if(weight<=0.)return vec4(0.);
    vec3 rgb=textureLod(uPaneScene,xy*.5+.5,0.).rgb;
    if(!all(greaterThanEqual(rgb,vec3(0.))))return vec4(0.);
    return vec4(min(rgb,vec3(3.5)),weight);
  }
`,El=`
  vec4 cafeLayer(vec2 uv,float row){
    vec2 p=uv/vec2(18.,4.5)+.5;
    vec2 dx=dFdx(p)*vec2(1.,1./3.),dy=dFdy(p)*vec2(1.,1./3.);
    vec2 margin=abs(p-.5);
    float mask=1.-smoothstep(.463,.493,max(margin.x,margin.y));
    p=clamp(p,.012,.988);
    vec4 layer=textureGrad(map,vec2(p.x,(row+p.y)/3.),dx,dy);
    return vec4(layer.rgb,layer.a*mask);
  }
  vec3 cafeRoom(vec2 point,vec2 slope){
    vec4 shelves=cafeLayer(point-4.33*slope,2.);
    vec4 bar=cafeLayer(point-2.54*slope,1.);
    vec4 seats=cafeLayer(point-1.05*slope,0.);
    float floorShade=smoothstep(-2.25,-.35,point.y-slope.y*2.35);
    vec3 room=mix(vec3(.088,.048,.031),vec3(.046,.029,.018),floorShade);
    room=mix(room,shelves.rgb,shelves.a);
    room=mix(room,bar.rgb,bar.a);
    return mix(room,seats.rgb,seats.a);
  }`;function Zo(y,t,s,e=!1){const i=y.name==="CoffeeRoom";if(i){const n=new Ei().load(gt("/textures/coffee.webp"));n.colorSpace=Zt,n.anisotropy=2,y.map=n}y.name="AlpineGlass",y.roughness=.234,y.metalness=.085,y.envMapIntensity=.15,y.emissive.setScalar(0),y.customProgramCacheKey=()=>(i?"window-cafe":e?"window-bays":"window-grid")+(s.useHistory?"-reproject":""),y.onBeforeCompile=n=>{if(i&&(n.fragmentShader=n.fragmentShader.replace("#include <map_fragment>","").replace("#include <map_pars_fragment>",`#include <map_pars_fragment>
`+El+`
`)),e){const o=`varying vec2 vBay;
flat varying float vPaneGroup;
`;n.vertexShader=o+n.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        vBay=vec2(uv.x,1.-uv.y);
        #ifdef USE_INSTANCING
          vec3 pivot=(modelMatrix*instanceMatrix[3]).xyz;
        #else
          vec3 pivot=modelMatrix[3].xyz;
        #endif
        // A common glass type for the whole building. Stable under
        // frustum compaction, even when the instance index changes.
        vPaneGroup=fract(dot(pivot.xz,vec2(.773,.59)));
      `),n.fragmentShader=o+n.fragmentShader}n.uniforms.uWinter={value:_i()},n.uniforms.uWindowNight=t,n.uniforms.uSunlitWalls=s.boxes,n.uniforms.uWallCount=s.count,s.useHistory&&(n.uniforms.uPaneScene=s.previous,n.uniforms.uPaneVP=s.viewProjection,n.uniforms.uPaneReady=s.valid,n.uniforms.uPaneDEM=Ft.uTlHeight,n.uniforms.uPaneBounds=Ft.uTlBounds),n.fragmentShader=Ni+(s.useHistory?Bl:"")+`
      uniform float uWindowNight;
      uniform vec4 uSunlitWalls[16];
      uniform int uWallCount;
      vec4 reflectedFacade(vec3 origin, vec3 dir){
        float nearest=107.;
        vec4 reflected=vec4(0.);
        for(int i=0;i<8;i++){
          if(i>=uWallCount)break;
          vec4 box=uSunlitWalls[i*2];
          vec4 axis=uSunlitWalls[i*2+1];
          mat2 basis=mat2(axis.x,axis.y,-axis.y,axis.x);
          vec2 p=basis*(origin.xz-box.xy);
          vec2 ray=basis*dir.xz;
          vec2 inv=mix(vec2(-1.),vec2(1.),step(vec2(0.),ray))/max(abs(ray),vec2(.00001));
          vec2 nearWall=-p*inv-box.zw*abs(inv);
          vec2 farWall=-p*inv+box.zw*abs(inv);
          float front=max(nearWall.x,nearWall.y);
          float stop=min(farWall.x,farWall.y);
          if(front<1.37||front>nearest||front>stop)continue;
          float h=origin.y+dir.y*front;
          if(h<axis.z||h>axis.w)continue;
          vec2 local=p+front*ray;
          float u=nearWall.x>nearWall.y?local.y:local.x;
          float window=step(.18,fract(u*.317))*step(.27,fract((h-axis.z)*.257));
          float roof=smoothstep(axis.w-.68,axis.w-.16,h);
          vec3 frame=mix(vec3(.12,.092,.068),vec3(.024,.044,.069),window);
          vec3 colour=mix(frame,vec3(.57,.65,.73),roof);
          nearest=front;
          reflected=vec4(colour,(1.-smoothstep(66.,107.,front))*smoothstep(.0,.42,stop-front));
        }
        return reflected;
      }
    `+n.fragmentShader.replace("#include <emissivemap_fragment>",`
      #include <emissivemap_fragment>
      vec3 paneN = inverseTransformDirection(normal, viewMatrix);
      vec3 viewW = normalize(cameraPosition - vTlWorldPos);
      vec3 tangentW = vec3(paneN.z,0.,-paneN.x);
      // A pane's installation angle and tint are stable across its height.
      float facadeX=dot(tangentW,vTlWorldPos);
      vec2 coord = vec2(facadeX,vTlWorldPos.y) / vec2(3.2,3.8);
      ${e?"coord=vBay;":i?"coord=vec2(vMapUv.x/2.365714+3.5,vMapUv.y/3.6+.5);":""}
      float facade=floor(dot(paneN,vTlWorldPos)+.37);
      float batch=${e?"vPaneGroup":"fract(facade*.61803)"};
      vec2 room=floor(coord)+mod(facade,71.)*vec2(.27,1.41)+batch*vec2(31.,47.);
      float tintSeed=fract(sin(dot(room,vec2(9.17,17.87)))*1658.37);
      float orientation=smoothstep(.29,.73,batch);
      float lit = fract(sin(dot(room,vec2(13.43,41.27))) * 4375.31);
      float bay = fract(sin(dot(room, vec2(46.33,78.87))) * 9816.49);
      float blinds = fract(sin(dot(room,vec2(11.83,37.7))) * 18245.73);
      vec2 pane = fract(coord);
      vec2 back = pane - vec2(dot(viewW,tangentW),viewW.y) * .54 / max(.16,dot(viewW,paneN));
      vec2 edge = abs(back - .5);
      float recess = 1.0 - smoothstep(.44,.51,max(edge.x,edge.y));
      float drape = smoothstep(.31,.45,abs(pane.x-.5)) * (.46+.3*cos(88.*pane.x))*step(.48,blinds);
      float lamp = smoothstep(.76,.8,back.y) * (1.-smoothstep(.83,.87,back.y)) * recess*step(.68,lit);
      float detail = 1.-smoothstep(110.,310.,length(cameraPosition-vTlWorldPos));
      float interior = mix(.34, (.23+.42*recess+.9*lamp)*(1.-.73*drape), detail);
      float mullion = min(min(pane.x,1.-pane.x),min(pane.y,1.-pane.y));
      float openPane = mix(1.,smoothstep(.004,.022,mullion),detail);
      // Dark frame recesses and reflected snow under the sky horizon.
      float paneShade = mix(.48,1.,smoothstep(.0,.11,mullion));
      float grazing = pow(1.-clamp(dot(viewW,paneN),.0,1.),3.);
      vec3 ray = reflect(-viewW,paneN);
      // Slight bowing and independent mounting offsets in the glazing.
      ray.y = ray.y*.88+.097*(tintSeed-.53)+.028*(pane.y-.5);
      ray+=tangentW*(.071*(bay-.5)+.024*sin(pane.x*6.28));
      vec3 landscape = winterRadiance(ray);
      ${s.useHistory?`
      if(detail>.14&&uWindowNight<.96){
        vec4 ground=reflectedSnow(vTlWorldPos,ray);
        landscape=mix(landscape,ground.rgb,ground.a*detail*.91);
      }`:""}
      if(detail>.08 && uWallCount>0){
        vec4 hit=reflectedFacade(vTlWorldPos,ray);
        landscape=mix(landscape,hit.rgb,hit.a*detail*.91);
      }
      // Roll-down shades at individual heights, storage lockers and overhead
      // fittings on the rear wall. Evaluate from the same projected room ray.
      float blind = smoothstep(1.028-.81*blinds,1.063-.81*blinds,pane.y)*step(.39,lit);
      float slat = smoothstep(.07,.17,fract(pane.y*23.))*(1.-smoothstep(.44,.6,fwidth(pane.y)*23.));
      float bars=1.+floor(bay*4.);
      float oblique=back.x*bars+tintSeed-.13*back.y;
      float stack = smoothstep(.36,.41,abs(fract(oblique)-.5))*
        (1.-smoothstep(.13+.38*bay,.19+.38*bay,back.y));
      float transom=1.-smoothstep(.011,.035,abs(back.y-.54));
      float jamb=smoothstep(.78,.84,fract(back.x*(1.+floor(2.3*bay))+blinds));
      interior *= (1.-.8*stack)*(1.-.56*max(transom,jamb)*detail);
      float sill=(1.-smoothstep(.01,.064,pane.y+.009*sin(pane.x*11.+bay*9.)))*lit;
      totalEmissiveRadiance+=vec3(.045,.06,.076)*sill*detail*(1.-uWindowNight);
      float condensation=(.35+.63*blinds)*(1.-smoothstep(.015,.13,mullion));
      diffuseColor.rgb+=vec3(.083,.092,.117)*condensation*detail;
      float tinting = mix(.36,.98,smoothstep(.11,.91,tintSeed));
      // View-dependent occlusion by shelving, timber dividers and the
      // sides of recessed rooms. Their coverage shifts with parallax.
      float divider=smoothstep(.36,.48,abs(fract(back.x*(1.+blinds)+bay)-.5));
      float rack=step(.17,fract(oblique*1.3))*step(back.y,.22+.24*tintSeed)*step(.46,blinds);
      interior*=(1.-detail*(.59*divider+.28*rack));
      // Different classes of low-emissivity coating shift the tint of
      // the whole elevation. Individual screens occlude the alpine light.
      landscape*=mix(vec3(.46,.65,.91),vec3(.87,.94,.87),bay);
      landscape*=mix(vec3(1.83,1.28,.82),vec3(.37,.83,1.18),orientation);
      landscape*=mix(.66,1.32,batch);
      totalEmissiveRadiance += openPane*detail*
        (mix(vec3(.23,.26,.29),vec3(.34,.25,.16),blinds)*blind*(.08+.13*slat)+vec3(.015,.013,.009)*recess);
      landscape *= mix(1.,tinting*(1.-.72*blind),detail);
      float snow = 1.-smoothstep(-.18,.08,ray.y);
      diffuseColor.rgb *= mix(1.,paneShade,detail) * (.58+.46*recess-.32*drape)*openPane;
      totalEmissiveRadiance += vec3(.06,.12,.17) * (.24*snow+.37*grazing) *
        (1.-uWindowNight) * openPane * mix(.53,1.,lit);
      totalEmissiveRadiance += (1.-uWindowNight)*openPane*landscape*vec3(.58,.72,.84)*
         (.41+lit*.52+.6*grazing);
      totalEmissiveRadiance += vec3(1.,.55,.23) * interior * openPane *
        mix(.037+.078*bay, 1.45, uWindowNight) * mix(.07,1.,smoothstep(.31,.67,lit))*(1.62-1.19*orientation);
      `).replace("#include <opaque_fragment>",`
        // The field view already supplies the reflected snow. Attenuate
        // the global IBL here instead of adding the same horizon twice.
        vec3 transmitted=totalEmissiveRadiance+
          mix(vec3(.012,.019,.031),vec3(.049,.052,.059),lit)*openPane;
        outgoingLight=mix(outgoingLight,transmitted,detail*(.82-.26*grazing));
        ${i?`
          vec2 insideDir=vec2(dot(viewW,tangentW),viewW.y)/max(.115,dot(viewW,paneN));
          vec3 roomLight=cafeRoom(vMapUv,insideDir);
          float interiorLight=mix(.53,1.36,uWindowNight);
          // The shallow-angle pane reflects more of the plaza. Light
          // from the bar still reaches a viewer looking straight in.
          vec3 glint=landscape*(.27+.57*grazing)*(1.-uWindowNight);
          vec3 roomImage=roomLight*interiorLight*(1.-.83*grazing);
          float frost=1.-smoothstep(.012,.088,mullion);
          vec3 view=glint+roomImage*vec3(.93,.89,.86)+.064*frost;
          float ready=step(128.,float(textureSize(map,0).x));
          outgoingLight=mix(outgoingLight,view,detail*.91*ready);
        `:""}
        #include <opaque_fragment>`)}}function yo(y){y.onBeforeCompile=t=>{t.vertexShader=t.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      // The rail has a solid depth caster and an antialiased colour
      // sweep. Collapse just the marked triangles in this colour shader.
      #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
        if(color.r<0.)transformed=vec3(0.);
      #endif
      #if defined(USE_INSTANCING) && (defined(USE_COLOR) || defined(USE_COLOR_ALPHA))
        float bay = fract(abs(instanceMatrix[3].x*.773+instanceMatrix[3].z*.59));
        if (color.r>.43 && color.g<.084 && color.b<.092) {
          if (bay<.33) vColor.rgb = vec3(.028,.17,.26);
          else if (bay>.62) vColor.rgb = vec3(.77,.24,.027);
        }
      #endif
    `),t.uniforms.uRoofGrain={value:ms()},t.fragmentShader=`uniform sampler2D uRoofGrain;
`+t.fragmentShader.replace("#include <roughnessmap_fragment>",`
      #include <roughnessmap_fragment>
      float snowCover = smoothstep(.62,.76,min(diffuseColor.r, diffuseColor.b));
      vec2 drift = texture2D(uRoofGrain, vTlWorldPos.xz*vec2(.075,.046)).rg;
      float powder = texture2D(uRoofGrain, vTlWorldPos.xz*1.2).r;
      float driftLine = texture2D(uRoofGrain,vTlWorldPos.xz*vec2(.25,.047)+drift*.046).b;
      float ageing = texture2D(uRoofGrain,vTlWorldPos.xz*.13+vTlWorldPos.y*.04).r;
      diffuseColor.rgb *= mix(.79+.29*ageing,1.,snowCover);
      diffuseColor.rgb *= 1.+snowCover*(.38*(drift.y-.48)+.21*(powder-.5)+.31*(driftLine-.49));
      roughnessFactor = mix(roughnessFactor, .76+.22*drift.x, snowCover);
      `)}}class Il{reflections=new Fl;wood=qo(!1);masonry=qo(!0);night={value:0};shared=new Map;setNightFactor(t){this.night.value=L.smoothstep(t,.12,.85)}prepare(...t){for(const s of t)s.traverse(e=>{if(!(e instanceof et))return;const i=e.material;if(this.shared.has(i.name)){e.material=this.shared.get(i.name);return}i.name==="AlpineCedar"&&Object.assign(i,this.wood),i.name==="AlpineMasonry"&&Object.assign(i,this.masonry),i.name==="AlpineFinish"&&yo(i),i.name==="AlpineGlass"&&Zo(i,this.night,this.reflections,!0),this.shared.set(i.name,i)})}decorate(t,s){yo(s.snowCap);const e=[s.timberWarm,s.timberDark,s.museumBrown,s.woodDeck],i=[s.stonePlinth,s.brickRed];for(const n of e)Object.assign(n,this.wood);for(const n of i)Object.assign(n,this.masonry);for(const n of[s.glassWarm,s.glassTeal,s.coffeeRoom])n&&Zo(n,this.night,this.reflections);t.traverse(n=>{if(!(n instanceof et)||![...e,...i].includes(n.material))return;const o=n.geometry,{position:r,normal:a,uv:l}=o.attributes;for(let c=0;c<r.count;c++)l.setXY(c,Math.abs(a.getX(c))>.65?r.getZ(c):r.getX(c),Math.abs(a.getY(c))>.65?r.getZ(c):r.getY(c));n.receiveShadow=!0})}}function _l(y){const t=new Map;for(const s of y.children){if(!(s instanceof et)||Array.isArray(s.material))continue;const e=t.get(s.material)??[];e.push(s),t.set(s.material,e)}for(const[s,e]of t){if(e.length<2)continue;const i=e.map(r=>{r.updateMatrix();const a=r.geometry;return(a.index?a.toNonIndexed():a.clone()).applyMatrix4(r.matrix)}),n=pe(i);if(!n)continue;const o=new et(n,s);o.castShadow=e.some(r=>r.castShadow),o.receiveShadow=!0,y.remove(...e),y.add(o)}}function Bs(y,t,s,e,i,n,o=.56){const r=Math.cos(e),a=Math.sin(e);let c=y.getBaseHeight(t,s);for(const h of[n,0,-n])for(const u of[-i,0,i]){const d=y.getBaseHeight(t+u*r+h*a,s-u*a+h*r);c=Math.max(c,d-(u===0&&h>0?Math.min(.08,o):o))}return c}function Vn(y,t,s,e,i){return Bs(y,t,s,e,5.2*i,10.3*i,-.14)}function Nl(){const t=new Uint8Array(1048576),s=new Uint8Array(512*512);let e=37302;const i=()=>((e=Math.imul(e,1664525)+1013904223)>>>0)/4294967296;for(let o=0;o<77;o++){const a=(o%2?-1:1)*(2.09+i()*2.23),l=.34+i()*.24,c=(i()-.48)*.084,h=(i()-.5)*.077,u=9.17+i()*1.3,d=i()*6.28,m=i()>.53?1:-1;for(let p=-10;p<=24;p++){const f=p%2===0?m:-m,g=p*l,x=u+g+.11*i(),w=a+g*c+Math.max(g,0)**2*h+f*(.08+.069*i())+.12*Math.sin(g*1.5+d),v=c+Math.max(0,g)*h*2+f*(.15+i()*.23),b=Math.cos(v),S=Math.sin(v),M=(.5+w/16)*512,k=(x-3)/16*512;for(let P=Math.max(0,Math.floor(k)-6);P<=Math.min(511,k+6);P++)for(let A=Math.max(0,Math.floor(M)-6);A<=Math.min(511,M+6);A++){const z=(A-M)*b-(P-k)*S,T=m*((A-M)*S+(P-k)*b),R=Math.abs(T),C=Math.abs(z);if(R>5.6||C>2.15-.026*R*R||Math.abs(T+1.2)<.71)continue;const B=Math.abs(Math.sin(T*1.84))>.43&&C>.4,D=P*512+A;s[D]=Math.min(255,s[D]+(B?69:24)+i()*47)}}}for(let o=0;o<512;o++){const r=3+(o+.5)*16/512;for(let a=0;a<512;a++){const l=(a+.5)*16/512-8,c=o*512+a,h=s[c]/255,u=L.smoothstep(Math.abs(Math.abs(l)-3.27),.4,2.03),d=.42*Math.cos(l*3.47+r*1.587)+.21*Math.sin(6.41*l-4.03*r)+.23*Math.cos(13.22*r+12.61*l)+.26*Math.sin(l*1.27-r*1.72),m=i()-.5,p=1-L.smoothstep(Math.abs(l),5.66,6.68),f=L.smoothstep(r,3.25,6.8)*(1-L.smoothstep(r+.63*d+Math.sin(l)*.68,10.36,15.7))*p,g=r-10.24,x=L.smoothstep(g+.27*d+.13*m,-.31,.24),w=L.smoothstep(g*.23+.34*u+.44*d+.51*m,-.46,.12),v=L.lerp((.68*w+.58*h)*(.74+.26*m),(.11+.42*h+.116*d+.08*m)*(1-.63*u),x),b=L.lerp(.57+.15*d+.2*m-.14*h,.29+.12*d+.13*m-.18*h,x),S=255*L.clamp(b,.07,.88);t.set([S*.88,S*.92,S,255*f*L.clamp(v,0,1)],c*4)}}const n=new ee(t,512,512);return n.magFilter=Wt,n.minFilter=je,n.generateMipmaps=!0,n.needsUpdate=!0,n}class Ul{p=[];uv=[];ix=[];add(t,s,e,i,n,o){const r=this.p.length/3,a=t.clone().invert(),l=new U,c=(u,d,m)=>{this.uv.push(.5+(o?-1:1)*u/16,(-m-3)/16),l.set(u,d,m).applyMatrix4(t),this.p.push(l.x,l.y,l.z)};for(let u=i;u<s.length;u+=3)l.fromArray(s,u).applyMatrix4(a),c(l.x,l.y,l.z);for(let u=n;u<e.length;u++)this.ix.push(r+e[u]-i/3);const h=this.p.length/3;for(const u of[-3,-10.17])for(const d of[-6.67,6.67])c(d,.383,u);this.ix.push(h,h+1,h+2,h+2,h+1,h+3)}mesh(){const t=new St;t.setAttribute("position",new pt(this.p,3)),t.setAttribute("uv",new pt(this.uv,2)),t.setIndex(this.ix),t.computeVertexNormals();const s=new ps({map:Nl(),transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),e=new et(t,s);return e.receiveShadow=!0,e}}function Hl(y,t,s,e=!1){const i=[],n=[],o=[],r=[],a=[],l=new Ul,c=[],h=new ct,u=new U,d=new vt,m=(k,P)=>{i.push(k.x,k.y,k.z),n.push(P.r,P.g,P.b)};for(const[k,P]of t.entries()){const A=P.elements[12]*.817+P.elements[14]*.32,z=Math.hypot(P.elements[0],P.elements[2]),T=P.elements[13],R=r.length,C=a.length;y.aprons.add(P,y,r,a),l.add(P,r,a,R,C,k%2===1),c.push({first:R/3,last:r.length/3});const B=r.length/3,D=200,E=[[-.27,.83],[.01,.98],[.105,1],[.19,.88],[.32,.48],[.46,.15],[.63,.04],[.94,0]];for(let O=0;O<D;O++){const G=O<40?-1+O/20:O<100?1:O<140?1-(O-100)/20:-1,J=O<40?-1:O<100?-1+(O-40)/30:O<140?1:1-(O-140)/30,Q=O*Math.PI*2/D,$=.5+.24*Math.sin(Q*5+A)+.17*Math.sin(Q*12+A*7)+.09*Math.sin(Q*29);u.set(G*6.72,0,J*10.24).applyMatrix4(P);const tt=T+.29*z-y.getBaseHeight(u.x,u.z),st=.52+.48*Math.cos(3*Q+A),at=.26+.74*$+.26*st+.09*Math.cos(61*Q),it=(J===-1?L.smoothstep(Math.abs(G),.68,.96):1)*Math.max(.025,Math.min(at,tt*.94+.055))*Math.max(tt>.48?.97:.34,Math.abs(G)),ot=.79+$*.33+st*.22;for(const[lt,mt]of E){const ut=.029*Math.cos(Q*37+lt*12)+.016*Math.sin(Q*55+lt*29);u.set(G*(6.72+lt*ot+ut),0,J*(10.25+lt*ot+ut)).applyMatrix4(P);const ft=y.getBaseHeight(u.x,u.z);u.y=ft+mt*(it+ut)-(mt===0?.085:.003),r.push(u.x,u.y,u.z)}const rt=B+O*E.length,dt=B+(O+1)%D*E.length;for(let lt=0;lt<E.length-1;lt++)a.push(rt+lt,dt+lt,rt+lt+1,rt+lt+1,dt+lt,dt+lt+1)}const F=(O,G,J,Q,$,tt,st)=>{const at=i.length/3;st===-1?d.setRGB(-1,0,0):d.setHex(st);for(let nt=0;nt<h.attributes.position.count;nt++)u.fromBufferAttribute(h.attributes.position,nt),u.set(O+u.x*Q,G+u.y*$,J+u.z*tt).applyMatrix4(P),m(u,d);for(const nt of h.index.array)o.push(at+nt)},I=s[k],_=5267301,N=15003126,Y=2306107,V=I%2?1:-1,H=[9383194,2315117,10443305,2382182][I],X=[1,3,2,2][I],W=I===3||I===0?1:-1;for(const O of[-1,1]){const G=W*1.49*(4-.5*X),J=X*1.49-.12;F(G,7.95,O*10.39,J,2.05,.074,Y);const Q=[6,9,8,11][I];for(let $=0;$<Q;$++){const tt=7.057+1.76*$/(Q-1);F(G,tt,O*10.449,J-.07,.99/Q,.091,[12825501,7635856,11835255,3822937][I])}if(F(G,6.958,O*10.461,J+.13,.128,.232,_),F(G,7.04,O*10.477,J+.09,.049,.164,N),F(0,6.36,O*10.371,12.91,.52,.035,H),F(W*6.031,7.712,O*10.45,.69,2.484,.19,H),F(-W*6.031,7.712,O*10.45,.69,2.484,.19,H),I===3||I===0){const $=(8-X)*1.49;F(-W*X*.745,7.61,O*10.405,$,.093,.14,_),F(-W*X*.745,7.68,O*10.432,$,.054,.124,N)}}if(I!==0)for(const O of[-1,1])F(O*6.439,6.34,0,.046,.51,20.77,H),F(O*6.504,8.89,0,.16,.38,20.64,H);const K=r.length/3,Z=64,q=6;for(let O=0;O<=q;O++)for(let G=0;G<=Z;G++){const J=13.4*(G/Z-.5),Q=O/q,$=.53+.27*Math.cos(J*2.21+A)+.093*Math.sin(J*9.28+A*1.4)+.093*Math.cos(J*13.5)+.05*Math.sin(J*5.1),tt=L.smoothstep(Math.abs(Math.abs(J)-3.28),.44,2.37),st=.12+(.35+1.48*tt)*$+.89*Math.pow(Math.abs(J)/6.7,9),at=.316+(1-Q)*(.092+.147*tt*$)+.031*Math.sin(J*13.29+Q*8.7)*$*Q;if(u.set(J,at,-10.36+Q*st).applyMatrix4(P),r.push(u.x,u.y,u.z),O&&G){const nt=K+O*(Z+1)+G;a.push(nt-Z-2,nt-1,nt,nt-Z-2,nt,nt-Z-1)}}for(let O=0;O<8;O++){const G=O*27.1+A,J=Math.cos(G)*.46+.37*Math.sin(O*43.93+A*7);if(J<[.08,.3,-.06,.42][I]||O===(W===1?7:0))continue;const Q=.19+1.72*J,$=(O-3.5)*1.49;F($,8.9-Q*.5,-10.285,1.32,Q,.019,[12423776,8028813,9664083,2244684][I]),F($,8.9-Q,-10.302,1.34,.044,.042,Y)}const j=[5588796,3167085,9130028,2373695][I];if(I===3||I===1){F(0,3.36,-9.43,3.34,.21,1.77,j),F(0,3.49,-9.49,3.42,.081,1.77,N);for(const O of[-1.41,1.41])F(O,1.82,-10.18,.083,2.96,.081,_);F(0,3.08,-10.25,2.77,.42,.085,j),F(0,3.24,-10.31,2.51,.036,.048,11967850)}else for(const O of[-1.47,1.47])for(let G=0;G<5;G++)F(O,.69+.31*G,-9.23,.124,.24,2.12,j);for(const O of[-1,1]){for(let G=0;G<10;G++){const J=(G-4.5)*1.33,Q=O*10.25;u.set(J,0,Q).applyMatrix4(P);const $=(T-y.getBaseHeight(u.x,u.z))/z+.29;$<.21||(F(J,.015-$*.5,Q,1.3,$+.47,.118,G%3===0?6842984:7632501),G%4===1&&F(J,.245-$*.38,Q+O*.053,.08,$*.8,.09,5463653))}if(I===1||I===2){F(0,8.94,O*10.31,12.7,.25,.15,I===2?10642485:3167085);for(let G=-3;G<=3;G++)F(G*1.49,8.13,O*10.35,.18,1.77,.071,_)}}if(I<2){F(V*6.16,3,-.2,.214,5.27,18.48,_),F(V*6.29,3.42,-.2,.057,2.59,17.88,2506062);for(let O=-5;O<=5;O++)F(V*6.35,3.24,O*1.65,.142,4.82,.12,10200488);F(V*6.36,4.98,-.19,.59,.21,18.51,N)}if(I===3){const G=$=>{const tt=$/44*2-1;return[6.54*tt,9.51+1.72*(1-tt*tt)]};for(const $ of[-1,1]){const tt=i.length/3;for(let st=0;st<=44;st++){const[at,nt]=G(st);for(const it of[9.33,nt+.066])u.set(at,it,$*10.41).applyMatrix4(P),m(u,d.setHex(st%5===0?5662569:4411477));if(st){const it=tt+st*2;$>0?o.push(it-2,it,it-1,it,it+1,it-1):o.push(it-2,it-1,it,it,it-1,it+1)}}F(0,9.22,$*10.46,13.02,.28,.113,2708072);for(let st=-4;st<=4;st++){F(st*.92,9.93,$*10.44,.88,.46,.056,Y);for(let at=0;at<4;at++)F(st*.92,9.79+at*.1,$*10.49,.83,.046,.08,_)}}const J=i.length/3,Q=18;for(let $=0;$<=Q;$++)for(let tt=0;tt<=44;tt++){const[st,at]=G(tt),nt=($/Q-.5)*20.97,it=.5+.26*Math.sin(st*1.3+nt*.24+A)+.19*Math.sin(.65*nt-st*.6)+.07*Math.sin($*71+tt*32),ot=Math.pow(Math.abs(st)*.152,7)*(.023+.17*it),rt=.095+.24*it+ot;if(u.set(st,at+rt,nt).applyMatrix4(P),m(u,d.setHex(N).multiplyScalar(.82+.23*it)),!tt||!$)continue;const dt=J+$*45+tt;o.push(dt-44-2,dt-1,dt,dt-44-2,dt,dt-44-1)}for(const $ of[-1,1]){let tt=J+($>0?Q*45:0);const st=tt;for(let at=0;at<3;at++){const nt=i.length/3;for(let it=0;it<=44;it++){const[ot,rt]=G(it),dt=.5+.29*Math.sin(ot*1.22+A)+.14*Math.sin(ot*4.51+$);u.fromArray(i,3*(st+it));const lt=P.elements[13]+(rt+.025)*z;u.y=lt+(u.y-lt)*[.82,.34,-.24][at];const mt=$*[.124,.16,-.09][at]*(.61+dt*.63);if(u.x+=P.elements[8]*mt,u.z+=P.elements[10]*mt,m(u,d.setHex(N).multiplyScalar((.91+.14*dt)*(1-.17*at))),!it)continue;const ut=tt+it,ft=nt+it;$>0?o.push(ut-1,ft-1,ut,ut,ft-1,ft):o.push(ut-1,ut,ft-1,ut,ft,ft-1)}tt=nt}}for(const $ of[-1,1])F($*6.43,9.46,0,.26,.42,20.96,_),F($*6.47,9.71,0,.31,.113,20.99,N),F($*6.41,8.91,0,.17,.3,20.8,2708072);F(1.85,11.31,1.6,1.64,.43,6.65,_),F(1.85,11.56,1.6,1.72,.18,6.78,N);for(let $=0;$<4;$++)F(1.85,11.27+$*.071,-1.74,1.49,.044,.09,Y)}else{const O=i.length/3,G=20,J=34;for(let $=0;$<=J;$++)for(let tt=0;tt<=G;tt++){const st=(tt/G-.5)*13.18,at=($/J-.5)*21.07,nt=!$||!tt||$===J||tt===G,it=.45+.22*Math.sin(.71*st+A+.23*at)+.18*Math.cos(.85*at-.51*st)+.1*Math.sin(2.5*st+.39*at)+.06*Math.cos(4*at+.31*st),ot=tt===1||tt===G-1||$===1||$===J-1?.076*it:0,rt=nt?9.37+.12*it:9.545+.19*it+ot,dt=nt?.063*(it-.34):0;if(u.set(st+dt*Math.sign(st),rt,at+dt*Math.sign(at)).applyMatrix4(P),m(u,d.setHex(N).multiplyScalar(.91+.14*it)),!tt||!$)continue;const lt=O+$*(G+1)+tt;o.push(lt-G-2,lt-1,lt,lt-G-2,lt,lt-G-1)}for(const[$,tt,st]of[[O,1,G],[O+G,G+1,J],[O+J*(G+1)+G,-1,G],[O+J*(G+1),-G-1,J]]){let at=0;for(let nt=0;nt<=st;nt++){const it=$+nt*tt,ot=i.length/3;u.fromArray(i,3*it),u.y=T+(9.27+.06*Math.sin(nt*2+A))*z,m(u,d.setHex(11452109)),nt&&o.push(it-tt,it,ot,it-tt,ot,at),at=ot}}const Q=[2,1,3,2][I];for(let $=0;$<Q;$++){const tt=V*(I===3&&$?-3.6:3.6),st=($-(Q-1)/2)*(I===2?4:8.1)+Math.sin(A)*1.3,at=.58+I*.18;F(tt,9.52+at*.5,st,2.36,at,3.08,_);for(const nt of[-1,1]){F(tt,9.5+at*.52,st+nt*1.548,2.09,at*.72,.031,Y);for(let it=0;it<4;it++)F(tt,9.53+at*(.19+it*.17),st+nt*1.58,2.11,.041,.08,8030867)}F(tt,9.54+at,st,2.57,.08,3.31,Y),F(tt,9.62+at,st,2.53,.115,3.29,N),F(tt*.58,9.75,st,.86,.42,.82,_)}F(V*1.76,9.72,0,.52,.33,13,_),F(V*1.76,9.905,0,.54,.067,13.11,N);for(let $=0;$<2+I;$++){const tt=($-(1+I)*.5)*3.24,st=V*(I===3?-.45:-2.61);F(st,9.615,tt,3.37,.21,2.53,Y),F(st,9.74,tt,3.26,.148,2.43,I===1?4545641:N)}}for(const O of[-1,1]){const G=O*5.86,J=I===3?11.13:10.886;F(G,J,0,.104,.103,18.68,e?-1:4741472);for(let Q=-4;Q<=4;Q++){const $=Q*2.31;F(G,(10.38+J)*.5,$,.082,J-10.38,.082,e?-1:_),F(G,J-.067,$,.137,.138,.153,Y),I===3&&F(G,10.173,$,.221,.083,.243,_)}I===3&&F(G,10.161,0,.149,.146,18.785,3556938)}if(I===3||I===1){const O=I===3?3101544:9589802;F(0,1,-9.673,2.65,.97,.11,O),F(0,3.34,-9.76,3.06,.32,.41,O),F(0,3.16,-9.81,2.83,.052,.21,15389612);for(let G=-5;G<=5;G++)F(G*.235,1.01,-9.745,.038,.94,.07,_)}for(const O of[-1,1])F(O*1.31,1,-9.9,.137,1.24,.14,15838261),F(O*1.31,1.42,-9.9,.144,.137,.145,Y),F(O*5.8,1.21,-9.58,.8,1.67,.32,I%2?3241352:10958886),F(O*5.8,1.86,-9.76,.71,.11,.07,15655095);for(const O of[-1,1]){const G=O*3.31;for(const J of[-1,1]){const Q=G+J*.985;F(Q,.472,-8.94,.326,.18,1.84,Y),F(Q,.966,-8.94,.193,1.04,1.54,_),F(Q,1.524,-8.94,.247,.128,1.63,9345182),F(Q,1.71,-9.55,.29,.321,.233,Y),F(Q,1.74,-9.671,.216,.15,.022,3492436),F(Q,1.626,-9.677,.246,.042,.025,O===1?9030816:14762283),F(Q,.986,-9.74,.188,.83,.115,O===1?1926020:12008234),F(Q,1.87,-9.55,.295,.04,.241,N);const $=Q-J*.2;for(const tt of[-8.19,-6.83])F($,.948,tt,.072,1.125,.077,_);F($,1.517,-7.5,.098,.081,1.51,12360278)}F(G,.392,-9.91,1.86,.02,.133,14068571);for(let J=-4;J<=4;J++)F(G+J*.197,.395,-9.79,.112,.018,.054,10330780)}for(const O of[-1,1]){F(O*6.18,3.17,-7.82,.13,5.49,.13,9082261),F(O*6.32,3.17,-7.82,.055,5.49,.081,Y);for(let G=0;G<6;G++)F(O*6.22,.7+G,-7.82,.32,.039,.18,Y);F(O*3.38,.273,-10.26,5.63,.129,.074,13086066)}}h.dispose();const p=new St;p.setAttribute("position",new pt(i,3)),p.setAttribute("color",new pt(n,3)),p.setIndex(o),p.computeVertexNormals();const f=new et(p,new ht({vertexColors:!0,roughness:.89}));yo(f.material),f.castShadow=f.receiveShadow=!0;const g=new St;g.setAttribute("position",new pt(r,3)),g.setIndex(a),g.computeVertexNormals();const x=l.mesh(),w=g.attributes.normal,v=new U,b=new U;let S=0;for(const{first:k,last:P}of c){for(let A=k;A<P;A++,S++){const z=r[A*3],T=r[A*3+2],R=r[A*3+1]-y.getBaseHeight(z,T);if(R>.29)continue;v.set(y.getBaseHeight(z-1,T)-y.getBaseHeight(z+1,T),2,y.getBaseHeight(z,T-1)-y.getBaseHeight(z,T+1)).normalize();const C=1-L.smoothstep(R,.026,.29);b.fromBufferAttribute(w,A).lerp(v,C).normalize(),w.setXYZ(A,b.x,b.y,b.z),x.geometry.attributes.normal.setXYZ(S,b.x,b.y,b.z)}S+=4}const M=new et(g,y.mesh.material);return M.receiveShadow=!0,[f,M,x]}function bo(y){switch(y){case"service":return 1.76;case"unclassified":case"residential":return 2.51;case"trunk":return 5.8;case"secondary":return 4.38;default:return 3.3}}function Ol(y,t){let s=54102;const e=()=>((s=Math.imul(s,1664525)+1013904223)>>>0)/4294967296,i=new Map,n=(a,l)=>Math.floor(a/48)*65536+Math.floor(l/48),o=y.flatMap(({kind:a,pts:l})=>{const c=[];for(let h=1;h<l.length;h++){const[u,,d]=l[h-1],[m,,p]=l[h],f=Math.hypot(u-m,d-p);if(f<.01)continue;const g=bo(a)+1.42,x={x:u,z:d,d:f,c:(m-u)/f,s:(p-d)/f,r:g};for(let v=Math.floor((Math.min(u,m)-g)/48);v<=Math.floor((Math.max(u,m)+g)/48);v++)for(let b=Math.floor((Math.min(d,p)-g)/48);b<=Math.floor((Math.max(d,p)+g)/48);b++){const S=v*65536+b;i.has(S)||i.set(S,[]),i.get(S).push(x)}if(f<33||Math.max(Math.abs(u),Math.abs(d))>3330)continue;const w=Math.abs(u-1070)<350&&Math.abs(d+1390)<245;c.push({x:u,z:d,d:f,c:(m-u)/f,s:(p-d)/f,r:bo(a),rank:e()+(w?1:0)})}return c}).sort((a,l)=>l.rank-a.rank);let r=0;for(const{x:a,z:l,d:c,c:h,s:u,r:d}of o){const m=7.34+5.8*e(),p=Math.min(3+Math.floor(e()*7),Math.floor((c-19)/m)),f=(e()>.5?-1:1)*(d+3.3+e()*4.4),g=10+(c-20-(p-1)*m)*e(),x=.84+e()*.53,w=e()<.39,v=e()*6.283,b=p*m;for(let S=0;S<p;S++){const M=S*m/b*4.1+v,k=g+m*S+(w?.97:3.8)*(e()-.5),P=w?.45*e():1.67+1.41*Math.sin(M)+2.3*e(),A=f+P*Math.sign(f);if(e()<(w?.08:.21))continue;const z=a+h*k-u*A,T=l+u*k+h*A;if(i.get(n(z,T))?.some(C=>{const B=z-C.x,D=T-C.z,E=Math.max(0,Math.min(C.d,B*C.c+D*C.s));return(B-C.c*E)**2+(D-C.s*E)**2<C.r**2}))continue;const R=w?.71+.51*e():.41+.76*e()+.09*Math.cos(M);if(t(z,T,x*R,e()*Math.PI*2)&&r++,r>=1380)return}}}function Qi(y,t,s,e,i,n){const o=y.image.width,r=t/o,a=y.image.data;for(const l of s){const c=l.elements,h=o*.5+c[12]/r-.5,u=o*.5+c[14]/r-.5,d=Math.hypot(c[0],c[2],c[8],c[10])*.7071*i,m=Math.hypot(.83,d/r),p=n*Math.min(1,d/(.42*r)),f=2*e*Math.abs(c[5])*p;for(let g=Math.max(0,Math.ceil(u-m));g<=Math.min(o-1,u+m);g++)for(let x=Math.max(0,Math.ceil(h-m));x<=Math.min(o-1,h+m);x++){const w=1-((x-h)**2+(g-u)**2)/(m*m);if(w<=0)continue;const v=(g*o+x)*2;a[v]=Math.max(a[v],Math.round(61*p*w)),a[v+1]=Math.max(a[v+1],Math.min(255,Math.round(f*Math.sqrt(w))))}}y.needsUpdate=!0}function Wl(y,t,s,e){const i=t?1024:2048,n=new Uint8Array(i*i*2),o=y/i,r=y*.5,a=m=>Math.max(0,Math.floor((m+r)/o)),l=m=>Math.min(i,Math.ceil((m+r)/o));function c(m,p,f,g,x,w,v,b,S=0){const M=Math.abs(x)*f+Math.abs(w)*g+v,k=Math.abs(w)*f+Math.abs(x)*g+v,P=l(m+M),A=l(p+k),z=a(m-M);for(let T=a(p-k);T<A;T++){const R=(T+.5)*o-r-p;for(let C=z;C<P;C++){const B=(C+.5)*o-r-m,D=Math.max(Math.abs(B*x-R*w)-f,0),E=Math.max(Math.abs(B*w+R*x)-g,0),F=Math.max(0,1-(D*D+E*E)/(v*v)),I=(T*i+C)*2;n[I]=Math.max(n[I],b*F*F),S&&D*D+E*E<o*o*.14&&(n[I+1]=Math.max(n[I+1],Math.min(255,Math.round(S*2))))}}}const h=new Map,u=([m,,p])=>Math.round(m/3)+"/"+Math.round(p/3);for(const{pts:m}of s.roads)for(const p of m)h.set(u(p),(h.get(u(p))??0)+1);for(const{kind:m,pts:p}of s.roads){if(p.length<2)continue;const f=m==="service"||m==="residential"||m==="unclassified",g=bo(m),x=h.get(u(p[0]))===1,w=h.get(u(p[p.length-1]))===1,v=[0];for(let M=1;M<p.length;M++)v.push(v[M-1]+Math.hypot(p[M][0]-p[M-1][0],p[M][2]-p[M-1][2]));const b=v[v.length-1],S=Math.min(b*.39,74);for(let M=1;M<p.length;M++){const[k,,P]=p[M-1],[A,,z]=p[M],T=v[M]-v[M-1];if(T<.1)continue;const R=(A-k)/T,C=(P-z)/T,B=Math.ceil(T/13),D=T/B;for(let E=0;E<B;E++){const F=(E+.5)*D,I=v[M-1]+F,_=Math.min(1,x?I/S:1,w?(b-I)/S:1),N=k+F*R,Y=P-F*C,V=.13*Math.sin(N*.025+Y*.013)+.074*Math.sin(N*.041-Y*.043),H=.86-.061*Math.sin(I*.086+P)+V,X=(.09+.91*_*_*(3-2*_))*H*(f?.81:1),W=f?1.64:2.65;c(N,Y,D*.5,g+W,R,C,2.7+o*.53,(f?62:77)*X),c(N,Y,D*.5,g+.42+V*1.27,R,C,o*.83,166*X);for(const K of[-1,1])c(N+K*C*g*.46,Y+K*R*g*.46,D*.5,g*.31,R,C,o*.54,Math.min(249,239*X))}}}for(const[m,,p,f,g,x,w]of s.buildings){const v=Math.cos(w),b=-Math.sin(w),S=.68+.29*Math.sin(.087*m+.047*p);c(m,p,f*.5,x*.5,v,b,Math.min(6.5,2.8+.18*g),161,g);const k=(Math.sin(.69*m+1.1*p)>0?1:-1)*(Math.min(f,x)*.5+6),P=m+k*(f>x?b:v),A=p+k*(f>x?v:-b),z=Math.max(f,x)*.5+5;c(P,A,f>x?z:3.7,f>x?3.7:z,v,b,7,156*S)}for(const m of e){const p=.68+.29*Math.cos(.11*m.x+.19*m.z),f=m.owner.startsWith("station-"),g=f?-1:1;c(m.x,m.z,m.w,m.d,m.c,m.s,2.46,83);const x=g*(m.d+1.24);c(m.x+x*m.s,m.z+x*m.c,m.w*(f?.78:.48),1.8,m.c,m.s,3.3+p*2.4,(f?111:87)*p)}const d=new ee(n,i,i,Ha);return d.magFilter=Wt,d.minFilter=yn,d.generateMipmaps=!0,d.anisotropy=t?1:2,d.needsUpdate=!0,d}class Oi extends Oa{constructor(t){super(t),this.dracoLoader=null,this.ktx2Loader=null,this.meshoptDecoder=null,this.pluginCallbacks=[],this.register(function(s){return new Xl(s)}),this.register(function(s){return new ql(s)}),this.register(function(s){return new ic(s)}),this.register(function(s){return new oc(s)}),this.register(function(s){return new nc(s)}),this.register(function(s){return new Kl(s)}),this.register(function(s){return new $l(s)}),this.register(function(s){return new Ql(s)}),this.register(function(s){return new Jl(s)}),this.register(function(s){return new Yl(s)}),this.register(function(s){return new tc(s)}),this.register(function(s){return new Zl(s)}),this.register(function(s){return new sc(s)}),this.register(function(s){return new ec(s)}),this.register(function(s){return new jl(s)}),this.register(function(s){return new ac(s)}),this.register(function(s){return new rc(s)})}load(t,s,e,i){const n=this;let o;if(this.resourcePath!=="")o=this.resourcePath;else if(this.path!==""){const l=oi.extractUrlBase(t);o=oi.resolveURL(l,this.path)}else o=oi.extractUrlBase(t);this.manager.itemStart(t);const r=function(l){i?i(l):console.error(l),n.manager.itemError(t),n.manager.itemEnd(t)},a=new An(this.manager);a.setPath(this.path),a.setResponseType("arraybuffer"),a.setRequestHeader(this.requestHeader),a.setWithCredentials(this.withCredentials),a.load(t,function(l){try{n.parse(l,o,function(c){s(c),n.manager.itemEnd(t)},r)}catch(c){r(c)}},e,r)}setDRACOLoader(t){return this.dracoLoader=t,this}setKTX2Loader(t){return this.ktx2Loader=t,this}setMeshoptDecoder(t){return this.meshoptDecoder=t,this}register(t){return this.pluginCallbacks.indexOf(t)===-1&&this.pluginCallbacks.push(t),this}unregister(t){return this.pluginCallbacks.indexOf(t)!==-1&&this.pluginCallbacks.splice(this.pluginCallbacks.indexOf(t),1),this}parse(t,s,e,i){let n;const o={},r={},a=new TextDecoder;if(typeof t=="string")n=JSON.parse(t);else if(t instanceof ArrayBuffer)if(a.decode(new Uint8Array(t,0,4))===Yn){try{o[Mt.KHR_BINARY_GLTF]=new lc(t)}catch(h){i&&i(h);return}n=JSON.parse(o[Mt.KHR_BINARY_GLTF].content)}else n=JSON.parse(a.decode(t));else n=t;if(n.asset===void 0||n.asset.version[0]<2){i&&i(new Error("THREE.GLTFLoader: Unsupported asset. glTF versions >=2.0 are supported."));return}const l=new bc(n,{path:s||this.resourcePath||"",crossOrigin:this.crossOrigin,requestHeader:this.requestHeader,manager:this.manager,ktx2Loader:this.ktx2Loader,meshoptDecoder:this.meshoptDecoder});l.fileLoader.setRequestHeader(this.requestHeader);for(let c=0;c<this.pluginCallbacks.length;c++){const h=this.pluginCallbacks[c](l);h.name||console.error("THREE.GLTFLoader: Invalid plugin found: missing name"),r[h.name]=h,o[h.name]=!0}if(n.extensionsUsed)for(let c=0;c<n.extensionsUsed.length;++c){const h=n.extensionsUsed[c],u=n.extensionsRequired||[];switch(h){case Mt.KHR_MATERIALS_UNLIT:o[h]=new Vl;break;case Mt.KHR_DRACO_MESH_COMPRESSION:o[h]=new cc(n,this.dracoLoader);break;case Mt.KHR_TEXTURE_TRANSFORM:o[h]=new hc;break;case Mt.KHR_MESH_QUANTIZATION:o[h]=new uc;break;default:u.indexOf(h)>=0&&r[h]===void 0&&console.warn('THREE.GLTFLoader: Unknown extension "'+h+'".')}}l.setExtensions(o),l.setPlugins(r),l.parse(e,i)}parseAsync(t,s){const e=this;return new Promise(function(i,n){e.parse(t,s,i,n)})}}function Gl(){let y={};return{get:function(t){return y[t]},add:function(t,s){y[t]=s},remove:function(t){delete y[t]},removeAll:function(){y={}}}}const Mt={KHR_BINARY_GLTF:"KHR_binary_glTF",KHR_DRACO_MESH_COMPRESSION:"KHR_draco_mesh_compression",KHR_LIGHTS_PUNCTUAL:"KHR_lights_punctual",KHR_MATERIALS_CLEARCOAT:"KHR_materials_clearcoat",KHR_MATERIALS_DISPERSION:"KHR_materials_dispersion",KHR_MATERIALS_IOR:"KHR_materials_ior",KHR_MATERIALS_SHEEN:"KHR_materials_sheen",KHR_MATERIALS_SPECULAR:"KHR_materials_specular",KHR_MATERIALS_TRANSMISSION:"KHR_materials_transmission",KHR_MATERIALS_IRIDESCENCE:"KHR_materials_iridescence",KHR_MATERIALS_ANISOTROPY:"KHR_materials_anisotropy",KHR_MATERIALS_UNLIT:"KHR_materials_unlit",KHR_MATERIALS_VOLUME:"KHR_materials_volume",KHR_TEXTURE_BASISU:"KHR_texture_basisu",KHR_TEXTURE_TRANSFORM:"KHR_texture_transform",KHR_MESH_QUANTIZATION:"KHR_mesh_quantization",KHR_MATERIALS_EMISSIVE_STRENGTH:"KHR_materials_emissive_strength",EXT_MATERIALS_BUMP:"EXT_materials_bump",EXT_TEXTURE_WEBP:"EXT_texture_webp",EXT_TEXTURE_AVIF:"EXT_texture_avif",EXT_MESHOPT_COMPRESSION:"EXT_meshopt_compression",EXT_MESH_GPU_INSTANCING:"EXT_mesh_gpu_instancing"};class jl{constructor(t){this.parser=t,this.name=Mt.KHR_LIGHTS_PUNCTUAL,this.cache={refs:{},uses:{}}}_markDefs(){const t=this.parser,s=this.parser.json.nodes||[];for(let e=0,i=s.length;e<i;e++){const n=s[e];n.extensions&&n.extensions[this.name]&&n.extensions[this.name].light!==void 0&&t._addNodeRef(this.cache,n.extensions[this.name].light)}}_loadLight(t){const s=this.parser,e="light:"+t;let i=s.cache.get(e);if(i)return i;const n=s.json,a=((n.extensions&&n.extensions[this.name]||{}).lights||[])[t];let l;const c=new vt(16777215);a.color!==void 0&&c.setRGB(a.color[0],a.color[1],a.color[2],Ve);const h=a.range!==void 0?a.range:0;switch(a.type){case"directional":l=new bn(c),l.target.position.set(0,0,-1),l.add(l.target);break;case"point":l=new mo(c),l.distance=h;break;case"spot":l=new Wa(c),l.distance=h,a.spot=a.spot||{},a.spot.innerConeAngle=a.spot.innerConeAngle!==void 0?a.spot.innerConeAngle:0,a.spot.outerConeAngle=a.spot.outerConeAngle!==void 0?a.spot.outerConeAngle:Math.PI/4,l.angle=a.spot.outerConeAngle,l.penumbra=1-a.spot.innerConeAngle/a.spot.outerConeAngle,l.target.position.set(0,0,-1),l.add(l.target);break;default:throw new Error("THREE.GLTFLoader: Unexpected light type: "+a.type)}return l.position.set(0,0,0),l.decay=2,Oe(l,a),a.intensity!==void 0&&(l.intensity=a.intensity),l.name=s.createUniqueName(a.name||"light_"+t),i=Promise.resolve(l),s.cache.add(e,i),i}getDependency(t,s){if(t==="light")return this._loadLight(s)}createNodeAttachment(t){const s=this,e=this.parser,n=e.json.nodes[t],r=(n.extensions&&n.extensions[this.name]||{}).light;return r===void 0?null:this._loadLight(r).then(function(a){return e._getNodeRef(s.cache,r,a)})}}class Vl{constructor(){this.name=Mt.KHR_MATERIALS_UNLIT}getMaterialType(){return qt}extendParams(t,s,e){const i=[];t.color=new vt(1,1,1),t.opacity=1;const n=s.pbrMetallicRoughness;if(n){if(Array.isArray(n.baseColorFactor)){const o=n.baseColorFactor;t.color.setRGB(o[0],o[1],o[2],Ve),t.opacity=o[3]}n.baseColorTexture!==void 0&&i.push(e.assignTexture(t,"map",n.baseColorTexture,Zt))}return Promise.all(i)}}class Yl{constructor(t){this.parser=t,this.name=Mt.KHR_MATERIALS_EMISSIVE_STRENGTH}extendMaterialParams(t,s){const i=this.parser.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=i.extensions[this.name].emissiveStrength;return n!==void 0&&(s.emissiveIntensity=n),Promise.resolve()}}class Xl{constructor(t){this.parser=t,this.name=Mt.KHR_MATERIALS_CLEARCOAT}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:he}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[],o=i.extensions[this.name];if(o.clearcoatFactor!==void 0&&(s.clearcoat=o.clearcoatFactor),o.clearcoatTexture!==void 0&&n.push(e.assignTexture(s,"clearcoatMap",o.clearcoatTexture)),o.clearcoatRoughnessFactor!==void 0&&(s.clearcoatRoughness=o.clearcoatRoughnessFactor),o.clearcoatRoughnessTexture!==void 0&&n.push(e.assignTexture(s,"clearcoatRoughnessMap",o.clearcoatRoughnessTexture)),o.clearcoatNormalTexture!==void 0&&(n.push(e.assignTexture(s,"clearcoatNormalMap",o.clearcoatNormalTexture)),o.clearcoatNormalTexture.scale!==void 0)){const r=o.clearcoatNormalTexture.scale;s.clearcoatNormalScale=new At(r,r)}return Promise.all(n)}}class ql{constructor(t){this.parser=t,this.name=Mt.KHR_MATERIALS_DISPERSION}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:he}extendMaterialParams(t,s){const i=this.parser.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=i.extensions[this.name];return s.dispersion=n.dispersion!==void 0?n.dispersion:0,Promise.resolve()}}class Zl{constructor(t){this.parser=t,this.name=Mt.KHR_MATERIALS_IRIDESCENCE}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:he}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[],o=i.extensions[this.name];return o.iridescenceFactor!==void 0&&(s.iridescence=o.iridescenceFactor),o.iridescenceTexture!==void 0&&n.push(e.assignTexture(s,"iridescenceMap",o.iridescenceTexture)),o.iridescenceIor!==void 0&&(s.iridescenceIOR=o.iridescenceIor),s.iridescenceThicknessRange===void 0&&(s.iridescenceThicknessRange=[100,400]),o.iridescenceThicknessMinimum!==void 0&&(s.iridescenceThicknessRange[0]=o.iridescenceThicknessMinimum),o.iridescenceThicknessMaximum!==void 0&&(s.iridescenceThicknessRange[1]=o.iridescenceThicknessMaximum),o.iridescenceThicknessTexture!==void 0&&n.push(e.assignTexture(s,"iridescenceThicknessMap",o.iridescenceThicknessTexture)),Promise.all(n)}}class Kl{constructor(t){this.parser=t,this.name=Mt.KHR_MATERIALS_SHEEN}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:he}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[];s.sheenColor=new vt(0,0,0),s.sheenRoughness=0,s.sheen=1;const o=i.extensions[this.name];if(o.sheenColorFactor!==void 0){const r=o.sheenColorFactor;s.sheenColor.setRGB(r[0],r[1],r[2],Ve)}return o.sheenRoughnessFactor!==void 0&&(s.sheenRoughness=o.sheenRoughnessFactor),o.sheenColorTexture!==void 0&&n.push(e.assignTexture(s,"sheenColorMap",o.sheenColorTexture,Zt)),o.sheenRoughnessTexture!==void 0&&n.push(e.assignTexture(s,"sheenRoughnessMap",o.sheenRoughnessTexture)),Promise.all(n)}}class $l{constructor(t){this.parser=t,this.name=Mt.KHR_MATERIALS_TRANSMISSION}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:he}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[],o=i.extensions[this.name];return o.transmissionFactor!==void 0&&(s.transmission=o.transmissionFactor),o.transmissionTexture!==void 0&&n.push(e.assignTexture(s,"transmissionMap",o.transmissionTexture)),Promise.all(n)}}class Ql{constructor(t){this.parser=t,this.name=Mt.KHR_MATERIALS_VOLUME}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:he}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[],o=i.extensions[this.name];s.thickness=o.thicknessFactor!==void 0?o.thicknessFactor:0,o.thicknessTexture!==void 0&&n.push(e.assignTexture(s,"thicknessMap",o.thicknessTexture)),s.attenuationDistance=o.attenuationDistance||1/0;const r=o.attenuationColor||[1,1,1];return s.attenuationColor=new vt().setRGB(r[0],r[1],r[2],Ve),Promise.all(n)}}class Jl{constructor(t){this.parser=t,this.name=Mt.KHR_MATERIALS_IOR}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:he}extendMaterialParams(t,s){const i=this.parser.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=i.extensions[this.name];return s.ior=n.ior!==void 0?n.ior:1.5,Promise.resolve()}}class tc{constructor(t){this.parser=t,this.name=Mt.KHR_MATERIALS_SPECULAR}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:he}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[],o=i.extensions[this.name];s.specularIntensity=o.specularFactor!==void 0?o.specularFactor:1,o.specularTexture!==void 0&&n.push(e.assignTexture(s,"specularIntensityMap",o.specularTexture));const r=o.specularColorFactor||[1,1,1];return s.specularColor=new vt().setRGB(r[0],r[1],r[2],Ve),o.specularColorTexture!==void 0&&n.push(e.assignTexture(s,"specularColorMap",o.specularColorTexture,Zt)),Promise.all(n)}}class ec{constructor(t){this.parser=t,this.name=Mt.EXT_MATERIALS_BUMP}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:he}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[],o=i.extensions[this.name];return s.bumpScale=o.bumpFactor!==void 0?o.bumpFactor:1,o.bumpTexture!==void 0&&n.push(e.assignTexture(s,"bumpMap",o.bumpTexture)),Promise.all(n)}}class sc{constructor(t){this.parser=t,this.name=Mt.KHR_MATERIALS_ANISOTROPY}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:he}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[],o=i.extensions[this.name];return o.anisotropyStrength!==void 0&&(s.anisotropy=o.anisotropyStrength),o.anisotropyRotation!==void 0&&(s.anisotropyRotation=o.anisotropyRotation),o.anisotropyTexture!==void 0&&n.push(e.assignTexture(s,"anisotropyMap",o.anisotropyTexture)),Promise.all(n)}}class ic{constructor(t){this.parser=t,this.name=Mt.KHR_TEXTURE_BASISU}loadTexture(t){const s=this.parser,e=s.json,i=e.textures[t];if(!i.extensions||!i.extensions[this.name])return null;const n=i.extensions[this.name],o=s.options.ktx2Loader;if(!o){if(e.extensionsRequired&&e.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures");return null}return s.loadTextureImage(t,n.source,o)}}class oc{constructor(t){this.parser=t,this.name=Mt.EXT_TEXTURE_WEBP,this.isSupported=null}loadTexture(t){const s=this.name,e=this.parser,i=e.json,n=i.textures[t];if(!n.extensions||!n.extensions[s])return null;const o=n.extensions[s],r=i.images[o.source];let a=e.textureLoader;if(r.uri){const l=e.options.manager.getHandler(r.uri);l!==null&&(a=l)}return this.detectSupport().then(function(l){if(l)return e.loadTextureImage(t,o.source,a);if(i.extensionsRequired&&i.extensionsRequired.indexOf(s)>=0)throw new Error("THREE.GLTFLoader: WebP required by asset but unsupported.");return e.loadTexture(t)})}detectSupport(){return this.isSupported||(this.isSupported=new Promise(function(t){const s=new Image;s.src="data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA",s.onload=s.onerror=function(){t(s.height===1)}})),this.isSupported}}class nc{constructor(t){this.parser=t,this.name=Mt.EXT_TEXTURE_AVIF,this.isSupported=null}loadTexture(t){const s=this.name,e=this.parser,i=e.json,n=i.textures[t];if(!n.extensions||!n.extensions[s])return null;const o=n.extensions[s],r=i.images[o.source];let a=e.textureLoader;if(r.uri){const l=e.options.manager.getHandler(r.uri);l!==null&&(a=l)}return this.detectSupport().then(function(l){if(l)return e.loadTextureImage(t,o.source,a);if(i.extensionsRequired&&i.extensionsRequired.indexOf(s)>=0)throw new Error("THREE.GLTFLoader: AVIF required by asset but unsupported.");return e.loadTexture(t)})}detectSupport(){return this.isSupported||(this.isSupported=new Promise(function(t){const s=new Image;s.src="data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAABcAAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQAMAAAAABNjb2xybmNseAACAAIABoAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAAB9tZGF0EgAKCBgABogQEDQgMgkQAAAAB8dSLfI=",s.onload=s.onerror=function(){t(s.height===1)}})),this.isSupported}}class ac{constructor(t){this.name=Mt.EXT_MESHOPT_COMPRESSION,this.parser=t}loadBufferView(t){const s=this.parser.json,e=s.bufferViews[t];if(e.extensions&&e.extensions[this.name]){const i=e.extensions[this.name],n=this.parser.getDependency("buffer",i.buffer),o=this.parser.options.meshoptDecoder;if(!o||!o.supported){if(s.extensionsRequired&&s.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files");return null}return n.then(function(r){const a=i.byteOffset||0,l=i.byteLength||0,c=i.count,h=i.byteStride,u=new Uint8Array(r,a,l);return o.decodeGltfBufferAsync?o.decodeGltfBufferAsync(c,h,u,i.mode,i.filter).then(function(d){return d.buffer}):o.ready.then(function(){const d=new ArrayBuffer(c*h);return o.decodeGltfBuffer(new Uint8Array(d),c,h,u,i.mode,i.filter),d})})}else return null}}class rc{constructor(t){this.name=Mt.EXT_MESH_GPU_INSTANCING,this.parser=t}createNodeMesh(t){const s=this.parser.json,e=s.nodes[t];if(!e.extensions||!e.extensions[this.name]||e.mesh===void 0)return null;const i=s.meshes[e.mesh];for(const l of i.primitives)if(l.mode!==be.TRIANGLES&&l.mode!==be.TRIANGLE_STRIP&&l.mode!==be.TRIANGLE_FAN&&l.mode!==void 0)return null;const o=e.extensions[this.name].attributes,r=[],a={};for(const l in o)r.push(this.parser.getDependency("accessor",o[l]).then(c=>(a[l]=c,a[l])));return r.length<1?null:(r.push(this.parser.createNodeMesh(t)),Promise.all(r).then(l=>{const c=l.pop(),h=c.isGroup?c.children:[c],u=l[0].count,d=[];for(const m of h){const p=new xt,f=new U,g=new Gt,x=new U(1,1,1),w=new Xt(m.geometry,m.material,u);for(let v=0;v<u;v++)a.TRANSLATION&&f.fromBufferAttribute(a.TRANSLATION,v),a.ROTATION&&g.fromBufferAttribute(a.ROTATION,v),a.SCALE&&x.fromBufferAttribute(a.SCALE,v),w.setMatrixAt(v,p.compose(f,g,x));for(const v in a)if(v==="_COLOR_0"){const b=a[v];w.instanceColor=new go(b.array,b.itemSize,b.normalized)}else v!=="TRANSLATION"&&v!=="ROTATION"&&v!=="SCALE"&&m.geometry.setAttribute(v,a[v]);Fe.prototype.copy.call(w,m),this.parser.assignFinalMaterial(w),d.push(w)}return c.isGroup?(c.clear(),c.add(...d),c):d[0]}))}}const Yn="glTF",qs=12,Ko={JSON:1313821514,BIN:5130562};class lc{constructor(t){this.name=Mt.KHR_BINARY_GLTF,this.content=null,this.body=null;const s=new DataView(t,0,qs),e=new TextDecoder;if(this.header={magic:e.decode(new Uint8Array(t.slice(0,4))),version:s.getUint32(4,!0),length:s.getUint32(8,!0)},this.header.magic!==Yn)throw new Error("THREE.GLTFLoader: Unsupported glTF-Binary header.");if(this.header.version<2)throw new Error("THREE.GLTFLoader: Legacy binary file detected.");const i=this.header.length-qs,n=new DataView(t,qs);let o=0;for(;o<i;){const r=n.getUint32(o,!0);o+=4;const a=n.getUint32(o,!0);if(o+=4,a===Ko.JSON){const l=new Uint8Array(t,qs+o,r);this.content=e.decode(l)}else if(a===Ko.BIN){const l=qs+o;this.body=t.slice(l,l+r)}o+=r}if(this.content===null)throw new Error("THREE.GLTFLoader: JSON content not found.")}}class cc{constructor(t,s){if(!s)throw new Error("THREE.GLTFLoader: No DRACOLoader instance provided.");this.name=Mt.KHR_DRACO_MESH_COMPRESSION,this.json=t,this.dracoLoader=s,this.dracoLoader.preload()}decodePrimitive(t,s){const e=this.json,i=this.dracoLoader,n=t.extensions[this.name].bufferView,o=t.extensions[this.name].attributes,r={},a={},l={};for(const c in o){const h=Mo[c]||c.toLowerCase();r[h]=o[c]}for(const c in t.attributes){const h=Mo[c]||c.toLowerCase();if(o[c]!==void 0){const u=e.accessors[t.attributes[c]],d=Es[u.componentType];l[h]=d.name,a[h]=u.normalized===!0}}return s.getDependency("bufferView",n).then(function(c){return new Promise(function(h,u){i.decodeDracoFile(c,function(d){for(const m in d.attributes){const p=d.attributes[m],f=a[m];f!==void 0&&(p.normalized=f)}h(d)},r,l,Ve,u)})})}}class hc{constructor(){this.name=Mt.KHR_TEXTURE_TRANSFORM}extendTexture(t,s){return(s.texCoord===void 0||s.texCoord===t.channel)&&s.offset===void 0&&s.rotation===void 0&&s.scale===void 0||(t=t.clone(),s.texCoord!==void 0&&(t.channel=s.texCoord),s.offset!==void 0&&t.offset.fromArray(s.offset),s.rotation!==void 0&&(t.rotation=s.rotation),s.scale!==void 0&&t.repeat.fromArray(s.scale),t.needsUpdate=!0),t}}class uc{constructor(){this.name=Mt.KHR_MESH_QUANTIZATION}}class Xn extends ir{constructor(t,s,e,i){super(t,s,e,i)}copySampleValue_(t){const s=this.resultBuffer,e=this.sampleValues,i=this.valueSize,n=t*i*3+i;for(let o=0;o!==i;o++)s[o]=e[n+o];return s}interpolate_(t,s,e,i){const n=this.resultBuffer,o=this.sampleValues,r=this.valueSize,a=r*2,l=r*3,c=i-s,h=(e-s)/c,u=h*h,d=u*h,m=t*l,p=m-l,f=-2*d+3*u,g=d-u,x=1-f,w=g-u+h;for(let v=0;v!==r;v++){const b=o[p+v+r],S=o[p+v+a]*c,M=o[m+v+r],k=o[m+v]*c;n[v]=x*b+w*S+f*M+g*k}return n}}const dc=new Gt;class fc extends Xn{interpolate_(t,s,e,i){const n=super.interpolate_(t,s,e,i);return dc.fromArray(n).normalize().toArray(n),n}}const be={POINTS:0,LINES:1,LINE_LOOP:2,LINE_STRIP:3,TRIANGLES:4,TRIANGLE_STRIP:5,TRIANGLE_FAN:6},Es={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},$o={9728:ss,9729:Wt,9984:Ya,9985:Va,9986:ja,9987:je},Qo={33071:Be,33648:Xa,10497:Lt},Ji={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16},Mo={POSITION:"position",NORMAL:"normal",TANGENT:"tangent",TEXCOORD_0:"uv",TEXCOORD_1:"uv1",TEXCOORD_2:"uv2",TEXCOORD_3:"uv3",COLOR_0:"color",WEIGHTS_0:"skinWeight",JOINTS_0:"skinIndex"},Ke={scale:"scale",translation:"position",rotation:"quaternion",weights:"morphTargetInfluences"},pc={CUBICSPLINE:void 0,LINEAR:Rn,STEP:sr},to={OPAQUE:"OPAQUE",MASK:"MASK",BLEND:"BLEND"};function mc(y){return y.DefaultMaterial===void 0&&(y.DefaultMaterial=new ht({color:16777215,emissive:0,metalness:1,roughness:1,transparent:!1,depthTest:!0,side:Ln})),y.DefaultMaterial}function cs(y,t,s){for(const e in s.extensions)y[e]===void 0&&(t.userData.gltfExtensions=t.userData.gltfExtensions||{},t.userData.gltfExtensions[e]=s.extensions[e])}function Oe(y,t){t.extras!==void 0&&(typeof t.extras=="object"?Object.assign(y.userData,t.extras):console.warn("THREE.GLTFLoader: Ignoring primitive type .extras, "+t.extras))}function gc(y,t,s){let e=!1,i=!1,n=!1;for(let l=0,c=t.length;l<c;l++){const h=t[l];if(h.POSITION!==void 0&&(e=!0),h.NORMAL!==void 0&&(i=!0),h.COLOR_0!==void 0&&(n=!0),e&&i&&n)break}if(!e&&!i&&!n)return Promise.resolve(y);const o=[],r=[],a=[];for(let l=0,c=t.length;l<c;l++){const h=t[l];if(e){const u=h.POSITION!==void 0?s.getDependency("accessor",h.POSITION):y.attributes.position;o.push(u)}if(i){const u=h.NORMAL!==void 0?s.getDependency("accessor",h.NORMAL):y.attributes.normal;r.push(u)}if(n){const u=h.COLOR_0!==void 0?s.getDependency("accessor",h.COLOR_0):y.attributes.color;a.push(u)}}return Promise.all([Promise.all(o),Promise.all(r),Promise.all(a)]).then(function(l){const c=l[0],h=l[1],u=l[2];return e&&(y.morphAttributes.position=c),i&&(y.morphAttributes.normal=h),n&&(y.morphAttributes.color=u),y.morphTargetsRelative=!0,y})}function vc(y,t){if(y.updateMorphTargets(),t.weights!==void 0)for(let s=0,e=t.weights.length;s<e;s++)y.morphTargetInfluences[s]=t.weights[s];if(t.extras&&Array.isArray(t.extras.targetNames)){const s=t.extras.targetNames;if(y.morphTargetInfluences.length===s.length){y.morphTargetDictionary={};for(let e=0,i=s.length;e<i;e++)y.morphTargetDictionary[s[e]]=e}else console.warn("THREE.GLTFLoader: Invalid extras.targetNames length. Ignoring names.")}}function xc(y){let t;const s=y.extensions&&y.extensions[Mt.KHR_DRACO_MESH_COMPRESSION];if(s?t="draco:"+s.bufferView+":"+s.indices+":"+eo(s.attributes):t=y.indices+":"+eo(y.attributes)+":"+y.mode,y.targets!==void 0)for(let e=0,i=y.targets.length;e<i;e++)t+=":"+eo(y.targets[e]);return t}function eo(y){let t="";const s=Object.keys(y).sort();for(let e=0,i=s.length;e<i;e++)t+=s[e]+":"+y[s[e]]+";";return t}function So(y){switch(y){case Int8Array:return 1/127;case Uint8Array:return 1/255;case Int16Array:return 1/32767;case Uint16Array:return 1/65535;default:throw new Error("THREE.GLTFLoader: Unsupported normalized accessor component type.")}}function wc(y){return y.search(/\.jpe?g($|\?)/i)>0||y.search(/^data\:image\/jpeg/)===0?"image/jpeg":y.search(/\.webp($|\?)/i)>0||y.search(/^data\:image\/webp/)===0?"image/webp":y.search(/\.ktx2($|\?)/i)>0||y.search(/^data\:image\/ktx2/)===0?"image/ktx2":"image/png"}const yc=new xt;class bc{constructor(t={},s={}){this.json=t,this.extensions={},this.plugins={},this.options=s,this.cache=new Gl,this.associations=new Map,this.primitiveCache={},this.nodeCache={},this.meshCache={refs:{},uses:{}},this.cameraCache={refs:{},uses:{}},this.lightCache={refs:{},uses:{}},this.sourceCache={},this.textureCache={},this.nodeNamesUsed={};let e=!1,i=-1,n=!1,o=-1;if(typeof navigator<"u"){const r=navigator.userAgent;e=/^((?!chrome|android).)*safari/i.test(r)===!0;const a=r.match(/Version\/(\d+)/);i=e&&a?parseInt(a[1],10):-1,n=r.indexOf("Firefox")>-1,o=n?r.match(/Firefox\/([0-9]+)\./)[1]:-1}typeof createImageBitmap>"u"||e&&i<17||n&&o<98?this.textureLoader=new Ei(this.options.manager):this.textureLoader=new Ga(this.options.manager),this.textureLoader.setCrossOrigin(this.options.crossOrigin),this.textureLoader.setRequestHeader(this.options.requestHeader),this.fileLoader=new An(this.options.manager),this.fileLoader.setResponseType("arraybuffer"),this.options.crossOrigin==="use-credentials"&&this.fileLoader.setWithCredentials(!0)}setExtensions(t){this.extensions=t}setPlugins(t){this.plugins=t}parse(t,s){const e=this,i=this.json,n=this.extensions;this.cache.removeAll(),this.nodeCache={},this._invokeAll(function(o){return o._markDefs&&o._markDefs()}),Promise.all(this._invokeAll(function(o){return o.beforeRoot&&o.beforeRoot()})).then(function(){return Promise.all([e.getDependencies("scene"),e.getDependencies("animation"),e.getDependencies("camera")])}).then(function(o){const r={scene:o[0][i.scene||0],scenes:o[0],animations:o[1],cameras:o[2],asset:i.asset,parser:e,userData:{}};return cs(n,r,i),Oe(r,i),Promise.all(e._invokeAll(function(a){return a.afterRoot&&a.afterRoot(r)})).then(function(){for(const a of r.scenes)a.updateMatrixWorld();t(r)})}).catch(s)}_markDefs(){const t=this.json.nodes||[],s=this.json.skins||[],e=this.json.meshes||[];for(let i=0,n=s.length;i<n;i++){const o=s[i].joints;for(let r=0,a=o.length;r<a;r++)t[o[r]].isBone=!0}for(let i=0,n=t.length;i<n;i++){const o=t[i];o.mesh!==void 0&&(this._addNodeRef(this.meshCache,o.mesh),o.skin!==void 0&&(e[o.mesh].isSkinnedMesh=!0)),o.camera!==void 0&&this._addNodeRef(this.cameraCache,o.camera)}}_addNodeRef(t,s){s!==void 0&&(t.refs[s]===void 0&&(t.refs[s]=t.uses[s]=0),t.refs[s]++)}_getNodeRef(t,s,e){if(t.refs[s]<=1)return e;const i=e.clone(),n=(o,r)=>{const a=this.associations.get(o);a!=null&&this.associations.set(r,a);for(const[l,c]of o.children.entries())n(c,r.children[l])};return n(e,i),i.name+="_instance_"+t.uses[s]++,i}_invokeOne(t){const s=Object.values(this.plugins);s.push(this);for(let e=0;e<s.length;e++){const i=t(s[e]);if(i)return i}return null}_invokeAll(t){const s=Object.values(this.plugins);s.unshift(this);const e=[];for(let i=0;i<s.length;i++){const n=t(s[i]);n&&e.push(n)}return e}getDependency(t,s){const e=t+":"+s;let i=this.cache.get(e);if(!i){switch(t){case"scene":i=this.loadScene(s);break;case"node":i=this._invokeOne(function(n){return n.loadNode&&n.loadNode(s)});break;case"mesh":i=this._invokeOne(function(n){return n.loadMesh&&n.loadMesh(s)});break;case"accessor":i=this.loadAccessor(s);break;case"bufferView":i=this._invokeOne(function(n){return n.loadBufferView&&n.loadBufferView(s)});break;case"buffer":i=this.loadBuffer(s);break;case"material":i=this._invokeOne(function(n){return n.loadMaterial&&n.loadMaterial(s)});break;case"texture":i=this._invokeOne(function(n){return n.loadTexture&&n.loadTexture(s)});break;case"skin":i=this.loadSkin(s);break;case"animation":i=this._invokeOne(function(n){return n.loadAnimation&&n.loadAnimation(s)});break;case"camera":i=this.loadCamera(s);break;default:if(i=this._invokeOne(function(n){return n!=this&&n.getDependency&&n.getDependency(t,s)}),!i)throw new Error("Unknown type: "+t);break}this.cache.add(e,i)}return i}getDependencies(t){let s=this.cache.get(t);if(!s){const e=this,i=this.json[t+(t==="mesh"?"es":"s")]||[];s=Promise.all(i.map(function(n,o){return e.getDependency(t,o)})),this.cache.add(t,s)}return s}loadBuffer(t){const s=this.json.buffers[t],e=this.fileLoader;if(s.type&&s.type!=="arraybuffer")throw new Error("THREE.GLTFLoader: "+s.type+" buffer type is not supported.");if(s.uri===void 0&&t===0)return Promise.resolve(this.extensions[Mt.KHR_BINARY_GLTF].body);const i=this.options;return new Promise(function(n,o){e.load(oi.resolveURL(s.uri,i.path),n,void 0,function(){o(new Error('THREE.GLTFLoader: Failed to load buffer "'+s.uri+'".'))})})}loadBufferView(t){const s=this.json.bufferViews[t];return this.getDependency("buffer",s.buffer).then(function(e){const i=s.byteLength||0,n=s.byteOffset||0;return e.slice(n,n+i)})}loadAccessor(t){const s=this,e=this.json,i=this.json.accessors[t];if(i.bufferView===void 0&&i.sparse===void 0){const o=Ji[i.type],r=Es[i.componentType],a=i.normalized===!0,l=new r(i.count*o);return Promise.resolve(new wt(l,o,a))}const n=[];return i.bufferView!==void 0?n.push(this.getDependency("bufferView",i.bufferView)):n.push(null),i.sparse!==void 0&&(n.push(this.getDependency("bufferView",i.sparse.indices.bufferView)),n.push(this.getDependency("bufferView",i.sparse.values.bufferView))),Promise.all(n).then(function(o){const r=o[0],a=Ji[i.type],l=Es[i.componentType],c=l.BYTES_PER_ELEMENT,h=c*a,u=i.byteOffset||0,d=i.bufferView!==void 0?e.bufferViews[i.bufferView].byteStride:void 0,m=i.normalized===!0;let p,f;if(d&&d!==h){const g=Math.floor(u/d),x="InterleavedBuffer:"+i.bufferView+":"+i.componentType+":"+g+":"+i.count;let w=s.cache.get(x);w||(p=new l(r,g*d,i.count*d/c),w=new Cn(p,d/c),s.cache.add(x,w)),f=new Dn(w,a,u%d/c,m)}else r===null?p=new l(i.count*a):p=new l(r,u,i.count*a),f=new wt(p,a,m);if(i.sparse!==void 0){const g=Ji.SCALAR,x=Es[i.sparse.indices.componentType],w=i.sparse.indices.byteOffset||0,v=i.sparse.values.byteOffset||0,b=new x(o[1],w,i.sparse.count*g),S=new l(o[2],v,i.sparse.count*a);r!==null&&(f=new wt(f.array.slice(),f.itemSize,f.normalized)),f.normalized=!1;for(let M=0,k=b.length;M<k;M++){const P=b[M];if(f.setX(P,S[M*a]),a>=2&&f.setY(P,S[M*a+1]),a>=3&&f.setZ(P,S[M*a+2]),a>=4&&f.setW(P,S[M*a+3]),a>=5)throw new Error("THREE.GLTFLoader: Unsupported itemSize in sparse BufferAttribute.")}f.normalized=m}return f})}loadTexture(t){const s=this.json,e=this.options,n=s.textures[t].source,o=s.images[n];let r=this.textureLoader;if(o.uri){const a=e.manager.getHandler(o.uri);a!==null&&(r=a)}return this.loadTextureImage(t,n,r)}loadTextureImage(t,s,e){const i=this,n=this.json,o=n.textures[t],r=n.images[s],a=(r.uri||r.bufferView)+":"+o.sampler;if(this.textureCache[a])return this.textureCache[a];const l=this.loadImageSource(s,e).then(function(c){c.flipY=!1,c.name=o.name||r.name||"",c.name===""&&typeof r.uri=="string"&&r.uri.startsWith("data:image/")===!1&&(c.name=r.uri);const u=(n.samplers||{})[o.sampler]||{};return c.magFilter=$o[u.magFilter]||Wt,c.minFilter=$o[u.minFilter]||je,c.wrapS=Qo[u.wrapS]||Lt,c.wrapT=Qo[u.wrapT]||Lt,c.generateMipmaps=!c.isCompressedTexture&&c.minFilter!==ss&&c.minFilter!==Wt,i.associations.set(c,{textures:t}),c}).catch(function(){return null});return this.textureCache[a]=l,l}loadImageSource(t,s){const e=this,i=this.json,n=this.options;if(this.sourceCache[t]!==void 0)return this.sourceCache[t].then(h=>h.clone());const o=i.images[t],r=self.URL||self.webkitURL;let a=o.uri||"",l=!1;if(o.bufferView!==void 0)a=e.getDependency("bufferView",o.bufferView).then(function(h){l=!0;const u=new Blob([h],{type:o.mimeType});return a=r.createObjectURL(u),a});else if(o.uri===void 0)throw new Error("THREE.GLTFLoader: Image "+t+" is missing URI and bufferView");const c=Promise.resolve(a).then(function(h){return new Promise(function(u,d){let m=u;s.isImageBitmapLoader===!0&&(m=function(p){const f=new ts(p);f.needsUpdate=!0,u(f)}),s.load(oi.resolveURL(h,n.path),m,void 0,d)})}).then(function(h){return l===!0&&r.revokeObjectURL(a),Oe(h,o),h.userData.mimeType=o.mimeType||wc(o.uri),h}).catch(function(h){throw console.error("THREE.GLTFLoader: Couldn't load texture",a),h});return this.sourceCache[t]=c,c}assignTexture(t,s,e,i){const n=this;return this.getDependency("texture",e.index).then(function(o){if(!o)return null;if(e.texCoord!==void 0&&e.texCoord>0&&(o=o.clone(),o.channel=e.texCoord),n.extensions[Mt.KHR_TEXTURE_TRANSFORM]){const r=e.extensions!==void 0?e.extensions[Mt.KHR_TEXTURE_TRANSFORM]:void 0;if(r){const a=n.associations.get(o);o=n.extensions[Mt.KHR_TEXTURE_TRANSFORM].extendTexture(o,r),n.associations.set(o,a)}}return i!==void 0&&(o.colorSpace=i),t[s]=o,o})}assignFinalMaterial(t){const s=t.geometry;let e=t.material;const i=s.attributes.tangent===void 0,n=s.attributes.color!==void 0,o=s.attributes.normal===void 0;if(t.isPoints){const r="PointsMaterial:"+e.uuid;let a=this.cache.get(r);a||(a=new Ds,Zi.prototype.copy.call(a,e),a.color.copy(e.color),a.map=e.map,a.sizeAttenuation=!1,this.cache.add(r,a)),e=a}else if(t.isLine){const r="LineBasicMaterial:"+e.uuid;let a=this.cache.get(r);a||(a=new qa,Zi.prototype.copy.call(a,e),a.color.copy(e.color),a.map=e.map,this.cache.add(r,a)),e=a}if(i||n||o){let r="ClonedMaterial:"+e.uuid+":";i&&(r+="derivative-tangents:"),n&&(r+="vertex-colors:"),o&&(r+="flat-shading:");let a=this.cache.get(r);a||(a=e.clone(),n&&(a.vertexColors=!0),o&&(a.flatShading=!0),i&&(a.normalScale&&(a.normalScale.y*=-1),a.clearcoatNormalScale&&(a.clearcoatNormalScale.y*=-1)),this.cache.add(r,a),this.associations.set(a,this.associations.get(e))),e=a}t.material=e}getMaterialType(){return ht}loadMaterial(t){const s=this,e=this.json,i=this.extensions,n=e.materials[t];let o;const r={},a=n.extensions||{},l=[];if(a[Mt.KHR_MATERIALS_UNLIT]){const h=i[Mt.KHR_MATERIALS_UNLIT];o=h.getMaterialType(),l.push(h.extendParams(r,n,s))}else{const h=n.pbrMetallicRoughness||{};if(r.color=new vt(1,1,1),r.opacity=1,Array.isArray(h.baseColorFactor)){const u=h.baseColorFactor;r.color.setRGB(u[0],u[1],u[2],Ve),r.opacity=u[3]}h.baseColorTexture!==void 0&&l.push(s.assignTexture(r,"map",h.baseColorTexture,Zt)),r.metalness=h.metallicFactor!==void 0?h.metallicFactor:1,r.roughness=h.roughnessFactor!==void 0?h.roughnessFactor:1,h.metallicRoughnessTexture!==void 0&&(l.push(s.assignTexture(r,"metalnessMap",h.metallicRoughnessTexture)),l.push(s.assignTexture(r,"roughnessMap",h.metallicRoughnessTexture))),o=this._invokeOne(function(u){return u.getMaterialType&&u.getMaterialType(t)}),l.push(Promise.all(this._invokeAll(function(u){return u.extendMaterialParams&&u.extendMaterialParams(t,r)})))}n.doubleSided===!0&&(r.side=It);const c=n.alphaMode||to.OPAQUE;if(c===to.BLEND?(r.transparent=!0,r.depthWrite=!1):(r.transparent=!1,c===to.MASK&&(r.alphaTest=n.alphaCutoff!==void 0?n.alphaCutoff:.5)),n.normalTexture!==void 0&&o!==qt&&(l.push(s.assignTexture(r,"normalMap",n.normalTexture)),r.normalScale=new At(1,1),n.normalTexture.scale!==void 0)){const h=n.normalTexture.scale;r.normalScale.set(h,h)}if(n.occlusionTexture!==void 0&&o!==qt&&(l.push(s.assignTexture(r,"aoMap",n.occlusionTexture)),n.occlusionTexture.strength!==void 0&&(r.aoMapIntensity=n.occlusionTexture.strength)),n.emissiveFactor!==void 0&&o!==qt){const h=n.emissiveFactor;r.emissive=new vt().setRGB(h[0],h[1],h[2],Ve)}return n.emissiveTexture!==void 0&&o!==qt&&l.push(s.assignTexture(r,"emissiveMap",n.emissiveTexture,Zt)),Promise.all(l).then(function(){const h=new o(r);return n.name&&(h.name=n.name),Oe(h,n),s.associations.set(h,{materials:t}),n.extensions&&cs(i,h,n),h})}createUniqueName(t){const s=Za.sanitizeNodeName(t||"");return s in this.nodeNamesUsed?s+"_"+ ++this.nodeNamesUsed[s]:(this.nodeNamesUsed[s]=0,s)}loadGeometries(t){const s=this,e=this.extensions,i=this.primitiveCache;function n(r){return e[Mt.KHR_DRACO_MESH_COMPRESSION].decodePrimitive(r,s).then(function(a){return Jo(a,r,s)})}const o=[];for(let r=0,a=t.length;r<a;r++){const l=t[r],c=xc(l),h=i[c];if(h)o.push(h.promise);else{let u;l.extensions&&l.extensions[Mt.KHR_DRACO_MESH_COMPRESSION]?u=n(l):u=Jo(new St,l,s),i[c]={primitive:l,promise:u},o.push(u)}}return Promise.all(o)}loadMesh(t){const s=this,e=this.json,i=this.extensions,n=e.meshes[t],o=n.primitives,r=[];for(let a=0,l=o.length;a<l;a++){const c=o[a].material===void 0?mc(this.cache):this.getDependency("material",o[a].material);r.push(c)}return r.push(s.loadGeometries(o)),Promise.all(r).then(function(a){const l=a.slice(0,a.length-1),c=a[a.length-1],h=[];for(let d=0,m=c.length;d<m;d++){const p=c[d],f=o[d];let g;const x=l[d];if(f.mode===be.TRIANGLES||f.mode===be.TRIANGLE_STRIP||f.mode===be.TRIANGLE_FAN||f.mode===void 0)g=n.isSkinnedMesh===!0?new us(p,x):new et(p,x),g.isSkinnedMesh===!0&&g.normalizeSkinWeights(),f.mode===be.TRIANGLE_STRIP?g.geometry=Yo(g.geometry,Tn):f.mode===be.TRIANGLE_FAN&&(g.geometry=Yo(g.geometry,po));else if(f.mode===be.LINES)g=new Ka(p,x);else if(f.mode===be.LINE_STRIP)g=new $a(p,x);else if(f.mode===be.LINE_LOOP)g=new Qa(p,x);else if(f.mode===be.POINTS)g=new fs(p,x);else throw new Error("THREE.GLTFLoader: Primitive mode unsupported: "+f.mode);Object.keys(g.geometry.morphAttributes).length>0&&vc(g,n),g.name=s.createUniqueName(n.name||"mesh_"+t),Oe(g,n),f.extensions&&cs(i,g,f),s.assignFinalMaterial(g),h.push(g)}for(let d=0,m=h.length;d<m;d++)s.associations.set(h[d],{meshes:t,primitives:d});if(h.length===1)return n.extensions&&cs(i,h[0],n),h[0];const u=new bt;n.extensions&&cs(i,u,n),s.associations.set(u,{meshes:t});for(let d=0,m=h.length;d<m;d++)u.add(h[d]);return u})}loadCamera(t){let s;const e=this.json.cameras[t],i=e[e.type];if(!i){console.warn("THREE.GLTFLoader: Missing camera parameters.");return}return e.type==="perspective"?s=new ko(L.radToDeg(i.yfov),i.aspectRatio||1,i.znear||1,i.zfar||2e6):e.type==="orthographic"&&(s=new Li(-i.xmag,i.xmag,i.ymag,-i.ymag,i.znear,i.zfar)),e.name&&(s.name=this.createUniqueName(e.name)),Oe(s,e),Promise.resolve(s)}loadSkin(t){const s=this.json.skins[t],e=[];for(let i=0,n=s.joints.length;i<n;i++)e.push(this._loadNodeShallow(s.joints[i]));return s.inverseBindMatrices!==void 0?e.push(this.getDependency("accessor",s.inverseBindMatrices)):e.push(null),Promise.all(e).then(function(i){const n=i.pop(),o=i,r=[],a=[];for(let l=0,c=o.length;l<c;l++){const h=o[l];if(h){r.push(h);const u=new xt;n!==null&&u.fromArray(n.array,l*16),a.push(u)}else console.warn('THREE.GLTFLoader: Joint "%s" could not be found.',s.joints[l])}return new Ja(r,a)})}loadAnimation(t){const s=this.json,e=this,i=s.animations[t],n=i.name?i.name:"animation_"+t,o=[],r=[],a=[],l=[],c=[];for(let h=0,u=i.channels.length;h<u;h++){const d=i.channels[h],m=i.samplers[d.sampler],p=d.target,f=p.node,g=i.parameters!==void 0?i.parameters[m.input]:m.input,x=i.parameters!==void 0?i.parameters[m.output]:m.output;p.node!==void 0&&(o.push(this.getDependency("node",f)),r.push(this.getDependency("accessor",g)),a.push(this.getDependency("accessor",x)),l.push(m),c.push(p))}return Promise.all([Promise.all(o),Promise.all(r),Promise.all(a),Promise.all(l),Promise.all(c)]).then(function(h){const u=h[0],d=h[1],m=h[2],p=h[3],f=h[4],g=[];for(let x=0,w=u.length;x<w;x++){const v=u[x],b=d[x],S=m[x],M=p[x],k=f[x];if(v===void 0)continue;v.updateMatrix&&v.updateMatrix();const P=e._createAnimationTracks(v,b,S,M,k);if(P)for(let A=0;A<P.length;A++)g.push(P[A])}return new tr(n,void 0,g)})}createNodeMesh(t){const s=this.json,e=this,i=s.nodes[t];return i.mesh===void 0?null:e.getDependency("mesh",i.mesh).then(function(n){const o=e._getNodeRef(e.meshCache,i.mesh,n);return i.weights!==void 0&&o.traverse(function(r){if(r.isMesh)for(let a=0,l=i.weights.length;a<l;a++)r.morphTargetInfluences[a]=i.weights[a]}),o})}loadNode(t){const s=this.json,e=this,i=s.nodes[t],n=e._loadNodeShallow(t),o=[],r=i.children||[];for(let l=0,c=r.length;l<c;l++)o.push(e.getDependency("node",r[l]));const a=i.skin===void 0?Promise.resolve(null):e.getDependency("skin",i.skin);return Promise.all([n,Promise.all(o),a]).then(function(l){const c=l[0],h=l[1],u=l[2];u!==null&&c.traverse(function(d){d.isSkinnedMesh&&d.bind(u,yc)});for(let d=0,m=h.length;d<m;d++)c.add(h[d]);return c})}_loadNodeShallow(t){const s=this.json,e=this.extensions,i=this;if(this.nodeCache[t]!==void 0)return this.nodeCache[t];const n=s.nodes[t],o=n.name?i.createUniqueName(n.name):"",r=[],a=i._invokeOne(function(l){return l.createNodeMesh&&l.createNodeMesh(t)});return a&&r.push(a),n.camera!==void 0&&r.push(i.getDependency("camera",n.camera).then(function(l){return i._getNodeRef(i.cameraCache,n.camera,l)})),i._invokeAll(function(l){return l.createNodeAttachment&&l.createNodeAttachment(t)}).forEach(function(l){r.push(l)}),this.nodeCache[t]=Promise.all(r).then(function(l){let c;if(n.isBone===!0?c=new er:l.length>1?c=new bt:l.length===1?c=l[0]:c=new Fe,c!==l[0])for(let h=0,u=l.length;h<u;h++)c.add(l[h]);if(n.name&&(c.userData.name=n.name,c.name=o),Oe(c,n),n.extensions&&cs(e,c,n),n.matrix!==void 0){const h=new xt;h.fromArray(n.matrix),c.applyMatrix4(h)}else n.translation!==void 0&&c.position.fromArray(n.translation),n.rotation!==void 0&&c.quaternion.fromArray(n.rotation),n.scale!==void 0&&c.scale.fromArray(n.scale);return i.associations.has(c)||i.associations.set(c,{}),i.associations.get(c).nodes=t,c}),this.nodeCache[t]}loadScene(t){const s=this.extensions,e=this.json.scenes[t],i=this,n=new bt;e.name&&(n.name=i.createUniqueName(e.name)),Oe(n,e),e.extensions&&cs(s,n,e);const o=e.nodes||[],r=[];for(let a=0,l=o.length;a<l;a++)r.push(i.getDependency("node",o[a]));return Promise.all(r).then(function(a){for(let c=0,h=a.length;c<h;c++)n.add(a[c]);const l=c=>{const h=new Map;for(const[u,d]of i.associations)(u instanceof Zi||u instanceof ts)&&h.set(u,d);return c.traverse(u=>{const d=i.associations.get(u);d!=null&&h.set(u,d)}),h};return i.associations=l(n),n})}_createAnimationTracks(t,s,e,i,n){const o=[],r=t.name?t.name:t.uuid,a=[];Ke[n.path]===Ke.weights?t.traverse(function(u){u.morphTargetInfluences&&a.push(u.name?u.name:u.uuid)}):a.push(r);let l;switch(Ke[n.path]){case Ke.weights:l=Io;break;case Ke.rotation:l=_o;break;case Ke.position:case Ke.scale:l=Eo;break;default:switch(e.itemSize){case 1:l=Io;break;case 2:case 3:default:l=Eo;break}break}const c=i.interpolation!==void 0?pc[i.interpolation]:Rn,h=this._getArrayFromAccessor(e);for(let u=0,d=a.length;u<d;u++){const m=new l(a[u]+"."+Ke[n.path],s.array,h,c);i.interpolation==="CUBICSPLINE"&&this._createCubicSplineTrackInterpolant(m),o.push(m)}return o}_getArrayFromAccessor(t){let s=t.array;if(t.normalized){const e=So(s.constructor),i=new Float32Array(s.length);for(let n=0,o=s.length;n<o;n++)i[n]=s[n]*e;s=i}return s}_createCubicSplineTrackInterpolant(t){t.createInterpolant=function(e){const i=this instanceof _o?fc:Xn;return new i(this.times,this.values,this.getValueSize()/3,e)},t.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline=!0}}function Mc(y,t,s){const e=t.attributes,i=new Is;if(e.POSITION!==void 0){const r=s.json.accessors[e.POSITION],a=r.min,l=r.max;if(a!==void 0&&l!==void 0){if(i.set(new U(a[0],a[1],a[2]),new U(l[0],l[1],l[2])),r.normalized){const c=So(Es[r.componentType]);i.min.multiplyScalar(c),i.max.multiplyScalar(c)}}else{console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.");return}}else return;const n=t.targets;if(n!==void 0){const r=new U,a=new U;for(let l=0,c=n.length;l<c;l++){const h=n[l];if(h.POSITION!==void 0){const u=s.json.accessors[h.POSITION],d=u.min,m=u.max;if(d!==void 0&&m!==void 0){if(a.setX(Math.max(Math.abs(d[0]),Math.abs(m[0]))),a.setY(Math.max(Math.abs(d[1]),Math.abs(m[1]))),a.setZ(Math.max(Math.abs(d[2]),Math.abs(m[2]))),u.normalized){const p=So(Es[u.componentType]);a.multiplyScalar(p)}r.max(a)}else console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.")}}i.expandByVector(r)}y.boundingBox=i;const o=new Ii;i.getCenter(o.center),o.radius=i.min.distanceTo(i.max)/2,y.boundingSphere=o}function Jo(y,t,s){const e=t.attributes,i=[];function n(o,r){return s.getDependency("accessor",o).then(function(a){y.setAttribute(r,a)})}for(const o in e){const r=Mo[o]||o.toLowerCase();r in y.attributes||i.push(n(e[o],r))}if(t.indices!==void 0&&!y.index){const o=s.getDependency("accessor",t.indices).then(function(r){y.setIndex(r)});i.push(o)}return No.workingColorSpace!==Ve&&"COLOR_0"in e&&console.warn(`THREE.GLTFLoader: Converting vertex colors from "srgb-linear" to "${No.workingColorSpace}" not supported.`),Oe(y,t),Mc(y,t,s),Promise.all(i).then(function(){return t.targets!==void 0?gc(y,t.targets,s):y})}function Sc(y,t){const s=[];for(let o=1;o<y.pylons.length;o++){const[r,,a]=y.pylons[o-1],[l,,c]=y.pylons[o],h=Math.max(1,Math.ceil(Math.hypot(l-r,c-a)/3));for(let u=s.length?1:0;u<=h;u++){const d=L.lerp(r,l,u/h),m=L.lerp(a,c,u/h),p=Math.max(...[-1.1,1.1].flatMap(f=>[-1.1,1.1].map(g=>t.getBaseHeight(d+f,m+g))));s.push(new U(d,Math.max(p+.13,t.getBaseHeight(d,m)+.5),m))}}const e=o=>{const r=[],a=[],l=o.length;s.forEach((h,u)=>{const d=s[Math.max(0,u-1)],m=s[Math.min(u+1,s.length-1)],p=m.x-d.x,f=m.z-d.z,g=Math.max(.001,Math.hypot(p,f));o.forEach(([x,w],v)=>{if(r.push(h.x+x*f/g,h.y+w,h.z-x*p/g),u&&v){const b=u*l+v;a.push(b-l-1,b-1,b-l,b-l,b-1,b)}})});const c=new St;return c.setAttribute("position",new pt(r,3)),c.setIndex(a),c.computeVertexNormals(),c},i=e([[-1.2,-1.05],[-1.2,0],[1.2,0],[1.2,-1.05]]),n=e(Array.from({length:13},(o,r)=>{const a=Math.PI*r/12;return[-1.52*Math.cos(a),.53+1.91*Math.sin(a)]}));return{points:s,belt:i,cover:n}}class ei extends Se{coeff;before=new U;constructor(t){super(t);const s=t.length-1;this.coeff=new Float64Array(12*s);const e=new U,i=new U;for(let n=0;n<s;n++){this.getPoint((n+1/3)/s,e),this.getPoint((n+2/3)/s,i);for(let o=0;o<3;o++){const r=t[n].getComponent(o),a=t[n+1].getComponent(o),l=e.getComponent(o)-r,c=i.getComponent(o)-e.getComponent(o)-l,h=a-i.getComponent(o)-l-2*c,u=12*n+4*o;this.coeff[u]=r,this.coeff[u+1]=3*l-1.5*c+h,this.coeff[u+2]=4.5*(c-h),this.coeff[u+3]=4.5*h}}}sample(t,s){const e=this.coeff,i=e.length/12,n=t*i,o=Math.min(i-1,Math.floor(n)),r=n-o,a=12*o;return s.set(e[a]+r*(e[a+1]+r*(e[a+2]+r*e[a+3])),e[a+4]+r*(e[a+5]+r*(e[a+6]+r*e[a+7])),e[a+8]+r*(e[a+9]+r*(e[a+10]+r*e[a+11])))}frameAt(t,s,e){const i=this.getUtoTmapping(t,0);this.sample(i,s),this.sample(Math.max(0,i-1e-4),this.before),this.sample(Math.min(1,i+1e-4),e).sub(this.before).normalize()}}function kc(y,t,s,e){const i=[],n=(r,a)=>[r,t.getBaseHeight(r,a),a],o=(r,a)=>{const l=a[0]-r[0],c=a[2]-r[2],h=Math.hypot(l,c);let u=h>160;if(!u&&h>55){const d=-c*s/h,m=l*s/h,p=h*.018;for(let f=1;f<16;f++){const g=f/16,x=r[0]+l*g,w=r[2]+c*g,v=Math.max(t.getBaseHeight(x+d,w+m),t.getBaseHeight(x-d,w-m));if(r[1]+(a[1]-r[1])*g+e-p*4*g*(1-g)-v<9.5){u=!0;break}}}if(u){const d=n(r[0]+l*.5,r[2]+c*.5);o(r,d),o(d,a)}else i.push(a)};for(const[r,,a]of y.pylons){const l=n(r,a);i.length?o(i[i.length-1],l):i.push(l)}return i}function Tc(y){const t=y.map(e=>({...e,pylons:e.pylons.slice()})),s=t.flatMap(e=>e.type==="magic_carpet"||e.pylons.length<2?[]:[0,e.pylons.length-1].map(i=>{const n=e.pylons[i],o=e.pylons[i?i-1:1],r=Math.atan2(o[0]-n[0],o[2]-n[2]),a=e.type==="gondola"?1:.82;return{lift:e,i,shape:c=>new Fs(e.id,n[0]+c*Math.sin(r),n[2]+c*Math.cos(r),r,6.73*a,10.5*a,1/0),shift:0,max:Math.min(36,Math.hypot(o[0]-n[0],o[2]-n[2])*.46)}}));for(let e=1;e<s.length;e++)for(let i=0;i<e;i++){const n=s[e],o=s[i];if(!(n.lift===o.lift||!n.shape(n.shift).overlaps(o.shape(o.shift),.45)))t:for(let r=1;r<=Math.max(n.max,o.max);r++)for(let a=0;a<=r;a++)for(const l of[-1,1]){const c=r-(l<0?a:0),h=r-(l>0?a:0);if(c<n.shift||c>n.max||h<o.shift||h>o.max)continue;const u=n.shape(c),d=o.shape(h);if(!u.overlaps(d,.45)&&!s.some(m=>m!==n&&m!==o&&(u.overlaps(m.shape(m.shift),.45)||d.overlaps(m.shape(m.shift),.45)))){n.shift=c,o.shift=h;break t}}}for(const e of s)if(e.shift){const i=e.shape(e.shift);e.lift.pylons[e.i]=[i.x,e.lift.pylons[e.i][1],i.z]}return t}function zc(y,t,s,e,i,n){const o=(y.x-t.x)*.5,r=(y.z-t.z)*.5,a=(s.x-y.x)*r-(s.z-y.z)*o>=0?1:-1,l=Math.cos(e*Math.PI),c=Math.sin(e*Math.PI)*a,h=l*o-c*r,u=l*r+c*o;i.set(y.x-o+h,y.y+(t.y-y.y)*e,y.z-r+u),n.set(-u*a,0,h*a).normalize()}const fe=32;function so(y,t){const s=[];for(let e=0;e<fe;e+=t)for(let i=0;i<fe;i+=t){const n=e*y+i,o=n+t*y,r=o+t,a=n+t;if(t===1||i>0&&e>0&&i+t<fe&&e+t<fe){s.push(n,o,a,o,r,a);continue}const l=(n+r)/2,c=(h,u,d)=>{const m=d?t:1,p=(u-h)/m;for(let f=0;f<m;f++,h+=p)s.push(h,h+p,l)};c(n,o,i===0),c(o,r,e+t===fe),c(r,a,i+t===fe),c(a,n,e===0)}return new Uint32Array(s)}class Pc{constructor(t,s){this.piste=s;const e=t.geometry,i=e.attributes.position,n=this.cols=Math.sqrt(i.count);this.pitch=(i.getX(n-1)-i.getX(0))/(n-1);const o=[so(n,1),so(n,2),so(n,4)],r=new U;let a=0;for(let c=0;c<n-1;c+=fe)for(let h=0;h<n-1;h+=fe){const u=c*n+h,d=new Is;for(let p=0;p<=fe;p++)for(let f=0;f<=fe;f++)d.expandByPoint(r.fromBufferAttribute(i,u+p*n+f));const m=o.map(p=>p.map(f=>f+u));m.push(s?.tile(m[0])??m[0]),a+=m[3].length,this.tiles.push({bounds:d.expandByScalar(2),levels:m,selected:-2})}if(s){s.extend(e);const c=new Uint32Array(a);let h=0;for(const u of this.tiles)c.set(u.levels[3],h),h+=u.levels[3].length;e.setIndex(new wt(c,1)),e.boundingBox=null,e.boundingSphere=null}const l=new St;for(const[c,h]of Object.entries(e.attributes))l.setAttribute(c,h);this.index=new wt(new Uint32Array(e.index.count),1),this.index.setUsage(Vt),l.setIndex(this.index),this.mesh=new et(l,t.material),this.mesh.name="TerrainTiles",this.mesh.receiveShadow=!0,this.mesh.frustumCulled=!1}mesh;guard=new Ui;previousRange=0;tiles=[];index;cols;pitch;hiddenBySlope(t,s){const{min:e,max:i}=s,n=Math.abs(e.x+i.x-2*t.x)>Math.abs(e.z+i.z-2*t.z),o=n?"x":"z",r=n?"z":"x",a=e[o]>t[o]?1:-1,l=a>0?e[o]-t[o]:t[o]-i[o];if(l<36||!this.mesh.visible)return!1;const c=l+i[o]-e[o],h=this.cols,u=h-1,d=this.pitch,m=u*d*.5;if(Math.max(Math.abs(t.x),Math.abs(t.z))>=m)return!1;const p=this.mesh.geometry.attributes.position,f=this.piste,g=(t[o]+m)/d,x=Math.min(225,l-2);t:for(let w=Math.round(g);w>0&&w<u;w+=a){const v=a*(w-g)*d;if(v<7)continue;if(v>x)break;const b=v/l,S=v/c,M=t.y+(i.y-t.y)*(i.y>t.y?b:S)+.18,k=e[r]-t[r],P=i[r]-t[r],A=(m+t[r]+Math.min(b*k,S*k)-.03)/d,z=(m+t[r]+Math.max(b*P,S*P)+.03)/d;if(!(A<0||z>=u)){for(let T=Math.floor(A);T<=z;T++){const R=n?w:T,C=n?T:w,B=this.tiles[Math.floor(C/fe)*(u/fe)+Math.floor(R/fe)].selected;if(B!==0&&B!==3)continue t;const D=R+h*C,E=B===3&&f?f.offset[D]:-1,F=E>=0&&f?f.split:1,I=E>=0?h*h+E:D,_=n?E>=0&&f?f.stride:h:1,N=Math.max(0,(A-T)*F),Y=Math.min(F,(z-T)*F);for(let V=Math.floor(N);V<Y;V++){const H=p.getY(I+V*_),X=p.getY(I+(V+1)*_)-H,W=X>0?Math.max(0,N-V):Math.min(1,Y-V);if(H+X*W<M)continue t}}return!0}}return!1}update(t,s,e){if(!this.guard.changed(s,t,this.previousRange!==e))return;this.previousRange=e;let i=!1;for(const o of this.tiles){let r=-1;if(this.guard.intersects(o.bounds)){const a=o.bounds.distanceToPoint(t)-21,l=(o.selected===0||o.selected===3?920:840)*e,c=(o.selected===1?2850:2650)*e,h=o.selected===3?196:145;r=a<h&&o.levels[3]!==o.levels[0]?3:a<l?0:a<c?1:2}i||=r!==o.selected,o.selected=r}if(!i)return;let n=0;for(const o of this.tiles){if(o.selected<0)continue;const r=o.levels[o.selected];this.index.array.set(r,n),n+=r.length}this.mesh.geometry.setDrawRange(0,n),this.index.clearUpdateRanges(),this.index.addUpdateRange(0,n),this.index.needsUpdate=!0}}function Je(y){y.updateMatrixWorld(!0);const t=[];return y.traverse(s=>{s instanceof et&&t.push({geo:s.geometry.clone().applyMatrix4(s.matrixWorld),mat:s.material})}),t}function Zs(y,t,s,e,i,n,o){const r=new go(new Float32Array(s*16),16);r.setUsage(Vt);const a=t.map(({geo:u,mat:d})=>{const m=new Xt(u,d,s);return m.instanceMatrix=r,m.count=0,m.frustumCulled=!1,m.castShadow=m.receiveShadow=e,m.userData.noAO=!e,y.add(m),m}),l=n&&s?n.length/s:0,c=l?t[0].geo.morphAttributes.position?.length??0:0;let h;if(c>=l&&l&&t.every(u=>u.geo.morphAttributes.position?.length===c)){h=new ee(new Float32Array(s*(c+1)),c+1,s,Bi,To);for(const u of a)u.morphTexture=h}return i&&(a[0].instanceColor=new go(new Float32Array(s*3),3).setUsage(Vt)),{buffer:r,meshes:a,pack(u,d,m){if(h&&n){const p=h.image.data,f=d*(c+1);p[f]=1;for(let g=0;g<l;g++)p[f+g+1]=n[u*l+g];o&&c===l+2&&(p[f+l+1]=o[u*2],p[f+l+2]=o[u*2+1])}i&&a[0].setColorAt(d,i[u]),m.toArray(r.array,d*16)},finish(u){if(h&&u&&(h.needsUpdate=!0),i&&u){const d=a[0].instanceColor;d.clearUpdateRanges(),d.addUpdateRange(0,u*3),d.needsUpdate=!0}for(const d of a)d.count=u,d.visible=u>0;u>0&&(r.clearUpdateRanges(),r.addUpdateRange(0,u*16),r.needsUpdate=!0)}}}class si{constructor(t,s,e,i,n,o,r=!0,a,l,c,h=0,u,d=0,m){if(this.matrices=i,this.distance=n,this.closeDistance=h,this.midDistance=d,this.castRequested=r,this.near=Zs(t,s,i.length,r,a,l,m),this.far=Zs(t,[e],i.length,!1,a),this.sphere.radius=o,this.count=i.length,this.detailed=new Uint8Array(i.length),!c){this.colourOnly=new Uint32Array(i.length);for(const p of this.near.meshes)p.onBeforeShadow=()=>{p.count=this.shadowCount},p.onAfterShadow=()=>{p.count=this.visibleCount}}if(c){this.close=Zs(t,c,i.length,!1,a,l,m),u&&(this.intermediate=Zs(t,u,i.length,!1,a,l,m)),this.second=new Uint16Array(i.length),this.makeLocal=()=>Zs(t,u??s,i.length,!1,void 0,l,m);for(const p of this.near.meshes){const f=p.geometry,g=f.userData.sunIndices;p.onBeforeShadow=(x,w,v,b)=>{p.count=this.shadowCount,g&&f.setDrawRange(0,b instanceof Li&&b.right-b.left>=140?g:1/0)},p.onAfterShadow=()=>{p.count=this.visibleCount,g&&f.setDrawRange(0,this.omitTrim?g:1/0)}}}}near;far;sphere=new Ii;detailed;close;intermediate;second;local;makeLocal;colourOnly;castRequested;visibleCount=0;shadowCount=0;omitTrim=!1;fixed;cachePlantings(){this.fixed={guard:new Ui,range:0,candidates:[],cards:0}}count;setShadows(t){this.castRequested=t;for(const s of this.near.meshes)s.castShadow=t}guestPass(t,s){if(this.close){if(t==="shadow"&&s&&this.makeLocal){let e=0;for(let i=0;i<this.count;i++){const n=this.matrices[i];this.sphere.center.setFromMatrixPosition(n),s.intersectsSphere(this.sphere)&&(this.local??=this.makeLocal()).pack(i,e++,n)}this.local?.finish(e);for(const i of[this.near,this.close,this.intermediate,this.far])if(i)for(const n of i.meshes)n.visible=!1;return}if(this.local)for(const e of this.local.meshes)e.visible=!1;for(const e of this.far.meshes)e.visible=t==="colour"&&e.count>0;if(this.intermediate)for(const e of this.intermediate.meshes)e.visible=t==="colour"&&e.count>0;for(const e of this.close.meshes)e.visible=t==="colour"&&e.count>0;for(const e of this.near.meshes)e.count=t==="shadow"?this.shadowCount:this.visibleCount,e.visible=t==="colour"?this.shadowCount>0:e.count>0}}update(t,s,e,i,n=0){let o=1/0,r=0,a=0,l=0,c=0,h=this.count,u=0;const d=this.fixed,m=d?.guard.changed(s,t,d.range!==e);if(d){if(m){d.candidates.length=0,d.range=e;const f=(this.distance*e*1.1+22)**2;for(let g=0;g<this.count;g++){const x=this.matrices[g];this.sphere.center.setFromMatrixPosition(x).distanceToSquared(t)<f?d.candidates.push(g):(this.detailed[g]=0,d.guard.intersectsSphere(this.sphere)&&this.far.pack(g,a++,x))}d.cards=a}else a=d.cards;if(!m&&!d.candidates.length)return}const p=d?d.candidates.length:this.count;for(let f=0;f<p;f++){const g=d?d.candidates[f]:f,x=this.matrices[g],w=this.sphere.center.setFromMatrixPosition(x),v=w.distanceToSquared(t),b=this.distance*e*(this.detailed[g]?1.1:1),S=this.closeDistance*(this.detailed[g]===2?1.18:1),M=this.midDistance*(this.detailed[g]>=2?1.12:1);if(v<b*b){this.detailed[g]=1;const k=!i||s.intersectsSphere(this.sphere),P=this.castRequested&&(!i||i.intersectsSphere(this.sphere));if(!k){if(!P)continue;if(this.second){this.second[--h]=g;continue}}if(this.colourOnly&&!P){this.colourOnly[u++]=g;continue}this.close&&v<S*S&&k?(this.detailed[g]=2,this.second[c+l]=g,this.close.pack(g,l++,x)):this.intermediate&&v<M*M&&k?(this.detailed[g]=3,this.second[c+l]=g,this.intermediate.pack(g,c++,x)):(this.second&&(o=Math.min(o,s.planes[5].distanceToPoint(w))),this.near.pack(g,r++,x))}else this.detailed[g]=0,s.intersectsSphere(this.sphere)&&this.far.pack(g,a++,x)}if(this.second){this.omitTrim=n>0&&o-this.sphere.radius>n*(this.omitTrim?.069:.082);for(const f of this.near.meshes){const g=f.geometry,x=g.userData.sunIndices;x&&g.setDrawRange(0,this.omitTrim?x:1/0)}this.visibleCount=r;for(let f=0;f<l+c;f++){const g=this.second[f];this.near.pack(g,r++,this.matrices[g])}for(let f=h;f<this.count;f++){const g=this.second[f];this.near.pack(g,r++,this.matrices[g])}this.shadowCount=r}if(this.colourOnly){this.shadowCount=r;for(let f=0;f<u;f++){const g=this.colourOnly[f];this.near.pack(g,r++,this.matrices[g])}this.visibleCount=r;for(const f of this.near.meshes)f.castShadow=this.castRequested&&this.shadowCount>0}this.close?.finish(l),this.intermediate?.finish(c),this.near.finish(r),this.second&&this.guestPass("colour"),this.far.finish(a)}}function Ac(y){const n={chair:[[0,-1.35,0,.12,2.7,.12,3752010],[0,-3.42,0,3.22,.9,.85,3752010],[0,-2.85,0,3.22,.36,1.12,16292152]],gondola:[[0,-1.4,0,.16,2.8,.25,3752010],[0,-3.59,0,2.72,1.68,3.18,4348266],[0,-4.94,0,2.82,1.12,3.3,13186596],[0,-2.8,0,2.78,.2,3.25,14082017]],pylon:[[0,6.9,0,.94,14,.94,9015450],[0,13.88,0,7,.66,1.5,3752010],[0,1.46,0,1.5,2.42,1.5,15117330]],station:[[0,-6.21,0,13.4,13,20.4,7961984],[0,7.73,0,12.6,2.9,20.5,4348266],[0,6.34,0,12.85,.46,20.7,13186596],[0,9.4,0,13,.3,20.9,15397628],...[-1,1].flatMap(o=>[-1,1].map(r=>[o*5.9,3.3,r*7.4,.55,6.1,.65,3752010]))]}[y].map(([o,r,a,l,c,h,u])=>{const d=new ct(l,c,h).translate(o,r,a),m=new vt(u),p=new Float32Array(d.attributes.position.count*3);for(let f=0;f<p.length;f+=3)m.toArray(p,f);return d.setAttribute("color",new wt(p,3)),d});return{geo:pe(n),mat:new ps({vertexColors:!0})}}function Cc(y,t=!1){const s=document.createElement("canvas");s.width=768,s.height=384;const e=s.getContext("2d");let i=y?3121:7703;const n=()=>((i=Math.imul(i,1664525)+1013904223)>>>0)/4294967296;for(let u=0;u<4;u++){e.save(),e.translate(u*192,0),e.beginPath(),e.rect(1,0,190,384),e.clip(),e.lineCap="round";const d=(x,w,v,b,S,M)=>{e.strokeStyle=M,e.lineWidth=S,e.beginPath(),e.moveTo(x,w),e.lineTo(v,b),e.stroke()},m="#483b36",p=[304,253,329,216][u],f=[6,11,4,31][u],g=[.64,.41,.28,.76][u];d(96,384,96,f+94,6,m),d(96,f+94,96,f,3,m);for(const x of[-1,1]){const w=1-x*.072*u;let b=u===1?220:p-23*n();for(;b>0;){const S=b/p,M=(4+82*S**[.78,.52,1.2,.34][u])*(.56+.55*n())*w,k=n()<.11*u*S,P=u===3?1-.45*S:1,A=Math.min(86,M*P),z=f+b,T=A*(.16+.48*n()),R=x*A,C=(n()+g)*.65;d(96,z,96+R,z+T,1+S*2,m);for(let B=0;B<3&&!k;B++){const D=R*(1-B*.18),E=T*(1-.22*B),F=z+B*4,I=B===0?"#173032":B===1?"#254038":"#375449";for(let _=0;_<=12;_++){const N=_/12,Y=96+D*N,V=F+E*N+(5+5*S)*Math.sin(3.14*N),H=(5+13*n())*(.36+.64*S);if(d(Y,V,Y+x*H*.52,V+H,3.4+n()*4,I),B===2&&n()<C){const X=C*(.54+.56*n());d(Y,V-2,Y+x*H*.67,V-1,X*(4+6*S),"#91a6b8"),d(Y,V-5,Y+x*H*.41,V-4,X*(3+5*S),"#e1ebf3")}}}b-=(3+9*n()+u*1.2)*(1+.62*S)}}if(u===1||u===3){const x=u===1?-1:1;d(96,338,96+x*32,98,3.6,m);for(let w=0;w<24;w++){const v=103+6*w,b=96+x*(338-v)/7.5,S=(4+w*1.57)*(.53+.54*n());d(b,v,b+x*S,v+.72*S,5+5*n(),"#243931"),n()<g&&d(b,v-3,b+x*S,v+.69*S-4,6,"#cad7de")}}e.restore()}const o=y?6.8:5.1,r=y?9:10,a=new Nt(o,r,1,3).translate(0,r/2,0),l=pe([a,a.clone().rotateY(Math.PI/2)]),c=new ne(s);c.colorSpace=Zt;for(let u=0;u<l.attributes.normal.count;u++){const d=l.attributes.normal;d.setXYZ(u,d.getX(u)*.5,.866,d.getZ(u)*.5)}const h=new ps({map:c,alphaTest:.32,alphaToCoverage:t,side:It,emissive:1909803});return h.onBeforeCompile=u=>{const d=`varying vec3 vCrown;
`;u.fragmentShader=d+u.fragmentShader.replace("#include <normal_fragment_begin>",`#include <normal_fragment_begin>
 normal *= faceDirection;`).replace("#include <alphatest_fragment>",`
      float scatter=smoothstep(.26,.89,diffuseColor.a);
      #ifdef ALPHA_TO_COVERAGE
        if(diffuseColor.a<.119)discard;
        diffuseColor.a=clamp((diffuseColor.a-.08)*1.26,0.,1.);
      #else
        #include <alphatest_fragment>
      #endif
      // Snow trapped in the higher forks sees the sky. Holes between
      // twigs carry a little of the background at the coarsest mips.
      vec3 spruce=mix(vec3(.69,.87,.96),vec3(1.16,1.04,.89),vCrown.y);
      diffuseColor.rgb*=spruce*(.45+.63*vCrown.x+.39*vCrown.z);
      diffuseColor.rgb=mix(vec3(.24,.28,.32),diffuseColor.rgb,.43+.57*scatter);`),u.vertexShader=d+u.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      vec2 site=instanceMatrix[3].xz;
      float weight=fract(dot(site,vec2(.337,.39)));
      float arch=fract(dot(site,vec2(.491,-.701)));
      float lean=fract(dot(site,vec2(-.019,.31)));
      float branch=uv.y;
      vCrown=vec3(branch,arch,weight);
      float side=step(.3,abs(normal.x));
      float index=mod(floor(4.*weight)+side*floor(lean*3.82),4.);
      vMapUv.x=(clamp(vMapUv.x,.012,.988)+index)*.25;
      float spread=mix(.76+arch*.58,.52+lean*.94,branch);
      transformed.xz*=spread;
      transformed.xz+=branch*position.y*vec2(arch-.5,weight-.48)*.249;
      transformed.y*=.91+.17*lean;
    `)},{geo:l,mat:h}}function Me(y,t,s){const e=y/t,i=Math.floor(e),n=e-i,o=a=>{let l=Math.imul(a+Math.round(s*3251),2246822507);return l=Math.imul(l^l>>>16,3266489909),((l^l>>>13)>>>0)/4294967296},r=o(i);return r+(o(i+1)-r)*n*n*(3-2*n)}function tn(y,t,s,e){return{x:(s>0?y*.185:y*.052)+1.37*e,z:s*t*(.436+.087*e*s+.041*Math.sin(e+y))}}function en(y,t,s,e,i,n,o=!1){const r=o?t:y,a=Math.ceil(r*4.3),l=new Nt(1,1,a,5),c=l.attributes.position,h=new Float32Array(c.count),u=new U,d=[[.046,-.31],[.21,.78],[.337,1],[.474,.72],[.605,.17],[.695,-.25]];i.updateMatrix();for(let g=0;g<=a;g++){const x=(g/a-.5)*e*r,v=.57*Me(x,3.24,r*e)+.31*Me(x,.87,t-.54*e)+.12*Me(x,.37,3*t),b=L.smoothstep(v,.11,.46),S=!o&&e>0?L.smoothstep(Math.abs(x),.54*y/s,1.1*y/s):1,k=L.smoothstep(.5*r-Math.abs(x),.06,.51)*S*b,P=k*(.104+.45*v),A=.35*Me(x,1.49,e*t)+.65*Me(x,.64,y+.7);for(let z=0;z<d.length;z++){const[T,R]=d[z],C=g+(a+1)*z,B=e*((o?y:t)*.5+T+Math.max(0,T-.31)*(.31*v-.14)*k),D=o?B:x,E=o?-x:B;u.set(D,0,E).applyMatrix4(i.matrix);const F=n(u.x,u.z)-i.position.y,I=.043*Math.cos(6*x+z*2+t)+.016*Math.sin(x*2.1+z),_=L.smoothstep(T,.36,.64)*(.029+.132*A),N=F+(z===5?-.104:R*P+k*I-_-(1-k)*.11);c.setXYZ(C,D,N,E),h[C]=L.smoothstep(N-F,.016,.203)}}l.computeVertexNormals();const m=l.attributes.normal,p=new U,f=i.quaternion.clone().invert();for(let g=0;g<c.count;g++){u.fromBufferAttribute(c,g).applyMatrix4(i.matrix);const{x,z:w}=u;p.set(n(x-1,w)-n(x+1,w),2,n(x,w-1)-n(x,w+1)).normalize().applyQuaternion(f),u.fromBufferAttribute(m,g).lerp(p,1-.71*h[g]).normalize(),m.setXYZ(g,u.x,u.y,u.z)}return l}function Rc(y,t){const s=[];let e=Math.round(y*3267)+61*t>>>0;const i=()=>((e=Math.imul(e,1664525)+1013904223)>>>0)/4294967296;let n=-y*.48+i();for(;n<y*.48;){const o=.12+.46*i()**1.7,r=1+Math.floor(7*i()**1.48),a=(i()-.5)*.13;for(let l=0;l<r&&n<y*.48;l++){const c=(l+.35)/r-.5,h=o*(1.04-2.01*c*c)*(.58+.6*i()),u=.009+h*.056+.009*i();s.push({x:n,drop:h,r:u,lean:a+(i()-.5)*.15}),n+=.054+i()*.105}n+=.38+i()**1.43*2.64}return s}class Dc{constructor(t,s,e,i,n,o=!1){this.terrain=t,this.collisions=s,this.architecture=e,this.summitTemplate=i,this.baseTemplate=n,this.mobilePerf=o}group=new bt;fixed=[];hotAirBalloon=null;balloonBaseY=0;elapsed=0;detailPropGroups=[];build(t,s,e){const i=[],n=new ht({color:12091719,roughness:.78,metalness:.04}),o=new ht({color:6045740,roughness:.82,metalness:.05}),r=new ht({color:9258806,roughness:.86,metalness:.02}),a=new ht({color:4541527,roughness:.9,metalness:.04}),l=new ht({color:7293494,roughness:.76,metalness:.06}),c=new ht({color:2501427,roughness:.72,metalness:.14}),h=new ht({color:15857147,roughness:.92,metalness:0,vertexColors:!0});h.shadowSide=It;const u=new ht({color:3886435,emissive:new vt(16757852),emissiveIntensity:.36,roughness:.18,metalness:.45,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),d=new ht({color:3104878,emissive:new vt(10216168),emissiveIntensity:.16,roughness:.14,metalness:.55,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),m=new ht({color:14234150,roughness:.42,metalness:.08}),p=new ht({color:14476526,roughness:.42,metalness:.45}),f=new ht({color:1843499,roughness:.46,metalness:.65});f.shadowSide=c.shadowSide=o.shadowSide=It;const g=new ht({color:10186823,roughness:.84,metalness:.02}),x={timberWarm:n,timberDark:o,brickRed:r,stonePlinth:a,museumBrown:l,roofSlate:c,snowCap:h,glassWarm:u,glassTeal:d,accentRed:m,steelWhite:p,steelDark:f,woodDeck:g};for(const w of t.landmarks)w.kind==="summit_lodge"?this.buildSummitPlazaComplex(w.pos[0],w.pos[2],x,s,e,i):w.id==="base_a"?this.buildZoneABaseComplex(w.pos[0],w.pos[2],x,s,e,i):w.id==="base_b"&&this.buildZoneBBaseComplex(w.pos[0],w.pos[2],x,s,e,i);this.buildGondolaTerminalSignage(t,x),this.buildHillsideLandmarkSign(760,-760,.42,"将军山 · ALTAY SKI"),this.group.traverse(w=>{if(!(w instanceof et)||w.material!==h||w.geometry.hasAttribute("color"))return;const v=new Float32Array(w.geometry.attributes.position.count*3).fill(1);w.geometry.setAttribute("color",new wt(v,3))}),this.architecture.decorate(this.group,x);for(const w of this.group.children){if(w===this.hotAirBalloon||(w instanceof bt&&_l(w),this.detailPropGroups.some(b=>b.obj===w)))continue;const v=new Is().setFromObject(w,!0);v.isEmpty()||this.fixed.push({root:w,bounds:v.expandByScalar(.1)})}return i}prepareView(t,s,e,i){for(const{root:n,bounds:o}of this.fixed)n.visible=i.intersectsBox(o)||e.intersectsBox(o)&&!t.hiddenBySlope(s,o)}update(t,s){if(this.elapsed+=t,this.hotAirBalloon&&(this.hotAirBalloon.position.y=this.balloonBaseY+Math.sin(this.elapsed*.72)*1.15,this.hotAirBalloon.rotation.y=Math.sin(this.elapsed*.28)*.14),this.mobilePerf&&s&&this.detailPropGroups.length>0)for(let i=0;i<this.detailPropGroups.length;i++){const n=this.detailPropGroups[i],o=s.x-n.x,r=s.z-n.z;n.obj.visible=o*o+r*r<=144400}}signs=[];setNightFactor(t){for(const s of this.signs)s.emissiveIntensity=.035+.93*t*t}createSignMaterial(t,s=.4){const e=new ht({map:t,emissiveMap:t,emissive:16770750,emissiveIntensity:.035,roughness:s,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-4});return this.signs.push(e),e}createCanvasSignTexture(t,s,e,i,n){const o=document.createElement("canvas");o.width=1024,o.height=256;const r=o.getContext("2d");r.fillStyle=e,r.fillRect(0,0,o.width,o.height),n&&(r.fillStyle=n,r.fillRect(0,0,o.width,18),r.fillRect(0,o.height-18,o.width,18)),r.fillStyle=i,r.textAlign="center",r.textBaseline="middle",r.font='bold 92px "PingFang SC", "Microsoft YaHei", sans-serif',r.fillText(t,o.width*.5,s?104:128),s&&(r.font='600 44px "Inter", "PingFang SC", sans-serif',r.globalAlpha=.88,r.fillText(s,o.width*.5,192));const a=new ne(o);return a.colorSpace=Zt,a.anisotropy=4,a}addPitchedSnowRoof(t,s,e,i,n,o,r,a=!1){const l=new or,c=e*.5+.9;l.moveTo(-c,0),l.lineTo(0,n),l.lineTo(c,0),l.closePath();const h=a?s-.28:s+1.6,u=new nr(l,{depth:h,bevelEnabled:!1});u.translate(0,0,-h*.5),u.rotateY(Math.PI/2);const d=new et(u,o);d.position.y=i,d.castShadow=!0,d.receiveShadow=!0,t.add(d);const m=Math.hypot(c,n),p=Math.atan2(n,c);for(const f of[-1,1]){const g=-m*.5,x=[[0,.178],[.052,.154],[.096,.094],[.117,.027],[.108,-.036],[.069,-.093],[-.032,-.127],[-.167,-.156]],w=a,v=Math.ceil(s*(w?this.mobilePerf?2.53:4.87:1.16)),b=w?this.mobilePerf?12:17:5;w||(x.splice(1,2),x.splice(3,1));const S=new Nt(1,1,v+4,b+x.length-1),M=S.attributes.position,k=m*.5,P=a?[-1,1].map(R=>tn(s-.4,c,f,R)):[],A=Array.from({length:v+1},(R,C)=>{const B=f*(C/v-.5)*(s+1.52),D=.51*Me(B,3.77,e*f)+.35*Me(B,1.35,s*f)+.14*Me(B,.54,s+.471),E=Me(B,.73,f*e+.173),F=L.smoothstep(.72*E+.28*D,.52,.91);return{load:D,runoff:F,tooth:Me(B,.38,e*f+2.13)-.5}}),z=new wt(new Float32Array(3*M.count),3);S.setAttribute("color",z);for(let R=0;R<=b+x.length-1;R++)for(let C=-2;C<=v+2;C++){const B=f*(L.clamp(C/v,0,1)-.5),D=Math.max(-C,C-v,0),E=B*(s+1.52),F=Math.min(R/b,1),[I,_]=R<b?[0,.19]:x[R-b],N=f*(L.lerp(g,k,F)+I),Y=.051*Math.cos(E*.67+N*.76)+.023*Math.cos(E*2.02+N*1.36),V=L.smoothstep(Math.abs(B),.394,.497),{load:H,runoff:X,tooth:W}=A[Math.max(0,Math.min(v,C))],K=L.smoothstep(F,.69,1),Z=(.058*H+.039*X)*W,q=f*c*.48+N*Math.cos(p)-f*_*Math.sin(p);let j=0,O=0;for(const nt of P){const it=Math.max(0,Math.abs(E-nt.x)-.77),ot=(q-nt.z)*f,rt=Math.max(0,Math.abs(ot)-.94);j+=.57*Math.exp(-5.4*(it*it+rt*rt)),O+=(.089+.052*Math.cos(E*4.1+ot))*Math.exp(-3.75*(it*it+(ot+1.08)**2))}const G=f*q-(c-1.01),J=a?.19*Math.exp(-11.8*G*G):0,Q=Math.max(.43,1-j-J-.17*X*K);z.setXYZ(R*(v+5)+C+2,Q,Math.pow(Q,.87),Math.pow(Q,.64));const $=_+Y+O+K*(.262*H-.097-.126*X+Z)-V*.064+L.smoothstep(E,-s*.4,s*.42)*.094*(1-K),tt=.36*H-.095+.12*X-.13*V+.58*Z,st=D===1?.093:D===2?-.029:0,at=D===1?$-.095:D===2?-.28:$;M.setXYZ(R*(v+5)+C+2,E+Math.sign(B)*st+V*.042*Math.sin(4*N+e),at,N+f*K*tt)}S.computeVertexNormals();const T=new et(S,r);T.position.set(0,i+n*.52+.16,f*c*.48),T.rotation.x=f*p,T.castShadow=T.receiveShadow=!0,t.add(T)}}hallDetails(t,s,e,i,n,o,r){const a=(v,b,S,M,k,P,A)=>{const z=new et(new ct(k,P,A),s[v]);return z.position.set(b,S,M),z.castShadow=z.receiveShadow=!0,t.add(z),z},l=Math.atan2(o,i*.5+1.2),c=(e-.84)/r;for(const v of[-1,1]){const b=v*(i*.5+.07);a("timberDark",0,n-.32,b,e,.29,.34);for(let B=0;B<=r;B++){const D=(B-r*.5)*c;if(a("timberDark",D,n*.49,b+v*.042,.21,n,.32),a("stonePlinth",D,.57,b+v*.07,.29,.98,.34),a("timberWarm",D,n-.05,b+v*.36,.115,.19,1.66).rotation.x=v*l,B===r)continue;const E=B===Math.floor(r*.5)&&v>0,F=D+c*.5,I=E?2.09:2.52,_=E?3.24:2.65;a("timberDark",F,I,b,c-.14,_+.31,.18);const N=e<18&&v>0;N&&!s.coffeeRoom&&(s.coffeeRoom=s.glassWarm.clone(),s.coffeeRoom.name="CoffeeRoom");const Y=a(N?"coffeeRoom":"glassWarm",F,I,b+v*.105,c-.33,_,.078);if(N){const{position:H,uv:X}=Y.geometry.attributes;for(let W=0;W<H.count;W++)X.setXY(W,F+H.getX(W),I+H.getY(W)-2.65)}a("steelDark",F,I,b+v*.17,.072,_,.12),a("steelDark",F,I+_*.254,b+v*.17,c-.25,.072,.12),a("roofSlate",F,I-_*.5,b+v*.19,c-.21,.08,.36);const V=.5+.33*Math.sin(3.61*B+e*v)+.17*Math.cos(11.83*B+i);if(!E&&V>.31){const H=.23+1.97*V*V,X=I+_*.5,W=B%3===1?"steelWhite":"woodDeck",K=c-.38,Z=F+.038*Math.sin(8*B);a(W,Z,X-H*.5,b+v*.154,K,H,.018),a("steelDark",Z,X-H,b+v*.184,K,.046,.066);for(let q=1;q<H/.18;q++)a("timberDark",Z,X-.18*q,b+v*.167,K,.016,.021)}if(!E&&(B===0||B===r-1))for(let H=0;H<6;H++){const X=F+Math.sign(F)*(c*.5-.18-.129*H);a("timberWarm",X,I,b+v*.23,.063,_+.23,.118).rotation.y=v*.48}if(E){a("roofSlate",F,3.92,b+v*.45,c+.52,.17,1.47),a("snowCap",F,4.054,b+v*.45,c+.48,.138,1.52);for(const H of[-1,1])a("steelWhite",F+H*.19,1.67,b+v*.23,.047,.66,.06)}}for(let B=-1;B<=1;B++)a("timberDark",v*(e*.5+.032),2.54,B*i*.27,.21,2.86,i*.22),a("glassWarm",v*(e*.5+.15),2.57,B*i*.27,.07,2.53,i*.19),a("timberDark",v*(e*.5+.21),2.54,B*i*.27,.06,2.72,.095);const S=v*(e*.5+.149),M=i*.5+1.2,k=Math.ceil(o/.187);for(let B=0;B<k;B++){const D=o/k,E=M*(1-(B+.66)/k),F=B%7===4||B===0?"timberDark":"timberWarm";a(F,S+v*.007*Math.sin(7*B),n+D*(B+.48),0,.121,.958*D,2*E)}a("timberDark",S+.063*v,n+.02,0,.236,.261,i+.24);const P=Math.hypot(M,o);for(const B of[-1,1])a("roofSlate",0,n+o*.5+.021,B*M*.5,e+1.926,.126,P+.06).rotation.x=B*l,a("timberDark",v*(e*.5+.956),n+o*.5-.065,B*M*.5,.126,.292,P+.06).rotation.x=B*l,a("timberWarm",v*(e*.5+1.026),n+o*.5-.032,B*M*.5,.026,.122,P+.06).rotation.x=B*l;for(let B=-2;B<=2;B++){const D=B*i*.225,E=o*(1-Math.abs(D)/M);B&&a("timberDark",S+v*.102,n+E*.5-.11,D,.156,E,.185),a("timberDark",v*(e*.5+.525),n+E-.197,D,.986,.253,.221)}const A=n+o*.545;a("timberDark",S+v*.133,A,0,.189,1.16,1.64),a("steelDark",S+v*.235,A,0,.038,.919,1.406);for(let B=-3;B<=3;B++)a("woodDeck",S+v*.287,A+B*.121,0,.127,.057,1.43).rotation.z=-v*.38;a("timberDark",S+v*.265,A+.608,0,.376,.11,1.81);for(const B of[-1,1]){const{x:D,z:E}=tn(e,i*.5+1.2,v,B),F=n+o-Math.abs(E)*Math.tan(l),I=(_,N,Y,V,H,X,W)=>{const K=Y*Math.cos(l),Z=a(_,D+N,F+V-Math.sin(l)*Y,E+v*K,H,X,W);Z.rotation.x=v*l};I("roofSlate",0,0,.369,1.41,.52,2.08),I("steelDark",0,0,.659,1.52,.139,2.17),I("glassTeal",0,0,.742,1.34,.069,1.91),I("steelDark",0,.03,.79,1.4,.046,.062);for(const _ of[!0,!1]){if(B===-1&&!_)continue;const N=new Nt(1,1,this.mobilePerf?14:24,this.mobilePerf?9:17),Y=N.attributes.position,V=B<0?.12:.58,H=new pt(new Float32Array(3*Y.count),3);N.setAttribute("color",H);for(let W=0;W<Y.count;W++){const K=2*Y.getX(W),Z=.5-Y.getY(W),q=D*v+(_?2.45:-1),j=.67*Me(K,.71,q)+.33*Me(K,.28,q-.42),O=(_?1.04:.78)+Z*(1.19+V*j)-(.22+V*j)+.046*Math.cos(5.2*K+D),G=1-L.smoothstep(Math.abs(K),.39,.99),J=1-L.smoothstep(Z,.38,.995),Q=Math.exp(-(((Z-.232-.141*j)/(.32+.13*j))**2)),$=.176+(.69+.17*V+.103*j)*Q*G*J,tt=K*(_?1.25:1.53)+.093*Z*Math.sin(D),st=1-.38*G*Math.exp(-Z*6.9)-.079*(1-j);H.setXYZ(W,st,st**.81,st**.56);const at=_?-v*tt:-O,nt=_?-O:v*tt;Y.setXYZ(W,at,$-Math.sin(l)*nt,v*Math.cos(l)*nt)}N.computeVertexNormals();const X=new et(N,s.snowCap);X.position.set(D,F,E),X.castShadow=X.receiveShadow=!0,t.add(X)}}const z=v*(i*.5+.19);for(const B of[0,.18])a("steelDark",0,n+1.16+B,z,e+.27,.064,.096);for(let B=0;B<=r;B++)a("steelDark",(B-r*.5)*c,n+1.04,z,.065,.68,.078);a("timberDark",0,n-.046,v*(i*.5+1.04),e+1.8,.28,.17);for(const{x:B,drop:D,r:E,lean:F}of Rc(e,v)){const I=new et(new Fn(E,D,5),s.snowCap);I.rotation.z=Math.PI+F,I.position.set(B,n+.058-D*.5,v*(i*.5+1.108)),I.receiveShadow=!0,t.add(I)}const T=(B,D)=>this.terrain.getBaseHeight(B,D),R=pe([en(e,i,r,v,t,T),en(e,i,r,v,t,T,!0)]),C=new et(R,this.terrain.mesh.material);C.castShadow=C.receiveShadow=!0,t.add(C),a("steelDark",v*(e*.5-.24),n*.5,v*(i*.5+.26),.12,n,.13)}const h=e<19;this.terrain.doors.set(this.terrain.traffic,h?0:1,t,.5*i+.24);const u=this.createCanvasSignTexture(h?"山顶咖啡":"雪友休息厅",h?"SUMMIT COFFEE":"MOUNTAIN LOUNGE",h?"#243936":"#45322a","#f3ead6",h?"#bd703c":"#93765a"),d=new et(new Nt(3.48,.87),this.createSignMaterial(u)),m=-e*.246,p=3.28,f=.5*i+.357;a("timberDark",m,p,f-.037,3.63,1.014,.069),d.position.set(m,p,f+.006),t.add(d);const g=-e*.31,x=-i*.2,w=n+o+.52;a("brickRed",g,w-1.45,x,1.19,2.9,1.34),a("steelDark",g,w+.17,x,1.03,.43,1.1),a("roofSlate",g,w+.38,x,1.5,.14,1.61),a("snowCap",g,w+.51,x,1.49,.16,1.6)}buildSummitPlazaComplex(t,s,e,i,n,o){const[r,a]=n(t-28,s-24,15),l=Bs(this.terrain,r,a,.62,15,9.65),c=this.summitTemplate.clone(!0);c.position.set(r,l,a),c.rotation.y=.62,c.traverse(w=>{w instanceof et&&(w.castShadow=w.receiveShadow=!0)});const h=this.createCanvasSignTexture("光明顶 · 夕阳观景大厅","JIANGJUNSHAN SUMMIT","#231f20","#fff7e8","#e63b2e"),u=new et(new Nt(6.8,1.6),this.createSignMaterial(h,.4));u.position.set(0,8.95,9.05),c.add(u),this.group.add(c),this.collisions.addLodge(c,30,12),o.push([r,a]);const d=(w,v,b,S)=>{const M=(z,T)=>o.every(([R,C],B)=>Math.hypot(z-R,T-C)>b+(B===0?20:13)),k=n(w,v,S);if(M(...k)&&i(...k,S))return k;let P=null,A=1/0;for(let z=10;z<=90;z+=10)for(let T=0;T<24;T++){const R=w+z*Math.cos(T*Math.PI/12),C=v+z*Math.sin(T*Math.PI/12);if(!M(R,C)||!i(R,C,S))continue;const B=z+3*this.terrain.getSlopeDeg(R,C);B<A&&(A=B,P=[R,C])}return P},m=d(r+24,a-18,12,11);if(m){const[w,v]=m,b=this.terrain.getBaseHeight(w,v),S=new bt;S.position.set(w,b,v),S.rotation.y=.28;const M=new et(new ct(18,3.6,10.6),e.stonePlinth);M.position.y=-1.3;const k=new et(new ct(17.4,4.4,10),e.timberWarm);k.position.y=2.6,k.castShadow=!0,S.add(M,k),this.hallDetails(S,e,17.4,10,4.75,3.4,7),this.addPitchedSnowRoof(S,17.8,10.6,4.75,3.4,e.roofSlate,e.snowCap,!0),this.group.add(S),this.collisions.addBox("cafe",w,v,S.rotation.y,9,5.45,b+9.28),o.push([w,v])}const p=d(t-28,s+28,13,12);if(p){const[w,v]=p,b=this.terrain.getBaseHeight(w,v),S=new bt;S.position.set(w,b,v),S.rotation.y=2.25;const M=new et(new ct(21,3.8,11.4),e.stonePlinth);M.position.y=-1.4;const k=new et(new ct(20.4,5.2,10.8),e.timberWarm);k.position.y=3,k.castShadow=!0,S.add(M,k),this.hallDetails(S,e,20.4,10.8,5.55,4,9),this.addPitchedSnowRoof(S,20.8,11.4,5.55,4,e.roofSlate,e.snowCap,!0),this.group.add(S),this.collisions.addBox("west",w,v,S.rotation.y,10.5,5.85,b+10.7),o.push([w,v])}const f=d(t-10,s-8,6,6);if(f){const[w,v]=f,b=this.terrain.getBaseHeight(w,v),S=new bt;S.position.set(w,b,v),S.rotation.y=.55;const M=new et(new ct(8.2,2.6,6.2),e.stonePlinth);M.position.y=-.8;const k=new et(new ct(7.8,3.4,5.8),e.brickRed);k.position.y=2,k.castShadow=!0;const P=new et(new ct(1.4,2.3,.16),e.timberDark);P.position.set(0,1.4,2.94),S.add(M,k,P),this.addPitchedSnowRoof(S,8,6.2,3.65,2.2,e.roofSlate,e.snowCap),this.group.add(S),this.collisions.addBox("cabin",w,v,S.rotation.y,4.1,3.1,b+6),o.push([w,v])}const g=r+14,x=a+15;if(i(g,x,5)){const w=this.terrain.getBaseHeight(g,x),v=new bt,b=new bt;b.position.set(g-6,w,x-4),b.rotation.y=.6;const S=new et(new ct(.32,3.6,.32),e.accentRed);S.position.set(-2.2,1.8,0);const M=new et(new ct(.32,3.6,.32),e.accentRed);M.position.set(2.2,1.8,0);const k=new et(new ct(4.72,.42,.34),e.accentRed);k.position.set(0,3.5,0);const P=new et(new ct(4.72,.36,.45),e.accentRed);P.position.set(0,.25,0),b.add(S,M,k,P),v.add(b);for(const[T,R]of[[0,0],[4.2,1.5],[-3.5,3.8],[1.8,5.2]]){const C=g+T,B=x+R,D=this.terrain.getBaseHeight(C,B),E=new et(new ct(2,.82,1),e.woodDeck);E.position.set(C,D+.41,B),E.castShadow=!this.mobilePerf,v.add(E)}const A=new et(new jt(.18,.28,17.5,10),e.steelWhite);A.position.set(g-9,w+8.7,x+7),A.castShadow=!this.mobilePerf;const z=new et(new ar(.95,.16,8,16),new qt({color:16774095}));z.rotation.x=Math.PI/2,z.position.set(g-9,w+17.4,x+7),v.add(A,z),this.group.add(v),this.detailPropGroups.push({obj:v,x:g,z:x})}}buildZoneABaseComplex(t,s,e,i,n,o){const[r,a]=n(t,s,22),l=.35,c=Bs(this.terrain,r,a,l,21.5,12.5),h=this.baseTemplate.clone(!0);h.position.set(r,c,a),h.rotation.y=l,h.traverse(v=>{v instanceof et&&(v.castShadow=v.receiveShadow=!0)});const u=this.createCanvasSignTexture("将军山 A区雪具大厅","ZONE A SKI SERVICE HALL","#1e2430","#ffffff","#e63b2e"),d=new et(new Nt(9.8,2.2),this.createSignMaterial(u,.4));d.position.set(0,8.95,12.04),h.add(d),this.group.add(h),this.collisions.addLodge(h,43,18),o.push([r,a]);const m=Math.cos(l),p=Math.sin(l),f=r+m*56-p*8,g=a-p*56-m*8;if(i(f,g,14)){const v=this.terrain.getBaseHeight(f,g),b=new bt;b.position.set(f,v,g),b.rotation.y=l+.12;const S=new et(new ct(46,8.4,18),e.museumBrown);S.position.y=3.8,S.castShadow=!0;const M=new et(new ct(45.4,.5,17.4),e.snowCap);M.position.y=8.2;const k=new et(new ct(15,5.2,11),e.timberWarm);k.position.set(13.5,10.6,0),k.castShadow=!0;const P=new et(new ct(12.2,3.6,.25),e.glassWarm);P.position.set(13.5,10.6,5.55),b.add(S,M,k,P);const A=new bt;A.position.x=13.5,this.addPitchedSnowRoof(A,15.6,11.6,13.1,2.2,e.roofSlate,e.snowCap),b.add(A);const z=this.createCanvasSignTexture("阿勒泰 人类滑雪起源地博物馆","MUSEUM OF THE ORIGIN OF SKIING","#6f4a36","#f7ede2"),T=new et(new Nt(24,4.2),this.createSignMaterial(z,.65));T.position.set(-4,5.4,9.08),b.add(T),this.group.add(b),this.collisions.addBox("museum",f,g,b.rotation.y,23,9,v+15.7),o.push([f,g])}for(let v=1;v<=4;v++){const b=r-m*(34+v*24)-p*(v*4),S=a+p*(34+v*24)-m*(v*4);if(!i(b,S,11))continue;const M=this.terrain.getBaseHeight(b,S),k=new bt;k.position.set(b,M,S),k.rotation.y=l-.08*v;const P=new et(new ct(19,11.8,12.6),e.timberDark);P.position.y=5.4,P.castShadow=!this.mobilePerf;const A=new et(new ct(15.4,8.8,.22),e.glassWarm);A.position.set(0,5.6,6.35),k.add(P,A),this.addPitchedSnowRoof(k,19.4,13,11.2,3.6,e.roofSlate,e.snowCap),this.group.add(k),this.collisions.addBox("hotel-"+v,b,S,k.rotation.y,9.5,6.5,M+15),o.push([b,S])}const x=r-42,w=a+46;if(i(x,w,10)){const v=this.terrain.getBaseHeight(x,w),b=this.createHotAirBalloon();this.balloonBaseY=v+14.5,b.position.set(x,this.balloonBaseY,w),this.group.add(b),this.hotAirBalloon=b}}buildZoneBBaseComplex(t,s,e,i,n,o){const[r,a]=n(t,s,22),l=this.terrain.getBaseHeight(r,a),c=-.8,h=new bt;h.position.set(r,l,a),h.rotation.y=c;const u=new et(new ct(52,4,20),e.stonePlinth);u.position.y=-1.4;const d=new et(new ct(50,9.6,18.6),e.glassTeal);d.position.y=5.2,d.castShadow=!0;const m=new et(new ct(51.4,.9,19.6),e.steelWhite);m.position.y=10.2;const p=new et(new ct(50.2,.45,18.4),e.snowCap);p.position.y=10.8;const f=new et(new ct(8.8,9.8,19.2),e.timberWarm);f.position.set(0,5.2,.15);const g=this.createCanvasSignTexture("将军山","ALTAY SKI","#b88147","#ffffff"),x=new et(new Nt(7.8,3.2),this.createSignMaterial(g,.48));x.position.set(0,7.2,9.88);const w=this.createCanvasSignTexture("将  军  山  滑  雪  场","","#d93226","#ffffff"),v=new et(new ct(38,4.2,.55),this.createSignMaterial(w,.35));v.position.set(0,12.8,8.8),v.castShadow=!this.mobilePerf;const b=new et(new ct(56,1.2,12.5),e.woodDeck);b.position.set(0,.4,15.2),b.receiveShadow=!0,h.add(u,d,m,p,f,x,v,b),this.group.add(h),this.collisions.addBox("B",r,a,c,26,10,l+15),this.collisions.addBox("B",r,a,c,28,6.25,l+1,15.2),o.push([r,a]);const S=Math.cos(c),M=Math.sin(c),k=r+S*42,P=a-M*42;if(i(k,P,12)){const A=this.terrain.getBaseHeight(k,P),z=new bt;z.position.set(k,A,P),z.rotation.y=c+.15;const T=new et(new ct(24,12.6,14),e.timberDark);T.position.y=5.8,T.castShadow=!this.mobilePerf;const R=new et(new ct(20,9.6,.22),e.glassWarm);R.position.set(0,6,7.05),z.add(T,R),this.addPitchedSnowRoof(z,24.4,14.4,12,3.8,e.roofSlate,e.snowCap),this.group.add(z),this.collisions.addBox("hotel-b",k,P,z.rotation.y,12,7.2,A+16),o.push([k,P])}}buildGondolaTerminalSignage(t,s){const e=new ht({color:9425908,roughness:.32,metalness:.15});for(const i of t.lifts){if(i.type!=="gondola"||i.pylons.length<2)continue;const n=i.name.includes("3号"),o=i.name.includes("5号"),r=i.name.includes("7号");if(!n&&!o&&!r)continue;const a=n?"3号索道":o?"5号索道":"7号索道",l=`L=${i.length}m · ΔH=${i.topElevation-i.baseElevation}m`,c=this.createCanvasSignTexture(a,l,"#141923","#ffffff","#e63b2e"),h=this.createSignMaterial(c,.35),u=i.pylons[i.pylons.length-2],d=i.pylons[i.pylons.length-1],m=Math.atan2(d[0]-u[0],d[2]-u[2])+Math.PI,p=new bt;p.position.set(d[0],Vn(this.terrain,d[0],d[2],m,1),d[2]),p.rotation.y=m;const f=new et(new ct(12.92,.12,20.8),s.accentRed);f.position.set(0,6.65,0);const g=new et(new Nt(8.2,1.74),h);g.position.set(-6.52,7.92,0),g.rotation.y=-Math.PI/2;const x=new et(new Nt(8.2,1.74),h);if(x.position.set(6.52,7.92,0),x.rotation.y=Math.PI/2,p.add(f,g,x),n){const w=new et(new ct(11.6,.28,.14),e);w.position.set(0,6.72,10.43),p.add(w)}this.group.add(p)}}buildHillsideLandmarkSign(t,s,e,i){const n=this.terrain.getBaseHeight(t,s),o=this.createCanvasSignTexture(i,"中国雪都 · 阿勒泰","#162030","#ffffff","#e63b2e"),r=new et(new ct(30,6.2,.45),new ht({map:o,roughness:.45}));r.position.set(t,n+3.4,s),r.rotation.y=e,r.castShadow=!this.mobilePerf,this.group.add(r)}createHotAirBalloon(){const t=new bt,s=document.createElement("canvas");s.width=512,s.height=256;const e=s.getContext("2d"),i=["#e63b2e","#f59e0b","#facc15","#22c55e","#0ea5e9","#6366f1"],n=12;for(let u=0;u<n;u++)e.fillStyle=i[u%i.length],e.fillRect(u/n*s.width,0,s.width/n+1,s.height);const o=new ne(s);o.colorSpace=Zt;const r=new uo(5.6,20,14);r.scale(1,1.22,1);const a=new et(r,new ht({map:o,roughness:.65}));a.position.y=7.4,a.castShadow=!this.mobilePerf;const l=new et(new jt(2.1,1.3,2.2,14),new ht({color:15088430,roughness:.65}));l.position.y=1.6;const c=new et(new ct(1.7,1.35,1.7),new ht({color:8147762,roughness:.88}));c.position.y=-1.6;const h=new qt({color:3359061});for(const[u,d]of[[-.75,-.75],[.75,-.75],[-.75,.75],[.75,.75]]){const m=new et(new jt(.03,.03,2.6,4),h);m.position.set(u,-.2,d),t.add(m)}return t.add(a,l,c),t}}class Lc{constructor(t,s,e,i=!1,n=!1){this.terrain=t,this.collisions=s,this.park=e,this.mobilePerf=i,this.treeCoverage=n,this.group.add(this.trailRibbonGroup),this.group.add(this.nightLightsGroup)}group=new bt;trailRibbonGroup=new bt;trailHitMeshes=[];trailMaterials=new Map;animatedLifts=[];gondolas=[];chairs=[];forest=[];details=[];view=new xt;frustum=new Fi;tiles;staticBatches=[];detailRange=1;frameHeight={value:720};stationDetails=[];architecture=new Il;get windowReflections(){return this.architecture.reflections}liftDummy=new Fe;liftPosTmp=new U;liftTanTmp=new U;cityMaterial=null;nightLightsGroup=new bt;flagUniforms={uTime:{value:0}};snowCannonEmitters=[];cannonMistGeo=null;cannonMistPos=null;cannonMistSeeds=null;loader=new Oi;jjLandmarks=null;mobileStepAcc=0;mobileFrameToggle=!1;async buildAll(t,s,e){const[i,n,o,r,a,l,c,h,u,d,m,p]=await Promise.all([_t(this.loader,gt("/models/gondola_pro.glb?v=2"),164e3),_t(this.loader,gt("/models/chairlift_pro.glb"),56e3),_t(this.loader,gt("/models/lift_pylon.glb?v=2"),153e3),_t(this.loader,gt("/models/lift_terminal.glb?v=4"),253456),_t(this.loader,gt("/models/summit_lodge.glb?v=5"),782216),_t(this.loader,gt("/models/base_lodge.glb?v=5"),1042336),_t(this.loader,gt("/models/resort_chalet.glb?v=5"),319532),_t(this.loader,gt("/models/pine_tree.glb"),105e3),_t(this.loader,gt("/models/pine_larch.glb"),16e4),_t(this.loader,gt("/models/snow_cannon.glb"),1e4),_t(this.loader,gt("/models/snowcat.glb"),38e3),_t(this.loader,gt("/models/ski_jump_tower.glb"),18e3)]);t={...t,lifts:Tc(t.lifts)},this.tiles=new Pc(this.terrain.mesh,this.terrain.pisteSurface),this.group.add(this.tiles.mesh),this.architecture.prepare(l.scene,a.scene,c.scene,r.scene),this.buildTrailsGuardrailsAndProps(t.trails,d.scene,e),this.buildLifts(t.lifts,i.scene,n.scene,o.scene,r.scene);const f=this.buildLandmarks(t,a.scene,l.scene,c.scene,m.scene,p.scene);this.buildAltayCity(s,t.trails,t.landmarks),this.buildForest(h.scene,u.scene,t.trails,t.lifts,t.landmarks,f,s),this.buildAlpineRockOutcrops(t.trails,t.lifts),this.buildNightFloodlights(t.trails),this.buildCannonSnowPlumes()}createSafetyNetTexture(t){const s=document.createElement("canvas");s.width=768,s.height=256;const e=s.getContext("2d");e.fillStyle=t,e.globalAlpha=.022,e.fillRect(0,8,s.width,s.height-8);const i=(o,r)=>{const a=o*Math.PI/24,l=Math.sin(r*.182);return[o*16+3.9*Math.sin(3*a+.25*r)+l*3.1*Math.sin(11*a-r),9+14*r+l*(4.1*Math.sin(a*6+.43*r)+2.2*Math.cos(a*13-r*.34))]};e.lineJoin="round",e.lineCap="round";for(const o of[1,-1])for(let r=-18;r<68;r+=2){e.beginPath();for(let a=0;a<18;a++){const[l,c]=i(r+o*a,a);e.lineTo(l,c),e.globalAlpha=.91,e.fillRect(l-2.4,c-2.65,4.8,5.3)}e.globalAlpha=o===1?.92:.76,e.strokeStyle=t,e.lineWidth=2.53+.32*Math.sin(r*2.61),e.stroke()}for(const o of[6,239]){e.globalAlpha=1,e.fillStyle=t,e.fillRect(0,o,768,o===6?12:6),e.fillStyle="#792f25",e.globalAlpha=.47,e.fillRect(0,o+11,768,3),e.fillStyle="#ffd598",e.fillRect(0,o+1,768,1.7);for(let r=0;r<768;r+=8)e.fillRect(r,o+9,4,1.05)}e.globalCompositeOperation="source-atop";for(let o=0;o<768;o++){const r=o*Math.PI/384,a=24+12*Math.cos(r*2)+6*Math.sin(r*9)+4*Math.cos(r*31),l=e.createLinearGradient(0,256-a,0,256);l.addColorStop(0,"rgba(226,235,245,0)"),l.addColorStop(1,"rgba(226,235,245,.95)"),e.fillStyle=l,e.globalAlpha=1,e.fillRect(o,256-a,1,a)}const n=new ne(s);return n.wrapS=Lt,n.wrapT=Be,n.colorSpace=Zt,n.anisotropy=4,n}buildTrailsGuardrailsAndProps(t,s,e){const i=this.createSafetyNetTexture("#e84518"),n=this.createSafetyNetTexture("#1e80e0"),o=new ht({map:i,transparent:!0,alphaTest:.105,depthWrite:!1,side:It,forceSinglePass:!0,roughness:.65}),r=new ht({map:n,transparent:!0,alphaTest:.105,depthWrite:!1,side:It,forceSinglePass:!0,roughness:.65}),a=new jt(.065,.075,2.25,6);a.translate(0,1.05,0);const l=new ht({roughness:.35,metalness:.15}),c=[],h=new jt(.042,.048,1.95,6);h.translate(0,.92,0);const u=[],d=Je(s),m=[],p=[],f=new ct(.45,5.2,.45);new ct(10.5,.85,.55);const g=new ht({color:1448482,roughness:.35,metalness:.65}),x=new ht({color:15088430,roughness:.3}),w=new Fe,v={pos:[],uv:[],idx:[],vertCount:0},b={pos:[],uv:[],idx:[],vertCount:0},S=(z,T)=>{if(z.length<4)return;const R=T===o?v:b;let C=0;const B=this.mobilePerf?3:7,D=E=>E.y+1.67+.139*Math.sin(E.x*.85+E.z*.31);for(let E=1;E<z.length;E++){const F=z[E-1],I=z[E],_=I.x-F.x,N=I.z-F.z,Y=Math.max(.01,Math.hypot(_,N)),V=z[Math.floor((E-1)/2)*2],H=.315+.131*Math.sin(V.x*1.43+V.z*.59),X=E===z.length-1&&E%2===1?1:2,W=z[Math.floor((E-1)/2)*2+X],K=D(V),Z=D(W);for(let q=E===1?0:1;q<=B;q++){const j=q/B,O=((E-1)%2+j)/X,G=4*O*(1-O),J=F.x+_*j,Q=F.z+N*j,$=G*(.123+.042*Math.sin(J*.93+Q*.52)),tt=this.terrain.getBaseHeight(J,Q),st=L.clamp(K+(Z-K)*O-H*G+G*.026*Math.sin(J*1.14+Q*.42),tt+1.084,tt+1.97),at=L.clamp(V.x+(W.x-V.x)*O,J-.12,J+.12),nt=L.clamp(V.z+(W.z-V.z)*O,Q-.12,Q+.12),it=G*(.063+.042*Math.cos(2.6*J+.81*Q)+.026*Math.sin(Q*4.34-J)),ot=tt-.016+it,rt=(C+Y*j)/6.124,dt=R.vertCount;R.pos.push(J,ot,Q,at+N*$/Y,st,nt-_*$/Y),R.uv.push(rt,0,rt+.022*G,1),q&&R.idx.push(dt-2,dt,dt-1,dt-1,dt,dt+1),R.vertCount+=2}C+=Y}for(let E=0;E<z.length-1;E++)this.collisions.addFenceSegment(z[E].x,z[E].z,z[E+1].x,z[E+1].z)},M=48,k=new Map;for(const z of t){if(z.points.length<2)continue;const T=new Se(z.points.map(D=>new U(D[0],D[1],D[2]))),R=Math.max(10,Math.floor(z.length/6)),C=Math.min(28,Math.max(16,z.width*.48))+5,B=C*C;for(let D=0;D<=R;D++){const E=D/R,F=T.getPointAt(E),I=Math.floor(F.x/M),_=Math.floor(F.z/M),N=`${I},${_}`;let Y=k.get(N);Y||(Y=[],k.set(N,Y)),Y.push({trailId:z.id,x:F.x,z:F.z,r2:B,distM:E*z.length})}}const P=(z,T,R,C,B,D,E)=>{const F=Math.floor(R/M),I=Math.floor(C/M),_=E*2.15;for(let N=-1;N<=1;N++)for(let Y=-1;Y<=1;Y++){const V=k.get(`${F+N},${I+Y}`);if(V)for(let H=0;H<V.length;H++){const X=V[H];if(X.trailId!==z||Math.abs(X.distM-T)<26)continue;const W=X.x-R,K=X.z-C;if(!(W*B+K*D<=0)&&Math.hypot(W,K)<_)return!0}}return!1},A=(z,T,R)=>{const C=Math.floor(T/M),B=Math.floor(R/M),D=7.5*7.5;for(let E=-1;E<=1;E++)for(let F=-1;F<=1;F++){const I=k.get(`${C+E},${B+F}`);if(I)for(let _=0;_<I.length;_++){const N=I[_],Y=N.x-T,V=N.z-R,H=Y*Y+V*V;if(N.trailId===z){if(H<D)return!0}else if(H<N.r2)return!0}}return!1};for(const z of t){if(z.points.length<2)continue;const T=Do[z.difficulty]??Do.intermediate,R=z.points.map(N=>new U(N[0],N[1]+2.5,N[2])),C=new Se(R),B=Math.min(180,Math.max(24,Math.floor(z.length/18))),D=z.featured?2.8:1.7,E=new rr(C,B,D,6,!1),F=new qt({color:T.hex,transparent:!0,opacity:z.featured?.9:.58}),I=new et(E,F);I.userData.noAO=!0,I.userData.trailId=z.id,this.trailRibbonGroup.add(I),this.trailMaterials.set(z.id,F),this.trailHitMeshes.push({mesh:I,trail:z});const _=t.some(N=>N.name==="金光大道"||N.name==="将军山跳台 K95");if(z.grooming!=="backcountry"&&(z.pisteType==="downhill"||z.pisteType==="snow_park"||z.pisteType==="ski_jump")&&z.length>140){const N=Math.min(26,Math.max(15,z.width*.48)),Y=_?z.startElevation>965:z.difficulty==="advanced"||z.difficulty==="expert",V=Y?o:r,H=new vt(Y?15222040:1999072),X=new vt(2041134),W=t.some(Z=>Z.featured);if((z.featured||!W&&z===t[0])&&z.points.length>=5){let Z=Math.min(z.points.length-3,Math.max(0,Math.floor(.02*(z.points.length-1))));for(;Z<z.points.length-5&&(z.points[Z+1][1]>=z.points[Z][1]-.12||z.name==="1号道"&&Z<6);)Z++;const q=z.points[Z],j=z.points[Math.min(z.points.length-1,Z+1)],O=j[0]-q[0],G=j[2]-q[2],J=Math.max(.01,Math.hypot(O,G)),Q=q[0]+O/J*18,$=q[2]+G/J*18,tt=new bt,st=this.terrain.getBaseHeight(Q,$);tt.position.set(Q,st-.25,$),tt.rotation.y=Math.atan2(O,G);const at=new et(f,g);at.position.set(-5.6,2.5,0),at.castShadow=!0;const nt=new et(f,g);nt.position.set(5.6,2.5,0),nt.castShadow=!0;const it=new et(new ct(11.8,.85,.55),g);it.position.set(0,5,0),it.castShadow=!0;const ot=new et(new ct(11.9,.22,.6),x);ot.position.set(0,4.55,0);const rt=Hr(z.name,z.en,T.color,`${z.length}M · MAX ${z.maxSlope}°`,e),dt=new ht({map:rt,roughness:.42,metalness:.1}),lt=new et(new Nt(7.6,2.3),dt);lt.position.set(0,5.2,-.32),lt.rotation.y=Math.PI;const mt=new et(new Nt(7.6,2.3),dt);mt.position.set(0,5.2,.32),tt.add(at,nt,it,ot,mt,lt),tt.updateMatrixWorld(!0);for(const ut of[at,nt,it,ot]){const ft=ut.geometry.clone().applyMatrix4(ut.matrixWorld),yt=new Float32Array(ft.attributes.position.count*3);for(let kt=0;kt<yt.length;kt+=3)ut.material.color.toArray(yt,kt);if(ft.setAttribute("color",new wt(yt,3)),p.push(ft),ut===at||ut===nt){const kt=ut.matrixWorld.elements;this.collisions.addCircle(kt[12],kt[14],.3,"pylon")}tt.remove(ut)}this.group.add(tt)}const K=Math.max(16,Math.floor(z.length/6.5));for(const Z of[-1,1]){let q=[],j=[];const O=()=>{if(q.length>=4){if(S(q,V),q.length%2===0){const G=q[q.length-1].clone();G.y-=.15,j.push({pos:G,color:X})}for(let G=0;G<j.length;G++)c.push(j[G])}q=[],j=[]};for(let G=1;G<K;G++){const J=G/K,Q=C.getPointAt(J),$=C.getTangentAt(J),tt=new U(-$.z,0,$.x).normalize(),st=tt.x*Z,at=tt.z*Z;if(P(z.id,J*z.length,Q.x,Q.z,st,at,N)){O();continue}const nt=Q.x+st*N,it=Q.z+at*N,ot=this.terrain.getBaseHeight(nt,it),rt=q.length>0?q[q.length-1]:null,dt=rt?Math.hypot(nt-rt.x,it-rt.z)>15.5:!1,lt=rt?A(z.id,(rt.x+nt)*.5,(rt.z+it)*.5)||A(z.id,rt.x*.75+nt*.25,rt.z*.75+it*.25)||A(z.id,rt.x*.25+nt*.75,rt.z*.25+it*.75)||this.park.isNearFeature((rt.x+nt)*.5,(rt.z+it)*.5,12):!1;if(A(z.id,nt,it)||this.park.isNearFeature(nt,it,12)||lt){O();continue}if(dt&&O(),q.push(new U(nt,ot,it)),q.length%2===1&&j.push({pos:new U(nt,ot-.15,it),color:G%6===0?H:X}),G%4===2){const ut=Q.x+st*Math.max(4.5,N-1.35),ft=Q.z+at*Math.max(4.5,N-1.35),yt=this.terrain.getBaseHeight(ut,ft);u.push({pos:new U(ut,yt,ft),color:new vt(Z<0?15088430:1999072)})}if(z.featured&&Z===1&&G%24===6){const ut=Q.x+tt.x*(N+3.8),ft=Q.z+tt.z*(N+3.8),yt=this.terrain.getBaseHeight(ut,ft);w.position.set(ut,yt,ft),w.rotation.set(0,Math.atan2(-tt.x,-tt.z),0),w.scale.setScalar(1),w.updateMatrix(),m.push(w.matrix.clone()),this.collisions.addCircle(ut,ft,1,"cannon"),this.snowCannonEmitters.push(new U(ut,yt+3.8,ft))}}O()}}}if(p.length){const z=new et(pe(p),new ht({vertexColors:!0,roughness:.46,metalness:.37}));z.castShadow=z.receiveShadow=!0,this.staticBatches.push(new we(z,160)),this.group.add(z)}for(const[z,T]of[[v,o],[b,r]]){if(z.vertCount===0)continue;const R=new St;R.setAttribute("position",new pt(z.pos,3)),R.setAttribute("uv",new pt(z.uv,2)),R.setIndex(z.idx),R.computeVertexNormals();const C=new et(R,T);C.castShadow=!this.mobilePerf,this.mobilePerf||(C.customDepthMaterial=new li({depthPacking:Pi,map:T.map,alphaTest:.64,side:It})),C.receiveShadow=!this.mobilePerf,C.userData.noAO=!0,this.staticBatches.push(new we(C,126,this.mobilePerf?615:910)),this.group.add(C)}if(c.length>0){const z=new Xt(a,l,c.length);z.castShadow=z.receiveShadow=!0,c.forEach((T,R)=>{w.position.copy(T.pos),w.rotation.set(.013*Math.sin(R*36.9),0,.021*Math.cos(R*7.01)),w.scale.set(1,.968+.061*Math.sin(T.pos.x*.85+T.pos.z*.31),1),w.updateMatrix(),z.setMatrixAt(R,w.matrix),z.setColorAt(R,T.color)}),z.instanceMatrix.needsUpdate=!0,z.instanceColor&&(z.instanceColor.needsUpdate=!0),this.staticBatches.push(new we(z,96,this.mobilePerf?385:570)),this.group.add(z)}if(u.length>0){const z=new Xt(h,l,u.length);u.forEach((T,R)=>{w.position.copy(T.pos),w.rotation.set(0,0,0),w.scale.set(1,1,1),w.updateMatrix(),z.setMatrixAt(R,w.matrix),z.setColorAt(R,T.color)}),z.instanceMatrix.needsUpdate=!0,z.instanceColor&&(z.instanceColor.needsUpdate=!0),this.staticBatches.push(new we(z,96,this.mobilePerf?285:450)),this.group.add(z)}if(m.length>0)for(const z of d){const T=new Xt(z.geo,z.mat,m.length);T.castShadow=!this.mobilePerf,m.forEach((R,C)=>T.setMatrixAt(C,R)),T.instanceMatrix.needsUpdate=!0,this.staticBatches.push(new we(T,108,this.mobilePerf?580:1120)),this.group.add(T)}}highlightTrail(t,s){this.trailRibbonGroup.visible=s;for(const[e,i]of this.trailMaterials.entries())t?e===t?i.opacity=1:i.opacity=.2:i.opacity=.72}buildLifts(t,s,e,i,n){const o=[],r=document.createElement("canvas");r.width=1024,r.height=64*Math.max(1,2*t.length);const a=r.getContext("2d"),l=Ll(this.frameHeight),c=new ht({color:2239802,roughness:.75}),h=new ht({color:7055318,roughness:.25,metalness:.2,transparent:!0,opacity:.42}),u=Je(n),d=Je(i),m=Je(s),p=Je(e);for(const T of[...m,...p]){const R=T.mat;(R.name==="OmegaGlass"||R.name==="OrangeBubble")&&(R.roughness=.14,R.metalness=.41,R.name==="OrangeBubble"&&(R.name="OrangeBubbleGlass"))}const f=[],g=[],x=[],w=[],v=[],b=new Fe;let S=0,M=0;const k=new lr(4.2,5.1,32);k.rotateX(-Math.PI/2);const P=new qt({color:15088430,transparent:!0,opacity:.52,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2});for(const T of t){if(T.pylons.length<2)continue;const R=ua(T),C=T.pylons[0],B=T.pylons[T.pylons.length-1],D=new U(C[0],this.terrain.getBaseHeight(C[0],C[2]),C[2]),E=new U(B[0],this.terrain.getBaseHeight(B[0],B[2]),B[2]),F=k.clone();F.translate(D.x,0,D.z);const I=F.attributes.position;for(let ot=0;ot<I.count;ot++)I.setY(ot,this.terrain.getBaseHeight(I.getX(ot),I.getZ(ot))+.043);if(w.push(F),T.type==="magic_carpet"){const{points:ot,belt:rt,cover:dt}=Sc(T,this.terrain);this.group.add(new et(rt,c),new et(dt,h));const lt=new ei(ot),mt=new ei([...ot].reverse());this.animatedLifts.push({lift:T,category:R.category,categoryLabel:R.categoryLabel,detachable:R.detachable,isGondola:!1,isMagicCarpet:!0,basePos:D,topPos:E,curveUp:lt,curveDown:mt,length:Math.max(30,lt.getLength()),speed:R.speedMs,cabins:[]});continue}const _=T.type==="gondola",N=_?14:12.2,Y=_?3.3:2.7,V=_?1:.82,H=kc(T,this.terrain,Y,N),X=[],W=ot=>{const rt=H[ot];return ot===0||ot===H.length-1?X[ot===0?0:1]+V*6.2:rt[1]+N},K=[],Z=[],q=H[0],j=H[1],O=H[H.length-2],G=H[H.length-1],J=Math.atan2(j[0]-q[0],j[2]-q[2]),Q=Math.atan2(G[0]-O[0],G[2]-O[2]);for(const[ot,rt]of[[q,J],[G,Q+Math.PI]]){const dt=Vn(this.terrain,ot[0],ot[2],rt,V);X.push(dt),b.position.set(ot[0],dt,ot[2]),b.rotation.set(0,rt,0),b.scale.setScalar(V),b.updateMatrix();const lt=f.length,mt=new Set;f.forEach((zt,Yt)=>{(zt.elements[12]-ot[0])**2+(zt.elements[14]-ot[2])**2<1e4&&mt.add(g[Yt])});let ut=(Math.floor(lt/2)+lt%2*3)%4;for(;mt.size<4&&mt.has(ut);)ut=(ut+1)%4;g.push(ut),f.push(b.matrix.clone());const ft=lt*64;a.fillStyle=["#351f1e","#152f41","#412d19","#112e34"][ut],a.fillRect(0,ft,1024,64),a.fillStyle=T.type==="gondola"?"#d74825":"#278296",a.fillRect(0,ft+3,72,58),a.fillStyle="#f5f5eb",a.font="bold 41px system-ui",a.textAlign="center",a.fillText(X.length===1?"↑":"↓",36,ft+47),a.textAlign="left",a.fillText(T.name,95,ft+47,410),a.font="600 26px system-ui",a.fillStyle="#bfced7",a.fillText(T.en,521,ft+43,312),a.textAlign="right",a.fillStyle="#fff",a.font="bold 32px system-ui",a.fillText(Math.round(X.length===1?T.baseElevation:T.topElevation)+" m",996,ft+45);const yt=new Nt(10.95,.69),kt=yt.attributes.uv;for(let zt=0;zt<kt.count;zt++)kt.setY(zt,1-(ft+62-kt.getY(zt)*60)/r.height);const Ct=yt.clone().translate(0,6.59,10.415).applyMatrix4(b.matrix);yt.rotateY(Math.PI).translate(0,6.59,-10.415).applyMatrix4(b.matrix),o.push(yt,Ct),this.collisions.addBox("station-"+T.id+"-"+X.length,ot[0],ot[2],rt,6.73*V,10.4*V,dt+(ut===3?11.69:10.62)*V)}for(let ot=0;ot<H.length;ot++){const rt=H[ot],dt=H[Math.max(0,ot-1)],lt=H[Math.min(H.length-1,ot+1)],mt=new U(lt[0]-dt[0],0,lt[2]-dt[2]).normalize(),ut=new U(-mt.z,0,mt.x).normalize();ot>0&&ot<H.length-1&&(b.position.set(rt[0],rt[1],rt[2]),b.rotation.set(0,Math.atan2(mt.x,mt.z),0),b.scale.set(Y/3.25,N/14.22,1),b.updateMatrix(),v.push(b.matrix.clone()),this.collisions.addCircle(rt[0],rt[2],1.55,"pylon"));const ft=W(ot);if(K.push(new U(rt[0]+ut.x*Y,ft,rt[2]+ut.z*Y)),Z.push(new U(rt[0]-ut.x*Y,ft,rt[2]-ut.z*Y)),ot<H.length-1){const yt=H[ot+1],kt=Math.hypot(yt[0]-rt[0],yt[2]-rt[2]),Ct=Math.min(3.4,kt*.018),zt=(rt[0]+yt[0])*.5,Yt=(rt[2]+yt[2])*.5,Kt=this.terrain.getBaseHeight(zt,Yt),se=(ft+W(ot+1))*.5-Ct,ae=Math.max(se,Kt+10.2);K.push(new U(zt+ut.x*Y,ae,Yt+ut.z*Y)),Z.push(new U(zt-ut.x*Y,ae,Yt-ut.z*Y))}}for(const ot of[K,Z])for(const rt of[ot.length-1,0]){const dt=rt===0?1:rt-1,lt=ot[rt],mt=ot[dt],ut=Math.hypot(lt.x-mt.x,lt.z-mt.z);if(ut<16)continue;const ft=lt.clone().lerp(mt,10.4*V/ut);ft.y=lt.y,ot.splice(rt===0?1:rt,0,ft)}const $=new ei(K),tt=new ei(Z.reverse()),st=Math.min(280,Math.max(48,Math.ceil(T.length/11)));for(const ot of[$,tt])x.push(Rl(ot,st));const at=T.capacityHr&&T.seats&&T.ratedSpeed?3600*T.seats*T.ratedSpeed/T.capacityHr:_?62:46,nt=T.carriersPerSide??Math.max(5,Math.min(28,Math.floor(T.length/at))),it=[];for(let ot=0;ot<nt;ot++)for(const rt of[!0,!1]){const dt=_?S++:M++,lt=(ot+(rt?0:.5))/nt,mt=(rt?$:tt).getPointAt(lt);it.push({pos:mt,t:lt,goingUp:rt,swayPhase:Math.random()*Math.PI*2,instanceIdx:dt})}this.animatedLifts.push({lift:T,category:R.category,categoryLabel:R.categoryLabel,detachable:R.detachable,isGondola:_,isMagicCarpet:!1,basePos:D,topPos:E,curveUp:$,curveDown:tt,length:Math.max(100,T.length),speed:R.speedMs,cabins:it})}const A=Dl(u,f,g);A&&x.push(A);for(const[T,R]of[[x,l],[w,P]]){if(!T.length)continue;const C=new et(pe(T),R);C.userData.noAO=!0,this.staticBatches.push(new we(C,190)),this.group.add(C)}if(f.length)for(const T of Hl(this.terrain,f,g,!!A))this.stationDetails.push(new we(T,64,this.mobilePerf?434:596)),this.group.add(T);if(o.length){const T=new ne(r);T.anisotropy=4,T.colorSpace=Zt;const R=new et(pe(o),new ht({map:T,roughness:.61}));R.receiveShadow=!0,this.staticBatches.push(new we(R,110)),this.group.add(R)}for(let T=0;T<S;T++)this.gondolas.push(new xt);for(let T=0;T<M;T++)this.chairs.push(new xt);const z=this.mobilePerf?.72:1;for(const[T,R,C,B,D]of[["station",u,f,530,22],["pylon",d,v,260,18],["gondola",m,this.gondolas,225,8],["chair",p,this.chairs,200,7]])C.length&&this.details.push(new si(this.group,R,Ac(T),C,B*z,D));this.updateCabins(0,0)}buildWindFlag(t,s,e,i){const n=new bt;n.position.set(t,s,e);const o=new et(new jt(.05,.07,5.2,6),new ht({color:1975341,roughness:.4,metalness:.7}));o.position.y=2.6,o.castShadow=!0;const r=new Nt(1.15,2.8,4,8);r.translate(.6,3.6,0);const a=new Et({uniforms:{uTime:this.flagUniforms.uTime,uColor:{value:new vt(i)}},vertexShader:`
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float flutter = sin(uTime * 5.8 + p.y * 2.2 + p.x * 3.5) * 0.18 * uv.x;
          p.z += flutter;
          p.x -= abs(flutter) * 0.15;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,fragmentShader:`
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          // Crisp alpine white stripe detail on red/black feather banner
          float stripe = step(0.42, vUv.y) * step(vUv.y, 0.56);
          vec3 col = mix(uColor, vec3(0.96, 0.97, 0.99), stripe * 0.85);
          gl_FragColor = vec4(col, 1.0);
        }
      `,side:It}),l=new et(r,a);n.add(o,l),this.group.add(n)}buildCannonSnowPlumes(){if(this.snowCannonEmitters.length===0)return;const s=Math.min(240,this.snowCannonEmitters.length*12),e=new Float32Array(s*3),i=new Float32Array(s);for(let l=0;l<s;l++)i[l]=Math.random();const n=new St;n.setAttribute("position",new wt(e,3));const o=ni("rgba(255,255,255,0.65)","rgba(225,238,255,0.22)"),r=new Ds({map:o,size:6.5,sizeAttenuation:!0,transparent:!0,opacity:.42,depthWrite:!1}),a=new fs(n,r);a.frustumCulled=!1,this.group.add(a),this.cannonMistGeo=n,this.cannonMistPos=e,this.cannonMistSeeds=i}isPointNearTrailOrLift(t,s,e,i,n=14){for(let o=0;o<e.length;o++){const r=e[o],a=Math.max(22,r.width*.58)+n,l=a*a,c=r.points;for(let h=0;h<c.length-1;h++){const u=c[h][0],d=c[h][2],m=c[h+1][0],p=c[h+1][2],f=m-u,g=p-d,x=f*f+g*g,w=x>.01?L.clamp(((t-u)*f+(s-d)*g)/x,0,1):0,v=t-(u+f*w),b=s-(d+g*w);if(v*v+b*b<l)return!0}}for(let o=0;o<i.length;o++){const r=i[o].pylons,a=256;for(let l=0;l<r.length-1;l++){const c=r[l][0],h=r[l][2],u=r[l+1][0],d=r[l+1][2],m=u-c,p=d-h,f=m*m+p*p,g=f>.01?L.clamp(((t-c)*m+(s-h)*p)/f,0,1):0,x=t-(c+m*g),w=s-(h+p*g);if(x*x+w*w<a)return!0}}return!1}buildLandmarks(t,s,e,i,n,o){const r=[],a=(u,d,m)=>{for(const p of[0,6,11,16,22])for(let f=0;f<(p?12:1);f++){const g=u+p*Math.sin(f*Math.PI/6),x=d+p*Math.cos(f*Math.PI/6);if(this.isPointNearTrailOrLift(g,x,t.trails,t.lifts,4))continue;const w=this.terrain.getBaseHeight(g,x),v=new Fs("cat",g,x,m,2.4,3.75,w+3.8);if(this.collisions.structures.some(S=>S.overlaps(v,1.5))||this.terrain.getSlopeDeg(g,x)>15)continue;const b=n.clone(!0);b.position.set(g,w,x),b.quaternion.setFromUnitVectors(new U(0,1,0),this.terrain.getNormal(g,x)),b.rotateY(m),b.traverse(S=>{S instanceof et&&(S.castShadow=S.receiveShadow=!0)}),this.group.add(b),this.collisions.addBox("snowcat-"+g,g,x,m,2.4,3.75,w+3.82);return}},l=(u,d,m)=>{for(const[p,f,g]of m){const x=u+p,w=d+f;if(this.isPointNearTrailOrLift(x,w,t.trails,t.lifts,10))continue;const v=new Fs("chalet",x+3.5*Math.sin(g),w+3.5*Math.cos(g),g,7.3,10.7,1/0);if(this.collisions.structures.some(M=>M.overlaps(v,1.2)))continue;const b=Bs(this.terrain,x,w,g,6,7.6),S=i.clone(!0);S.position.set(x,b,w),S.rotation.y=g,S.traverse(M=>{M.isMesh&&(M.castShadow=!0,M.receiveShadow=!0)}),this.group.add(S),this.collisions.addLodge(S,12,8),r.push([x,w])}},c=t.resort.name.includes("将军山"),h=(u,d,m)=>{if((c||this.terrain.getSlopeDeg(u,d)<10)&&!this.isPointNearTrailOrLift(u,d,t.trails,t.lifts,m))return[u,d];const p=Math.max(1500,this.terrain.meta.worldSize*.46);let f=[u+m+22,d-m-18],g=999;for(const x of[34,48,64,82,104]){let w=!1;for(let v=0;v<16;v++){const b=v/16*Math.PI*2+.35,S=L.clamp(u+Math.cos(b)*x,-p,p),M=L.clamp(d+Math.sin(b)*x,-p,p);if(this.isPointNearTrailOrLift(S,M,t.trails,t.lifts,m))continue;const k=this.terrain.getSlopeDeg(S,M);k<g&&(g=k,f=[S,M],w=!0)}if(w&&g<(c?24:8))break}return f};if(c){this.jjLandmarks=new Dc(this.terrain,this.collisions,this.architecture,s,e,this.mobilePerf);const u=this.jjLandmarks.build(t,(d,m,p)=>!this.isPointNearTrailOrLift(d,m,t.trails,t.lifts,p),h);this.group.add(this.jjLandmarks.group);for(const d of u)r.push(d)}for(const u of t.landmarks)if(!(c&&(u.kind==="summit_lodge"||u.kind==="base_lodge"))){if(u.kind==="summit_lodge"){const[d,m]=h(u.pos[0]-8.5,u.pos[2]-26,16.5),p=s.clone(!0),f=Bs(this.terrain,d,m,.25,15,9.65);p.position.set(d,f,m),p.rotation.y=.25,p.traverse(g=>{g.isMesh&&(g.castShadow=!0,g.receiveShadow=!0)}),this.group.add(p),r.push([d,m]),this.collisions.addLodge(p,30,12),l(d,m,[[-28,-22,.55]]),a(d-24,m+12,-.7),this.buildWindFlag(d-18,this.terrain.getBaseHeight(d-18,m-11),m-11,15088430),this.buildWindFlag(d-18,this.terrain.getBaseHeight(d-18,m+11),m+11,1448998)}else if(u.kind==="base_lodge"){const[d,m]=h(u.pos[0],u.pos[2],26),p=e.clone(!0),f=u.id==="base_a"?.35:-.8,g=Bs(this.terrain,d,m,f,21.5,12.5);p.position.set(d,g,m),p.rotation.y=f,p.traverse(x=>{x.isMesh&&(x.castShadow=!0,x.receiveShadow=!0)}),this.group.add(p),r.push([d,m],[d-9,m],[d+9,m]),this.collisions.addLodge(p,43,18),l(d,m,[[-46,14,f+.32],[46,16,f-.35],[-38,-24,f+.15],[42,-22,f-.2]]);for(const[x,w,v]of[[34,18,f+.6],[-34,20,f-.5]])a(d+x,m+w,v);for(const x of[-26,-18,18,26]){const w=d+x,v=m+18;this.isPointNearTrailOrLift(w,v,t.trails,t.lifts,3.5)||this.buildWindFlag(w,this.terrain.getBaseHeight(w,v),v,x%16===0?1448998:15088430)}}else if(u.id.includes("sayram")||u.name.includes("赛里木湖")){const d=2073.5-this.terrain.meta.baseElev,m=new Nt(13500,11500,1,1);m.rotateX(-Math.PI/2);const p=new Et({uniforms:{uSunColor:this.terrain.shaderUniforms.uSunColor},vertexShader:`
            varying vec3 vWPos;
            void main() {
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWPos = wp.xyz;
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,fragmentShader:`
            uniform vec3 uSunColor;
            varying vec3 vWPos;
            void main() {
              float dShore = smoothstep(-2100.0, -3400.0, vWPos.x) * smoothstep(-1350.0, -2450.0, vWPos.z);
              float dOuter = 1.0 - smoothstep(4200.0, 6600.0, length(vWPos.xz - vec2(-6800.0, -5600.0)));
              float alpha = dShore * dOuter * 0.94;
              if (alpha < 0.01) discard;
              float wave = sin(vWPos.x * 0.0045 + cos(vWPos.z * 0.0038) * 2.2) * 0.5 + 0.5;
              float crack = pow(max(1.0 - abs(sin(vWPos.x * 0.012 + wave * 2.4) * cos(vWPos.z * 0.011 - wave * 1.9)), 0.0), 18.0);
              vec3 deepSapphire = vec3(0.04, 0.19, 0.42);
              vec3 glacierCyan = vec3(0.18, 0.48, 0.78);
              vec3 iceCol = mix(deepSapphire, glacierCyan, wave * 0.65 + 0.2) + vec3(0.75, 0.88, 0.98) * crack * 0.42;
              iceCol += uSunColor * 0.10;
              gl_FragColor = vec4(iceCol, alpha);
            }
          `,transparent:!0,depthWrite:!1}),f=new et(m,p);f.position.set(-7200,d,-5800),f.renderOrder=-1,this.group.add(f)}}return r}buildForest(t,s,e,i,n,o,r){if((this.terrain.meta.forestDensity??1)<=.01)return;const a=e.some(V=>V.osmWays),l=this.terrain.meta.treelineMinElev??900,c=this.terrain.meta.treelineMaxElev??1275,h=Je(t),u=Je(s);if(h.length===0)return;const d=48,m=new Map,p=(V,H,X,W,K)=>{const Z={ax:V,az:H,bx:X,bz:W,r2:K*K},q=Math.floor((Math.min(V,X)-K)/d),j=Math.floor((Math.max(V,X)+K)/d),O=Math.floor((Math.min(H,W)-K)/d),G=Math.floor((Math.max(H,W)+K)/d);for(let J=q;J<=j;J++)for(let Q=O;Q<=G;Q++){const $=`${J},${Q}`;let tt=m.get($);tt||(tt=[],m.set($,tt)),tt.push(Z)}};for(const V of e){if(V.points.length<2)continue;const H=Math.min(26,Math.max(15,V.width*.48)),X=a?Math.max(H,V.width*.5)+8:Math.max(H+14,V.width*.68+12),W=V.points.map(j=>new U(j[0],j[1],j[2])),K=new Se(W),Z=Math.max(12,Math.floor(V.length/10));let q=K.getPointAt(0);for(let j=1;j<=Z;j++){const O=K.getPointAt(j/Z);p(q.x,q.z,O.x,O.z,X),q=O}}for(const V of i)for(let H=0;H<V.pylons.length-1;H++)p(V.pylons[H][0],V.pylons[H][2],V.pylons[H+1][0],V.pylons[H+1][2],14.5);const f=[],g=[],x=new Fe;let w=133791;const v=()=>(w=w*1664525+1013904223>>>0,w/4294967296),b=(V,H,X=!1)=>{if(this.collisions.inBuilding(V,H,4)||this.park.isNearFeature(V,H,11))return!1;const W=Math.floor(V/d),K=Math.floor(H/d),Z=m.get(`${W},${K}`);if(Z)for(let j=0;j<Z.length;j++){const O=Z[j],G=O.bx-O.ax,J=O.bz-O.az,Q=G*G+J*J,$=Q>.01?L.clamp(((V-O.ax)*G+(H-O.az)*J)/Q,0,1):0,tt=V-(O.ax+G*$),st=H-(O.az+J*$);if(tt*tt+st*st<O.r2)return!1}for(let j=0;j<n.length;j++){const O=n[j];if(!(O.kind==="city"||O.kind==="peak"||O.kind==="hotel"||O.kind==="facility")&&Math.hypot(V-O.pos[0],H-O.pos[2])<58)return!1}for(let j=0;j<o.length;j++)if(Math.hypot(V-o[j][0],H-o[j][1])<20)return!1;if(a){const[j,O,G,J]=this.terrain.sampleSplat(V,H);return j<.08&&O<.54&&G>.28&&J<.1}const q=[[0,0],[18,0],[-18,0],[0,18],[0,-18]];for(const[j,O]of q){const[G,,,J]=this.terrain.sampleSplat(V+j,H+O);if(G>.02||J>(X?.74:.06))return!1}return!0},S=new Map,M=(V,H,X=!1)=>{if(!b(V,H,X))return!1;const W=Math.floor(V/8),K=Math.floor(H/8);for(let j=-1;j<=1;j++)for(let O=-1;O<=1;O++){const G=S.get(`${W+j},${K+O}`);if(G)for(let J=0;J<G.length;J++){const Q=G[J][0]-V,$=G[J][1]-H;if(Q*Q+$*$<49)return!1}}const Z=`${W},${K}`;let q=S.get(Z);return q||(q=[],S.set(Z,q)),q.push([V,H]),!0},k=(V,H,X)=>{this.collisions.addCircle(V,X,.72,"tree");const W=(a?.94:.67)+v()*1.17;x.position.set(V,H-.85,X),x.rotation.set((v()-.5)*.07,v()*Math.PI*2,(v()-.5)*.07),x.scale.set(W*(.71+v()*.55),W,W*(.79+v()*.49)),x.updateMatrix(),u.length>0&&v()<.38?g.push(x.matrix.clone()):f.push(x.matrix.clone())};for(const V of e){if(V.pisteType!=="downhill"||V.points.length<4)continue;const H=a?1:V.featured?2:4;for(let X=1;X<V.points.length-1;X+=H){const W=V.points[X],K=V.points[X+1],Z=K[0]-W[0],q=K[2]-W[2],j=Math.max(1,Math.hypot(Z,q)),O=-q/j,G=Z/j;for(const J of[-1,1]){if(v()>(a?this.mobilePerf&&!V.featured?.36:.86:.65))continue;const Q=a?Math.max(15,V.width*.5)+10+v()*18:Math.max(25,V.width*.65)+16+v()*38,$=W[0]+O*Q*J+(v()-.5)*12,tt=W[2]+G*Q*J+(v()-.5)*12,[,st]=this.terrain.sampleSplat($,tt);if(st>.58||!M($,tt))continue;const at=this.terrain.getBaseHeight($,tt),nt=at+this.terrain.meta.baseElev;nt>c||nt<l||k($,at,tt)}}}let P=1/0,A=-1/0,z=1/0,T=-1/0;for(const V of e)for(const H of V.points)H[0]<P&&(P=H[0]),H[0]>A&&(A=H[0]),H[2]<z&&(z=H[2]),H[2]>T&&(T=H[2]);Number.isFinite(P)||(P=-1200,A=2400,z=-2400,T=2400);const R=650,C=Math.max(1200,A-P+R*2),B=Math.max(1200,T-z+R*2),D=a?this.mobilePerf?3300:9200:this.mobilePerf?1680:5600,E=Math.round(D*Math.min(1.25,this.terrain.meta.forestDensity??1));let F=0;for(;f.length+g.length<E&&F<8e4;){F++;let V,H;if(f.length+g.length<E*.72)V=P-R+v()*C,H=z-R+v()*B;else{const q=this.terrain.meta.worldSize*.47;V=(v()*2-1)*q,H=(v()*2-1)*q}const[,X,W]=this.terrain.sampleSplat(V,H);if(X>.52||W<.1||v()>W*1.45||!M(V,H))continue;const K=this.terrain.getBaseHeight(V,H),Z=K+this.terrain.meta.baseElev;Z>c||Z<l||k(V,K,H)}const I=[];let _=0;for(const V of g){const H=V.elements[12],X=V.elements[14];Math.sin(H*.027+X*.011)+Math.cos(X*.064-H*.007)+.59*Math.sin(H+X)>.11?I.push(V):g[_++]=V}g.length=_;const N=this.terrain.meta;N.originLat===47.83&&N.originLon===88.15&&Ol(r.roads,(V,H,X,W)=>{const K=this.terrain.getBaseHeight(V,H);return K+N.baseElev>(N.valleyBuildingMaxElev??985)||!M(V,H,!0)?!1:(this.collisions.addCircle(V,H,.23*X,"tree"),x.position.set(V,K-.28,H),x.rotation.set(.021*Math.cos(H),W,.026*Math.sin(V)),x.scale.set(X*.93,X,X),x.updateMatrix(),I.push(x.matrix.clone()),!0)});const Y=this.terrain.district;if(Y&&(Qi(Y,N.worldSize,I,10.35,2.57,.47),Qi(Y,N.worldSize,f,10,2.27,.78),Qi(Y,N.worldSize,g,9,2.81,.84)),I.length){const V=bl(this.treeCoverage),H=new si(this.group,[V.close],V.far,I,this.mobilePerf?74:123,24);H.cachePlantings(),this.forest.push(H),this.details.push(H)}for(const[V,H,X]of[[h,f,!1],[u,g,!0]]){if(!H.length)continue;const W=new si(this.group,V,Cc(X,this.treeCoverage),H,this.mobilePerf?105:165,24);W.cachePlantings(),this.forest.push(W),this.details.push(W)}}buildAlpineRockOutcrops(t,s){const e=Cl(this.terrain.rockRelief),i=this.terrain.meta.worldSize*.44,n=h=>{const u=Math.sin(h*127.1+311.7)*43758.5453;return u-Math.floor(u)},o=[],r=[],a=new Fe;let l=0;const c=580;for(;o.length+r.length<c&&l<7500;){l++;const h=(n(l*1.37)*2-1)*i,u=(n(l*2.91)*2-1)*i,d=this.terrain.getSlopeDeg(h,u);if(d<21.5||d>62)continue;const m=this.terrain.sampleSplat(h,u);if(m[0]>.08||m[3]>.35||this.isPointNearTrailOrLift(h,u,t,s,16)||this.park.isNearFeature(h,u,16))continue;const p=this.terrain.getBaseHeight(h,u),f=1.9+n(l*4.13)**2*5.2,g=.68+n(l*5.71)*1.38,x=Math.min(f*.74,1.18+n(l*6.83)*1.42),w=this.terrain.getNormal(h,u,void 0,4),v=Math.atan2(w.x,w.z)+(n(l*8.41)-.5)*.42,b=Math.min(1.04,Math.acos(w.y))*.91;if(!this.collisions.inBuilding(h,u,5)){for(const S of[-.64,0,.64]){const M=Math.hypot(f*.34,x*(S===0?.82:.61));this.collisions.addCircle(h+S*f*Math.cos(v),u-S*f*Math.sin(v),M,"rock")}a.position.set(h,p-.24*g,u),a.rotation.set(b,v,0,"YXZ"),a.scale.set(f,g,x),a.updateMatrix(),l%2===0?o.push(a.matrix.clone()):r.push(a.matrix.clone())}}for(const[h,u]of[[1.1,o],[4.7,r]]){if(!u.length)continue;const d=Al(this.frameHeight);this.details.push(new si(this.group,[{geo:Xo(h,!1),mat:e}],{geo:Xo(h,!0),mat:d},u,this.mobilePerf?150:300,24))}}buildAltayCity(t,s,e){const i=this.terrain.meta.valleyBuildingMaxElev??985,n=(k,P)=>this.terrain.getBaseHeight(k,P),{originLat:o,originLon:r}=this.terrain.meta,a=o===47.83&&r===88.15?kl(t.buildings,n):t.buildings,l=Tl(a.filter(k=>{const[P,A,z,T,,R,C]=k,B=new Fs("city",P,z,-C,T*.5,R*.5,A);if(this.collisions.structures.some(E=>E.overlaps(B,2))||A+this.terrain.meta.baseElev>i)return!1;for(let E=0;E<e.length;E++){const F=e[E];if(!(F.kind==="city"||F.kind==="peak"||F.kind==="hotel"||F.kind==="facility")&&Math.hypot(P-F.pos[0],z-F.pos[2])<65)return!1}for(let E=0;E<s.length;E++){const F=s[E].points;for(let I=0;I<F.length;I+=2){const _=P-F[I][0],N=z-F[I][2];if(_*_+N*N<1764)return!1}}return!0}));if(this.architecture.reflections.set(this.collisions.structures,(k,P)=>this.terrain.getBaseHeight(k,P)),this.terrain.district=Wl(this.terrain.meta.worldSize,this.mobilePerf,{...t,buildings:l},this.collisions.structures),l.length===0)return;const{wallTex:h,emitTex:u}=Ur(),d=new ct(1,1,1);d.translate(0,.5,0);const m=new ht({map:h,emissiveMap:u,emissive:new vt(16757850),emissiveIntensity:.14,roughness:.72,metalness:.16});m.onBeforeCompile=k=>{k.uniforms.uTlHeight=Ft.uTlHeight,k.vertexShader=`
        uniform sampler2D uTlHeight;
        uniform vec4 uTlBounds;
        varying float vWallHeight; varying vec3 vElevation;
        float grade(vec2 xz){
          ivec2 end=textureSize(uTlHeight,0)-1;
          vec2 p=clamp((xz-uTlBounds.xy)/uTlBounds.zw,0.,.99999)*vec2(end);
          ivec2 t=ivec2(p);
          vec2 f=fract(p);
          return mix(mix(texelFetch(uTlHeight,t,0).r,texelFetch(uTlHeight,t+ivec2(1,0),0).r,f.x),
                     mix(texelFetch(uTlHeight,t+ivec2(0,1),0).r,texelFetch(uTlHeight,t+ivec2(1),0).r,f.x),f.y);
        }
      `+k.vertexShader.replace("#include <uv_vertex>",`#include <uv_vertex>
        vec3 corner=(instanceMatrix*vec4(position,1.)).xyz;
        vWallHeight=corner.y-grade(corner.xz);
        float faceWidth = abs(normal.x) > .5 ? length(instanceMatrix[2].xyz) : length(instanceMatrix[0].xyz);
        float floors = max(1., floor(length(instanceMatrix[1].xyz) / 3.2 + .5));
        vec2 units = vec2(max(1.,floor(faceWidth / 3.05 + .5)),floors);
        vec2 offset = mod(floor(instanceMatrix[3].xz), vec2(14.));
        // Storeys below the downhill facade do not count as upper windows.
        vElevation=vec3(uv.x*units.x,(1.-uv.y)*units.y,fract(dot(instanceMatrix[3].xz,vec2(.0173,.0311))));
        vMapUv = (uv * units + offset) / 14.;
        vEmissiveMapUv = vMapUv;`),k.fragmentShader=`varying float vWallHeight; varying vec3 vElevation;
`+k.fragmentShader.replace("#include <color_fragment>",`
          #include <color_fragment>
          float wall=smoothstep(1.08,1.28,vWallHeight);
          vec3 stone=vec3(.118,.115,.113)*vColor.rgb;
          // Broad stair bays and coloured spandrels remain readable
          // after the individual room windows have entered their mip tail.
          float bay=vElevation.x+floor(vElevation.z*4.);
          float width=max(.04,.57*fwidth(bay));
          float column=abs(mod(bay,5.)-2.5);
          float core=1.-smoothstep(.54-width,.54+width,column);
          float top=1.-smoothstep(.25,.25+max(.09,fwidth(vElevation.y)),vElevation.y);
          float sill=smoothstep(.8,1.9,vWallHeight)*(1.-smoothstep(2.6,3.4,vWallHeight));
          float band=mix(.31,.57,vElevation.z)*core;
          diffuseColor.rgb=mix(stone,diffuseColor.rgb,wall)*(.61+.39*smoothstep(.1,2.1,vWallHeight));
          diffuseColor.rgb*=1.-min(.63,band+.28*sill+.39*top);
        `).replace("#include <emissivemap_fragment>",`
          #include <emissivemap_fragment>
          totalEmissiveRadiance*=wall;
        `)};const p=new ht({color:14871283,vertexColors:!0,roughness:.58});this.cityMaterial=m;const f=d.index.array;d.setIndex([...f.slice(0,12),...f.slice(24)]),d.clearGroups();const g=zl(l,n),x=new Xt(d,m,g.walls.length),w=new Xt(Pl(),p,g.roofs.length);w.receiveShadow=!0,x.receiveShadow=!0;const v=new Fe,b=new vt;l.forEach((k,P)=>{const[A,z,T,R,C,B,D]=k;this.collisions.addBox("city-"+P,A,T,-D,R*.5,B*.5,z+C+2.1)});const S=[16248278,13027516,12814696,12041418,14398872,10122096,8428200,15327183];g.walls.forEach(([k,P,A,z,T,R,C],B)=>{v.position.set(k,P,A),v.rotation.set(0,-C,0),v.scale.set(z,T,R),v.updateMatrix(),x.setMatrixAt(B,v.matrix);const[D,E,F,I,_,N]=g.roofs[B];v.position.set(D,E,F),v.scale.set(I,_,N),v.updateMatrix(),w.setMatrixAt(B,v.matrix);const Y=g.pitch[B],V=.5+.5*Math.cos(3.76*D+.31*F),H=.55+.17*Math.cos(.019*D-.027*F)+.29*V,X=Y>.46?(Y-.46)*1.29:0;b.setRGB(H*(1-.5*X),H*(1-.87*X),H*(1-.74*X)),w.setColorAt(B,b);const W=.58+.44*V,K=Math.floor((.5+.5*Math.sin(.119*k+.048*A))*7.999);b.setHex(S[T<2?6:K]).multiplyScalar(W),x.setColorAt(B,b)}),x.instanceMatrix.needsUpdate=!0,x.instanceColor&&(x.instanceColor.needsUpdate=!0),w.instanceMatrix.needsUpdate=!0,x.userData.noAO=w.userData.noAO=!0,this.staticBatches.push(new we(x,270),new we(w,270)),this.group.add(x,w);const M=[];for(const k of t.roads)if(k.kind!=="service")for(let P=0;P<k.pts.length;P+=k.kind==="residential"?5:2){const A=k.pts[P];M.push(A[0],A[1]+5.5,A[2])}if(M.length>0){const k=new St;k.setAttribute("position",new pt(M,3));const P=ni("#ffe5b4","rgba(255,175,70,0.45)"),A=new Ds({color:16760678,map:P,size:14,sizeAttenuation:!0,transparent:!0,opacity:.85,blending:Ls,depthWrite:!1});this.nightLightsGroup.add(new fs(k,A))}}nightConeMat=null;nightHeadMat=null;createLightConeTexture(){const t=document.createElement("canvas");t.width=64,t.height=256;const s=t.getContext("2d"),e=s.createLinearGradient(0,0,0,256);e.addColorStop(0,"rgba(255, 248, 224, 0.46)"),e.addColorStop(.28,"rgba(255, 236, 195, 0.20)"),e.addColorStop(.75,"rgba(255, 224, 170, 0.05)"),e.addColorStop(1,"rgba(255, 215, 160, 0.0)"),s.fillStyle=e,s.fillRect(0,0,64,256);const i=new ne(t);return i.needsUpdate=!0,i}mastShadows;mastDetail;buildNightFloodlights(t){const{geometry:s,material:e}=xl(),i=new ht({color:2831942,roughness:.48,metalness:.72}),n=pe([new ct(2.27,.095,.13).translate(0,-.34,0),new ct(.21,.51,.22).translate(0,-.38,-.12),...[-1,1].flatMap(p=>[new ct(.96,.6,.39).translate(p*.52,0,.05),new ct(1.02,.064,.58).translate(p*.52,.316,.114),new ct(.13,.52,.12).translate(p*1.041,-.106,0),new ct(.49,.34,.2).translate(p*.52,0,-.214),new jt(.078,.078,.27,6,1,!0).rotateZ(Math.PI*.5).translate(p*1.006,0,.014)])]),o=new ct(.84,.48,.045);o.translate(0,0,.285);const r=new ht({color:14082535,emissive:16774103,emissiveIntensity:0});this.nightHeadMat=r;const a=new Fn(9.5,19,12,1,!0);a.translate(0,-9.5,0);const l=new qt({color:16773324,map:this.createLightConeTexture(),transparent:!0,opacity:0,blending:Ls,depthWrite:!1,side:It});this.nightConeMat=l;const c=[],h=[],u=[],d=[],m=new Fe;for(const p of t){if(p.grooming==="backcountry"||p.points.length<4||p.pisteType!=="downhill"&&p.pisteType!=="snow_park"||!p.featured&&p.pisteType!=="snow_park"&&p.length<700)continue;const f=new Se(p.points.map(v=>new U(v[0],v[1],v[2]))),g=p.featured||p.pisteType==="snow_park"?54:78,x=Math.max(3,Math.floor(p.length/g)),w=Math.min(27,Math.max(15,p.width*.5));for(let v=1;v<x;v++){const b=v/x,S=f.getPointAt(b),M=f.getTangentAt(b),k=Math.max(.01,Math.hypot(M.x,M.z)),P=M.x/k,z=-(M.z/k),T=P,R=v%2===0?1:-1,C=S.x+z*w*R,B=S.z+T*w*R;if(this.park.isNearFeature(C,B,8)||this.collisions.inBuilding(C,B,1.3))continue;const D=this.terrain.getBaseHeight(C,B);this.collisions.addCircle(C,B,Gn,"pylon");const E=Math.atan2(-z*R,-T*R);m.position.set(C,D-.3,B),m.rotation.set(0,E,0),m.scale.set(1,1,1),m.updateMatrix(),c.push(m.matrix.clone()),m.position.set(C,D+14.3,B),m.rotation.set(.68,E,0,"YXZ"),m.updateMatrix(),h.push(m.matrix.clone()),m.position.set(C,D+14.1,B),m.rotation.set(-.76,E,0,"YXZ"),m.updateMatrix(),u.push(m.matrix.clone()),d.push(C,D+14.3,B)}}if(c.length>0){this.mastDetail=new wl(this.group,c,h,s,e,n,i);const p=new Xt(o,r,h.length*2),f=new xt,g=new Xt(a,l,u.length);for(let b=0;b<c.length;b++)p.setMatrixAt(b*2,f.makeTranslation(-.52,0,0).premultiply(h[b])),p.setMatrixAt(b*2+1,f.makeTranslation(.52,0,0).premultiply(h[b])),g.setMatrixAt(b,u[b]);g.instanceMatrix.needsUpdate=!0,this.mastShadows=new yl(this.terrain,d),this.group.add(p,this.mastShadows.mesh),this.staticBatches.push(new we(p,120)),this.nightLightsGroup.add(g);const x=ni("#fffdf5","rgba(255,232,175,0.42)"),w=new St;w.setAttribute("position",new pt(d,3));const v=new Ds({color:16774619,map:x,size:11.5,sizeAttenuation:!0,transparent:!0,opacity:.88,blending:Ls,depthWrite:!1});this.nightLightsGroup.add(new fs(w,v))}}setNightFactor(t){this.architecture.setNightFactor(t),this.jjLandmarks?.setNightFactor(t),this.cityMaterial&&(this.cityMaterial.emissiveIntensity=.02+Math.pow(t,2.2)*2.15),this.nightLightsGroup.visible=t>.15;const s=L.smoothstep(t,.5,.95);this.nightConeMat&&(this.nightConeMat.opacity=s*.22),this.nightHeadMat&&(this.nightHeadMat.emissiveIntensity=3.2*s),this.nightLightsGroup.traverse(e=>{e.isPoints&&(e.material.opacity=Math.min(.98,.35+t*.65))})}setForestShadowCast(t){for(const s of this.forest)s.setShadows(t)}prepareView(t,s,e=720){this.frameHeight.value=e,t.updateMatrixWorld(),this.view.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this.frustum.setFromProjectionMatrix(this.view),this.architecture.reflections.focus(t.position),this.mastDetail?.update(this.frustum,t.position,e*t.projectionMatrix.elements[5]*.5),this.tiles.update(t.position,this.frustum,this.detailRange);for(const i of this.staticBatches)i.update(this.frustum,t.position),this.mobilePerf||i.refine(this.frustum,s,t.position);for(const i of this.stationDetails)i.update(this.frustum,t.position,this.detailRange),this.mobilePerf||i.refine(this.frustum,s,t.position,this.tiles);this.park.ramps?.update(this.frustum,s),this.jjLandmarks?.prepareView(this.tiles,t.position,this.frustum,s);for(const i of this.details)i.update(t.position,this.frustum,this.detailRange,s);return this.frustum}update(t,s,e,i){this.flagUniforms.uTime.value=s;let n=t;if(this.mobilePerf){if(this.mobileStepAcc+=t,e!==void 0){if(!e)return}else if(this.mobileFrameToggle=!this.mobileFrameToggle,this.mobileFrameToggle)return;n=this.mobileStepAcc,this.mobileStepAcc=0}if(this.cannonMistGeo&&this.cannonMistPos&&this.cannonMistSeeds&&this.snowCannonEmitters.length>0){const o=this.cannonMistSeeds.length,r=Math.max(1,Math.floor(o/this.snowCannonEmitters.length));for(let a=0;a<o;a++){const l=this.snowCannonEmitters[Math.floor(a/r)%this.snowCannonEmitters.length],c=(s*.42+this.cannonMistSeeds[a])%1;this.cannonMistPos[a*3]=l.x-c*14+Math.sin(s+a)*1.4,this.cannonMistPos[a*3+1]=l.y+c*4.5-c*c*3.8,this.cannonMistPos[a*3+2]=l.z+c*7.5+Math.cos(s*.8+a)*1.2}this.cannonMistGeo.attributes.position.needsUpdate=!0}this.jjLandmarks&&this.jjLandmarks.update(n,i),this.updateCabins(n,s)}updateCabins(t,s){for(const e of this.animatedLifts){const i=e.speed*t/e.length,n=e.isGondola?this.gondolas:this.chairs,o=e.isGondola?0:Math.PI;for(const r of e.cabins){r.t+=i;const a=r.goingUp?e.curveUp:e.curveDown;if(r.t<1)a.frameAt(r.t,this.liftPosTmp,this.liftTanTmp);else{const l=r.goingUp?e.curveDown:e.curveUp,c=a.points.length-1,h=a.points[c],u=l.points[0],m=Math.max(.001,Math.PI*.5*h.distanceTo(u))/e.length*(e.detachable?2.1:1);r.t>=1+m?(r.t-=1+m,r.goingUp=!r.goingUp,l.frameAt(r.t,this.liftPosTmp,this.liftTanTmp)):zc(h,u,a.points[c-1],(r.t-1)/m,this.liftPosTmp,this.liftTanTmp)}r.pos.copy(this.liftPosTmp),this.liftDummy.position.copy(this.liftPosTmp),this.liftDummy.rotation.set(0,Math.atan2(this.liftTanTmp.x,this.liftTanTmp.z)+o,Math.sin(s*1.3+r.swayPhase)*.032),this.liftDummy.scale.setScalar(1),this.liftDummy.updateMatrix(),n[r.instanceIdx].copy(this.liftDummy.matrix)}}}syncPlayerCabin(t,s,e){if(t.isMagicCarpet||t.cabins.length===0)return;const i=t.cabins[0];i.goingUp=!0,i.t=s,t.curveUp.frameAt(s,this.liftPosTmp,this.liftTanTmp),i.pos.copy(this.liftPosTmp);const n=t.isGondola?0:Math.PI;this.liftDummy.position.copy(this.liftPosTmp),this.liftDummy.rotation.set(0,Math.atan2(this.liftTanTmp.x,this.liftTanTmp.z)+n,Math.sin(e*1.3+i.swayPhase)*.032),this.liftDummy.scale.setScalar(1),this.liftDummy.updateMatrix(),(t.isGondola?this.gondolas:this.chairs)[i.instanceIdx].copy(this.liftDummy.matrix)}}class Fc{mesh;sections=[];start=0;end=0;length=0;index;constructor(t,s){const e=pe(t),i=this.index=e.getIndex();i.setUsage(Vt);let n=0;for(const r of t){r.computeBoundingBox();const a=r.getIndex().count,l=i.array.slice(n,n+a);this.sections.push({box:r.boundingBox.clone().expandByScalar(.05),indices:l,mask:-1}),n+=a}const o=this.mesh=new et(e,s);o.name="ParkSnow",o.frustumCulled=!1,o.castShadow=o.receiveShadow=!0,o.onBeforeShadow=()=>e.setDrawRange(0,this.end),o.onAfterShadow=()=>e.setDrawRange(this.start,this.length-this.start)}update(t,s){let e=!1;for(const n of this.sections){const o=(t.intersectsBox(n.box)?2:0)|(s.intersectsBox(n.box)?1:0);n.mask!==o&&(e=!0,n.mask=o)}if(!e)return;let i=0;for(const n of[1,3,2]){for(const o of this.sections)o.mask===n&&(this.index.array.set(o.indices,i),i+=o.indices.length);n===1&&(this.start=i),n===3&&(this.end=i)}this.length=i,this.mesh.castShadow=this.end>0,this.mesh.visible=i>0,this.mesh.geometry.setDrawRange(this.start,i-this.start),i&&(this.index.clearUpdateRanges(),this.index.addUpdateRange(0,i),this.index.needsUpdate=!0)}}class Bc{constructor(t){this.terrain=t}group=new bt;kickers=[];halfpipes=[];rails=[];loader=new Oi;surfaces=[];ramps;async build(t){const[s,e]=await Promise.all([_t(this.loader,gt("/models/park_rail.glb"),9e3),_t(this.loader,gt("/models/park_box.glb"),6e3)]),i=t.filter(l=>l.pisteType==="halfpipe"||l.name.includes("U型")||l.name.includes("U槽")),n=t.filter(l=>l.pisteType!=="halfpipe"&&!l.name.includes("U型")&&!l.name.includes("U槽")&&(l.name.includes("PARK")||l.name.includes("公园")||l.pisteType==="snow_park")),o=t.filter(l=>l.grooming==="backcountry"&&l.pisteType!=="halfpipe"&&!l.name.includes("U槽")),r=t.filter(l=>l.name==="金光大道"||l.name==="银光大道"||l.name==="佛光道"),a=r.length>0?r:t.filter(l=>!l.osmWays&&l.featured&&l.length>850&&l.pisteType!=="ski_jump"&&l.pisteType!=="snow_park"&&l.pisteType!=="halfpipe").slice(0,2);for(const l of i)l.points.length<3||this.createSculptedHalfpipe(l);for(const l of n){if(l.points.length<4)continue;const c=new Se(l.points.map(u=>new U(u[0],u[1],u[2])));[.2,.38,.54,.72,.86].forEach((u,d)=>{const m=c.getPointAt(u),p=c.getTangentAt(u),f=Math.max(.01,Math.hypot(p.x,p.z)),g=p.x/f,x=p.z/f,w=-x,v=g;if(d===0||d===2)this.createSmoothSnowKicker({id:`park_kicker_${l.id}_${d}`,name:d===0?"心流 Big Air 1号大跳台":"心流 Big Air 2号大跳台",kind:"park_kicker",cx:m.x,cz:m.z,fx:g,fz:x,rx:w,rz:v,approachLen:15.5,tableLen:9,landingLen:16,width:11,skirtW:5.5,peakHeight:d===0?3.5:3.9,lipAngleRad:.42});else if(d===4)for(const b of[-14,0,14])this.createSmoothSnowKicker({id:`park_roller_${l.id}_${b}`,name:`${l.name} 波浪雪包`,kind:"roller",cx:m.x+g*b,cz:m.z+x*b,fx:g,fz:x,rx:w,rz:v,approachLen:6,tableLen:1.4,landingLen:6,width:10,skirtW:4.5,peakHeight:1.35,lipAngleRad:.24});else{const b=Math.min(4.2,l.width*.14);this.addRailOrBox(m.x-w*b,m.z-v*b,g,x,"rail",s.scene,`rail_${l.id}_${d}`),this.addRailOrBox(m.x+w*b,m.z+v*b,g,x,"box",e.scene,`box_${l.id}_${d}`)}})}for(const l of o){if(l.points.length<4)continue;const c=new Se(l.points.map(d=>new U(d[0],d[1],d[2]))),h=c.getPointAt(.05),u=c.getTangentAt(.05);this.buildBackcountryGate(h.x,h.z,Math.atan2(u.x,u.z));for(const d of[.26,.56,.8]){const m=c.getPointAt(d),p=c.getTangentAt(d),f=Math.max(.01,Math.hypot(p.x,p.z));this.createSmoothSnowKicker({id:`bc_${l.id}_${d}`,name:`${l.name} 野雪粉雪飞包`,kind:"backcountry_lip",cx:m.x,cz:m.z,fx:p.x/f,fz:p.z/f,rx:-p.z/f,rz:p.x/f,approachLen:13,tableLen:6.5,landingLen:14,width:10,skirtW:5.5,peakHeight:3.1,lipAngleRad:.42})}}for(const l of a){if(l.points.length<6||l.name==="佛光道"||l.difficulty==="expert")continue;const c=new Se(l.points.map(h=>new U(h[0],h[1],h[2])));for(const[h,u]of[.3,.64].entries())for(let d=0;d<4;d++){const m=Math.min(.92,u+d*19/Math.max(300,l.length)),p=c.getPointAt(m),f=c.getTangentAt(m),g=Math.max(.01,Math.hypot(f.x,f.z)),x=f.x/g,w=f.z/g,v=-w,b=x,S=Math.min(11.5,l.width*.27)*(h===0?1:-1);this.createSmoothSnowKicker({id:`roller_${l.id}_${h}_${d}`,name:`${l.name} 侧边波浪雪包`,kind:"roller",cx:p.x+v*S,cz:p.z+b*S,fx:x,fz:w,rx:v,rz:b,approachLen:6.2,tableLen:1.5,landingLen:6.2,width:7.4,skirtW:3.6,peakHeight:1.25+d%2*.22,lipAngleRad:.24})}}this.surfaces.length&&(this.ramps=new Fc(this.surfaces,this.rampMaterial()),this.group.add(this.ramps.mesh),this.surfaces.length=0),this.terrain.applyKickerUnderbedClearance((l,c)=>this.getKickerDelta(l,c)),this.halfpipes.length>0&&this.terrain.applyHalfpipeUnderbedClearance((l,c,h)=>this.getHalfpipeUnderbedY(l,c,h))}evalKickerDelta(t,s,e){const i=s-t.cx,n=e-t.cz,o=i*t.fx+n*t.fz,r=i*t.rx+n*t.rz,a=t.width*.5,l=a+t.skirtW;if(Math.abs(r)>=l||o<=-t.approachLen||o>=t.tableLen+t.landingLen)return{dy:0,edgeFade:0,onTakeoffLip:!1,launchTan:0};let c=1;if(Math.abs(r)>a){const f=1-(Math.abs(r)-a)/t.skirtW;c=f*f*(3-2*f)}let h=0,u=!1,d=0;if(o<=0){const f=(o+t.approachLen)/t.approachLen;h=f*f*f*(2-f),f>.76&&Math.abs(r)<=a&&(u=!0,d=Math.max(Math.tan(t.lipAngleRad),t.peakHeight*2/t.approachLen))}else if(o<=t.tableLen){const f=o/t.tableLen,g=f*f*(3-2*f);h=L.lerp(1,.78,g)}else{const f=(o-t.tableLen)/t.landingLen;h=.78*(1-f*f*(3-2*f))}const m=t.peakHeight*h*c,p=L.smoothstep(h*c,0,.1);return{dy:m,edgeFade:p,onTakeoffLip:u,launchTan:d}}getKickerDelta(t,s){let e=0;for(let i=0;i<this.kickers.length;i++){const n=this.kickers[i];if(Math.abs(t-n.cx)>36||Math.abs(s-n.cz)>36)continue;const{dy:o}=this.evalKickerDelta(n,t,s);o>e&&(e=o)}return e}intersects(t,s,e){return this.halfpipes.some(i=>t+e>=i.minX&&t-e<=i.maxX&&s+e>=i.minZ&&s-e<=i.maxZ)||this.kickers.some(i=>Math.abs(t-i.cx)<=36+e&&Math.abs(s-i.cz)<=36+e)}getWorldHeight(t,s,e){let i=e;const n=this.evalHalfpipes(t,s,e);return n.inside&&(i=n.y),i+this.getKickerDelta(t,s)}isInsideHalfpipe(t,s){for(let e=0;e<this.halfpipes.length;e++){const i=this.halfpipes[e];if(t<i.minX||t>i.maxX||s<i.minZ||s>i.maxZ)continue;const n=this.projectOnHalfpipe(i,t,s);if(n&&Math.abs(n.lat)<i.flatHalfW+i.wallRadius+i.deckW)return!0}return!1}queryHalfpipeWall(t,s,e,i){for(let n=0;n<this.halfpipes.length;n++){const o=this.halfpipes[n];if(t<o.minX||t>o.maxX||s<o.minZ||s>o.maxZ)continue;const r=this.projectOnHalfpipe(o,t,s);if(!r)continue;const a=Math.abs(r.lat),l=o.flatHalfW+r.exitFlare*6.5;if(a>l+o.wallRadius+2.4||r.s<2||r.s>o.totalLen+4)continue;const c=r.lat>=0?1:-1,h=L.clamp((a-l)/Math.max(.1,o.wallRadius),0,1.15),u=(e*r.rx+i*r.rz)*c,d=e*r.fx+i*r.fz;return{inPipe:!0,onWall:h>.04&&r.wallEnv>.35,onUpperWall:h>.66&&h<1.08&&r.wallEnv>.65,wallSign:c,rx:r.rx,rz:r.rz,fx:r.fx,fz:r.fz,lat:r.lat,wallU:h,wallEnv:r.wallEnv,outwardSpeed:u,downPipeSpeed:d,pipeName:o.name,isNatural:o.isNatural}}return null}projectOnHalfpipe(t,s,e){const i=t.spine;let n=1/0,o=0,r=0,a=0,l=0,c=1,h=1,u=0;const d=t.flatHalfW+6.5+t.wallRadius+t.deckW+t.outerBermW,m=d*d;for(let A=0;A<i.length-1;A++){const z=i[A],T=i[A+1],R=T.x-z.x,C=T.z-z.z,B=R*R+C*C;if(B<1e-4)continue;const D=L.clamp(((s-z.x)*R+(e-z.z)*C)/B,0,1),E=z.x+R*D,F=z.z+C*D,I=s-E,_=e-F,N=I*I+_*_;if(N<n){n=N;const Y=1/Math.sqrt(B),V=R*Y,H=C*Y,X=-H,W=V;o=z.s+(T.s-z.s)*D,r=I*X+_*W,a=z.y+(T.y-z.y)*D,l=V,c=H,h=X,u=W}}if(n>=m)return null;const p=i[0],f=i[i.length-1],g=(s-p.x)*p.fx+(e-p.z)*p.fz,x=(s-f.x)*f.fx+(e-f.z)*f.fz;if(g<-10||x>14)return null;const w=L.smoothstep(o,0,16),v=1-L.smoothstep(o,Math.max(24,t.totalLen-32),t.totalLen-1.5),b=Math.min(w,v),S=L.smoothstep(o,Math.max(24,t.totalLen-32),t.totalLen),M=L.smoothstep(g,-8,2),k=1-L.smoothstep(x,0,12),P=Math.min(M,k);return{s:o,lat:r,spineY:a,fx:l,fz:c,rx:h,rz:u,wallEnv:b,floorEnv:P,exitFlare:S}}evalHalfpipeCrossHeight(t,s,e,i){const n=t.flatHalfW+e*6.5,o=n+t.wallRadius,r=o+t.deckW,a=t.wallHeight*i;if(s<=n)return{wallH:0,deckBlend:1,effFlatHalfW:n,effLipLat:o};if(s<=o){const h=(s-n)/t.wallRadius,u=.96,d=1-Math.sqrt(1-u*u),m=(1-Math.sqrt(Math.max(0,1-h*u*(h*u))))/d;return{wallH:a*m,deckBlend:1,effFlatHalfW:n,effLipLat:o}}if(s<=r)return{wallH:a,deckBlend:1,effFlatHalfW:n,effLipLat:o};const l=L.clamp((s-r)/Math.max(.1,t.outerBermW),0,1),c=1-l*l*(3-2*l);return{wallH:a,deckBlend:c,effFlatHalfW:n,effLipLat:o}}evalHalfpipes(t,s,e){for(let i=0;i<this.halfpipes.length;i++){const n=this.halfpipes[i];if(t<n.minX||t>n.maxX||s<n.minZ||s>n.maxZ)continue;const o=this.projectOnHalfpipe(n,t,s);if(!o||o.floorEnv<=.001)continue;const{wallH:r,deckBlend:a}=this.evalHalfpipeCrossHeight(n,Math.abs(o.lat),o.exitFlare,o.wallEnv),l=a*o.floorEnv;if(l<=.001)continue;const c=o.spineY+r;return{inside:!0,y:L.lerp(e,c,l)}}return{inside:!1,y:e}}getHalfpipeUnderbedY(t,s,e){for(let i=0;i<this.halfpipes.length;i++){const n=this.halfpipes[i];if(t<n.minX-18||t>n.maxX+18||s<n.minZ-18||s>n.maxZ+18)continue;const o=this.projectOnHalfpipe(n,t,s);if(!o||o.floorEnv<.05)continue;const l=n.flatHalfW+o.exitFlare*6.5+n.wallRadius+n.deckW;if(Math.abs(o.lat)<=l+14.5)return Math.min(e,o.spineY-4.8)}return null}createSculptedHalfpipe(t){const s=t.grooming==="backcountry"||t.name.includes("天然"),e=s?4.8:3.4,i=s?8.2:6.4,n=s?4.4:5.6,o=s?2.4:3.8,r=20,a=e+6.5+i+o+r,l=new Se(t.points.map(T=>new U(T[0],T[1],T[2]))),c=Math.max(80,l.getLength()),h=Math.max(64,Math.min(260,Math.floor(c/3.2))),u=[];let d=1/0,m=-1/0,p=1/0,f=-1/0;for(let T=0;T<=h;T++){const R=T/h,C=l.getPointAt(R),B=l.getTangentAt(R),D=Math.max(.01,Math.hypot(B.x,B.z)),E=B.x/D,F=B.z/D,I=-F,_=E,N=this.terrain.getBaseHeight(C.x,C.z);u.push({x:C.x,y:N,z:C.z,s:R*c,fx:E,fz:F,rx:I,rz:_}),C.x-a-10<d&&(d=C.x-a-10),C.x+a+10>m&&(m=C.x+a+10),C.z-a-10<p&&(p=C.z-a-10),C.z+a+10>f&&(f=C.z+a+10)}if(!s&&u.length>4){const T=u[0].y,R=u[u.length-1].y;for(let C=1;C<u.length-1;C++){const B=C/(u.length-1),D=L.lerp(T,R,B);u[C].y=L.lerp(u[C].y,D,.78)}}for(let T=0;T<10;T++)for(let R=1;R<u.length-1;R++)u[R].y=u[R-1].y*.25+u[R].y*.5+u[R+1].y*.25;for(let T=1;T<u.length;T++)u[T].y>u[T-1].y-.14&&(u[T].y=u[T-1].y-.14);const g={id:`halfpipe_${t.id}`,name:t.name,isNatural:s,spine:u,totalLen:c,flatHalfW:e,wallRadius:i,wallHeight:n,deckW:o,outerBermW:r,minX:d,maxX:m,minZ:p,maxZ:f};this.halfpipes.push(g);const x=56,w=[],v=[],b=[],S=[];for(let T=0;T<=h;T++){const R=u[T],C=L.smoothstep(R.s,0,16),B=1-L.smoothstep(R.s,Math.max(24,c-32),c-1.5),D=Math.min(C,B),E=L.smoothstep(R.s,Math.max(24,c-32),c),F=e+E*6.5,I=F+i,_=I+o+r,N=T===0||T===h;for(let Y=0;Y<=x;Y++){const V=L.lerp(-_,_,Y/x),H=Y===0||Y===x,X=R.x+R.rx*V,W=R.z+R.rz*V,K=this.terrain.getBaseHeight(X,W),Z=Math.abs(V),{wallH:q,deckBlend:j}=this.evalHalfpipeCrossHeight(g,Z,E,D),O=R.y+q,G=L.lerp(K,O,j),J=H||N?-.3:j<.06?-.14:.02;w.push(X,G+J,W),v.push(V,R.s);const Q=!s&&D>.45&&Math.abs(Z-I)<.48,$=!s&&D>.45&&Math.abs(Z-F)<.36,tt=!s&&D>.6&&Z>F+.5&&Z<I-.3&&R.s%16<.65;if(!s&&Math.abs(R.s-(c-10))<.9&&Z<F*.95)b.push(.86,.2,.16);else if(Q)b.push(.11,.44,.88);else if($)b.push(.24,.54,.9);else if(tt)b.push(.55,.73,.94);else if(Z<=F)b.push(.85,.9,.96);else if(Z<=I){const at=(Z-F)/i,nt=L.lerp(.82,.95,at);b.push(nt*.97,nt*1,Math.min(1,nt*1.05))}else Z<=I+o?b.push(.92,.94,.98):b.push(.83,.87,.93)}}const M=x+1;for(let T=0;T<h;T++)for(let R=0;R<x;R++){const C=T*M+R,B=C+1,D=C+M,E=D+1;S.push(C,B,D,B,E,D)}const k=new St;k.setAttribute("position",new pt(w,3)),k.setAttribute("uv",new pt(v,2)),k.setAttribute("color",new pt(b,3)),k.setIndex(S),k.computeVertexNormals();const P=this.terrain.snowNormalMap?this.terrain.snowNormalMap.clone():null;P&&(P.repeat.set(.06,.06),P.needsUpdate=!0);const A=new ht({vertexColors:!0,roughness:s?.94:.82,metalness:0,normalMap:P,normalScale:new At(.35,.35)}),z=new et(k,A);if(z.castShadow=!0,z.receiveShadow=!0,this.group.add(z),!s){const T=new ht({color:1999072,roughness:.35}),R=new ht({color:15088430,roughness:.45,side:It}),C=new jt(.05,.055,2.2,6),B=[];for(let H=0;H<=h;H++){const X=u[H],W=L.smoothstep(X.s,0,16),K=1-L.smoothstep(X.s,Math.max(24,c-32),c-1.5);Math.min(W,K)>.78&&B.push(H)}for(let H=0;H<B.length;H+=4){const X=u[B[H]],W=L.smoothstep(X.s,Math.max(24,c-32),c),Z=e+W*6.5+i+o*.72;for(const q of[-1,1]){const j=X.x+X.rx*Z*q,O=X.z+X.rz*Z*q,G=X.y+n,J=new et(C,T);J.position.set(j,G+.95,O),J.castShadow=!0,this.group.add(J)}}for(const H of[-1,1]){const X=[],W=[];let K=0;for(let Z=0;Z<B.length;Z+=2){const q=u[B[Z]],j=L.smoothstep(q.s,Math.max(24,c-32),c),G=e+j*6.5+i+o*.72,J=q.x+q.rx*G*H,Q=q.z+q.rz*G*H,$=q.y+n;if(X.push(J,$+.22,Q),X.push(J,$+1.32,Q),K>0){const tt=(K-1)*2,st=tt+1,at=K*2,nt=at+1;W.push(tt,at,st,st,at,nt)}K++}if(W.length>0){const Z=new St;Z.setAttribute("position",new pt(X,3)),Z.setIndex(W),Z.computeVertexNormals();const q=new et(Z,R);this.group.add(q)}}const D=u[Math.min(2,u.length-1)],E=new bt;E.position.set(D.x,D.y,D.z),E.rotation.y=Math.atan2(D.fx,D.fz);const F=new ht({color:1120295,roughness:.4}),I=new ht({color:1999072,roughness:.35});for(const H of[-e-2.2,e+2.2]){const X=new et(new jt(.18,.22,6.2,8),F);X.position.set(H,2.9,0),X.castShadow=!0,E.add(X)}const _=new et(new ct((e+2.5)*2,.85,.35),I);_.position.set(0,5.8,0),_.castShadow=!0,E.add(_),this.group.add(E);const N=u[Math.max(0,u.length-4)],Y=new bt;Y.position.set(N.x,N.y,N.z),Y.rotation.y=Math.atan2(N.fx,N.fz);const V=new ht({color:15088430,roughness:.35});for(const H of[-11.5,11.5]){const X=new et(new jt(.2,.24,5.8,8),F);X.position.set(H,2.7,0),X.castShadow=!0;const W=new et(new ct(.15,2.4,.8),V);W.position.set(H,4.3,0),Y.add(X,W)}this.group.add(Y)}}isNearFeature(t,s,e=3.5){for(let i=0;i<this.halfpipes.length;i++){const n=this.halfpipes[i];if(t<n.minX-e||t>n.maxX+e||s<n.minZ-e||s>n.maxZ+e)continue;const o=this.projectOnHalfpipe(n,t,s);if(o&&Math.abs(o.lat)<n.flatHalfW+n.wallRadius+n.deckW+n.outerBermW*.65+e)return!0}for(let i=0;i<this.kickers.length;i++){const n=this.kickers[i];if(Math.abs(t-n.cx)>36||Math.abs(s-n.cz)>36)continue;const o=t-n.cx,r=s-n.cz,a=o*n.fx+r*n.fz,l=o*n.rx+r*n.rz;if(Math.abs(l)<n.width*.5+n.skirtW+e&&a>-n.approachLen-e&&a<n.tableLen+n.landingLen+e)return!0}for(let i=0;i<this.rails.length;i++){const n=this.rails[i],o=(n.ax+n.bx)*.5,r=(n.az+n.bz)*.5;if(Math.hypot(t-o,s-r)<n.length*.55+e)return!0}return!1}queryLipLaunch(t,s){for(let e=0;e<this.kickers.length;e++){const i=this.kickers[e];if(Math.abs(t-i.cx)>36||Math.abs(s-i.cz)>36)continue;const n=this.evalKickerDelta(i,t,s);if(n.onTakeoffLip)return{onLip:!0,launchTan:n.launchTan,kicker:i}}return{onLip:!1,launchTan:0,kicker:null}}rampMaterial(){const t=this.terrain.snowNormalMap?this.terrain.snowNormalMap.clone():null;t&&(t.repeat.set(.08,.08),t.needsUpdate=!0);const s=new ht({vertexColors:!0,roughness:.86,metalness:0,normalMap:t,normalScale:new At(.45,.45),transparent:!1,depthWrite:!0});return s.onBeforeCompile=e=>{e.uniforms.uSunDir=this.terrain.shaderUniforms.uSunDir,e.uniforms.uSunColor=this.terrain.shaderUniforms.uSunColor,e.uniforms.uNightFactor=this.terrain.shaderUniforms.uNightFactor,e.vertexShader=e.vertexShader.replace("#include <common>",`#include <common>
          varying vec3 vKWorldPos;
          varying vec3 vKWorldNorm;
          varying vec2 vKLocalXZ;`).replace("#include <worldpos_vertex>",`#include <worldpos_vertex>
          vec4 kwp = modelMatrix * vec4(transformed, 1.0);
          vKWorldPos = kwp.xyz;
          vKWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
          vKLocalXZ = uv;`),e.fragmentShader=e.fragmentShader.replace("#include <common>",`#include <common>
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform float uNightFactor;
          varying vec3 vKWorldPos;
          varying vec3 vKWorldNorm;
          varying vec2 vKLocalXZ;`).replace("#include <color_fragment>",`#include <color_fragment>
          // Matching groomed "面条雪" corduroy ribs running straight up the kicker takeoff & down the landing!
          float kCamD = length(cameraPosition - vKWorldPos);
          float kCordPhase = vKLocalXZ.x * 27.0;
          float kCordAA = (1.0 - smoothstep(0.45, 1.65, fwidth(kCordPhase))) * (1.0 - smoothstep(10.0, 50.0, kCamD));
          float kCordTone = mix(0.5, sin(kCordPhase) * 0.5 + 0.5, kCordAA);
          diffuseColor.rgb *= mix(0.91, 1.05, kCordTone);`).replace("#include <dithering_fragment>",`// Match TerrainField's subtle golden backlit subsurface snow transmission + Night Park Stadium Floodlights!
          vec3 kToCam = cameraPosition - vKWorldPos;
          vec3 kViewDir = kToCam / max(length(kToCam), 0.001);
          float kBacklit = pow(max(dot(-kViewDir, uSunDir), 0.0001), 5.0);
          float kRim = pow(max(1.0 - max(dot(vKWorldNorm, kViewDir), 0.0), 0.0001), 3.0);
          float kSSS = kBacklit * (0.20 + 0.60 * kRim) * (1.0 - uNightFactor * 0.85);
          float kStadium = smoothstep(0.48, 0.95, uNightFactor);
          vec3 kFlood = diffuseColor.rgb * vec3(0.96, 0.91, 0.82) * 0.68 * kStadium;
          gl_FragColor.rgb = clamp(gl_FragColor.rgb + uSunColor * kSSS * 0.10 + kFlood, vec3(0.0), vec3(6.0));
          #include <dithering_fragment>`)},s}createSmoothSnowKicker(t){this.kickers.push(t);const s=28,e=44,i=t.width*.5+t.skirtW,n=-t.approachLen,o=t.tableLen+t.landingLen,r=new St,a=[],l=[],c=[],h=[];for(let d=0;d<=e;d++){const m=L.lerp(n,o,d/e),p=d===0||d===e;for(let f=0;f<=s;f++){const g=L.lerp(-i,i,f/s),x=f===0||f===s,w=t.cx+t.fx*m+t.rx*g,v=t.cz+t.fz*m+t.rz*g,b=this.terrain.getBaseHeight(w,v),{dy:S}=this.evalKickerDelta(t,w,v),M=x||p?-.22:L.lerp(-.12,.015,L.smoothstep(S,0,.28));a.push(w,b+S+M,v),l.push(g,m);const k=Math.abs(g),P=t.width*.5,A=t.kind==="park_kicker"&&Math.abs(k-P*.94)<.48&&S>.25,z=t.kind==="park_kicker"&&Math.abs(m+.35)<.65&&k<P*.96,T=t.kind==="park_kicker"&&Math.abs(m-t.tableLen)<.65&&k<P*.96;if(z)c.push(.86,.2,.14);else if(A||T)c.push(.16,.45,.82);else if(k>P){const R=L.clamp((k-P)/Math.max(.1,t.skirtW),0,1),C=L.lerp(.72,.8,R);c.push(C*.94,C*.98,Math.min(1,C*1.06))}else if(m>0&&m<t.tableLen)c.push(.9,.93,.97);else{const R=L.lerp(.83,.9,L.clamp(S/Math.max(.5,t.peakHeight),0,1));c.push(R*.98,R*1,Math.min(1,R*1.04))}}}const u=s+1;for(let d=0;d<e;d++)for(let m=0;m<s;m++){const p=d*u+m,f=p+1,g=p+u,x=g+1;h.push(p,f,g,f,x,g)}if(r.setAttribute("position",new pt(a,3)),r.setAttribute("uv",new pt(l,2)),r.setAttribute("color",new pt(c,3)),r.setIndex(h),r.computeVertexNormals(),this.surfaces.push(r),t.kind!=="roller"){const d=new ht({color:t.kind==="backcountry_lip"?16096779:15088430,roughness:.35}),m=new ht({color:1999072,roughness:.35});for(const p of[-1,1]){const f=t.cx+t.rx*(t.width*.52)*p,g=t.cz+t.rz*(t.width*.52)*p,x=this.terrain.getBaseHeight(f,g)+this.evalKickerDelta(t,f,g).dy,w=new et(new jt(.055,.055,2.8,6),d);w.position.set(f,x+1.2,g),w.castShadow=!0,this.group.add(w);const v=t.cx+t.fx*(t.tableLen+3)+t.rx*(t.width*.54)*p,b=t.cz+t.fz*(t.tableLen+3)+t.rz*(t.width*.54)*p,S=this.terrain.getBaseHeight(v,b)+this.evalKickerDelta(t,v,b).dy,M=new et(new jt(.05,.05,2.2,6),m);M.position.set(v,S+1,b),this.group.add(M)}}}addRailOrBox(t,s,e,i,n,o,r){const a=n==="rail"?14:12,l=a*.5,c=t-e*l,h=s-i*l,u=t+e*l,d=s+i*l,m=this.terrain.getBaseHeight(c,h),p=this.terrain.getBaseHeight(u,d),f=(m+p)*.5,g=Math.atan2(p-m,a),x=o.clone(!0);x.position.set(t,f-.12,s),x.scale.setScalar(1.22);const w=Math.atan2(e,i);x.rotation.order="YXZ",x.rotation.y=w,x.rotation.x=-g,x.traverse(M=>{M.isMesh&&(M.castShadow=!0,M.receiveShadow=!0)}),this.group.add(x);const v=n==="rail"?1.05:1.18;this.createSmoothSnowKicker({id:`${r}_entry`,name:`${n}_entry`,kind:"roller",cx:c-e*.8,cz:h-i*.8,fx:e,fz:i,rx:-i,rz:e,approachLen:5.5,tableLen:1.2,landingLen:2.2,width:n==="rail"?2.6:3.2,skirtW:2.2,peakHeight:v-.12,lipAngleRad:.14});const b=new ht({color:16096779,roughness:.35}),S=new et(new jt(.055,.055,2.3,6),b);S.position.set(c-e*2.5-i*1.9,m+1,h-i*2.5+e*1.9),S.castShadow=!0,this.group.add(S),this.rails.push({id:r,name:n==="rail"?"50-50 RAIL GRIND":"FUNBOX BOARDSLIDE",kind:n,ax:c,ay:m+v,az:h,bx:u,by:p+v,bz:d,dirX:e,dirZ:i,length:a,width:n==="rail"?1.05:1.55,topY:f+v})}buildBackcountryGate(t,s,e){const i=new bt,n=this.terrain.getBaseHeight(t,s);i.position.set(t,n-.35,s),i.rotation.y=e;const o=new ht({color:16096779,roughness:.38}),r=new ht({color:1119258,roughness:.5});for(const l of[-4.2,4.2]){const c=new et(new jt(.14,.16,4.8,8),r);c.position.set(l,2.2,0),c.castShadow=!0;const h=new et(new jt(.17,.17,1.1,8),o);h.position.set(l,3.6,0),i.add(c,h)}const a=new et(new ct(8.8,.42,.25),o);a.position.set(0,4.1,0),i.add(a),this.group.add(i)}checkRailGrind(t,s){if(s>3.5)return null;for(let e=0;e<this.rails.length;e++){const i=this.rails[e],n=i.bx-i.ax,o=i.bz-i.az,r=n*n+o*o,a=((t.x-i.ax)*n+(t.z-i.az)*o)/r;if(a<.02||a>.98)continue;const l=i.ax+n*a,c=i.az+o*a,h=i.ay+(i.by-i.ay)*a,u=Math.hypot(t.x-l,t.z-c),d=t.y-h;if(u<i.width&&d>-.8&&d<.95)return{rail:i,snapX:l,snapY:h,snapZ:c,t:a}}return null}}class Ec{constructor(t){this.terrain=t}group=new bt;hills=[];hillByTrailId=new Map;ledMat=null;build(t){const s=new ht({color:15133682,roughness:.72,metalness:.08}),e=new ht({color:1975858,roughness:.42,metalness:.78}),i=new ht({color:15857404,roughness:.78,metalness:0}),n=new ht({color:9352153,roughness:.48,metalness:.08}),o=new ht({color:10143464,transparent:!0,opacity:.26,depthWrite:!1,roughness:.14,metalness:.18,side:It}),r=new ht({color:15088430,roughness:.38}),a=new qt({color:16774100});this.ledMat=a;for(const l of t){if(l.pisteType!=="ski_jump"||l.points.length<4)continue;const c=l.name.includes("K95")?95:l.name.includes("K70")?70:l.name.includes("K37")?37:18,h=c===95?106:c===70?75:c===37?42:22,u=c===95?84:c===70?64:c===37?42:24,d=c===95?5.8:c===70?4.4:c===37?2.8:1.6,m=c===95?.68:c===70?.62:c===37?.54:.44,p=c===95?-.075:c===70?-.07:-.06,f=c===95?26.8:c===70?22.8:c===37?17.8:13.4,g=l.points[0],x=l.points[Math.min(l.points.length-1,4)],w=x[0]-g[0],v=x[2]-g[2],b=Math.max(.1,Math.hypot(w,v)),S=w/b,M=v/b,k=-M,P=S,A=g[0],z=g[2],T=this.terrain.getBaseHeight(A,z)+d,R={trailId:l.id,name:l.name,kPoint:c,hillSize:h,lipX:A,lipZ:z,lipY:T,fx:S,fz:M,rx:k,rz:P,inrunLen:u,deckHalfW:2.35,steepTan:m,lipTan:p,startX:0,startY:0,startZ:0,targetSpeedMs:f},C=-u+3.5;R.startX=A+S*C,R.startZ=z+M*C,R.startY=this.evalInrunY(R,C),this.hills.push(R),this.hillByTrailId.set(l.id,R),this.buildElevatedTowerMesh(R,s,e,i,n,o,r,a),this.buildLandingDistanceLines(R,l)}this.batchStatic()}batchStatic(){const t=new Map;this.group.updateMatrixWorld(!0),this.group.traverse(e=>{if(!(e instanceof et)||Array.isArray(e.material))return;const i=e.material,n=[i.type,i.color.getHex(),i.metalness,i.roughness,i.opacity,i.side,e.material===this.ledMat,e.castShadow,e.receiveShadow,!!e.geometry.attributes.uv].join("/"),o=t.get(n)??[];o.push(e),t.set(n,o)});const s=new xt().copy(this.group.matrixWorld).invert();for(const e of t.values()){if(e.length<2)continue;const i=e.map(a=>{const l=a.geometry.clone();return l.index||l.setIndex(Array.from({length:l.attributes.position.count},(c,h)=>h)),l.applyMatrix4(new xt().multiplyMatrices(s,a.matrixWorld)),l}),n=pe(i);if(!n)continue;const o=e[0],r=new et(n,o.material);r.castShadow=o.castShadow,r.receiveShadow=o.receiveShadow;for(const a of e)a.removeFromParent();this.group.add(r)}}evalInrunY(t,s){const e=Math.max(0,-s),i=t.inrunLen*.48,n=-t.lipTan,o=t.steepTan;if(e<=i){const a=e/i;return t.lipY+n*e+.5*(o-n)*i*a*a}return t.lipY+n*i+.5*(o-n)*i+o*(e-i)}evalInrunSlope(t,s){const e=Math.max(0,-s),i=t.inrunLen*.48,n=-t.lipTan,o=t.steepTan;if(e<=i){const r=e/i;return-(n+(o-n)*r)}return-o}getHillForTrail(t){return this.hillByTrailId.get(t)??null}queryInrun(t,s,e){const i=n=>{const o=t-n.lipX,r=s-n.lipZ,a=o*n.fx+r*n.fz;if(a<-n.inrunLen-2||a>.35)return null;const l=o*n.rx+r*n.rz;if(Math.abs(l)>n.deckHalfW+1.4)return null;const c=this.evalInrunY(n,Math.min(0,a)),h=this.evalInrunSlope(n,Math.min(0,a));return{hill:n,s:a,lat:l,deckY:c,slopeDyDs:h}};if(e){const n=this.hillByTrailId.get(e);if(n){const o=i(n);if(o)return o}}for(let n=0;n<this.hills.length;n++){const o=i(this.hills[n]);if(o)return o}return null}buildElevatedTowerMesh(t,s,e,i,n,o,r,a){const c=t.deckHalfW,h=t.kPoint>=70?2.4:1.7,u=[],d=[],m=[],p=[],f=[],g=[],x=[],w=[],v=(W,K,Z,q,j,O)=>{const G=W.length/3;W.push(Z.x,Z.y,Z.z,q.x,q.y,q.z,j.x,j.y,j.z,O.x,O.y,O.z),K.push(G,G+1,G+2,G,G+2,G+3)},b=[],S=[],M=[],k=[],P=[],A=[];for(let W=0;W<=36;W++){const K=L.lerp(-t.inrunLen,0,W/36),Z=this.evalInrunY(t,K),q=t.lipX+t.fx*K,j=t.lipZ+t.fz*K;b.push(new U(q-t.rx*c,Z,j-t.rz*c)),S.push(new U(q+t.rx*c,Z,j+t.rz*c)),M.push(new U(q-t.rx*(c+.35),Z-h,j-t.rz*(c+.35))),k.push(new U(q+t.rx*(c+.35),Z-h,j+t.rz*(c+.35))),P.push(new U(q-t.rx*(c+.06),Z+.88,j-t.rz*(c+.06))),A.push(new U(q+t.rx*(c+.06),Z+.88,j+t.rz*(c+.06)))}for(let W=0;W<36;W++){v(u,d,b[W],S[W],S[W+1],b[W+1]),v(m,p,M[W],b[W],b[W+1],M[W+1]),v(m,p,S[W],k[W],k[W+1],S[W+1]),v(m,p,k[W],M[W],M[W+1],k[W+1]),v(f,g,b[W],P[W],P[W+1],b[W+1]),v(f,g,A[W],S[W],S[W+1],A[W+1]);for(const K of[-.3,.3]){const Z=L.lerp(-t.inrunLen,0,W/36),q=L.lerp(-t.inrunLen,0,(W+1)/36),j=this.evalInrunY(t,Z)+.025,O=this.evalInrunY(t,q)+.025,G=t.lipX+t.fx*Z+t.rx*K,J=t.lipZ+t.fz*Z+t.rz*K,Q=t.lipX+t.fx*q+t.rx*K,$=t.lipZ+t.fz*q+t.rz*K,tt=.09;v(x,w,new U(G-t.rx*tt,j,J-t.rz*tt),new U(G+t.rx*tt,j,J+t.rz*tt),new U(Q+t.rx*tt,O,$+t.rz*tt),new U(Q-t.rx*tt,O,$-t.rz*tt))}}v(m,p,b[36],S[36],k[36],M[36]);const z=(W,K,Z,q=!0)=>{const j=new St;j.setAttribute("position",new pt(W,3)),j.setIndex(K),j.computeVertexNormals();const O=new et(j,Z);O.castShadow=q,O.receiveShadow=!0,this.group.add(O)};z(u,d,i,!0),z(m,p,s,!0),z(x,w,n,!1),z(f,g,o,!1);const T=Math.atan2(t.fx,t.fz),R=new et(new ct(c*2+.5,.35,1.1),r);R.position.set(t.lipX-t.fx*.4,t.lipY+.02,t.lipZ-t.fz*.4),R.rotation.y=T,this.group.add(R);const C=t.kPoint>=70?4:t.kPoint>=37?3:2;for(let W=0;W<C;W++){const K=.08+W/Math.max(1,C-1)*.86,Z=-t.inrunLen*K,q=t.lipX+t.fx*Z,j=t.lipZ+t.fz*Z,O=this.evalInrunY(t,Z),G=this.terrain.getBaseHeight(q,j),J=Math.max(4,O-h*.5-(G-5)),Q=t.kPoint>=70?3.8:2.8,$=t.kPoint>=70?2.8:2,tt=new et(new ct(Q,J,$),s);tt.position.set(q,G-5+J*.5,j),tt.rotation.y=T,tt.castShadow=!0,tt.receiveShadow=!0,this.group.add(tt)}const B=t.lipX-t.fx*(t.inrunLen+1.2),D=t.lipZ-t.fz*(t.inrunLen+1.2),E=this.evalInrunY(t,-t.inrunLen)+.8,F=new bt;F.position.set(B,E,D),F.rotation.y=T;const I=c*2+3.2,_=new et(new ct(I,.75,6.2),e);_.position.set(0,5.4,-.4),_.castShadow=!0;const N=new et(new ct(I+.12,.28,6.3),r);N.position.set(0,4.95,-.4);const Y=new et(new ct(I,5.4,1.1),s);Y.position.set(0,2.6,-3.4),Y.castShadow=!0;const V=new et(new ct(.42,5.3,5.8),e);V.position.set(-I*.5+.21,2.6,-.4);const H=V.clone();H.position.x=I*.5-.21;const X=new et(new ct(I-1.2,.22,.22),a);if(X.position.set(0,4.82,2.75),F.add(_,N,Y,V,H,X),this.group.add(F),t.kPoint>=90){const W=t.kPoint*.48,K=t.lipX+t.fx*W+t.rx*20.5,Z=t.lipZ+t.fz*W+t.rz*20.5,q=this.terrain.getBaseHeight(K,Z),j=new bt;j.position.set(K,q-2.5,Z),j.rotation.y=T-Math.PI*.5;const O=new et(new ct(4.2,16.5,3.8),s);O.position.set(0,8.25,0),O.castShadow=!0;const G=new et(new ct(7.2,2.6,4.8),e);G.position.set(0,14.8,.3),G.castShadow=!0;const J=new et(new ct(8,3.6,5.2),e);J.position.set(0,18.2,.5),J.castShadow=!0;const Q=new et(new ct(8.15,.35,5.35),r);Q.position.set(0,19.9,.5);const $=new et(new ct(7.2,2,5.35),o);$.position.set(0,18.3,.5),j.add(O,G,J,Q,$),this.group.add(j);const tt=new ht({color:5660264,roughness:.88}),st=new ht({color:15594233,roughness:.9});for(let lt=0;lt<7;lt++){const mt=18+lt*17,ut=-17.5-lt*1.1,ft=t.lipX+t.fx*mt+t.rx*ut,yt=t.lipZ+t.fz*mt+t.rz*ut,kt=this.terrain.getBaseHeight(ft,yt),Ct=new et(new ct(11,2.4,15.5),st);Ct.position.set(ft,kt+.6,yt),Ct.rotation.y=T,Ct.receiveShadow=!0,this.group.add(Ct)}for(let lt=0;lt<6;lt++){const mt=20+lt*18,ut=t.lipX+t.fx*mt+t.rx*13.8,ft=t.lipZ+t.fz*mt+t.rz*13.8,yt=this.terrain.getBaseHeight(ut,ft),kt=new et(new ct(.9,4.2,17.5),tt);kt.position.set(ut,yt+1.2,ft),kt.rotation.y=T,kt.castShadow=!0,this.group.add(kt)}const at=t.hillSize+52,nt=t.lipX+t.fx*at+t.rx*32,it=t.lipZ+t.fz*at+t.rz*32,ot=this.terrain.getBaseHeight(nt,it),rt=new et(new ct(14,5.4,10.5),new ht({color:15331060,roughness:.72}));rt.position.set(nt,ot+2.2,it),rt.rotation.y=T,rt.castShadow=!0;const dt=new et(new ct(4.2,3.2,19.5),new ht({color:2976335,roughness:.76}));dt.position.set(nt-t.rx*11,ot+1.3,it-t.rz*11),dt.rotation.y=T,dt.castShadow=!0,this.group.add(rt,dt)}}buildLandingDistanceLines(t,s){const e=Math.min(13.5,s.width*.52),i=[{dist:Math.round(t.kPoint*.65),color:1999072,width:.65},{dist:t.kPoint,color:15088430,width:1.15},{dist:t.hillSize,color:12131356,width:.85}];for(let n=25;n<t.hillSize+20;n+=15)Math.abs(n-t.kPoint)>6&&Math.abs(n-t.hillSize)>5&&i.push({dist:n,color:2972220,width:.32});for(const n of i){const r=[],a=[];for(let h=0;h<=14;h++){const u=L.lerp(-e,e,h/14);for(const d of[-n.width*.5,n.width*.5]){const m=n.dist+d,p=t.lipX+t.fx*m+t.rx*u,f=t.lipZ+t.fz*m+t.rz*u,g=this.terrain.getBaseHeight(p,f)+.08;r.push(p,g,f)}if(h<14){const d=h*2;a.push(d,d+1,d+2,d+1,d+3,d+2)}}const l=new St;l.setAttribute("position",new pt(r,3)),l.setIndex(a),l.computeVertexNormals();const c=new qt({color:n.color,transparent:!0,opacity:n.color===2972220?.55:.88,forceSinglePass:!0,side:It,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2});if(this.group.add(new et(l,c)),n.dist===t.kPoint){const h=new ht({color:15088430,roughness:.35}),u=new jt(.11,.13,3.8,8);for(const d of[-1,1]){const m=t.lipX+t.fx*n.dist+t.rx*(e+.8)*d,p=t.lipZ+t.fz*n.dist+t.rz*(e+.8)*d,f=this.terrain.getBaseHeight(m,p),g=new et(u,h);g.position.set(m,f+1.8,p),g.castShadow=!0,this.group.add(g)}}}}setNightFactor(t){this.ledMat&&this.ledMat.color.setHex(t>.45?16775394:14213355)}}class Ic{cellSize=24;buildingCells=new Map;structures=[];delta=new U;addBox(t,s,e,i,n,o,r,a=0,l=0){const c=new Fs(t,s+Math.sin(i)*a+Math.cos(i)*l,e+Math.cos(i)*a-Math.sin(i)*l,i,n,o,r);t.startsWith("city-")||this.structures.push(c);const h=c.extentX+5,u=c.extentZ+5;for(let d=Math.floor((c.x-h)/this.cellSize);d<=Math.floor((c.x+h)/this.cellSize);d++)for(let m=Math.floor((c.z-u)/this.cellSize);m<=Math.floor((c.z+u)/this.cellSize);m++){const p=this.key(d,m),f=this.buildingCells.get(p);f?f.push(c):this.buildingCells.set(p,[c])}}addLodge(t,s,e){const{x:i,y:n,z:o}=t.position,r=t.rotation.y,a="lodge-"+this.structures.length,l=s>12?2.25:.48;this.addBox(a,i,o,r,s*.5+.27,e*.5+l,n+(s>12?13.2:8.8));const c=e*.5+10;this.addBox(a,i,o,r,Math.min(5.2,s*.2)+.42,2.1,n+14.7,e*.5+1.95),this.addBox(a,i,o,r,Math.min(5.2,s*.2)+.42,3.2,n+1.7,c-3.2)}nearBuildings(t,s){return this.buildingCells.get(this.key(Math.floor(t/this.cellSize),Math.floor(s/this.cellSize)))}inBuilding(t,s,e=.8){const i=this.nearBuildings(t,s);if(i){for(const n of i)if(n.contains(t,s,e))return!0}return!1}clipCamera(t,s){this.delta.subVectors(s,t);const e=Math.max(1,Math.ceil(this.delta.length()/4));let i=1;for(let n=0;n<=e;n++){const o=this.nearBuildings(t.x+this.delta.x*n/e,t.z+this.delta.z*n/e);if(o)for(const r of o)i=Math.min(i,r.cameraFraction(t,s,.32))}i<1&&s.copy(t).addScaledVector(this.delta,i)}freePoint(t,s,e,i=1.3){if(t=L.clamp(t,-e,e),s=L.clamp(s,-e,e),!this.isBlocked(t,s,i))return{x:t,z:s};for(let n=1;n<=120;n+=1.5)for(let o=0;o<32;o++){const r=t+n*Math.cos(o*Math.PI/16),a=s+n*Math.sin(o*Math.PI/16);if(Math.max(Math.abs(r),Math.abs(a))<=e&&!this.isBlocked(r,a,i))return{x:r,z:a}}return{x:t,z:s}}move(t,s,e,i,n){const o=Math.max(1,Math.ceil(Math.hypot(s.x,s.z)*e/.46)),r=e/o;let a=!1,l=!1,c=0;for(let h=0;h<o;h++){t.addScaledVector(s,r);const u=this.resolve(t,s,i,n);a||=u.hitSolid,l||=u.hitFence,c=Math.max(c,u.impactSpeed)}return{hitSolid:a,hitFence:l,impactSpeed:c}}obstacleCells=new Map;fenceSegments=[];fenceCells=new Map;key(t,s){return t*65536+s}clear(){this.obstacleCells.clear(),this.fenceCells.clear(),this.fenceSegments.length=0,this.buildingCells.clear(),this.structures.length=0}isBlocked(t,s,e=2.5){if(this.inBuilding(t,s,e))return!0;const i=Math.floor(t/this.cellSize),n=Math.floor(s/this.cellSize);for(let o=-1;o<=1;o++)for(let r=-1;r<=1;r++){const a=this.obstacleCells.get(this.key(i+o,n+r));if(a)for(let l=0;l<a.length;l++){const c=a[l],h=c.r+e,u=t-c.x,d=s-c.z;if(u*u+d*d<h*h)return!0}}return!1}addCircle(t,s,e,i){const n=Math.floor(t/this.cellSize),o=Math.floor(s/this.cellSize),r=this.key(n,o);let a=this.obstacleCells.get(r);a||(a=[],this.obstacleCells.set(r,a)),a.push({x:t,z:s,r:e,kind:i})}nearFence(t,s,e){const i=this.cellSize;for(let n=Math.floor((t-e)/i);n<=Math.floor((t+e)/i);n++)for(let o=Math.floor((s-e)/i);o<=Math.floor((s+e)/i);o++){const r=this.fenceCells.get(this.key(n,o));if(r)for(const a of r){const l=a.bx-a.ax,c=a.bz-a.az,h=t-a.ax,u=s-a.az,d=L.clamp((h*l+u*c)/Math.max(1e-4,l*l+c*c),0,1);if((h-d*l)**2+(u-d*c)**2<e*e)return!0}}return!1}addFenceSegment(t,s,e,i){const n=Math.floor(Math.min(t,e)/this.cellSize),o=Math.floor(Math.max(t,e)/this.cellSize),r=Math.floor(Math.min(s,i)/this.cellSize),a=Math.floor(Math.max(s,i)/this.cellSize),l={ax:t,az:s,bx:e,bz:i};this.fenceSegments.push(l);for(let c=n;c<=o;c++)for(let h=r;h<=a;h++){const u=this.key(c,h);let d=this.fenceCells.get(u);d||(d=[],this.fenceCells.set(u,d)),d.push(l)}}resolve(t,s,e=.55,i=0){const n=Math.floor(t.x/this.cellSize),o=Math.floor(t.z/this.cellSize);let r=!1,a=!1,l=0;for(let h=-1;h<=1;h++)for(let u=-1;u<=1;u++){const d=this.obstacleCells.get(this.key(n+h,o+u));if(d)for(let m=0;m<d.length;m++){const p=d[m];if((p.kind==="cannon"||p.kind==="rock")&&i>3.6)continue;const f=t.x-p.x,g=t.z-p.z,x=p.r+e,w=f*f+g*g;if(w<x*x){const v=Math.sqrt(w),b=v>1e-6?f/v:1,S=v>1e-6?g/v:0;t.x=p.x+b*(x+.04),t.z=p.z+S*(x+.04);const M=s.x*b+s.z*S;M<0&&(l=Math.max(l,-M),s.x-=b*M*1.35,s.z-=S*M*1.35,s.x*=.72,s.z*=.72,r=!0)}}}if(i<1.9)for(let h=-1;h<=1;h++)for(let u=-1;u<=1;u++){const d=this.fenceCells.get(this.key(n+h,o+u));if(d)for(let m=0;m<d.length;m++){const p=d[m],f=p.bx-p.ax,g=p.bz-p.az,x=f*f+g*g;if(x<1e-4)continue;const w=L.clamp(((t.x-p.ax)*f+(t.z-p.az)*g)/x,0,1),v=p.ax+f*w,b=p.az+g*w,S=t.x-v,M=t.z-b,k=e+.35,P=S*S+M*M;if(P<k*k){const A=Math.sqrt(P),z=s.x*g-s.z*f>0?-1:1,T=A>1e-6?S/A:z*g/Math.sqrt(x),R=A>1e-6?M/A:-z*f/Math.sqrt(x);t.x=v+T*(k+.05),t.z=b+R*(k+.05);const C=s.x*T+s.z*R;C<0&&(s.x-=T*C*1.45,s.z-=R*C*1.45,s.x*=.85,s.z*=.85,a=!0)}}}const c=this.nearBuildings(t.x,t.z);if(c)for(const h of c){const u=h.push(t,s,e+.38);u>0&&(r=!0,l=Math.max(l,u))}return{hitSolid:r,hitFence:a,impactSpeed:l}}}function qn(y){const t=[],s=[],e=[],i=y?.83:.9964,n=y?.83:.8836,o=8,r=d=>{const m=d<0,p=m?i:n,f=Math.abs(d)/p,g=y?.164:m?.188:.137,x=Math.max(0,1-(p-Math.abs(d))/g),w=y?.098:m?.125:.062,v=y?.601:m?.627:.694,b=w*Math.pow(Math.max(0,(Math.abs(d)-v)/(p-v)),2.13),S=(y?.131+.03*f*f:.059+.021*(d+.056)**2)*Math.sqrt(Math.max(.001,1-x**2)),M=y?.016-.004*f:.018-.0054*f,k=Math.min(S*.3,.0036),P=[[-S,0],[S,0],[S,.0021],[S-7e-4,M-.0028],[S-k,M],[k-S,M],[7e-4-S,M-.0028],[-S,.0021]];for(let A=0;A<o;A++){const z=t.length/3,T=z-o*2;for(const[R,C]of[P[A],P[(A+1)%o]])t.push(R,b+C,d),e.push(R/S,A);T>=0&&s.push(T,T+1,z,T+1,z+1,z)}};for(let d=24;d>0;d--)r(-i+.37*(1-Math.sin(Math.PI*d/48)));for(let d=0;d<=18;d++)r(-i+.37+(i+n-.68)*d/18);for(let d=1;d<=24;d++)r(n-.31+.31*Math.sin(Math.PI*d/48));const a=t.length/3-o*2;for(const d of[0,a]){const m=t.length/3;for(let p=0;p<o;p++){const f=(d+p*2)*3;t.push(t[f],t[f+1],t[f+2]),e.push(0,8)}for(let p=1;p<o-1;p++)d?s.push(m,m+p,m+p+1):s.push(m,m+p+1,m+p)}const l=new St;if(l.setAttribute("position",new pt(t,3)),l.setAttribute("uv",new pt(e,2)),l.setIndex(s),l.computeVertexNormals(),y)return l;const c=new ct(.097,.014,.32).translate(0,.023,0),h=c.attributes.uv;for(let d=0;d<h.count;d++)h.setXY(d,0,8);const u=pe([l,c]);return c.dispose(),l.dispose(),u}function _c(){const y=new bt,t=qn(!1),s=new ht({name:"SkiCarbon"});for(const e of[-1,1]){const i=new bt;i.name=e<0?"ski_L":"ski_R",i.position.x=e*.13,i.add(new et(t,s)),y.add(i)}return y}class Nc{value=new At(.33,.28);step(t,s,e,i,n,o,r){const a=L.smoothstep(e,1,14),l=s?a*(.14+1.47*Math.abs(i)+1.86*o):0,c=L.clamp(i,-1,1),h=a*(.29+.58*Math.abs(n)+.81*c*c)+r*8;for(let u=0;u<2;u++){const d=l*(1+(u===0?-1:1)*.74*c),m=d+h;if(m<=0)continue;const p=this.value.getComponent(u);this.value.setComponent(u,p+(d/m-p)*-Math.expm1(-t*m))}}}function sn(y,t,s){const e=y.name==="BoardCarbon",i=y.userData.ink=[new vt(14891810),new vt(16775930)];y.roughness=.48,y.metalness=.072,y.envMapIntensity=.32,y.customProgramCacheKey=()=>e?"board-core":"ski-core",y.onBeforeCompile=n=>{n.uniforms.uInk={value:i},n.uniforms.uHanded={value:t},n.uniforms.uDeckSnow=s,n.vertexShader=`varying vec4 vDeck;
`+n.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
 vDeck=vec4(position.xz,uv);`),n.fragmentShader=`varying vec4 vDeck; uniform vec3 uInk[2]; uniform float uHanded; uniform vec2 uDeckSnow;
`+n.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        float edge=1.-step(.1,min(abs(vDeck.w-1.),abs(vDeck.w-7.)));
        float top=1.-step(.1,abs(vDeck.w-4.));
        float x=vDeck.z*uHanded,z=vDeck.y;
        float head=smoothstep(.38,.69,abs(z));
        float line=abs(x+.34*sin(z*3.71)-.15*uHanded);
        float core=1.-smoothstep(.26,.315,line);
        float mark=1.-smoothstep(.022,.055,abs(line-.4));
        float ribbon=z+x*.053+.082*uHanded;
        float lineAA=clamp(.63*fwidth(ribbon),.0008,.032);
        float band=1.-smoothstep(.042-lineAA,.042+lineAA,abs(ribbon-.545));
        float pin=1.-smoothstep(.006-lineAA,.006+lineAA,abs(ribbon-.481));
        float accent=mix(band*.64,pin,.5+.5*uHanded)*smoothstep(-.52,.25,x);
        vec2 lattice=vDeck.xy*vec2(103.,94.)+uHanded*vec2(144.,86.);
        vec2 cell=floor(lattice),f=fract(lattice);
        vec4 seed=dot(cell,vec2(41.,73.))+uHanded*17.+vec4(0.,41.,73.,114.);
        vec4 noise=fract(seed*.1031);
        noise*=noise*(noise+33.33);
        noise=fract(noise*5.73);
        f=f*f*(3.-2.*f);
        float footprint=length(fwidth(lattice));
        float grain=mix(mix(mix(noise.x,noise.y,f.x),mix(noise.z,noise.w,f.x),f.y),
          .5,smoothstep(.53,1.43,footprint));
        float scratch=smoothstep(.886,.98,fract(x*73.3+z*.43))*smoothstep(.55,.85,grain)*(1.-smoothstep(.18,.8,fwidth(x)*73.3));
        float chip=smoothstep(.46,.72,grain*.42+.31*sin(z*(63.+uHanded*7.3)+uHanded*1.59+3.8*sin(x*6.-uHanded*2.))+.32*abs(x));
        // Snow shed from the boot breaks on the raised binding and slides
        // toward one edge. Each foot has its own clump and scuff pattern.
        vec2 scatter=vec2(1.85*x+uHanded*5.3,z*14.9+uHanded*3.1);
        float slush=.38*sin(scatter.y+1.52*sin(scatter.x))+.35*cos(scatter.x*2.47+scatter.y*3.3)
          +.25*sin(scatter.x*4.3-scatter.y*2.5);
        float load=mix(uDeckSnow.x,uDeckSnow.y,.5+.5*uHanded);
        float residue=slush*.83+.53*grain+.11*abs(x)+.51*(load-.36);
        float packedSnow=smoothstep(.54,.93,residue)*
          smoothstep(.19,.32,abs(z))*(1.-smoothstep(.56,.85,abs(z)));
        vec3 base=diffuseColor.rgb;
        vec3 art=mix(base,uInk[0],max(core*(1.-head*.77),band*.87));
        art=mix(art,uInk[1],max(mark*(1.-head),accent));
        diffuseColor.rgb=mix(base,art,top);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.387,.411),edge);
        diffuseColor.rgb+=vec3(.47,.52,.6)*top*(.13*scratch+.143*chip);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.79,.87),packedSnow*.86*top);
      `).replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(mix(roughnessFactor,.27,edge)+.09*grain+.13*chip,.86,top*packedSnow);
      `).replace("#include <metalnessmap_fragment>",`
        #include <metalnessmap_fragment>
        metalnessFactor=mix(metalnessFactor,.76,edge);`)}}class Uc{a=new U;b=new U;direction=new U;pole=new U;target=new U;delta=new U;toParent=new xt;linear=new cr;oldLower=new Gt;newLower=new Gt;change=new Gt;place(t,s,e,i,n,o,r,a=0){if(!t?.parent||s?.parent!==t||e?.parent!==s)return;const{a:l,b:c,direction:h,pole:u,target:d,delta:m,change:p,oldLower:f,newLower:g}=this;this.toParent.copy(t.parent.matrixWorld).invert().multiply(i.matrixWorld),m.set(n,o,r).applyMatrix3(this.linear.setFromMatrix4(this.toParent)),f.multiplyQuaternions(t.quaternion,s.quaternion),l.copy(s.position).applyQuaternion(t.quaternion),c.copy(e.position).applyQuaternion(f);const x=l.length(),w=c.length();if(h.addVectors(l,c).add(m),u.crossVectors(l,c),x<1e-6||w<1e-6||h.lengthSq()<1e-12||u.lengthSq()<1e-16)return;const v=L.clamp(h.length(),Math.abs(x-w)+1e-7,x+w-1e-7);h.normalize(),u.crossVectors(h,u).normalize(),a&&(m.set(1,0,Math.sign(a)*.36).applyMatrix3(this.linear),m.addScaledVector(h,-m.dot(h)).normalize(),u.lerp(m,.91*Math.abs(a)).normalize());const b=(x*x-w*w+v*v)/(2*v),S=Math.sqrt(Math.max(0,x*x-b*b));d.copy(h).multiplyScalar(b).addScaledVector(u,S),p.setFromUnitVectors(l.normalize(),m.copy(d).normalize()),t.quaternion.premultiply(p),h.multiplyScalar(v).sub(d).normalize(),g.setFromUnitVectors(c.normalize(),h).multiply(f),s.quaternion.copy(t.quaternion).invert().multiply(g),e.quaternion.premultiply(p.copy(g).invert().multiply(f))}}class Hc{elbow=0;shoulder=0;update(t,s,e){const i=Math.max(-.42,Math.min(.42,.5*(s-t)))*e;this.elbow=.3043*i;const n=.3951*(.232/.28)*i;this.shoulder=(n-.19*this.elbow)/.273}}function Zn(y,t,s){function e(i,n,o){if(s?.(n))return!0;let r=0;for(let a=0;a<3;a++){const l=y[3*n+a]-.5*(y[3*i+a]+y[3*o+a]);r+=l*l}return r>.00355**2}return function(n,o,r,a,l,c,h,u,d,m){function p(x,w,v){n?t.push(x,v,w):t.push(x,w,v)}const f=e(o,c,a),g=e(r,h,l);if(u!==void 0&&d!==void 0&&m!==void 0){const x=e(o,u,r),w=e(a,m,l);if(x||w||g||f||e(r,d,a)){x?(p(o,u,d),p(u,r,d)):p(o,r,d),g?(p(r,h,d),p(h,l,d)):p(r,l,d),w?(p(l,m,d),p(m,a,d)):p(l,a,d),f?(p(a,c,d),p(c,o,d)):p(a,o,d);return}}else if(g&&f){p(o,r,c),p(c,r,h),p(c,h,a),p(a,h,l);return}f?(p(o,r,c),p(c,r,a)):p(o,r,a),g?(p(a,r,h),p(a,h,l)):p(a,r,l)}}const Dt=L.smoothstep,Ks=L.lerp,{sin:zs,cos:$e,PI:on,abs:bi}=Math;function Oc(y){return new xt().set(1,0,0,-.0403*y,0,1,0,0,0,-.33,1,-.00682,0,0,0,1)}function Wc(y,t){const s=v=>{const b=y.bones.findIndex(S=>S.name.endsWith(v));if(b<0)throw Error("Missing trouser joint "+v);return b},e=s("Hips"),i=[],n=[],o=[],r=[],a=[],l=48,c=l/8,h=73,u=[],d=[],m=[],p=Zn(i,u,v=>Math.abs(i[3*v])<.014&&i[3*v+1]>.675&&i[3*v+1]<.79&&Math.abs(i[3*v+2])<.051),f=new Map,g=[.175,.147,.142,.148,.16,.171,.18];for(let v=7;v<=h;v++)g.push(.193+(.8-.193)*(v-7)/(h-7));for(let v=1;v<=16;v++)g.push(.8+v*.015);for(const v of[-1,1]){m.push([i.length/3,l,8,h-11,1]);const b=v<0?"Left":"Right",S=s(b+"Leg"),M=s(b+"UpLeg"),k=s(b+(t?"Foot":"HandPinky2")),P=[],A=[],z=[];for(const[T,R]of g.entries()){const C=R+(t?0:.052*(1-Dt(R,.19,.514))),B=T>h,D=B?c:0,E=l-D,F=[],I=t?0:1-Dt(C,.271,.505),_=Dt(C,.656,.8),N=Dt(C,.797,1.021),Y=(t?.228:.208)-N*(t?.061:.039),V=1-Dt(C,.214,.373),H=1-Dt(bi(C-.576),.01,.14),X=Math.min(.14,Math.max(-.14,C-.576)),W=.01*H*(1-.27*(X/.14)**2),K=Dt(C,.203,.263)*(1-Dt(C,.43,.561)),Z=Dt(C,.196,.322)*(1-Dt(C,.436,.54));for(let j=D;j<=E;j++){const O=Math.min(j,l-j),G=T===h?O<=c:B&&O===c,J=T*l+j%l;if(!B&&j===l){F[j]=F[0];continue}if(G&&v>0){F[j]=f.get(J);continue}const Q=(j/l-.25)*2*on,$=L.clamp((j-c)/(l-2*c),0,1)*on,tt=zs(Q),st=Dt(C,.275,.683),at=.1015+.003*st,nt=tt<0?.081+.009*st:(t?.112:.098)+.009*st-.005*H-.006*Z,it=(t?.112:.102)+.009*st+.006*V-.008*H-.004*Z,ot=.021-.044*st-W,rt=(.56+.73*V+.13*H)*(1-.76*K),dt=C+.018*zs(3*Q+v*1.13)+.012*$e(2*Q+v*C*8),lt=(.0049*zs(dt*66+v*2.41)+.0027*$e(dt*108-Q*2)+.0032*zs(Q*6-C*19+v*.37))*rt,mt=T<7?[-.024,-.019,-.012,.002,.004,-8e-4,.001][T]:0,ut=(t?.009:.004)*V,ft=.0025*$e(7*Q+v*2.9),yt=Dt(tt,.29,.81)*Dt(C,.595,.659)*(1-Dt(C,.74,.797)),Ct=.012*(Dt(C,.707,.741)*(1-Dt(C,.743,.773)))+.0034*$e(Q*9+.34*v),zt=C-.603-.044*tt+.026*$e(Q),Yt=Dt(tt,.05,.84)*(.006*(1-Dt(bi(zt+.021),.002,.041))-.005*(1-Dt(bi(zt-.009),.003,.028))),Kt=(.51-.28*H)*lt+mt+ut+ft+.53*Yt+yt*((t?.017:.011)+.78*Ct),se=1-Math.min(1,O/c),ae=G?0:zs($),re=.126+(t?.009:0)-.021*N,ke=v*Ks(Ks(at+tt*(nt+Kt),.1015+tt*(.103+Kt*.59),I),ae*(Y+.46*lt),_),Te=Ks(Ks(ot-(it+Kt)*$e(Q),.021-(.116+Kt*.61)*$e(Q),I),-.011-.004*N-(re+ae*lt*.46)*$e($)*(1-se),_),$t=C-.031*_*se+.005*zs(3*Q+dt*11+v)*(1-_)*Dt(C,.146,.205),Ut=Dt($t,.475,.677),Qt=Dt($t,.749,.962),Ee=_*(1-Dt(bi(ke),0,.113)),ze=Ks(Qt,1,Ee),Ie=t?0:1-Dt($t,.268,.504);F[j]=i.length/3,G&&f.set(J,F[j]),i.push(ke,$t,Te),n.push(j/l*.895,$t+.039*v*(1-_)),r.push(S,M,e,k),o.push((1-Ut)*(1-ze)*(1-Ie),Ut*(1-ze)*(1-Ie),ze,Ie)}const q=(j,O,G)=>{for(let J=D;J<E;J+=G){const Q=O[J],$=F[J],tt=O[J+G],st=F[J+G];v>0?j.push(Q,$,tt,tt,$,st):j.push(Q,tt,$,tt,st,$)}};if(T&&q(a,P,1),T===1||T===h||T===g.length-1||T%8===0||T>=64&&T<h&&T%2===0){T&&q(d,z,6);for(let j=D;j<=E;j++)z[j]=F[j]}if(T<=7||T%2===1||T>=h-2){if(T)for(let j=D;j<E;j+=2){const O=A[j],G=F[j],J=A[j+2],Q=F[j+2];P[j]===O?p(v<0,O,G,J,Q,A[j+1],F[j+1]):p(v<0,O,G,J,Q,A[j+1],F[j+1],P[j],P[j+1],P[j+2])}for(let j=D;j<=E;j++)A[j]=F[j]}for(let j=D;j<=E;j++)P[j]=F[j]}}const x=new St;x.setAttribute("position",new pt(i,3)),x.setAttribute("uv",new pt(n,2)),x.setAttribute("skinIndex",new ri(r,4)),x.setAttribute("skinWeight",new pt(o,4)),x.setIndex(a),x.computeVertexNormals();const w=new Int8Array(i.length/3).fill(-1,0,m[1][0]).fill(1,m[1][0]);return x.setAttribute("patternSide",new Pn(w,1)),x.userData.seamRuns=m,x.userData.chaseIndex=Uint16Array.from(u),x.userData.sunIndex=Uint16Array.from(d),x}function Gc(y,t,s,e,i){const n=Math.max(0,Math.min(6,y*6)),o=Math.min(5,Math.floor(n)),r=n-o,a=1-r;s.setXYZW(i,t[Math.max(0,o-2)],t[Math.max(0,o-1)],t[Math.min(4,o)],t[Math.min(4,o+1)]),e.setXYZW(i,a*a*a/6,(4-6*r*r+3*r*r*r)/6,(4-6*a*a+3*a*a*a)/6,r*r*r/6)}function jc(y,t,s,e,i){let n=-1,o=0;for(let l=0;l<4;l++){const c=e.getComponent(i,l);if(!c)continue;const h=s.getComponent(i,l);if(!(h===t[0]||h===t[4])){if(n!==-1&&n!==h)return;n=h,o+=c}}if(o>.999999||o>0&&y>=1/3&&y<2/3||(Gc(y,t,s,e,i),!o))return;const r=y<.5?0:3,a=y<.5?1:2;e.setComponent(i,a,e.getComponent(i,a)+e.getComponent(i,r));for(let l=0;l<4;l++)e.setComponent(i,l,e.getComponent(i,l)*(1-o));s.setComponent(i,r,n),e.setComponent(i,r,o)}function Vc(y,t,s,e,i,n,o,r){n.copy(y).applyQuaternion(e).sub(o.copy(y).applyQuaternion(s)).applyQuaternion(r.slerpQuaternions(s,e,.5).invert());const a=t<0?0:2,l=y.x?n.y:n.x,c=1/Math.max(.14,Math.hypot(l,n.z));i[a]=l*c,i[a+1]=n.z*c}function Yc(y){const{position:t,skinIndex:s,skinWeight:e}=y.attributes,i=new Int16Array(3*t.count),n=(o,r)=>{let a=0;for(let l=0;l<4;l++)s.getComponent(o,l)===r&&(a+=e.getComponent(o,l));return a};for(const[o,r,a,l,c]of y.userData.seamRuns??[])for(let h=o+a*r;h<o+l*r;h++){const u=t.getComponent(h+r,c)-t.getComponent(h-r,c);if(!(Math.abs(u)<.001))for(let d=0;d<3;d++){const m=s.getComponent(h,d);if(d>0&&m===s.getX(h)||d>1&&m===s.getY(h))continue;const p=(n(h+r,m)-n(h-r,m))/u;i[h*3+d]=Math.round(32767*L.clamp(p/16,-1,1))}}y.setAttribute("seamSlope",new hr(i,3,!0))}class Xc{strain=new Float32Array(64);station=new Float64Array(12);boots=[];spans=[];A=new xt;B=new xt;mid=new xt;qa=new Gt;qb=new Gt;q=new Gt;p=new U;d=new U;target=new U;incoming=new U;outgoing=new U;seam=new U;sa=new U;sb=new U;constructor(t,s){const e=n=>t.bones.findIndex(o=>o.name.endsWith(n)),i=new Set;for(const{geometry:n}of s){const o=n.attributes.skinIndex.array,r=n.attributes.skinWeight.array;for(let a=0;a<o.length;a++)r[a]>0&&i.add(o[a])}for(const n of[-1,1]){const o=n<0?"Left":"Right",r=e(o+"HandPinky2");i.has(r)&&this.boots.push({from:e(o+"Foot"),to:r,offset:Oc(n)})}for(const n of[-1,1])for(const o of[!1,!0]){const r=n<0?"Left":"Right",a=(o?["Middle3","Ring2","Ring3"]:["Index2","Index3","Middle2"]).map(f=>e(r+"Hand"+f));if(a.some(f=>f<0||i.has(f)))continue;const l=e(r+(o?"Arm":"Leg")),c=e(r+(o?"ForeArm":"UpLeg"));if(l<0||c<0)continue;const h=t.boneInverses[o?c:l].clone().invert(),u=new U().setFromMatrixPosition(h),d=o?new U(n,0,0):new U(0,1,0),m=o?.171:.196,p=[l,...a,c];for(const{geometry:f,material:g}of s){if(Array.isArray(g)||g.name!==(o?"Mat_JacketPrimary":"Mat_SnowPants"))continue;const{position:x,skinIndex:w,skinWeight:v}=f.attributes;for(let b=0;b<x.count;b++){if((o?x.getX(b):f.attributes.patternSide.getX(b))*n<=0)continue;const S=o?(x.getX(b)-u.x)*n:x.getY(b)-u.y;Math.abs(S)>=m||jc((S/m+1)*.5,p,w,v,b)}}this.spans.push({ids:p,centre:u,axis:d,r:m,sign:n})}for(const{geometry:n}of s)n.userData.seamRuns&&Yc(n)}fabricLengths(t,s,e,i,n,o,r){const a=e.x!==0,l=((a?0:2)+(n>0?1:0))*16,c=this.station,h=this.d,u=this.mid,d=this.seam,m=a?.077:.105,p=.5*i*Math.max(1e-6,r),f=a?d.y:d.x,g=d.z,x=a?1:n;for(let w=0;w<=4;w++){u.fromArray(o,t[w]*16);for(let v=0;v<4;v++){const b=v<2?m:-m,S=b*(v%2?-g*x:f),M=b*(v%2?f*x:g);h.set(a?0:S,a?S:0,M).add(s).addScaledVector(e,(w-2)*.5*i).applyMatrix4(u);const k=v*3;if(w){const P=h.x-c[k],A=h.y-c[k+1],z=h.z-c[k+2];this.strain[l+4*(w-1)+v]=L.clamp(1-Math.sqrt(P*P+A*A+z*z)/p,-.8,.86)}c[k]=h.x,c[k+1]=h.y,c[k+2]=h.z}}}update(t,s,e){const{A:i,B:n,qa:o,qb:r,q:a,p:l,d:c,sa:h,sb:u,target:d,mid:m,incoming:p,outgoing:f,seam:g}=this;for(const{from:x,to:w,offset:v}of this.boots)m.fromArray(t,x*16).multiply(v).toArray(t,w*16);for(const{ids:x,centre:w,axis:v,r:b,sign:S}of this.spans){i.fromArray(t,x[0]*16).decompose(l,o,h),n.fromArray(t,x[4]*16).decompose(l,r,u);const M=v.x?s:e;Vc(v,S,o,r,M,c,d,a);const k=S<0?0:2;g.set(v.x?0:M[k],v.x?M[k]:0,M[k+1]),p.copy(v).applyQuaternion(o),f.copy(v).applyQuaternion(r);const P=Math.acos(L.clamp(p.dot(f),-1,1)),A=L.clamp((P-1.18)*.55,0,.64),z=v.x?.073:.101;p.multiplyScalar(v.x?h.x:h.y),f.multiplyScalar(v.x?u.x:u.y),l.copy(w).applyMatrix4(i);for(let T=1;T<4;T++){const R=(T-2)*.5,C=L.smoothstep(P,1.12,1.65),B=.5+(.41+(v.x?.04:.125)*(1-C))*R,D=R*b,E=R*(1+.008*L.smoothstep(P,0,.68)),F=T===2?.38:.575;if(d.copy(l).addScaledVector(p,.5*b*(E-F)).addScaledVector(f,.5*b*(E+F)),a.slerpQuaternions(o,r,B),c.copy(h).lerp(u,B),m.makeRotationFromQuaternion(a).scale(c),A>0){const I=A*(1-R**4),_=m.elements;c.copy(g).applyMatrix4(m).multiplyScalar(I);for(let N=0;N<3;N++){const Y=g.getComponent(N);_[4*N]-=c.x*Y,_[4*N+1]-=c.y*Y,_[4*N+2]-=c.z*Y}d.addScaledVector(c,-z)}c.copy(w).addScaledVector(v,D).applyMatrix4(m),m.setPosition(d.sub(c)).toArray(t,x[T]*16)}this.fabricLengths(x,w,v,b,S,t,v.x?.5*(h.x+u.x):.5*(h.y+u.y))}}}const te=12,io=y=>Math.max(0,Math.min(1,y));class qc{pack={value:0};elbowPlane={value:new Float32Array([0,-1,0,-1])};kneePlane={value:new Float32Array([0,1,0,1])};knee={value:new Float32Array(2)};slip={value:new Float32Array(4)};slideRate=new Float32Array(4);offsets=new Float32Array(16*te);sleeves={value:this.offsets.subarray(0,8*te)};legs={value:this.offsets.subarray(8*te)};tabs={value:new Float32Array(4)};tabSpeed=new Float32Array(4);velocity=new Float32Array(16*te);rest=new Float32Array(16*te);force=new Float32Array(16*te);span=new Float32Array(16*te);compression=new Float32Array(16*te);phase=0;constructor(){for(let t=0;t<4;t++)for(let s=1;s<te-1;s++)for(let e=0;e<4;e++){const i=(t*te+s)*4+e,n=e*.92+s*.31+t;this.rest[i]=this.offsets[i]=.0028*Math.sin(s*1.92+n)+.0017*Math.cos(s*1.43-n*1.16)}}step(t,s,e,i,n,o,r,a=i,l){if(t=Math.min(.05,Math.max(0,t)),!t)return;const c=1-Math.exp(-16*t),h=1-Math.exp(-24*t),u=1-Math.exp(-11*t);this.knee.value[0]+=(i-this.knee.value[0])*c,this.knee.value[1]+=(a-this.knee.value[1])*c;const d=Math.ceil(t*180),m=t/d,p=this.offsets,f=this.velocity;this.phase+=t*(4+n*9);for(let g=0;g<4;g++){const x=this.tabs.value,w=g<2?-1:1,v=io(n),b=g%2===0?-.27*o+w*.24*r+v*(.35*Math.sin(this.phase*1.32+w)+w*.14+.16*Math.sin(this.phase*.65)):v*(.41+.34*Math.cos(this.phase*1.79+.97*w))+.39*r;for(let S=0;S<d;S++){this.tabSpeed[g]+=m*((b-x[g])*(w<0?208:151)-8.3*this.tabSpeed[g]);const M=x[g]+m*this.tabSpeed[g];x[g]=Math.min(.87,Math.max(g%2?0:-.68,M)),(M<(g%2?0:-.68)||M>.87)&&(this.tabSpeed[g]=0)}}for(let g=0;g<4;g++){const x=g<2,w=g%2?1:-1,v=x?g?e:s:this.knee.value[g-2]+.1*o*w+.24*r,b=io((v-.14)*.79),S=x?.031:.043,M=g*te*4,k=this.phase*(x?1:.79)+g*1.93,P=this.slip.value,A=(x?.033:.052)*b+w*.008*o+.013*r;for(let T=0;T<d;T++){const R=(A-P[g])*(x?118:92);this.slideRate[g]+=m*(R-(x?13.3:11.4)*this.slideRate[g]);const C=P[g]+m*this.slideRate[g];P[g]=Math.max(-.018,Math.min(.068,C)),(C<-.018||C>.068)&&(this.slideRate[g]=0)}const z=io(n)*(2.41+.85*Math.sin(this.phase*1.6+g));for(let T=0;T<4;T++){const R=T===1?w:T===3?-w:0,C=T===0?1:T===2?-.21:.52+o*R*.13;for(let E=0;E<te-1;E++){const F=M+E*4+T,I=Math.max(0,Math.min(3,((E+.5)/(te-1)-(x?.5:.675))*(x?4.2:4.8)+1.5)),_=Math.min(2,Math.floor(I)),N=g*16+_*4+T,V=(l?l[N]+(l[N+4]-l[N])*(I-_):0)-this.compression[F];this.compression[F]+=V*(V>0?h:u);const H=this.compression[F],X=l?.064*b*C+.61*H:.152*b*C;this.span[F]=S*Math.max(.73,Math.min(1.12,.967-X));const W=Math.sin(E*1.44+.68*T+g*.93+this.phase*.37);this.force[F]=V*(T%2?75:35)*W+Math.max(0,H)*W*7.4}const B=k+T*1.57,D=z*Math.cos(B)+R*o*1.28;for(let E=1;E<te-1;E++){const F=M+E*4+T,I=z*(1.47*Math.sin(B-1.13*E)+.63*Math.cos(B*.72+1.39*E));this.force[F]+=D+I+this.rest[F]*(428+z*127)}}for(let T=0;T<d;T++){for(let R=0;R<4;R++){let C=0;for(let B=0;B<te-1;B++){const D=M+B*4,E=D+R,F=this.span[E],I=p[E+4]-p[E],_=I*(1-S/Math.sqrt(F*F+I*I))*5870;if(B){const N=p[E-4]+p[E+4]-2*p[E],Y=p[D+(R+1)%4]+p[D+(R+3)%4]-2*p[E],V=_-C+N*158+Y*103+this.force[E]-428*p[E];f[E]+=(V-21*f[E])*m}C=_}}for(let R=M+4;R<M+(te-1)*4;R++){const C=p[R]+m*f[R];p[R]=Math.max(-.008,Math.min(x?.017:.021,C)),p[R]!==Math.fround(C)&&(f[R]=0)}}}}}const Mi=12,oo=(y,t)=>Math.min(t,Math.max(-t,y));class Zc{offsets={value:new Float32Array(Mi*2)};speed=new Float32Array(Mi*2);force=new Float32Array(Mi*2);phase=0;previous=0;step(t,s,e,i,n,o,r){t=Math.min(.05,Math.max(0,t));const a=Math.max(1,Math.ceil(t*120)),l=t/a,c=r?.8:-.08;this.phase+=t*(1.9+s*6.1);const h=oo((e-this.previous)/Math.max(t,.004),3.2);this.previous=e;for(let m=0;m<Mi;m++){const p=Math.PI*m/6,f=Math.sin(p),g=-Math.cos(p),w=.19+Math.max(0,g*Math.cos(c)+f*Math.sin(c))*.81,v=this.phase-.63*p+.52*i,b=s*(.52+.57*s)*(Math.sin(1.71*v-p)+.65*Math.cos(2.43*v+3*p)),S=oo(n,.9)+.6*o,M=m===0?.23:1;this.force[m*2]=M*(w*(s*2.1+b*6.9)-f*h*1.35+g*S*2.1+i*f),this.force[m*2+1]=M*(w*(b*7.6+s*1.7)+3.7*S+f*(e*4.7+h*1.43))}const u=this.offsets.value,d=this.speed;for(let m=0;m<a;m++){for(let p=0;p<u.length;p++){const f=(p+u.length-2)%u.length,g=(p+2)%u.length;d[p]+=(this.force[p]-u[p]*(p<2?330:158)-d[p]*10+(u[f]+u[g]-2*u[p])*92)*l}for(let p=0;p<u.length;p++){const f=u[p]+d[p]*l,g=p%2?oo(f,.054):Math.max(-.009,Math.min(.041,f));u[p]=g,f!==g&&(d[p]*=.2)}}}}class Kc{parts=[];reduced=!1;wide=!1;fittings=new Set;prepare(t,s,e){s.traverse(n=>{!(n instanceof et)||Array.isArray(n.material)||["GoggleStrap","GoggleFoam","ShoulderWebbing"].includes(n.material.name)&&this.fittings.add(n.material)});const i=(n,o,r)=>{const a=n.userData.sunIndex,l=new Uint16Array(o+r.length+(a?.length??0));l.set(n.index.array),l.set(r,o),a&&(l.set(a,o+r.length),n.userData.sunRange={start:o+r.length,count:a.length},delete n.userData.sunIndex),n.setIndex(new wt(l,1)),n.setDrawRange(0,o),this.parts.push({geo:n,full:o,compact:r.length})};if(s.traverse(n=>{if(!(n instanceof us))return;const o=n.geometry;o.index&&o.userData.chaseIndex&&(i(o,o.index.count,o.userData.chaseIndex),delete o.userData.chaseIndex)}),!(!e||e.byteLength<1024||e.byteLength%2))try{const n=JSON.parse(new TextDecoder().decode(new Uint8Array(e,0,1024)));let o=1024;const r=new Map;for(const[a,[l,c,h]]of Object.entries(n)){const u=t.getObjectByName(a)?.geometry;if(!u?.index||u.attributes.position.count!==c||!h||h%3)return;let d=2166136261;for(const p of u.index.array)d=Math.imul(d^p,16777619);if(d!==l)return;const m=new Uint16Array(e,o,h);if(m.some(p=>p>=c))return;o+=h*2,r.set(u,{full:u.index.count,compact:m})}if(o!==e.byteLength)return;s.traverse(a=>{if(!(a instanceof et))return;const l=a.geometry,c=r.get(l);!c||!l.index||(r.delete(l),i(l,c.full,c.compact))})}catch{}}mobileShadows(t,s){const e=new Map(this.parts.map(i=>[i.geo,i]));t.traverse(i=>{if(!(i instanceof et))return;const n=e.get(i.geometry);if(!n)return;const{geo:o,full:r,compact:a}=n,l=o.userData.sunRange;let c=0,h=0;i.onBeforeShadow=()=>{c=o.drawRange.start,h=o.drawRange.count;const u=(s.camera.right-s.camera.left)/s.mapSize.x;l&&u>=.16?o.setDrawRange(l.start,l.count):c===0&&u>=.0074&&o.setDrawRange(r,a)},i.onAfterShadow=()=>o.setDrawRange(c,h)})}update(t,s,e){const i=Math.max(.01,e.distanceTo(t.position)-1.15),n=.0037*.5*s*t.projectionMatrix.elements[5]/i,o=n<(this.reduced?.96:.78),r=n<(this.wide?.066:.046);if(!(r===this.wide&&o===this.reduced)){if(r!==this.wide){for(const a of this.fittings)a.visible=!r;this.wide=r}this.reduced=o,this.draw(o)}}shadowMode(t){this.reduced||this.draw(t)}draw(t){for(const{geo:s,full:e,compact:i}of this.parts){const n=s.userData.sunRange;this.wide&&n?s.setDrawRange(n.start,n.count):s.setDrawRange(t?e:0,t?i:e)}}}class nn{rails=[];world=new U;add(t){const s=t.geometry.attributes.position,e=new Map;for(let o=0;o<s.count;o++){const r=s.getY(o),a=s.getX(o),l=s.getZ(o);if(r>.044)continue;const c=Math.round(l*1e4)*2+(a>0?1:0),h=e.get(c);(!h||r<h.y||h.y===r&&Math.abs(a)>Math.abs(h.x))&&e.set(c,new U(a,r,l))}const i=new Float32Array(e.size*3);let n=0;for(const o of e.values())o.toArray(i,n),n+=3;this.rails.push({part:t,points:i})}clearance(t){let s=1/0;const e=this.world;for(const{part:i,points:n}of this.rails){i.updateWorldMatrix(!0,!1);for(let o=0;o<n.length;o+=3)e.fromArray(n,o).applyMatrix4(i.matrixWorld),s=Math.min(s,e.y-t.getHeight(e.x,e.z))}return s}}function $c(y,t,s,e,i,n){const o=i*i+n*n;if(o<.04)return 0;const r=.066*.066+.82*.82/o,a=Math.sqrt(r),l=i*a,c=n*a;return(y.getHeight(t+l,s+c)+y.getHeight(t-l,s-c)-2*e)/r}function Qc(y,t){const s=y>0?.54:Math.max(.015,.82*(t-.048)),e=.067*y;return e*s/Math.sqrt(s*s+e*e)}function Jc(y,t,s,e,i){const n=Math.cos(e),o=Math.sin(e),r=.626,a=.197,l=n*a,c=-o*a,h=o*r,u=n*r,d=y.getHeight(t-l-h,s-c-u),m=y.getHeight(t+l-h,s+c-u),p=y.getHeight(t-l+h,s-c+u),f=y.getHeight(t+l+h,s+c+u),g=(d+p-m-f)/4/a,x=(d+m-p-f)/4/r;return i.set(n*g+o*x,1,-o*g+n*x).normalize()}const Ot=(y,t,s)=>L.smoothstep(y,t,s),th=Math.PI*2;function eh(y,t){const s=y.attributes.position,e=t.attributes.position,i=t.attributes._tail,n=new Uint8Array(s.count),o=new U,r=new U,a=new ur,l=new Map,c=1/.054,h=(p,f,g)=>p+64*(f+64*g);for(let p=0;p<s.count;p++){if(s.getY(p)<1.027||Math.abs(s.getX(p))>.264)continue;const f=h(Math.floor(s.getX(p)*c),Math.floor(s.getY(p)*c),Math.floor(s.getZ(p)*c));let g=l.get(f);g||l.set(f,g=[]),g.push(p)}const u=t.index,d=new U,m=new U;for(let p=0;p<(u?.count??e.count);p+=3){const f=u?u.getX(p):p,g=u?u.getX(p+1):p+1,x=u?u.getX(p+2):p+2;if(!(i&&i.getX(f)+i.getX(g)+i.getX(x)>0)){a.setFromAttributeAndIndices(e,f,g,x),d.copy(a.a).min(a.b).min(a.c).multiplyScalar(c).floor().addScalar(-1),m.copy(a.a).max(a.b).max(a.c).multiplyScalar(c).floor().addScalar(1);for(let w=d.z;w<=m.z;w++)for(let v=d.y;v<=m.y;v++)for(let b=d.x;b<=m.x;b++){const S=l.get(h(b,v,w));if(S)for(const M of S){o.fromBufferAttribute(s,M);const k=a.closestPointToPoint(o,r).distanceToSquared(o);if(k>.054*.054)continue;const P=(1-Ot(k,35e-5,.002916))/(1+2150*k);n[M]=Math.max(n[M],Math.round(255*P))}}}}y.setAttribute("webbingShade",new dr(n,1,!0))}function sh(y,t){const s=p=>{const f=y.bones.findIndex(g=>g.name.endsWith(p));if(f<0)throw Error("Missing jacket joint "+p);return f},e=[s("Hips"),s("Spine"),s("Spine1"),s("Spine2")],i=p=>p<1.165?[e[0],e[1],Ot(p,.997,1.165)]:p<1.285?[e[1],e[2],Ot(p,1.165,1.285)]:[e[2],e[3],Ot(p,1.285,1.405)];class n{xyz=[];uv=[];index=[];joints=[];weights=[];compact=[];distant=[];runs=[];cut=Zn(this.xyz,this.compact,f=>f<305);seams=[];loft(f,g,x,w,v=!1,b=!1){const S=this.xyz.length/3;if(this===o){const M=b?7:5;for(let k=b?0:1;k<g-1;k+=6)for(let P=0;P<f;P+=M){const A=S+k*(f+1)+P,z=S+Math.min(g-1,k+6)*(f+1)+P;v?this.distant.push(A,A+M,z,z,A+M,z+M):this.distant.push(A,z,A+M,z,z+M,A+M)}}b&&this.runs.push([S,f+1,22,g-4,0]);for(let M=0;M<g;M++)for(let k=0;k<=f;k++){const P=x(M,th*(k%f)/f),[A,z,T]=w(M,P);this.xyz.push(...P),this.uv.push(k/f,M/(g-1)),this.joints.push(A,z,0,0),this.weights.push(1-T,T,0,0);const R=f+1,C=S+M*R+k;if(k===f&&this.seams.push([C-f,C]),!(M===0||k===0)&&(v?this.index.push(C-1-R,C-R,C-1,C-1,C-R,C):this.index.push(C-1-R,C-1,C-R,C-1,C,C-R),k%2===0&&(!b||M<=3||M%2===1))){const B=b&&M>3,D=C-2,E=D-R*(B?2:1);B?this.cut(v,E,D,E+2,D+2,E+1,D+1,D-R,D+1-R,D+2-R):this.cut(v,E,D,E+2,D+2,E+1,D+1)}}}mesh(){const f=new St;f.setAttribute("position",new pt(this.xyz,3)),f.setAttribute("uv",new pt(this.uv,2)),f.setAttribute("skinIndex",new ri(this.joints,4)),f.setAttribute("skinWeight",new pt(this.weights,4)),f.setIndex(this.index),f.computeVertexNormals();const g=f.attributes.normal,x=new U,w=x.clone();for(const[v,b]of this.seams){x.fromBufferAttribute(g,v).add(w.fromBufferAttribute(g,b)).normalize();for(const S of[v,b])g.setXYZ(S,x.x,x.y,x.z)}if(this===o){const v=this.seams[1][0];for(let b=v;b<2*v;b++)x.fromBufferAttribute(g,b).lerp(w.fromBufferAttribute(g,b+v),.34).normalize(),g.setXYZ(b,x.x,x.y,x.z);f.userData.seamRuns=this.runs,f.userData.chaseIndex=Uint16Array.from(this.compact),f.userData.sunIndex=Uint16Array.from(this.distant)}return f}}const o=new n,r=new n,a=new n,l=t?.882:.908,c=t?1.044:1,h=(p,f,g=0)=>{const x=Math.exp(-(((p-1.23)/.156)**2)),w=Ot(p,1.41,1.56),v=Ot(p,1.498,1.584),b=1-Ot(p,l,l+.046),S=1-Ot(p,l,.99),M=Math.pow(Math.abs(Math.sin(f)),2),P=(Math.sin(p*51+Math.sin(3*f+.5)*2.7)*.007+Math.sin(p*81-3.1*Math.cos(f*2))*.003+Math.sin(f*11-4*p)*.0035)*(.29+.71*x+.54*M)+.004*Math.cos(19*f+p*4)*b,A=Math.max(0,Math.cos(f)),z=Math.pow(A,58),T=g+P*(1-.94*z)+.004*z-.014*b,R=Math.max(0,-Math.cos(f)),C=(.231-.029*x-.111*v+.014*w)*c+T-.012*S,B=(.184-.022*x-.05*w+.008*v)*c+T-(.011+.027*R)*S;return[C*Math.sin(f),p+S*(.009*Math.sin(4*f+.32)+.016*Math.cos(f)),.023+.027*w-B*Math.cos(f)-.021*A*w]},u=[l+.005,l,l+.009,l+.021];for(let p=0;p<32;p++)u.push(l+.033+(1.56-l-.033)*p/31);u.push(1.573,1.578,1.563);const d=(p,f)=>i(f[1]);o.loft(60,u.length,(p,f)=>h(u[p],f,p===0?-.01:p===u.length-1?-.022:0),d),a.loft(36,12,(p,f)=>{const g=p/11,x=.5-.5*Math.cos(f),w=.029*Math.sin(g*Math.PI);return[(.126+w+.015*x)*Math.sin(f),1.492+g*(.072+.06*x)+.008*Math.sin(3*f-g),.041-(.152+w+.015*x)*Math.cos(f)]},d);for(const p of[-1,1]){const f=p<0?"Left":"Right",g=s(f+"Arm"),x=s(f+"ForeArm"),w=s(f+"Hand"),v=(M,k)=>{const P=Math.abs(k[0]);return P<.32?[e[3],g,Ot(P,.132,.275)]:P<.56?[g,x,Ot(P,.355,.522)]:[x,w,Ot(P,.638,.715)]},b=(M,k,P=0)=>{const A=Ot(M,.236,.655),z=Math.exp(-(((M-.463)/.088)**2)),T=Ot(M,.517,.61),R=Ot(M,.608,.665),C=(.38+z+.61*T)*(1-.84*R),B=4*Math.sin(k+.53)*z+p*.48,D=.5-.5*Math.sin(k),E=Math.sin(k*3+p*1.6)*.021+Math.cos(k*2+M*24)*.011,F=(M+E)*119+p*2+Math.sin(2*k+M*26),I=(.0031*Math.sin(M*79+B)+.0014*Math.sin(M*139+Math.cos(k*4)*2)+.0028*Math.cos(k*6+M*25)+.0044*D*Math.sin(F))*C,_=R*.0038*(Math.sin(k*7+p*3)+.61*Math.cos(k*3)),N=c*(.098-.022*A-.019*R)+P+I*(.35-.306*z)+_;return[(M+_*.68)*p,1.478+N*Math.cos(k)-.014*(1-R),.058+N*.985*Math.sin(k)]};o.loft(56,80,(M,k)=>M<3?b(.098+.011*M,k,[-.089,-.048,-.022][M]):b(.131+(M-3)*(.528/76),k),v,p>0,!0);const S=[[.621,.006],[.631,.007],[.643,.006],[.654,.005],[.663,.004],[.667,.001],[.667,-.006],[.659,-.01],[.655,-.014],[.673,-.013],[.686,-.016],[.696,-.022],[.696,-.048],[.691,-.052]];a.loft(28,S.length,(M,k)=>{const[P,A]=S[M];return b(P,k,A+.001*Math.sin(9*k)*Ot(M,6,10))},v,p>0),r.loft(32,4,(M,k)=>b(.637+M*.0027+.003*Math.sin(2*k+p),k,.0101),v,p>0)}r.loft(8,u.length-2,(p,f)=>{const g=h(u[p+1],0,.003);return[.0065*Math.sin(f),g[1],g[2]-.003*Math.cos(f)]},d);function m(p){const f=p.clone(),g=f.attributes.position,x=new Uint16Array(g.count*4),w=new Float32Array(g.count*4),v=y.boneInverses[e[3]].clone().invert().multiply(new xt().makeTranslation(0,-9,-13.4)).multiply(new xt().makeRotationY(Math.PI)).scale(new U(98,98,98));f.applyMatrix4(v),f.hasAttribute("_tail")||f.setAttribute("_tail",new wt(new Float32Array(g.count),1));for(let b=0;b<g.count;b++){const S=g.getX(b),M=g.getY(b),k=g.getZ(b),[P,A,z]=i(M);x[b*4]=P,x[b*4+1]=A,w[b*4]=1-z,w[b*4+1]=z;const T=(1-Ot(k,-.094,-.025))*Ot(M,1.238,1.293)*(1-Ot(M,1.409,1.502)),R=Math.max(1-Ot(M,1.264,1.39),T);if(!R)continue;const C=Math.atan2(S*.797,.023-k),[B,,D]=h(M,C,.01-.004*T),E=Math.hypot(S,k-.023),F=Math.hypot(B,D-.023),I=Math.max(-.002,Math.min(.018,(.22-.117*T)*(E-F))),_=1+R*((F+I)/Math.max(.001,E)-1);g.setXYZ(b,S*_,M,.023+(k-.023)*_)}return f.setAttribute("skinIndex",new ri(x,4)),f.setAttribute("skinWeight",new pt(w,4)),f.computeVertexNormals(),f.computeBoundingSphere(),f}return{fitHarness:m,Mat_JacketPrimary:o.mesh(),Mat_JacketSecondary:a.mesh(),Mat_JacketAccent:r.mesh()}}const ih=["ProSkiHelmet","WinterNeckGaiter","GoggleStrap","GoggleFoam","GoggleLens"];function oh(y,t,s){for(const i of ih){const o=y.getObjectByName(i).geometry,r=o.attributes.position,a=new Uint16Array(r.count*4),l=new Float32Array(r.count*4),c=t.getObjectByName(i),h=s.getObjectByName(i),u=f=>{const g=c.skeleton.bones.findIndex(x=>x.name.endsWith(f));if(g<0||!h.skeleton.bones[g]?.name.endsWith(f))throw new Error("Unexpected rider skeleton");return g},d=u("Head"),m=u("Neck"),p=u("Spine2");for(let f=0;f<r.count;f++){const g=r.getY(f),x=i==="WinterNeckGaiter"?L.smoothstep(g,1.52,1.605):1,w=i==="WinterNeckGaiter"?1-L.smoothstep(g,1.47,1.545):0;a[f*4]=d,a[f*4+1]=m,a[f*4+2]=p,l[f*4]=x,l[f*4+1]=(1-x)*(1-w),l[f*4+2]=(1-x)*w}o.setAttribute("skinIndex",new wt(a,4)),o.setAttribute("skinWeight",new wt(l,4));for(const f of[c,h])if(f.geometry=o,i!=="ProSkiHelmet"&&i!=="GoggleLens"){const g=new ht({vertexColors:!0,roughness:.82});g.name=i,f.material=g}}for(const i of[t,s]){let n;const o=[],r=[];if(i.traverse(h=>{if(!(h instanceof us))return;const u=h.material.name;if(u==="Mat_JacketAccent"&&h.parent?.name==="ChunkySnowBoots"){const d=h.material.clone();d.name="BootLacing",h.material=d}else if(u==="Mat_FaceSkin"){const d=y.getObjectByName("AlpineCheek").geometry,m=h.skeleton.bones.findIndex(x=>x.name.endsWith("Head"));if(m<0)throw Error("Missing head joint");const p=d.attributes.position.count,f=new Uint16Array(p*4),g=new Float32Array(p*4);for(let x=0;x<p;x++)f[x*4]=m,g[x*4]=1;d.setAttribute("skinIndex",new ri(f,4)),d.setAttribute("skinWeight",new pt(g,4)),h.geometry=d,h.material=new ht({vertexColors:!0,roughness:.65}),h.material.name="Mat_FaceSkin"}else h.name.includes("EarPad")||u==="Mat_JacketAccent"&&(h.parent?.name==="BaggySnowCargoPants"||h.parent?.name.includes("SnowMitten"))?r.push(h):h.parent?.name==="LooseSnowParka"&&u.startsWith("Mat_Jacket")?(n??=sh(h.skeleton,i===s),h.geometry=n[u],o.push(h)):u==="Mat_SnowPants"&&(h.geometry=Wc(h.skeleton,i===s))}),!n)throw Error("Missing rider parka");const a=o[0],l=y.getObjectByName("ShoulderHarness"),c=new us(n.fitHarness(l.geometry),new ht({vertexColors:!0,roughness:.84}));eh(n.Mat_JacketPrimary,c.geometry),c.name="ShoulderHarness",c.material.name="ShoulderWebbing",c.bind(a.skeleton,a.bindMatrix),a.parent.add(c),r.forEach(h=>h.removeFromParent())}const e=t.getObjectByName("FaceAndGloves");for(const i of e?.children.slice()??[])i.material?.name==="Mat_BootsGloves"&&i.removeFromParent();return t.getObjectByName("ChunkySnowBoots")?.removeFromParent(),s.traverse(i=>{if(!(i instanceof us)||!i.name.includes("SnowMitten")||i.material.name!=="Mat_BootsGloves")return;i.geometry.computeBoundingBox();const n=i.geometry.boundingBox.max.x<0,r=y.getObjectByName(n?"GloveL":"GloveR").geometry,a=n?"LeftHand":"RightHand",l=i.skeleton.bones.findIndex(p=>p.name.endsWith(a)),c=["Index1","Middle1","Ring1","Pinky1"].map(p=>i.skeleton.bones.findIndex(f=>f.name.endsWith(a+p)));if(l<0)return;const h=r.attributes.position.count,u=r.attributes._digit,d=new Uint16Array(h*4),m=new Float32Array(h*4);for(let p=0;p<h;p++){const f=Math.abs(r.attributes.position.getX(p)),g=r.attributes.position.getZ(p),x=u?u.getX(p)-1:L.clamp(Math.round((g-.014)/.025),0,3),w=c[x]??-1,v=w<0?0:L.smoothstep(f,.746-.001*x,.779-.002*x)*(u?1:L.smoothstep(g,-.002,.011));d[p*4]=l,d[p*4+1]=w<0?l:w,m[p*4]=1-v,m[p*4+1]=v}r.setAttribute("skinIndex",new wt(d,4)),r.setAttribute("skinWeight",new wt(m,4)),i.geometry=r,i.material=new ht({vertexColors:!0,roughness:.68}),i.material.name="WinterMitten"}),y.getObjectByName("pack_main")}function no(y){const t=y.name.startsWith("GloveGrip");if(y.name==="PackPrimary"||y.name==="Webbing"){y.roughness=y.name==="Webbing"?.67:.57,y.customProgramCacheKey=()=>"woven-pack",y.onBeforeCompile=s=>{Ci(s),s.vertexShader=`varying vec3 vPod;
`+s.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
 vPod=position;`),s.fragmentShader=`varying vec3 vPod;
`+s.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        vec2 fabric=vec2(vPod.x+.62*vPod.z,vPod.y)*192.;
        float aa=1.-smoothstep(.21,.75,max(fwidth(fabric.x),fwidth(fabric.y)));
        vec2 cord=smoothstep(vec2(.31),vec2(.48),abs(fract(fabric)-.5));
        float grid=aa*(max(cord.x,cord.y)-.25);
        float rim=1.-clamp(dot(normalize(vViewPosition),normalize(vNormal)),0.,1.);
        float fibre=.75+.25*sin(dot(vPod,vec3(81.,142.,37.)));
        diffuseColor.rgb=diffuseColor.rgb*(1.12+.23*grid)
          +vec3(.017,.021,.028)*fibre*(.37+1.68*rim*rim);
      `).replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        roughnessFactor+=.19*grid+.07*fibre;
      `)};return}!t&&y.name!=="BootShell"||(y.roughness=t?.78:.41,y.envMapIntensity=t?.25:.53,y.customProgramCacheKey=()=>t?"palm-grain":"boot-cam",y.onBeforeCompile=s=>{Ci(s),s.vertexShader=`varying vec3 vGear;
`+s.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
 vGear=position;`),s.fragmentShader=`varying vec3 vGear;
`+s.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        float gearFade=1.-smoothstep(.7,3.75,length(vViewPosition));
        vec3 cell=fract(floor(vGear*442.)*.1031);
        cell+=dot(cell,cell.yzx+31.32);
        float grain=fract((cell.x+cell.y)*cell.z);
        diffuseColor.rgb*=1.+(grain-.5)*gearFade*${t?".34":".13"};
        float alloy=smoothstep(.084,.20,diffuseColor.g)*step(diffuseColor.r,diffuseColor.b);
        ${t?"":`
          float clump=.25*sin(vGear.z*74.+sin(vGear.x*102.)*1.7)+.22*cos(vGear.x*123.-vGear.y*73.);
          float kicked=(1.-smoothstep(.018,.061,vGear.y))*
            smoothstep(.32,.84,grain*.54+clump);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.67,.79),.43*kicked*gearFade);
        `}`).replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        roughnessFactor+=.13*(grain-.5)*gearFade-.16*alloy;`).replace("#include <metalnessmap_fragment>",`
        #include <metalnessmap_fragment>
        metalnessFactor+=.62*alloy;`)})}function an(y){return y==="WinterMitten"?"mitt":y==="Mat_FaceSkin"?"skin":y==="Mat_HelmetShell"?"helmet":y==="ShoulderWebbing"?"webbing":y==="GoggleStrap"?"tape":y.includes("GoggleLens")?"mirror":y==="WinterNeckGaiter"?"knit":y.includes("JacketPrimary")?"shell":y.includes("JacketAccent")||y.includes("JacketSecondary")?"trim":y.includes("SnowPants")?"pants":""}const rn=`
  float waistDart(vec3 p,vec4 motion,vec4 bend) {
    float belt=smoothstep(.942,1.013,p.y)*(1.-smoothstep(1.073,1.232,p.y));
    if(belt<=0.)return 0.;
    float load=smoothstep(.07,1.41,bend.x);
    // A clamped linear vent changes slope abruptly at the side seam.
    float side=sin(clamp(p.x*6.3,-1.57,1.57));
    float flank=side*side;
    float turn=clamp(motion.z*side,-.95,.95);
    float fold=p.y-1.052+.041*(load-.36)-.024*turn+.028*flank+.017*side;
    float vent=motion.y*(.011*sin(7.2*motion.x+3.8*side)+.006*cos(3.9*motion.x-6.4*side));
    float offset=fold+vent*flank+.017*motion.w;
    vec4 d=vec4(offset+.074-.029*side,offset+.034,offset-.006+.057*flank,offset-.088-.037*side);
    d*=mix(vec4(29.,42.,32.,31.),vec4(24.,32.,24.,28.),flank);
    float ridges=dot(exp(-d*d),vec4(.015,-.016,.019,-.009));
    float slack=(.59+.58*load+.35*turn)*(1.-.32*flank*flank);
    return belt*ridges*slack*(.34+.77*smoothstep(.008,.129,abs(p.x)))*(1.-.59*smoothstep(.05,.15,p.z));
  }
`;function nh(y,t,s,e,i,n,o,r){if(!t)return;if(t!=="mirror"&&Ci(y),t==="mitt"){const c=`varying vec3 vGlove;
`;y.vertexShader=c+y.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
 vGlove=position-vec3(0.,1.47,.052);`),y.fragmentShader=c+y.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      vec2 cut=vec2(abs(vGlove.x)+.63*vGlove.y,vGlove.z-.41*vGlove.y);
      float aa=1.-smoothstep(.0012,.005,length(fwidth(cut)));
      float hide=smoothstep(.006,.065,diffuseColor.r-diffuseColor.b);
      float grain=fract(sin(dot(floor(cut*655.),vec2(74.412,54.172)))*1449.17)-.5;
      float weave=sin(1332.*cut.x)*cos(1408.*cut.y);
      diffuseColor.rgb*=1.+aa*mix(.104*weave,.51*grain,hide);
      diffuseColor.rgb+=vec3(.016,.018,.023)*(1.-hide)*pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.);
      `).replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        roughnessFactor+=.16-.29*hide+.18*aa*grain;`);return}if(t==="skin"||t==="helmet"||t==="tape"||t==="webbing"){t==="webbing"&&(y.uniforms.uTabs=o.tabs,y.uniforms.uLoad=s,y.uniforms.uArmMotion=n,y.uniforms.uBend=e,y.vertexShader=rn+`attribute float _tail; uniform vec4 uLoad,uArmMotion,uTabs,uBend;
`+y.vertexShader.replace("#include <begin_vertex>",`
          #include <begin_vertex>
          float frontStrap=(1.-smoothstep(-.082,.016,position.z))*smoothstep(1.08,1.17,position.y)
            *(1.-smoothstep(1.46,1.55,position.y));
          transformed.xz+=normalize(position.xz+vec2(0.,-.023))*waistDart(position,uLoad,uBend);
          float chestWeb=1.-smoothstep(.025,.14,abs(position.x));
          float lift=mix(uArmMotion.z,uArmMotion.w,smoothstep(-.125,.125,position.x));
          float motion=sin(10.41*uLoad.x+position.x*5.1+uLoad.z)*.54+
            sin(7.33*uLoad.x-position.y*4.1)*.46;
          float slack=frontStrap*(.19+.62*uLoad.y+.19*abs(lift));
          transformed.y+=slack*(.022*lift+.009*motion+chestWeb*(.014*motion-.018*uLoad.w));
          transformed.z-=slack*(.002+.004*abs(lift)+.004*chestWeb*(1.+motion));
          transformed.x+=frontStrap*.0052*uLoad.z;
          if(_tail>0.){
            vec2 swing=position.x<0.?uTabs.xy:uTabs.zw;
            float reach=_tail*(position.x<0.?.0735:.101);
            float azimuth=swing.x*(.68+.32*_tail);
            float liftAngle=swing.y*(.62+.38*_tail);
            transformed+=reach*vec3(sin(azimuth)*cos(liftAngle),
              1.-cos(liftAngle)*cos(azimuth),-sin(liftAngle));
          }
        `)),y.uniforms.uFinish={value:ms()};const c=`varying vec3 vRestHead;
`;y.vertexShader=c+y.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
 vRestHead=position-vec3(0.,1.702,.009);`),y.fragmentShader=c+`uniform sampler2D uFinish;
`+y.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        vec2 p=vRestHead.xy+vec2(.74,-.46)*vRestHead.z;
        float fade=1.-smoothstep(1.65,5.65,length(vViewPosition));
        vec3 grain=texture2D(uFinish,p*24.1).rgb-.5;
        vec3 wear=texture2D(uFinish,p*vec2(1.88,4.21)+.28).rgb-.5;
        ${t==="helmet"?`
          float pad=1.-smoothstep(-.035,-.016,vRestHead.y);
          float marks=smoothstep(.34,.47,wear.r+.2*grain.g)*fade;
          diffuseColor.rgb*=1.+fade*(grain.r*.23+.12*wear.r)+.28*marks;
          diffuseColor.rgb+=pad*vec3(.004,.005,.007)*(1.+grain.g*.78);
        `:t==="skin"?`
          float flush=smoothstep(-.107,-.063,vRestHead.y);
          diffuseColor.rgb*=vec3(1.06,.984,.97)+vec3(.037,-.04,-.047)*flush;
          float blush=(1.-smoothstep(.014,.032,abs(vRestHead.x)))*smoothstep(-.099,-.083,vRestHead.y);
          diffuseColor.rgb*=1.+(.114*grain.r+.178*wear.g)*fade;
          diffuseColor.rgb+=vec3(.056,.012,.008)*blush*(.84+.42*wear.r);
        `:`
          float rib=cos(p.y*2540.)*(1.-smoothstep(.0005,.0023,fwidth(p.y)));
          diffuseColor.rgb*=1.+fade*(.33*grain.g+.16*wear.r+.14*rib);
        `}`).replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.19*grain.g*fade+.11*wear.g${t==="helmet"?"+pad*.47+.14*marks":""},.29,.94);`).replace("#include <normal_fragment_maps>",`
        #include <normal_fragment_maps>
        normal=normalize(normal+grain*fade*${t==="skin"?".044":t==="helmet"?"(.041+.091*pad)":".13"});`),t==="helmet"&&(y.fragmentShader=y.fragmentShader.replace("#include <lights_physical_fragment>",`
      #include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat*=1.-.97*pad;
      #endif`));return}if(t==="mirror"){y.uniforms.uWinter={value:_i()},y.uniforms.uVisorDEM=Ft.uTlHeight,y.uniforms.uVisorBounds=Ft.uTlBounds;const c=`varying vec4 vVisor; varying vec2 vMirror;
`;y.vertexShader=c+`
      uniform highp sampler2D uVisorDEM;
      uniform vec4 uVisorBounds;
      vec3 visorPoint(vec2 uv) {
        ivec2 end=textureSize(uVisorDEM,0)-1;
        vec2 cell=clamp(uv,0.,.99999)*vec2(end);
        ivec2 p=ivec2(cell);
        vec2 f=fract(cell);
        float a=texelFetch(uVisorDEM,p,0).r;
        float b=texelFetch(uVisorDEM,p+ivec2(1,0),0).r;
        float c=texelFetch(uVisorDEM,p+ivec2(0,1),0).r;
        float d=texelFetch(uVisorDEM,p+ivec2(1),0).r;
        vec2 rows=mix(vec2(a,c),vec2(b,d),f.x);
        return vec3(mix(rows.x,rows.y,f.y),
          vec2(mix(a-b,c-d,f.y),rows.x-rows.y)*vec2(end)/uVisorBounds.zw);
      }
    `+y.vertexShader.replace("#include <project_vertex>",`
      #include <project_vertex>
      vec3 origin = (modelMatrix*vec4(transformed,1.)).xyz;
      vec3 ray = inverseTransformDirection(reflect(normalize(mvPosition.xyz),normalize(transformedNormal)),viewMatrix);
      float lensY=(position.y-1.683)*10.;
      ray.y=clamp(ray.y*.99+lensY*.39+.042,-.99,.99);
      vec2 dir = normalize(ray.xz+vec2(.0001));
      float slope=ray.y/max(length(ray.xz),.08);
      float summit=-.54,r=2.8,hit=0.,lastR=0.,gap=1.65;
      vec2 grade=vec2(0.);
      for (int i=0;i<17;i++) {
        vec2 uv = (origin.xz+dir*r-uVisorBounds.xy)/uVisorBounds.zw;
        if (any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.))))break;
        vec3 land=visorPoint(uv);
        float incline=(land.x-origin.y)/r;
        summit=max(summit,incline);
        float nextGap=(slope-incline)*r;
        if(nextGap<0. && hit==0.){
          hit=mix(lastR,r,gap/max(.001,gap-nextGap));
          grade=land.yz;
        }
        gap=nextGap;
        lastR=r;
        r*=1.59;
      }
      // Inverse distance interpolates smoothly at the horizon.
      vVisor=vec4(lensY,summit,hit>0.?1./max(.72,hit):.00028,position.x*9.);
      vMirror=grade;
    `);const h=r?`
      uniform sampler2D uVisorView;
      uniform sampler2D uVisorTracks;
      uniform sampler2D uVisorPowder;
      uniform mat4 uVisorRay;
      uniform float uVisorWeight;
    `:"";r&&Object.assign(y.uniforms,r.uniforms),y.fragmentShader=h+Ni+c+y.fragmentShader.replace("#include <opaque_fragment>",`
      vec3 viewRay = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
      // A second, steeper curvature in the vertical plane produces a toric reflection.
      viewRay.y = clamp(viewRay.y*.99 + vVisor.x*.39 + .042, -.99,.99);
      vec2 dir = normalize(viewRay.xz+vec2(.0001));
      float slope = viewRay.y/max(length(viewRay.xz),.08);
      float horizon = slope-vVisor.y;
      vec3 sky = winterRadiance(vec3(dir.x,winterSkyY(viewRay.y),dir.y));
      float hit=1./max(.00028,vVisor.z);
      vec2 sampleUv = (vTlWorldPos.xz+dir*hit-uTlBounds.xy)/uTlBounds.zw;
      float lit = texture2D(uTlSunVis,sampleUv).r;
      float facingSlope=dot(vMirror.xy,dir);
      float catchLight=clamp(.94+dot(vMirror.xy,vec2(.43,.76))-.23*abs(facingSlope),.45,1.13);
      float aerial=smoothstep(95.,1380.,hit);
      vec3 snow = mix(vec3(.124,.18,.282),vec3(.52,.62,.74),lit*catchLight);
      snow=mix(snow,vec3(.189,.256,.327),.48*aerial);
      // Use ambient sky above the local horizon. The field below it
      // follows this run, with haze and shadows at the first intersection.
      ${r?`
        // The shoulder and crossing marks share the piste's coordinates.
        // Resolve the imprint in world space before the coating changes hue.
        vec2 foot=vTlWorldPos.xz+dir*hit;
        vec2 track=mat2(.882,.471,-.471,.882)*foot;
        float line=texture2D(uVisorTracks,track*.024).g-.502;
        vec3 rough=texture2D(uVisorPowder,track*.245+vec2(.046,.12)).rgb-.5;
        float grain=rough.b*.47+dot(rough.rg,vec2(.61,-.45));
        snow*=1.+(1.-smoothstep(19.,110.,hit))*clamp(line*1.45+grain,-.37,.26);
      `:""}
      vec3 land=mix(snow,snow*vec3(.29,.34,.42),smoothstep(-.17,.01,horizon));
      float feather=.005+min(.046,fwidth(horizon));
      vec3 field=mix(land,sky*1.43,smoothstep(-feather,feather,horizon));
      ${r?`
        if(uVisorWeight>0.){
          vec4 clip=uVisorRay*vec4(viewRay,0.);
          vec2 uv=clip.xy/max(.0001,clip.w);
          float border=1.-smoothstep(.73,.992,max(abs(uv.x),abs(uv.y)));
          vec4 realView=texture2D(uVisorView,uv*.5+.5);
          field=mix(field,realView.rgb+field*(1.-realView.a),border*uVisorWeight);
        }
      `:""}
      float mu=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float rim=(1.-mu)*(1.-mu);
      // Two interfering rays of the coating, sampled at three wavelengths.
      // Keep the selected lens colour as the base absorption spectrum.
      float film=335.+33.*vVisor.x+18.*vVisor.w*vVisor.w;
      float opticalPath=2.*film*sqrt(1.46*1.46-1.+mu*mu);
      vec3 fringe=.5+.5*cos(opticalPath*vec3(.00990,.01152,.01351)+.39);
      float facing=smoothstep(-.45,.77,viewRay.y);
      vec3 tint=diffuseColor.rgb;
      vec3 coat=tint*mix(.47,1.61,facing)*(.54+.76*fringe)+vec3(.014,.008,.013);
      coat+=vec3(.03,.021,.084)*(1.-smoothstep(-.54,.09,vVisor.x));
      coat=mix(coat,vec3(.074,.099,.24),rim*.59+smoothstep(.4,.98,viewRay.y)*.46);
      float exposure=clamp(.203+dot(outgoingLight,vec3(.28,.49,.23))*.67,.084,1.84);
      outgoingLight=(coat*(.027+2.64*field.g)+(.048+rim*.24)*field)*exposure
        +min(outgoingLight,vec3(2.))*.017+rim*vec3(.074,.081,.129)*exposure;
      #include <opaque_fragment>`);return}y.uniforms.uFlex=e;const a=`varying vec3 vTailor; uniform vec4 uFlex;
`;if(y.vertexShader=a+y.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
 vTailor = position;`),t==="shell"||t==="pants"){const c=t==="pants"?"jy":"jx";y.vertexShader=`attribute vec3 seamSlope;
`+y.vertexShader.replace("#include <skinnormal_vertex>",ds.skinnormal_vertex.replace("objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;",`
        vec3 jx=skinMatrix[0].xyz,jy=skinMatrix[1].xyz,jz=skinMatrix[2].xyz;
        vec3 rotated=mat3(skinMatrix)*objectNormal;
        if(dot(seamSlope,seamSlope)>.000001){
          vec4 v=vec4(position,1.);
          vec3 d=(boneMatW*v).xyz;
          ${c}+=16.*(seamSlope.x*((boneMatX*v).xyz-d)
                        +seamSlope.y*((boneMatY*v).xyz-d)
                        +seamSlope.z*((boneMatZ*v).xyz-d));
          vec3 slope=cross(jy,jz)*objectNormal.x+cross(jz,jx)*objectNormal.y+cross(jx,jy)*objectNormal.z;
          float blend=smoothstep(.002,.065,length(seamSlope))*.87;
          vec3 unitSlope=slope*inversesqrt(max(.0000001,dot(slope,slope)));
          rotated=mix(rotated,unitSlope*length(rotated),blend);
        }
        objectNormal=rotated;`))}if((t==="shell"||t==="trim"||t==="pants")&&(y.uniforms.uFolds=t==="pants"?o.legs:o.sleeves,y.uniforms.uSlip=o.slip,y.vertexShader=`
      uniform vec4 uFolds[24];
      uniform vec4 uSlip;
      // Roots pinch towards the seam while the two outward rolls
      // separate on the flanks. Include hysteresis of the gathered panel.
      float gusset(float h,float flank,float give,float lag){
        float fold=h+.46*lag+.022*flank;
        vec2 root=vec2(fold+.043-.025*flank,fold-.038+.036*flank);
        vec4 k=vec4(root.x+.029,root.x-.005,root.y+.004,root.y-.023);
        k*=vec4(43.,68.,55.,38.);
        vec4 curve=exp(-k*k);
        return dot(curve,vec4(.013,-.009,-.008,.015))*give;
      }
      float drapeRing(float coordinate,int start,vec2 bend){
        float t=clamp(coordinate*11.,0.,11.);
        int j=min(int(t),10);
        float x=t-float(j),y=1.-x;
        // A cubic B-spline along the sleeve, then a smooth partition
        // around it. There is no preferred seam at the UV wrap.
        vec4 row=(uFolds[start+max(0,j-1)]*(y*y*y)
                 +uFolds[start+j]*(4.-6.*x*x+3.*x*x*x)
                 +uFolds[start+j+1]*(4.-6.*y*y+3.*y*y*y)
                 +uFolds[start+min(11,j+2)]*(x*x*x))/6.;
        vec4 facing=max(vec4(bend,-bend),vec4(0.));
        return dot(row,facing*facing)*smoothstep(0.,.8,min(t,11.-t));
      }
    `+y.vertexShader),(t==="shell"||t==="pants")&&(y.vertexShader=`varying vec4 vGather;
`+y.vertexShader,y.fragmentShader=`
      varying vec4 vGather;
      float fineGather(float bias){
        // The narrow pinches migrate in opposite directions as the
        // joint closes. The broader rolls already move the silhouette.
        float h=vGather.x+.016*bias;
        float drag=vGather.w;
        float s=vGather.y;
        vec2 d=vec2(h+.047-.031*s*s+drag*(.7+.48*s),
                    h-.062+.023*s-.016*s*s-drag*(.9-.63*s));
        vec4 z=vec4(d.x,d.x-.014,d.y,d.y+.019)*vec4(91.,73.,82.,69.);
        float pleat=dot(exp(-z*z),vec4(-.0052,.0041,-.0046,.0061));
        return pleat*vGather.z*(1.-smoothstep(.009,.027,fwidth(h)));
      }
    `+y.fragmentShader),t==="shell"||t==="trim"){y.uniforms.uParka=s,y.uniforms.uHemOffsets=i,y.uniforms.uShin=o.knee,y.uniforms.uSleeves=n,y.uniforms.uElbowPlane=o.elbowPlane,y.uniforms.uPack=o.pack,y.fragmentShader=`varying vec3 vDrape;
`+y.fragmentShader;const c=ds.normal_fragment_maps.replace("vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;",`vec2 shellUv=vNormalMapUv;
       float flexZone=smoothstep(.29,.43,arm)*(1.-smoothstep(.47,.63,arm));
       shellUv+=vDrape.xy*vec2(.38,1.);
       shellUv.y+=.056*flexZone*bend*clamp((vTailor.z-.05)*10.,-1.,1.);
       shellUv.x+=.014*sin(vTailor.y*28.+vTailor.z*13.)*(.5+flexZone);
       vec3 roll=texture2D(normalMap,shellUv).rgb;
       vec2 tilt=(roll.xy*2.-1.)*(.94-.27*flexZone+.14*crease);
       vec3 mapN=vec3(tilt,sqrt(max(.12,1.-dot(tilt,tilt))));
       float fine=fineGather(dot(roll.rg,vec2(.62,-.57)));
       float height=vDrape.x+fine;
       diffuseColor.rgb*=(.46+.54*roll.b)*clamp(1.+height*(13.+10.*flexZone)+fine*55.,.49,1.22);
       vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
       vec3 tx=cross(dy,normal),ty=cross(normal,dx);
       float det=dot(dx,tx);
       vec3 shift=(tx*dFdx(height)+ty*dFdy(height))*sign(det)/max(abs(det),.00000005);
       mapN.xy-=vec2(dot(tbn[0],shift),dot(tbn[1],shift))*(.88/(1.+.87*dot(shift,shift)));`);t==="shell"&&(y.fragmentShader=y.fragmentShader.replace("#include <normal_fragment_maps>",c)),y.vertexShader=rn+(t==="shell"?"attribute float webbingShade;":"")+`uniform float uPack; uniform vec4 uParka, uSleeves, uElbowPlane; uniform vec2 uHemOffsets[12], uShin; varying vec3 vDrape;
`+y.vertexShader.replace("vTailor = position;",`vTailor = position;
      float hem = 1.-smoothstep(.925,1.113,position.y);
      float arm = smoothstep(.275,.44,abs(position.x)) * (1.-smoothstep(.55,.637,abs(position.x)));
      float fold = sin(position.y*53.+position.x*18.+uParka.x*6.)*.5+
                   sin(position.z*33.+position.x*53.-uParka.x*9.)*.37;
      float breeze = mix(.27,1.,uParka.y);
      float flex = smoothstep(.05,1.26,uFlex.x);
      float backPanel = smoothstep(-.06,.13,position.z);
      vec2 motion=vec2(0.);
      if(hem>.0){
        float sector=fract(atan(position.x*.8,.023-position.z)*.15915494+1.)*12.;
        int k=int(floor(sector))%12;
        // The continuous hem passes between the moving control points.
        // Keep both its height and tangent continuous at every strap.
        float u=fract(sector),v=1.-u;
        motion=(uHemOffsets[(k+11)%12]*(v*v*v)
               +uHemOffsets[k]*(4.-6.*u*u+3.*u*u*u)
               +uHemOffsets[(k+1)%12]*(4.-6.*v*v+3.*v*v*v)
               +uHemOffsets[(k+2)%12]*(u*u*u))/6.;
      }
      float give = hem * (.003+.004*flex+motion.x*(1.-.36*backPanel));
      transformed.xz += normalize(position.xz+vec2(.001)) * give;
      transformed.y -= hem*backPanel*(.037+.029*flex+.031*uFlex.y);
      float elbow = position.x<0.?uFlex.z:uFlex.w;
      float stress = arm*smoothstep(.39,1.26,elbow);
      float opening = sin(position.y*29.+position.z*14.+position.x*72.+elbow*9.);
      transformed.x += sign(position.x)*(.0025*stress*opening+.0021*arm*fold*breeze);
      float air = sin(position.x*48.+position.y*32.-position.z*13.+uParka.x*10.);
      // Both faces of the rolled hem move together. The seam normals
      // turn through 180 degrees over the first 9 mm and cannot serve
      // as wind directions for that fold.
      vec3 clothAxis=mix(normal,normalize(vec3(position.x,.00001,position.z-.023)),hem);
      transformed += clothAxis*((hem*.006+arm*.0017)*fold*breeze+stress*.0015*opening+
        .0027*air*(arm+hem)*breeze);
      transformed.x += hem*clamp(uParka.z,-2.,2.)*.007;
      transformed.y += hem*(.012*uParka.w+.006*breeze*sin(uParka.x*9.+position.x*5.));
      // Creases fan from the inside elbow, while the free hem alternately
      // stretches and bunches as weight transfers over the downhill edge.
      vec2 radial=normalize(position.yz-vec2(1.464,.058)+.00001);
      vec2 plane=position.x<0.?uElbowPlane.xy:uElbowPlane.zw;
      float inside=dot(radial,plane);
      float inner=smoothstep(-.94,1.,inside);
      float seam=dot(radial,vec2(-plane.y,plane.x));
      // The inside of a joint shortens the most. Pull the insulation
      // away from the hinge and let the folds spread out on its flanks.
      float compression=arm*stress*smoothstep(.23,.98,inside);
      float ease=.93-.68*compression;
      float sleeveLoad=stress*(1.-smoothstep(.53,.624,abs(position.x)))*(.34+.82*inner);
      float belt=hem*smoothstep(.023,.114,abs(position.x))*(1.-.56*backPanel)*smoothstep(.924,.99,position.y);
      float wave=sin(uParka.x*6.4+position.x*6.)*.7+sin(uParka.x*3.21-position.z*7.)*.3;
      float drag=clamp(uParka.z,-1.7,1.7)*sin(clamp(19.*position.x,-1.57,1.57));
      float buckle=sin(position.y*66.+position.z*21.+position.x*11.+flex*5.3+drag+wave);
      float band=abs(position.x)-.445;
      vec2 lag=position.x<0.?uSleeves.xz:uSleeves.yw;
      // An elbow of radius ~85 mm draws about 17 mm off the inner
      // panel when it closes by .2 rad. A delayed part of that length
      // is stored on the forearm and released after the pole stroke.
      float gathered=smoothstep(.66,1.345,lag.x);
      float draw=clamp(elbow-1.025,-.46,.47);
      float takeUp=dot(vec3(draw,clamp(lag.x-1.025,-.46,.47),lag.y),vec3(.053,.032,.012));
      float travel=clamp(lag.x-elbow,-.34,.34)*.052+lag.y*.022;
      float bias=.042*seam*sign(position.x)-.013*inside;
      float drift=.62*wave+.38*sin(uParka.x*8.2+seam+sign(position.x)*1.7);
      float slip=position.x<0.?uSlip.x:uSlip.y;
      float registerX=band+bias+.55*travel+.016*breeze*drift+.67*(slip-.021)
        +takeUp*(.58+.64*inner+.31*seam);
      float pleat=drapeRing((registerX+.186+.04*(elbow-1.))/.36,
        position.x<0.?0:12,vec2(inside,seam));
      // Compression shortens the inner seam. Give the compressed
      // insulation room on the two flanks of the joint. The pressed
      // outer panel pulls smooth as the forearm comes up.
      float depth=.16+1.04*gathered;
      float transfer=takeUp*(.91-.56*seam*sign(position.x));
      vec3 offsets=vec3(registerX+.069-.021*gathered,
                         registerX-.083+.019*gathered-transfer,
                         registerX+.039-.023*gathered)*vec3(47.,36.,57.);
      float puff=dot(exp(-offsets*offsets),vec3(.017,.012,-.014))*depth*(.31+.69*inner);
      float windward=sin(33.*band+1.46*seam-8.1*uParka.x+wave);
      // Limit peaks on the compressed side before they kink the
      // silhouette. The elbow pocket draws cloth up from the cuff.
      float pocket=pleat*1.26+puff+.0068*windward*breeze+.006*lag.y*seam;
      float billow=belt*.008*buckle+ease*arm*pocket;
      float pleating=gusset(band+.021*seam-.014*inside+.011*breeze*drift-transfer,
        seam*sign(position.x),(.18+.93*gathered)*arm*(.29+.71*inner),slip-.015);
      billow+=ease*pleating-.011*compression;
      billow*=inversesqrt(1.+1310.*billow*billow);
      transformed.x+=sign(position.x)*arm*(.63*travel+.01*(gathered-.5)+.24*takeUp)*inner*ease;
      transformed.y-=arm*(.008+.008*lag.y)*(1.-inner);
      vec3 outward=mix(clothAxis,vec3(0.,radial),arm);
      transformed+=outward*billow;
      transformed.y+=hem*motion.y+belt*(.009*breeze*wave+.005*drag+.004*buckle);
      // The rear panel hangs over the hips. Under load it gathers at the
      // side vents instead of following the lower spine out like a cone.
      transformed.z+=hem*backPanel*(.012*wave-.029-.022*flex+.011*drag);
      float frontHip=hem*(1.-backPanel)*smoothstep(.009,.071,abs(position.x));
      transformed.y+=hem*(1.-backPanel)*flex*.039+frontHip*(.008+.015*flex);
      transformed.z-=frontHip*(.009+.013*flex);
      ${t==="shell"?`
        vGather=vec4(registerX+.017*seam+.012*(gathered-.5),seam*sign(position.x),
          arm*(.62+.64*inner)*(.16+1.34*gathered),.71*transfer-.026*lag.y);
      `:""}
      float dart=waistDart(position,uParka,uFlex);
      transformed.xz+=normalize(position.xz+vec2(0.,-.023))*dart;
      if(hem>0.){
        // Fit over the thigh caps in hip space. The front gathers on
        // flexion while the rear can still drop behind the seat. Use
        // the rest angle so the two layers turn around the same edge.
        vec2 edge=vec2(position.x,position.z-.023);
        float rear=smoothstep(-.17,.71,normalize(edge*vec2(.79,1.)).y);
        float side=smoothstep(.123,.211,abs(position.x));
        transformed.xz+=normalize(edge)*hem*(.009+.015*side);
        transformed.z+=hem*rear*.013;
        float rise=position.y-(.908-.026*uFlex.y);
        float support=.791+(.134+.023*uFlex.y)*(1.-rear)+.017*side+.46*rise
          +.31*(transformed.y-position.y+.033*rear);
        // Lift the corresponding front panel as the thigh comes up.
        // Only the alpine stance has both knees under the front zip.
        float knee=mix(uShin.x,uShin.y,smoothstep(-.081,.081,position.x));
        float thigh=(1.-uFlex.y)*(1.-rear)*smoothstep(.89,1.28,knee);
        support+=thigh*(.032+.010*smoothstep(1.44,1.93,knee));
        float gap=support-transformed.y;
        float contact=max(.030-abs(gap),0.);
        transformed.y+=max(0.,gap)+contact*contact/.120;
      }
      vDrape=vec3(dart+billow+.0015*stress*opening+.47*hem*motion.x,
        belt*(.073*flex+.048*wave+.037*drag)+sleeveLoad*(.045*elbow+.024*wave)+arm*(puff*1.54+travel),
        ${t==="shell"?"uPack*webbingShade":"0."});
      `)}if(t==="trim")return;t==="pants"&&(y.uniforms.uParka=s,y.uniforms.uShin=o.knee,y.uniforms.uKneePlane=o.kneePlane,y.fragmentShader=`varying float vKneeFold;
`+y.fragmentShader.replace("#include <normal_fragment_maps>",ds.normal_fragment_maps.replace("vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;",`
       vec2 drift=vec2(vGather.w*.59,vKneeFold*.51+vGather.w*1.12)*vGather.z;
       vec3 cloth=texture2D(normalMap,vNormalMapUv+drift).rgb;
       vec2 tilt=cloth.xy*2.-1.;
       vec3 mapN=vec3(tilt,sqrt(max(.15,1.-dot(tilt,tilt))));
       float fine=fineGather(dot(cloth.rg,vec2(.56,-.75)));
       float height=vKneeFold+fine;
       diffuseColor.rgb*=(.57+.43*cloth.b)*clamp(1.+height*23.+fine*39.,.44,1.53);
       // The leg surface moves before skinning. Follow its deformed slope
       // in view space while retaining the much finer weave normal map.
       vec3 along=cross(dFdy(-vViewPosition),normal),across=cross(normal,dFdx(-vViewPosition));
       float det=dot(dFdx(-vViewPosition),along);
       vec3 shift=(along*dFdx(height)+across*dFdy(height))*sign(det)/max(abs(det),.00000005);
       mapN.xy-=vec2(dot(tbn[0],shift),dot(tbn[1],shift))*(1.58/(1.+.91*dot(shift,shift)));
      `)),y.vertexShader=`attribute float patternSide; varying float vKneeFold; uniform vec2 uShin; uniform vec4 uParka,uKneePlane;
`+y.vertexShader.replace("vTailor = position;",`
      vTailor = position;
      float knee = 1.-smoothstep(.039,.181,abs(position.y-.575));
      float side=patternSide;
      float load = clamp(.37+uParka.z*side*.24+uParka.w*.7,.04,1.);
      float shin=clamp(side<0.?uShin.x:uShin.y,.0,1.86);
      float flex=smoothstep(.36,1.76,shin);
      vec2 crease=side<0.?uKneePlane.xy:uKneePlane.zw;
      // The compression fan follows the measured shin to thigh bend.
      // At the front the pant stretches over the kneecap. At the back
      // the same cloth has to fit in the space behind the bent knee.
      vec2 radial=position.xz-vec2(.103*side,-.023);
      float along=dot(crease,radial);
      float span=dot(vec2(-crease.y,crease.x),radial)*side;
      float cap=1.-smoothstep(-.094,.034,along);
      float foldSide=1.-smoothstep(.016,.12,abs(along));
      float rise=position.y-.576;
      float hinge=rise+.29*span+.009*side+.038*(load-.36)+.031*(shin-.82);
      float dart=abs(hinge+.011*flex)+.32*along-.041-.029*flex;
      float fan=.006*(1.-smoothstep(.001,.052,abs(dart-.03)))
               -.004*(1.-smoothstep(.001,.036,abs(dart+.006)));
      float drift=.57*sin(uParka.x*5.3+side)+.43*sin(uParka.x*8.4-.64*side);
      float calf=smoothstep(.17,.265,position.y)*(1.-smoothstep(.33,.482,position.y));
      float tuck=.58*smoothstep(.21,1.34,uFlex.x)+.42*flex;
      float seam=rise+.18*along+.22*span+.007*drift*uParka.y
        +.049*(shin-.79)+.012*uParka.z*side;
      vec2 sector=vec2(along,span)/max(.03,length(radial));
      float gather=drapeRing((seam+.318+.027*drift*uParka.y)/.471,side<0.?0:12,sector);
      float hollow=1.-smoothstep(.014,.073,abs(hinge));
      float slip=side<0.?uSlip.z:uSlip.w;
      // The top of the boot holds the lower edge. Release a diagonal
      // tuck as the shin extends, pulling one corner of the hem higher
      // than the other. Stop the two ends short of the inside seam.
      float flank=sector.y;
      float pull=.084*(flex-.52)+1.16*(slip-.034)+.022*uParka.z*side;
      float wind=.018*drift*uParka.y;
      float reach=position.y-.333-pull+wind+.054*flank-.021*sector.x;
      float split=position.y-.296+.57*pull-.063*flank+.019*sector.x;
      vec4 lip=vec4(reach+.019,reach-.011,split-.027,split+.014)*vec4(32.,51.,38.,43.);
      vec4 ridges=exp(-lip*lip);
      float outer=dot(ridges.xy,vec2(.016,-.010))*(.76+.58*flex-.27*sector.x);
      float inner=dot(ridges.zw,vec2(.012,-.008))*(.65-.46*flank+.15*load);
      float rush=.77*drift+.23*sin(seam*29.+1.8*side+uParka.x*5.1);
      float creaseLift=outer+inner+wind*.18;
      float volume=knee*((.42+.68*flex)*fan*(.43+.57*foldSide)
        -.011*hollow*flex*smoothstep(.015,.08,along)+.0035*foldSide*flex)
        +calf*creaseLift+gather*(1.31-.98*cap);
      float loose=smoothstep(-.85,.07,sector.x)*(1.-.78*smoothstep(.42,.99,sector.x));
      float gatherHeight=rise+.22*along+.024*side*flank+.016*drift*uParka.y
        +.044*(flex-.56)*flank+.017*load;
      float wrap=gusset(gatherHeight+slip-.034,flank,
        knee*loose*(.34+.82*flex+.27*load),slip-.031);
      // The reverse of the knee is packed against the calf. Ease the
      // flanks forwards to avoid a sharp wedge behind the hinge.
      float pinch=knee*smoothstep(.08,.92,sector.x)*flex;
      // The back of a loaded joint has little longitudinal room.
      // Preserve the valley while moving displaced volume to the flanks.
      float heel=smoothstep(.38,.93,sector.x)*knee*flex;
      float backFold=1.-smoothstep(.012,.121,abs(rise));
      // Compression feeds a diagonal fold out of the hollow behind
      // the knee. Its tip moves from the calf to the side of the thigh
      // while the upper panel takes up the slack from the anchored boot.
      float release=slip-.035;
      // The transverse pocket crease is pulled up on the loaded leg
      // before the cloth caught above the boot has time to slide.
      float bias=.019*(load-.36)+.018*(shin-.91)-.51*release;
      float splay=rise+.51*span+.019*side+.097*(flex-.61)-1.34*release+bias;
      float ridge=.062-.039*flex+.027*flank;
      vec4 rolls=vec4(splay+ridge,splay+ridge-.024,
         rise-.36*span-.072+1.39*release-bias,rise-.36*span-.047+1.39*release-bias);
      rolls*=vec4(35.,55.,41.,62.);
      float pleat=dot(exp(-rolls*rolls),vec4(.015,-.011,.011,-.008));
      volume+=knee*pleat*(.37+1.04*flex)*(.18+.81*foldSide)*(.55+.66*abs(flank));
      volume=(volume+wrap)*(1.-.52*heel)-.011*pinch*backFold;
      // A hard boot resists the inside shin pressing back through
      // the cuff. The softer snowboard boot can gather more material.
      // Along the tongue the shell resists the diagonal pleat as
      // well as radial expansion. Keep the lateral fabric free.
      float shell=calf*(1.-uFlex.y)*(1.-smoothstep(.36,.455,position.y));
      float tongue=(1.-smoothstep(-.099,-.027,position.z))*(1.-uFlex.y)*
        (1.-smoothstep(.371,.471,position.y));
      volume*=(1.-.47*shell)*(1.-.86*tongue)*inversesqrt(1.+895.*volume*volume);
      vKneeFold=volume;
      vGather=vec4(gatherHeight+slip-.031+.027*flank,flank,
        knee*(.36+.89*loose)*(.24+1.33*flex+.42*load),
        .054*(flex-.47)+.024*(load-.36)-.48*release);
      transformed.x+=calf*(uParka.z*.004+uParka.y*.004*drift);
      transformed.y+=knee*((.004*rush*(1.-.85*heel)-.006*load)*(1.-cap)-loose*(slip-.026)*.58)
        +calf*(.009*rush*uParka.y+.013*tuck+.14*pull*flank)*(1.-.74*tongue)-.021*knee*(tuck-.5)*(1.-cap);
      vec3 away=vec3(radial.x,0.,radial.y)/max(.046,length(radial));
      transformed+=mix(normal,away,max(knee,calf))*volume;
      transformed.xz-=crease*cap*knee*(.002+.012*flex);
    `));const l=t==="shell"?`
      float arm = abs(vTailor.x);
      float sleeve = smoothstep(.28,.35,arm);
      float front = 1.-smoothstep(-.068,-.035,vTailor.z);
      // A raglan seam curves from the neck around the shoulder.
      float join=vTailor.y-1.505+.68*arm+.194*vTailor.z;
      float width=max(.0018,fwidth(join));
      float topPanel = smoothstep(-width,width,join)*(1.-smoothstep(.28,.42,arm));
      float taped=(1.-smoothstep(.001,width+.002,abs(join)))*(1.-smoothstep(.25,.29,arm));
      // Snow supplies a wide, neutral fill to the shaded side of the
      // weave. Dye absorption remains strongest under direct light.
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.29,.59,.12))),.076);
      diffuseColor.rgb *= (1.-topPanel*.13-taped*.25)*(1.-vDrape.z*.58);
      float folds = .5*sin(uvCloth.y*128.+sin(uvCloth.x*39.)*1.8)+.5*cos(uvCloth.x*106.+uvCloth.y*57.);
      float bend = vTailor.x<0.?uFlex.z:uFlex.w;
      float wrinkle = sin(vTailor.y*29.+vTailor.z*14.+vTailor.x*72.+bend*9.);
      float crease = smoothstep(.32,.49,arm)*(1.-smoothstep(.55,.68,arm));
      diffuseColor.rgb *= 1.+.065*folds*max(fade,.31) + crease*wrinkle*.057;
      float stitching=abs(arm-.412+.16*vTailor.z+.002*sin(vTailor.y*49.));
      diffuseColor.rgb *= .98-.18*(1.-smoothstep(.001,.003,stitching));
      float underarm=abs(vTailor.z-.032+.22*(arm-.4));
      float hemStitch=1.-smoothstep(.001,.0036,abs(vTailor.y-(.928-.026*uFlex.y)));
      float seamAO=1.-smoothstep(.001,.006,underarm);
      float gap=abs(arm-.592+.078*(vTailor.y-1.43));
      diffuseColor.rgb*=1.-.24*seamAO*sleeve-.11*hemStitch*(1.-sleeve);
      diffuseColor.rgb*=1.-.39*sleeve*(1.-smoothstep(.001,.004,gap));
      float collarAO = smoothstep(1.29,1.51,vTailor.y)*(1.-smoothstep(.084,.165,arm));
      diffuseColor.rgb *= 1.-.38*collarAO;
      float band = abs(arm-.334+.038*(vTailor.y-1.48));
      float sleeveBadge = (1.-smoothstep(.045,.047,band)) * smoothstep(1.22,1.29,vTailor.y) * step(vTailor.x,0.);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.019,.029,.041),sleeveBadge*.77);
      float stripe = 1.-smoothstep(.0006,.0018,abs(band-.039));
      float zipper = (1.-smoothstep(.010,.012,arm))*front;
      float seamThread = 1.-smoothstep(.0006,.0014,abs(arm-.015));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.012,.019,.023),zipper*.84);
      diffuseColor.rgb *= 1.-front*seamThread*.26;
      diffuseColor.rgb *= 1.-.25*(1.-smoothstep(.001,.004,abs(vTailor.y-(.932-.041*uFlex.y)-.01*vTailor.z)));
      float zip = abs(arm-.145+.31*(vTailor.y-1.096));
      float pocket = front*smoothstep(1.008,1.012,vTailor.y)*(1.-smoothstep(1.181,1.185,vTailor.y));
      float puller = front*(1.-smoothstep(.009,.011,zip))*(1.-smoothstep(.014,.017,abs(vTailor.y-1.166)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.086,.083,.076),puller*.94);
      diffuseColor.rgb *= 1.-.84*pocket*(1.-smoothstep(.005,.008,zip));
      diffuseColor.rgb += .29*(sleeveBadge*stripe + pocket*(1.-smoothstep(.0005,.0017,zip)));
    `:t==="knit"?`
      float tissue=smoothstep(.13,.38,diffuseColor.r);
      float mask = (1.-tissue)*step(abs(vTailor.x),.038)*smoothstep(1.555,1.573,vTailor.y)*(1.-smoothstep(1.595,1.601,vTailor.y));
      float hole = length(fract(uvCloth*128.)-.5);
      diffuseColor.rgb *= 1.-.8*mask*(1.-smoothstep(.185,.27,hole))*fade;
    `:`
      diffuseColor.rgb+=vec3(.018,.022,.029)*(1.-smoothstep(.01,.078,diffuseColor.g));
      float beneath=smoothstep(.732,.916,vTailor.y);
      float gussetAO=(1.-smoothstep(.015,.113,abs(vTailor.x)))*smoothstep(.66,.767,vTailor.y);
      diffuseColor.rgb*=(1.-.54*beneath)*(1.-.34*gussetAO);
      // Articulated reinforcement turns up the side of the shin.
      // Keep the two curved seams distinct from the mobile folds.
      float knee = abs(vTailor.y-.571+.28*vTailor.z+.074*abs(vTailor.x));
      float inset = knee-.096+.23*abs(vTailor.z+.061);
      float aa=max(.0016,.73*fwidth(inset));
      float seam = 1.-smoothstep(.00055,.0014+aa,abs(inset));
      float patchFace=1.-smoothstep(.01,.063,vTailor.z);
      diffuseColor.rgb *= 1.+patchFace*(-.13*(1.-smoothstep(-aa,aa,inset))+.32*seam);
      // A welded waterproof zipper follows the underlying thigh skin.
      float side = smoothstep(.126,.166,abs(vTailor.x));
      float flap=abs(vTailor.y-.734-.091*vTailor.z);
      float stitch=max(.0013,.63*fwidth(flap));
      float welt=1.-smoothstep(.0004,stitch+.001,abs(flap-.014));
      float panel=side*(1.-smoothstep(.068,.087,abs(vTailor.z+.012)));
      diffuseColor.rgb*=1.+panel*(.29*welt-.24*(1.-smoothstep(.014,.018,flap)));
      float slit = abs(vTailor.z+.061+.25*(vTailor.y-.703));
      float lengthMask = 1.-smoothstep(.070,.075,abs(vTailor.y-.701));
      float zip = side*lengthMask*(1.-smoothstep(.006,.009,slit));
      diffuseColor.rgb *= 1.-.68*zip;
      diffuseColor.rgb += zip*(.023*(1.-smoothstep(.001,.002,slit))
                           + vec3(.12,.042,.007)*smoothstep(.747,.75,vTailor.y));
    `;y.fragmentShader=a+y.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      vec2 uvCloth = vec2(vTailor.x + vTailor.z*.63,vTailor.y-vTailor.z*.46);
      vec2 grid = abs(fract(uvCloth*158.)-.5);
      float fade = 1.-smoothstep(.0011,.004, length(fwidth(uvCloth)));
      diffuseColor.rgb *= 1.-.19*fade*(1.-smoothstep(.04,.18,min(grid.x,grid.y)));
      ${l}`)}function ln(y){const t=new Map,s=new Map,e=y.clone();return Kn(y,e,function(i,n){t.set(n,i),s.set(i,n)}),e.traverse(function(i){if(!i.isSkinnedMesh)return;const n=i,o=t.get(i),r=o.skeleton.bones;n.skeleton=o.skeleton.clone(),n.bindMatrix.copy(o.bindMatrix),n.skeleton.bones=r.map(function(a){return s.get(a)}),n.bind(n.skeleton,n.bindMatrix)}),e}function Kn(y,t,s){s(y,t);for(let e=0;e<y.children.length;e++)Kn(y.children[e],t.children[e],s)}class Pt{constructor(t=120,s=14){this.stiffness=t,this.damping=s}value=0;velocity=0;step(t,s){const e=Math.min(s,.04),i=(t-this.value)*this.stiffness-this.velocity*this.damping;return this.velocity+=i*e,this.value+=this.velocity*e,this.value}impulse(t){this.velocity+=t}reset(t=0){this.value=t,this.velocity=0}}class ah{container=new bt;visor;trickGroup=new hi;detail=new Kc;contactShadow;skierRig=null;boarderRig=null;style="snowboard";outfitId="crimson_pro";contact={edge:0,left:-.12,right:.12};firstPersonMode=!1;poseLoad={value:new me};deckSnow=new Nc;skiBase=new nn;boardBase=new nn;baseNormal=new U;parka={value:new me};sleeves={value:new me};boardLeg=new Uc;parallel=new Hc;boardTransfer=new Pt(114,16);counterReach=new Pt(103,13);elbowFollow=new Pt(121,13);clothLag=[new Pt(84,10),new Pt(96,11)];palmCurl=[new Pt(127,13),new Pt(133,14)];packSway=new Pt(78,8.1);packHeading;packSpeed=0;chatterPhase=0;packLift=new Pt(142,12);packPitch=new Pt(117,11);packTwist=new Pt(77,9);folds=new qc;skirt=new Zc;fabricTurn=new Pt(82,8);fabricBumpMap;shellFolds;get fabricRelief(){return this.shellFolds}edgeSpring=new Pt(95,13.5);kneeSpring=new Pt(135,15.5);torsoSpring=new Pt(85,12);spineLoad=new Pt(144,16.2);shoulderLoad=new Pt(91,11.7);armWaveSpring=new Pt(70,9.5);headSpring=new Pt(110,15);tuckSpring=new Pt(90,14);brakeSpring=new Pt(110,14);grabSpring=new Pt(140,15);grindSpring=new Pt(140,14);butterSpring=new Pt(105,13);ollieSpring=new Pt(135,16.5);airSpring=new Pt(120,15);popExtendTimer=0;prevOllieCharge=0;boardGoofyProgress=0;boardRevertDir=1;prevBoardGoofyTarget=!1;skiSwitchProgress=0;skiRevertDir=1;prevSkiSwitchTarget=!1;wasAirborne=!1;stanceInitialized=!1;prevEdgeSign=0;polePlantTimer=0;polePlantSide=1;prevLandingImpact=0;smoothNormal=new U(0,1,0);loader=new Oi;tmpEuler=new fr(0,0,0,"XYZ");tmpQuat=new Gt;tmpQuat2=new Gt;tmpQuat3=new Gt;tmpBodyQuatInv=new Gt;tmpInvMat=new xt;tmpInvMeshWorld=new xt;tmpBoneOffset=new xt;identityMat=new xt;tmpHandL=new U;tmpHandR=new U;tmpTipPos=new U;tmpPoleDir=new U;aeroBlend=new Pt(196,28);poleStroke=new Pt(169,26);poleInertia=[new U,new U];poleDownAxis=new U(0,-1,0);upAxis=new U(0,1,0);rightAxis=new U(1,0,0);stanceAxis=new U;thighRay=new U;ankleRay=new U;parentTurn=new Gt;bootCenterLocalL=new U(-3.6726,12.8399,13.2218);bootToeLocalL=new U(-3.6726,29.0699,13.2218);bootCenterLocalR=new U(3.6476,12.8397,13.2218);bootToeLocalR=new U(3.6476,29.0697,13.2218);tmpToeL=new U;tmpToeR=new U;tmpSoleL=new U;tmpSoleR=new U;constructor(){this.container.add(this.trickGroup),this.contactShadow=this.buildContactShadow(),this.container.add(this.contactShadow),this.fabricBumpMap=da()}buildContactShadow(){const s=document.createElement("canvas");s.width=64,s.height=64;const e=s.getContext("2d"),i=e.createRadialGradient(64/2,64/2,2,64/2,64/2,64/2);i.addColorStop(0,"rgba(15, 28, 48, 0.31)"),i.addColorStop(.55,"rgba(15, 28, 48, 0.105)"),i.addColorStop(1,"rgba(15, 28, 48, 0.0)"),e.fillStyle=i,e.fillRect(0,0,64,64);const n=new ne(s),o=new Nt(1.14,1.84);o.rotateX(-Math.PI/2);const r=new qt({map:n,transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-3}),a=new et(o,r);return a.position.y=.03,a.userData.noAO=!0,a}async load(t){const s=m=>t?(p,f)=>t(m,p,f):void 0,[e,i,n,o,r,a]=await Promise.all([_t(this.loader,gt("/models/skier_pro.glb?v=24"),155e4,s("skier_pro")),_t(this.loader,gt("/models/snowboarder_pro.glb?v=24"),145e4,s("snowboarder_pro")),_t(this.loader,gt("/models/snowboard_pro.glb?v=26"),75e3,s("snowboard_pro")),_t(this.loader,gt("/models/rider_kit.glb?v=23"),2101716,s("freeride_pack")),new Ei().loadAsync(gt("/textures/shell_folds.jpg")).catch(()=>{}),fetch(gt("/models/rider_lod.bin?v=23")).then(m=>m.ok?m.arrayBuffer():void 0).catch(()=>{})]);r&&(r.wrapS=r.wrapT=Lt,r.anisotropy=2,this.shellFolds=r);const l=ln(e.scene),c=ln(i.scene),h=oh(o.scene,l,c);this.skierRig=this.setupMixamoRig(l,"ski",_c(),null,o.scene.getObjectByName("TourPole"),h.clone(!0),o.scene),this.boarderRig=this.setupMixamoRig(c,"snowboard",null,n.scene.clone(!0),null,h.clone(!0),o.scene);const u=this.boarderRig.sharedSkeleton?.bones??[],d=this.boarderRig.knuckles=[];for(const m of[-1,1]){const p=m<0?"LeftHand":"RightHand",f=u.findIndex(g=>g.name.endsWith(p));for(const[g,x]of["Index1","Middle1","Ring1","Pinky1"].entries()){const w=u.findIndex(v=>v.name.endsWith(p+x));f>=0&&w>=0&&d.push({hand:f,index:w,side:m,digit:g})}}this.trickGroup.add(this.skierRig.root),this.trickGroup.add(this.boarderRig.root),this.detail.prepare(o.scene,this.trickGroup,a),this.applyOutfit(this.outfitId),this.setStyle(this.style),this.setFirstPersonMode(this.firstPersonMode)}setupMixamoRig(t,s,e,i,n,o,r){const a=new bt,l=new bt,c=new bt;c.add(t),l.add(c),a.add(l);const h={},u={},d=[],m=[];t.traverse(R=>{if(R.isMesh){const C=R;C.castShadow=!0,C.receiveShadow=!0,C.frustumCulled=!1,C.material=this.upgradeGarmentMaterial(C.material),d.push(C),C.isSkinnedMesh&&m.push(C)}if(R.isBone){const C=R,B=C.name.replace(/^mixamorig:?/i,"");h[B]=C,u[B]=C.quaternion.clone()}});const p=m[0],f=p?.skeleton,g=Math.max(1,f?f.bones.length:49),x=new Float32Array(g*16);for(let R=0;R<g;R++)this.identityMat.toArray(x,R*16);const w={value:x},v=[];let b;const S=new Map;if(f&&p){let R=Math.ceil(Math.sqrt(g*4)/4)*4;R=Math.max(R,4);for(let C=0;C<4;C++){const B=new Float32Array(R*R*4);B.set(x);const D=new ee(B,R,R,es,To);D.needsUpdate=!0,v.push(D)}f.boneMatrices=v[0].image.data,f.boneTexture=v[0],b=new li({depthPacking:Pi}),this.injectUniformSkinning(b,g,w);for(const C of m){C.skeleton!==f&&C.bind(f,this.identityMat),C.bindMode=pr,C.bindMatrix.identity(),C.bindMatrixInverse.identity();const B=Array.isArray(C.material)?"":C.material.name,D=an(B);if(D==="pants"||D==="shell"||D==="trim"||D==="webbing"){let F=S.get(D);F||(F=new li({depthPacking:Pi,side:It}),F.name=B,this.injectUniformSkinning(F,g,w),S.set(D,F)),C.customDepthMaterial=F}else C.customDepthMaterial=b;const E=Array.isArray(C.material)?C.material:[C.material];for(const F of E)this.injectUniformSkinning(F,g,w)}}const M=h.Hips?h.Hips.position.clone():new U(0,0,106);c.updateMatrixWorld(!0);const k=new Gt;c.getWorldQuaternion(k).invert();const P=new Gt,A=new Gt;h.LeftFoot&&h.LeftFoot.getWorldQuaternion(P).premultiply(k),h.RightFoot&&h.RightFoot.getWorldQuaternion(A).premultiply(k);let z;h.Spine2&&(o.scale.setScalar(98),o.position.set(0,-9,-10.6),o.rotation.set(0,Math.PI,0),o.traverse(R=>{if(R.isMesh){const C=R;C.castShadow=!0,C.receiveShadow=!0,Array.isArray(C.material)?C.material=C.material.map(B=>B.clone()):C.material&&(C.material=C.material.clone(),no(C.material))}}),h.Spine2.add(o),z=o);const T={root:a,stanceGroup:l,bodyYawGroup:c,bodyMeshes:d,sharedSkeleton:f,anchorSkinnedMesh:p,boneUniformData:x,boneUniformRef:w,boneTexRing:v,boneTexRingIdx:0,syncedThisStep:!1,depthMaterial:b,garmentDepth:S,packNode:z,bones:h,restQuats:u,restHipsPos:M,restFootBodyQuatL:P,restFootBodyQuatR:A};if(f&&(T.bends=new Xc(f,m),f.update=()=>{if(T.syncedThisStep){T.syncedThisStep=!1;return}this.syncRigSkinning(T)}),s==="ski"&&e){for(const R of["ski_L","ski_R"]){const C=r.getObjectByName("HardShell").clone();R==="ski_R"&&(C.scale.x=-1),e.getObjectByName(R).add(C)}if(e.traverse(R=>{if(R.isMesh){const C=R;C.castShadow=!0,C.receiveShadow=!0,C.material=C.material.clone(),C.material.name==="SkiCarbon"?(this.skiBase.add(C),sn(C.material,C.parent?.name==="ski_L"?-1:1,this.deckSnow)):no(C.material)}}),l.add(e),T.skisGroup=e,T.skiL=e.getObjectByName("ski_L")??void 0,T.skiR=e.getObjectByName("ski_R")??void 0,n&&h.LeftHand&&h.RightHand){const R=D=>{const E=n.clone(!0);return E.add(r.getObjectByName(D).clone()),E.traverse(F=>{if(F.isMesh){const I=F;I.castShadow=!0,I.material=I.material.clone(),no(I.material)}}),E},C=R("GripLeft");l.add(C),T.poleL=C;const B=R("GripRight");l.add(B),T.poleR=B,T.leftRelease=C.getObjectByName("GripLeft").morphTargetInfluences,T.rightRelease=B.getObjectByName("GripRight").morphTargetInfluences}}else s==="snowboard"&&i&&(c.rotation.y=-Math.PI*.5,i.traverse(R=>{if(R.isMesh){const C=R;if(C.castShadow=!0,C.receiveShadow=!0,C.material=C.material.clone(),C.material.name==="BoardCarbon"&&(C.geometry=qn(!0),this.boardBase.add(C),sn(C.material,1,this.deckSnow)),C.material.name==="BoardWhite"&&(C.visible=!1),C.material.name==="BoardRed"){const B=C.geometry.clone(),D=B.index,E=B.attributes.position,F=[];for(let I=0;I<D.count;I+=3){const _=D.getX(I),N=D.getX(I+1),Y=D.getX(I+2);Math.max(E.getY(_),E.getY(N),E.getY(Y))>.021&&F.push(_,N,Y)}B.setIndex(F),C.geometry=B}}}),l.add(i),T.boardGroup=i);return a.updateMatrixWorld(!0),this.syncRigSkinning(T),T}injectUniformSkinning(t,s,e){const i=an(t.name),n=t.customProgramCacheKey?.bind(t);t.customProgramCacheKey=()=>`${n?n():""}_rigLocalSkin_${s}_${i}`,t.onBeforeCompile=o=>{nh(o,i,this.parka,this.poseLoad,this.skirt.offsets,this.sleeves,this.folds,this.visor),o.uniforms.uBoneMats=e,o.vertexShader=o.vertexShader.replace("#include <skinning_pars_vertex>",`#ifdef USE_SKINNING
          const mat4 bindMatrix = mat4( 1.0 );
          const mat4 bindMatrixInverse = mat4( 1.0 );
          uniform mat4 uBoneMats[ ${s} ];
          mat4 getBoneMatrix( const in float i ) {
            int idx = clamp( int( i ), 0, ${s-1} );
            return uBoneMats[ idx ];
          }
        #endif`)}}syncRigSkinning(t){const s=t.sharedSkeleton,e=t.anchorSkinnedMesh;if(!s||!e)return;this.tmpInvMeshWorld.copy(e.matrixWorld).invert();const i=s.bones,n=s.boneInverses,o=t.boneUniformData;for(let r=0,a=i.length;r<a;r++){const l=i[r]?i[r].matrixWorld:this.identityMat;this.tmpBoneOffset.copy(this.tmpInvMeshWorld).multiply(l).multiply(n[r]),this.tmpBoneOffset.toArray(o,r*16)}if(t.knuckles)for(const{hand:r,index:a,side:l,digit:c}of t.knuckles){const h=this.palmCurl[l<0?0:1].value,u=l*(.72-.086*c-h*(1.19-.037*c)),d=l*(.76-.002*c),m=1.467,p=Math.cos(u),f=Math.sin(u);this.tmpBasis.makeRotationZ(u),this.tmpBasis.setPosition(d*(1-p)+m*f,m*(1-p)-d*f,0),this.tmpBoneOffset.fromArray(o,r*16).multiply(this.tmpBasis).toArray(o,a*16)}if(t.bends?.update(o,this.folds.elbowPlane.value,this.folds.kneePlane.value),t.boneTexRing.length>0){t.boneTexRingIdx=(t.boneTexRingIdx+1)%t.boneTexRing.length;const r=t.boneTexRing[t.boneTexRingIdx];r.image.data.set(o),r.needsUpdate=!0,s.boneMatrices=r.image.data,s.boneTexture=r}}dispose(){this.fabricBumpMap.dispose(),this.shellFolds?.dispose(),this.visor?.dispose();const t=this.contactShadow.material;t.map?.dispose(),t.dispose(),this.contactShadow.geometry.dispose();for(const s of[this.skierRig,this.boarderRig])if(s){s.depthMaterial?.dispose();for(const e of s.garmentDepth.values())e.dispose();for(const e of s.boneTexRing)e.dispose()}}upgradeGarmentMaterial(t){const s=t,e=s.name||"";if(s.vertexColors)return s;if(e.includes("Mat_GoggleLens"))return wo(new he({name:e,color:16747546,metalness:.94,roughness:.04,clearcoat:1,clearcoatRoughness:.03,iridescence:0,iridescenceIOR:1.45,envMapIntensity:.68}),.68);if(e.includes("Mat_HelmetShell"))return wo(new he({name:e,color:1316639,vertexColors:!0,metalness:.14,roughness:.24,clearcoat:.72,clearcoatRoughness:.14,envMapIntensity:.85}),.85);if(e.includes("Mat_FaceSkin"))return new he({name:e,color:14856080,roughness:.62,metalness:0,clearcoat:.04,sheen:.18,sheenRoughness:.78,sheenColor:new vt(16768976),envMapIntensity:.28});const i=e.includes("Jacket")||e.includes("SnowPants"),n=e.includes("Mat_SnowPants"),o=e.includes("Mat_Jacket")||n,r=e==="Mat_JacketPrimary"&&this.shellFolds,a=r||n&&this.shellFolds||!o&&s.normalMap||null,l=!!a;return new he({name:e,side:i?It:Ln,color:s.color?s.color.clone():new vt(16777215),map:o?null:s.map||null,normalMap:a,normalScale:new At().setScalar(r?.94:n?.54:1.25),bumpMap:!l&&i?this.fabricBumpMap:null,bumpScale:!l&&i?.009:0,roughness:i?.68:.54,metalness:i?0:.02,clearcoat:i?0:.12,clearcoatRoughness:.58,sheen:i?.09:.08,sheenRoughness:.78,sheenColor:new vt(14412542),envMapIntensity:i?.32:.45})}applyOutfit(t){this.outfitId=t;const s=Lo(t);this.folds.pack.value=s.hasPack?1:0;for(const e of[this.skierRig,this.boarderRig])if(e){for(const i of e.bodyMeshes){const n=i;if(!n.isMesh||!n.material)continue;const o=n.material,r=o.name||"";r==="ShoulderWebbing"?(n.visible=s.hasPack&&!this.firstPersonMode,o.color.setHex(s.packSecondary).lerp(new vt(16777215),.8)):r.includes("Mat_JacketPrimary")?(o.color.setHex(s.jacketPrimary),o.roughness=.56+s.jacketRoughness*.41-s.jacketClearcoat*.09):r.includes("Mat_JacketSecondary")?(o.color.setHex(s.jacketSecondary),o.roughness=Math.max(.72,s.jacketRoughness)-s.jacketClearcoat*.04):r==="BootLacing"?(o.color.setHex(s.jacketAccent),o.roughness=.66):r.includes("Mat_JacketAccent")?(o.color.setHex(s.jacketAccent),o.roughness=.36):r.includes("Mat_SnowPants")?(o.color.setHex(s.snowPants),o.roughness=s.pantsRoughness):r.includes("Mat_BootsGloves")?(o.color.setHex(s.bootsGloves),o.roughness=.44):r.includes("Mat_HelmetShell")?(o.color.setHex(s.helmetShell),o.roughness=Math.max(.417,s.helmetRoughness),o.clearcoat=s.helmetClearcoat*.39):r.includes("Mat_GoggleLens")&&(o.color.setHex(s.goggleLens),o.emissive.setHex(s.goggleEmissive),o.emissiveIntensity=.045)}e.packNode&&(e.packNode.visible=s.hasPack&&!this.firstPersonMode,e.packNode.traverse(i=>{const n=i;if(!n.isMesh||!n.material)return;const o=Array.isArray(n.material)?n.material:[n.material];for(const r of o){const a=r,l=a.name||"";l.includes("PackPrimary")?a.color.setHex(s.packPrimary):l.includes("PackSecondary")?a.color.setHex(s.packSecondary):l.includes("Webbing")?a.color.setHex(s.packSecondary).lerp(new vt(16777215),.8):l.includes("PackAccent")&&(a.color.setHex(s.packAccent),a.emissive.setHex(s.packAccent),a.emissiveIntensity=.16,a.roughness=.28)}})),e.root.traverse(i=>{const n=i;if(!n.isMesh||!n.material)return;const o=n.material,r=o.name||"";r.includes("SkiSignalRed")||r.includes("BoardRed")||r.includes("PoleAccent")?o.color.setHex(s.gearAccent):r.includes("SkiCarbon")||r.includes("BoardCarbon")?(o.color.setHex(s.gearBase),o.userData.ink?.[0].setHex(s.gearAccent),o.userData.ink?.[1].setHex(s.gearSecondary)):(r.includes("SkiWhite")||r.includes("BoardWhite"))&&o.color.setHex(s.gearSecondary)})}}setStyle(t){this.style=t,this.skierRig&&(this.skierRig.root.visible=t==="ski"),this.boarderRig&&(this.boarderRig.root.visible=t==="snowboard"),this.setFirstPersonMode(this.firstPersonMode)}get exposureRig(){return this.container.visible?this.style==="ski"?this.skierRig:this.boarderRig:null}setVisible(t){this.container.visible=t}setFirstPersonMode(t){this.firstPersonMode=t;const s=Lo(this.outfitId);for(const e of[this.skierRig,this.boarderRig])if(e){for(const i of e.bodyMeshes)i.visible=!t&&(i.name!=="ShoulderHarness"||s.hasPack);e.packNode&&(e.packNode.visible=!t&&s.hasPack)}}getHeadWorldPosition(t=new U){const s=this.style==="ski"?this.skierRig:this.boarderRig;return s?.bones.Head?(s.bones.Head.getWorldPosition(t),t.y+=.16,t):(t.copy(this.container.position),t.y+=1.55,t)}tmpFwd=new U;tmpRight=new U;tmpSlopeFwd=new U;tmpSlopeFwdNeg=new U;tmpBasis=new xt;rotateBone(t,s,e,i,n){const o=t.bones[s],r=t.restQuats[s];!o||!r||(this.tmpEuler.set(e,i,n,"XYZ"),this.tmpQuat.setFromEuler(this.tmpEuler),o.quaternion.copy(r).multiply(this.tmpQuat))}lockFootFlatInBody(t,s,e,i=0){const n=s?t.bones.LeftFoot:t.bones.RightFoot,o=s?t.bones.LeftLeg:t.bones.RightLeg,r=s?t.restFootBodyQuatL:t.restFootBodyQuatR;!n||!o||(t.bodyYawGroup.getWorldQuaternion(this.tmpBodyQuatInv).invert(),o.getWorldQuaternion(this.tmpQuat).premultiply(this.tmpBodyQuatInv),this.tmpQuat2.setFromAxisAngle(this.upAxis,e),Math.abs(i)>1e-4&&(this.tmpQuat3.setFromAxisAngle(this.rightAxis,i),this.tmpQuat2.multiply(this.tmpQuat3)),this.tmpQuat2.multiply(r),n.quaternion.copy(this.tmpQuat).invert().multiply(this.tmpQuat2))}smootherstep(t){const s=L.clamp(t,0,1);return s*s*s*(s*(s*6-15)+10)}measureBootSolesInStance(t){const s=t.bones.LeftFoot,e=t.bones.RightFoot;return!s||!e?!1:(t.stanceGroup.updateWorldMatrix(!0,!1),s.updateWorldMatrix(!0,!1),e.updateWorldMatrix(!0,!1),this.tmpInvMat.copy(t.stanceGroup.matrixWorld).invert(),this.tmpSoleL.copy(this.bootCenterLocalL).applyMatrix4(s.matrixWorld).applyMatrix4(this.tmpInvMat),this.tmpToeL.copy(this.bootToeLocalL).applyMatrix4(s.matrixWorld).applyMatrix4(this.tmpInvMat),this.tmpSoleR.copy(this.bootCenterLocalR).applyMatrix4(e.matrixWorld).applyMatrix4(this.tmpInvMat),this.tmpToeR.copy(this.bootToeLocalR).applyMatrix4(e.matrixWorld).applyMatrix4(this.tmpInvMat),!0)}fitStance(t,s,e){this.fitLimb(t.bones[s+"UpLeg"],t.bones[s+"Foot"],e)}fitLimb(t,s,e){if(!t?.parent||!s)return;const i=this.thighRay,n=this.ankleRay,o=this.stanceAxis;i.setFromMatrixPosition(s.matrixWorld).sub(n.setFromMatrixPosition(t.matrixWorld));const r=i.length(),a=i.dot(o),l=L.clamp(a+e,-.89*r,.89*r);if(n.copy(i).addScaledVector(o,-a),n.lengthSq()<1e-6)return;n.setLength(Math.sqrt(Math.max(0,r*r-l*l))).addScaledVector(o,l);const c=t.parent.getWorldQuaternion(this.parentTurn).invert();i.applyQuaternion(c).normalize(),n.applyQuaternion(c).normalize(),t.quaternion.premultiply(this.tmpQuat.setFromUnitVectors(i,n))}gripClearance(t,s,e,i){const n=t.bones[s+"Arm"],o=t.bones[s+"Hand"],r=t.bones[s+"UpLeg"],a=t.bones[s+"Leg"],l=this.tmpTipPos,c=e*l.setFromMatrixPosition(r.matrixWorld).applyMatrix4(this.tmpInvMat).x,h=e*l.setFromMatrixPosition(a.matrixWorld).applyMatrix4(this.tmpInvMat).x,u=e*l.setFromMatrixPosition(n.matrixWorld).applyMatrix4(this.tmpInvMat).x,m=Math.max(c+.191,h+.164,u+.021)-e*i.x;if(m>-.02){const p=m>.02?m:(m+.02)**2/.08;this.fitLimb(n,o,p*e),o.getWorldPosition(i).applyMatrix4(this.tmpInvMat)}return Math.max(c+.16,h+.157)}elbowPoint=new U;foreDirection=new U;palmDirection=new U;shaftFrame=new Gt;elbowFrame=new xt;fitGrip(t,s,e,i,n){const o=t.bones[s+"ForeArm"],r=t.bones[s+"Hand"],a=this.elbowPoint.setFromMatrixPosition(o.matrixWorld).applyMatrix4(this.tmpInvMat),l=this.foreDirection.subVectors(i,a).normalize(),c=e.quaternion.setFromUnitVectors(this.poleDownAxis,n),h=this.palmDirection.copy(l).applyQuaternion(this.shaftFrame.copy(c).invert()),u=L.clamp(Math.atan2(-h.x,Math.max(.12,-h.z)),-.53,.53);c.multiply(this.shaftFrame.setFromAxisAngle(this.upAxis,u));const d=h.set(0,0,-1).applyQuaternion(c),m=l.angleTo(d);if(m>.28){const p=this.tmpQuat.setFromUnitVectors(l,d);p.slerp(this.tmpQuat2.identity(),.28/m);const f=this.elbowFrame.multiplyMatrices(this.tmpInvMat,o.parent.matrixWorld);f.extractRotation(f);const g=this.parentTurn.setFromRotationMatrix(f);o.quaternion.premultiply(p.multiply(g).premultiply(g.invert())),r.getWorldPosition(i).applyMatrix4(this.tmpInvMat)}e.position.copy(i).addScaledVector(d,.052)}update(t){const s=Math.min(t.dt,.045),e=this.edgeSpring.step(t.edgeAngle,s),i=this.edgeSpring.velocity,n=this.tuckSpring.step(t.tucking?1:0,s),o=this.brakeSpring.step(t.braking,s),r=this.airSpring.step(t.airborne?1:0,s),a=this.grabSpring.step(t.grabbing?1:0,s),l=this.grindSpring.step(t.grinding?1:0,s),c=this.butterSpring.step(t.buttering,s),h=this.ollieSpring.step(t.ollieCharge,s);this.prevOllieCharge>.08&&t.airborne&&!this.wasAirborne&&(this.popExtendTimer=.24,this.kneeSpring.impulse(-4.5),this.armWaveSpring.impulse(3.2)),this.prevOllieCharge=t.ollieCharge,this.popExtendTimer=Math.max(0,this.popExtendTimer-s);const u=Math.sin(L.clamp(this.popExtendTimer/.24,0,1)*Math.PI);t.landingImpact>this.prevLandingImpact+.12&&(this.kneeSpring.impulse(t.landingImpact*5.2),this.armWaveSpring.impulse((Math.random()>.5?1:-1)*t.landingImpact*3.8)),this.prevLandingImpact=t.landingImpact;const d=Math.abs(i)*.14,m=.165+.074*Math.abs(e)+.08*n,p=d*m/Math.sqrt(m*m+d*d)*(1-r),f=.24+n*.3*(1-h*.85*(1-r))+Math.abs(e)*(t.technique==="carve"?.3:.2)+o*.26-p-u*.45,g=!t.airborne&&!t.grinding&&!t.wipedOut;this.deckSnow.step(s,g,t.speedMs,e,i,Math.max(0,o),t.landingImpact);const x=g?Qc(t.slopeChangeRate,f):0,w=L.clamp(this.kneeSpring.step(f+x,s),.02,1.38),v=(1-r)*(1-h)*(1-c)*(1-l)*(1-a),b=this.spineLoad.step(v*L.clamp(.54*(w-.24)+.23*x+.052*this.kneeSpring.velocity,-.21,.36),s);this.shoulderLoad.step(b,s);const S=this.torsoSpring.step(e*.38+o*.32,s),M=this.armWaveSpring.step(-i*.25+(l>.3?Math.sin(t.elapsed*7.5)*.75:0),s),k=L.smoothstep(t.speedMs,1.3,9)*(1-r)*(1-a)*(1-h)*(1-l)*(1-c)*(1-.9*n),P=(t.trafficYaw??0)*k,A=this.headSpring.step(L.clamp(-t.steerInput*.32-e*.22+P,-.73,.73),s),z=t.elapsed,T=.64*Math.sin(z*2.97+.64*Math.sin(z*1.67))+.36*Math.sin(z*5.46+.91),R=L.clamp(this.kneeSpring.velocity*.38,-1,1),C=this.counterReach.step(k*L.clamp(.47*T+.42*P-.41*i+.31*R+.29*(b-this.shoulderLoad.value),-1,1),s);this.elbowFollow.step(k*(C+.28*R),s);const B=Math.abs(e)>.24?Math.sign(e):0;B!==0&&B!==this.prevEdgeSign&&!t.airborne&&(this.polePlantTimer=.48,this.polePlantSide=B,this.prevEdgeSign=B,this.armWaveSpring.impulse(B*2.4)),this.polePlantTimer=Math.max(0,this.polePlantTimer-s);const D=t.ground&&!t.airborne&&!t.wipedOut&&!t.grinding;if(D&&t.ground){const{x:j,z:O}=this.container.position;Jc(t.ground,j,O,t.headingRad,this.baseNormal),this.smoothNormal.copy(this.baseNormal)}else this.smoothNormal.lerp(t.slopeNormal,Math.min(1,s*11)).normalize();this.tmpFwd.set(-Math.sin(t.headingRad),0,-Math.cos(t.headingRad)),this.tmpRight.crossVectors(this.tmpFwd,this.smoothNormal).normalize(),this.tmpSlopeFwd.crossVectors(this.smoothNormal,this.tmpRight).normalize(),this.tmpSlopeFwdNeg.copy(this.tmpSlopeFwd).negate(),this.tmpBasis.makeBasis(this.tmpRight,this.smoothNormal,this.tmpSlopeFwdNeg),this.container.quaternion.setFromRotationMatrix(this.tmpBasis);const E=Math.max(0,1-t.airHeight/5.5)*(t.grinding?.25:1);this.contactShadow.material.opacity=E,this.contactShadow.position.y=Math.max(-t.airHeight+.04,-5),this.contactShadow.scale.setScalar(1+t.airHeight*.14);const F=L.clamp(t.speedMs/24,0,1.25),I=Math.sin(t.elapsed*2.4)*.035;this.chatterPhase=(this.chatterPhase+s*(9.5+F*8))%(Math.PI*2);const _=(Math.sin(this.chatterPhase)*.8+Math.sin(t.elapsed*16.3)*.45)*F*(1-r)*(1-l);if(this.style==="ski"&&this.skierRig?this.animateSkier(this.skierRig,t,{edge:e,edgeVel:i,kneeFlex:w,torsoTwist:S,armMomentum:M,headLook:A,tuck:n,brake:o,air:r,grab:a,grind:l,butter:c,ollie:h,popExtend:u,breathe:I,snowChatter:_,speedFactor:F}):this.style==="snowboard"&&this.boarderRig&&this.animateSnowboarder(this.boarderRig,t,{edge:e,edgeVel:i,kneeFlex:w,torsoTwist:S,armMomentum:M,headLook:A,tuck:n,brake:o,air:r,grab:a,grind:l,butter:c,ollie:h,popExtend:u,breathe:I,snowChatter:_,speedFactor:F}),D&&t.ground){const O=(this.style==="ski"?this.skiBase:this.boardBase).clearance(t.ground);if(Number.isFinite(O)){const G=t.buttering>.01||this.trickGroup.position.y>.05?0:.025,J=L.clamp(.002-O,-G,.28);this.container.position.y+=J,this.contactShadow.position.y-=J}}const N=this.style==="ski"?this.skierRig:this.boarderRig;if(N){const{bones:j,restQuats:O}=N;this.poseLoad.value.set(w,this.style==="snowboard"?1:0,j.LeftForeArm?.quaternion.angleTo(O.LeftForeArm)??0,j.RightForeArm?.quaternion.angleTo(O.RightForeArm)??0)}const Y=this.fabricTurn.step(L.clamp(i*.72+e*.52,-1.84,1.84),s),{z:V,w:H}=this.poseLoad.value,X=this.clothLag[0],W=this.clothLag[1];this.sleeves.value.set(X.step(V-.13*Y+.044*this.kneeSpring.velocity,s),W.step(H+.16*Y+.041*this.kneeSpring.velocity,s),L.clamp(X.velocity*.19,-1,1),L.clamp(W.velocity*.19,-1,1));const K=N?.bones.LeftLeg?.quaternion.angleTo(N.restQuats.LeftLeg)??w,Z=N?.bones.RightLeg?.quaternion.angleTo(N.restQuats.RightLeg)??w;this.folds.step(s,X.value,W.value,K,F,Y,t.landingImpact,Z,N?.bends?.strain),this.skirt.step(s,F,e,S,this.kneeSpring.velocity,t.landingImpact,this.style==="snowboard"),this.parka.value.set(t.elapsed,Math.min(1,F),Y,t.landingImpact),this.contact.edge=e;const q=N?.packNode;if(q){const j=t.headingRad-(this.packHeading??t.headingRad),O=s>.001&&this.packHeading!==void 0&&Math.abs(t.speedMs-this.packSpeed)<3,G=O?L.clamp(Math.sin(j)*t.speedMs/(9.81*s),-1,1):0,J=O?L.clamp((t.speedMs-this.packSpeed)/(9.81*s),-1,1):0;this.packHeading=t.headingRad,this.packSpeed=t.speedMs;const Q=N.bodyYawGroup.rotation.y,$=G*Math.cos(Q)-J*Math.sin(Q),tt=J*Math.cos(Q)+G*Math.sin(Q),st=this.packSway.step(L.clamp(-i*.072-e*.061+.038*_+.104*C+.084*$,-.156,.156),s),at=L.clamp(this.kneeSpring.velocity*.46+t.landingImpact,-1,1),nt=L.clamp(t.slopeChangeRate*.24,-.84,.84)*(1-r),it=this.packLift.step(3.83*at+_*3.32+2.04*nt+.7*Math.abs($)+7.8*(b-this.shoulderLoad.value),s),ot=this.packTwist.step(.168*(C-M)-.076*i-.094*$,s),rt=this.packPitch.step(.086*at+.038*n+.054*nt+.023*Math.abs(i)+.074*tt,s);q.rotation.z=L.clamp(st,-.157,.157),q.rotation.y=Math.PI+L.clamp(ot,-.13,.13),q.rotation.x=L.clamp(rt-.068,-.147,.074),q.position.x=-Math.sin(q.rotation.z)*16.4+1.1*Math.sin(ot),q.position.y=-9+L.clamp(it,-3.6,3.6),q.position.z=-10.6-Math.abs(st)*5-Math.max(0,rt)*3-.44*Math.abs(it)}this.wasAirborne=t.airborne,this.stanceInitialized=!0,this.container.updateMatrixWorld(!0),N&&(this.syncRigSkinning(N),N.syncedThisStep=!0)}animateSkier(t,s,e){const i=s.technique==="carve"?1.12:.88,n=s.grabVariant,o=e.ollie*(1-e.air),r=(1-L.smoothstep(s.speedMs,2.5,9.5))*(1-e.tuck)*(1-e.brake)*(1-e.air)*(1-o),a=this.aeroBlend.step(L.smoothstep(s.speedMs,10.5,17.5),s.dt),l=e.tuck*a*(1-e.air),c=e.brake*(1-L.smoothstep(s.speedMs,5.5,11.5))*(1-e.air),h=e.brake*L.smoothstep(s.speedMs,6.5,13)*(1-e.air),u=L.clamp(-e.edge*(.4+e.speedFactor*.24)*i,-.74,.74),d=h*1.05*(e.edge>=0?1:-1),m=e.grind*1.05,p=s.butterVariant??0,f=s.butterProgress??0,g=s.butterDir??1,x=e.butter*(1-e.air),w=p===0,v=p===1,b=p===2,S=p===3,M=S&&f>.3&&f<.82?Math.sin((f-.3)/.52*Math.PI):0,k=S&&f>.04&&f<.34?Math.sin((f-.04)/.3*Math.PI):0,P=w?x*.42:v?-x*.45:b?-x*.16:S?f<.3?x*.22:-M*.14:0,A=b?-g*x*.2:w?-g*x*.1:0,z=M*.4,T=Math.abs(Math.sin(P))*.66,R=u*(1-e.air*.72)*(1-e.grind)*(1-x*.65),C=Math.abs(s.airFlipPitch)>.25?.14:0,B=e.grab*(n===2?-.44:n===3?.18:.38),D=e.grab*e.air*(n===2?.3:n===1?-.18:.14);if(s.wipedOut){const Xe=s.wipeoutTime;let ue=1;Xe<.3?ue=L.smoothstep(Xe,0,.3):Xe>.85&&(ue=1-L.smoothstep(Xe,.85,1.25));const xs=e.edge>=0?1:-1;this.trickGroup.position.set(0,.22*ue,0),this.trickGroup.rotation.order="YXZ",this.trickGroup.rotation.set(-.32*ue,xs*.65*ue,xs*1.38*ue)}else this.trickGroup.rotation.order="YXZ",this.trickGroup.rotation.set(s.airFlipPitch+P+e.air*.12,d+m+s.airSpinYaw+s.butterSpinYaw+B,R+D+A);const E=!!s.ridingSwitch,F=this.wasAirborne&&!s.airborne&&E!==this.prevSkiSwitchTarget;!this.stanceInitialized||F?this.skiSwitchProgress=E?1:0:E!==this.prevSkiSwitchTarget&&(this.skiRevertDir=Math.abs(e.edge)>.12?Math.sign(e.edge):this.skiRevertDir*-1,this.kneeSpring.impulse(2.1),this.armWaveSpring.impulse(this.skiRevertDir*2.2)),this.prevSkiSwitchTarget=E;const I=s.dt/.78;E?this.skiSwitchProgress=Math.min(1,this.skiSwitchProgress+I):this.skiSwitchProgress=Math.max(0,this.skiSwitchProgress-I);const _=this.smootherstep(this.skiSwitchProgress),N=Math.sin(_*Math.PI),Y=E?this.skiRevertDir:-this.skiRevertDir;t.stanceGroup.rotation.y=_*Math.PI*this.skiRevertDir,t.bodyYawGroup.rotation.y=0;const V=s.tucking&&!s.airborne&&_<.15&&o<.15,H=this.poleStroke.step(V?1-L.smoothstep(s.speedMs,10.5,17.5):0,s.dt),X=s.elapsed*1.55%1,W=H*Math.sin(X*Math.PI*2),K=1-o*.88,Z=e.tuck*K,q=l*K,j=Math.abs(s.airFlipPitch)>.3?.55:0,O=N*.16,G=.54-r*.22+e.kneeFlex*.82+q*.109+c*.18-O-e.popExtend*.84+e.air*(.3+e.grab*(n===3?.52:.82)+j)*(1-e.popExtend*.75),J=e.edge*.46*(1-e.air)*(1-N*.7)*(1-o*.55),Q=(e.edge*.16+e.butter*.12)*(1-e.air)*(1-N*.7)*(1-o*.5),$=e.grab*(n===3?.28:0),tt=.12-r*.06+Z*.048+q*.074+o*.12-e.popExtend*.14,st=o*.82,at=o*.91,nt=b&&g<0?x:0,it=b&&g>0?x:0,ot=v?x*.24*g:0,rt=M*.44,dt=L.clamp(G*.64+st-J*.48-Q-$*.5+nt*.56+ot+rt*.7,.06,1.62),lt=L.clamp(G*1.18+at-J*.72-$*.8+nt*.74+ot*.8+rt,.1,2.28),mt=L.clamp(G*.64+st+J*.48+Q+$*.35+it*.56-ot+rt*.7,.06,1.62),ut=L.clamp(G*1.18+at+J*.72+$*.55+it*.74-ot*.8+rt,.1,2.28);t.bones.Hips&&t.bones.Hips.position.set(t.restHipsPos.x,t.restHipsPos.y,t.restHipsPos.z+e.snowChatter),t.bodyYawGroup.position.set(0,0,0);const ft=Math.sin(s.elapsed*.85)*.22*r,yt=w?x*.28:v?-x*.18:0,kt=g*x*(f<.14?-.24:.42),Ct=.15-r*.08+Z*.046+q*.092-o*.06-e.popExtend*.18+e.grab*(n===2?.22:.38)+Math.max(0,W)*.052+yt+j*.25,zt=Ct+o*.02+e.breathe+.36*this.spineLoad.value,Yt=Ct*.88-o*.05,Kt=Ct*.68-o*.06-e.breathe+.27*this.shoulderLoad.value,se=-d*.65,ae=N*.3*Y+kt,re=1-2*_;this.rotateBone(t,"Hips",tt,-e.torsoTwist*.55+se*.35,-e.edge*.08*re),this.rotateBone(t,"Spine",zt,e.torsoTwist*.58+se*.45+ae,u*.48*re),this.rotateBone(t,"Spine1",Yt,e.torsoTwist*.46+se*.3+ae*.75,u*.36*re),this.rotateBone(t,"Spine2",Kt,e.torsoTwist*.25+ae*.5,u*.22*re);const ke=Math.max(0,tt+zt+Yt+Kt),Te=_*(this.skiRevertDir>=0?1.12:-1.12);this.rotateBone(t,"Head",L.clamp(-(.14+ke*.68),-1.15,.25),e.headLook*(1-_*.4)+ft-d*.45+Te,u*.38*re),this.rotateBone(t,"LeftShoulder",0,0,e.edge*.12+e.armMomentum*.08),this.rotateBone(t,"RightShoulder",0,0,e.edge*.12+e.armMomentum*.08);const $t=1-L.smoothstep(Math.max(e.air,e.butter,e.grab,e.grind,e.popExtend),.02,.6),Ut=(Xe,ue)=>{const xs=.37+.104*L.smoothstep(ue,.47,1.53)+.07*o,Ws=tt+ue-Xe+.043-xs;return Xe+$t*Math.max(0,Ws)*.94},Qt=.125+c*.124+o*.043,Ee=c*.139;this.rotateBone(t,"LeftUpLeg",-Ut(dt,lt),.02-c*.1,-Qt),this.rotateBone(t,"LeftLeg",lt,0,Qt*.82),this.rotateBone(t,"RightUpLeg",-Ut(mt,ut),-.02+c*.1,Qt),this.rotateBone(t,"RightLeg",ut,0,-Qt*.82);const ze=nt*.28+M*.2*g,Ie=-it*.28-M*.2*g;t.bodyYawGroup.updateMatrixWorld(!0),this.lockFootFlatInBody(t,!0,-Ee+ze,nt*.14),this.lockFootFlatInBody(t,!1,Ee+Ie,it*.14);const gs=Math.sin(this.polePlantTimer/.48*Math.PI)*.72,is=this.polePlantSide<0?gs:0,vs=this.polePlantSide>0?gs:0,ui=this.counterReach.value,os=this.elbowFollow.value,Ye=Math.sin(s.elapsed*3.1)*.06+e.armMomentum*.28+ui*.148,Us=e.grind*.62+e.air*.3+e.butter*.46+e.brake*.3+N*.34+o*.22+e.popExtend*.46-r*.1,Hs=e.grab*(n===0||n===1?.92:-.32),Os=e.grab*(n===2||n===3?.88:-.3),ns=(1-e.air)*(1-e.grab)*(1-e.grind)*(1-e.butter)*(1-q),Ht=.19*Math.abs(e.edgeVel)+.32*Math.abs(W)+.23*e.brake+.31*Z,Bt=L.clamp(.63-Ht+.37*e.edge-.97*is-.27*e.armMomentum,0,.96),ie=L.clamp(.52-Ht-.33*e.edge-.97*vs+.29*e.armMomentum,0,.96);t.leftRelease&&(t.leftRelease[0]=this.palmCurl[0].step(Bt,s.dt)),t.rightRelease&&(t.rightRelease[0]=this.palmCurl[1].step(ie,s.dt));const _e=(1-_)*(1-o)*(1-e.brake)*(1-c)*(1-H)*(1-Z)*(1-gs)*L.smoothstep(s.speedMs,2,8);this.parallel.update(lt,ut,ns*_e);const as=.1*e.armMomentum+.038*Math.sin(2.16*s.elapsed+.84)+ui*.36,rs=ns*(.048+.19*e.edge*(1-_e)+as*(1-.46*_e))+this.parallel.shoulder,Po=(e.armMomentum*.28-os*.375)*(1-.53*_e*ns)+this.parallel.elbow,Jn=L.clamp(1.06+r*.1-Us+q*.014+o*.08-e.popExtend*.58-is*.28+e.grab*(n<=1?.3:-.38)+Ye,.12,1.32),ta=L.clamp(1.06+r*.1-Us+q*.014+o*.08-e.popExtend*.58-vs*.28+e.grab*(n>=2?.3:-.38)-Ye,.12,1.32);if(this.rotateBone(t,"LeftArm",-(.4-r*.14-Z*.3-q*.4-o*.16+e.popExtend*.82+is+W*.31+Hs+rs),-.12-q*.28+o*.08+Ye*.35,Jn),this.rotateBone(t,"LeftForeArm",-(1.06-r*.22+Z*.092+q*.31-o*.08-e.popExtend*.48+Math.max(0,Hs)*.35-e.grind*.42-e.air*.2-is*.31+Po+e.breathe*1.4-os*.015),-.15,.08),this.rotateBone(t,"RightArm",.4-r*.14-Z*.3-q*.4-o*.16+e.popExtend*.82+vs+W*.31+Os-rs,.12+q*.28-o*.08-Ye*.35,ta),this.rotateBone(t,"RightForeArm",1.06-r*.22+Z*.092+q*.31-o*.08-e.popExtend*.48+Math.max(0,Os)*.35-e.grind*.42-e.air*.2-vs*.31-Po-e.breathe-os*.015,.15,-.08),this.measureBootSolesInStance(t)){const ue=.137+.115*c+.021*o-(this.tmpSoleR.x-this.tmpSoleL.x)*.5;ue>1e-4&&(this.stanceAxis.setFromMatrixColumn(t.stanceGroup.matrixWorld,0).normalize(),this.fitStance(t,"Left",-ue),this.fitStance(t,"Right",ue),this.lockFootFlatInBody(t,!0,-Ee+ze,nt*.14),this.lockFootFlatInBody(t,!1,Ee+Ie,it*.14),this.measureBootSolesInStance(t));const xs=Math.tan(R)*Math.cos(t.stanceGroup.rotation.y),Ws=.5*$t*((this.tmpSoleR.x-this.tmpSoleL.x)*xs+this.tmpSoleR.y-this.tmpSoleL.y);if(Math.abs(Ws)>2e-4){const Jt=t.bones;this.boardLeg.place(Jt.LeftUpLeg,Jt.LeftLeg,Jt.LeftFoot,t.stanceGroup,0,Ws,0),this.boardLeg.place(Jt.RightUpLeg,Jt.RightLeg,Jt.RightFoot,t.stanceGroup,0,-Ws,0),this.measureBootSolesInStance(t)}const Gi=.03,ea=Math.min(this.tmpSoleL.y,this.tmpSoleR.y),ji=(this.tmpSoleL.z+this.tmpSoleR.z)*.5,Vi=Gi-ea;t.bodyYawGroup.position.set(0,Vi,-ji);const Gs=this.tmpSoleL.x,Ao=this.tmpSoleL.y+Vi-Gi,sa=this.tmpSoleL.z-ji,js=this.tmpSoleR.x,Co=this.tmpSoleR.y+Vi-Gi,ia=this.tmpSoleR.z-ji,ws=Math.cos(t.stanceGroup.rotation.y);this.contact.left=Math.min(Gs*ws,js*ws),this.contact.right=Math.max(Gs*ws,js*ws);const oa=Math.atan2(-(this.tmpToeL.x-this.tmpSoleL.x),-(this.tmpToeL.z-this.tmpSoleL.z)),na=Math.atan2(-(this.tmpToeR.x-this.tmpSoleR.x),-(this.tmpToeR.z-this.tmpSoleR.z));if(t.skisGroup){const Jt=t.skiL??t.skisGroup.getObjectByName("ski_L"),Ce=t.skiR??t.skisGroup.getObjectByName("ski_R");Jt&&(Jt.position.set(Gs,Ao,sa),Jt.rotation.set(0,oa,0)),Ce&&(Ce.position.set(js,Co,ia),Ce.rotation.set(0,na,0))}if(!s.wipedOut){const Jt=Math.sin(R),Ce=Math.cos(R),ls=Gs*ws*Jt+Ao*Ce,Rt=js*ws*Jt+Co*Ce,Yi=N*.055*(1-e.air),ys=(-Math.min(ls,Rt)+.008)*(1-e.air);this.trickGroup.position.set(0,ys+Yi+T+z+e.air*.08+C,0)}if(t.poleL&&t.poleR&&t.bones.LeftHand&&t.bones.RightHand){t.bones.LeftHand.getWorldPosition(this.tmpHandL).applyMatrix4(this.tmpInvMat),t.bones.RightHand.getWorldPosition(this.tmpHandR).applyMatrix4(this.tmpInvMat),this.stanceAxis.setFromMatrixColumn(t.stanceGroup.matrixWorld,0).normalize();const Jt=(Ce,ls,Rt)=>{const Yi=this.gripClearance(t,Rt<0?"Left":"Right",Rt,ls),ys=ls.x+Rt*.006,Vs=ls.y-.02,Re=ls.z-.038;Ce.position.set(ys,Vs,Re);let ge=Rt*.46+.48*rs,ve=.08+N*.14,xe=Re+.88+Rt*rs*.78;if(s.airborne||M>.15)ge=Rt*.6,ve=Vs-.52,xe=Re+.82;else if(k>.05&&Rt===(g>0?-1:1))ge=Rt*.42,ve=L.lerp(.14,.03,k),xe=Re+L.lerp(.65,-.24,k);else if(x>.15)ge=Rt*(.68+x*.16),ve=Vs-.32,xe=Re+.58;else{if(this.polePlantTimer>0&&this.polePlantSide===Rt){const oe=Math.sin(this.polePlantTimer/.48*Math.PI);ge=L.lerp(ge,Rt*.44,oe),ve=L.lerp(ve,.03,oe),xe=L.lerp(xe,Re-.22,oe)}const Ze=L.smoothstep(q,.12,.82),Ne=L.lerp(ge,Rt*.38,Ze),ra=L.lerp(ve,Vs-.66,Ze),la=L.lerp(xe,Re+.97,Ze);if(X<.3){const oe=X/.3;ge=Rt*L.lerp(.5,.42,oe),ve=L.lerp(.24,.03,oe),xe=Re+L.lerp(.45,-.3,oe)}else if(X<.72){const oe=(X-.3)/.42;ge=Rt*L.lerp(.42,.52,oe),ve=L.lerp(.03,.14,oe),xe=Re+L.lerp(-.3,.96,oe)}else{const oe=(X-.72)/.28;ge=Rt*L.lerp(.52,.5,oe),ve=L.lerp(.14,.24,oe),xe=Re+L.lerp(.96,.45,oe)}ge=L.lerp(Ne,ge,H),ve=L.lerp(ra,ve,H),xe=L.lerp(la,xe,H)}this.tmpTipPos.set(ge,ve,xe),this.tmpPoleDir.subVectors(this.tmpTipPos,Ce.position).normalize();const Tt=this.tmpPoleDir,di=this.poleInertia[Rt<0?0:1],aa=Rt*(.24+.12*H)*(1-L.smoothstep(Math.abs(Tt.z),0,.45));if(Tt.x+=aa,Tt.normalize(),di.lengthSq()>.5){const Ze=Math.min(.045,s.dt),Ne=Math.min(1,Math.max(1e-4,Ze)*5.6/Math.max(.001,Tt.angleTo(di)));Tt.lerp(di,1-Math.min(Ne,1-Math.exp(-Ze*18))).normalize()}const Ys=Math.sin(R)*Math.cos(t.stanceGroup.rotation.y),bs=Math.cos(R),qe=(.025-this.trickGroup.position.y-ys*Ys-Vs*bs)/1.18,Xi=Tt.x*Ys+Tt.y*bs;Xi<qe&&qe<0&&e.air<.1&&!s.wipedOut&&(Tt.x-=Xi*Ys,Tt.y-=Xi*bs,Tt.lengthSq()<1e-4&&(Tt.z=1),Tt.setLength(Math.sqrt(Math.max(0,1-qe*qe))),Tt.x+=qe*Ys,Tt.y+=qe*bs,Tt.normalize());const Ro=Math.max((Yi-ys*Rt)/.59,((Rt<0?-Gs:js)+.141-ys*Rt)/1.06);if(Tt.x*Rt<Ro){Tt.x=Rt*Math.min(.73,Ro);const Ze=Tt.x*Ys,Ne=Math.sqrt(Math.max(0,1-Tt.x*Tt.x));Tt.y=Math.max(-Ne,Math.min(Ne,Tt.y)),qe<0&&e.air<.1&&!s.wipedOut&&bs>.1&&(Tt.y=Math.min(Ne,Math.max(Tt.y,(qe-Ze)/bs))),Tt.z=(Tt.z<0?-1:1)*Math.sqrt(Math.max(0,Ne*Ne-Tt.y*Tt.y))}di.copy(Tt),this.fitGrip(t,Rt<0?"Left":"Right",Ce,ls,Tt)};Jt(t.poleL,this.tmpHandL,-1),Jt(t.poleR,this.tmpHandR,1)}}}animateSnowboarder(t,s,e){const i=s.preferredStance==="goofy"!=!!s.ridingSwitch,n=this.wasAirborne&&!s.airborne&&i!==this.prevBoardGoofyTarget;!this.stanceInitialized||n?this.boardGoofyProgress=i?1:0:i!==this.prevBoardGoofyTarget&&(this.boardRevertDir=1,this.kneeSpring.impulse(2.2),this.armWaveSpring.impulse((i?1:-1)*2.5)),this.prevBoardGoofyTarget=i;const o=s.dt/.78;i?this.boardGoofyProgress=Math.min(1,this.boardGoofyProgress+o):this.boardGoofyProgress=Math.max(0,this.boardGoofyProgress-o);const r=this.smootherstep(this.boardGoofyProgress),a=Math.sin(r*Math.PI),l=1-2*r,c=i?this.boardRevertDir:-this.boardRevertDir;t.stanceGroup.rotation.y=r*Math.PI*this.boardRevertDir,t.bodyYawGroup.rotation.y=-Math.PI*.5;const h=s.technique==="carve"?1.25:.96,u=s.grabVariant,d=e.ollie*(1-e.air),m=e.edge*(l>=0?1:-1)>0,p=(1-L.smoothstep(s.speedMs,2.5,9))*(1-e.tuck)*(1-e.brake)*(1-e.air)*(1-d),f=this.aeroBlend.step(L.smoothstep(s.speedMs,10.5,16.5),s.dt),g=e.tuck*f*(1-e.air),x=L.clamp(-e.edge*(.46+e.speedFactor*.28)*h,-.82,.82),w=e.brake*1.18,v=e.grind*1.28,b=s.butterVariant??0,S=s.butterProgress??0,M=s.butterDir??1,k=e.butter*(1-e.air),P=b===0,A=b===1,z=b===2,T=b===3,R=T&&S>.36&&S<.84?Math.sin((S-.36)/.48*Math.PI):0,C=T&&S<=.38?Math.sin(S/.38*Math.PI*.72):0,B=P?k*.44:A?-k*.48:z?k*.38:T?C*.44-R*.12:0,D=z?-M*k*.24:P?-M*k*.14:A?M*k*.12:0,E=R*.36,F=Math.abs(Math.sin(B))*.6,I=x*(1-e.air*.68)*(1-e.grind)*(1-a*.55)*(1-k*.65),_=u===1,N=u===2,Y=u===3,V=e.grab*(_?.52:N?-.38:Y?.22:.36),H=e.grab*e.air*(_?.4:N?-.24:.22);if(s.wipedOut){const Ht=s.wipeoutTime;let Bt=1;Ht<.3?Bt=L.smoothstep(Ht,0,.3):Ht>.85&&(Bt=1-L.smoothstep(Ht,.85,1.25));const ie=e.edge>=0?1:-1;this.trickGroup.position.set(0,.24*Bt,0),this.trickGroup.rotation.order="YXZ",this.trickGroup.rotation.set(-.38*Bt,ie*.72*Bt,ie*1.42*Bt)}else{const Ht=Math.abs(s.airFlipPitch)>.25?.14:0,Bt=a*.062*(1-e.air),ie=Math.abs(Math.sin(I))*.125*(1-e.air)+F+E+Bt;this.trickGroup.position.set(0,ie+e.air*.08+Ht,0),this.trickGroup.rotation.order="YXZ",this.trickGroup.rotation.set(s.airFlipPitch+B+e.air*.12,w+v+s.airSpinYaw+s.butterSpinYaw+V,I+H+D)}const X=1-d*.88,W=e.tuck*X,K=g*X,Z=Math.abs(s.airFlipPitch)>.3?.6:0,q=Math.sin(s.elapsed*2.6)*.045*(1-e.air),j=a*.16,O=.68-p*.2+e.kneeFlex*.82+K*.141+q-j-e.popExtend*.86+e.air*(.32+e.grab*(_?.92:Y?.55:.82)+Z)*(1-e.popExtend*.75),G=m?0:Math.abs(e.edge)*.3,J=m?Math.abs(e.edge)*.24:0,Q=.1-p*.05+K*.063+d*.1-e.popExtend*.14+G*.3*(1-d*.45)-J*.18-(_?e.grab*.22:0),$=d*.67+R*.36,tt=d*.73+R*.5,at=((A?k*.34:P||z?-k*.32:-C*.28)+d*.07+(Y?e.grab*.28:0))*(1-a),nt=L.clamp(O*.6+W*.083+K*.078+$+G*.38-at*.65,.08,1.62),it=L.clamp(O*1.14+tt+G*.6+J*.32-at*1.05,.12,2.28),ot=L.clamp(O*.6+W*.083+K*.078+$+G*.38+at*.45,.08,1.62),rt=L.clamp(O*1.14+tt+G*.6+J*.32+at*.75,.12,2.28);t.bones.Hips&&t.bones.Hips.position.set(t.restHipsPos.x,t.restHipsPos.y,t.restHipsPos.z+e.snowChatter),t.bodyYawGroup.position.set(0,0,0);const dt=Math.sin(s.elapsed*.82)*.2*p,lt=z?k*.52:A?-k*.16:P?k*.18:0,mt=.093-p*.041+W*.096+K*.079-d*.06-e.popExtend*.16+G*.25*(1-d*.45)+e.grab*(_?.18:.56)+lt+Z*.28,ut=mt+d*.02+e.breathe+.58*this.spineLoad.value,ft=mt*.82-d*.045,yt=mt*.55-d*.055-e.breathe+.34*this.shoulderLoad.value,kt=M*k*(S<.14?-.26:.48),Ct=a*.32*c+kt,zt=l*(.42+e.torsoTwist*.85-e.brake*.45+(_?e.grab*.35:0))+Ct;this.rotateBone(t,"Hips",Q,0,0),this.rotateBone(t,"Spine",ut,zt*.62,x*.28*l),this.rotateBone(t,"Spine1",ft,zt*.48,x*.2*l),this.rotateBone(t,"Spine2",yt,zt*.32,x*.14*l);const Yt=Math.max(0,Q+ut+ft+yt);this.rotateBone(t,"Head",L.clamp(-(.12+Yt*.52),-.95,.25),l*1.12+e.headLook+dt-l*e.brake*.35,x*.26*l),this.rotateBone(t,"LeftShoulder",0,0,e.armMomentum*.14-e.edge*.14),this.rotateBone(t,"RightShoulder",0,0,-e.armMomentum*.14+e.edge*.14);const Kt=at*.32,se=L.degToRad(12),ae=Ht=>{const Bt=Ht*.72;this.rotateBone(t,"LeftUpLeg",-nt,.05,-Ht),this.rotateBone(t,"LeftLeg",it,0,Bt),this.rotateBone(t,"RightUpLeg",-ot,-.05,Ht),this.rotateBone(t,"RightLeg",rt,0,-Bt),t.bodyYawGroup.updateMatrixWorld(!0),this.lockFootFlatInBody(t,!0,se,Kt),this.lockFootFlatInBody(t,!1,-se,Kt)};let re=L.clamp(.3+O*.11+d*.14,.26,.64);if(ae(re),this.measureBootSolesInStance(t)){const Bt=.25-Math.abs(this.tmpSoleR.z-this.tmpSoleL.z)*.5;Math.abs(Bt)>.004&&(re=L.clamp(re+Bt*1.95,.22,.7),ae(re))}const Te=.038+.054*Math.tanh(Math.abs(e.edgeVel)*.78)-.132*Math.abs(e.edge)-.082*e.brake-.032*Math.tanh(this.kneeSpring.velocity*.84),$t=this.boardTransfer.step(L.clamp(Te,-.089,.092)*l,s.dt),Ut=1-L.smoothstep(Math.max(e.air,e.grab,k,e.grind,a),0,.46);if(Ut>1e-5&&this.measureBootSolesInStance(t)){const Ht=this.tmpSoleL,Bt=this.tmpSoleR,ie=t.bones,_e=(Bt.x-Ht.x)*.5*Ut,as=(Bt.y-Ht.y)*.5*Ut,rs=((Bt.z-Ht.z)*.5-.25)*Ut,Wi=Ut*$t*L.smoothstep(Math.min(it,rt),.35,.84);this.boardLeg.place(ie.LeftUpLeg,ie.LeftLeg,ie.LeftFoot,t.stanceGroup,_e,as,rs+Wi,-Ut),this.boardLeg.place(ie.RightUpLeg,ie.RightLeg,ie.RightFoot,t.stanceGroup,-_e,-as,-rs+Wi,Ut)}const Qt=this.counterReach.value,Ee=this.elbowFollow.value,ze=Math.sin(s.elapsed*2.8)*.08+e.armMomentum*.42+Qt*.51,Ie=m?Math.abs(e.edge)*.48:0,gs=.57*this.shoulderLoad.value+e.grind*.54+e.butter*.42+e.brake*.36+a*.38+d*.22+e.popExtend*.58+Math.abs(e.edge)*.18-p*.08,is=z?k*.72:0,vs=A?k*.46:0,ui=P?k*.42:0,os=e.grab*(_?.96:-.45)+is-vs,Ye=e.grab*(_?-.52:.94)+is-ui;this.rotateBone(t,"LeftArm",-.26-Qt*.31-e.edge*.38-os-Ie*.45+K*.15+d*.1+e.popExtend*.58,.08+ze*.35,L.clamp(.86+p*.08-gs+K*.055+d*.14-e.popExtend*.5+e.grab*(_?.48:-.42)+Ie*.28+ze*.35,.1,1.28)),this.rotateBone(t,"LeftForeArm",-(.84-p*.18+K*.38-d*.12-e.popExtend*.42+Math.max(0,os)*.52-e.grind*.35+e.edge*.24+e.armMomentum*.32+e.breathe*1.6-Ee*.31),-.12,.06),this.rotateBone(t,"RightArm",.24-Qt*.34-e.edge*.36+Ye-K*.13-d*.1-e.popExtend*.58,-.08-ze*.35,L.clamp(.78+p*.08-gs+K*.045+d*.14-e.popExtend*.5+e.grab*(_?-.46:.46)-ze*.35,.1,1.28)),this.rotateBone(t,"RightForeArm",.78-p*.18+K*.42-d*.12-e.popExtend*.42+Math.max(0,Ye)*.48-e.grind*.32-e.edge*.27-e.armMomentum*.31-e.breathe*1.5+Ee*.44,.12,-.06);const Us=L.clamp(e.edgeVel*.22+e.edge*.29,-.48,.48),Hs=this.palmCurl[0].step(L.clamp(.37+Us+.64*Math.max(0,os)+.16*K,0,1),s.dt),Os=this.palmCurl[1].step(L.clamp(.32-Us+.64*Math.max(0,Ye)+.17*K,0,1),s.dt);this.rotateBone(t,"LeftHand",.07+.17*e.armMomentum,.14-.35*Hs,.23-.48*Hs),this.rotateBone(t,"RightHand",-.06+.16*e.armMomentum,-.13+.35*Os,-.22+.48*Os);let ns=0;if(this.measureBootSolesInStance(t)){const Bt=(this.tmpSoleL.x+this.tmpSoleR.x)*.5,ie=(this.tmpSoleL.y+this.tmpSoleR.y)*.5,_e=(this.tmpSoleL.z+this.tmpSoleR.z)*.5;t.bodyYawGroup.position.set(-Bt,.032-ie,-_e);const as=this.tmpSoleR.z-this.tmpSoleL.z;Math.abs(as)>.15&&(ns=L.clamp(Math.atan2(this.tmpSoleL.y-this.tmpSoleR.y,as),-.35,.35))}t.boardGroup&&(t.boardGroup.position.set(0,.032*(1-Math.cos(ns)),0),t.boardGroup.rotation.set(ns,0,0))}}class rh{constructor(t,s,e){this.terrain=t,this.park=s,this.collisions=e}pos=new U;vel=new U;headingRad=0;edgeAngle=0;airborne=!1;airTime=0;landingImpact=0;style="snowboard";preferredStance="regular";ridingSwitch=!1;technique="carve";autoCruise=!1;airFlipPitch=0;airSpinYaw=0;grabbing=!1;grabVariant=0;grinding=!1;buttering=0;butterSpinYaw=0;butterVariant=0;butterProgress=0;butterDir=1;ollieCharge=0;wipedOut=!1;wipeoutTime=0;activeRail=null;railCooldown=0;prevJumpHeld=!1;airStartY=0;airTotalSpinDeg=0;airTotalFlipDeg=0;airFlipSignedDeg=0;airGrabTime=0;poleElapsed=0;grindTime=0;butterSpinActive=!1;butterSpinDir=1;butterEntryTag="顺势平花";lastNeutralButterDir=-1;butterChainCount=0;butterCooldown=0;totalScore=0;comboMultiplier=1;comboDecayTimer=0;bannerSeq=1;lastBanner=null;bannerTimer=0;startElevationM=1300;totalDistanceM=0;activeTrail=null;allTrails=[];resortShortName="雪场";liftTerminals=[];trailGrid=new Map;trailGridCell=96;cruiseIndex=0;cruisePhase=0;lastSlopeChangeRate=0;airHeight=0;normalTmp=new U(0,1,0);gravity=13.6;crowdCollider=null;skiJumps=null;onJumpInrun=null;jumpFlightHill=null;halfpipeAir=!1;jumpFlightDistM=0;lastJumpLandingDistM=0;carveHoldSec=0;carveActiveSign=0;carveChain=0;carveDecaySec=0;weatherPowderDrag=0;weatherWindX=0;weatherWindZ=0;setSkiJumpSystem(t){this.skiJumps=t}isOnJumpInrun(){return this.onJumpInrun!==null}getJumpInrunNormal(t=new U){if(!this.onJumpInrun||!this.skiJumps)return null;const s=this.onJumpInrun,e=(this.pos.x-s.lipX)*s.fx+(this.pos.z-s.lipZ)*s.fz,i=this.skiJumps.evalInrunSlope(s,Math.min(0,Math.max(-s.inrunLen,e)));return t.set(-i*s.fx,1,-i*s.fz).normalize()}setCrowdCollider(t){this.crowdCollider=t}setWeatherParams(t,s,e){this.weatherPowderDrag=t,this.weatherWindX=s,this.weatherWindZ=e}getTotalScore(){return this.totalScore}consumeLastJumpDistance(){const t=this.lastJumpLandingDistM;return this.lastJumpLandingDistM=0,t}setResortName(t){this.resortShortName=t||"雪场"}setTrails(t,s=[]){this.allTrails=t,this.liftTerminals=[];for(const e of s){if(e.type==="magic_carpet"||e.pylons.length<2)continue;const i=e.pylons[0],n=e.pylons[e.pylons.length-1];this.liftTerminals.push({x:i[0],z:i[2]},{x:n[0],z:n[2]})}this.trailGrid.clear();for(const e of t)for(let i=0;i<e.points.length;i+=2){const n=e.points[i][0],o=e.points[i][2],r=Math.floor(n/this.trailGridCell),a=Math.floor(o/this.trailGridCell),l=`${r},${a}`;let c=this.trailGrid.get(l);c||(c=[],this.trailGrid.set(l,c)),c.push({trail:e,x:n,z:o})}}getGrabName(){return this.style==="ski"?["MUTE GRAB","SAFETY GRAB","JAPAN GRAB","TAIL GRAB"][this.grabVariant]:["INDY GRAB","METHOD AIR","STALEFISH GRAB","TAIL GRAB"][this.grabVariant]}resetTrickAirState(){this.airFlipPitch=0,this.airSpinYaw=0,this.airTotalSpinDeg=0,this.airTotalFlipDeg=0,this.airFlipSignedDeg=0,this.airGrabTime=0,this.grabbing=!1,this.grabVariant=0}awardTrick(t,s,e,i=!1){if(i){this.comboMultiplier=1,this.comboDecayTimer=0,this.lastBanner={id:this.bannerSeq++,title:t,subtitle:s,points:0,failed:!0},this.bannerTimer=2.6;return}const n=Math.round(e*this.comboMultiplier);this.totalScore+=n,this.comboMultiplier=Math.min(5,this.comboMultiplier+1),this.comboDecayTimer=8,this.lastBanner={id:this.bannerSeq++,title:t,subtitle:s,points:n,failed:!1},this.bannerTimer=3}isNearLiftTerminal(t,s,e=14.5){const i=e*e;for(let n=0;n<this.liftTerminals.length;n++){const o=t-this.liftTerminals[n].x,r=s-this.liftTerminals[n].z;if(o*o+r*r<i)return!0}return!1}spawnOnTrail(t,s=.02){this.activeTrail=t,this.onJumpInrun=null,this.jumpFlightHill=null,this.jumpFlightDistM=0;const e=s<=.1?this.skiJumps?.getHillForTrail(t.id)??null:null;if(e){this.onJumpInrun=e,this.pos.set(e.startX,e.startY,e.startZ),this.headingRad=Math.atan2(-e.fx,-e.fz),this.vel.set(e.fx*6.5,e.steepTan*-6.5,e.fz*6.5),this.edgeAngle=0,this.airborne=!1,this.airTime=0,this.landingImpact=0,this.grinding=!1,this.activeRail=null,this.buttering=0,this.butterSpinYaw=0,this.butterSpinActive=!1,this.ollieCharge=0,this.wipedOut=!1,this.wipeoutTime=0,this.resetTrickAirState(),this.startElevationM=e.startY+this.terrain.meta.baseElev,this.totalDistanceM=0,this.cruiseIndex=0,this.cruisePhase=0;return}const i=t.points;let n=Math.min(i.length-2,Math.max(0,Math.floor(s*(i.length-1))));if(s<=.08)for(;n<i.length-5&&(i[n+1][1]>=i[n][1]-.12||this.collisions.isBlocked(i[n][0],i[n][2],3.2)||this.isNearLiftTerminal(i[n][0],i[n][2],16)||this.isNearLiftTerminal(i[n+2][0],i[n+2][2],16)||t.name==="1号道"&&n<6);)n++;if(this.collisions.isBlocked(i[n][0],i[n][2],1.35))for(let S=1;S<i.length;S++){const M=n+S,k=n-S;if(M<i.length-1&&!this.collisions.isBlocked(i[M][0],i[M][2],1.35)){n=M;break}if(k>=0&&!this.collisions.isBlocked(i[k][0],i[k][2],1.35)){n=k;break}}const o=i[n],r=i[Math.min(i.length-1,n+1)],a=i[Math.min(i.length-1,n+2)],l=r[0]-o[0],c=r[2]-o[2],h=a[0]-r[0],u=a[2]-r[2],d=Math.max(.001,Math.hypot(l,c)),m=Math.max(.001,Math.hypot(h,u)),p=(l*h+c*u)/(d*m),f=i.length>6&&p>.88?a:r,g=this.collisions.freePoint(o[0],o[2],this.terrain.meta.worldSize*.465);this.pos.set(g.x,this.terrain.getHeight(g.x,g.z),g.z);const x=f[0]-o[0],w=f[2]-o[2];this.headingRad=Math.atan2(-x,-w);const v=-Math.sin(this.headingRad),b=-Math.cos(this.headingRad);this.vel.set(v*6,0,b*6),this.edgeAngle=0,this.airborne=!1,this.airTime=0,this.landingImpact=0,this.grinding=!1,this.activeRail=null,this.buttering=0,this.butterSpinYaw=0,this.butterProgress=0,this.butterSpinActive=!1,this.ollieCharge=0,this.wipedOut=!1,this.wipeoutTime=0,this.resetTrickAirState(),this.startElevationM=this.terrain.getElevationMeters(this.pos.x,this.pos.z),this.totalDistanceM=0,this.cruiseIndex=n,this.cruisePhase=0}spawnAtWorldPoint(t,s){const e=this.terrain.meta.worldSize*.45,{x:i,z:n}=this.collisions.freePoint(t,s,e),o=this.terrain.getHeight(i,n),r=this.terrain.getNormal(i,n,this.normalTmp,4),a=Math.hypot(r.x,r.z),l=a>.02?r.x/a:-1,c=a>.02?r.z/a:0;this.activeTrail=null,this.onJumpInrun=null,this.jumpFlightHill=null,this.jumpFlightDistM=0,this.autoCruise=!1,this.pos.set(i,o,n),this.headingRad=Math.atan2(-l,-c);const h=-Math.sin(this.headingRad),u=-Math.cos(this.headingRad);this.vel.set(h*5,0,u*5),this.edgeAngle=0,this.airborne=!1,this.airTime=0,this.landingImpact=0,this.grinding=!1,this.activeRail=null,this.buttering=0,this.butterSpinYaw=0,this.butterProgress=0,this.butterSpinActive=!1,this.ollieCharge=0,this.wipedOut=!1,this.wipeoutTime=0,this.resetTrickAirState(),this.startElevationM=this.terrain.getElevationMeters(i,n),this.totalDistanceM=0}boundaryCooldown=0;guardBoundary(t){const s=this.terrain.meta.worldSize*.47-.6;this.boundaryCooldown=Math.max(0,this.boundaryCooldown-t);for(const e of["x","z"]){const i=Math.sign(this.pos[e]),n=s-Math.abs(this.pos[e]),o=i*this.vel[e];if(n>=24||(n<0&&(this.pos[e]=i*s),o<=0))continue;this.boundaryCooldown<=0&&!this.wipedOut&&(this.lastBanner={id:this.bannerSeq++,title:"接近雪场边界",subtitle:"请转向雪场内侧",points:0,failed:!1},this.bannerTimer=2,this.boundaryCooldown=6);const r=1-L.smoothstep(n,0,24);this.vel[e]=i*(n<=.1?-Math.min(4,1+.18*o):o*Math.exp(-t*r*6))}}step(t,s){const e=Math.min(t,.05);if(this.lastSlopeChangeRate=0,this.landingImpact=Math.max(0,this.landingImpact-e*3.8),this.railCooldown=Math.max(0,this.railCooldown-e),this.butterCooldown=Math.max(0,this.butterCooldown-e),this.bannerTimer>0&&(this.bannerTimer-=e,this.bannerTimer<=0&&(this.lastBanner=null)),this.comboDecayTimer>0&&(this.comboDecayTimer-=e,this.comboDecayTimer<=0&&(this.comboMultiplier=1)),this.wipedOut){if(this.wipeoutTime+=e,this.vel.x*=Math.exp(-3.2*e),this.vel.z*=Math.exp(-3.2*e),this.vel.y=0,this.collisions.move(this.pos,this.vel,e,.76,0),this.guardBoundary(e),this.pos.y=this.terrain.getHeight(this.pos.x,this.pos.z),this.wipeoutTime>1.25){this.wipedOut=!1,this.wipeoutTime=0;const D=-Math.sin(this.headingRad),E=-Math.cos(this.headingRad);this.vel.set(D*5,0,E*5),this.guardBoundary(0)}return this.buildTelemetry(0,!1,!1,!1)}const i=(s.left?1:0)-(s.right?1:0),n=s.analogSteer??0;let o=Math.abs(n)>.01?L.clamp(n,-1,1):i;const r=s.analogThrottle??0;let a=(s.tuck||r>.38)&&!this.airborne,l=this.airborne?0:Math.max(s.brake?1:0,r<-.25?Math.min(1,(-r-.25)/.75):0);if((Math.abs(o)>.05||l>.1||s.jump||s.trick)&&(this.autoCruise=!1),this.autoCruise&&this.activeTrail&&this.activeTrail.points.length>2){this.cruisePhase+=e*1.65;const D=this.activeTrail.points;let E=this.cruiseIndex,F=1/0;const I=Math.max(0,this.cruiseIndex-2);for(let at=I;at<D.length;at++){const nt=Math.hypot(D[at][0]-this.pos.x,D[at][2]-this.pos.z);nt<F&&(F=nt,E=at)}this.cruiseIndex=Math.max(this.cruiseIndex,E);const _=Math.min(D.length-1,this.cruiseIndex+2),N=D[_],Y=D[Math.max(0,_-1)],V=N[0]-Y[0],H=N[2]-Y[2],X=Math.max(.1,Math.hypot(V,H)),W=-H/X,K=V/X;let q=Math.atan2(-(N[0]-this.pos.x),-(N[2]-this.pos.z))-this.headingRad;for(;q>Math.PI;)q-=Math.PI*2;for(;q<-Math.PI;)q+=Math.PI*2;const j=L.clamp(1-Math.abs(q)*2.6,0,1),O=this.activeTrail.name.includes("PARK")?1.5:Math.min(7.5,this.activeTrail.width*.18),G=Math.sin(this.cruisePhase)*O*j,J=N[0]+W*G,Q=N[2]+K*G;let tt=Math.atan2(-(J-this.pos.x),-(Q-this.pos.z))-this.headingRad;for(;tt>Math.PI;)tt-=Math.PI*2;for(;tt<-Math.PI;)tt+=Math.PI*2;o=L.clamp(tt*3.4,-1,1);const st=Math.hypot(this.vel.x,this.vel.z);Math.abs(q)>.42&&st>14?l=.45:st>23&&(l=.2),st<13&&Math.abs(q)<.35&&(a=!0),(this.cruiseIndex>=D.length-2||Math.hypot(D[D.length-1][0]-this.pos.x,D[D.length-1][2]-this.pos.z)<28)&&this.spawnOnTrail(this.activeTrail,.02)}const c=this.terrain.getHeight(this.pos.x,this.pos.z),h=this.park.queryHalfpipeWall(this.pos.x,this.pos.z,this.vel.x,this.vel.z),u=!!h?.inPipe,d=this.terrain.getNormal(this.pos.x,this.pos.z,this.normalTmp,u?.75:2.2),p=this.terrain.samplePisteMask(this.pos.x,this.pos.z)>.12||u,f=this.style==="ski",g=this.technique==="freestyle";if(this.onJumpInrun){const D=this.onJumpInrun,E=this.pos.x-D.lipX,F=this.pos.z-D.lipZ,I=E*D.fx+F*D.fz,_=E*D.rx+F*D.rz,N=Math.max(6,Math.hypot(this.vel.x,this.vel.z)),Y=Math.abs(this.skiJumps.evalInrunSlope(D,Math.min(0,I))),V=Y/Math.sqrt(1+Y*Y),H=s.tuck||this.autoCruise?1.18:1,X=(10.5*V*H-(s.brake?7.5:.25))*e,W=L.clamp(N+X,5.5,D.targetSpeedMs*(s.tuck?1.06:.98)),K=I+W*e,Z=L.clamp(_*Math.exp(-3.5*e)-o*1.2*e,-D.deckHalfW+.55,D.deckHalfW-.55);if(this.headingRad=Math.atan2(-D.fx,-D.fz),this.edgeAngle=L.lerp(this.edgeAngle,0,e*10),this.pos.x=D.lipX+D.fx*K+D.rx*Z,this.pos.z=D.lipZ+D.fz*K+D.rz*Z,K>=0){const O=s.jump||this.prevJumpHeld||this.autoCruise?2.45:.45,G=W*D.lipTan+O;return this.pos.y=D.lipY+.05,this.vel.set(D.fx*W,G,D.fz*W),this.onJumpInrun=null,this.jumpFlightHill=D,this.jumpFlightDistM=0,this.airborne=!0,this.airTime=0,this.airStartY=this.pos.y,this.resetTrickAirState(),this.prevJumpHeld=s.jump,this.buildTelemetry(0,!0,!1,!1)}const q=this.skiJumps.evalInrunY(D,K),j=this.skiJumps.evalInrunSlope(D,K);return this.pos.y=q,this.vel.set(D.fx*W,W*j,D.fz*W),this.totalDistanceM+=W*e,this.prevJumpHeld=s.jump,this.buildTelemetry(s.brake?.5:0,!0,!1,!1)}if(this.grinding&&this.activeRail){const D=this.activeRail,E=Math.max(11.5,Math.hypot(this.vel.x,this.vel.z));this.vel.x=D.dirX*E,this.vel.z=D.dirZ*E,this.pos.x+=this.vel.x*e,this.pos.z+=this.vel.z*e;const F=D.bx-D.ax,I=D.bz-D.az,_=((this.pos.x-D.ax)*F+(this.pos.z-D.az)*I)/(F*F+I*I);if(this.grindTime+=e,this.headingRad=Math.atan2(-D.dirX,-D.dirZ),this.edgeAngle=L.lerp(this.edgeAngle,-o*.4,e*8),_>=.99||_<=.01||s.jump){const N=Math.round(450+this.grindTime*550);this.awardTrick(D.name,`${this.grindTime.toFixed(1)}S CLEAN SLIDE`,N),this.grinding=!1,this.activeRail=null,this.railCooldown=.55,this.airborne=!0,this.airTime=0,this.airStartY=this.pos.y,this.vel.y=s.jump?3.8:1.6,this.grindTime=0}else this.pos.x=D.ax+F*_,this.pos.z=D.az+I*_,this.pos.y=D.ay+(D.by-D.ay)*_;return this.prevJumpHeld=s.jump,this.buildTelemetry(0,!1,!1,!p)}if(this.airborne)this.buttering=0,this.butterSpinYaw=0,this.butterProgress=0,this.butterSpinActive=!1;else{const D=Math.hypot(this.vel.x,this.vel.z);if((s.trick||g&&this.butterSpinActive)&&D>5&&!this.butterSpinActive&&this.butterCooldown<=0&&(g||s.trick)){const F=this.preferredStance==="goofy"!==this.ridingSwitch?-1:1;let I,_;Math.abs(o)>.12?(I=o>0?1:-1,f?_=I>0?"左倾切入":"右倾切入":_=this.edgeAngle*F>.06||-o*F>.12?"前刃顺势切入":"后刃顺势切入"):Math.abs(this.edgeAngle)>.08?(I=this.edgeAngle<0?1:-1,f?_=I>0?"左弯顺势":"右弯顺势":_=this.edgeAngle*F>0?"前刃压板切入":"后刃压板切入"):(f?(I=this.lastNeutralButterDir===1?-1:1,this.lastNeutralButterDir=I):(I=this.butterChainCount%2===0?F:F===1?-1:1,this.lastNeutralButterDir=I),_="直滑顺势平花");let N;l>.25?N=1:a?N=this.butterChainCount%2===0?0:3:N=this.butterChainCount%4,this.butterSpinActive=!0,this.butterSpinDir=I,this.butterDir=I,this.butterVariant=N,this.butterEntryTag=_,this.butterProgress=0,this.butterSpinYaw=0}if(this.butterSpinActive){const E=this.butterVariant===2?1.08:this.butterVariant===3?.96:1,F=g?E*.88:E;this.butterProgress=Math.min(1,this.butterProgress+e/F);const I=this.butterProgress,_=I<.14?-Math.sin(I/.14*Math.PI)*.14:0,N=L.clamp((I-.08)/.86,0,1),Y=N*N*N*(N*(N*6-15)+10),V=Y-Math.sin(Y*Math.PI*2)*.055;if(this.butterSpinYaw=this.butterSpinDir*(_+V*Math.PI*2),this.buttering=Math.sin(Math.pow(I,.82)*Math.PI),this.butterProgress>=1){this.butterSpinYaw=0,this.butterProgress=0,this.buttering=0,this.butterSpinActive=!1,this.butterCooldown=.45,this.butterChainCount+=1;const X=this.preferredStance==="goofy"!==this.ridingSwitch?-1:1,K=this.butterSpinDir*X>0?"FS":"BS",Z=this.butterSpinDir>0?"左转":"右转";let q,j=680;f?this.butterVariant===0?q=`双板压板头 ${Z} NOSE BUTTER 360°`:this.butterVariant===1?q=`双板翘板头 ${Z} TAIL WHEELIE 360°`:this.butterVariant===2?(q=`双板单脚剪刀 ${Z} SCISSOR BUTTER 360°`,j=760):(q=`双板点杖弹跳 ${Z} POLE-POP 360°`,j=780):this.butterVariant===0?q=`单板板头压板 ${K} NOSE PRESS 360°`:this.butterVariant===1?q=`单板翘头轮滑 ${K} TAIL WHEELIE 360°`:this.butterVariant===2?(q=`单板三点摸雪 ${K} TRIPOD 360°`,j=780):(q=`单板点板弹跳 ${K} NOLLIE POP 360°`,j=760),this.awardTrick(q,`${this.butterEntryTag} · GROUND FREESTYLE`,j)}}else this.buttering=L.lerp(this.buttering,0,e*10)}const x=Math.hypot(this.vel.x,this.vel.z),w=(f?1.42:1.28)*(g?1.12:1),v=f?p?.022:.048:p?.026:.03,b=a?55e-5:.00112,S=-o,M=o!==0?f?4.6:4:f?5.6:4.8;if(this.edgeAngle=L.lerp(this.edgeAngle,S,Math.min(1,e*M)),this.airborne)if(this.jumpFlightHill){const D=s.tuck?-.32:-.2;if(this.airFlipPitch=L.lerp(this.airFlipPitch,D,Math.min(1,e*6.5)),this.airSpinYaw=L.lerp(this.airSpinYaw,0,Math.min(1,e*6.5)),o!==0){const E=this.jumpFlightHill;this.vel.x-=E.rx*o*2.2*e,this.vel.z-=E.rz*o*2.2*e}s.trick?(this.grabbing=!0,this.grabVariant=0,this.airGrabTime+=e):this.grabbing=!1}else{const D=g?7.6:6.4,E=g?7.8:6.8,F=!!(s.shiftMod&&s.tuck||s.flipFwd),I=!!(s.shiftMod&&s.brake||s.flipBack);if(this.autoCruise&&this.airTime>.12)this.grabbing=!0,this.grabVariant=Math.floor(this.totalDistanceM/120)%4,this.airGrabTime+=e;else{if(o!==0){const _=o*D*e;this.airSpinYaw+=_,this.airTotalSpinDeg+=Math.abs(L.radToDeg(_))}if(F){const _=-E*e;this.airFlipPitch+=_,this.airFlipSignedDeg+=L.radToDeg(_),this.airTotalFlipDeg+=Math.abs(L.radToDeg(_))}else if(I&&!s.trick){const _=E*e;this.airFlipPitch+=_,this.airFlipSignedDeg+=L.radToDeg(_),this.airTotalFlipDeg+=Math.abs(L.radToDeg(_))}else if(this.airTotalFlipDeg<=35){const _=s.tuck?-.14:s.brake?.1:0;this.airFlipPitch=L.lerp(this.airFlipPitch,_,Math.min(1,e*8.5))}s.trick?(this.grabbing||(s.left?this.grabVariant=1:s.right?this.grabVariant=2:s.brake?this.grabVariant=3:this.grabVariant=0),this.grabbing=!0,this.airGrabTime+=e):this.grabbing=!1}}else{const D=.52+Math.min(.56,x/20);this.headingRad+=-this.edgeAngle*w*D*e}const k=new U(-Math.sin(this.headingRad),0,-Math.cos(this.headingRad)),P=new U(Math.cos(this.headingRad),0,-Math.sin(this.headingRad));let A=0;if(this.airborne?this.ollieCharge=0:s.jump?this.ollieCharge=Math.min(1,this.ollieCharge+e*1.95):this.prevJumpHeld&&this.ollieCharge>.02?(A=(g?3.2:2.75)+this.ollieCharge*(g?1.85:1.45),this.ollieCharge=0):this.ollieCharge=Math.max(0,this.ollieCharge-e*6),this.prevJumpHeld=s.jump,this.airborne){this.airTime+=e;const D=this.jumpFlightHill?7.6:this.halfpipeAir?11.8:this.gravity;this.vel.y-=D*e;const E=this.jumpFlightHill?.015:.05;if(this.vel.x=this.vel.x*Math.exp(-E*e)+this.weatherWindX*.08*e,this.vel.z=this.vel.z*Math.exp(-E*e)+this.weatherWindZ*.08*e,this.jumpFlightHill){const I=this.jumpFlightHill;this.jumpFlightDistM=Math.max(0,(this.pos.x-I.lipX)*I.fx+(this.pos.z-I.lipZ)*I.fz)}if(!!!(s.shiftMod&&(s.tuck||s.brake)||s.flipFwd||s.flipBack)&&!this.jumpFlightHill&&this.airTotalFlipDeg>35){const I=Math.round(this.airFlipPitch/(Math.PI*2))*(Math.PI*2),_=Math.max(0,this.pos.y-c),N=this.vel.y<-.5?_/-this.vel.y:1.5;if(Math.abs(I-this.airFlipPitch)<1.35){const Y=N<.42?14.5:7.8;this.airFlipPitch=L.lerp(this.airFlipPitch,I,Math.min(1,e*Y))}}if(this.railCooldown<=0&&this.airTime>.08){const I=this.park.checkRailGrind(this.pos,this.vel.y);if(I)return this.grinding=!0,this.activeRail=I.rail,this.grindTime=0,this.airborne=!1,this.pos.set(I.snapX,I.snapY,I.snapZ),this.vel.y=0,this.resetTrickAirState(),this.buildTelemetry(0,!1,!1,!p)}}else{this.halfpipeAir=!1;const D=new U(0,-this.gravity,0),E=D.dot(d),F=D.clone().addScaledVector(d,-E);if(h&&h.inPipe&&h.wallEnv>.25){const X=h.onWall?1.06:1;this.vel.addScaledVector(F,e*X);const W=this.vel.dot(d);this.vel.addScaledVector(d,-W);const K=this.vel.length();if(l<=.1&&K>1){let it=0;h.onWall&&h.outwardSpeed<-.8&&K<18.5?it=(a?3:2.1)*h.wallEnv:!h.onWall&&a&&K<15.5?it=2:a&&K<13&&(it=1.4),it>0&&this.vel.addScaledVector(this.vel,it*e/K)}const Z=this.vel.x*k.x+this.vel.z*k.z,q=this.vel.x*P.x+this.vel.z*P.z,j=h.onWall?L.lerp(1,.28,h.wallU):.85,O=(l>.1?2.2:f?4.8:4.2)*j,G=q*Math.exp(-O*e),J=Math.abs(q-G)*(l>.1?0:.55);let Q=Z+(Z>=0?J:-J*.4);const $=h.isNatural?.024:.011,tt=Math.hypot(Q,G),st=$*this.gravity+.0014*tt*tt+l*14.5;Q>=0?Q=Math.max(0,Q-st*e):Q=Math.min(0,Q+st*e);const at=a?20.5:18.2;Math.abs(Q)>at&&(Q=Math.sign(Q)*L.lerp(Math.abs(Q),at,e*3.2)),this.vel.x=k.x*Q+P.x*G,this.vel.z=k.z*Q+P.z*G;const nt=Math.hypot(this.vel.x,this.vel.z);if(h.onWall&&h.wallU>.3&&nt>3.5&&Math.abs(o)<.25){let ot=Math.atan2(-this.vel.x,-this.vel.z)-this.headingRad;for(;ot>Math.PI;)ot-=Math.PI*2;for(;ot<-Math.PI;)ot+=Math.PI*2;this.headingRad+=ot*Math.min(1,e*(1.8+h.wallU*2.8))}}else{this.vel.addScaledVector(F,e),a&&x<(f?14.5:11.5)&&this.vel.addScaledVector(k,(f?5.8:3.8)*e);const X=this.vel.x*k.x+this.vel.z*k.z,W=this.vel.x*P.x+this.vel.z*P.z,K=l>.1?2:g?4.6:f?7.6:6,Z=W*Math.exp(-K*e),q=Math.abs(W-Z)*(l>.1?0:g?.18:.3);let j=X+q;const O=Math.hypot(j,Z),G=Math.abs(this.edgeAngle)*(this.technique==="carve"?.024:.036),J=l*(f?14:16.5);this.poleElapsed+=e;const Q=f&&a&&!this.ridingSwitch&&O<16.5?(2.2+2.4*Math.max(0,Math.sin(this.poleElapsed*9.6)))*(1-O/18):0,$=(v+G)*this.gravity+b*O*O+J;j>=0?j=Math.max(0,j+Q*e-$*e):j=Math.min(0,j+$*e);const tt=a?f?32:29:f?26.5:24.5;j>tt&&(j=L.lerp(j,tt,e*2.5)),this.vel.x=k.x*j+P.x*Z,this.vel.z=k.z*j+P.z*Z}const I=this.pos.x+this.vel.x*e,_=this.pos.z+this.vel.z*e,Y=(this.terrain.getHeight(I,_)-c)/Math.max(.001,e);this.lastSlopeChangeRate=$c(this.terrain,this.pos.x,this.pos.z,c,this.vel.x,this.vel.z);const V=this.park.queryLipLaunch(this.pos.x,this.pos.z),H=this.park.queryHalfpipeWall(this.pos.x,this.pos.z,this.vel.x,this.vel.z);if(H&&H.onUpperWall&&H.outwardSpeed>3&&(H.wallU>.87||A>0)){this.airborne=!0,this.halfpipeAir=!0,this.airTime=0,this.airStartY=this.pos.y,this.resetTrickAirState();const X=Math.hypot(H.outwardSpeed,Math.max(0,Y)),W=L.clamp(X*.82+A*.55,5,10.4);this.vel.y=W;const K=L.clamp(H.downPipeSpeed,4.8,12.8),Z=L.clamp(1.25+H.outwardSpeed*.16,1.3,2.8);this.vel.x=H.fx*K-H.rx*H.wallSign*Z,this.vel.z=H.fz*K-H.rz*H.wallSign*Z}else if(A>0)if(this.airborne=!0,this.airTime=0,this.airStartY=this.pos.y,this.resetTrickAirState(),V.onLip){const X=Math.max(1.2,Y);this.vel.y=L.clamp(X+A*.72,3.6,7.6)}else this.vel.y=Y*.55+A;else V.onLip&&x>8.5?this.park.queryLipLaunch(this.pos.x+k.x*1.4,this.pos.z+k.z*1.4).onLip?this.vel.y=Y:(this.airborne=!0,this.airTime=0,this.airStartY=this.pos.y,this.resetTrickAirState(),this.vel.y=L.clamp(Math.max(.8,Y)+x*.16,2.4,5.4)):this.vel.y-Y>4.2&&x>15.5?(this.airborne=!0,this.airTime=0,this.airStartY=this.pos.y,this.resetTrickAirState()):this.vel.y=Y}const z=this.pos.x,T=this.pos.z,R=this.airborne?Math.max(0,this.pos.y-c):0,C=this.collisions.move(this.pos,this.vel,e,.55,R);if(C.hitSolid&&C.impactSpeed>17.5&&!this.autoCruise&&(this.wipedOut=!0,this.wipeoutTime=0,this.airborne=!1,this.resetTrickAirState(),this.awardTrick("碰撞摔倒 WIPEOUT","高速撞击障碍物",0,!0)),this.crowdCollider&&!this.wipedOut){const D=this.crowdCollider(this.pos,this.vel,R);D.collided&&(this.collisions.resolve(this.pos,this.vel,.55,R),D.impactSpeed>=12.2&&!this.autoCruise?(this.wipedOut=!0,this.wipeoutTime=0,this.airborne=!1,this.landingImpact=.88,this.resetTrickAirState(),this.awardTrick(D.isPrepSkier?"准备区撞击 WIPEOUT":"雪友碰撞摔倒 WIPEOUT",D.isPrepSkier?"高速冲入出发/山顶准备区":"雪道客流密集 · 未及时避让",0,!0)):D.impactSpeed>=2.2&&(this.landingImpact=Math.max(this.landingImpact,.45),this.lastBanner={id:this.bannerSeq++,title:D.isPrepSkier?"准备区擦碰 PREP ZONE":"雪道擦碰避让 WATCH OUT",subtitle:D.isPrepSkier?"减速通过山顶/道口准备区":"客流密集 · 注意控制车距",points:0,failed:!0},this.bannerTimer=2))}if(this.guardBoundary(e),!this.airborne&&this.weatherPowderDrag>.001){const D=Math.exp(-this.weatherPowderDrag*e);this.vel.x*=D,this.vel.z*=D}const B=this.terrain.getHeight(this.pos.x,this.pos.z);if(this.airHeight=Math.max(0,this.pos.y-B),this.airborne){if(this.pos.y<=B){const D=this.halfpipeAir;this.pos.y=B,this.airborne=!1,this.halfpipeAir=!1,this.landingImpact=Math.min(1,this.airTime*.85);const E=this.park.queryHalfpipeWall(this.pos.x,this.pos.z,this.vel.x,this.vel.z);if(E&&E.onWall){const X=this.terrain.getNormal(this.pos.x,this.pos.z,new U,.75),W=this.vel.dot(X);W<0&&(this.vel.addScaledVector(X,-W),this.vel.multiplyScalar(.94),Math.hypot(this.vel.x,this.vel.z)>3&&(this.headingRad=Math.atan2(-this.vel.x,-this.vel.z))),this.landingImpact*=.65}const F=(this.airFlipPitch%(Math.PI*2)+Math.PI*2)%(Math.PI*2),I=Math.min(F,Math.PI*2-F),_=I>1.38&&this.airTotalFlipDeg>135,N=I<.36&&this.airTotalFlipDeg>=260,Y=(this.airSpinYaw%(Math.PI*2)+Math.PI*3)%(Math.PI*2)-Math.PI,V=Math.abs(Y)>Math.PI*.5;if(V&&!_&&!this.jumpFlightHill&&(this.ridingSwitch=!this.ridingSwitch),this.jumpFlightHill){const X=this.jumpFlightHill,W=Math.round(Math.max(0,(this.pos.x-X.lipX)*X.fx+(this.pos.z-X.lipZ)*X.fz)*10)/10;this.lastJumpLandingDistM=W;const K=W>=X.kPoint,Z=W>=X.hillSize,q=Math.round(W*28+(K?600:0)+(Z?800:0)),j=Z?`超越 HS${X.hillSize} 场地纪录！`:K?`超越 K${X.kPoint} 构造点！`:`目标 K${X.kPoint} 构造点 · 滞空 ${this.airTime.toFixed(1)}S`;this.awardTrick(`K${X.kPoint} 跳台着陆 · ${W.toFixed(1)}M`,j,q),this.jumpFlightHill=null,this.jumpFlightDistM=0}else if(_&&!this.autoCruise)this.wipedOut=!0,this.wipeoutTime=0,this.carveChain=0,this.awardTrick("落地失误 WIPEOUT","未及时松开空翻键回正",0,!0);else if(this.airTime>.42||this.airTotalSpinDeg>130||this.airTotalFlipDeg>240||this.airGrabTime>.15){const X=Math.round(this.airTotalFlipDeg/360),W=Math.round(this.airTotalSpinDeg/180)*180,K=[];let Z=Math.round(this.airTime*300);if(X>=1){const q=this.airFlipSignedDeg<0?"前空翻 FRONTFLIP":"后空翻 BACKFLIP";K.push(X>1?`${X}× ${q}`:q),Z+=X*1200}if(W>=180){const q=V?this.style==="snowboard"?" SWITCH 反脚":" SWITCH 倒滑":"";K.push(`${W}°${q}`),Z+=W*2.5+(V?200:0)}this.airGrabTime>.12&&(K.push(`${this.getGrabName()} 抓板`),Z+=Math.round(450+this.airGrabTime*550)),N&&(K.push("PERFECT STOMP"),Z+=300),K.length===0&&K.push(D?"U型池腾空 HALFPIPE AIR":p?"BIG AIR 腾空":"野雪飞跃 BACKCOUNTRY AIR"),p||(Z=Math.round(Z*1.35)),this.awardTrick(K.join(" + "),`滞空 ${this.airTime.toFixed(1)}S · 落差 ${Math.max(1,Math.round(this.airStartY-this.pos.y))}M`,Z)}const H=V?Y-Math.sign(Y)*Math.PI:Y;this.headingRad+=L.clamp(H,-.42,.42),this.resetTrickAirState(),this.airTime=0}}else if(this.pos.y=B,!this.grinding&&!this.wipedOut&&p&&x>11.8&&l<.08&&Math.abs(this.edgeAngle)>.46){const D=this.edgeAngle>0?1:-1;if(this.carveDecaySec=2.8,D===this.carveActiveSign)this.carveHoldSec+=e;else{if(this.carveHoldSec>=.46&&(this.carveChain++,this.carveChain>=2)){const E=150+Math.min(8,this.carveChain)*65;this.awardTrick(`完美换刃 PERFECT CARVE ×${this.carveChain}`,`立刃 ${Math.round(Math.abs(this.edgeAngle)*52)}° · 节奏刻滑心流`,E)}this.carveActiveSign=D,this.carveHoldSec=e}}else this.carveDecaySec-=e,this.carveDecaySec<=0&&(this.carveChain=0,this.carveHoldSec=0,this.carveActiveSign=0);return this.totalDistanceM+=Math.hypot(this.pos.x-z,this.pos.z-T),this.buildTelemetry(l,a,!1,!p)}buildTelemetry(t,s,e,i){const n=this.terrain.getNormal(this.pos.x,this.pos.z,this.normalTmp),o=L.radToDeg(Math.acos(L.clamp(n.y,-1,1)));let r=this.activeTrail,a=95;const l=Math.floor(this.pos.x/this.trailGridCell),c=Math.floor(this.pos.z/this.trailGridCell);for(let v=-1;v<=1;v++)for(let b=-1;b<=1;b++){const S=this.trailGrid.get(`${l+v},${c+b}`);if(S)for(let M=0;M<S.length;M++){const k=S[M],P=Math.hypot(k.x-this.pos.x,k.z-this.pos.z);P<a&&(a=P,r=k.trail)}}const h=Math.hypot(this.vel.x,this.vel.z),u=this.pos.y+this.terrain.meta.baseElev,d=(L.radToDeg(-this.headingRad)%360+360)%360,m=!!(r&&(r.name.includes("PARK")||r.name.includes("公园")||r.pisteType==="snow_park"||r.pisteType==="ski_jump"||r.pisteType==="halfpipe")),p=!!(r&&r.grooming!=="backcountry"&&a<Math.max(24,r.width*.65)),f=!m&&!p&&(!!(r&&r.grooming==="backcountry"&&a<85)||i&&a>34);let g="",x=0;if(this.grinding&&this.activeRail)g=`${this.activeRail.name} · ${this.grindTime.toFixed(1)}S`,x=Math.round(450+this.grindTime*550);else if(this.onJumpInrun)g=`K${this.onJumpInrun.kPoint} 高架助滑道 · [SPACE] 起跳`,x=0;else if(this.jumpFlightHill&&this.airborne)g=`K${this.jumpFlightHill.kPoint} 空中滑翔 · ${this.jumpFlightDistM.toFixed(1)}M`,x=Math.round(this.jumpFlightDistM*28);else if(this.airborne&&this.airTime>.15){const v=[];this.airTotalFlipDeg>110&&v.push(this.airFlipSignedDeg<0?"前空翻 FRONTFLIP":"后空翻 BACKFLIP"),this.airTotalSpinDeg>100&&v.push(`${Math.round(this.airTotalSpinDeg/90)*90}°`),this.grabbing&&v.push(this.getGrabName()),g=v.length>0?v.join(" + "):`AIR ${this.airTime.toFixed(1)}S`,x=Math.round(this.airTime*300+this.airTotalSpinDeg*2+this.airTotalFlipDeg*3.2+this.airGrabTime*500)}else if(this.buttering>.25){const v=this.preferredStance==="goofy"!==this.ridingSwitch,b=this.butterSpinDir*(v?-1:1)>0?"FS":"BS";this.style==="ski"?g=["NOSE BUTTER 压板头","TAIL WHEELIE 翘板头","SCISSOR 单脚剪刀腿","POLE-POP 点杖弹跳"][this.butterVariant]:g=[`${b} NOSE PRESS 压板头`,`${b} TAIL WHEELIE 翘板头`,`${b} TRIPOD 三点摸雪`,`${b} NOLLIE POP 点板弹跳`][this.butterVariant],x=this.butterVariant>=2?420:360}const w=this.preferredStance==="goofy"!==this.ridingSwitch?"goofy":"regular";return{speedKmh:Math.round(h*3.6),elevationM:Math.round(u),slopeDeg:Math.round(o*10)/10,verticalDroppedM:Math.max(0,Math.round(this.startElevationM-u)),distanceM:Math.round(this.totalDistanceM),edgeAngleDeg:Math.round(Math.abs(this.edgeAngle)*52),airborne:this.airborne,airTimeSec:Math.round(this.airTime*10)/10,grinding:this.grinding,buttering:this.buttering>.35,wipedOut:this.wipedOut,inBackcountry:f,inPark:m,ollieCharge:this.ollieCharge,liveTrickText:g,liveTrickPoints:x,totalScore:this.totalScore,comboMultiplier:this.comboMultiplier,lastBanner:this.lastBanner,currentTrailName:a<85&&r?r.name:`${this.resortShortName}野雪区 BACKCOUNTRY`,currentTrailDiff:a<85&&r?r.difficulty:"expert",headingDeg:Math.round(d),posX:this.pos.x,posZ:this.pos.z,carvingIntensity:Math.abs(this.edgeAngle)*Math.min(1,h/16),brakingIntensity:t*Math.min(1,h/8),tucking:s,airFlipDeg:this.airborne&&this.airTotalFlipDeg>35?Math.round((L.radToDeg(this.airFlipPitch)%360+360)%360):0,stompReady:(()=>{if(!this.airborne||this.airTotalFlipDeg<=35)return!0;const v=(this.airFlipPitch%(Math.PI*2)+Math.PI*2)%(Math.PI*2);return Math.min(v,Math.PI*2-v)<.95})(),carveChain:this.carveChain,ridingSwitch:this.ridingSwitch,effectiveStance:w}}}const ce=[[-1.4,.002,-.14,.88,0],[-1,.015,.05,.95,.75],[-.69,.004,.15,.63,.56],[.46,.004,-.17,.65,.53],[1,.015,-.05,.95,.75],[1.4,.002,.14,.88,0]],Ps=384,ye=ce.length*2,zo=3,He=ye*2+zo*5,lh=(ce.length-1)*12+zo*12;function hs(y){let t=Math.imul(y^y>>>16,2146121005);return t=Math.imul(t^t>>>15,2221713035),((t^t>>>16)>>>0)/4294967296}const cn=[1,.16,-.83,-.31,.14],hn=[.12,-.92,-.28,1,-.23];class ch{constructor(t){this.terrain=t;const s=new St,e=new Float32Array(Ps*He*4),i=[];for(let n=0;n<Ps*He;n++){const o=n%He;if(o>=2*ye){const c=(o-2*ye)%5;c===0&&i.push(n,n+1,n+4,n+1,n+2,n+4,n+2,n+3,n+4,n+3,n,n+4),c===4?e.set([.974,.98,1,2],n*4):e.set([.69,.76,.87,1.012],n*4);continue}const r=o%ce.length,[,,,a,l]=ce[r];e.set([a*.77,a*.84,a*.88,l],n*4),n%He<ye&&r<ce.length-1&&i.push(n,n+1,n+ye,n+ye,n+1,n+ye+1)}s.setIndex(i),s.setAttribute("position",this.position.setUsage(Vt)),s.setAttribute("normal",this.normal.setUsage(Vt)),s.setAttribute("color",new wt(e,4)),s.setDrawRange(0,0),this.mesh=new et(s,new ht({vertexColors:!0,transparent:!0,roughness:.97,depthWrite:!1,side:It,forceSinglePass:!0,polygonOffset:!0,polygonOffsetFactor:-1})),this.mesh.material.onBeforeCompile=n=>{n.uniforms.uSnowBits={value:ms()},n.fragmentShader=`uniform sampler2D uSnowBits;
`+n.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        vec3 flake = texture2D(uSnowBits,vTlWorldPos.xz*.69).rgb;
        float patchWear = texture2D(uSnowBits,vTlWorldPos.xz*.056).g;
        float crumble = smoothstep(.31,.66,flake.g*.54+patchWear*.46);
        float grains = texture2D(uSnowBits,vTlWorldPos.xz*1.93).g;
        diffuseColor.rgb *= .76+.26*flake.r+.26*grains;
        float breakup=smoothstep(.19,.64,grains*.55+crumble*.45);
        float crumbs=smoothstep(.36,.68,patchWear*.5+grains*.29+flake.r*.21);
        float compact=diffuseColor.a*(.105+.62*crumbs)*(.29+.82*breakup);
        float loose=smoothstep(1.02,1.79,diffuseColor.a+.27*(crumble-.5)+.54*(grains-.51));
        loose*=.51+.42*flake.r;
        diffuseColor.a=mix(min(compact,.46),loose,step(1.,diffuseColor.a))
          *(1.-smoothstep(12.,54.,length(vViewPosition)));
      `).replace("#include <opaque_fragment>",`
        // Narrow triangles may nearly graze the camera at a high edge
        // angle. Reject non-finite samples before alpha compositing.
        if(!all(greaterThanEqual(outgoingLight,vec3(0.))))discard;
        #include <opaque_fragment>`)},this.mesh.receiveShadow=!0,this.mesh.frustumCulled=!1,this.mesh.userData.noAO=!0}mesh;last=new U;slope=new U;edge=new Float32Array(ye*6);coverage=new Float32Array(ye);position=new wt(new Float32Array(Ps*He*3),3);normal=new wt(new Float32Array(Ps*He*3),3);cursor=0;count=0;connected=!1;runLength=0;style;break(){this.connected=!1,this.runLength=0}clear(){this.terrain.imprint?.clear(),this.break(),this.count=this.cursor=0,this.mesh.geometry.setDrawRange(0,0)}stamp(t,s,e,i,n=0,o=-.12,r=.12){this.style!==e&&this.break(),this.style=e;const a=this.last.distanceToSquared(t);if(this.connected&&a<.04)return;const l=this.connected&&a<25,c=this.cursor*He,h=Math.sqrt(a),u=this.runLength;this.runLength=l?u+h:0;const d=this.mesh.geometry.getAttribute("color"),m=Math.cos(s),p=-Math.sin(s),f=e==="ski",g=Math.tanh(Math.abs(n)*3.6),x=l?Math.abs((t.x-this.last.x)*m+(t.z-this.last.z)*p)/h:0;this.terrain.imprint?.stamp(t.x,t.z,m,p,f,o,r,n,x,i,l);const w=Ai(t.x,t.z),v=.39*Math.sin(t.x*13.7+t.z*21.3)+1.22*(w-.5),b=(f?.039:.077)*(1-.8*g)*(1+.44*v)+Math.min(f?.081:.174,x*(f?.23:.41)),S=(f?.038:.113)*Math.tanh(n*4.2),M=this.terrain.getNormal(t.x,t.z,this.slope,.34),k=this.terrain.getHeight(t.x,t.z),P=Math.abs(k-t.y)<.25;for(let A=0;A<ye;A++){const[z,T,R]=ce[!f&&A>=ce.length?0:A%ce.length],C=Math.tanh(n*4)*(f?A<ce.length?1:-1:0),B=Math.max(0,-z*Math.tanh(n*3.1)),D=Math.sin(t.z*12.65+t.x*8.41+z*5.5+(A<ce.length?0:4.03)),E=B*(.011+.062*i+.076*x)*(.39+1.21*w)*(1+.71*D),F=z*(b*(1+.29*C+.23*D)+E),I=f?(A<ce.length?o:r)+S*.65+F:A<ce.length?S+F:0,_=t.x+m*I,N=t.z+p*I,V=(P?this.terrain.getHeight(_,N):t.y-(M.x*m+M.z*p)*I/Math.max(.25,M.y))+T*(1+.54*i+.35*v+.44*B)*(1+.24*D),H=c+A,X=H+ye,W=A*6,K=ce[A%ce.length][4]*(f?.72:.68)*L.clamp(.51+.47*C+.39*D+.62*v+.28*i+.42*B+.69*x,.06,1.32)*L.smoothstep(this.runLength,0,4);l&&(d.setW(H,this.coverage[A]),d.setW(X,K),this.position.setXYZ(H,this.edge[W],this.edge[W+1],this.edge[W+2]),this.normal.setXYZ(H,this.edge[W+3],this.edge[W+4],this.edge[W+5])),this.coverage[A]=K,this.edge[W]=_,this.edge[W+1]=V,this.edge[W+2]=N,this.edge[W+3]=M.x+m*R,this.edge[W+4]=M.y,this.edge[W+5]=M.z+p*R,l&&(this.position.setXYZ(X,_,V,N),this.normal.setXYZ(X,this.edge[W+3],M.y,this.edge[W+5]))}if(l){const A=n<0?1:-1,T=(f?A<0?o:r:0)+S*(f?.65:1),R=Math.min(1,i*.42+x*1.41+g*.69),C=L.smoothstep(R,.09,.83),B=Math.imul(Math.floor(t.x*53),2654435761)^Math.imul(Math.floor(t.z*53),1597334677);for(let D=0;D<zo;D++){const E=B+11*D,F=hs(E),I=hs(E+1),_=hs(E+2),N=hs(E+3)*6.283185,Y=Math.cos(N),V=Math.sin(N),H=T+A*(b*(.68+.77*hs(E+4))+(.006+.18*I*I)*R),X=L.lerp(this.last.x,t.x,_)+m*H,W=L.lerp(this.last.z,t.z,_)+p*H,K=this.terrain.getHeight(X,W),Z=C*(.011+.061*F*F)*(.49+.34*w+.45*hs(E+5));for(let q=0;q<5;q++){const j=c+ye*2+5*D+q,O=cn[q]*Y-hn[q]*V,G=hn[q]*Y+cn[q]*V,J=O*m-G*p*(1+I),Q=O*p+G*m*(1+I),tt=(q===4?.44+.47*hs(E+6):-.074)-(M.x*J+M.z*Q)/Math.max(.25,M.y);this.position.setXYZ(j,X+J*Z,K+tt*Z,W+Q*Z),this.normal.setXYZ(j,M.x+.8*J,M.y,M.z+.8*Q)}}}if(this.last.copy(t),this.connected=!0,!!l){d.addUpdateRange(c*4,He*4),d.needsUpdate=!0;for(const A of[this.position,this.normal])A.addUpdateRange(c*3,He*3),A.needsUpdate=!0;this.cursor=(this.cursor+1)%Ps,this.count=Math.min(Ps,this.count+1),this.mesh.geometry.setDrawRange(0,this.count*lh)}}}const ii=1800,ao=2200;class hh{fraction=0;balance=new Float64Array(4);edge=new Float64Array(8);reset(){this.fraction=0,this.balance.fill(0),this.edge.fill(0)}grain(t,s){const e=this.balance;e[0]+=s,e[1]+=.69-.22*t-s,e[2]+=.17+.04*t,e[3]+=.14+.18*t;const i=e[0]>e[1]?0:1,n=e[2]>e[3]?2:3,o=e[i]>e[n]?i:n;return e[o]--,o}choose(t,s,e){const i=this.edge[t]+s;return i>.19+.62*e?(this.edge[t]=i-1,!0):(this.edge[t]=i,!1)}take(t,s,e){const i=Math.min(ii-180,s)*(e?.38:1),n=this.fraction+Math.max(0,t*i),o=Math.floor(n);return this.fraction=n-o,o}}function uh(y,t){return t===1?180:t===2?y===0?117:63:y===0?101:y===1?51:28}class dh{constructor(t,s=!1){this.terrain=t,this.mobilePerf=s,s&&(this.activeFlurryCount=260),this.sprayGeo=new St;for(const[o,r,a]of[["position",3,0],["aVelocity",3,3],["aSize",1,6],["aBirth",1,7],["aLife",1,8],["aSlope",1,9]])this.sprayGeo.setAttribute(o,new Dn(this.spray,r,a));this.sprayMat=new Et({uniforms:{uSnowTime:{value:0},uPreviousView:{value:new xt},uInterval:{value:0},uBufferHeight:{value:720},uTurbulence:{value:ms()},uColor:{value:new vt(16773604)},uSunDir:{value:new U(-.9,.08,.25).normalize()},uSunColor:{value:new vt(16748092)},uNightFactor:{value:.36}},vertexShader:`
        attribute vec3 aVelocity;
        attribute float aSize;
        uniform float uSnowTime,uBufferHeight,uInterval;
        uniform mat4 uPreviousView;
        uniform vec3 uSunDir;
        uniform float uNightFactor;
        attribute float aBirth;
        attribute float aSlope;
        attribute float aLife;
        varying vec3 vAxis;
        varying vec2 vSwirl;
        varying vec4 vIce;
        varying float vAlpha;
        varying float vScatter;
        void main() {
          float age=max(0.,uSnowTime-aBirth);
          if(age>=aLife){
            gl_Position=vec4(2.,2.,2.,1.);
            gl_PointSize=1.;
            vAlpha=0.;
            vSwirl=vec2(0.);
            vIce=vec4(0.);
            vAxis=vec3(0.);
            vScatter=0.;
            return;
          }
          float t=age/aLife;
          // Diameter distinguishes single crystals, aggregates and dust.
          float grain=1.-step(.092,aSize);
          // A narrow band of dense powder travels with the board for
          // its first few centimetres, before separating into the wake.
          float sheet=step(.092,aSize)-step(.14,aSize);
          float clump=step(.05,aSize)*grain;
          // A suspended cloud takes longer to form than a broken chip.
          // Fade near the base before the cloud crosses the ski silhouette.
          float formation=smoothstep(.001,.084-.065*grain-.052*sheet,age);
          vAlpha=(1.-smoothstep(.095,.96,t))*formation*(.112+.415*grain+.147*sheet);
          vSwirl = vec2(aLife*9.17+t*.043,aSize*10.31+t*.14);
          float seed=fract(127.33*aLife+159.2*aSize);
          vIce=vec4(grain,seed,clump,smoothstep(.012,.29,age));
          vAlpha*=mix(1.,mix(.34+.61*seed,.94,clump),grain);
          // Integrate in a local tangent plane. Slope height uses the
          // same drag as lateral travel. Ballistic chips bounce once while
          // the finer suspended fraction curls out into the wake.
          float drag=mix(2.81,1.21,grain)+.54*fract(73.*aLife)+2.32*sheet;
          float g=mix(3.21,9.81,grain)+2.55*sheet;
          float att=exp(-drag*age);
          float run=(1.-att)/drag;
          vec3 travel=aVelocity*vec3(run,age,run);
          float flight=max(.01,2.*aVelocity.y/g);
          float lift=age*(aVelocity.y-.5*g*age);
          float sink=max(0.,age-flight);
          float rebound=max(0.,sink*(.28*aVelocity.y-.5*g*sink));
          float volume=(1.-grain-.54*sheet)*min(age*3.,1.);
          // Adjacent suspended crystals share a turbulent eddy.
          // Its phase is tied to the snow bed at the point of release.
          float swirl=sin(9.2*age+dot(position.xz,vec2(2.81,-1.35))+.49*seed);
          travel.xz+=volume*age*vec2(.39+.94*swirl,-.27+.87*cos(8.*age+dot(position.xz,vec2(1.71,2.39))));
          travel.y=aSlope*run+max(lift,rebound)+volume*(.043+.091*t+.047*swirl);
          vAlpha*=1.-smoothstep(.015,mix(.18,.073,grain)+.25*flight,sink);
          vAlpha*=mix(.83,1.25,grain);
          vec4 wp = modelMatrix * vec4(position+travel, 1.0);
          // Directional scattering is constant over a single point.
          vec3 eye=wp.xyz-cameraPosition;
          float d2=dot(eye,eye);
          float phase=max(0.,dot(eye,uSunDir))*inversesqrt(max(.00001,d2*dot(uSunDir,uSunDir)));
          vScatter=phase*phase*phase*(1.-uNightFactor*.85);
          vAlpha*=smoothstep(.1225,.42,d2);
          vec4 mvPos = viewMatrix * wp;
          vec3 velocity=aVelocity*vec3(att,1.,att)+vec3(0.,aSlope*att-g*age,0.);
          gl_Position = projectionMatrix * mvPos;
          // Measure travel relative to the camera. A settling chip can
          // cross more pixels than one moving alongside the lens.
          vec2 sweep=vec2(0.);
          if(uInterval>0. && gl_Position.w>.3){
            vec4 prior=uPreviousView*vec4(wp.xyz-velocity*uInterval,1.);
            if(prior.w>.3){
              vec2 delta=gl_Position.xy/gl_Position.w-prior.xy/prior.w;
              delta.x*=projectionMatrix[1][1]/projectionMatrix[0][0];
              sweep=.5*uBufferHeight*delta*min(.44,.005/uInterval);
            }
          }
          // Project metres with this camera's focal length. Small grains
          // pick up a short glint while dust spreads across a larger area.
          float grow = mix(.56+.37*sheet+(1.61-.49*sheet)*smoothstep(0.,.76,t),1.-.21*t+.33*clump*vIce.w,grain);
          float focal=.5*uBufferHeight*projectionMatrix[1][1];
          float diameter=aSize*grow*focal/max(1.65,-mvPos.z);
          float trail=min(length(sweep),mix(4.,9.,grain));
          float span=min(74.,diameter+trail);
          float spanRatio=max(1.,span/max(1.12,diameter))+
            smoothstep(.43,3.,trail)*(.54*sheet+.19*(1.-grain));
          vAxis=vec3(sweep/max(.0001,length(sweep)),spanRatio);
          if(trail<.0001)vAxis.xy=vec2(1.,0.);
          gl_PointSize=max(1.,span);
          // The same mass now covers a longer exposure.
          vAlpha*=smoothstep(.1,1.08,diameter)*inversesqrt(spanRatio);
        }
      `,fragmentShader:`
        uniform sampler2D uTurbulence;
        uniform vec3 uColor;
        uniform vec3 uSunColor;
        uniform float uNightFactor;
        varying vec3 vAxis;
        varying vec2 vSwirl;
        varying vec4 vIce;
        varying float vAlpha;
        varying float vScatter;
        void main() {
          if (vAlpha <= 0.001) discard;
          vec2 c = gl_PointCoord - 0.5;
          c=vec2(dot(c,vAxis.xy*vec2(1.,-1.)),dot(c,vAxis.yx)*vAxis.z);
          float d=length(c);
          if (d > 0.5) discard;
          vec3 puff = texture2D(uTurbulence,c*.49+vSwirl).rgb;
          vec2 filament=vec2(c.x,.73*c.y+.23*(puff.b-.5));
          float soft = 1.-smoothstep(.021,.484,d+.24*(puff.r-.5));
          float plume=smoothstep(.26,.73,puff.g*.72+.28*puff.b-.21*abs(filament.y));
          soft *= .43+plume*1.04;
          float crystals=vIce.x;
          // A few facets catch the sun. Most are in shadow and break
          // into smaller grains as the clump tumbles out of the track.
          float face=.39+.94*vIce.y;
          vec2 facet=abs(c+vec2(.12,-.18)*(puff.gb-.5));
          float ice=max(max(facet.x*.87,facet.y),abs(c.x*.57+c.y*.71));
          float frost=1.-smoothstep(.045,.41,ice+(puff.r-.5)*.29);
          if(vIce.z>.5){
            // One ballistic centre, several fragments peeling away.
            // Fracture follows the flight axis and opens after release.
            vec4 crack=fract(vIce.y*vec4(13.71,39.31,21.87,6.57));
            vec2 r=c+(puff.rg-.5)*.24;
            vec2 seam=vec2(.21*crack.x+.08,.49*(crack.y-.5));
            vec2 slip=vec2(seam.y,-seam.x)*(crack.z-.5);
            vec2 a=r+seam*vIce.w+slip,b=r-.74*seam*vIce.w+slip;
            float chip=dot(r-slip,r-slip)*(18.+32.*crack.z);
            float fleck=min(dot(a,a)*(41.+81.*crack.w)+1.34*crack.x,
                            dot(b,b)*(44.+141.*crack.x)+1.48*crack.y);
            float bits=min(chip,fleck)+.86*(puff.b-.5);
            frost=1.-smoothstep(.02,1.13,bits);
            face=.36+.38*puff.g+.24*vIce.y+.35*smoothstep(-.06,.13,r.y-.53*r.x);
          }
          soft=mix(soft,frost*(.68+.42*puff.b),crystals);

          float mie=vScatter;
          float edgeTrans = smoothstep(0.08, 0.46, d);
          vec3 shadedBase = mix(vec3(0.76, 0.84, 0.95), uColor, 0.68);
          vec3 backlitGold = mix(uColor, uSunColor * 1.22, 0.72);
          vec3 finalCol = clamp(mix(shadedBase, backlitGold, clamp(mie * (0.45 + 0.55 * edgeTrans), 0.0, 1.0)), vec3(0.0), vec3(4.0));
          // The lee side of the plume occludes the snow under it.
          // Larger chips scatter more light than the suspended powder.
          // The top edge is sunlit. Preserve a blue, self-shadowed core
          // where the churning blade ejects more powder than can disperse.
          float scatter=.38+.64*plume+.15*puff.b+.46*(.5-gl_PointCoord.y)+.29*mie;
          float facetLight=.24+1.18*smoothstep(.6,1.32,face-.56*c.y+.21*(puff.g-.5));
          finalCol*=mix(vec3(.84,.93,1.06)*scatter,vec3(1.19,1.26,1.34)*facetLight,crystals)
            *mix(1.21,.32,uNightFactor);
          gl_FragColor = vec4(finalCol, clamp(soft * vAlpha, 0.0, 1.0));
        }
      `,transparent:!0,depthWrite:!1});const e=new fs(this.sprayGeo,this.sprayMat);e.frustumCulled=!1,this.group.add(e),this.tracks=new ch(t),this.group.add(this.tracks.mesh);for(let o=0;o<ao;o++)this.flurryPositions[o*3]=(Math.random()-.5)*90,this.flurryPositions[o*3+1]=Math.random()*44,this.flurryPositions[o*3+2]=(Math.random()-.5)*90;this.flurryGeo=new St,this.flurryGeo.setAttribute("position",new wt(this.flurryPositions,3));const i=ni("#ffffff","rgba(235,245,255,0.5)"),n=new Ds({color:16777215,map:i,size:.22,sizeAttenuation:!0,transparent:!0,opacity:.52,depthWrite:!1});this.flurryMat=n,this.flurryGeo.setDrawRange(0,this.activeFlurryCount),this.flurryPoints=new fs(this.flurryGeo,n),this.flurryPoints.frustumCulled=!1,this.group.add(this.flurryPoints)}group=new bt;spray=new Cn(new Float32Array(ii*10),10).setUsage(Vt);snowTime=0;lastView=new xt;lastExposure=-1;guestCarry=new Float32Array(3);gustSeed=42793;gust(){return this.gustSeed=Math.imul(this.gustSeed,1664525)+1013904223>>>0,this.gustSeed/4294967296}lastExpiry=0;sprayGeo;sprayMat;sprayCursor=0;uploadStart=0;tracks;right=new U;emission=new U;bedNormal=new U;wake=0;budget=new hh;velocity=new U;flurryPositions=new Float32Array(ao*3);flurryGeo;flurryMat;flurryPoints;activeFlurryCount=650;flurryWindX=-1.6;flurryFallY=-2.2;flurryWindZ=.8;mobilePerf;setWeather(t){const s=L.degToRad(t.windDirDeg),e=Math.max(1.5,t.windKmh/3.6);t.condition==="clear"?(this.activeFlurryCount=240,this.flurryMat.size=.17,this.flurryMat.opacity=.36,this.flurryFallY=-1.3,this.flurryWindX=-Math.sin(s)*e*.45,this.flurryWindZ=-Math.cos(s)*e*.45):t.condition==="light_snow"?(this.activeFlurryCount=1150,this.flurryMat.size=.24,this.flurryMat.opacity=.62,this.flurryFallY=-2.5,this.flurryWindX=-Math.sin(s)*e*.65,this.flurryWindZ=-Math.cos(s)*e*.65):t.condition==="heavy_snow"?(this.activeFlurryCount=ao,this.flurryMat.size=.34,this.flurryMat.opacity=.82,this.flurryFallY=-4.2,this.flurryWindX=-Math.sin(s)*e*.85,this.flurryWindZ=-Math.cos(s)*e*.85):(this.activeFlurryCount=1650,this.flurryMat.size=.26,this.flurryMat.opacity=.68,this.flurryFallY=-1.9,this.flurryWindX=-Math.sin(s)*Math.max(9.5,e*1.15),this.flurryWindZ=-Math.cos(s)*Math.max(9.5,e*1.15)),this.flurryGeo.setDrawRange(0,this.activeFlurryCount)}expose(t,s,e){const i=this.sprayMat.uniforms,n=e-this.lastExposure;i.uBufferHeight.value=s,i.uInterval.value=n>0&&n<.08?n:0,i.uPreviousView.value.copy(this.lastView),this.lastView.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this.lastExposure=e}clearTracks(){this.budget.reset(),this.guestCarry.fill(0),this.wake=this.lastExpiry=this.snowTime=0,this.sprayCursor=this.uploadStart=0,this.spray.array.fill(0),this.spray.clearUpdateRanges(),this.spray.addUpdateRange(0,this.spray.array.length),this.spray.needsUpdate=!0,this.sprayGeo.setDrawRange(0,0),this.tracks.clear()}breakTrack(){this.wake=0,this.tracks.break()}setTint(t,s,e,i){this.sprayMat.uniforms.uColor.value.setHex(t),s&&this.sprayMat.uniforms.uSunDir.value.copy(s),e&&this.sprayMat.uniforms.uSunColor.value.copy(e),i!==void 0&&(this.sprayMat.uniforms.uNightFactor.value=i)}spawnParticle(t,s,e,i,n,o=0){const r=this.spray.array,a=this.sprayCursor*10;this.sprayCursor=(this.sprayCursor+1)%ii,t.toArray(r,a),s.toArray(r,a+3),r[a+6]=e,r[a+7]=this.snowTime-n,r[a+8]=i,r[a+9]=o,this.lastExpiry=Math.max(this.lastExpiry,this.snowTime+i-n)}guestWake(t,s,e,i,n,o,r,a){s=Math.min(.05,s);const l=e.elements,c=Math.min(31,Math.hypot(i,n)),h=Math.min(1,Math.abs(i*l[0]+n*l[2])*.29),u=Math.min(1,Math.abs(o)+h*.56),d=Ai(l[12],l[14]),m=c*(8+14*u)*(.58+.84*d),p=this.guestCarry[t]+s*Math.min(uh(t,a),m)*(this.mobilePerf?.42:1),f=Math.floor(p);this.guestCarry[t]=p-f;for(let g=0;g<f;g++){const x=s*(g+.5)/f,w=this.gust()<.5+.47*u?o>0?-1:1:o>0?1:-1,v=w*(r?.112:.178),b=(r?.32:.43)+.39*this.gust(),S=l[12]+v*l[0]+b*l[8]-i*x,M=l[14]+v*l[2]+b*l[10]-n*x;this.emission.set(S,this.terrain.getHeight(S,M)+.031,M);const k=this.gust(),P=k<.36,A=k>.68,z=w*(.38+this.gust())*(.88+c*u*.39)*(P?.57:1),T=-c*((P?.41:.1)+.25*this.gust()),R=z*l[1]+T*l[9];this.velocity.set(z*l[0]+T*l[8],.33+(.61+u*1.34)*this.gust()*(.63+.75*d),z*l[2]+T*l[10]),this.spawnParticle(this.emission,this.velocity,P?.097+.04*this.gust():A?.204+.26*this.gust():.014+.057*this.gust(),P?.28+.112*this.gust():.41+.31*this.gust(),x-s,R)}}fallSpray(t,s,e,i,n,o){if(i<.01)return;const r=Math.hypot(s,e);if(r<.21)return;const a=t.elements,l=a[12]+a[4]*.39*i,c=a[14]+a[6]*.39*i,h=this.terrain.getHeight(l,c),u=Math.min(this.mobilePerf?9:24,Math.floor(n*r*(42+78*i)+Math.random()));for(let d=0;d<u;d++){const m=(Math.random()-.5)*(.3+.84*i),p=n*(d+.5)/u,f=(Math.random()-.46-o*.12)*(1.74+.37*r),g=Math.random()<.42;this.emission.set(l+a[10]*m-s*p,h+.066+Math.random()*.072,c-a[8]*m-e*p),this.velocity.set(s*.23+a[10]*f,.22+Math.random()**1.78*(1.05+.18*r),e*.23-a[8]*f),this.spawnParticle(this.emission,this.velocity,g?.18+Math.random()*.29:.014+Math.random()*.035,g?.39+Math.random()*.28:.26+Math.random()*.11,p)}}update(t,s,e,i,n,o,r,a,l,c,h,u=!1,d=-.12,m=.12){const p=Math.min(t,.05);this.snowTime+=p,this.sprayMat.uniforms.uSnowTime.value=this.snowTime;const f=this.uploadStart;if(h&&(!a||u)){const w=Math.hypot(i.x,i.z),v=Math.abs(o)*1.35+r*2.8+l*3.4+(u?2:0),b=Math.abs(i.x*Math.cos(n)-i.z*Math.sin(n)),S=Math.min(1,.19*b+v*1.14+Math.min(.108,w*.007)),M=Math.min(1,S*.74+l+r*.45);this.wake+=(M-this.wake)*(1-Math.exp(-p*(M>this.wake?17:5.2)));const k=Ai(e.x,e.z),P=.37+.89*k,A=L.clamp(.47*this.wake+.41*S+.13*P,.055,1),z=this.budget.take(p,w>1.8?w*(22+A*154)*P:0,this.mobilePerf),T=this.right.set(Math.cos(n),0,-Math.sin(n)),R=-Math.tanh(6.2*o),C=this.emission,B=this.velocity,D=Math.sin(n)*.61,E=Math.cos(n)*.61,F=this.terrain.getHeight(e.x+D,e.z+E),I=Math.min(1,S+.19+.29*this.wake),_=this.terrain.getNormal(e.x,e.z,this.bedNormal,.72),N=-(_.x*T.x+_.z*T.z)/Math.max(_.y,.37),Y=-(_.x*i.x+_.z*i.z)/Math.max(_.y,.37),V=.013+.082*S+.023*k,H=Math.tanh(o*3.7),X=(.73+.43*w)*(.29+.68*I)+.58*b,W=.24+1.46*S+.91*r+1.51*l,K=.86+.22*Math.sin(5.21*e.x+2.17*e.z)+.37*k;for(let Z=0;Z<z;Z++){const q=this.budget.grain(this.wake,V),j=q<2,O=q===0,G=q===2,J=this.budget.choose(q,.5+.455*S*R,Math.random())?1:-1,Q=c==="ski"?(this.budget.choose(4+q,.5+.38*S*R,Math.random())?m:d)+.036*H:.106*H+J*.1*(1-Math.abs(H)),$=p*(Z+.5)/z,tt=Math.random(),st=L.lerp(j?-.5:G?.04:.61,c==="ski"?1.37:1.21,tt*(1+(.76*S+.22)*(1-tt)));C.set(e.x+D*st+Q*T.x-$*i.x,e.y+(F-e.y)*st+N*Q+.026+Math.random()*.038-$*Y,e.z+E*st+Q*T.z-$*i.z);const at=Math.random(),nt=.48+.21*k+.16*Math.sin(5.28*C.z+3.16*C.x),it=X*K*(j?(.32+at*1.12)*(O?.64:1):G?.39*nt+.33*at:nt+at*(.17+.37*S)),ot=(G?.49:.17)+Math.random()*(j?.31:.144),rt=Y*ot+N*J*it;B.set(i.x*ot+T.x*J*it,.18+(.16+Math.random()**1.72)*(.62+W)*(.68+.53*at)*P*(O?.86:j?1.43:G?.58:.76),i.z*ot+T.z*J*it);const dt=O?.05+Math.random()**2.64*.034:j?.0046+Math.random()**1.78*.023:G?.095+Math.random()*.041:.146+Math.random()**1.4*(.15+.24*A*P);this.spawnParticle(C,B,dt,j?.26+Math.random()*.36:G?.23+Math.random()*.15:.47+Math.random()*.48,$,rt)}u?this.tracks.break():this.tracks.stamp(e,n,c,Math.min(1,v),o,d,m)}else this.tracks.break();if(f!==this.sprayCursor&&(this.sprayCursor<f?(this.spray.addUpdateRange(f*10,(ii-f)*10),this.sprayCursor&&this.spray.addUpdateRange(0,this.sprayCursor*10)):this.spray.addUpdateRange(f*10,(this.sprayCursor-f)*10),this.spray.needsUpdate=!0,this.uploadStart=this.sprayCursor),this.sprayGeo.setDrawRange(0,this.snowTime<this.lastExpiry?ii:0),!this.activeFlurryCount)return;const g=90,x=g*.5;for(let w=0;w<this.activeFlurryCount;w++){const v=w*3;this.flurryPositions[v]+=this.flurryWindX*p,this.flurryPositions[v+1]+=this.flurryFallY*p,this.flurryPositions[v+2]+=this.flurryWindZ*p;let b=this.flurryPositions[v]-s.x,S=this.flurryPositions[v+1]-s.y,M=this.flurryPositions[v+2]-s.z;Math.abs(b)>x&&(b-=g*Math.round(b/g)),Math.abs(S)>24&&(S-=48*Math.round(S/48)),Math.abs(M)>x&&(M-=g*Math.round(M/g)),this.flurryPositions[v]=s.x+b,this.flurryPositions[v+1]=s.y+S,this.flurryPositions[v+2]=s.z+M}this.flurryGeo.attributes.position.needsUpdate=!0}}class un{constructor(t=!1){this.waiting=t}x=0;z=0;vx=0;vz=0;goalX=0;goalZ=0;yaw=0;tilt=0;lastX=0;lastZ=0;down=0;radius=.82;mobility=1;frame=-1}class fh{group=[];size=0;frame=0;dt=0;restore=0;scratch=new U;velocity=new U;begin(t){this.size=0,this.frame++,this.dt=Math.min(t,.06),this.restore=Math.exp(-1.63*this.dt)}plan(t,s,e,i,n,o){const r=s-t.goalX,a=e-t.goalZ,l=t.frame===this.frame-1&&r*r+a*a<16,c=l?this.restore:0;t.lastX=t.x,t.lastZ=t.z,t.x=s+(t.x-t.goalX)*c,t.z=e+(t.z-t.goalZ)*c,t.goalX=s,t.goalZ=e;const h=l&&this.dt>1e-4?1/this.dt:0;t.vx=r*h,t.vz=a*h,t.yaw=i,t.tilt=n,t.down=o,t.radius=(t.waiting?.735:.865)+.56*o,t.mobility=(t.waiting?.19:1)*(1-.81*o),t.frame=this.frame,this.group[this.size++]=t}solve(t){const s=this.group,e=this.size,i=this.dt;s.length=e,s.sort(dn);let n=!1;for(let o=0;o<e;o++){const r=s[o];for(let a=o+1;a<e;a++){const l=s[a],c=l.x-r.x,h=l.z-r.z;if(c>29)break;if(Math.abs(h)>29)continue;c*c+h*h<12&&(n=!0);const u=l.vx-r.vx,d=l.vz-r.vz,m=-(c*u+h*d)/(.001+u*u+d*d);if(m<=0||m>.62)continue;let p=c+m*u,f=h+m*d;const g=r.radius+l.radius+.63;if(p*p+f*f>g*g)continue;let x=Math.hypot(p,f);if(x<.025){const v=Math.hypot(u,d)||1;p=d/v,f=-u/v,x=1}const w=Math.min(i*5.3,(g-x)*i*2.25/Math.max(.19,m));ro(r,l,p*w/x,f*w/x)}}for(let o=0;o<10;o++){let r=!1;if(n){s.sort(dn);for(let a=0;a<e;a++){const l=s[a];for(let c=a+1;c<e;c++){const h=s[c],u=h.x-l.x,d=h.z-l.z;if(u>4.5)break;const m=u*u+d*d,p=l.radius+h.radius;if(!(m>=(p-.001)**2)){if(m<1e-9)ro(l,h,p,0);else{const f=p/Math.sqrt(m)-1;ro(l,h,u*f,d*f)}r=!0}}}}if(t)for(const a of s){if(!t.inBuilding(a.x,a.z,.69))continue;const l=this.scratch.set(a.x,0,a.z);t.resolve(l,this.velocity.setScalar(0),.71),a.x=l.x,a.z=l.z,n=r=!0}if(!r)break}if(i>1e-4)for(const o of s){if(o.waiting||o.down>0)continue;const r=o.x-o.lastX,a=o.z-o.lastZ;if(r*r+a*a>16||r*r+a*a<4e-5)continue;const l=Math.atan2(-r,-a)-o.yaw;o.yaw+=L.clamp(Math.sin(l)*.72,-.36,.36)}}}function dn(y,t){return y.x-t.x}function ro(y,t,s,e){const i=y.mobility/(y.mobility+t.mobility);y.x-=i*s,y.z-=i*e,t.x+=(1-i)*s,t.z+=(1-i)*e}const Pe=576,Rs=16,$s=Pe*Rs;function lo(y){let t=Math.max(0,Math.min(255,Math.floor(128+y*56)));return t=(t|t<<8)&61455,t=(t|t<<4)&798915,(t|t<<2)&2396745}function Si(y,t,s,e,i,n,o,r){const a=n>=0?0:3,l=o>=0?1:4,c=r>=0?2:5,h=Math.abs(n),u=Math.abs(o),d=Math.abs(r);let m=0;for(let p=0;p<6;p++,t+=6){const f=p?s[e+p-1]:i;f>0?m+=f*(h*y[t+a]+u*y[t+l]+d*y[t+c]):f<0&&(m-=f*(h*y[t+3-a]+u*y[t+5-l]+d*y[t+7-c]))}return m+2e-6}class ph{plane=new U;probes=[];radius=0;constructor(t){for(const{geo:s}of t){const e=[s.attributes.position,...s.morphAttributes.position],i=e[0],n=s.attributes._touring,o=[[],[],[],[]],r=new Uint32Array(i.count);for(let a=0;a<i.count;a++){const l=i.getX(a),c=i.getY(a),h=i.getZ(a);r[a]=lo(l)|lo(c)<<1|lo(h)<<2,o[(c<.32?0:1)+(n?.getX(a)>.5?2:0)].push(a)}for(const[a,l]of o.entries()){if(!l.length)continue;l.sort((d,m)=>r[d]-r[m]);const c=new Float32Array(l.length*18),h=new Float32Array(Math.ceil(c.length/Pe)*36).fill(-1/0),u=new Float32Array(Math.ceil(c.length/$s)*36).fill(-1/0);for(let d=0;d<l.length;d++){const m=l[d],p=d*18,f=Math.floor(p/Pe)*36;for(let g=0;g<6;g++){const x=e[g],w=p+g*3;c[w]=x.getX(m),c[w+1]=x.getY(m),c[w+2]=x.getZ(m);const v=c[w]+(g?c[p]:0),b=c[w+1]+(g?c[p+1]:0),S=c[w+2]+(g?c[p+2]:0),M=f+6*g;h[M]=Math.max(h[M],v),h[M+3]=Math.max(h[M+3],-v),h[M+1]=Math.max(h[M+1],b),h[M+4]=Math.max(h[M+4],-b),h[M+2]=Math.max(h[M+2],S),h[M+5]=Math.max(h[M+5],-S),this.radius=Math.max(this.radius,v*v+b*b+S*S)}}for(let d=0;d<h.length;d++){const m=Math.floor(d/(Rs*36))*36+d%36;u[m]=Math.max(u[m],h[d])}this.probes.push({foot:!(a&1),pack:a>=2,points:c,bounds:h,parents:u,tip:0,contact:0})}}}tip(t,s,e,i){const n=s*5,o=t[n],r=t[n+1],a=t[n+2],l=t[n+3],c=t[n+4],h=1-o-r-a-l-c,u=.99+.088*Math.cos(i*13.81),d=.965+.091*Math.sin(i*21.37),m=Math.sin(i*6.13)<=.56;let p=1.08;for(let f=0;f<4;f++){const g=Math.sin(p),x=Math.cos(p);let w=1/0,v=1/0,b=0,S=0,M=0,k=0;for(const P of this.probes){if(m&&P.pack)continue;const{points:A,bounds:z,parents:T}=P,R=-g*u*e,C=-x*d;let B=P.foot?w:v;for(let D=-Pe,E=-36;D<A.length;D+=Pe,E+=36){if(D>=0){if(D%$s===0&&-Si(T,E/Rs,t,n,h,R,C,0)>B){D+=$s-Pe,E+=36*(Rs-1);continue}if(-Si(z,E,t,n,h,R,C,0)>B)continue}const F=D<0?P.tip+18:Math.min(D+Pe,A.length);for(let I=D<0?P.tip:D;I<F;I+=18){const _=e*u*(A[I]+o*A[I+3]+r*A[I+6]+a*A[I+9]+l*A[I+12]+c*A[I+15]),N=d*(A[I+1]+o*A[I+4]+r*A[I+7]+a*A[I+10]+l*A[I+13]+c*A[I+16]),Y=g*_+x*N;Y>=B||(B=Y,P.tip=I,P.foot?(w=Y,b=_,S=N):(v=Y,M=_,k=N))}}}if(Math.abs(v-w)<6e-4||k<=S+.001)break;p=Math.min(1.69,Math.max(.53,Math.atan2(k-S,b-M)))}return p}settle(t,s,e,i){const n=e*5,o=t.elements,r=s[n],a=s[n+1],l=s[n+2],c=s[n+3],h=s[n+4];let u=-1/0;const d=Math.sqrt(this.radius*Math.max(o[0]**2+o[1]**2+o[2]**2,o[4]**2+o[5]**2+o[6]**2,o[8]**2+o[9]**2+o[10]**2)),m=this.plane,p=1-r-a-l-c-h,f=p>=-1e-6&&i.upperPlane?.(o[12],o[14],d+.001,m),g=m.x*o[0]+m.z*o[2]-o[1],x=m.x*o[4]+m.z*o[6]-o[5],w=m.x*o[8]+m.z*o[10]-o[9],v=o[8]*o[8]+o[9]*o[9]+o[10]*o[10]<1;for(const b of this.probes){if(v&&b.pack)continue;const{points:S,bounds:M,parents:k}=b;for(let P=f?-Pe:0,A=f?-36:0;P<S.length;P+=Pe,A+=36){if(f&&P>=0){if(P%$s===0&&m.y+Si(k,A/Rs,s,n,p,g,x,w)<u){P+=$s-Pe,A+=36*(Rs-1);continue}if(m.y+Si(M,A,s,n,p,g,x,w)<u)continue}const z=P<0?b.contact+18:Math.min(P+Pe,S.length);for(let T=P<0?b.contact:P;T<z;T+=18){const R=S[T]+r*S[T+3]+a*S[T+6]+l*S[T+9]+c*S[T+12]+h*S[T+15],C=S[T+1]+r*S[T+4]+a*S[T+7]+l*S[T+10]+c*S[T+13]+h*S[T+16],B=S[T+2]+r*S[T+5]+a*S[T+8]+l*S[T+11]+c*S[T+14]+h*S[T+17];if(f&&m.y+g*R+x*C+w*B<u)continue;const D=o[12]+o[0]*R+o[4]*C+o[8]*B,E=o[14]+o[2]*R+o[6]*C+o[10]*B,F=i.getHeight(D,E)-(o[1]*R+o[5]*C+o[9]*B);F>u&&(u=F,b.contact=T)}}}o[13]=u+.002}}const Qs=512,Js=80,Qe=14,mh=17;class gh{mesh;position=new wt(new Float32Array((Qs+Js*Qe)*12),3);stamp=new wt(new Float32Array((Qs+Js*Qe)*4),1);pressure=new wt(new Float32Array((Qs+Js*Qe)*8),2);transfer=new Float32Array(240);now={value:0};head={value:new At};previous=new Float32Array(1440);imprint=new Float32Array(240);count=0;cursor=0;start=-1;end=0;constructor(){const t=new St,s=[],e=[];for(let i=0;i<Qs+Js*Qe;i++){const n=i*4;s.push(n,n+1,n+2,n+1,n+3,n+2),e.push(-1,0,1,0,-1,1,1,1)}t.setAttribute("position",this.position.setUsage(Vt)),t.setAttribute("born",this.stamp.setUsage(Vt)),t.setAttribute("pressure",this.pressure.setUsage(Vt)),t.setAttribute("uv",new pt(e,2)),t.setIndex(s),t.setDrawRange(0,0),this.mesh=new et(t,new Et({transparent:!0,depthWrite:!1,side:It,forceSinglePass:!0,blending:Sn,blendSrc:fo,blendDst:gr,blendSrcAlpha:ti,blendDstAlpha:mr,polygonOffset:!0,polygonOffsetFactor:-1,uniforms:{now:this.now,ring:this.head},vertexShader:`
        attribute float born;
        attribute vec2 pressure;
        uniform float now;
        uniform vec2 ring;
        varying vec4 vCut;
        varying vec2 vGround;
        void main(){
          float age = now-abs(born);
          float visible = (1.-smoothstep(66.,109.,distance(cameraPosition,position)))
            * (1.-smoothstep(5.,${mh}.,age));
          // Let the oldest cuts trail out before the ring overwrites
          // them. Keep permanent approaches separate from moving guests.
          float slot=float(gl_VertexID/4)-ring.x;
          float lag=mod(ring.y-slot,512.);
          if(slot>=0.)visible*=1.-smoothstep(423.,512.,lag);
          vGround=position.xz;
          vCut=vec4(uv.x,sign(born),visible*pressure.x,pressure.y);
          gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        }`,fragmentShader:`
        varying vec4 vCut;
        varying vec2 vGround;
        // Average each rail over the pixel area before summing the pair.
        // Preserve the independent loads when both fit in one pixel.
        vec2 groove(float x,float radius,float halfWidth,float footprint,float load,float pack){
          float w=halfWidth*(1.+.34*load);
          float a=x-radius;
          float width=abs(a)/w;
          float covered=max(0.,min(a+.5*footprint,w)-max(a-.5*footprint,-w))/footprint;
          float raised=smoothstep(.4,.91,width)*(1.-smoothstep(1.06,1.61,width))*
            (1.-smoothstep(.07,.42,footprint));
          float base=mix(1.-smoothstep(.05,1.46,width),covered,smoothstep(.09,.37,footprint));
          float pressure=(1.+.71*load)*(.83+.36*pack);
          return vec2(.52*base,.31*raised)*pressure;
        }
        void main(){
          float footprint=max(.001,fwidth(vCut.x));
          float skid=smoothstep(.69,1.26,vCut.z);
          // Fixed snow structure in world space. The inner ski sheds
          // weight and wanders slightly while the loaded edge stays put.
          float drift=sin(dot(vGround,vec2(3.9,1.7)));
          float pack=cos(dot(vGround,vec2(-1.49,3.73)));
          float crust=.46*drift+.32*pack+.22*drift*pack;
          vec2 mark;
          if(vCut.y>0.){
            float w=(.139+.096*skid)*(1.+.33*crust);
            float r=.659-.021*skid;
            float tilt=vCut.w;
            float chatter=.062*drift-.047*pack;
            mark=groove(vCut.x,r+chatter*(.56-.45*tilt),w,footprint,tilt,.71*crust+.29*pack)
                +groove(-vCut.x,r-chatter*(.56+.45*tilt),w,footprint,-tilt,.68*crust-.32*pack);
          }else{
            mark=groove(vCut.x,0.,(.38+.26*skid)*(1.+.43*crust),footprint,0.,crust);
          }
          mark*=vCut.z;
          // Multiply the existing snow illumination, including shadows.
          // Raised crystals can be brighter than the undisturbed bed.
          float opacity=min(.92,mark.x+mark.y);
          vec3 contact=vec3(.61,.68,.77)*mark.x+vec3(1.14)*mark.y;
          gl_FragColor=vec4(contact*(opacity/max(.00001,mark.x+mark.y)),opacity);
        }`})),this.mesh.frustumCulled=!1,this.mesh.userData.noAO=!0}segment(t,s,e,i,n,o,r,a,l,c,h,u,d,m=1,p=1,f=0,g=0){const x=t*4,w=this.position,v=(b,S,M)=>(d?d.getHeight(b,M):S)+.026;w.setXYZ(x,s-n,v(s-n,e,i-o),i-o),w.setXYZ(x+1,s+n,v(s+n,e,i+o),i+o),w.setXYZ(x+2,r-c,v(r-c,a,l-h),l-h),w.setXYZ(x+3,r+c,v(r+c,a,l+h),l+h),this.pressure.setXY(x,m,f).setXY(x+1,m,f),this.pressure.setXY(x+2,p,g).setXY(x+3,p,g),this.stamp.array.fill(u,x,x+4),this.start=this.start<0?t:Math.min(this.start,t),this.end=Math.max(this.end,t+1)}stage(t,s){let e=s.wx,i=s.wz,n=t.getHeight(e,i),o=s.baseYaw;const r=s.isSnowboard?.23:.26,a=.67+.29*Math.cos(s.idlePhase*8.12),l=h=>(1-L.smoothstep(h,Qe*.46,Qe))*(.6+.27*Math.sin(.93*h+s.idlePhase)),c=h=>s.isSnowboard?0:.48*Math.sin(s.idlePhase-.63*h);for(let h=0;h<Qe&&this.count<Js*Qe;h++){const u=o+.081*Math.sin(h*.34+s.idlePhase),d=e+Math.sin(u)*a,m=i+Math.cos(u)*a,p=t.getHeight(d,m);this.segment(this.count++,e,n,i,r*Math.cos(o),-r*Math.sin(o),d,p,m,r*Math.cos(u),-r*Math.sin(u),s.isSnowboard?-1e7:1e7,t,l(h),l(h+1),c(h),c(h+1)),e=d,n=p,i=m,o=u}}sample(t,s,e,i,n=0,o=!1,r=0){const a=this.previous,l=t*6,c=s.elements,h=c[12]+c[4]*.39*n,u=c[14]+c[6]*.39*n,d=n&&i?i.getHeight(h,u):c[13],m=(a[l]-h)**2+(a[l+2]-u)**2;if(a[l+5]>0&&m<(n?.0225:o?.064:.3844)&&this.now.value-a[l+5]<.5)return;const p=e||n>.1?0:L.clamp(r,-.96,.96),f=(e?.16:.233)+n*(.31+.052*Math.sin(7*h+u*12)),g=f*(n?c[10]:c[0]),x=f*(n?-c[8]:c[2]);if(m<5&&a[l+5]>0&&this.now.value-a[l+5]<.5&&(!o||m>.008&&g*a[l+3]+x*a[l+4]>0)){const w=Math.abs(g*a[l+4]-x*a[l+3]),v=Math.sqrt((g*g+x*x)*(a[l+3]**2+a[l+4]**2)*m),b=Math.min(1,w/Math.max(1e-4,v)),S=.68+.19*Math.sin(h*2.85+u*1.36+t)+.118*Math.sin(h*4.71-u*5.19),M=h-a[l],k=u-a[l+2],P=Math.min(1,Math.abs(M*g+k*x)/Math.max(1e-4,f*Math.sqrt(m))),A=n>.1?1:S+Math.min(.65,b*.82+P*.75),z=this.imprint[t]||A,T=z+.73*(A-z);this.imprint[t]=T;const R=this.transfer[t];this.transfer[t]=R+.79*(p-R),this.segment(this.count+this.cursor,a[l],a[l+1],a[l+2],a[l+3],a[l+4],h,d,u,g,x,e||n>.1?-this.now.value:this.now.value,i,z,T,R,this.transfer[t]),this.cursor=(this.cursor+1)%Qs}else this.imprint[t]=0,this.transfer[t]=p;a[l]=h,a[l+1]=d,a[l+2]=u,a[l+3]=g,a[l+4]=x,a[l+5]=this.now.value}tick(t){this.now.value+=t}flush(){if(this.start<0)return;this.head.value.set(this.count,this.cursor);const t=this.mesh.geometry;t.setDrawRange(0,Math.max(t.drawRange.count,this.end*6));for(const s of[this.position,this.stamp,this.pressure]){const e=s.itemSize*4;s.clearUpdateRanges(),s.addUpdateRange(this.start*e,(this.end-this.start)*e),s.needsUpdate=!0}this.start=-1,this.end=0}}function ki(y,t){return L.smootherstep(t-y,0,.57)*L.smootherstep(y,0,1.03)}function vh(y,t){const s=t-y;return Math.max(1-L.smoothstep(s,.04,.91),1-L.smoothstep(y,0,.63))}function fn(y,t,s,e){const i=t*5,n=L.smoothstep(s,0,.25)*(1-L.smoothstep(s,.25,.89)),o=L.smoothstep(s,.25,1),r=s*.146,a=1-r;y[i+3]=a*n,y[i+4]=a*(1-n)*o;const l=a*(1-n)*(1-o);y[i]=y[i]*l+(e>0?r:0),y[i+1]=y[i+1]*l+(e<0?r:0),y[i+2]*=l}function xh(y,t,s){let e=0;for(const i of[0,.86,1.65]){const n=t[12]+i*t[4]-y.x,o=t[14]+i*t[6]-y.z,r=t[13]+i*t[5]+.46+s*.7,a=1-L.smootherstep(Math.sqrt(n*n+o*o),.88+s,3.66+s);e=Math.max(e,(r-y.y)*a)}return e}function wh(y){return y.points.length<4||y.length<=320?!1:y.pisteType==="downhill"||y.pisteType==="snow_park"||!y.pisteType&&y.verticalDrop>20&&y.points[0][1]>y.points[y.points.length-1][1]}const $n=2.48;function yh(y,t,s,e){const i=Math.min($n,t*.347),n=t*.5-i,o=Math.PI*i,r=2*n+o,a=r/Math.min(1.09+.29*Math.cos(s),.62*i),l=a+2.18+1.63*(1+Math.sin(s*1.8)),c=(y+s*4.87)%(2*l),h=c>=l,u=Math.min(1,(h?c-l:c)/a),d=u*u*(3-2*u)*r,m=L.clamp((d-n)/i,0,Math.PI),p=t*.5+Math.min(d,n)-Math.max(0,d-n-o)+i*Math.sin(m),f=i*Math.cos(m),g=4*u*(1-u);return e.set(h?t-p:p,m+(h?Math.PI:0),g,h?-f:f)}const pn=[13022098,3155506,12474156,11913924,1910058,3436439,7897680,2373189,15386937,9861508,1988682,15130582,5529728,14427686,165063,15357964,366185,13273604,15857145,5195493,12456508,889992,3359061];function mn(y,t,s){const e=y+(t?83:0)+s*173,i=(y>>3)+s*3,n=(y*7+i*11+(t?13:0))%pn.length;return new vt(pn[n]).offsetHSL(.046*Math.sin(e*3.76),-.14+.09*Math.cos(e*5.57),.092*Math.sin(e*8.95))}class bh{constructor(t,s=!1,e){this.terrain=t,this.mobilePerf=s,this.powder=e,this.group.add(this.tracks.mesh,this.riders)}group=new bt;riders=new hi;nearestSq=1/0;fromEye=1/0;portrait=new U;passing=new sl;eye=new U;spraySeats=new Float32Array(3);passers=new Int32Array(3);wakeView=new Fi;guestBounds=new Ii(new U,1.08);skiInst;boardInst;activeSki=[];activeBoard=[];prepSki=[];prepBoard=[];maxActivePerType=80;maxPrepPerType=40;maxInstPerType=120;targetActivePerType=28;targetPrepPerType=14;dummy=new Fe;loader=new Oi;fabric;cloth(t,s){if(Ci(t),!this.fabric)return;t.uniforms.uGuestFabric={value:this.fabric};const e=`varying vec3 vThread;
`;t.vertexShader=e+t.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
 vThread=position;`),t.fragmentShader=e+`uniform sampler2D uGuestFabric;
`+t.fragmentShader.replace("#include <normal_fragment_maps>",`
        #include <normal_fragment_maps>
        float nearFold=1.-smoothstep(7.,22.,length(vViewPosition));
        float garment=${s?"1.":"smoothstep(.198,.24,vThread.y)*(1.-smoothstep(1.15,1.31,vThread.y))"};
        if(nearFold*garment>.005){
          vec2 fibre=vThread.xy+vec2(.71,.24)*vThread.z;
          fibre.y+=.042*sin(vThread.x*13.+vThread.y*7.);
          vec3 textureFold=texture2D(uGuestFabric,fibre*vec2(1.74,1.31)).rgb;
          vec3 ux=dFdx(-vViewPosition),uy=dFdy(-vViewPosition);
          vec3 ax=cross(uy,normal),ay=cross(normal,ux);
          vec2 slope=textureFold.xy-.5;
          vec3 perturb=ax*dot(slope,dFdx(fibre))+ay*dot(slope,dFdy(fibre));
          float area=dot(ux,ax);
          normal=normalize(normal-perturb*sign(area)*nearFold*garment*1.51/max(.0000001,abs(area)));
          diffuseColor.rgb*=1.-nearFold*garment*.88*(1.-textureFold.b);
        }
      `)}ready=!1;normal=new U;across=new U;back=new U;basis=new xt;pt=new U;tangent=new U;side=new U;contactVelocity=new U;collisions;contact=this.buildContacts();tracks=new gh;spacing=new fh;buildContacts(){const t=document.createElement("canvas");t.width=t.height=64;const s=t.getContext("2d"),e=s.createRadialGradient(32,32,1,32,32,32);e.addColorStop(0,"rgba(19,32,52,.58)"),e.addColorStop(.53,"rgba(19,32,52,.26)"),e.addColorStop(1,"rgba(19,32,52,0)"),s.fillStyle=e,s.fillRect(0,0,64,64);const i=new Nt(1.32,2.2).rotateX(-Math.PI/2).translate(0,.031,0),n=new qt({map:new ne(t),transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2}),o=new Xt(i,n,2*this.maxInstPerType);return o.count=0,o.instanceMatrix.setUsage(Vt),o.frustumCulled=!1,o.userData.noAO=!0,this.group.add(o),o}glide=new me;setObstacles(t){this.collisions=t;const s=[...this.prepSki,...this.prepBoard];for(const e of s){const i=t.freePoint(e.wx,e.wz,this.terrain.meta.worldSize*.465,1.1);e.wx=e.stagingX=i.x,e.wz=e.stagingZ=i.z,e.wy=this.terrain.getHeight(i.x,i.z),e.slide=0}for(const e of s){const i=e.zone==="summit"&&!e.isSnowboard,n=i?11.8+2.3*Math.cos(e.idlePhase):e.zone==="lift_queue"?.8:2.1;let o=0,r=0,a=e.baseYaw;for(const l of i?[0,.76,-.76,1.49,-1.49,2.34,-2.34,Math.PI]:[0]){const c=e.baseYaw+l,h=-Math.sin(c),u=-Math.cos(c);let d=i;const m=1.26+$n,p=this.terrain.meta.worldSize*.465;d=d&&!t.isBlocked(e.wx,e.wz,m)&&!t.nearFence(e.wx,e.wz,m)&&Math.max(Math.abs(e.wx),Math.abs(e.wz))+m<=p;for(let f=.28;f<=n;f+=.28){const g=e.wx+f*h,x=e.wz+f*u;if(Math.max(Math.abs(g),Math.abs(x))>this.terrain.meta.worldSize*.465||t.isBlocked(g,x,1.18)||Math.abs(this.terrain.getHeight(g,x)-e.wy)>f*(i?.128:.22)||s.some(w=>{if(w===e)return!1;const v=g-w.wx,b=x-w.wz,S=L.clamp(-v*Math.sin(w.baseYaw)-b*Math.cos(w.baseYaw),0,w.slide);return(v+S*Math.sin(w.baseYaw))**2+(b+S*Math.cos(w.baseYaw))**2<2.72}))break;f>e.slide&&(e.slide=f,a=c),d&&(t.isBlocked(g,x,m)||t.nearFence(g,x,m)||Math.max(Math.abs(g),Math.abs(x))+m>p?d=!1:f>6.4&&f>o&&(o=f,r=c))}}e.baseYaw=o?r:a,e.slide=o||Math.min(e.slide,2.1),this.tracks.stage(this.terrain,e)}}align(t,s,e,i,n){const o=this.terrain.getNormal(t,e,this.normal,.85);this.back.set(Math.sin(i),0,Math.cos(i)),this.across.crossVectors(o,this.back).normalize(),this.back.crossVectors(this.across,o),this.dummy.quaternion.setFromRotationMatrix(this.basis.makeBasis(this.across,o,this.back)),n&&this.dummy.rotateZ(n),this.dummy.position.set(t,s,e)}fitGuest(t,s){const e=.965+.091*Math.sin(s*21.37),i=.99+.088*Math.cos(s*13.81),n=Math.sin(s*6.13),o=n>.56?1.005+(n-.56)*.103:.972+.031*n;this.dummy.scale.set(i,e,o),this.dummy.updateMatrix(),t.copy(this.dummy.matrix),this.dummy.scale.setScalar(1)}buildInstancedGroup(t,s,e){const i=Je(t),n=i.findIndex(w=>!Array.isArray(w.mat)&&w.mat.name.includes("Jacket"));n>0&&([i[0],i[n]]=[i[n],i[0]]);const o=i[0].mat;Array.isArray(o)||(o.onBeforeCompile=w=>{w.vertexShader=`varying vec4 vGuest;
`+w.vertexShader.replace("#include <begin_vertex>",`
          #include <begin_vertex>
          vGuest=vec4(position,fract(length(instanceMatrix[1].xyz)*32.73));
        `),w.fragmentShader=`varying vec4 vGuest;
`+w.fragmentShader.replace("#include <color_fragment>",`
          #include <color_fragment>
          // Use the cut of the relaxed coat, before any gesture, to
          // wrap the contrasting panel around the welded shoulder.
          float side=abs(vGuest.x);
          float crown=smoothstep(.12,.29,side);
          float chest=vGuest.y+.038*crown+.12*max(0.,side-.28)
            -.024*smoothstep(.07,.20,-vGuest.z)+.011*vGuest.x;
          float seam=max(.001,fwidth(chest));
          float yoke=smoothstep(1.14,1.16,chest)*step(.42,vGuest.w);
          float hem=(1.-smoothstep(.79,.805,chest))*(1.-step(.38,vGuest.w));
          float forearm=smoothstep(.29,.31,abs(vGuest.x))*(1.-step(.25,vGuest.w));
          float shade=max(max(yoke,hem),forearm);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.035,.055),shade*.77);
          float vent=abs(side-.156-.38*(vGuest.y-.91));
          // Reflective piping just inside the yoke and a bound hem.
          float trim=min(1.,.008/seam);
          float piping=(1.-smoothstep(.002,.003+.56*seam,abs(chest-1.143)))*step(.42,vGuest.w)*trim;
          float binding=1.-smoothstep(.001,.004+seam,abs(chest-.747));
          diffuseColor.rgb*=1.-.36*binding;
          diffuseColor.rgb+=piping*vec3(.124,.138,.15);
          float chestSide=smoothstep(.06,.14,-vGuest.z);
          float pocket=(1.-smoothstep(.077,.089,abs(vGuest.y-.914)))*chestSide;
          float flap=1.-smoothstep(.007,.011+.57*seam,vent);
          float tape=1.-smoothstep(.002,.004+.52*seam,vent);
          float guard=(1.-smoothstep(.009,.018+.42*seam,side))*chestSide;
          diffuseColor.rgb*=1.-trim*(.22*guard+pocket*(.27*flap+.49*tape));
        `),this.cloth(w,!0)});const r=i.find(w=>!Array.isArray(w.mat)&&w.mat.name.includes("DarkGear"))?.mat;r&&!Array.isArray(r)&&(r.onBeforeCompile=w=>{Bn(w),w.vertexShader=`varying vec3 vKit;
`+w.vertexShader.replace("#include <begin_vertex>",`
          #include <begin_vertex>
          vKit=vec3(position.y,fract(length(instanceMatrix[0].xyz)*13.71),
                    fract(length(instanceMatrix[1].xyz)*27.43));
        `),w.uniforms.uWinter={value:_i()},w.uniforms.uGuestDEM=Ft.uTlHeight,w.uniforms.uGuestBounds=Ft.uTlBounds,w.uniforms.uGuestSun=Ft.uTlSunVis,w.fragmentShader=Ni+`
          varying vec3 vKit;
          uniform sampler2D uGuestDEM,uGuestSun;
          uniform vec4 uGuestBounds;
        `+w.fragmentShader.replace("#include <color_fragment>",`
          #include <color_fragment>
          float bright=step(.76,vKit.y);
          // Keep the strap, foam rim, ear pads and vents independent of
          // the shell even on a white helmet. CROWN in build_crowd.py.
          vec3 pigment=vColor.rgb-vec3(.323,.429,.503);
          float hat=step(dot(pigment,pigment),.0016);
          float pants=step(.215,vKit.x)*(1.-step(.71,vKit.x));
          // Identify the gold coating from the authored pigment before the
          // glTF material factor (0.80 linear) darkens it.
          float lens=step(.87,vColor.r)*step(.31,vColor.g)*step(vColor.b,.16)*step(1.26,vKit.x);
          vec3 shell=mix(vec3(.26,.30,.33),vec3(.72,.70,.59),step(.88,vKit.y));
          vec3 cloth=mix(vec3(.10,.084,.078),vec3(.35,.31,.224),step(.84,vKit.y));
          diffuseColor.rgb=mix(diffuseColor.rgb,cloth,step(.56,vKit.y)*pants*.76);
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.025,.032,.049),shell,bright),hat);
          // Elastic is a dyed piece, separate from the visor and shell.
          // The depth and visible rigs use the same seven baked poses.
          vec3 tag=vColor.rgb-vec3(.125,.159,.283);
          float band=step(dot(tag,tag),.0008);
          vec3 strap=mix(vec3(.031,.038,.043),vec3(.261,.073,.046),step(.48,vKit.z));
          strap=mix(strap,vec3(.48,.47,.391),step(.71,vKit.z));
          diffuseColor.rgb=mix(diffuseColor.rgb,strap,band);
          vec3 tint=mix(vec3(.038,.139,.248),vec3(.214,.046,.115),step(.31,vKit.z));
          tint=mix(tint,vec3(.087,.289,.199),step(.535,vKit.z));
          tint=mix(tint,diffuseColor.rgb,step(.76,vKit.z));
          diffuseColor.rgb=mix(diffuseColor.rgb,tint,lens);
        `).replace("#include <roughnessmap_fragment>",`
          #include <roughnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,.34,hat);
          roughnessFactor=mix(roughnessFactor,.125,lens);
        `).replace("#include <opaque_fragment>",`
          if(lens>.5 && length(vViewPosition)<64.){
            vec3 eye=normalize(vViewPosition);
            vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
            // The optical surface itself supplies both principal
            // curvatures. Thin-film colour depends on incidence, not
            // screen height or an artificial band at the horizon.
            vec3 origin=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
            vec2 dir=normalize(ray.xz+.0001);
            float slope=ray.y/max(.025,length(ray.xz));
            float horizon=-.56,range=21.,landing=24.;
            // Read the actual valley skyline only on the small mirror
            // surface. The sun mask distinguishes lit snow from a bowl.
            for(int k=0;k<9;k++){
              vec2 p=(origin.xz+dir*range-uGuestBounds.xy)/uGuestBounds.zw;
              if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))break;
              float grade=(textureLod(uGuestDEM,p,0.).r-origin.y)/range;
              if(k==0||grade>horizon&&slope>horizon)landing=range;
              horizon=max(horizon,grade);
              range*=1.87;
            }
            float light=textureLod(uGuestSun,(origin.xz+dir*landing-uGuestBounds.xy)/uGuestBounds.zw,0.).r;
            float angle=slope-horizon;
            vec3 field=winterRadiance(vec3(dir.x,clamp(angle,-.99,.99),dir.y));
            vec3 snow=mix(vec3(.12,.18,.29),vec3(.65,.73,.81),light)*(.36+field*.92);
            vec3 ridge=mix(snow,vec3(.044,.062,.094),smoothstep(-.29,0.,angle));
            vec3 sky=mix(ridge,vec3(.12,.29,.49)*(.46+1.22*field),smoothstep(-.01,.033,angle));
            float exposure=clamp(dot(outgoingLight,vec3(.49,.58,.19))+.27,.092,1.16);
            float grazing=1.-max(0.,dot(eye,normal));
            vec3 coating=mix(diffuseColor.rgb+.024,vec3(.082,.128,.21),grazing*grazing);
            outgoingLight=exposure*(coating*(.067+2.05*sky.g)+sky*(.29+.71*pow(grazing,4.)));
          }
          #include <opaque_fragment>`),this.cloth(w,!1)});const a=Array.from({length:s},()=>new xt),l=[],c=new jt(.22,.13,1.58,5,3).translate(0,.81,0),h=c.attributes.position,u=new Float32Array(h.count*3);for(let w=0;w<h.count;w++){const v=h.getY(w);u.fill(v<.7?.09:v>1.5?.28:1,w*3,w*3+3)}c.setAttribute("color",new wt(u,3));const d={geo:c,mat:new ps({vertexColors:!0})},m=new Float32Array(s*5),p=new Float32Array(s*2),f=i.map(({geo:w,mat:v})=>({geo:Tr(w),mat:v})),g=kr(i,e),x=new si(this.riders,g??i,d,a,this.mobilePerf?168:246,2.5,!0,l,m,f,this.mobilePerf?8.5:14,g?i:void 0,this.mobilePerf?26:35,p);x.count=0;for(const w of this.riders.children)w.receiveShadow=!1,w instanceof Xt&&w.material===r&&w.castShadow&&(w.customDepthMaterial=En());return{poses:a,jackets:l,batch:x,weights:m,reach:p,support:new ph(f),marker:el(i[1].geo)}}writeReflections(t,s){let e=0;if(this.ready&&this.group.visible)for(const i of[this.skiInst,this.boardInst])for(let n=0;n<i.batch.count&&e<t.instanceMatrix.count;n++){const o=i.poses[n];this.pt.setFromMatrixPosition(o).distanceToSquared(s)>9216||(t.setMatrixAt(e,o),t.setColorAt(e++,i.jackets[n]))}t.count=e,e&&(t.instanceMatrix.needsUpdate=!0,t.instanceColor.needsUpdate=!0)}glance(t,s){if(!this.ready||!this.group.visible)return 0;const e=Math.sin(s),i=Math.cos(s);let n=0,o=0;for(const r of[this.skiInst,this.boardInst])for(let a=0;a<r.batch.count;a++){const l=r.poses[a].elements,c=l[12]-t.x,h=l[14]-t.z,u=c*c+h*h;if(u>196||Math.abs(l[13]-t.y)>6)continue;const d=-c*e-h*i,m=-c*i+h*e;if(d<-.6||Math.abs(m)>7)continue;const p=(1-L.smoothstep(u,9,196))*L.smoothstep(d,-.6,1.9);p<=o||(o=p,n=p*L.clamp(Math.atan2(m,Math.max(.84,d)),-.62,.62))}return n}cameraRise(t,s){if(!this.ready||!this.group.visible)return 0;let e=0;for(const i of[this.skiInst,this.boardInst])for(let n=0;n<i.batch.count;n++){const o=i.poses[n].elements,r=o[12]-t.x,a=o[14]-t.z;r*r+a*a>36||(e=Math.max(e,xh(t,o,s)))}return e}guestPass(t,s){!this.ready||!this.group.visible||(this.skiInst.batch.guestPass(t,s),this.boardInst.batch.guestPass(t,s))}get nearGuest(){return this.group.visible&&this.nearestSq<7.4*7.4}get guestFocus(){return this.group.visible&&this.fromEye<121?this.portrait:null}prepareView(t,s,e,i,n,o=0){this.eye.copy(t),this.wakeView.copy(s),this.nearestSq=this.fromEye=1/0,this.passing.transform=void 0;let r=8.4*8.4;if(!this.ready||!this.group.visible)return;this.skiInst.batch.update(t,s,e,i,o),this.boardInst.batch.update(t,s,e,i,o);const a=this.contact;let l=0;for(const c of[this.skiInst,this.boardInst])for(let h=0;h<c.batch.count;h++){const u=c.poses[h];if(this.pt.setFromMatrixPosition(u).distanceToSquared(t)>12100)continue;if(n){this.nearestSq=Math.min(this.nearestSq,this.pt.distanceToSquared(n));const m=this.pt.distanceToSquared(t);m<r&&(this.guestBounds.center.copy(this.pt).y+=.91,s.intersectsSphere(this.guestBounds)&&(this.passing.set(u,c.marker,c.weights,c.reach,h),r=m)),m<this.fromEye&&s.containsPoint(this.pt)&&(this.fromEye=m,this.portrait.copy(this.pt))}const d=c.weights[h*5]-c.weights[h*5+1];if(h<this.targetActivePerType){const m=c===this.boardInst,p=(m?this.activeBoard:this.activeSki)[h],f=ki(p.knockedTimer,3.2);this.tracks.sample(h+(m?this.maxActivePerType:0),u,m,this.terrain,f,!1,d)}else{const m=c===this.boardInst,p=h-this.targetActivePerType,f=(m?this.prepBoard:this.prepSki)[p];if(f.slide>.6){const g=this.maxActivePerType*2+(m?this.maxPrepPerType:0);this.tracks.sample(g+p,u,m,this.terrain,ki(f.knockedTimer,3.4),!0,d)}}u.elements[5]>.69&&a.setMatrixAt(l++,u)}this.tracks.flush(),a.visible=l>0,a.count=l,l&&(a.instanceMatrix.clearUpdateRanges(),a.instanceMatrix.addUpdateRange(0,l*16),a.instanceMatrix.needsUpdate=!0)}async init(t,s=[],e=[],i){this.fabric=i;const[n,o,r]=await Promise.all([_t(this.loader,gt("/models/npc_ski.glb?v=23"),1276848),_t(this.loader,gt("/models/npc_snowboard.glb?v=23"),1405432),fetch(gt("/models/guest_lod.bin?v=17")).then(g=>g.ok?g.arrayBuffer():void 0).catch(()=>{})]);this.skiInst=this.buildInstancedGroup(n.scene,this.maxInstPerType,r),this.boardInst=this.buildInstancedGroup(o.scene,this.maxInstPerType,r);const a=t.filter(wh);if(a.length===0)return;const l=[...a].sort((g,x)=>(x.featured?1:0)-(g.featured?1:0)),c=l.map(g=>({trail:g,curve:new ei(g.points.map(x=>new U(x[0],x[1],x[2])))})),h=g=>{const x=[];for(let w=0;w<this.maxActivePerType;w++){const v=w<52?w%Math.min(8,c.length):w%c.length,{trail:b,curve:S}=c[v],k=b.difficulty==="novice"||b.difficulty==="easy"?6.2+Math.random()*3.8:10.2+Math.random()*9,P=mn(w,g,1);x.push({route:new un,curve:S,trailLen:Math.max(100,b.length),trailWidth:b.width,t:w<4?.012+Math.random()*.033:.04+Math.random()*.92,speed:k,weaveAmp:Math.min(k*.48,b.width*(.09+Math.random()*.15)),weaveFreq:.76+Math.random()*.57,edgeLoad:0,phase:Math.random()*Math.PI*2,isSnowboard:g,jacketColor:P,wx:0,wy:0,wz:0,vx:0,vz:0,knockedTimer:0,fallSide:1,delay:0,hitCooldown:0})}return x},u=[],d=e.find(g=>g.kind==="summit_lodge");if(d)for(let g=0;g<24;g++){const x=g/24*Math.PI*2+Math.random()*.3,w=11+Math.random()*24;u.push({x:d.pos[0]+Math.cos(x)*w,z:d.pos[2]+Math.sin(x)*w,yaw:Math.random()*Math.PI*2,zone:"summit"})}const m=l.slice(0,Math.min(8,l.length));for(const g of m){const x=new Se(g.points.map(w=>new U(w[0],w[1],w[2])));for(let w=0;w<4;w++){const v=x.getPointAt(.015+w*.012),b=x.getTangentAt(.015+w*.012),S=-b.z,M=b.x,k=Math.max(.01,Math.hypot(S,M)),P=w%2===0?1:-1,A=(9.5+Math.random()*5)*P;u.push({x:v.x+S/k*A,z:v.z+M/k*A,yaw:Math.atan2(-b.x,-b.z)+(Math.random()-.5)*.7,zone:"trailhead"})}}const p=s.filter(g=>g.type!=="magic_carpet"&&g.pylons.length>=2);for(const g of p){const x=g.pylons[0],w=g.pylons[1],v=w[0]-x[0],b=w[2]-x[2],S=Math.max(1,Math.hypot(v,b)),M=v/S,k=b/S,P=-k,A=M;for(let z=0;z<5;z++){const T=7.5+z*2.4+Math.random()*.6,R=(z%2-.5)*2.2+(Math.random()-.5)*.6;u.push({x:x[0]-M*T+P*R,z:x[2]-k*T+A*R,yaw:Math.atan2(-M,-k)+(Math.random()-.5)*.3,zone:"lift_queue"})}}const f=g=>{const x=[];for(let w=0;w<this.maxPrepPerType;w++){const v=u[(w*2+(g?1:0))%Math.max(1,u.length)],b=v?v.x:1260+(Math.random()-.5)*30,S=v?v.z:175+(Math.random()-.5)*30,M=this.terrain.getHeight(b,S),k=mn(w,g,2);x.push({route:new un(!0),wx:b,wy:M,wz:S,stagingX:b,stagingZ:S,slide:0,routeTime:0,baseYaw:v?v.yaw:Math.random()*Math.PI*2,idlePhase:Math.random()*Math.PI*2,zone:v?v.zone:"summit",isSnowboard:g,jacketColor:k,knockedTimer:0,knockedDirX:0,knockedDirZ:0,hitCooldown:0})}return x};this.activeSki=h(!1),this.activeBoard=h(!0),this.prepSki=f(!1),this.prepBoard=f(!0),this.ready=!0,this.setDynamicCounts(56,28)}setDynamicCounts(t,s){const e=this.mobilePerf?.38:1;this.targetActivePerType=Math.min(this.maxActivePerType,Math.max(0,Math.round(t*.5*e))),this.targetPrepPerType=Math.min(this.maxPrepPerType,Math.max(0,Math.round(s*.5*e))),this.group.visible=this.ready&&this.targetActivePerType+this.targetPrepPerType>0}setLevel(t){t==="empty"?this.setDynamicCounts(14,8):t==="normal"||t==="auto"?this.setDynamicCounts(58,28):t==="peak"?this.setDynamicCounts(112,54):this.setDynamicCounts(160,80)}resolvePlayerCollision(t,s,e){const i={collided:!1,impactSpeed:0,isPrepSkier:!1};if(!this.ready||e>1.85)return i;const n=1.18,o=n*n,r=l=>{for(let c=0;c<this.targetActivePerType;c++){const h=l[c];if(h.hitCooldown>0)continue;const u=t.x-h.wx,d=t.z-h.wz,m=u*u+d*d;if(m<o&&m>1e-5){const p=Math.sqrt(m),f=u/p,g=d/p;t.x=h.wx+f*(n+.06),t.z=h.wz+g*(n+.06);const x=s.x-h.vx,w=s.z-h.vz,v=x*f+w*g,b=Math.max(2.5,Math.abs(v));v<0?(s.x-=f*v*.92,s.z-=g*v*.92):(s.x+=f*3,s.z+=g*3),s.x*=.76,s.z*=.76,h.knockedTimer=3.2,h.fallSide=h.vx*g-h.vz*f>=0?1:-1,h.hitCooldown=3.25,i.collided=!0,i.impactSpeed=Math.max(i.impactSpeed,b),i.isPrepSkier=!1}}},a=l=>{for(let c=0;c<this.targetPrepPerType;c++){const h=l[c];if(h.hitCooldown>0)continue;const u=t.x-h.wx,d=t.z-h.wz,m=u*u+d*d;if(m<o&&m>1e-5){const p=Math.sqrt(m),f=u/p,g=d/p;t.x=h.wx+f*(n+.06),t.z=h.wz+g*(n+.06);const x=s.x*f+s.z*g,w=Math.max(2.5,Math.hypot(s.x,s.z));x<0&&(s.x-=f*x*1.05,s.z-=g*x*1.05),s.x*=.7,s.z*=.7,h.knockedTimer=3.4,h.knockedDirX=-f,h.knockedDirZ=-g,h.hitCooldown=3.45,i.collided=!0,i.impactSpeed=Math.max(i.impactSpeed,w),i.isPrepSkier=!0}}};return r(this.activeSki),r(this.activeBoard),a(this.prepSki),a(this.prepBoard),i}updatePool(t,s,e,i,n){const o=this.pt,r=this.tangent,a=this.side,l=e.weights;for(let c=0;c<this.targetActivePerType;c++){const h=t[c];h.hitCooldown>0&&(h.hitCooldown=Math.max(0,h.hitCooldown-i)),h.knockedTimer=Math.max(0,h.knockedTimer-i);const u=ki(h.knockedTimer,3.2),d=vh(h.knockedTimer,3.2);h.delay+=i*(1-d);{const m=L.smoothstep(h.t*h.trailLen,14,88),p=h.speed*(.24+.76*m);h.t+=p*i*d/h.trailLen,h.t>=.985&&(h.t=.015),h.curve.frameAt(h.t,o,r),a.set(-r.z,0,r.x).normalize();const f=Math.sin((n-h.delay)*h.weaveFreq+h.phase),g=Math.cos((n-h.delay)*h.weaveFreq+h.phase),x=f*h.weaveAmp*(.26+.74*m);let w=o.x+a.x*x,v=o.z+a.z*x;if(this.collisions?.inBuilding(w,v,1.1)){const W=this.dummy.position.set(w,this.terrain.getHeight(w,v),v);this.collisions.resolve(W,this.contactVelocity,.72),w=W.x,v=W.z}const b=g*h.weaveAmp*(.26+.74*m)*h.weaveFreq/p,S=r.x+a.x*b,M=r.z+a.z*b,k=Math.max(.01,Math.hypot(S,M));h.vx=S/k*p*d,h.vz=M/k*p*d;const P=Math.atan2(-S,-M),A=.5+.5*Math.sin(7.83*h.phase),z=.5+.5*Math.cos(3.65*h.phase),T=n*(2.12+1.46*z+.054*h.speed)+h.phase*1.73,R=Math.sin(T)*.18+.074*Math.sin(1.74*T+h.phase),D=(i>1e-4&&h.route.frame>=0&&u<.01&&(h.route.goalX-w)**2+(h.route.goalZ-v)**2<16?L.clamp(Math.sin(h.route.yaw-P)*p/(9.81*i),-1.22,1.22):0)-h.edgeLoad;h.edgeLoad+=D*(1-Math.exp(-i*(6.9+4*z)));const E=-f*Math.min(.94,.59-.32*A+h.speed*.028),F=L.clamp(.42*E+.83*h.edgeLoad+R*(1-Math.abs(f)*.52),-.96,.96);l[c*5]=Math.max(0,-F),l[c*5+1]=Math.max(0,F);const I=L.clamp(.18+.47*A+.29*Math.sin(T+.94)+.14*Math.cos(T*.61),0,.96);l[c*5+2]=I*(1-Math.abs(F))*(1-.57*Math.min(1,Math.abs(D)));const _=(.37+.35*z)*Math.sin(1.37*T+h.phase)+.19*Math.sin(.52*T)-.43*F+.25*Math.sin(T*2.07+h.phase*.71)+.32*Math.cos(h.phase*1.57)+.46*D-.29*g,N=u>0?0:(1-.36*Math.abs(F))*(1-L.smoothstep(h.knockedTimer,3.09,3.2));e.reach[c*2]=L.clamp(-_,0,1)*N,e.reach[c*2+1]=L.clamp(_,0,1)*N;const Y=3.2-h.knockedTimer,V=h.fallSide;let H=0,X=0;if(u>0){const W=Math.max(0,Y-.53),K=Math.sin(W*14.7)*Math.exp(-W*4.7),Z=L.smootherstep(Y,.98,1.51)*(1-L.smootherstep(Y,1.51,1.94)),q=L.smootherstep(Y,1.79,2.56),j=L.clamp(.988-.2*Z-.076*q-.062*K,.68,1);fn(l,c,u*j,V);const O=L.smoothstep(u,.02,1),G=u>.42?e.support.tip(l,c,V,h.phase):1.19,J=L.smoothstep(u,.42,.94),Q=L.lerp(1.19,G,J);H=V*O*(Q+.148*K-.063*Z-.042*q),X=V*u*(.31+.32*L.smoothstep(Y,.36,1.19)-.17*Z-.32*q)}else l[c*5+3]=l[c*5+4]=0;this.spacing.plan(h.route,w,v,P+X,H,u)}e.jackets[c]=h.jacketColor}for(let c=0;c<this.targetPrepPerType;c++){const h=s[c];h.hitCooldown>0&&(h.hitCooldown=Math.max(0,h.hitCooldown-i));const u=this.targetActivePerType+c;h.knockedTimer=Math.max(0,h.knockedTimer-i);const d=ki(h.knockedTimer,3.4);{const m=n*(1.46+.55*Math.sin(h.idlePhase))+h.idlePhase;let p=0,f=0,g=0,x=0;if(h.wx=h.stagingX,h.wz=h.stagingZ,h.slide>0){const G=n*(h.isSnowboard?.48:.34)+h.idlePhase*1.67,J=L.smoothstep(Math.sin(G),-.76,.83);let Q=h.slide*(.96*J+.02*(1+Math.sin(m*.67)));if(h.slide<=3.4)x=Math.cos(G)*4*J*(1-J)*Math.min(1,h.slide*.69);else{h.routeTime+=i*(1-d);const $=yh(h.routeTime,h.slide,h.idlePhase,this.glide);Q=$.x,p=$.y,f=$.z,g=$.w}h.wx=h.stagingX-Math.sin(h.baseYaw)*Q+Math.cos(h.baseYaw)*g,h.wz=h.stagingZ-Math.cos(h.baseYaw)*Q-Math.sin(h.baseYaw)*g}const w=Math.sin(m),v=Math.max(0,Math.cos(m*.67+h.idlePhase)),b=v*v*(h.zone==="lift_queue"?.56:.84),S=Math.abs(Math.sin(p+.048*f)),M=f*f*L.smoothstep(S,0,.56),k=M*Math.sin(p*2),P=Math.sin(m*3.1),A=Math.abs(x),z=f*P*(1-.89*M),T=L.clamp((w*(.154+b*.34)+.32*z+.41*x)*(1-.94*M)-.86*M-.086*k,-.92,.92),R=p+(.034+.042*v)*w*(1-.93*f),C=h.knockedDirZ*Math.sin(h.baseYaw)-h.knockedDirX*Math.cos(h.baseYaw)>0?1:-1,B=h.wx+h.knockedDirX*.64*d,D=h.wz+h.knockedDirZ*.64*d;l[u*5]=Math.max(0,-T),l[u*5+1]=Math.max(0,T),l[u*5+2]=Math.max(0,Math.min(1-Math.abs(T),.83-b+.17*Math.sin(m*1.82)-f*.21-.48*z-.37*M-.44*A));const E=Math.sin(h.idlePhase*17.54),F=n*(.51+.18*E)+h.idlePhase*7.71,I=L.smootherstep(Math.sin(F),.21,.934),_=(1-f)*(1-.86*A)*(h.zone==="lift_queue"?.37:1),N=h.isSnowboard&&E<.23?I*_*.86:0,Y=E>=.23?_*I*(h.isSnowboard?.83:.43):0,V=E<-.16?.46*_*(1-I):0,H=1-N-Y,X=u*5,W=1-l[X]-l[X+1];l[X+2]=L.lerp(l[X+2],W,V);for(let G=0;G<3;G++)l[X+G]*=H;const K=f*Math.sin(m*3.1-.84)*(1-.79*M),Z=(Math.sin(m*1.35+h.idlePhase)*(.28+.55*v+.09*f)+.51*_*Math.sin(F*2.13)-.59*M-.32*k+.68*K-.48*x)*(d>0?0:1)*(1-.73*N-.69*Y);e.reach[u*2]=L.clamp(Z,0,1),e.reach[u*2+1]=L.clamp(-Z,0,1),fn(l,u,d,C);const q=(1-l[X+3]-l[X+4])*(1-d);l[X+3]+=q*Y,l[X+4]+=q*N;const j=d>.42?e.support.tip(l,u,C,h.idlePhase):1.24,O=L.lerp(1.24,j,L.smoothstep(d,.42,.97));this.spacing.plan(h.route,B,D,h.baseYaw+R,.021*w*(1-d)+C*O*d,d)}e.jackets[u]=h.jacketColor}e.batch.count=this.targetActivePerType+this.targetPrepPerType}place(t,s,e,i){for(let n=0;n<e.batch.count;n++){const o=n<this.targetActivePerType?t[n]:s[n-this.targetActivePerType],{x:r,z:a,yaw:l,tilt:c,down:h}=o.route;if(o.wx=r,o.wz=a,o.wy=this.terrain.getHeight(r,a),this.align(r,o.wy,a,l,c),this.fitGuest(e.poses[n],"phase"in o?o.phase:o.idlePhase),h>0&&e.support.settle(e.poses[n],e.weights,n,this.terrain),"fallSide"in o&&this.powder&&o.knockedTimer<=0){const u=(r-this.eye.x)**2+(a-this.eye.z)**2+(o.wy-this.eye.y)**2,d=this.spraySeats;if(u<d[2]){if(this.guestBounds.center.set(r,o.wy+.28,a),!this.wakeView.intersectsSphere(this.guestBounds))continue;let m=2;for(;m>0&&u<d[m-1];)d[m]=d[m-1],this.passers[m]=this.passers[m-1],m--;d[m]=u,this.passers[m]=o.isSnowboard?~n:n}}"fallSide"in o&&o.knockedTimer>2.12&&this.powder?.fallSpray(e.poses[n],o.vx,o.vz,h,i,o.fallSide)}}update(t,s,e){if(!(!this.ready||this.targetActivePerType+this.targetPrepPerType===0)&&(this.tracks.tick(t),this.spacing.begin(t),this.updatePool(this.activeSki,this.prepSki,this.skiInst,t,s),this.updatePool(this.activeBoard,this.prepBoard,this.boardInst,t,s),this.spacing.solve(this.collisions),this.spraySeats.fill(576),this.place(this.activeSki,this.prepSki,this.skiInst,t),this.place(this.activeBoard,this.prepBoard,this.boardInst,t),this.powder&&this.group.visible))for(let i=0;i<3&&this.spraySeats[i]<576;i++){const n=this.passers[i],o=n<0,r=o?~n:n,a=o?this.boardInst:this.skiInst,l=(o?this.activeBoard:this.activeSki)[r],c=a.weights[r*5+1]-a.weights[r*5],{x:h,z:u,lastX:d,lastZ:m}=l.route,p=h-d,f=u-m;if(t<1e-5||p*p+f*f>4)continue;const g=this.spraySeats[2]<576?3:this.spraySeats[1]<576?2:1;this.powder.guestWake(i,t,a.poses[r],p/t,f/t,c,o,g)}}}const gn=`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`,Qn=`
  precision highp float;
  varying vec2 vUv;

  uniform sampler2D uHeight;
  uniform sampler2D uSplat;
  uniform float uGrid;
  uniform float uWorld;
  uniform vec2 uOrigin;
  uniform float uTexel;
  uniform float uCenter;
  uniform float uHalf;
  uniform float uMaxH;
  uniform float uBias;
  uniform vec3 uSunDir;
  uniform float uSoft;
  uniform float uForestShadow;
  uniform float uTreeH;
  uniform float uAoPower;
  uniform float uTpiNear;
  uniform float uTpiFar;
  uniform float uTpiGain;
  uniform float uTpiAmp;

  // Manual bilinear height lookup (R32F textures cannot be linearly filtered everywhere).
  float sampleH(vec2 xz) {
    vec2 g = clamp((xz - uOrigin) / uTexel, vec2(0.0), vec2(uGrid - 1.001));
    vec2 g0 = floor(g);
    vec2 f = g - g0;
    vec2 uv0 = (g0 + 0.5) / uGrid;
    vec2 uv1 = (g0 + 1.5) / uGrid;
    float h00 = texture2D(uHeight, uv0).r;
    float h10 = texture2D(uHeight, vec2(uv1.x, uv0.y)).r;
    float h01 = texture2D(uHeight, vec2(uv0.x, uv1.y)).r;
    float h11 = texture2D(uHeight, uv1).r;
    return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y);
  }

  bool outside(vec2 p) {
    return abs(p.x - uCenter) > uHalf || abs(p.y - uCenter) > uHalf;
  }
`,Mh=`
  ${Qn}

  uniform sampler2D uDistrict;
  uniform bool uHasDistrict;
  // Walk from a ground receiver towards the sun. No camera shadow cascade
  // is available at city distances. Use the green channel of the existing
  // shadow target so neither the lit building nor a skier self-occludes.
  float cityLight(vec2 xz,float h0) {
    if(!uHasDistrict||uSunDir.y<.015)return 1.;
    vec2 dir=normalize(uSunDir.xz+vec2(.000001));
    float rise=uSunDir.y/max(.001,length(uSunDir.xz));
    float shadow=0.;
    for(int i=0;i<23;i++){
      float d=3.+float(i)*(5.+.36*float(i));
      vec2 p=xz+dir*d;
      vec2 uv=(p-uOrigin)/uWorld;
      float h=texture2D(uDistrict,uv).g*127.5;
      if(h>1.5 && !outside(p)){
        float gap=h+sampleH(p)-h0-d*rise;
        float covered=smoothstep(-2.-d*.035,1.,gap);
        shadow=max(shadow,covered*(1.-smoothstep(115.,310.,d)));
        if(shadow>.96)break;
      }
    }
    return 1.-shadow*.83;
  }

  // Soft heightfield shadow: min over the ray of k * (rayHeight - terrainHeight) / distance,
  // which widens the penumbra with blocker distance (cheap approximation of the sun's angular size).
  float sunVisibility(vec2 xz, float h0) {
    float horiz = length(uSunDir.xz);
    if (horiz < 1e-4) return 1.0;
    vec2 dir = uSunDir.xz / horiz;
    float tanS = uSunDir.y / horiz;
    if (tanS <= 0.0) return 0.0;

    float res = 1.0;
    float d = uTexel * 1.25;
    for (int i = 0; i < SUN_STEPS; i++) {
      vec2 p = xz + dir * d;
      if (outside(p)) break;
      float h = sampleH(p);
      float rayH = h0 + tanS * d;
      res = min(res, uSoft * (rayH - h - uBias) / d);
      if (res <= 0.0) { res = 0.0; break; }
      if (rayH > uMaxH) break;
      d *= SUN_GROWTH;
    }
    return clamp(res, 0.0, 1.0);
  }

  // Long, soft conifer shadows smeared along the sun azimuth using the forest splat mask.
  float forestVisibility(vec2 xz) {
    if (uForestShadow <= 0.001) return 1.0;
    float horiz = max(length(uSunDir.xz), 1e-4);
    vec2 dir = uSunDir.xz / horiz;
    float tanS = max(uSunDir.y / horiz, 0.05);
    float len = clamp(uTreeH / tanS, 0.0, 260.0);
    float occ = 0.0;
    for (int i = 0; i < 10; i++) {
      float t = (float(i) + 0.5) / 10.0;
      vec2 p = xz + dir * len * t;
      vec2 suv = clamp((p - uOrigin) / uWorld, 0.001, 0.999);
      float f = texture2D(uSplat, suv).b;
      // Trees close to the shaded point occlude more than the far end of the shadow streak.
      occ = max(occ, f * (1.0 - 0.55 * t));
    }
    return 1.0 - occ * uForestShadow;
  }

  void main() {
    vec2 xz = uOrigin + vUv * uWorld;
    float h0 = sampleH(xz);
    float vis = sunVisibility(xz, h0) * forestVisibility(xz);
    gl_FragColor = vec4(vis,vis*cityLight(xz,h0),vis,1.0);
  }
`,Sh=`
  ${Qn}

  // Largest tangent of the elevation angle from (xz, h0) toward the horizon along one azimuth.
  float horizonTan(vec2 xz, float h0, vec2 dir) {
    float maxTan = 0.0;
    float d = uTexel * 1.5;
    for (int i = 0; i < SKY_STEPS; i++) {
      vec2 p = xz + dir * d;
      if (outside(p)) break;
      float h = sampleH(p);
      maxTan = max(maxTan, (h - h0 - uBias) / d);
      d *= SKY_GROWTH;
    }
    return maxTan;
  }

  void main() {
    vec2 xz = uOrigin + vUv * uWorld;
    float h0 = sampleH(xz);

    // 1) Sky visibility with an exaggerated horizon (valleys, couloirs and cliff bases read clearly on snow,
    //    where the physically exact term is almost flat because snow albedo is so high).
    float acc = 0.0;
    for (int a = 0; a < SKY_AZ; a++) {
      float ang = (float(a) + 0.5) / float(SKY_AZ) * 6.28318530718;
      vec2 dir = vec2(cos(ang), sin(ang));
      float hAng = atan(horizonTan(xz, h0, dir));
      acc += 1.0 - sin(min(hAng * uAoPower, 1.5707963));
    }
    float sky = acc / float(SKY_AZ);

    // 2) Multi-scale topographic position index: ridges (+) catch more sky and bounce light,
    //    hollows (-) sit in shade. This is what gives a featureless snowfield readable macro shape.
    float sumNear = 0.0;
    float sumFar = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982;
      vec2 d = vec2(cos(a), sin(a));
      sumNear += sampleH(xz + d * uTpiNear);
      sumFar += sampleH(xz + d * uTpiFar);
    }
    float tpi = (h0 - sumNear / 8.0) / uTpiNear * 0.6 + (h0 - sumFar / 8.0) / uTpiFar * 0.4;
    float expo = clamp(0.5 + tpi * uTpiGain, 0.0, 1.0);
    float ambient = sky * mix(1.0 - uTpiAmp, 1.0 + uTpiAmp, expo);

    // R = combined ambient factor (0..1.5 range stored as 0..1), G = exposure, B = raw sky visibility
    gl_FragColor = vec4(clamp(ambient / 1.5, 0.0, 1.0), expo, sky, 1.0);
  }
`;class vn{constructor(t,s={}){this.renderer=t,this.opts={resolution:s.resolution??1024,sunSteps:s.sunSteps??160,sunGrowth:s.sunGrowth??1.04,softness:s.softness??12,bias:s.bias??1.2,skyAzimuths:s.skyAzimuths??12,skySteps:s.skySteps??44,skyGrowth:s.skyGrowth??1.1,aoPower:s.aoPower??2.2,tpiNear:s.tpiNear??40,tpiFar:s.tpiFar??180,tpiGain:s.tpiGain??2.4,tpiAmp:s.tpiAmp??.22,splat:s.splat??null,treeHeight:s.treeHeight??13,forestShadow:s.forestShadow??0};const e=n=>new Ae(n,n,{type:kn,format:es,minFilter:Wt,magFilter:Wt,wrapS:Be,wrapT:Be,depthBuffer:!1,stencilBuffer:!1,generateMipmaps:!1});this.sunRT=e(this.opts.resolution),this.skyRT=e(Math.min(this.opts.resolution,512));const i=()=>({uHeight:{value:null},uSplat:{value:null},uDistrict:{value:null},uHasDistrict:{value:!1},uGrid:{value:1025},uWorld:{value:8400},uOrigin:{value:new At(-4200,-4200)},uTexel:{value:8.2},uCenter:{value:0},uHalf:{value:4200},uMaxH:{value:1e3},uBias:{value:this.opts.bias},uSunDir:{value:new U(0,1,0)},uSoft:{value:this.opts.softness},uForestShadow:{value:this.opts.forestShadow},uTreeH:{value:this.opts.treeHeight},uAoPower:{value:this.opts.aoPower},uTpiNear:{value:this.opts.tpiNear},uTpiFar:{value:this.opts.tpiFar},uTpiGain:{value:this.opts.tpiGain},uTpiAmp:{value:this.opts.tpiAmp}});this.sunMat=new Et({uniforms:i(),vertexShader:gn,fragmentShader:Mh,defines:{SUN_STEPS:this.opts.sunSteps,SUN_GROWTH:this.opts.sunGrowth.toFixed(4)},depthTest:!1,depthWrite:!1,toneMapped:!1}),this.skyMat=new Et({uniforms:i(),vertexShader:gn,fragmentShader:Sh,defines:{SKY_AZ:this.opts.skyAzimuths,SKY_STEPS:this.opts.skySteps,SKY_GROWTH:this.opts.skyGrowth.toFixed(4)},depthTest:!1,depthWrite:!1,toneMapped:!1}),this.quad=new Hi(this.sunMat)}quad;heightTex=null;sunMat;skyMat;sunRT;skyRT;src=null;maxH=0;minH=0;opts;get heightTexture(){return this.heightTex}get sunTexture(){return this.sunRT.texture}get skyTexture(){return this.skyRT.texture}setHeightField(t){this.src=t,this.heightTex?.dispose();const s=new ee(t.heights,t.gridSize,t.gridSize,Bi,To);s.minFilter=ss,s.magFilter=ss,s.wrapS=Be,s.wrapT=Be,s.generateMipmaps=!1,s.needsUpdate=!0,this.heightTex=s;let e=1/0,i=-1/0;for(let n=0;n<t.heights.length;n++){const o=t.heights[n];o<e&&(e=o),o>i&&(i=o)}this.minH=e,this.maxH=i;for(const n of[this.sunMat,this.skyMat]){const o=n.uniforms;o.uHeight.value=s,o.uSplat.value=this.opts.splat,o.uGrid.value=t.gridSize,o.uWorld.value=t.worldSize,o.uOrigin.value.set(t.minX,t.minZ),o.uTexel.value=t.worldSize/(t.gridSize-1),o.uCenter.value=t.minX+t.worldSize*.5,o.uHalf.value=t.worldSize*.5,o.uMaxH.value=i+1,o.uBias.value=this.opts.bias,o.uSoft.value=this.opts.softness,o.uForestShadow.value=this.opts.forestShadow,o.uTreeH.value=this.opts.treeHeight,o.uAoPower.value=this.opts.aoPower,o.uTpiNear.value=this.opts.tpiNear,o.uTpiFar.value=this.opts.tpiFar,o.uTpiGain.value=this.opts.tpiGain,o.uTpiAmp.value=this.opts.tpiAmp}}setSplat(t){this.opts.splat=t,this.sunMat.uniforms.uSplat.value=t,this.skyMat.uniforms.uSplat.value=t}setDistrict(t){this.sunMat.uniforms.uDistrict.value=t??null,this.sunMat.uniforms.uHasDistrict.value=!!t}setForestShadow(t){this.opts.forestShadow=t,this.sunMat.uniforms.uForestShadow.value=t}bakeSun(t){return!this.src||!this.heightTex?this.sunRT.texture:(this.sunMat.uniforms.uSunDir.value.copy(t).normalize(),this.renderTo(this.sunRT,this.sunMat),this.sunRT.texture)}bakeSky(){return!this.src||!this.heightTex?this.skyRT.texture:(this.renderTo(this.skyRT,this.skyMat),this.skyRT.texture)}renderTo(t,s){const e=this.renderer,i=e.getRenderTarget(),n=e.autoClear,o=e.shadowMap.autoUpdate;e.autoClear=!0,e.shadowMap.autoUpdate=!1,this.quad.material=s,e.setRenderTarget(t),this.quad.render(e),e.setRenderTarget(i),e.autoClear=n,e.shadowMap.autoUpdate=o}dispose(){this.heightTex?.dispose(),this.sunRT.dispose(),this.skyRT.dispose(),this.sunMat.dispose(),this.skyMat.dispose(),this.quad.dispose()}}function kh(y,t,s,e,i,n){const o=n<=500||i<=940&&globalThis.navigator?.maxTouchPoints>0,r=o?8:Math.min(19,Math.max(9,Math.floor(i*n/69e3))),a=[],l=[],c=new U,h=s.position,u=o?10:343,d=o?91:111,m=n-(o?63:91);function p(M,k,P,A,z){const[T,R,C]=P;if(c.set(T,R+3,C).project(s),Math.abs(c.z)>1||Math.abs(c.x)>1||Math.abs(c.y)>1)return!1;const B=Math.round(i*(1+c.x)/2),D=Math.round(n*(1-c.y)/2);if(B<u||B>i-8||D<d||D>m)return!1;for(let F=1;F<24;F++){const I=F/24;if(e.getBaseHeight(T+(h.x-T)*I,C+(h.z-C)*I)>R+8+(h.y-R)*I)return!1}const E=Math.ceil((30+k.replace(/[^\x00-\x7F]/g,"xx").length*7+(A?44:0))/2);for(const[F,I]of[[0,-28],[0,28],[E,-30],[-E,-30],[E,30],[-E,30]]){const _=B+F,N=D+I;if(!(_-E<u||_+E>i-9||N<d+13||N>m-13)&&!(!o&&_+E>i-207&&N<320)&&!l.some(Y=>Math.abs(Y.x-_)<Y.r+E+4&&Math.abs(Y.y-N)<34)&&!a.some((Y,V)=>Math.abs(Y.x-_)<E+4&&Math.abs(Y.y-N)<18||Math.abs(Y.x+Y.dx-B)<l[V].r+4&&Math.abs(Y.y+Y.dy-D)<18||Math.hypot(Y.x-B,Y.y-D)<12))return l.push({x:_,y:N,r:E}),a.push({id:M,name:k,sub:A,trail:z,x:B,y:D,dx:F,dy:I}),!0}return!1}function f(M){for(const k of[.4,.64,.2,.82,.08,.95])if(p("run-"+M.id,M.name,M.points[Math.floor((M.points.length-1)*k)],void 0,M))return}t&&f(t);const g=o?2:4,x=[...y.landmarks].sort((M,k)=>+(M.kind==="hotel")-+(k.kind==="hotel"));for(const M of x){if(a.length>=g+1)break;M.kind==="hotel"&&a.some(k=>k.id.startsWith("poi-")&&/酒店|饭店|Club ?Med/.test(k.name))||p("poi-"+M.id,M.name,M.pos,o||M.kind==="city"||M.name.includes("m)")?"":M.elev+"m")}const w=y.lifts.filter(M=>M.type!=="magic_carpet"&&M.pylons.length>1),v=a.length+(o?2:3);for(const M of[!0,!1,!0])for(const k of w){const P="stop-"+k.id+(M?"-top":"-base");if(a.length>=v||a.some(T=>T.id===P))continue;const A=k.pylons[M?k.pylons.length-1:0],z=k.name.replace(/（[A-Z]）/g,"").replace(/\s*\(.*\)/g,"");if(p(P,z+(M?"上站":"下站"),A,o?"":(M?k.topElevation:k.baseElevation)+"m"))break}const b=y.trails.filter(M=>M.id!==t?.id),S=M=>(M.name.startsWith("未命名")?0:1e4)+M.length;for(const M of b.sort((k,P)=>S(P)-S(k))){if(a.length>=r)break;f(M)}return a}class Ah{constructor(t,s,e){this.container=t,this.callbacks=s,this.resortMeta=e?.resortMeta??null,this.resortMeta&&(this.climateCtx=fa(this.resortMeta)),e?.initialRideStyle&&(this.currentRideStyle=e.initialRideStyle),e?.initialStance&&(this.currentStance=e.initialStance),e?.initialOutfit&&(this.currentOutfit=e.initialOutfit),e?.initialTimeOfDay&&(this.currentTimeOfDay=e.initialTimeOfDay),e?.initialWeatherMode&&(this.currentWeatherMode=e.initialWeatherMode),e?.initialCrowdLevel&&(this.currentCrowdLevel=e.initialCrowdLevel);const i=t.clientWidth||window.innerWidth,n=t.clientHeight||window.innerHeight;this.mobilePerf=pa(),this.quality=new ma(this.mobilePerf,navigator.hardwareConcurrency,navigator.deviceMemory),this.scene=new hi,this.camera=new ko(54,i/n,this.mobilePerf?8:.25,this.mobilePerf?32e3:36e3),this.camera.position.copy(this.overviewCamPos),this.renderer=new vr({antialias:this.mobilePerf,powerPreference:"high-performance",logarithmicDepthBuffer:!1}),this.renderer.setPixelRatio(this.quality.pixelRatio(i,n,window.devicePixelRatio||1)),this.renderer.setSize(i,n),this.renderer.toneMapping=Uo,this.renderer.toneMappingExposure=this.mobilePerf?1.06:1.02,this.renderer.outputColorSpace=Zt,this.renderer.shadowMap.enabled=!0,this.renderer.shadowMap.type=xr,this.renderer.shadowMap.autoUpdate=!1,this.renderer.shadowMap.needsUpdate=!0,t.appendChild(this.renderer.domElement),this.postFX=new vl(this.renderer,this.scene,this.camera,i,n,this.mobilePerf),this.controls=new ga(this.camera,this.renderer.domElement),this.controls.enableDamping=!0,this.controls.dampingFactor=.065,this.controls.maxPolarAngle=Math.PI*.475,this.controls.minDistance=240,this.controls.maxDistance=8800,this.controls.target.copy(this.overviewLookPos),this.controls.update(),this.terrain=new qr(this.mobilePerf),this.atmosphere=new tl(this.scene,this.renderer,this.mobilePerf),this.terrain.snowDepth=this.atmosphere.snowDepth,this.atmosphere.setGeoContext(this.climateCtx.lat,this.climateCtx.peakElevation),this.innerLightBaker=new vn(this.renderer,this.mobilePerf?{resolution:1024,sunSteps:128,sunGrowth:1.048,skyAzimuths:8,skySteps:32,skyGrowth:1.14,softness:11,bias:1.3,forestShadow:.34,treeHeight:13,aoPower:1.52,tpiNear:40,tpiFar:180,tpiGain:1.75,tpiAmp:.12}:{resolution:1025,sunSteps:176,sunGrowth:1.038,skyAzimuths:12,skySteps:44,skyGrowth:1.1,softness:12,bias:1.2,forestShadow:.35,treeHeight:13,aoPower:1.55,tpiNear:40,tpiFar:180,tpiGain:1.8,tpiAmp:.12}),this.outerLightBaker=new vn(this.renderer,this.mobilePerf?{resolution:320,sunSteps:96,sunGrowth:1.07,skyAzimuths:8,skySteps:24,skyGrowth:1.2,softness:13,bias:2.8,aoPower:1.5,tpiNear:320,tpiFar:1470,tpiGain:1.7,tpiAmp:.12}:{resolution:512,sunSteps:122,sunGrowth:1.06,skyAzimuths:10,skySteps:34,skyGrowth:1.16,softness:15,bias:1.65,aoPower:1.55,tpiNear:236,tpiFar:1450,tpiGain:1.8,tpiAmp:.12}),this.collisions=new Ic,this.park=new Bc(this.terrain),this.skiJumps=new Ec(this.terrain);const o=this.mobilePerf?this.renderer.getContext().getContextAttributes()?.antialias===!0:this.renderer.capabilities.maxSamples>=4;this.resortBuilder=new Lc(this.terrain,this.collisions,this.park,this.mobilePerf,o),this.mobilePerf||(this.postFX.panes=this.resortBuilder.windowReflections,this.postFX.panes.useHistory=!0),this.character=new ah,this.physics=new rh(this.terrain,this.park,this.collisions),this.physics.preferredStance=this.currentStance,this.vfx=new dh(this.terrain,this.mobilePerf),this.crowd=new bh(this.terrain,this.mobilePerf,this.vfx),e?.sharedAudio?(this.audio=e.sharedAudio,this.ownsAudio=!1):(this.audio=new va,this.ownsAudio=!0),this.audio.onTrackChange=r=>this.callbacks.onBgmTrackChange?.(r),this.challenges=new xa(this.terrain),e?.initialHeatmap&&(this.terrain.shaderUniforms.uHeatmapOpacity.value=.72),this.scene.add(this.resortBuilder.group),this.scene.add(this.park.group),this.scene.add(this.skiJumps.group),this.scene.add(this.challenges.group),this.scene.add(this.character.container),this.mobilePerf||(this.character.visor=new Mr(this.terrain,this.collisions,this.crowd),this.terrain.riderShadow=this.postFX.riderShadow=new zr(this.character,this.atmosphere.sunDir,this.renderer,this.crowd,this.atmosphere.sunLight.shadow)),this.scene.add(this.vfx.group),this.scene.add(this.crowd.group),this.character.setVisible(!1),this.nightPisteLight=new mo(16774366,0,88,1.5),this.nightAheadLight=new mo(16773332,0,95,1.5),this.scene.add(this.nightPisteLight,this.nightAheadLight),this.onResizeBound=this.handleResize.bind(this),this.onKeyDownBound=this.handleKeyDown.bind(this),this.onKeyUpBound=this.handleKeyUp.bind(this),this.onPointerDownBound=this.handlePointerDown.bind(this),this.onPointerMoveBound=this.handlePointerMove.bind(this),this.onPointerUpBound=this.handlePointerUp.bind(this),window.addEventListener("resize",this.onResizeBound),window.addEventListener("keydown",this.onKeyDownBound),window.addEventListener("keyup",this.onKeyUpBound),this.renderer.domElement.addEventListener("pointerdown",this.onPointerDownBound),window.addEventListener("pointermove",this.onPointerMoveBound),window.addEventListener("pointerup",this.onPointerUpBound)}mobilePerf;renderer;postFX;scene;camera;controls;terrain;atmosphere;collisions;park;skiJumps;resortBuilder;character;physics;vfx;crowd;audio;ownsAudio=!0;resortMeta=null;climateCtx=wa;overviewCamPos=new U(-680,960,-1120);overviewLookPos=new U(780,310,120);overviewShadowCenter=new U(600,300,150);overviewShadowRadius=2100;challenges;nightPisteLight;nightAheadLight;feedback=new ya;prevAirborneAudio=!1;lastClickTime=0;mobileFramePhase=0;activeDragPointerId=null;lastOverviewPinSig="";resortData=null;mode="overview";cameraMode="third";currentRideStyle="snowboard";currentStance="regular";currentOutfit="crimson_pro";selectedTrail=null;gondolaTrackIndex=0;activeLiftTrack=null;rideT=0;rideTimeScale=1;rideCamView="outside";rideYawOffset=0;ridePitchOffset=0;currentNearbyLift=null;currentTimeOfDay="sunset";currentCrowdLevel="auto";currentWeatherMode="live";liveWeatherCache=null;activeWeatherInfo=null;previewProgress=.04;previewFocalMm=35;previewYawOffset=0;previewPitchOffset=0;isDraggingPreview=!1;lastPointerX=0;lastPointerY=0;keys={left:!1,right:!1,tuck:!1,brake:!1,shiftMod:!1,flipFwd:!1,flipBack:!1,jump:!1,trick:!1};raycaster=new wr;pointerDownPos=new At;camPosSmooth=new U;camLookSmooth=new U;camRelOffsetSmooth=new U(0,1.4,3.2);chasePosOffsetSmooth=new U(0,1.5,2.8);chaseLookOffsetSmooth=new U(0,-1.2,-18);camHeadingSmooth=0;camRollSmooth=0;pursuitSpeed=0;pursuitSide=0;pursuitVelocity=new U;lateralLoad=0;slopeLoad=0;skiOrbitYaw=0;skiOrbitPitch=0;skiOrbitIdleSec=99;wardrobeShowcaseSec=0;camTransitioning=!1;camTargetPos=new U;camTargetLook=new U;tmpFwdBody=new U;tmpRightBody=new U;tmpFwdCam=new U;tmpRightCam=new U;tmpSlopeFwd=new U;tmpDesiredPos=new U;tmpDesiredLook=new U;tmpDesiredOffset=new U;tmpDesiredLookOffset=new U;crowdClearance=0;cameraAnchor=new U;tmpBehindDir=new U;rafId=0;clock=new Mn;elapsed=0;uiEmitAcc=0;disposed=!1;paused=!1;lastTelemetry=null;photoCam=null;innerLightBaker;outerLightBaker;macroLightReady=!1;quality;aoRequested=!0;onResizeBound;onKeyDownBound;onKeyUpBound;onPointerDownBound;onPointerMoveBound;onPointerUpBound;async init(){const t=gt(this.resortMeta?.dataDir??"/data/resorts/jiangjunshan").replace(/\/$/,""),s=(p,f,g)=>{this.disposed||this.callbacks.onProgress?.({percent:p,stage:f,detail:g})},e=()=>new Promise(p=>requestAnimationFrame(()=>p())),i=[["gondola_pro",gt("/models/gondola_pro.glb?v=2"),164e3],["chairlift_pro",gt("/models/chairlift_pro.glb"),56e3],["lift_pylon",gt("/models/lift_pylon.glb?v=2"),153e3],["lift_terminal",gt("/models/lift_terminal.glb?v=4"),253456],["summit_lodge",gt("/models/summit_lodge.glb?v=5"),782216],["base_lodge",gt("/models/base_lodge.glb?v=5"),1042336],["resort_chalet",gt("/models/resort_chalet.glb?v=5"),319532],["pine_tree",gt("/models/pine_tree.glb"),105e3],["pine_larch",gt("/models/pine_larch.glb"),16e4],["snow_cannon",gt("/models/snow_cannon.glb"),1e4],["snowcat",gt("/models/snowcat.glb"),38e3],["ski_jump_tower",gt("/models/ski_jump_tower.glb"),18e3],["park_rail",gt("/models/park_rail.glb"),9e3],["park_box",gt("/models/park_box.glb"),6e3],["npc_ski",gt("/models/npc_ski.glb?v=15"),1093712],["npc_snowboard",gt("/models/npc_snowboard.glb?v=15"),1040488]],n={terrain_meta:400,heightmap:21e5,terrain_splat:86e4,resort_data:95e3,city_data:185e3,skier_pro:155e4,snowboarder_pro:145e4,snowboard_pro:75e3,freeride_pack:2101716};for(const[p,,f]of i)n[p]=f;const o=new ba(n,(p,f,g,x)=>{const w=Math.min(1,p/f),v=Math.min(68,Math.max(4,Math.round(4+w*64)));let b="正在并行下载卫星高程 DEM 与雪道贴图";w>.4&&w<=.8?b="正在加载 3D 滑手、缆车与雪场建筑模型":w>.8&&(b="正在解析 3D 模型与远景群山高程"),s(v,b,`${Fo(p)} / ${Fo(f)} · 资源 ${g}/${x}`)});s(4,"正在连接雪场数据与 3D 资源","初始化卫星 DEM 与模型并发加载");const r=Promise.all(i.map(([p,f,g])=>Ma(f,g,o.makeReporter(p)).catch(()=>null))),[,a,l,c]=await Promise.all([this.terrain.load(t,{onMeta:o.makeReporter("terrain_meta"),onHeightmap:o.makeReporter("heightmap"),onSplat:o.makeReporter("terrain_splat")}),co(`${t}/resort_data.json?v=ne2`,95e3,o.makeReporter("resort_data")),co(`${t}/city_data.json`,185e3,o.makeReporter("city_data")),(this.resortMeta?.id??"jiangjunshan")==="jiangjunshan"?fetch(`${t}/valley_streets.json`).then(p=>p.ok?p.json():void 0).catch(()=>{}):void 0,this.character.load((p,f,g)=>o.makeReporter(p)(f,g)),this.atmosphere.loadRealOuterVista(t,this.terrain.rockRelief,this.terrain.scree,this.terrain.winterCover.texture),r]);if(this.disposed||(o.emit(!0),s(72,"正在计算实景压雪雪道与高程网格",`${a.trails.length} 条雪道 · ${a.lifts.length} 条索道`),await e(),this.disposed))return;if(c?.roads)for(const p of c.roads){for(const f of p.pts)f[1]=this.terrain.getHeight(f[0],f[2]);l.roads.push(p)}this.resortData=a;const h=this.resortMeta?.id??"jiangjunshan",u=this.resortMeta?.shortName??a.resort.name;if(this.atmosphere.setGeoContext(this.resortMeta?.lat??this.climateCtx.lat??47.83,this.resortMeta?.peakElevation??a.resort.peakElevation??1325,this.resortMeta?.lon??this.climateCtx.lon??88.14),this.challenges.setDefinitions(Sa(h,u,a.trails)),this.terrain.gradeTrails(a.trails),s(80,"正在构建地形公园、U型池与跳台群","对齐雪面高程与起跳台曲线"),await e(),this.disposed||(await this.park.build(a.trails),this.disposed)||(this.terrain.setHeightOverride((p,f,g)=>this.park.getWorldHeight(p,f,g),(p,f,g)=>this.park.intersects(p,f,g)),this.skiJumps.build(a.trails),this.atmosphere.joinTerrain(this.terrain.mesh.geometry),this.physics.setSkiJumpSystem(this.skiJumps),s(88,"正在装配缆车索道、雪具大厅与 AI 滑手","构建雪道护栏、森林与山顶地标"),await e(),this.disposed))return;const d=this.resortMeta?.litBy?`LIT BY @${this.resortMeta.litBy.name||this.resortMeta.litBy.github}`:void 0;if(await Promise.all([this.resortBuilder.buildAll(a,l,d),this.crowd.init(a.trails,a.lifts,a.landmarks,this.character.fabricRelief)]),this.disposed||(s(96,"正在初始化太阳大气光照与实时气象","编译着雪面色器并烘焙首帧阴影"),await e(),this.disposed))return;this.initMacroTerrainLight(),Wo(this.scene),this.mobilePerf&&this.character.detail.mobileShadows(this.character.trickGroup,this.atmosphere.sunLight.shadow),this.postFX.riderShadow?.attachReceivers(),Kr(this.scene),this.physics.setResortName(u),this.physics.setTrails(a.trails,a.lifts),this.crowd.setObstacles(this.collisions),this.physics.setCrowdCollider((p,f,g)=>this.crowd.resolvePlayerCollision(p,f,g)),this.character.setStyle(this.currentRideStyle),this.character.applyOutfit(this.currentOutfit),this.physics.style=this.currentRideStyle,this.computeOverviewFraming(h,a),this.camera.position.copy(this.overviewCamPos),this.controls.target.copy(this.overviewLookPos),this.controls.update(),this.setTimeOfDay(this.currentTimeOfDay),this.applyQuality(),this.resortBuilder.setForestShadowCast(!1),this.atmosphere.focusShadowOn(this.overviewShadowCenter,this.overviewShadowRadius);const m=a.trails.find(p=>p.name==="金光大道")||a.trails.find(p=>p.featured)||a.trails[0];this.selectedTrail=m,this.resortBuilder.highlightTrail(null,!0),this.refreshWeatherAndCrowd(),ka(this.climateCtx).then(p=>{this.disposed||(this.liveWeatherCache=p,this.refreshWeatherAndCrowd())}),this.renderer.shadowMap.needsUpdate=!0,this.lastOverviewPinSig="",Wo(this.scene),!(this.mobilePerf&&this.renderer.extensions.has("KHR_parallel_shader_compile")&&(s(99,"正在准备雪场材质","预编译雪道、建筑与索道的着色器"),this.renderer.compile(this.resortBuilder.group,this.camera,this.scene),this.renderer.compile(this.crowd.riders,this.camera,this.scene),await e(),this.disposed))&&(s(100,"雪场实景加载完成",`${u} · 准备进入沙盘`),this.callbacks.onLoaded(a),this.clock.start(),this.animate())}computeOverviewFraming(t,s){if(t==="jiangjunshan"){this.overviewLookPos.set(780,310,120),this.overviewCamPos.set(-680,960,-1120),this.overviewShadowCenter.set(600,300,150),this.overviewShadowRadius=2100;return}let e=1/0,i=-1/0,n=1/0,o=-1/0,r=0,a=0,l=0,c=0,h=0,u=0;for(const R of s.trails){if(R.points.length<2)continue;const C=R.points[0],B=R.points[R.points.length-1];h+=B[0]-C[0],u+=B[2]-C[2];for(const D of R.points)D[0]<e&&(e=D[0]),D[0]>i&&(i=D[0]),D[2]<n&&(n=D[2]),D[2]>o&&(o=D[2]),r+=D[0],a+=D[1],l+=D[2],c++}if(c===0)return;const d=r/c,m=a/c,p=l/c,f=Math.max(1400,Math.hypot(i-e,o-n)),g=Math.hypot(h,u),x=g>10?h/g:-.65,w=g>10?u/g:-.76,v=-w,b=x,S=L.clamp(f*.62,1350,3900),M=L.clamp(f*.3,560,1550),k=this.terrain.meta.worldSize*.46,P=L.clamp(d+x*S+v*S*.28,-k,k),A=L.clamp(p+w*S+b*S*.28,-k,k),z=this.terrain.getBaseHeight(P,A),T=Math.max(m+M,z+380);this.overviewLookPos.set(d,m+40,p),this.overviewCamPos.set(P,T,A),this.overviewShadowCenter.set(d,m,p),this.overviewShadowRadius=L.clamp(f*.65,1800,4200)}setTimeOfDay(t){this.currentTimeOfDay=t,this.atmosphere.applyPreset(t),this.rebakeMacroSunLight(),this.terrain.shaderUniforms.uNightFactor.value=this.atmosphere.nightFactor,this.terrain.shaderUniforms.uSunDir.value.copy(this.atmosphere.sunDir),this.terrain.shaderUniforms.uSunColor.value.copy(this.atmosphere.sunColor),this.resortBuilder.setNightFactor(this.atmosphere.nightFactor),this.skiJumps.setNightFactor(this.atmosphere.nightFactor),t==="sunset"?(this.postFX.configureMood(.2,1.75,this.atmosphere.sunColor,this.atmosphere.nightFactor),this.vfx.setTint(16768959,this.atmosphere.sunDir,this.atmosphere.sunColor,this.atmosphere.nightFactor)):t==="night"?(this.postFX.configureMood(.32,.85,this.atmosphere.sunColor,this.atmosphere.nightFactor),this.vfx.setTint(13163775,this.atmosphere.sunDir,this.atmosphere.sunColor,this.atmosphere.nightFactor)):(this.postFX.configureMood(.12,2.6,this.atmosphere.sunColor,this.atmosphere.nightFactor),this.vfx.setTint(16777215,this.atmosphere.sunDir,this.atmosphere.sunColor,this.atmosphere.nightFactor)),this.refreshWeatherAndCrowd(),this.renderer.shadowMap.needsUpdate=!0}setHeatmap(t){this.terrain.shaderUniforms.uHeatmapOpacity.value=t?.72:0}initMacroTerrainLight(){const t=this.terrain.getHeightFieldSource();this.innerLightBaker.setSplat(this.terrain.splatTexture),this.innerLightBaker.setDistrict(this.terrain.district),this.innerLightBaker.setHeightField(t),this.innerLightBaker.bakeSky(),this.innerLightBaker.bakeSun(this.atmosphere.sunDir),Ft.uTlHeight.value=this.innerLightBaker.heightTexture,Ft.uTlSunVis.value=this.innerLightBaker.sunTexture,Ft.uTlSkyVis.value=this.innerLightBaker.skyTexture,Ft.uTlBounds.value.set(t.minX,t.minZ,t.worldSize,t.worldSize);const s=this.atmosphere.getOuterHeightFieldSource();s&&(this.outerLightBaker.setHeightField(s),this.outerLightBaker.bakeSky(),this.outerLightBaker.bakeSun(this.atmosphere.sunDir),this.atmosphere.setOuterLightTextures(this.outerLightBaker.sunTexture,this.outerLightBaker.skyTexture)),this.macroLightReady=!0}rebakeMacroSunLight(){if(!this.macroLightReady)return;this.innerLightBaker.bakeSun(this.atmosphere.sunDir),this.atmosphere.getOuterHeightFieldSource()&&(this.outerLightBaker.bakeSun(this.atmosphere.sunDir),this.atmosphere.setOuterLightTextures(this.outerLightBaker.sunTexture,this.outerLightBaker.skyTexture))}setMacroLightStrength(t,s){Ft.uTlSunStrength.value=t,Ft.uTlAoStrength.value=s,this.atmosphere.setOuterLightStrength(Math.min(t,s))}setMacroLightDebug(t){Ft.uTlDebug.value=t}setAmbientOcclusion(t,s=.24,e=.5){this.aoRequested=t,this.postFX.setAmbientOcclusion(t&&this.quality.ao,s,Math.min(e,this.quality.aoScale))}setToneMappingMode(t){const s={agx:br,aces:Uo,neutral:yr};this.renderer.toneMapping=s[t]}setGrading(t){this.postFX.setGrading(t)}setExposure(t){this.renderer.toneMappingExposure=t}setSnowAlbedoScale(t){this.terrain.shaderUniforms.uAlbedoScale.value=t}setLightBudget(t){t.sun!==void 0&&(this.atmosphere.sunLight.intensity=t.sun),t.hemi!==void 0&&(this.atmosphere.hemiLight.intensity=t.hemi),t.env!==void 0&&(this.scene.environmentIntensity=t.env)}setCrowdLevel(t){this.currentCrowdLevel=t,this.refreshWeatherAndCrowd(),this.renderer.shadowMap.needsUpdate=!0}setWeatherMode(t){this.currentWeatherMode=t,this.refreshWeatherAndCrowd(),this.renderer.shadowMap.needsUpdate=!0}refreshWeatherAndCrowd(){const t=this.liveWeatherCache||Ta(this.climateCtx),s=za(this.currentWeatherMode,t);this.activeWeatherInfo=s,this.atmosphere.applyWeather(s),this.vfx.setWeather(s);const e=L.degToRad(s.windDirDeg),i=s.windKmh/3.6,n=s.condition==="heavy_snow"?.09:s.condition==="light_snow"?.025:0;this.physics.setWeatherParams(n,-Math.sin(e)*i,-Math.cos(e)*i);const o=Pa(this.currentCrowdLevel,this.currentTimeOfDay,s,this.climateCtx);this.crowd.setDynamicCounts(o.renderActiveNpcs,o.renderPrepNpcs),this.callbacks.onWeatherUpdate?.(s),this.callbacks.onCrowdReportUpdate?.(o)}setRideStyle(t){const s=this.currentRideStyle!==t;this.currentRideStyle=t,this.character.setStyle(t),this.physics.style=t,this.physics.preferredStance=this.currentStance,s&&(this.physics.ridingSwitch=!1,this.vfx.breakTrack(),this.callbacks.onRideStyleChange?.(t))}getRideStyle(){return this.currentRideStyle}setPreferredStance(t){this.currentStance=t,this.physics.preferredStance=t,this.physics.ridingSwitch=!1,this.callbacks.onStanceChange?.(t)}toggleStance(){if(this.currentRideStyle==="snowboard"){const s=(this.physics.ridingSwitch?this.physics.preferredStance==="regular"?"goofy":"regular":this.physics.preferredStance)==="regular"?"goofy":"regular";this.setPreferredStance(s)}else this.physics.ridingSwitch=!this.physics.ridingSwitch}setOutfit(t,s=!1){this.currentOutfit=t,this.character.applyOutfit(t),s&&this.mode==="ski"&&this.cameraMode==="third"&&(this.wardrobeShowcaseSec=2.8),this.callbacks.onOutfitChange?.(t)}cycleOutfit(){const t=qi.findIndex(e=>e.id===this.currentOutfit),s=qi[(t+1)%qi.length];this.setOutfit(s.id,!0)}setTechnique(t){this.physics.technique=t,this.callbacks.onTechniqueChange?.(t)}syncMobileCameraClipPlanes(){if(!this.mobilePerf)return;let t=.85;const s=32e3;this.mode==="overview"?t=8:this.mode==="ski"&&this.cameraMode==="first"&&(t=.28),(Math.abs(this.camera.near-t)>.001||Math.abs(this.camera.far-s)>1)&&(this.camera.near=t,this.camera.far=s,this.camera.updateProjectionMatrix())}setCameraMode(t){if(this.crowdClearance=0,this.cameraMode=t,t==="filmer"){this.skiOrbitYaw=0,this.skiOrbitPitch=0;const s=new U(-Math.sin(this.physics.headingRad),0,-Math.cos(this.physics.headingRad)),e=new U(Math.cos(this.physics.headingRad),0,-Math.sin(this.physics.headingRad));this.camRelOffsetSmooth.set(s.x*2.45+e.x*1.75,1.24,s.z*2.45+e.z*1.75)}else if(t==="third"){const s=new U(-Math.sin(this.physics.headingRad),0,-Math.cos(this.physics.headingRad));this.pursuitSpeed=0,this.pursuitSide=0,this.lateralLoad=this.slopeLoad=0,this.pursuitVelocity.copy(this.physics.vel),this.chasePosOffsetSmooth.set(-s.x*3.35,1.52,-s.z*3.35),this.chaseLookOffsetSmooth.set(s.x*20,-1.5,s.z*20)}this.mode==="ski"&&(this.character.setVisible(!0),this.character.setFirstPersonMode(t==="first")),this.syncMobileCameraClipPlanes(),this.callbacks.onCameraModeChange?.(t)}setPaused(t){this.paused=t,t||(this.renderer.info.autoReset=!0,this.clock.getDelta())}isPaused(){return this.paused}setPhotoCamera(t,s,e,i,n,o,r=50){const a=new U(t,s,e),l=new U(i,n,o),c=Math.tan(r*Math.PI/360)*this.camera.near,h=Math.max(.42,c*Math.hypot(1,this.camera.aspect)+.19);!this.collisions.inBuilding(i,o,.35)&&a.distanceToSquared(l)<324&&this.collisions.clipCamera(l,a),a.y=Math.max(a.y,this.terrain.getHeight(a.x,a.z)+h),this.photoCam={pos:a,look:l,fov:r}}clearPhotoCamera(){this.photoCam=null}setPhotoCameraRelative(t,s,e,i=1,n=50){const o=this.physics.headingRad,r=-Math.sin(o),a=-Math.cos(o),l=Math.cos(o),c=-Math.sin(o),h=this.physics.pos;this.setPhotoCamera(h.x+r*t+l*s,h.y+e,h.z+a*t+c*s,h.x,h.y+i,h.z,n)}applyPhotoCamera(){if(!this.photoCam)return;this.camera.position.copy(this.photoCam.pos),this.camera.up.set(0,1,0),this.camera.lookAt(this.photoCam.look);const t=L.clamp(this.photoCam.pos.distanceTo(this.photoCam.look)*1.7,this.mobilePerf?56:86,1600);this.atmosphere.focusShadowOn(this.photoCam.look,t,!0),this.renderer.shadowMap.needsUpdate=!0,Math.abs(this.camera.fov-this.photoCam.fov)>.01&&(this.camera.fov=this.photoCam.fov,this.camera.updateProjectionMatrix())}getRenderStats(){const t=this.renderer.info;return{calls:t.render.calls,triangles:t.render.triangles,geometries:t.memory.geometries,textures:t.memory.textures,programs:t.programs?.length??0}}setMuted(t){this.audio.setMuted(t)}setBgmTrack(t){this.audio.unlock(),this.audio.setBgmTrack(t)}cycleBgmTrack(){return this.audio.unlock(),this.audio.cycleBgmTrack()}setAutoCruise(t){this.physics.autoCruise=t,this.callbacks.onAutoCruiseChange(t)}selectTrail(t,s=!0){if(this.selectedTrail=t,this.mode==="overview"){if(this.nightPisteLight.intensity=0,this.nightAheadLight.intensity=0,this.resortBuilder.highlightTrail(t.id,!0),s&&t.points.length>=2){const e=t.points[Math.floor(t.points.length*.4)],i=t.points[0];this.camTargetLook.set(e[0],e[1],e[2]);const n=t.points[t.points.length-1],o=n[0]-i[0],r=n[2]-i[2],a=Math.max(100,Math.hypot(o,r)),l=o/a,c=r/a;this.camTargetPos.set(e[0]+l*900-c*620,Math.max(i[1]+420,e[1]+580),e[2]+c*900+l*620),this.camTransitioning=!0}}else this.mode==="preview"?this.enterPreviewMode(t,.04):this.mode==="ski"&&this.startSkiing(t,.02)}enterOverviewMode(){this.mode="overview",this.challenges.stop(),this.callbacks.onChallengeUpdate?.(this.challenges.getStatus()),this.controls.enabled=!0,this.character.setVisible(!1),this.resortBuilder.highlightTrail(this.selectedTrail?.id??null,!0),this.resortBuilder.setForestShadowCast(!1),this.camera.fov=55,this.syncMobileCameraClipPlanes(),this.camera.updateProjectionMatrix(),this.atmosphere.focusShadowOn(this.overviewShadowCenter,this.overviewShadowRadius),this.mobilePerf&&(this.renderer.shadowMap.needsUpdate=!0),this.camTargetLook.copy(this.overviewLookPos),this.camTargetPos.copy(this.overviewCamPos),this.camTransitioning=!0}boardLift(t){this.audio.unlock();const s=this.resortBuilder.animatedLifts;if(s.length===0)return;let e=0;if(t){const a=s.findIndex(l=>l.lift.id===t);e=a>=0?a:0}else e=(this.gondolaTrackIndex+1)%s.length;this.gondolaTrackIndex=e;const i=s[e];this.activeLiftTrack=i,this.rideT=i.isMagicCarpet?.01:.018,this.rideTimeScale=1,this.rideCamView=i.isMagicCarpet?"inside":"outside",this.rideYawOffset=0,this.ridePitchOffset=0,this.currentNearbyLift=null,this.callbacks.onNearbyLiftChange?.(null),this.mode="gondola",this.challenges.stop(),this.callbacks.onChallengeUpdate?.(this.challenges.getStatus()),this.controls.enabled=!1,this.camTransitioning=!1,this.character.setVisible(!1),this.resortBuilder.highlightTrail(null,!1),this.resortBuilder.setForestShadowCast(!0),this.camera.fov=i.isMagicCarpet?64:60,this.syncMobileCameraClipPlanes(),this.camera.updateProjectionMatrix();const n=i.curveUp.getPointAt(this.rideT),o=i.curveUp.getTangentAt(this.rideT),r=new U(-o.z,0,o.x).normalize();this.rideCamView==="outside"?(this.camPosSmooth.copy(n).addScaledVector(o,-10).addScaledVector(r,5.2).add(new U(0,-1.2,0)),this.camLookSmooth.copy(n).addScaledVector(o,20).add(new U(0,-2.5,0))):(this.camPosSmooth.copy(n).add(new U(0,i.isMagicCarpet?1.55:-1.9,0)),this.camLookSmooth.copy(n).addScaledVector(o,24)),this.camera.position.copy(this.camPosSmooth),this.camera.lookAt(this.camLookSmooth),this.callbacks.onModeAutoChange?.("gondola"),this.emitLiftRideStatus(i,i.detachable?1.4:i.speed)}enterGondolaMode(t){const s=this.resortBuilder.animatedLifts;if(s.length!==0)if(t!==void 0){const e=s[t%s.length];this.boardLift(e.lift.id)}else{const e=this.activeLiftTrack?(this.gondolaTrackIndex+1)%s.length:0;this.boardLift(s[e].lift.id)}}setLiftTimeScale(t){this.rideTimeScale=t,this.activeLiftTrack&&this.mode==="gondola"&&this.emitLiftRideStatus(this.activeLiftTrack,this.computeCurrentLiftSpeed(this.activeLiftTrack,this.rideT))}setLiftCamView(t){this.rideCamView=t,this.rideYawOffset=0,this.ridePitchOffset=0,this.activeLiftTrack&&this.mode==="gondola"&&this.emitLiftRideStatus(this.activeLiftTrack,this.computeCurrentLiftSpeed(this.activeLiftTrack,this.rideT))}dismountLiftAtSummit(){const t=this.activeLiftTrack;if(this.activeLiftTrack=null,this.callbacks.onLiftRideUpdate?.({active:!1,liftId:"",name:"",category:"express_gondola",categoryLabel:"",nominalSpeedMs:0,currentSpeedMs:0,timeScale:1,progress:0,elevationM:0,baseElev:0,topElev:0,remainingSec:0,camView:"outside"}),t&&this.resortData){let s=null,e=170;for(const r of this.resortData.trails){if(r.points.length<3)continue;const a=r.points[0],l=Math.hypot(a[0]-t.topPos.x,a[2]-t.topPos.z);l<e&&(e=l,s=r)}if(s){this.callbacks.onModeAutoChange?.("ski"),this.startSkiing(s,.02,!1);return}const i=t.curveUp.getTangentAt(.98),n=t.topPos.x+i.x*16,o=t.topPos.z+i.z*16;this.callbacks.onModeAutoChange?.("ski"),this.dropInAtWorldPoint(n,o);return}this.callbacks.onModeAutoChange?.("ski"),this.startSkiing(this.selectedTrail||void 0,.02,!1)}computeCurrentLiftSpeed(t,s){if(!t.detachable)return t.speed;const e=.032,i=1.4;return s<e?L.lerp(i,t.speed,L.smoothstep(s,0,e)):s>1-e?L.lerp(t.speed,i,L.smoothstep(s,1-e,1)):t.speed}emitLiftRideStatus(t,s){const e=t.curveUp.getPointAt(L.clamp(this.rideT,0,1)),i=Math.round(e.y+this.terrain.meta.baseElev),n=Math.max(0,(1-this.rideT)*t.length),o=Math.round(n/Math.max(.5,t.speed));this.callbacks.onLiftRideUpdate?.({active:!0,liftId:t.lift.id,name:t.lift.name,category:t.category,categoryLabel:t.categoryLabel,nominalSpeedMs:t.speed,currentSpeedMs:Math.round(s*100)/100,timeScale:this.rideTimeScale,progress:L.clamp(this.rideT,0,1),elevationM:i,baseElev:t.lift.baseElevation,topElev:t.lift.topElevation,remainingSec:o,camView:this.rideCamView})}findNearbyLift(t,s){let e=null,i=1/0;for(const n of this.resortBuilder.animatedLifts){const o=Math.hypot(t-n.basePos.x,s-n.basePos.z),r=n.curveUp.getPointAt(.06),a=Math.hypot(t-r.x,s-r.z),l=Math.min(o,a+28),c=n.isMagicCarpet?65:105;l<c&&l<i&&(i=l,e=n)}return e?{liftId:e.lift.id,name:e.lift.name,category:e.category,categoryLabel:e.categoryLabel,speedMs:e.speed,baseElev:e.lift.baseElevation,topElev:e.lift.topElevation,lengthM:Math.round(e.length),distanceM:Math.round(i),estDurationSec:Math.round(e.length/e.speed)}:null}getCurrentGondolaName(){if(this.activeLiftTrack)return this.activeLiftTrack.lift.name;const t=this.resortBuilder.animatedLifts[0];return t?t.lift.name:"3号高速箱式索道"}enterPreviewMode(t,s=.04){const e=t||this.selectedTrail||this.resortData?.trails[0];e&&(this.selectedTrail=e,this.mode="preview",this.challenges.stop(),this.callbacks.onChallengeUpdate?.(this.challenges.getStatus()),this.controls.enabled=!1,this.camTransitioning=!1,this.character.setVisible(!1),this.resortBuilder.highlightTrail(null,!1),this.resortBuilder.setForestShadowCast(!0),this.syncMobileCameraClipPlanes(),this.previewYawOffset=0,this.previewPitchOffset=0,this.setPreviewProgress(s))}setPreviewFocalMm(t){this.previewFocalMm=t;const s=L.radToDeg(2*Math.atan(24/(2*t)));this.camera.fov=s,this.camera.updateProjectionMatrix()}setPreviewProgress(t){if(this.previewProgress=L.clamp(t,0,.96),!this.selectedTrail||this.selectedTrail.points.length<2)return;const s=this.selectedTrail.points,e=this.previewProgress*(s.length-1),i=Math.min(s.length-2,Math.floor(e)),n=e-i,o=s[i],r=s[i+1],a=L.lerp(o[0],r[0],n),l=L.lerp(o[2],r[2],n),c=this.terrain.getHeight(a,l),h=Math.min(s.length-1,i+4),u=s[h],d=u[0],m=u[2],p=this.terrain.getHeight(d,m);this.camera.position.set(a,c+1.72,l),this.setPreviewFocalMm(this.previewFocalMm),this.updatePreviewCameraLook(a,c+1.72,l,d,p+1.1,m),this.atmosphere.focusShadowOn(new U(a,c,l),this.mobilePerf?110:360,this.mobilePerf),this.mobilePerf&&(this.renderer.shadowMap.needsUpdate=!0);const f=Math.round(c+this.terrain.meta.baseElev),g=Math.round(this.terrain.getSlopeDeg(a,l)*10)/10,x=this.selectedTrail.endElevation;this.callbacks.onPreviewUpdate({elevationM:f,slopeDeg:g,remainingLengthM:Math.round(this.selectedTrail.length*(1-this.previewProgress)),remainingDropM:Math.max(0,f-x),progress:this.previewProgress})}updatePreviewCameraLook(t,s,e,i,n,o){const r=new U(i-t,n-s,o-e).normalize(),a=Math.atan2(r.x,r.z),l=Math.asin(L.clamp(r.y,-.95,.95)),c=a+this.previewYawOffset,h=L.clamp(l+this.previewPitchOffset,-1.25,.85),u=new U(Math.sin(c)*Math.cos(h),Math.sin(h),Math.cos(c)*Math.cos(h));this.camera.lookAt(t+u.x*80,s+u.y*80,e+u.z*80)}startSkiing(t,s,e=!1){this.audio.unlock();const i=t||this.selectedTrail||this.resortData?.trails[0];if(!i)return;this.selectedTrail=i;const n=s!==void 0?s:this.mode==="preview"?this.previewProgress:.02;this.mode="ski",this.controls.enabled=!1,this.camTransitioning=!1,this.vfx.clearTracks(),this.resortBuilder.highlightTrail(null,!1),this.resortBuilder.setForestShadowCast(!0),this.physics.style=this.currentRideStyle,this.physics.preferredStance=this.currentStance,this.character.setStyle(this.currentRideStyle),this.character.applyOutfit(this.currentOutfit),this.character.setVisible(!0),this.character.setFirstPersonMode(this.cameraMode==="first"),this.physics.spawnOnTrail(i,n),this.physics.autoCruise=e,this.callbacks.onAutoCruiseChange(e),this.camHeadingSmooth=this.physics.headingRad,this.camRollSmooth=0,this.skiOrbitYaw=0,this.skiOrbitPitch=0,this.wardrobeShowcaseSec=0;const o=new U(-Math.sin(this.physics.headingRad),0,-Math.cos(this.physics.headingRad));if(this.physics.isOnJumpInrun()){const r=this.physics.pos.x-o.x*2.65,a=this.physics.pos.z-o.z*2.65,l=this.skiJumps.queryInrun(r,a,i.id),c=Math.max(this.physics.pos.y+2.8,(l?l.deckY:this.physics.pos.y+1.8)+1.48);this.camPosSmooth.set(r,c,a),this.camLookSmooth.copy(this.physics.pos).addScaledVector(o,26).add(new U(0,-11.5,0))}else this.camPosSmooth.copy(this.physics.pos).addScaledVector(o,-3.35).add(new U(0,1.55,0)),this.camLookSmooth.copy(this.physics.pos).addScaledVector(o,20).add(new U(0,.65,0));this.chasePosOffsetSmooth.subVectors(this.camPosSmooth,this.physics.pos),this.chaseLookOffsetSmooth.subVectors(this.camLookSmooth,this.physics.pos),this.camera.position.copy(this.camPosSmooth),this.camera.lookAt(this.camLookSmooth),this.camera.fov=54,this.syncMobileCameraClipPlanes(),this.camera.updateProjectionMatrix(),this.mobilePerf&&(this.atmosphere.focusShadowOn(this.physics.pos,48,!0),this.renderer.shadowMap.needsUpdate=!0)}startChallenge(t){if(!this.resortData)return;const s=this.challenges.start(t,this.resortData.trails,this.physics.getTotalScore());s&&(this.startSkiing(s,.02,!1),this.callbacks.onChallengeUpdate?.(this.challenges.getStatus()))}stopChallenge(){this.challenges.stop(),this.callbacks.onChallengeUpdate?.(this.challenges.getStatus())}dropInAtWorldPoint(t,s){this.audio.unlock(),this.challenges.stop(),this.callbacks.onChallengeUpdate?.(this.challenges.getStatus()),this.mode="ski",this.controls.enabled=!1,this.camTransitioning=!1,this.vfx.clearTracks(),this.resortBuilder.highlightTrail(null,!1),this.resortBuilder.setForestShadowCast(!0),this.physics.style=this.currentRideStyle,this.physics.preferredStance=this.currentStance,this.character.setStyle(this.currentRideStyle),this.character.applyOutfit(this.currentOutfit),this.character.setVisible(!0),this.character.setFirstPersonMode(this.cameraMode==="first"),this.physics.spawnAtWorldPoint(t,s),this.callbacks.onAutoCruiseChange(!1),this.camHeadingSmooth=this.physics.headingRad,this.camRollSmooth=0;const e=new U(-Math.sin(this.physics.headingRad),0,-Math.cos(this.physics.headingRad));this.camPosSmooth.copy(this.physics.pos).addScaledVector(e,-3.35).add(new U(0,1.55,0)),this.camLookSmooth.copy(this.physics.pos).addScaledVector(e,20).add(new U(0,.65,0)),this.chasePosOffsetSmooth.subVectors(this.camPosSmooth,this.physics.pos),this.chaseLookOffsetSmooth.subVectors(this.camLookSmooth,this.physics.pos),this.camera.position.copy(this.camPosSmooth),this.camera.lookAt(this.camLookSmooth),this.syncMobileCameraClipPlanes(),this.mobilePerf&&(this.atmosphere.focusShadowOn(this.physics.pos,48,!0),this.renderer.shadowMap.needsUpdate=!0),this.callbacks.onDropInTriggered?.()}respawnCurrentRun(){if(this.mode==="ski"){const t=this.challenges.getStatus();t.active&&t.id?this.startChallenge(t.id):this.selectedTrail&&this.startSkiing(this.selectedTrail,.02,this.physics.autoCruise)}}setVirtualInput(t){Object.assign(this.keys,t)}setQuality(t){this.quality.select(t),this.applyQuality()}applyQuality(){this.resortBuilder.detailRange=this.quality.distance,this.atmosphere.setShadowResolution(this.quality.shadowSize),this.renderer.shadowMap.needsUpdate=!0,this.setAmbientOcclusion(this.aoRequested),this.handleResize()}handleResize(){const t=this.container.clientWidth||window.innerWidth,s=this.container.clientHeight||window.innerHeight;this.camera.aspect=t/s,this.camera.updateProjectionMatrix();const e=this.quality.pixelRatio(t,s,window.devicePixelRatio||1);e!==this.renderer.getPixelRatio()&&this.renderer.setPixelRatio(e),this.renderer.setSize(t,s),this.postFX.setSize(t,s)}handleKeyDown(t){if(t.target instanceof HTMLInputElement||t.target instanceof HTMLTextAreaElement)return;this.audio.unlock();const s=t.code;if((s==="KeyA"||s==="ArrowLeft")&&(this.keys.left=!0),(s==="KeyD"||s==="ArrowRight")&&(this.keys.right=!0),(s==="KeyW"||s==="ArrowUp")&&(this.keys.tuck=!0),(s==="KeyS"||s==="ArrowDown")&&(this.keys.brake=!0),(s==="ShiftLeft"||s==="ShiftRight")&&(this.keys.shiftMod=!0),s==="KeyZ"&&(this.keys.flipFwd=!0),s==="KeyX"&&(this.keys.flipBack=!0),(s==="KeyQ"||s==="KeyC")&&(this.keys.trick=!0),s==="Space"&&(t.preventDefault(),this.keys.jump=!0),s==="KeyF"&&this.mode==="ski"&&this.setTechnique(this.physics.technique==="carve"?"freestyle":"carve"),s==="KeyR"&&this.mode==="ski"&&this.respawnCurrentRun(),s==="KeyE"&&this.mode==="ski"&&this.setAutoCruise(!this.physics.autoCruise),s==="KeyB"&&this.setRideStyle(this.currentRideStyle==="ski"?"snowboard":"ski"),s==="KeyT"&&!t.repeat&&this.toggleStance(),s==="KeyO"&&this.cycleOutfit(),s==="KeyV"&&this.mode==="ski"){const e=["third","filmer","first","cinema"],i=e[(e.indexOf(this.cameraMode)+1)%e.length];this.setCameraMode(i)}s==="KeyV"&&this.mode==="gondola"&&this.setLiftCamView(this.rideCamView==="outside"?"inside":"outside"),s==="KeyG"&&this.mode==="ski"&&this.currentNearbyLift&&this.boardLift(this.currentNearbyLift.liftId),s==="KeyN"&&!t.repeat&&this.cycleBgmTrack()}handleKeyUp(t){const s=t.code;(s==="KeyA"||s==="ArrowLeft")&&(this.keys.left=!1),(s==="KeyD"||s==="ArrowRight")&&(this.keys.right=!1),(s==="KeyW"||s==="ArrowUp")&&(this.keys.tuck=!1),(s==="KeyS"||s==="ArrowDown")&&(this.keys.brake=!1),(s==="ShiftLeft"||s==="ShiftRight")&&(this.keys.shiftMod=!1),s==="KeyZ"&&(this.keys.flipFwd=!1),s==="KeyX"&&(this.keys.flipBack=!1),(s==="KeyQ"||s==="KeyC")&&(this.keys.trick=!1),s==="Space"&&(this.keys.jump=!1)}handlePointerDown(t){this.audio.unlock(),this.activeDragPointerId===null&&(this.activeDragPointerId=t.pointerId,this.pointerDownPos.set(t.clientX,t.clientY),this.mode==="overview"?(this.nightPisteLight.intensity=0,this.nightAheadLight.intensity=0,this.camTransitioning=!1):(this.mode==="preview"||this.mode==="gondola"||this.mode==="ski")&&(this.isDraggingPreview=!0,this.lastPointerX=t.clientX,this.lastPointerY=t.clientY))}handlePointerMove(t){if(!(this.activeDragPointerId!==null&&t.pointerId!==this.activeDragPointerId)){if(this.mode==="preview"&&this.isDraggingPreview){const s=t.clientX-this.lastPointerX,e=t.clientY-this.lastPointerY;this.lastPointerX=t.clientX,this.lastPointerY=t.clientY,this.previewYawOffset-=s*.0042,this.previewPitchOffset=L.clamp(this.previewPitchOffset-e*.0035,-.75,.75),this.refreshPreviewLook()}else if(this.mode==="gondola"&&this.isDraggingPreview){const s=t.clientX-this.lastPointerX,e=t.clientY-this.lastPointerY;this.lastPointerX=t.clientX,this.lastPointerY=t.clientY,this.rideYawOffset-=s*.0045,this.ridePitchOffset=L.clamp(this.ridePitchOffset-e*.0035,-.65,.55)}else if(this.mode==="ski"&&this.isDraggingPreview&&(this.cameraMode==="third"||this.cameraMode==="filmer")){const s=t.clientX-this.lastPointerX,e=t.clientY-this.lastPointerY;this.lastPointerX=t.clientX,this.lastPointerY=t.clientY,this.skiOrbitYaw-=s*.0055,this.skiOrbitPitch=L.clamp(this.skiOrbitPitch+e*.004,-.35,.65),this.skiOrbitIdleSec=0,this.wardrobeShowcaseSec=0}}}handlePointerUp(t){if(this.activeDragPointerId!==null&&t.pointerId!==this.activeDragPointerId||(this.activeDragPointerId=null,this.isDraggingPreview=!1,this.mode!=="overview")||Math.hypot(t.clientX-this.pointerDownPos.x,t.clientY-this.pointerDownPos.y)>6)return;const e=this.renderer.domElement.getBoundingClientRect(),i=new At((t.clientX-e.left)/e.width*2-1,-((t.clientY-e.top)/e.height)*2+1);this.raycaster.setFromCamera(i,this.camera);const n=performance.now(),o=n-this.lastClickTime<340;if(this.lastClickTime=n,o&&this.terrain.mesh){const l=this.raycaster.intersectObject(this.terrain.mesh,!1);if(l.length>0){const c=l[0].point;this.dropInAtWorldPoint(c.x,c.z);return}}const r=this.resortBuilder.trailHitMeshes.map(l=>l.mesh),a=this.raycaster.intersectObjects(r,!1);if(a.length>0){const l=a[0].object.userData.trailId,c=this.resortBuilder.trailHitMeshes.find(h=>h.trail.id===l);c&&(this.selectTrail(c.trail,!0),this.callbacks.onTrailClicked(c.trail))}}refreshPreviewLook(){if(!this.selectedTrail||this.selectedTrail.points.length<2)return;const t=this.selectedTrail.points,s=this.previewProgress*(t.length-1),e=Math.min(t.length-2,Math.floor(s)),i=Math.min(t.length-1,e+4),n=t[i],o=this.terrain.getHeight(n[0],n[2]);this.updatePreviewCameraLook(this.camera.position.x,this.camera.position.y,this.camera.position.z,n[0],o+1.1,n[2])}projectLandmarks(){const t=this.renderer.domElement;return this.resortData?kh(this.resortData,this.selectedTrail,this.camera,this.terrain,t.clientWidth,t.clientHeight):[]}updateSkiCamera(t,s){const e=this.physics.pos,i=this.physics.headingRad,n=Math.hypot(this.physics.vel.x,this.physics.vel.z),o=this.physics.isOnJumpInrun(),r=L.clamp(s.speedKmh/95,0,1),a=(p,f)=>{let g=p-f;for(;g>Math.PI;)g-=Math.PI*2;for(;g<-Math.PI;)g+=Math.PI*2;return g};let l=i;if(!o&&n>2.4){const p=Math.atan2(-this.physics.vel.x,-this.physics.vel.z);l=p+a(i,p)*.1}const c=1-Math.exp(-t*(o?12:3.8));this.camHeadingSmooth+=a(l,this.camHeadingSmooth)*c,this.isDraggingPreview||(this.skiOrbitIdleSec+=t,this.cameraMode==="third"&&this.skiOrbitIdleSec>2&&(this.skiOrbitYaw=L.lerp(this.skiOrbitYaw,0,Math.min(1,t*4.2)),this.skiOrbitPitch=L.lerp(this.skiOrbitPitch,0,Math.min(1,t*4.2)))),this.wardrobeShowcaseSec>0&&(this.wardrobeShowcaseSec=Math.max(0,this.wardrobeShowcaseSec-t)),this.tmpFwdBody.set(-Math.sin(i),0,-Math.cos(i)),this.tmpRightBody.set(Math.cos(i),0,-Math.sin(i)),this.tmpFwdCam.set(-Math.sin(this.camHeadingSmooth),0,-Math.cos(this.camHeadingSmooth)),this.tmpRightCam.set(Math.cos(this.camHeadingSmooth),0,-Math.sin(this.camHeadingSmooth));const h=this.tmpFwdBody,u=this.tmpRightBody,d=this.tmpFwdCam,m=this.tmpRightCam;if(this.cameraMode==="first"){const p=this.character.getHeadWorldPosition(this.tmpDesiredPos),f=this.physics.getJumpInrunNormal()??this.terrain.getNormal(e.x,e.z),g=this.tmpSlopeFwd.crossVectors(f,u).normalize(),x=Math.sin(this.elapsed*9.5)*.028*r*(s.airborne?0:1),w=-this.physics.landingImpact*.18;p.addScaledVector(h,-.1),p.y+=x+w+.06,this.camera.position.lerp(p,Math.min(1,t*24));const v=this.tmpDesiredLook.copy(p).addScaledVector(g,24).addScaledVector(u,-this.physics.edgeAngle*1.1);v.y-=6.2,this.camera.lookAt(v),this.camRollSmooth=L.lerp(this.camRollSmooth,-this.physics.edgeAngle*.042,Math.min(1,t*4.5)),this.camera.rotateZ(this.camRollSmooth);const b=88+r*11+(s.tucking?4:0);this.camera.fov=L.lerp(this.camera.fov,b,t*5.5),this.camera.updateProjectionMatrix()}else if(this.cameraMode==="filmer"){const p=2.54+this.skiOrbitYaw,f=Math.cos(p),g=Math.sin(p),x=3.15+r*.28,w=1.24+this.skiOrbitPitch*1.8-(s.airborne?.12:0),v=this.tmpDesiredOffset.set((d.x*-f+m.x*g)*x,w,(d.z*-f+m.z*g)*x);this.camRelOffsetSmooth.lerp(v,Math.min(1,t*10.5));const b=this.tmpDesiredPos.copy(e).add(this.camRelOffsetSmooth),S=this.terrain.getHeight(b.x,b.z)+.95;b.y=Math.max(b.y,S);const M=this.tmpDesiredLook.copy(e).addScaledVector(d,-.35).addScaledVector(m,-.22);M.y+=.96-this.physics.landingImpact*.14,this.camPosSmooth.copy(b),this.camLookSmooth.copy(M),this.camera.position.copy(b),this.camera.lookAt(M),this.camRollSmooth=L.lerp(this.camRollSmooth,this.physics.edgeAngle*.014*r,Math.min(1,t*4)),this.camera.rotateZ(this.camRollSmooth),this.camera.fov=L.lerp(this.camera.fov,50+r*6,t*5),this.camera.updateProjectionMatrix()}else if(this.cameraMode==="cinema"){const p=Math.sin(this.elapsed*.28)*.72+.78,f=this.tmpDesiredPos.copy(e).addScaledVector(d,-Math.cos(p)*10.2).addScaledVector(m,Math.sin(p)*9.2);f.y+=5.8;const g=this.terrain.getHeight(f.x,f.z)+3.2;f.y=Math.max(f.y,g),this.camPosSmooth.lerp(f,Math.min(1,t*4.8));const x=this.tmpDesiredLook.copy(e).addScaledVector(d,2.2);x.y+=1.1,this.camLookSmooth.lerp(x,Math.min(1,t*8)),this.camera.position.copy(this.camPosSmooth),this.camera.lookAt(this.camLookSmooth),this.camera.fov=L.lerp(this.camera.fov,53+r*8,t*4),this.camera.updateProjectionMatrix()}else{const p=L.smoothstep(this.wardrobeShowcaseSec,0,.65),f=L.lerp(this.skiOrbitYaw,2.32,p),g=L.lerp(this.skiOrbitPitch,-.06,p),x=o?0:L.smoothstep(s.slopeDeg,19,36)*.36,w=s.airborne?.52:0,v=s.tucking&&!s.airborne?.2:0,b=-this.physics.landingImpact*.24,S=-s.ollieCharge*.08*(1-(s.airborne?1:0)),M=o?2.85+r*.55:3.35+r*.85+v+w-s.ollieCharge*.12,k=s.speedKmh/3.6,P=this.physics.edgeAngle;this.pursuitSpeed+=(k-this.pursuitSpeed)*(1-Math.exp(-t*2.1)),this.pursuitSide+=(P-this.pursuitSide)*(1-Math.exp(-t*2.75));const A=o||s.airborne?0:1-p,z=L.clamp((k-this.pursuitSpeed)*.14,-.31,.45),T=this.pursuitVelocity,R=t>.001&&t<.08&&T.distanceToSquared(this.physics.vel)<6.25;T.sub(this.physics.vel);const C=1-Math.exp(-t*5.4),B=R?L.clamp(T.dot(m)/(.0981+9.81*t),-1,1):0,D=R?L.clamp(T.y/(.07+7.2*t),-1,1):0;this.lateralLoad+=(B-this.lateralLoad)*C,this.slopeLoad+=(D-this.slopeLoad)*C,T.copy(this.physics.vel);const E=L.lerp(M,2.85,p)+A*z,F=(o?1.44+r*.12:1.48+x+r*.12-(s.airborne?.12:0)+b+S)+g*1.6+A*(.146*this.slopeLoad-.082*Math.abs(this.lateralLoad)),I=Math.cos(f),_=Math.sin(f),N=this.tmpBehindDir.set(d.x*-I+m.x*_,0,d.z*-I+m.z*_),Y=-P*.25*(1-p)+A*L.clamp((this.pursuitSide-P)*.66+.38*this.lateralLoad,-.47,.47),V=this.tmpDesiredPos.copy(e).addScaledVector(N,E).addScaledVector(m,Y);V.y+=F;const H=L.lerp(20,.35,Math.max(p,Math.min(1,Math.abs(f)*.75))),X=this.terrain.getHeight(e.x+d.x*20,e.z+d.z*20),W=m.x*(-this.physics.edgeAngle*1.3)*(1-p),K=m.z*(-this.physics.edgeAngle*1.3)*(1-p),Z=o?e.y-10.2:s.airborne?e.y-1.05:Math.max(X+1.65,e.y-4.25-x*1.35)+b*.5,q=this.tmpDesiredLook.set(e.x+d.x*H+W,L.lerp(Z,e.y+1.08,Math.max(p,Math.min(1,Math.abs(f)*.75))),e.z+d.z*H+K);this.tmpDesiredOffset.subVectors(V,e),this.tmpDesiredLookOffset.subVectors(q,e),this.chasePosOffsetSmooth.lerp(this.tmpDesiredOffset,Math.min(1,t*7.2)),this.chaseLookOffsetSmooth.lerp(this.tmpDesiredLookOffset,Math.min(1,t*7.8)),this.camPosSmooth.copy(e).add(this.chasePosOffsetSmooth),this.camLookSmooth.copy(e).add(this.chaseLookOffsetSmooth);const j=(e.x+this.camPosSmooth.x)*.5,O=(e.z+this.camPosSmooth.z)*.5;let G=Math.max(this.terrain.getHeight(this.camPosSmooth.x,this.camPosSmooth.z)+1.12,this.terrain.getHeight(j,O)+.85);const J=this.skiJumps.queryInrun(this.camPosSmooth.x,this.camPosSmooth.z,this.selectedTrail?.id),Q=this.skiJumps.queryInrun(j,O,this.selectedTrail?.id);J&&(G=Math.max(G,J.deckY+1.48)),Q&&(G=Math.max(G,Q.deckY+1.18)),this.camPosSmooth.y<G&&(this.camPosSmooth.y=G,this.chasePosOffsetSmooth.y=G-e.y);const $=!s.airborne&&!s.inBackcountry&&s.speedKmh>68&&p<.1?(s.speedKmh-68)/45*.0035*(1+Math.abs(this.physics.edgeAngle)*.35):0,tt=$>0?Math.sin(this.elapsed*38)*$:0,st=$>0?Math.cos(this.elapsed*52)*$:0;this.camera.position.set(this.camPosSmooth.x+tt,this.camPosSmooth.y+st,this.camPosSmooth.z),this.camera.lookAt(this.camLookSmooth);const at=-this.physics.edgeAngle*.018*r*(s.airborne||o?.1:1)*(1-p);this.camRollSmooth=L.lerp(this.camRollSmooth,at,Math.min(1,t*3.8)),this.camera.rotateZ(this.camRollSmooth+.009*A*this.lateralLoad);const nt=54+r*6.5+(s.tucking?2:0)+(s.airborne?2.2:0)-s.ollieCharge*2.2;this.camera.fov=L.lerp(this.camera.fov,L.lerp(nt,50,p),t*5),this.camera.updateProjectionMatrix()}if(this.cameraMode!=="first"){this.cameraAnchor.copy(e),this.cameraAnchor.y+=1.18,this.collisions.clipCamera(this.cameraAnchor,this.camera.position);const p=this.camera.position,f=this.cameraAnchor,g=Math.hypot(p.x-f.x,p.z-f.z),x=this.crowd.cameraRise(p,this.camera.near);if(this.crowdClearance=Math.max(x,this.crowdClearance*Math.exp(-t*5.8)),this.crowdClearance>.001&&g>1.1){const w=Math.atan2(p.y-f.y,g);p.y+=this.crowdClearance,this.camera.rotateX(w-Math.atan2(p.y-f.y,g))}}}prepareView(){this.renderer.info.autoReset=!1,this.renderer.info.reset();const t=this.atmosphere.sunLight;t.updateMatrixWorld(),t.shadow.updateMatrices(t);const s=t.shadow.getFrustum();this.resortBuilder.mastShadows?.focus(this.camera.position,this.atmosphere.sunDir,t.shadow.matrix,this.atmosphere.nightFactor),this.character.detail.update(this.camera,this.renderer.domElement.height,this.character.container.position),this.character.visor?.capture(this.renderer,this.camera,this.character,this.elapsed,this.mode==="ski"&&!!this.postFX.gtaoPass?.enabled);const e=this.resortBuilder.prepareView(this.camera,s,this.renderer.domElement.height);this.vfx.expose(this.camera,this.renderer.domElement.height,this.elapsed),this.atmosphere.horizonVisibility?.update(e,this.camera.position),this.crowd.prepareView(this.camera.position,e,this.resortBuilder.detailRange,s,this.mobilePerf?void 0:this.character.container.position,this.renderer.domElement.height*.5*this.camera.projectionMatrix.elements[5])}animate=()=>{if(this.disposed)return;this.rafId=requestAnimationFrame(this.animate);const t=this.clock.getDelta(),s=Math.min(.05,t);if(this.paused){this.mode==="ski"&&this.lastTelemetry&&this.updateSkiCamera(s,this.lastTelemetry),this.applyPhotoCamera(),this.prepareView(),this.postFX.update(this.camera,this.atmosphere.sunDir,this.atmosphere.nightFactor,0,!1,this.elapsed),this.postFX.render();return}this.elapsed+=s,this.terrain.shaderUniforms.uSnowSparkleTime.value=this.elapsed,this.mobileFramePhase=(this.mobileFramePhase+1)%2;const e=this.mobilePerf&&this.mode!=="overview";if(this.atmosphere.update(this.elapsed,this.camera.position),this.resortBuilder.update(s,this.elapsed,this.mobilePerf?this.mobileFramePhase===0:void 0,this.camera.position),this.crowd.update(s,this.elapsed),this.mode==="overview"){this.nightPisteLight.intensity=0,this.nightAheadLight.intensity=0,this.camTransitioning&&(this.camera.position.lerp(this.camTargetPos,Math.min(1,s*4)),this.controls.target.lerp(this.camTargetLook,Math.min(1,s*4.5)),this.camera.position.distanceTo(this.camTargetPos)<12&&(this.camTransitioning=!1)),this.controls.update(),this.vfx.update(s,this.camera.position,this.physics.pos,this.physics.vel,0,0,0,!1,0,this.physics.style,!1),this.audio.update(0,0,0,!1,!1),this.uiEmitAcc+=s;const o=this.mobilePerf?.1:.05;if(this.uiEmitAcc>o){this.uiEmitAcc=0;const r=this.camera.matrixWorldInverse.elements,a=`${this.selectedTrail?.id}|${this.renderer.domElement.clientWidth}x${this.renderer.domElement.clientHeight}|${this.camera.fov}|${r[0].toFixed(3)},${r[5].toFixed(3)},${r[10].toFixed(3)},${r[12].toFixed(1)},${r[13].toFixed(1)},${r[14].toFixed(1)}`;a!==this.lastOverviewPinSig&&(this.lastOverviewPinSig=a,this.callbacks.onPinsUpdate(this.projectLandmarks()))}}else if(this.mode==="preview")this.vfx.update(s,this.camera.position,this.physics.pos,this.physics.vel,0,0,0,!1,0,this.physics.style,!1),this.audio.update(0,0,0,!1,!1);else if(this.mode==="gondola"){const o=this.activeLiftTrack||this.resortBuilder.animatedLifts[0];if(o){const r=this.computeCurrentLiftSpeed(o,this.rideT);if(this.rideT+=r*this.rideTimeScale*s/o.length,this.rideT>=.996)this.dismountLiftAtSummit();else{const a=L.clamp(this.rideT,.001,.999),l=o.curveUp.getPointAt(a),c=o.curveUp.getTangentAt(a),h=new U(-c.z,0,c.x).normalize();this.resortBuilder.syncPlayerCabin(o,a,this.elapsed);const u=o.isMagicCarpet?0:o.isGondola?.05:.14,d=Math.sin(this.elapsed*1.45)*u;if(this.rideCamView==="inside"){const m=o.isMagicCarpet?1.55:o.isGondola?-2.05:-2.65,p=o.isMagicCarpet?0:o.isGondola?1.35:.88,f=l.clone().addScaledVector(c,p).addScaledVector(h,d).add(new U(0,m,0)),g=Math.atan2(c.x,c.z)+this.rideYawOffset,x=Math.asin(L.clamp(c.y,-.7,.7))-.08+this.ridePitchOffset,w=new U(Math.sin(g)*Math.cos(x),Math.sin(x),Math.cos(g)*Math.cos(x));this.camPosSmooth.lerp(f,Math.min(1,s*14)),this.camera.position.copy(this.camPosSmooth),this.camera.lookAt(f.x+w.x*60,f.y+w.y*60,f.z+w.z*60)}else{const m=Math.atan2(c.x,c.z)+this.rideYawOffset,p=o.isGondola?11.2:8.8,f=m-.48,g=l.clone().add(new U(-Math.sin(f)*p,-1.2+this.ridePitchOffset*5,-Math.cos(f)*p)),x=this.terrain.getHeight(g.x,g.z)+1.8;g.y=Math.max(g.y,x);const w=l.clone().addScaledVector(c,12).add(new U(0,-1.8,0));this.camPosSmooth.lerp(g,Math.min(1,s*8)),this.camLookSmooth.lerp(w,Math.min(1,s*8)),this.camera.position.copy(this.camPosSmooth),this.camera.lookAt(this.camLookSmooth)}this.mobilePerf?e&&this.atmosphere.focusShadowOn(l,110,!0):this.atmosphere.focusShadowOn(l,220),this.uiEmitAcc+=s,this.uiEmitAcc>.08&&(this.uiEmitAcc=0,this.emitLiftRideStatus(o,r))}}this.vfx.update(s,this.camera.position,this.physics.pos,this.physics.vel,0,0,0,!1,0,this.physics.style,!1),this.audio.update(o?o.speed*3.2:12,0,0,!1,!1)}else if(this.mode==="ski"){const o=this.physics.step(s,this.keys);this.lastTelemetry=o,this.character.container.position.copy(this.physics.pos);const r=this.physics.getJumpInrunNormal(),a=r??this.terrain.getNormal(this.physics.pos.x,this.physics.pos.z,void 0,1.4);this.character.update({dt:s,elapsed:this.elapsed,speedMs:Math.hypot(this.physics.vel.x,this.physics.vel.z),verticalVel:this.physics.vel.y,slopeChangeRate:this.physics.lastSlopeChangeRate,trafficYaw:this.crowd.glance(this.physics.pos,this.physics.headingRad),edgeAngle:this.physics.edgeAngle,steerInput:Math.abs(this.keys.analogSteer??0)>.02?this.keys.analogSteer??0:(this.keys.left?1:0)-(this.keys.right?1:0),tucking:o.tucking,braking:o.brakingIntensity,ollieCharge:this.physics.ollieCharge,technique:this.physics.technique,airborne:o.airborne,airHeight:this.physics.airHeight,airTime:o.airTimeSec,airFlipPitch:this.physics.airFlipPitch,airSpinYaw:this.physics.airSpinYaw,grabbing:this.physics.grabbing,grabVariant:this.physics.grabVariant,grinding:this.physics.grinding,buttering:this.physics.buttering,butterSpinYaw:this.physics.butterSpinYaw,butterVariant:this.physics.butterVariant,butterProgress:this.physics.butterProgress,butterDir:this.physics.butterDir,wipedOut:this.physics.wipedOut,wipeoutTime:this.physics.wipeoutTime,landingImpact:this.physics.landingImpact,slopeNormal:a,ground:r?void 0:this.terrain,headingRad:this.physics.headingRad,preferredStance:this.physics.preferredStance,ridingSwitch:this.physics.ridingSwitch}),this.mobilePerf?e&&this.atmosphere.focusShadowOn(this.physics.pos,48,!0):this.atmosphere.focusShadowOn(this.physics.pos,110),this.updateSkiCamera(s,o);const l=L.smoothstep(this.atmosphere.nightFactor,.48,.95);if(l>.01){const m=-Math.sin(this.physics.headingRad),p=-Math.cos(this.physics.headingRad),f=o.inBackcountry?.12:1,g=56*l*f,x=42*l*f;this.nightPisteLight.intensity=L.lerp(this.nightPisteLight.intensity,g,Math.min(1,s*6)),this.nightAheadLight.intensity=L.lerp(this.nightAheadLight.intensity,x,Math.min(1,s*6)),this.nightPisteLight.position.set(this.physics.pos.x+m*4,this.physics.pos.y+11.5,this.physics.pos.z+p*4),this.nightAheadLight.position.set(this.physics.pos.x+m*26,this.physics.pos.y+12.5,this.physics.pos.z+p*26)}else this.nightPisteLight.intensity=0,this.nightAheadLight.intensity=0;const c=(o.inBackcountry?.55:0)+(o.buttering?.75:0)+(o.wipedOut?1.8:0);this.vfx.update(s,this.camera.position,this.physics.pos,this.physics.vel,this.physics.headingRad,this.character.contact.edge,o.brakingIntensity+c,o.airborne||o.grinding,this.physics.landingImpact,this.physics.style,!0,o.grinding,this.character.contact.left,this.character.contact.right),this.feedback.step(s,o,this.physics.landingImpact,this.character.contact.edge),this.prevAirborneAudio&&!o.airborne&&this.audio.playLandingThump(this.physics.landingImpact),this.prevAirborneAudio=o.airborne,this.audio.update(o.speedKmh,o.carvingIntensity,o.brakingIntensity,o.airborne,!0,o.inBackcountry,o.grinding);const h=this.physics.consumeLastJumpDistance(),u=this.challenges.update(s,this.physics.pos,o.speedKmh,o.totalScore,m=>{this.audio.playGateChime(m)},h);this.uiEmitAcc+=s;const d=this.mobilePerf?.1:.05;if(this.uiEmitAcc>d){this.uiEmitAcc=0,this.callbacks.onTelemetry(o),u&&this.callbacks.onChallengeUpdate?.(u);const m=this.findNearbyLift(this.physics.pos.x,this.physics.pos.z);(m?.liftId!==this.currentNearbyLift?.liftId||m&&this.currentNearbyLift&&Math.abs(m.distanceM-this.currentNearbyLift.distanceM)>=3)&&(this.currentNearbyLift=m,this.callbacks.onNearbyLiftChange?.(m))}}const i=this.mode==="ski"?Math.hypot(this.physics.vel.x,this.physics.vel.z)*3.6:0;this.applyPhotoCamera(),this.prepareView(),this.postFX.update(this.camera,this.atmosphere.sunDir,this.atmosphere.nightFactor,i,this.mode==="ski"&&this.physics.airborne,this.elapsed,this.mode==="ski"?this.physics.pos:void 0,this.mode==="ski"?this.character.exposureRig:null,this.crowd.passing),(!this.mobilePerf||e)&&(this.renderer.shadowMap.needsUpdate=!0),this.postFX.render(),!document.hidden&&this.quality.sample(t)&&this.applyQuality();const n={calls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,geometries:this.renderer.info.memory.geometries,tier:this.quality.tier,dpr:Number(this.renderer.getPixelRatio().toFixed(2))};window.__skiPerf=n,this.uiEmitAcc===0&&(this.renderer.domElement.dataset.perf=JSON.stringify(n))};dispose(){this.disposed=!0,cancelAnimationFrame(this.rafId),window.removeEventListener("resize",this.onResizeBound),window.removeEventListener("keydown",this.onKeyDownBound),window.removeEventListener("keyup",this.onKeyUpBound),this.renderer.domElement.removeEventListener("pointerdown",this.onPointerDownBound),window.removeEventListener("pointermove",this.onPointerMoveBound),window.removeEventListener("pointerup",this.onPointerUpBound),this.ownsAudio?this.audio.dispose():this.audio.update(0,0,0,!1,!1);const t=new Set;this.scene.traverse(s=>{s instanceof Xt&&s.dispose();const e=s;if(e.customDepthMaterial?.dispose(),e.geometry&&e.geometry.dispose(),e.material){const i=Array.isArray(e.material)?e.material:[e.material];for(const n of i){for(const o of Object.values(n))o instanceof ts&&!o.isRenderTargetTexture&&t.add(o);n.dispose()}}});for(const s of t)s.dispose();this.innerLightBaker.dispose(),this.outerLightBaker.dispose(),this.terrain.shaderUniforms.uTrailFlowMap.value.dispose(),this.terrain.imprint.field.dispose(),this.terrain.traffic.dispose(),this.terrain.winterCover.texture.dispose(),this.terrain.district?.dispose(),this.terrain.rockRelief.dispose(),this.terrain.scree.dispose(),this.terrain.ruttedSnow.dispose(),this.terrain.powderRelief.dispose(),this.terrain.splatTexture&&this.terrain.splatTexture.dispose(),this.terrain.snowNormalMap&&this.terrain.snowNormalMap.dispose(),this.character.dispose(),this.controls.dispose(),this.postFX.dispose(),this.atmosphere.dispose(),this.renderer.dispose(),this.renderer.domElement.parentNode&&this.renderer.domElement.parentNode.removeChild(this.renderer.domElement)}}export{Ah as SkiEngine};
