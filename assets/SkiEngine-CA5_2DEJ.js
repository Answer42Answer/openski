import{f as Ao,a as za,b as Aa,c as xt,l as Vt,D as qo,g as Ca,d as Ra,e as Ko,h as Da,i as La,Q as Fa,O as Ba,A as Ia,C as Ea,j as _a,R as Ha,P as Na,k as $o,m as Ua,n as Oa,o as Wa,p as Ga,r as ja,q as Va,s as uo}from"./index-DF8iGtRW.js";import{Z as ee,r as yt,m as Oo,_ as Ie,$ as vt,l as Mi,V as U,b as wt,a0 as Ut,a as Ft,o as te,B as ht,k as D,q as kt,K as mt,a1 as wi,a2 as yi,D as Wt,a3 as Wi,a4 as Zi,a5 as En,a6 as _n,x as Qt,a7 as qi,a8 as Ki,c as et,a9 as ks,d as he,aa as $i,ab as Hn,e as Bt,L as ss,ac as Me,ad as $t,w as Gt,R as fs,ae as Ts,af as es,v as ds,ag as Xa,O as Ge,C as Ce,P as Ot,M as ct,ah as Ya,ai as Za,aj as Qi,ak as Ys,U as Nt,Y as Co,al as Je,am as qa,n as Nn,an as ps,H as Ka,F as $a,G as Mt,I as Gi,s as js,X as Vs,t as Ps,ao as Qa,ap as Ja,h as Dt,aq as Oe,J as Un,ar as tr,as as Ti,at as di,au as Qo,av as Ro,aw as On,ax as er,ay as sr,az as Wn,Q as Kt,aA as ir,aB as Do,aC as Gn,aD as jn,aE as Ji,y as zs,aF as Vn,aG as or,aH as nr,aI as gi,aJ as Xn,aK as ve,aL as is,aM as ar,aN as Lo,aO as Fo,aP as Be,aQ as rr,aR as Yn,aS as lr,aT as cr,aU as hr,aV as ur,aW as fo,z as dr,aX as fr,N as pr,aY as mr,aZ as gr,a_ as vr,a$ as xr,b0 as wr,b1 as yr,b2 as Zn,b3 as qn,b4 as Jo,b5 as tn,b6 as en,b7 as sn,b8 as Kn,b9 as br,ba as Wo,bb as $n,bc as Mr,bd as Sr,be as _i,bf as Hi,bg as kr,E as Tr,bh as Pr,bi as zr,bj as Ar,bk as Cr,bl as Rr,bm as Dr,bn as Lr,bo as Fr,W as Br,A as on,bp as Ir,u as Er,bq as _r,br as Hr}from"./three-vendor-A1J2Sv-X.js";import"./react-vendor-C74ig3Hd.js";class Nr{constructor(t,s,e){this.terrain=t,this.world=s,this.crowd=e,this.uniforms.uVisorTracks.value=t.traffic,this.uniforms.uVisorPowder.value=t.ruttedSnow;const i=this.objects.material;i.transparent=!0,i.onBeforeCompile=n=>{n.fragmentShader=n.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        if(vColor.r>vColor.g*2.7)diffuseColor.a*=.27;
      `)};for(const n of[this.objects,this.guests]){n.frustumCulled=!1,n.instanceMatrix.setUsage(ee);const o=n.geometry,r=o.attributes.position,a=new Float32Array(r.count*3);for(let l=0;l<r.count;l++){const c=r.getY(l),h=n===this.objects?o.attributes.normal.getY(l)>.8?2.8:c>0?1:.37:c<.72?.06:c>1.52?.14:.86;a.fill(h,l*3,l*3+3)}o.setAttribute("color",new yt(a,3)),this.scene.add(n)}}camera=new Oo(108,1.75,.18,170);target=new Ie(336,192);uniforms={uVisorView:{value:this.target.texture},uVisorTracks:{value:null},uVisorPowder:{value:null},uVisorRay:{value:new vt},uVisorWeight:{value:0}};scene=new Mi;head=new U;forward=new U;view=new U;aim=new U;clear=new wt;guests=new Ut(new Ft(.24,.14,1.64,6,3).translate(0,.83,0),new te({vertexColors:!0}),128);objects=new Ut(new ht,new te({vertexColors:!0}),768);pose=new vt;color=new wt;time=-1;localObjects(){let t=0;const s=this.head,e=this.objects;for(const i of this.world.structures){if(t>=e.instanceMatrix.count)break;if((s.x-i.x)**2+(s.z-i.z)**2>25600)continue;const n=this.terrain.getHeight(i.x,i.z)-1,o=Math.max(1,i.top-n);this.pose.set(2*i.c*i.w,0,2*i.s*i.d,i.x,0,o,0,n+o*.5,-2*i.s*i.w,0,2*i.c*i.d,i.z,0,0,0,1),e.setMatrixAt(t,this.pose),e.setColorAt(t++,this.color.setRGB(.12,.1,.086))}this.color.setRGB(.83,.157,.048);for(const{ax:i,az:n,bx:o,bz:r}of this.world.fenceSegments){if(t>=e.instanceMatrix.count)break;const a=(i+o)*.5,l=(n+r)*.5;if((a-s.x)**2+(l-s.z)**2>9216)continue;const c=this.terrain.getHeight(i,n),h=this.terrain.getHeight(o,r),u=o-i,d=r-n,m=.044/Math.max(.01,Math.hypot(u,d));this.pose.set(u,0,-d*m,a,h-c,1.4,0,(c+h)*.5+.72,d,0,u*m,l,0,0,0,1),e.setMatrixAt(t,this.pose),e.setColorAt(t++,this.color)}e.count=t,t&&(e.instanceMatrix.needsUpdate=!0,e.instanceColor.needsUpdate=!0),this.crowd.writeReflections(this.guests,this.head)}capture(t,s,e,i,n){const o=this.uniforms;if(o.uVisorWeight.value=0,!n||!e.container.visible||e.container.position.distanceToSquared(s.position)>64)return;e.getHeadWorldPosition(this.head),this.view.subVectors(s.position,this.head);const r=this.view.length();if(r<.42||r>7.4)return;this.forward.set(0,0,-1).applyQuaternion(e.container.quaternion);const a=this.view.dot(this.forward)/r;if(a<.12||(o.uVisorWeight.value=D.smoothstep(a,.12,.58)*(1-D.smoothstep(r,5.1,7.4)),i-this.time<1/15&&this.camera.position.distanceToSquared(this.head)<2.25))return;this.time=i,this.camera.position.copy(this.head),this.forward.y=D.clamp(this.forward.y*.54,-.54,.28),this.camera.lookAt(this.aim.copy(this.head).add(this.forward)),this.camera.updateMatrixWorld(),o.uVisorRay.value.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse),this.localObjects();const l=t.getRenderTarget(),c=t.shadowMap.needsUpdate;t.getClearColor(this.clear);const h=t.getClearAlpha();try{t.shadowMap.needsUpdate=!1,t.setClearColor(0,0),t.setRenderTarget(this.target),t.render(this.scene,this.camera)}finally{t.setClearColor(this.clear,h),t.setRenderTarget(l),t.shadowMap.needsUpdate=c}}dispose(){this.target.dispose();for(const t of[this.objects,this.guests])t.dispose(),t.geometry.dispose(),t.material.dispose()}}function Ur(y){if(y.length<2)return;const t=y[0];let s=0;for(const c of y){const h=c.geometry,u=h.attributes;if(c.skeleton!==t.skeleton||!c.bindMatrix.equals(t.bindMatrix)||!c.bindMatrixInverse.equals(t.bindMatrixInverse)||!c.matrixWorld.equals(t.matrixWorld)||!u.skinIndex||!u.skinWeight||!h.index||h.morphAttributes.position?.length||c.children.length)return;const{start:d,count:m}=h.drawRange;s+=Math.min(h.index.count-d,m)}if(s<3)return;const e=[],i=[],n=[],o=[];for(const c of y){const{attributes:h,index:u,drawRange:{start:d,count:m}}=c.geometry,f=Math.min(u.count,d+m),p=new Int32Array(h.position.count).fill(-1);for(let g=d;g<f;g++){const x=u.getX(g);if(p[x]<0){p[x]=i.length/3,i.push(h.position.getX(x),h.position.getY(x),h.position.getZ(x));for(let w=0;w<4;w++)n.push(h.skinIndex.getComponent(x,w)),o.push(h.skinWeight.getComponent(x,w))}e.push(p[x])}}const r=new kt;r.setAttribute("position",new mt(i,3)),r.setAttribute("skinIndex",new wi(n,4)),r.setAttribute("skinWeight",new mt(o,4)),r.setIndex(e);const a=t.geometry;let l=!1;return{parts:y,geometry:r,begin(){if(!(!t.visible||!y.every(c=>c.visible&&c.matrixWorld.equals(t.matrixWorld)))){l=!0,t.geometry=r;for(let c=1;c<y.length;c++)y[c].visible=!1}},end(){if(l){l=!1,t.geometry=a;for(let c=1;c<y.length;c++)y[c].visible=!0}}}}function Qn(y){y.vertexShader=`attribute float _touring;
`+y.vertexShader.replace("#include <project_vertex>",`
    #include <project_vertex>
    #ifdef USE_INSTANCING
      if(_touring>.5&&dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz)<1.)
        gl_Position=vec4(2.,2.,2.,1.);
    #endif`)}function Jn(y=!1){const t=new yi(y?{colorWrite:!1,side:Wt}:{depthPacking:Wi});return t.onBeforeCompile=Qn,t}function Or(y,t){if(!(!t||t.byteLength<256||t.byteLength%2))try{const s=JSON.parse(new TextDecoder().decode(new Uint8Array(t,0,256))),e=new Map;let i=256;for(const[o,r,a,l=a]of s){if(!Number.isSafeInteger(l)||l<=0||l>a||l%3||!Number.isSafeInteger(a)||a<=0||a%3)return;const c=new Uint16Array(t,i,a);if(c.some(h=>h>=r))return;e.set(o,{count:r,ix:c,cast:l}),i+=2*a}if(i!==t.byteLength)return;const n=[];for(const{geo:o,mat:r}of y){let a=2166136261;if(!o.index)return;for(const h of o.index.array)a=Math.imul(a^h,16777619);const l=e.get(a);if(!l||l.count!==o.attributes.position.count)return;const c=new kt;for(const[h,u]of Object.entries(o.attributes))c.setAttribute(h,u);c.morphAttributes=o.morphAttributes,c.morphTargetsRelative=o.morphTargetsRelative,c.setIndex(new yt(l.ix,1)),c.userData.sunIndices=l.cast,n.push({geo:c,mat:r})}return n}catch{return}}function Wr(y){const{position:t,normal:s,color:e}=y.attributes,i=y.index,n=new Map,o=[],r=t.count;function a(S,T){if(S>T){const L=S;S=T,T=L}const z=S*r+T;let R=n.get(z);return R!==void 0||(R=r+o.length/2,o.push(S,T),n.set(z,R)),R}const l=new Uint32Array(i.count*4);for(let S=0;S<i.count;S+=3){const T=i.getX(S),z=i.getX(S+1),R=i.getX(S+2),L=a(T,z),M=a(z,R),A=a(R,T);l.set([T,L,A,L,z,M,A,M,R,L,M,A],S*4)}const c=r+o.length/2,h=new kt;h.setIndex(new yt(c>65535?l:Uint16Array.from(l),1));const u=y.attributes._touring;if(u){const S=new Uint8Array(c);for(let T=0;T<r;T++)S[T]=u.getX(T);for(let T=0;T<o.length;T+=2)S[r+T/2]=S[o[T]];h.setAttribute("_touring",new yt(S,1))}const d=e.itemSize,m=new Uint16Array(c*d);for(let S=0;S<r;S++){const T=S*d;m[T]=Math.round(e.getX(S)*65535),m[T+1]=Math.round(e.getY(S)*65535),m[T+2]=Math.round(e.getZ(S)*65535),d===4&&(m[T+3]=Math.round(e.getW(S)*65535))}for(let S=r;S<c;S++){const T=o[(S-r)*2],z=o[(S-r)*2+1];for(let R=0;R<d;R++)m[d*S+R]=m[d*T+R]+m[d*z+R]+1>>1}h.setAttribute("color",new yt(m,d,!0));const f=new U,p=f.clone(),g=f.clone(),x=f.clone(),w=f.clone(),v=f.clone(),b=[],k=[];for(let S=-1;S<(y.morphAttributes.position?.length??0);S++){const T=new Float32Array(c*3),z=new Float32Array(c*3);for(let R=0;R<r;R++)f.fromBufferAttribute(t,R),g.fromBufferAttribute(s,R),S!==-1&&(f.add(v.fromBufferAttribute(y.morphAttributes.position[S],R)),g.add(v.fromBufferAttribute(y.morphAttributes.normal[S],R))),f.toArray(T,R*3),g.normalize().toArray(z,R*3);for(let R=0;R<o.length;R+=2){const L=o[R]*3,M=o[R+1]*3,A=(r+R/2)*3;f.fromArray(T,L),p.fromArray(T,M),g.fromArray(z,L),x.fromArray(z,M),w.subVectors(p,f);const P=.124*D.smoothstep(g.dot(x),.28,.92)*(1-D.smoothstep(w.lengthSq(),.0121,.038));f.lerp(p,.5).addScaledVector(g,-P*g.dot(w)).addScaledVector(x,P*x.dot(w)).toArray(T,A),g.dot(x)>-.996&&g.add(x).normalize(),g.toArray(z,A)}if(S!==-1)for(let R=0;R<T.length;R++)T[R]-=b[0].array[R],z[R]-=k[0].array[R];b.push(new yt(T,3)),k.push(new yt(z,3))}return h.setAttribute("position",b.shift()),h.setAttribute("normal",k.shift()),h.morphTargetsRelative=!0,h.morphAttributes.position=b,h.morphAttributes.normal=k,h}class Gr{constructor(t,s,e,i,n){this.rig=t,this.sun=s,this.crowd=i,this.main=n;const o=new Zi(1280,1280,En);o.compareFunction=_n,o.minFilter=o.magFilter=Qt,this.target.depthTexture=o,e.initRenderTarget(this.target)}camera=new qi(-4.25,4.25,4.25,-4.25,.1,80);target=new Ie(1280,1280);depth=new yi({colorWrite:!1,side:Wt});guestDepth=Jn(!0);focus=new U;frustum=new Ki;playerDepth=!1;coarse=!1;attachments=[];batches=[];enabled={value:!1};vp={value:new vt};original=new Set;meshes=[];surfaces=[];attachReceivers(){this.attachments.length=0,this.rig.trickGroup.updateWorldMatrix(!0,!0),this.rig.trickGroup.traverse(e=>{if(!(e instanceof et)||!e.castShadow)return;const i=e.geometry,n=i.userData.sunRange;if(n){let r=0,a=0;e.onBeforeShadow=()=>{this.coarse&&(r=i.drawRange.start,a=i.drawRange.count,i.setDrawRange(n.start,n.count))},e.onAfterShadow=()=>{this.coarse&&i.setDrawRange(r,a)};return}if(e.customDepthMaterial?.name)return;i.boundingSphere||i.computeBoundingSphere();const o=e instanceof ks?1:e.matrixWorld.getMaxScaleOnAxis();i.boundingSphere.radius*2*o<.51&&this.attachments.push(e)});for(const e of this.batches)e.geometry.dispose();this.batches.length=0;const t=new Map;this.rig.trickGroup.traverse(e=>{!(e instanceof ks)||e.customDepthMaterial?.name||e.children.length||e.geometry.morphAttributes.position?.length||!e.visible||(t.has(e.skeleton)||t.set(e.skeleton,[]),t.get(e.skeleton).push(e))}),this.rig.detail.shadowMode(!0);try{for(const e of t.values()){const i=Ur(e);i&&this.batches.push(i)}}finally{this.rig.detail.shadowMode(!1)}const s=new Set;for(const e of[this.rig.trickGroup,this.crowd.riders])e.traverse(i=>{if(i instanceof et)for(const n of Array.isArray(i.material)?i.material:[i.material])s.has(n)||!n.userData.__tlPatched||(s.add(n),this.patch(n,!0))})}patch(t,s=!1){const e=t.onBeforeCompile,i=t.customProgramCacheKey();t.customProgramCacheKey=()=>i+(s?"-rider-self":"-rider-sun"),t.onBeforeCompile=(n,o)=>{e.call(t,n,o),n.uniforms.uNearSun={value:this.target.depthTexture},n.uniforms.uNearVP=this.vp,n.uniforms.uNearOn=this.enabled,n.fragmentShader=`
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
        vec4 tlSkySample =`)}}moveCaster=t=>{if(!(t instanceof et))return;t.castShadow&&(this.original.add(t),t.castShadow=!1),this.meshes.push(t),this.surfaces.push(t.material);const s=t.customDepthMaterial;t.material=s?.name?s:this.depth};render(t,s,e){const i=this.rig.container,n=this.rig.trickGroup,o=e&&this.sun.y>.05,r=this.crowd.guestFocus,a=s.position.distanceToSquared(i.position),l=o&&i.visible&&a<1024&&(!r||a<196),c=l||o&&!!r,h=l?this.crowd.nearGuest:!!r;(c!==this.enabled.value||this.playerDepth!==l)&&(this.enabled.value=c,t.shadowMap.needsUpdate=!0,l||this.restoreCasters(),this.playerDepth=l);const u=(this.main.camera.right-this.main.camera.left)/this.main.mapSize.x,d=!l&&a>1764&&u>(this.coarse?.51:.56);if(d!==this.coarse){for(const v of this.attachments)v.castShadow=!d;this.coarse=d,t.shadowMap.needsUpdate=!0}if(!c)return;this.focus.copy(l?i.position:r),this.focus.y+=.89,this.camera.position.copy(this.focus).addScaledVector(this.sun,12),this.camera.lookAt(this.focus),this.camera.updateMatrixWorld(),this.vp.value.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse);const m=t.getRenderTarget(),f=t.shadowMap.needsUpdate,p=this.crowd.riders,g=n.overrideMaterial,x=p.overrideMaterial,w=t.autoClear;try{if(t.shadowMap.needsUpdate=!1,n.overrideMaterial=null,t.setRenderTarget(this.target),l){n.traverseVisible(this.moveCaster),this.rig.detail.shadowMode(!0);for(const v of this.batches)v.begin();t.render(n,this.camera)}else t.clear();h&&(t.autoClear=!1,this.crowd.guestPass("shadow",this.frustum.setFromProjectionMatrix(this.vp.value)),p.overrideMaterial=this.guestDepth,t.render(p,this.camera))}finally{if(l){for(let v=0;v<this.meshes.length;v++)this.meshes[v].material=this.surfaces[v];this.meshes.length=this.surfaces.length=0;for(const v of this.batches)v.end();this.rig.detail.shadowMode(!1)}t.autoClear=w,h&&this.crowd.guestPass("colour"),p.overrideMaterial=x,t.setRenderTarget(m),n.overrideMaterial=g,t.shadowMap.needsUpdate=f}}restoreCasters(){for(const t of this.original)t.castShadow=!0;this.original.clear()}dispose(){if(this.restoreCasters(),this.coarse)for(const t of this.attachments)t.castShadow=!0;this.attachments.length=0;for(const t of this.batches)t.geometry.dispose();this.batches.length=0,this.target.dispose(),this.depth.dispose(),this.guestDepth.dispose()}}function Pi(y,t,s,e,i){const n=s-t,o=.5*(s-y)-n,r=.5*(e-t)-n;return i*(1-i)*((1-i)*o-i*r)}const me=(y,t,s)=>y+(t-y)*s;function zi(y,t,s,e,i,n){return i+n<=1?y+(t-y)*i+(s-y)*n:e+(s-e)*(1-i)+(t-e)*(1-n)}function ta(y,t,s,e,i,n,o,r){const a=Math.max(0,e-n),l=Math.min(1,e+n),c=Math.max(0,i-n),h=Math.min(1,i+n),u=y[t],d=y[t+1]-o,m=y[t+s]-r,f=y[t+s+1]-o-r;let p=Math.max(zi(u,d,m,f,a,c),zi(u,d,m,f,a,h),zi(u,d,m,f,l,c),zi(u,d,m,f,l,h));const g=Math.max(a,1-h),x=Math.min(l,1-c);return g<=x&&(p=Math.max(p,m+(d-m)*(d>m?x:g))),p+e*o+i*r}class jr{constructor(t,s,e,i){this.cols=t,this.split=s,this.raw=e;const n=t-1,o=this.stride=s+1,r=this.offset=new Int32Array(t*t).fill(-1);let a=0;for(let c=1;c<n-1;c++)for(let h=1;h<n-1;h++){const u=c*t+h;(i[u]||i[u+1]||i[u+t]||i[u+t+1])&&(r[u]=a,a+=o*o)}const l=this.heights=new Float32Array(a);for(let c=1;c<n-1;c++)for(let h=1;h<n-1;h++){const u=c*t+h,d=r[u];if(d<0)continue;const m=c%32!==0&&r[u-t]>=0,f=(c+1)%32!==0&&r[u+t]>=0,p=h%32!==0&&r[u-1]>=0,g=(h+1)%32!==0&&r[u+1]>=0,x=u+t;for(let w=0;w<o;w++){const v=w/s,b=me(e[u],e[x],v)+(p?Pi(e[u-t],e[u],e[x],e[x+t],v):0),k=me(e[u+1],e[x+1],v)+(g?Pi(e[u-t+1],e[u+1],e[x+1],e[x+t+1],v):0);for(let S=0;S<o;S++){const T=S/s,z=m?Pi(e[u-1],e[u],e[u+1],e[u+2],T):0,R=f?Pi(e[x-1],e[x],e[x+1],e[x+2],T):0;l[d+o*w+S]=me(b,k,T)+me(z,R,v)}}}}offset;heights;stride;sample(t,s,e){const i=s*this.split,n=e*this.split,o=Math.min(this.split-1,Math.floor(i)),r=Math.min(this.split-1,Math.floor(n)),a=t+r*this.stride+o,l=a+this.stride,c=i-o,h=n-r,u=this.heights;return c+h<=1?u[a]+c*(u[a+1]-u[a])+h*(u[l]-u[a]):u[l+1]+(1-c)*(u[l]-u[l+1])+(1-h)*(u[a+1]-u[l+1])}ceiling(t,s,e,i,n,o,r){const a=this.split,l=this.stride,c=this.heights,h=Math.max(0,Math.floor((s-i)*a)),u=Math.min(a-1,Math.floor((s+i)*a)),d=Math.max(0,Math.floor((e-i)*a)),m=Math.min(a-1,Math.floor((e+i)*a));let f=-1/0;for(let p=d;p<=m;p++)for(let g=h;g<=u;g++)f=Math.max(f,ta(c,t+p*l+g,l,s*a-g,e*a-p,i*a,o/(n*a),r/(n*a)));return f}extend(t){const s=this.raw,e=t.attributes,i=s.length+this.heights.length,n=new yt(new Float32Array(i*3),3),o=new yt(new Float32Array(i*3),3),r=new yt(new Float32Array(i*2),2);n.array.set(e.position.array),o.array.set(e.normal.array),r.array.set(e.uv.array);const a=(c,h,u,d,m)=>{const f=h+u,p=h+this.cols*u;return me(me(c[h],c[f],d),me(c[p],c[p+u],d),m)},l=new U;for(let c=0;c<this.offset.length;c++){const h=this.offset[c];if(h<0)continue;const u=c+this.cols,d=n.getY(c)-s[c],m=n.getY(c+1)-s[c+1],f=n.getY(u)-s[u],p=n.getY(u+1)-s[u+1];for(let g=0;g<=this.split;g++)for(let x=0;x<=this.split;x++){const w=x/this.split,v=g/this.split,b=h+g*this.stride+x,k=b+s.length,S=me(me(d,m,w),me(f,p,w),v);n.setXYZ(k,me(n.getX(c),n.getX(c+1),w),this.heights[b]+S,me(n.getZ(c),n.getZ(u),v)),r.setXY(k,me(r.getX(c),r.getX(c+1),w),me(r.getY(c),r.getY(u),v)),l.set(a(o.array,c*3,3,w,v),a(o.array,c*3+1,3,w,v),a(o.array,c*3+2,3,w,v)).normalize(),o.setXYZ(k,l.x,l.y,l.z)}}t.setAttribute("position",n).setAttribute("normal",o).setAttribute("uv",r)}tile(t){const s=this.split;let e=0;for(let o=0;o<t.length;o+=6)this.offset[t[o]]>=0&&e++;if(!e)return t;const i=new Uint32Array(t.length+e*(s*s-1)*6);let n=0;for(let o=0;o<t.length;o+=6){const r=t[o],a=this.offset[r],l=a<0?1:s,c=a<0?this.cols:this.stride,h=a<0?r:this.offset.length+a;for(let u=0;u<l;u++)for(let d=0;d<l;d++){const m=h+u*c+d,f=m+c;i[n++]=m,i[n++]=f,i[n++]=m+1,i[n++]=f,i[n++]=f+1,i[n++]=m+1}}return i}}const Vr=y=>y==="jiangjunshan"?2048:1360;class Xr{texture=new he(new Uint8Array(1),1,1,$i);constructor(t=!1){this.texture.anisotropy=t?2:5,this.texture.magFilter=Qt,this.texture.minFilter=Hn,this.texture.generateMipmaps=!0,this.texture.needsUpdate=!0}async load(t){const s=t.split("/").pop(),e=Vr(s);try{const i=await fetch(t+"/winter_cover.bin"+(s==="jiangjunshan"?"?v=6":""));if(!i.ok)return;let n=await i.arrayBuffer();if(n.byteLength!==e*e){const o=new Blob([n]).stream().pipeThrough(new DecompressionStream("gzip"));n=await new Response(o).arrayBuffer()}if(n.byteLength!==e*e)return;this.texture.image={width:e,height:e,data:new Uint8Array(n)},this.texture.needsUpdate=!0}catch{}}}const Yr=`
  uniform sampler2D uWinterCover;
  varying vec2 vSurvey;
  vec2 projectSnow(vec2 xz) {
    if(textureSize(uWinterCover,0).x!=2048)return xz/13600.;
    vec2 d=max(abs(xz)-5120.,vec2(0.));
    return (xz+sign(xz)*(2.*d/(1.+sqrt(1.+d/1024.))-d))/20480.;
  }`,ea=(y=!1)=>`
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
  }`,Os=22,Is=14,Ze=Os+1,Es=9.46;class Zr{cells=new Map;key(t,s){return Math.floor(t/32)*65536+Math.floor(s/32)}add(t,s,e,i){const n=t.elements,o=Math.hypot(n[0],n[2]),r=n[13]+.376*o,a=new U(0,0,-10.16).applyMatrix4(t),l=r-s.getBaseHeight(a.x,a.z),c=D.clamp(4.5+l*1.84/o,5.8,13.1),h=new Float32Array(Ze*(Is+1)),u={x:a.x,z:a.z,c:n[0]/(o*o),s:n[8]/(o*o),length:c,h},d=e.length/3,m=new U;for(let p=0;p<=Is;p++)for(let g=0;g<=Os;g++){const x=p/Is,w=(2*g/Os-1)*Es,v=x*c;m.set(w,0,-10.16-v).applyMatrix4(t);const b=s.getBaseHeight(m.x,m.z),k=Math.exp(-((Math.abs(w)-3.25)**2)*.48),S=.43*Math.sin(m.x*.82+m.z*.31)+.27*Math.sin(2.15*w-.41*v),T=D.smoothstep(x,.034,.34),z=Math.abs(w)+T*(.43*S+.35*x),R=1-D.smootherstep(z,4.63+2.37*(1-x*x),Es),L=1-D.smootherstep(x,.023,.891+.102*k+.081*S),M=.028*Math.exp(-((Math.abs(w)-3.25)**2))+.009*Math.sin(m.x*.83+m.z*1.48),A=r-o*(M+.058*v),P=p*Ze+g,F=d+P,E=R*L,I=Math.max(z/Es,x),C=.007+.076*D.smoothstep(I,.88,1);h[P]=b+E*Math.max(.064,A-b)-(1-E)*C,e.push(m.x,h[P],m.z),g<Os&&p<Is&&i.push(F,F+1,F+Ze,F+1,F+Ze+1,F+Ze)}const f=Math.hypot(c,Es)*o+3;for(let p=Math.floor((u.x-f)/32);p<=Math.floor((u.x+f)/32);p++)for(let g=Math.floor((u.z-f)/32);g<=Math.floor((u.z+f)/32);g++){const x=p*65536+g;let w=this.cells.get(x);w||this.cells.set(x,w=[]),w.push(u)}}nearby(t,s){const e=this.cells.get(this.key(t,s));if(!e)return!1;for(const i of e){const n=t-i.x,o=s-i.z;if(Math.abs(n*i.c-o*i.s)>Es+4)continue;const r=-(n*i.s+o*i.c);if(r>-4&&r<i.length+4)return!0}return!1}height(t,s,e){const i=this.cells.get(this.key(t,s));if(!i)return e;for(const n of i){const o=t-n.x,r=s-n.z,a=((o*n.c-r*n.s)/Es+1)*Os*.5,l=-(o*n.s+r*n.c)*Is/n.length;if(a<0||a>=Os||l<0||l>=Is)continue;const c=Math.floor(a),h=Math.floor(l),u=h*Ze+c,d=n.h,m=a-c,f=l-h,p=m+f<=1?d[u]+m*(d[u+1]-d[u])+f*(d[u+Ze]-d[u]):d[u+Ze+1]*(m+f-1)+d[u+Ze]*(1-m)+d[u+1]*(1-f);e=Math.max(e,p)}return e}}function ji(y,t){const s=.51+.23*Math.sin(1.33*y+.79*t)+.14*Math.sin(5.4*t-1.22*y),e=.09*Math.cos(4.7*y+2.31*t)+.075*Math.sin(11.6*y-7.1*t);return Math.min(1,Math.max(0,s+e))}class qr{field;origin=new U;pixels;x0=NaN;z0=NaN;ends=new Float64Array(4);previousPressure=new Float32Array(2);previousRadius=0;pitch;size;constructor(t=!1){const s=this.size=t?128:256;this.pitch=t?.054:.041,this.pixels=new Uint32Array(s*s).fill(8421504);const e=this.field=new he(new Uint8Array(this.pixels.buffer),s,s);e.minFilter=e.magFilter=Qt,e.wrapS=e.wrapT=Bt,e.needsUpdate=!0,this.origin.set(1e6,1e6,1/(s*this.pitch))}clear(){this.x0=this.z0=NaN,this.pixels.fill(8421504),this.field.needsUpdate=!0}stamp(t,s,e,i,n,o,r,a,l,c,h,u=0){const d=this.size,m=d-1,f=this.pixels,p=1/this.pitch,g=Math.floor(t*p)-d/2,x=Math.floor(s*p)-d/2,w=g-this.x0,v=x-this.z0;if(!(Math.abs(w)<d&&Math.abs(v)<d))f.fill(8421504);else{const M=v>0?this.z0+d:x,A=w>0?this.x0+d:g;for(let P=0;P<Math.abs(v);P++){const F=(M+P&m)*d;f.fill(8421504,F,F+d)}for(let P=0;P<d;P++)for(let F=0;F<Math.abs(w);F++)f[P*d+(A+F&m)]=8421504}this.x0=g,this.z0=x,this.origin.set((g+d/2)/p,(x+d/2)/p,p/d);const b=Math.min(1,Math.max(0,u)),k=Math.tanh(a*3.36),S=Math.min(1,l*3.35),z=(ji(t,s)-.5)*(1-.92*c),L=((n?.052:.116)*(1-.76*Math.abs(k))+S*(n?.074:.152))*(1+.82*z)*(1+.92*b)*p;for(let M=0;M<(n?2:1);M++){const A=(n?M?r:o:0)+(n?.04:.105)*k,P=(t+e*A)*p-.5,F=(s+i*A)*p-.5,E=Math.min(1,(.3+c*.58+Math.abs(k)*.37+(n?(M?-1:1)*k*.32:0))*(1+.85*z)+.42*b);if(h){const I=this.ends[M*2],C=this.ends[M*2+1],B=P-I,N=F-C,H=this.previousPressure[M],V=this.previousRadius,O=Math.max(L,V)*(1.62+.45*b)+2.2+3.4*Math.abs(k),_=Math.max(1e-5,B*B+N*N),Z=Math.ceil(Math.min(I,P)-O),X=Math.max(I,P)+O,J=Math.ceil(Math.min(C,F)-O),Q=Math.max(C,F)+O;for(let q=J;q<=Q;q++)for(let G=Z;G<=X;G++){const W=Math.min(1,Math.max(0,((G-I)*B+(q-C)*N)/_)),j=G-I-B*W,K=q-C-N*W,$=j*j+K*K;if($>=O*O)continue;const Y=Math.sqrt($),tt=Math.max(0,-(j*e+K*i)*k/Math.max(.1,Y)),st=.47*Math.sin(G*.87+q*.47)+.53*Math.sin(G*.12-q*.17),it=H+(E-H)*W,at=(V+(L-V)*W)*(1+.2*st+.36*tt),nt=tt*(.24+.62*S+.41*c)+.38*b,ot=(.94+.74*st)*nt,rt=(Y-at)/(1.42+.55*b),ut=rt/(1+ot);if(ut>1.14)continue;const lt=(q&m)*d+(G&m),ft=1-D.smoothstep(rt,-.83,.64),dt=D.smoothstep(ut,.09,.58)*(1-D.smoothstep(ut,.58,1.14)),pt=j*e+K*i,bt=Math.max(0,1-Math.abs(Math.abs(pt)-at*.78)/1.14)*(.59+.41*st)*(.65+.35*Math.abs(k))*(1-.58*tt)*(1-.45*b),gt=n?1:.58+.38*b+(.3*Math.abs(k)+.14*S)*(.84+.45*st),St=1+1.15*b,Xt=(ft*(.88+.14*st)*gt-(.24+.72*tt)*(.98+.23*st)*dt*St)*it,Jt=(128-(f[lt]&255))/128;if(Xt>0?Jt>=Xt:Jt>0||Jt<=Xt)continue;const ue=D.clamp((.57-ut)*4.7,-1,1),se=(.72*(1+.35*b)*Math.max(0,1-(rt+.12)**2*1.92)+(.42+.32*tt)*St*ue*dt)*it/Math.max(.17,Y),oe=128-Math.round(D.clamp(Xt,-1,1)*121),xe=Math.round(255*it*bt);f[lt]=oe|128+Math.round(D.clamp(se*j,-1,1)*119)<<8|128+Math.round(D.clamp(se*K,-1,1)*119)<<16|xe<<24}}this.ends[2*M]=P,this.ends[2*M+1]=F,this.previousPressure[M]=E}this.previousRadius=L,this.field.needsUpdate=!0}}function Kr(y,t,s){let e=s?55293:30417;const i=()=>((e=Math.imul(e,1664525)+1013904223)>>>0)/4294967296,n=t/24,o=s*t/2,r=new Float32Array(t*t/2),a=new Float32Array(r.length),l=D.smoothstep;for(let d=0;d<56;d++){const m=i()>.43?1:-1,f=[-.97,-.63,-.19,.24,1.17][d%5]*(s?-1:1)+(i()-.5)*.49;let p=(i()-.5)*1.47,g=.21+.41*i();const x=.35+.206*i(),w=.093+.074*i(),v=.54+.45*i();let b=(i()-.5)*1.13;const k=.81+i()*.28,S=(i()-.5)*.17;for(let T=0;T<31;T++){b+=(f+S-b)*.19+(i()-.5)*.258,p+=Math.sin(b)*x,g+=Math.cos(b)*x;const z=T%2===0?1:-1,R=b+z*(.087+.24*i())+(i()-.5)*.24,L=Math.sin(R),M=Math.cos(R),A=t*.5+(p+z*w*M)*n,P=(g-z*w*L)*n,F=v*l(g,0,.68)*(1-l(Math.max(Math.abs(p),g),7.58,11.3));if(!F)continue;const E=Math.ceil(.27*n),I=.42+i()*.67,C=.27+i()*.78;for(let B=Math.round(P)-E;B<=Math.round(P)+E;B++)if(!(B<0||B>=t/2))for(let N=Math.round(A)-E;N<=Math.round(A)+E;N++){if(N<0||N>=t)continue;const H=(N-A)/n,V=(B-P)/n,O=Math.abs(H*M-V*L)/k,_=(H*L+V*M)*m/k,Z=Math.hypot(Math.max(0,Math.abs(_)-.113),O)-.069+.012*l(-_,-.02,.09)+.009*(i()-.5);if(Z>.041)continue;const X=l(Math.abs(_+.038),.012,.027),J=(1-l(Z,-.018,.008))*(.29+.71*X),Q=1-l(Math.abs(Z-.015),.004,.029),q=.77+.16*Math.cos(171*_)+.19*i(),G=B*t+N;r[G]+=F*(1-l(Z,-.026,.041));const W=109*J*q*(_<-.04?I:C);a[G]=a[G]*(1-.7*J)+F*(51*Q-W)}}}const c=48,h=c/t,u=new Float32Array(c*c/2);for(let d=0;d<t/2;d++)for(let m=0;m<t;m++)u[Math.floor(d*h)*c+Math.floor(m*h)]+=r[d*t+m]*h*h;for(let d=0;d<t/2;d++)for(let m=0;m<t;m++){const f=Math.max(0,m*h-.5),p=Math.max(0,d*h-.5),g=Math.floor(f),x=Math.floor(p),w=x*c+g,v=g<c-1?w+1:w,b=x<c/2-1?c:0,k=(u[w]*(1-f+g)+u[v]*(f-g))*(1-p+x)+(u[w+b]*(1-f+g)+u[v+b]*(f-g))*(p-x),S=l(k,.106,1.21),T=a[d*t+m]*(1-.87*S)-S*17;y[4*((t-1-o-d)*t+m)+2]=128+Math.max(-97,Math.min(46,T))}}class $r{entries=[new Me(1e6,1e6,0,1),new Me(1e6,1e6,0,1)];set(t,s,e,i){const n=Math.cos(e.rotation.y),o=Math.sin(e.rotation.y);this.entries[s].set(e.position.x+o*i,e.position.z+n*i,o,n);const{data:r,width:a}=t.image;Kr(new Uint8ClampedArray(r.buffer,r.byteOffset,r.byteLength),a,s),t.needsUpdate=!0}}function Qr(y,t){for(let s=0;s<y.length;s+=4*t)for(let e=0;e<t;e++){const i=s+4*(e===0?t-1:e-1),n=s+4*(e===t-1?0:e+1);y[s+4*e+3]=128+y[n+1]-y[i+1]}}function Jr(){const y=document.createElement("canvas"),t=1024;y.width=y.height=t;const s=y.getContext("2d",{willReadFrequently:!0});s.fillStyle="#808080",s.fillRect(0,0,t,t);let e=60032;const i=()=>(e=Math.imul(e,1664525)+1013904223>>>0)/4294967296;s.lineCap="round";for(let a=0;a<31;a++){const l=i()*t,c=i()*t,h=i()*Math.PI*2,u=.55+i()*.61,d=30+i()*130,m=(1+Math.floor(i()*2))*Math.PI*2/t,f=i()>.6,p=(f?2:4.5)*u,g=.22+i()*.51,x=i()<.5?1:-1;for(const w of f?[-3.8,3.8]:[0])for(const v of[-1,0,1]){const b=new Path2D;for(let T=0;T<=t;T+=3){const z=l+Math.sin(h+T*m)*d+w+.49*(i()-.5)+Math.sin(T*.069+h)*.84;b.lineTo(z+v*t,T)}const k=s.createLinearGradient(0,0,0,t);for(let T=0;T<=24;T++){const z=T/24,R=.46+.42*Math.sin(2*Math.PI*(z+c/t));k.addColorStop(z,"rgba(17,29,46,"+g*R+")")}const S=s.createLinearGradient(0,0,0,t);for(let T=0;T<=72;T++){const z=T/72,R=.35+.32*Math.cos(z*t*m+h)+.22*Math.sin(30*Math.PI*z+h),L=g*(.08+Math.max(0,R)*.87);S.addColorStop(z,"rgba(255,255,255,"+L+")")}s.save(),s.translate(x*p*.43,0),s.lineWidth=p*(f?1.89:1.74),s.strokeStyle=S,s.stroke(b),s.restore(),s.lineWidth=p,s.strokeStyle=k,s.stroke(b)}}const n=s.getImageData(0,0,t,t);s.fillStyle="#808080",s.fillRect(0,0,t,t);for(let a=0;a<78;a++){let l=i()*t,c=i()*t,h=i()*Math.PI*2;const u=12+i()*39,d=(i()-.5)*.076,m=11+i()*5;for(let f=0;f<u;f++){const p=f%2?1:-1;h+=d+(i()-.5)*.17,l+=Math.cos(h)*m,c+=Math.sin(h)*m;const g=l+Math.sin(h)*p*3.5,x=c-Math.cos(h)*p*3.5;s.save(),s.translate((g+2*t)%t,(x+2*t)%t),s.rotate(h-p*.17),s.globalAlpha=.29+i()*.49,s.fillStyle="#efefef",s.fillRect(-4,-2.5,10,4.8),s.fillStyle="#303030",s.fillRect(-4.2,-1.65,3,3.5),s.fillRect(-.6,-1.7,5,3.6),s.fillStyle="#777777",s.fillRect(1,-1.7,.84,3.6),s.restore()}}const o=s.getImageData(0,0,t,t).data;for(let a=0;a<o.length;a+=4)n.data[a]=o[a];Qr(n.data,t);const r=new he(new Uint8Array(n.data.buffer),t,t);return r.flipY=r.generateMipmaps=!0,r.minFilter=ss,r.magFilter=Qt,r.needsUpdate=!0,r.wrapS=r.wrapT=Bt,r.anisotropy=2,r}function tl(){const t=document.createElement("canvas");t.width=512,t.height=512;const s=t.getContext("2d"),e=s.createImageData(512,512),i=e.data,n=(c,h,u,d)=>{const m=(c%u+u)%u,f=(h%u+u)%u;let p=Math.imul(m*374761393+f*668265263+d*1442695041,1274126177);p=(p^p>>>16)>>>0;const g=p/4294967296*Math.PI*2;return[Math.cos(g),Math.sin(g)]},o=(c,h,u,d)=>{const m=c*u,f=h*u,p=Math.floor(m),g=Math.floor(f),x=m-p,w=f-g,v=x*x*x*(x*(x*6-15)+10),b=w*w*w*(w*(w*6-15)+10),[k,S]=n(p,g,u,d),[T,z]=n(p+1,g,u,d),[R,L]=n(p,g+1,u,d),[M,A]=n(p+1,g+1,u,d),P=k*x+S*w,F=T*(x-1)+z*w,E=R*x+L*(w-1),I=M*(x-1)+A*(w-1),C=P+v*(F-P),B=E+v*(I-E);return C+b*(B-C)},r=new Float32Array(512*512);for(let c=0;c<512;c++){const h=c/512;for(let u=0;u<512;u++){const d=u/512,m=o(d,h,4,11)*.44,f=o(d,h,8,29)*.27,p=o(d,h,16,53)*.17,g=o(d,h,32,97)*.12;r[c*512+u]=m+f+p+g}}const a=7.2;for(let c=0;c<512;c++){const h=(c-1+512)%512,u=(c+1)%512;for(let d=0;d<512;d++){const m=(d-1+512)%512,f=(d+1)%512,p=(r[c*512+f]-r[c*512+m])*a,g=(r[u*512+d]-r[h*512+d])*a,x=1/Math.sqrt(p*p+g*g+1),w=-p*x,v=-g*x,b=x,k=(c*512+d)*4;i[k]=Math.floor((w*.5+.5)*255),i[k+1]=Math.floor((v*.5+.5)*255),i[k+2]=Math.floor((b*.5+.5)*255),i[k+3]=255}}s.putImageData(e,0,0);const l=new $t(t);return l.wrapS=Bt,l.wrapT=Bt,l.magFilter=Qt,l.minFilter=ss,l.generateMipmaps=!0,l.anisotropy=16,l.repeat.set(320,320),l.needsUpdate=!0,l}function el(){const t=document.createElement("canvas");t.width=512,t.height=512;const s=t.getContext("2d"),e=document.createElement("canvas");e.width=512,e.height=512;const i=e.getContext("2d");s.fillStyle="#9aa6b4",s.fillRect(0,0,512,512),i.fillStyle="#000000",i.fillRect(0,0,512,512);let n=9001;const o=()=>(n=n*1664525+1013904223>>>0,n/4294967296),r=14,a=14,l=512/a,c=512/r;for(let d=0;d<r;d++){s.fillStyle="#758292",s.fillRect(0,d*c,512,4),s.fillStyle="#b4c0ce",s.fillRect(0,d*c+4,512,2);for(let m=0;m<a;m++){const f=m*l+6,p=d*c+9,g=l-12,x=c-14,w=o();if(s.fillStyle=w>.82?"#738590":w>.39?"#2c3c4f":"#40515c",s.fillRect(f,p,g,x),w<.38&&(s.fillStyle="#9a9894",s.fillRect(f+1,p+1,g-2,x*(.24+w))),s.fillStyle="#475c74",s.fillRect(f+g*.48,p,2,x),o()>.54){const v=o();i.fillStyle=v>.7?"#ffedd0":v>.25?"#ffc478":"#ffa74f",i.fillRect(f+1,p+1,g-2,x-2)}}}const h=new $t(t);h.wrapS=Bt,h.wrapT=Bt,h.colorSpace=Gt,h.anisotropy=8;const u=new $t(e);return u.wrapS=Bt,u.wrapT=Bt,u.colorSpace=Gt,u.anisotropy=8,{wallTex:h,emitTex:u}}function sl(y,t,s,e,i){const r=document.createElement("canvas");r.width=512,r.height=160;const a=r.getContext("2d");if(a.fillStyle="#11151d",a.fillRect(0,0,512,160),a.fillStyle=s,a.fillRect(0,0,22,160),a.strokeStyle="rgba(255,255,255,0.22)",a.lineWidth=4,a.strokeRect(2,2,508,156),i){a.font='700 13px "JetBrains Mono", "Inter", monospace';const c=`★ ${i}`,h=a.measureText(c).width,u=10,d=512-h-u*2-14,m=14,f=h+u*2,p=24;a.fillStyle="rgba(230, 59, 46, 0.92)",a.fillRect(d,m,f,p),a.fillStyle="#ffffff",a.textBaseline="middle",a.fillText(c,d+u,m+p*.5+.5)}a.fillStyle="#f8fafc",a.font='bold 48px "Noto Sans SC", "Inter", sans-serif',a.textBaseline="middle",a.fillText(y,44,68),a.fillStyle="#cbd5e1",a.font='600 17px "JetBrains Mono", monospace',a.fillText(`${t.toUpperCase()} · ${e}`,44,124);const l=new $t(r);return l.colorSpace=Gt,l.anisotropy=8,l.needsUpdate=!0,l}const Bo={value:new Me(0,1,0,0)},sa=`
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
`;function Io(){const y=new he(new Uint8Array([255,255,255,255]),1,1,fs);return y.needsUpdate=!0,y}function nn(){return Io()}const _t={uTlSunVis:{value:Io()},uTlHeight:{value:null},uTlSkyVis:{value:Io()},uTlBounds:{value:new Me(-4200,-4200,8400,8400)},uTlSunStrength:{value:1},uTlAoStrength:{value:1},uTlDebug:{value:0}},il=`
varying vec3 vTlWorldPos;
`,ol=`
#ifdef USE_INSTANCING
  vTlWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vTlWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif
`;function Vi(y){y.fragmentShader=y.fragmentShader.replace("#include <lights_fragment_end>",`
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
    #include <lights_fragment_end>`)}const nl=`
varying vec3 vTlWorldPos;
uniform sampler2D uTlSunVis;
uniform sampler2D uTlSkyVis;
uniform vec4 uTlBounds;
uniform float uTlSunStrength;
uniform float uTlAoStrength;
uniform float uTlDebug;
`,al=`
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
`,an=`
  vec2 tlUv = clamp((vTlWorldPos.xz - uTlBounds.xy) / uTlBounds.zw, 0.0, 1.0);
  float tlSunVis = mix(1.0, texture2D(uTlSunVis, tlUv).r, uTlSunStrength);
  // A body can shadow itself while the snow beside it is still sunlit.
  #define TERRAIN_IRRADIANCE
  float tlSnowSun=tlSunVis;
  vec4 tlSkySample = texture2D(uTlSkyVis, tlUv);
  // R = combined ambient factor stored as 0..1 for a 0..1.5 range; keep luminous shadow floor (0.68..1.08) so shaded snow stays airy & soft
  float tlSkyVis = mix(1.0, clamp(tlSkySample.r * 1.5, 0.68, 1.08), uTlAoStrength);
  float tlExposure = tlSkySample.g;
`;let _s=null;function rl(){if(_s)return _s;const y=Ts.lights_fragment_begin,t="getDirectionalLightInfo( directionalLight, directLight );";return y.includes(t)?(_s=y.replace(t,`${t}
		directLight.color *= tlSunVis;`),_s):(console.warn("[TerrainLighting] directional light hook not found; baked sun visibility disabled."),_s=y,_s)}const ll=Ts.shadowmap_pars_fragment.replace("return mix( 1.0, shadow, shadowIntensity );",`vec2 margin = abs(shadowCoord.xy*2.-1.);
   float penumbra = 1.-smoothstep(.81,.995,max(margin.x,margin.y));
   return mix(1.,shadow,shadowIntensity*penumbra);`),cl=`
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
`;function ia(y,t={}){if(y.userData.__tlPatched)return y;y.userData.__tlPatched=!0;const s=y.onBeforeCompile,e=y.customProgramCacheKey?y.customProgramCacheKey():"",i=t.ao!==!1,n=t.receiveCity?an.replace("uTlSunVis, tlUv).r","uTlSunVis, tlUv).g"):an;return y.onBeforeCompile=function(o,r){if(s.call(this,o,r),o.uniforms.uTlSunVis=_t.uTlSunVis,o.uniforms.uTlSkyVis=_t.uTlSkyVis,o.uniforms.uTlBounds=_t.uTlBounds,o.uniforms.uTlSunStrength=_t.uTlSunStrength,o.uniforms.uTlAoStrength=_t.uTlAoStrength,o.uniforms.uTlDebug=_t.uTlDebug,o.vertexShader.includes("#include <project_vertex>")&&(o.vertexShader=o.vertexShader.replace("void main() {",`${il}
void main() {`).replace("#include <project_vertex>",`#include <project_vertex>
${ol}`)),o.fragmentShader=o.fragmentShader.replace("#include <shadowmap_pars_fragment>",ll),o.fragmentShader.includes("#include <lights_fragment_begin>")){let a=o.fragmentShader.replace("void main() {",`${nl}
void main() {`),l=rl();const c="getShadow( directionalShadowMap[ i ],";t.snowDepth&&l.includes(c)&&(o.uniforms.uSnowDepth={value:t.snowDepth},a=(t.shadowFootprint?`#define SNOW_FOOTPRINT
`:"")+cl+a,l=l.replace(c,"getSnowShadow(")),a=a.replace("#include <lights_fragment_begin>",`${n}
${l}`),i&&(a=a.replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
  reflectedLight.indirectDiffuse *= tlSkyVis;
  reflectedLight.indirectSpecular *= tlSkyVis;`)),o.uniforms.uAlpineSun=Bo,o.fragmentShader=sa+a.replace("#include <fog_fragment>",`
        #if defined(USE_FOG) && defined(FOG_EXP2)
          gl_FragColor.rgb=throughAir(gl_FragColor.rgb,vTlWorldPos,fogColor,fogDensity);
        #else
          #include <fog_fragment>
        #endif`)}if(t.shadowFootprint)for(const a of["vertexShader","fragmentShader"])o[a]=o[a].replace(/varying vec3 (vWorldNorm|vWorldPos|vTlWorldPos|vViewPosition);/g,"centroid varying vec3 $1;");o.fragmentShader.includes("#include <opaque_fragment>")&&(o.fragmentShader=o.fragmentShader.replace("#include <opaque_fragment>",`#include <opaque_fragment>
${al}`))},y.customProgramCacheKey=()=>`${e}|terrainLight${i?"+ao":""}${t.receiveCity?"+city":""}${t.snowDepth?"+depth":""}${t.shadowFootprint?"+footprint":""}`,y.needsUpdate=!0,y}function rn(y){let t=0;const s=new Set;return y.traverse(e=>{const i=e;if(!i.isMesh||!i.material)return;const n=Array.isArray(i.material)?i.material:[i.material];for(const o of n)!o||s.has(o)||(s.add(o),!(o.isMeshStandardMaterial||o.isMeshPhysicalMaterial||o.isMeshLambertMaterial||o.isMeshPhongMaterial))||(ia(o),t++)}),t}const oa=`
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
`;let po=null;function As(){if(po)return po;const y=256,t=new Uint8Array(y*y*4),s=(n,o,r,a)=>{const l=(n%r+r)%r,c=(o%r+r)%r;let h=Math.imul(l+a*37,374761393)+Math.imul(c+a*101,668265263);return h=Math.imul(h^h>>>13,1274126177),((h^h>>>16)>>>0)/4294967295},e=(n,o,r,a)=>{const l=n*r,c=o*r,h=Math.floor(l),u=Math.floor(c);let d=l-h,m=c-u;d=d*d*(3-2*d),m=m*m*(3-2*m);const f=s(h,u,r,a),p=s(h+1,u,r,a),g=s(h,u+1,r,a),x=s(h+1,u+1,r,a);return(f*(1-d)+p*d)*(1-m)+(g*(1-d)+x*d)*m};for(let n=0;n<y;n++){const o=n/y;for(let r=0;r<y;r++){const a=r/y,l=e(a,o,16,1),c=.5*e(a,o,8,3)+.25*e(a,o,16,7)+.125*e(a,o,32,13)+.0625*e(a,o,64,29),h=e(a,o,8,41),u=e(a+h*.14,o-h*.09,16,53),d=e(a+u*.06,o+u*.06,32,67),m=Math.pow(Math.max(.001,Math.min(1,h*.56+u*.32+d*.12)),.78),f=1-Math.abs(c*2-1),p=(n*y+r)*4;t[p]=Math.round(l*255),t[p+1]=Math.round(Math.min(1,c*1.06)*255),t[p+2]=Math.round(m*255),t[p+3]=Math.round(Math.max(0,Math.min(1,f))*255)}}const i=new he(t,y,y,fs);return i.wrapS=Bt,i.wrapT=Bt,i.minFilter=ss,i.magFilter=Qt,i.generateMipmaps=!0,i.needsUpdate=!0,po=i,i}class hl{constructor(t=!1){this.mobilePerf=t,this.winterCover=new Xr(t),this.imprint=new qr(t),this.meshSegs=t?384:640;const s=new he(new Uint16Array(4),1,1,fs,es);s.needsUpdate=!0,this.shaderUniforms={uSplatMap:{value:null},uTrailFlowMap:{value:s},uNoiseTex:{value:As()},uFlowBounds:{value:new Me(-2e3,-2e3,4e3,4e3)},uWorldSize:{value:8400},uHeatmapOpacity:{value:0},uNightFactor:{value:.42},uSunDir:{value:new U(-.9,.16,.15).normalize()},uSunColor:{value:new wt(16751432)},uSnowSparkleTime:{value:0},uAlbedoScale:{value:.88}}}meta;heights;splatData;splatSize=1024;flowMaskCpu=null;flowMaskSize=0;flowBoundsCpu=new Me(-2e3,-2e3,4e3,4e3);meshSegs=640;pisteSurface;meshVertexHeights;heightModifier=null;heightOverride=null;splatTexture;winterCover;traffic=Jr();doors=new $r;district;imprint;aprons=new Zr;rockRelief=new ds;scree=new ds;ruttedSnow=new ds;powderRelief=new ds;snowNormalMap;mesh;shaderUniforms;riderShadow;snowDepth;async load(t="/data",s){const e=t.replace(/\/$/,""),i=async(x,w)=>{x.image=await new Ya().loadAsync(w),x.wrapS=x.wrapT=Bt,x.anisotropy=x===this.rockRelief?this.mobilePerf?1:2:this.mobilePerf?2:4,x.needsUpdate=!0},[n,o,r]=await Promise.all([Ao(`${e}/terrain_meta.json`,400,s?.onMeta),za(`${e}/heightmap.bin`,21e5,s?.onHeightmap),Aa(`${e}/terrain_splat.png?v=ne2`,86e4,s?.onSplat),this.winterCover.load(e),i(this.scree,e+"/slopes.jpg?v=3").catch(()=>i(this.scree,xt("/textures/scree.jpg"))),i(this.rockRelief,xt("/textures/aerial_rocks_02.jpg")),i(this.ruttedSnow,xt("/textures/snow_01.jpg")),i(this.powderRelief,xt("/textures/snow_02.jpg"))]);this.meta=n,this.shaderUniforms.uWorldSize.value=n.worldSize;const a=new Uint16Array(o),l=n.gridSize*n.gridSize,c=new Float32Array(l),h=n.maxElev-n.minElev;for(let x=0;x<l;x++){const w=n.minElev+a[x]/65535*h;c[x]=w-n.baseElev}const u=n.gridSize,d=new Float32Array(l),m=new Float32Array(l);for(let x=0;x<u;x++){const w=x*u;for(let v=0;v<u;v++){const b=Math.max(0,v-1),k=Math.min(u-1,v+1);d[w+v]=(c[w+b]+6*c[w+v]+c[w+k])*.125}}for(let x=0;x<u;x++){const w=Math.max(0,x-1)*u,v=x*u,b=Math.min(u-1,x+1)*u;for(let k=0;k<u;k++)m[v+k]=(d[w+k]+6*d[v+k]+d[b+k])*.125}this.heights=m,this.splatSize=r.width;const f=document.createElement("canvas");f.width=r.width,f.height=r.height;const p=f.getContext("2d");p.drawImage(r,0,0),this.splatData=p.getImageData(0,0,r.width,r.height).data;const g=new ds(r);g.colorSpace=Xa,g.wrapS=Ge,g.wrapT=Ge,g.minFilter=ss,g.magFilter=Qt,g.anisotropy=this.mobilePerf?1:8,g.flipY=!1,g.needsUpdate=!0,this.splatTexture=g,this.shaderUniforms.uSplatMap.value=g,this.buildTerrainMesh()}loadImage(t){return new Promise((s,e)=>{const i=new Image;i.crossOrigin="anonymous",i.onload=()=>s(i),i.onerror=e,i.src=t})}setHeightModifier(t){this.heightModifier=t}parkIntersects;setHeightOverride(t,s){this.heightOverride=t,this.parkIntersects=s}upperPlane(t,s,e,i){if(!this.meshVertexHeights||this.heightModifier||e>3||this.aprons?.nearby(t,s)||this.heightOverride&&(!this.parkIntersects||this.parkIntersects(t,s,e)))return!1;const n=this.meshSegs,o=n/this.meta.worldSize,r=n+1,a=t*o+n*.5,l=s*o+n*.5,c=e*o;if(a-c<0||l-c<0||a+c>=n-.001||l+c>=n-.001)return!1;const h=Math.floor(a-c),u=Math.floor(a+c),d=Math.floor(l-c),m=Math.floor(l+c),f=this.meshVertexHeights,p=Math.max(.25,e),g=(this.getBaseHeight(t+p,s)-this.getBaseHeight(t-p,s))/(p*2),x=(this.getBaseHeight(t,s+p)-this.getBaseHeight(t,s-p))/(p*2);let w=-1/0;for(let v=d;v<=m;v++)for(let b=h;b<=u;b++){const k=v*r+b,S=this.pisteSurface?.offset[k]??-1,T=S>=0?this.pisteSurface.ceiling(S,a-b,l-v,c,o,g,x):ta(f,k,r,a-b,l-v,c,g/o,x/o);w=Math.max(w,T)}return i.set(g,w+1e-4,x),!0}getHeightFieldSource(){const t=this.meta.worldSize*.5;return{heights:this.heights,gridSize:this.meta.gridSize,worldSize:this.meta.worldSize,minX:-t,minZ:-t}}getRawDemHeight(t,s){const{worldSize:e,gridSize:i}=this.meta,n=e*.5,o=D.clamp((t+n)/e*(i-1),0,i-1.001),r=D.clamp((s+n)/e*(i-1),0,i-1.001),a=Math.floor(o),l=Math.floor(r),c=o-a,h=r-l,u=l*i,d=(l+1)*i,m=this.heights[u+a],f=this.heights[u+a+1],p=this.heights[d+a],g=this.heights[d+a+1];return m*(1-c)*(1-h)+f*c*(1-h)+p*(1-c)*h+g*c*h}getBaseHeight(t,s){if(!this.meshVertexHeights)return this.getRawDemHeight(t,s);const e=this.meshSegs,i=e+1,n=this.meta.worldSize*.5,o=D.clamp((t+n)/this.meta.worldSize*e,0,e),r=D.clamp((s+n)/this.meta.worldSize*e,0,e),a=Math.min(e-1,Math.floor(o)),l=Math.min(e-1,Math.floor(r)),c=o-a,h=r-l,u=l*i,d=(l+1)*i,m=this.pisteSurface?.offset[u+a]??-1;if(m>=0)return this.pisteSurface.sample(m,c,h);const f=this.meshVertexHeights[u+a],p=this.meshVertexHeights[u+a+1],g=this.meshVertexHeights[d+a],x=this.meshVertexHeights[d+a+1];return c+h<=1?f+c*(p-f)+h*(g-f):x+(1-c)*(g-x)+(1-h)*(p-x)}getHeight(t,s){const e=this.getBaseHeight(t,s),i=this.heightOverride?this.heightOverride(t,s,e):this.heightModifier?e+this.heightModifier(t,s):e;return this.aprons?this.aprons.height(t,s,i):i}getElevationMeters(t,s){return this.getHeight(t,s)+this.meta.baseElev}getNormal(t,s,e=new U,i=2.2){const n=this.getHeight(t-i,s),o=this.getHeight(t+i,s),r=this.getHeight(t,s-i),a=this.getHeight(t,s+i);return e.set(n-o,2*i,r-a).normalize(),e}getSlopeDeg(t,s){const e=this.getNormal(t,s);return D.radToDeg(Math.acos(D.clamp(e.y,-1,1)))}samplePisteMask(t,s){const e=this.sampleSplat(t,s)[0];if(!this.flowMaskCpu||this.flowMaskSize===0)return e;const i=(t-this.flowBoundsCpu.x)/this.flowBoundsCpu.z,n=(s-this.flowBoundsCpu.y)/this.flowBoundsCpu.w;if(i<=0||i>=1||n<=0||n>=1)return e;const o=Math.min(this.flowMaskSize-1,Math.max(0,Math.floor(i*this.flowMaskSize))),r=Math.min(this.flowMaskSize-1,Math.max(0,Math.floor(n*this.flowMaskSize)));return Math.max(e,this.flowMaskCpu[r*this.flowMaskSize+o])}sampleSplat(t,s){const e=this.meta.worldSize*.5,i=Math.floor(D.clamp((t+e)/this.meta.worldSize*(this.splatSize-1),0,this.splatSize-1)),o=(Math.floor(D.clamp((s+e)/this.meta.worldSize*(this.splatSize-1),0,this.splatSize-1))*this.splatSize+i)*4;return[this.splatData[o]/255,this.splatData[o+1]/255,this.splatData[o+2]/255,this.splatData[o+3]/255]}createSnowNormalTexture(){const s=new Uint8Array(262144);for(let i=0;i<256;i++)for(let n=0;n<256;n++){const o=n/256*Math.PI*2,r=i/256*Math.PI*2,a=Math.cos(o*4+Math.sin(r*2)*.65)*.34+Math.cos(o*12+r*4)*.18+Math.cos(o*24-r*12)*.08,l=Math.sin(r*3+Math.cos(o*3)*.6)*.3+Math.sin(r*10-o*8)*.16+Math.sin(r*20+o*14)*.08,c=a*.68,h=l*.68,u=Math.sqrt(Math.max(.08,1-c*c-h*h)),d=(i*256+n)*4;s[d]=Math.floor((c*.5+.5)*255),s[d+1]=Math.floor((h*.5+.5)*255),s[d+2]=Math.floor((u*.5+.5)*255),s[d+3]=255}const e=new he(s,256,256,fs);return e.wrapS=Bt,e.wrapT=Bt,e.magFilter=Qt,e.minFilter=ss,e.generateMipmaps=!0,e.anisotropy=8,e.repeat.set(680,680),e.needsUpdate=!0,e}gradeTrails(t){const s=this.mesh.geometry,e=s.attributes.position,i=48,n=new Map;for(const a of t){if(a.grooming==="backcountry"||a.points.length<2||a.pisteType!=="downhill"&&a.pisteType!=="snow_park"&&a.pisteType!=="ski_jump")continue;const l=Math.min(25,Math.max(13.5,a.width*.46)),c=new Ce(a.points.map(u=>new U(u[0],u[1],u[2]))),h=Math.max(10,Math.floor(a.length/8));for(let u=0;u<=h;u++){const d=c.getPointAt(u/h),m=a.osmWays?d.y:this.getRawDemHeight(d.x,d.z),f=Math.floor(d.x/i),p=Math.floor(d.z/i),g=`${f},${p}`;let x=n.get(g);x||(x=[],n.set(g,x)),x.push({x:d.x,z:d.z,y:m,halfW:l,trailId:a.id})}}const o=new Uint8Array(e.count);let r=!1;for(let a=0;a<e.count;a++){const l=e.getX(a),c=e.getZ(a),h=this.meshVertexHeights[a],u=Math.floor(l/i),d=Math.floor(c/i);let m=0,f=0,p=0,g=99,x=0;for(let v=-1;v<=1;v++)for(let b=-1;b<=1;b++){const k=n.get(`${u+v},${d+b}`);if(k)for(let S=0;S<k.length;S++){const T=k[S],z=Math.hypot(l-T.x,c-T.z),R=T.halfW+16;if(z>R)continue;const L=z/T.halfW;if(L<g&&(g=L),L<1.05&&x++,z<T.halfW+8){const M=1-D.smoothstep(z,T.halfW*.25,T.halfW+8),A=1/(z+3)*M;m+=A,f+=T.y*A,M>p&&(p=M)}}}g<1.52&&(o[a]=1);let w=h;if(m>0||g<1.65){if(m>0){const v=f/m,b=D.clamp(v-h,-3.5,3.5);w=h+b*p*.48}if(x<=1&&g>.86&&g<1.58){const v=1-Math.abs(g-1.18)/.38;if(v>0){const b=v*v*(3-2*v);w+=b*.68}}}Math.abs(w-h)>.002&&(e.setY(a,w),this.meshVertexHeights[a]=w,r=!0)}r&&(e.needsUpdate=!0,s.computeVertexNormals()),this.pisteSurface=new jr(this.meshSegs+1,this.mobilePerf?4:5,this.meshVertexHeights,o),this.buildTrailFlowMap(t)}buildTrailFlowMap(t){const e=new Map;let i=1/0,n=-1/0,o=1/0,r=-1/0;for(const p of t){if(p.grooming==="backcountry"||p.points.length<2||p.pisteType!=="downhill"&&p.pisteType!=="snow_park"&&p.pisteType!=="ski_jump")continue;const g=Math.min(25,Math.max(13.5,p.width*.46)),x=new Ce(p.points.map(b=>new U(b[0],b[1],b[2]))),w=Math.max(10,Math.floor(p.length/12));let v=x.getPointAt(0);for(let b=1;b<=w;b++){const k=x.getPointAt(b/w),S=k.x-v.x,T=k.z-v.z,z=S*S+T*T;if(z>.25){const R=1/Math.sqrt(z),L={ax:v.x,az:v.z,dx:S,dz:T,len2:z,rx:-T*R,rz:S*R,halfW:g},M=g+22,A=Math.min(v.x,k.x)-M,P=Math.max(v.x,k.x)+M,F=Math.min(v.z,k.z)-M,E=Math.max(v.z,k.z)+M;A<i&&(i=A),P>n&&(n=P),F<o&&(o=F),E>r&&(r=E);const I=Math.floor(A/64),C=Math.floor(P/64),B=Math.floor(F/64),N=Math.floor(E/64);for(let H=I;H<=C;H++)for(let V=B;V<=N;V++){const O=`${H},${V}`;let _=e.get(O);_||(_=[],e.set(O,_)),_.push(L)}}v=k}}if(!isFinite(i))return;i-=40,o-=40;const a=Math.max(200,n-i+80),l=Math.max(200,r-o+80),c=768,h=new Uint16Array(c*c*4),u=new Float32Array(c*c),d=Za.toHalfFloat,m=d(0);for(let p=0;p<c;p++){const g=o+(p+.5)/c*l,x=Math.floor(g/64);for(let w=0;w<c;w++){const v=i+(w+.5)/c*a,b=Math.floor(v/64),k=e.get(`${b},${x}`),S=(p*c+w)*4;if(!k){h[S]=m,h[S+1]=m,h[S+2]=m,h[S+3]=m;continue}let T=9999,z=0,R=1,L=0,M=0;for(let A=0;A<k.length;A++){const P=k[A],F=D.clamp(((v-P.ax)*P.dx+(g-P.az)*P.dz)/P.len2,0,1),E=P.ax+P.dx*F,I=P.az+P.dz*F,C=v-E,B=g-I,N=Math.hypot(C,B);if(N>P.halfW+18)continue;N<T&&(T=N,z=C*P.rx+B*P.rz,R=P.rx,L=P.rz);const H=1-D.smoothstep(N,P.halfW-2,P.halfW+4.5);H>M&&(M=H)}h[S]=d(M),u[p*c+w]=M,h[S+1]=d(T<999?z:0),h[S+2]=d(T<999?R:0),h[S+3]=d(T<999?L:0)}}this.flowMaskCpu=u,this.flowMaskSize=c,this.flowBoundsCpu.set(i,o,a,l);const f=new he(h,c,c,fs,es);f.wrapS=Ge,f.wrapT=Ge,f.minFilter=Qt,f.magFilter=Qt,f.generateMipmaps=!1,f.flipY=!1,f.needsUpdate=!0,this.shaderUniforms.uTrailFlowMap.value.dispose(),this.shaderUniforms.uTrailFlowMap.value=f,this.shaderUniforms.uFlowBounds.value.set(i,o,a,l)}applyKickerUnderbedClearance(t){const e=this.mesh.geometry.attributes.position;let i=!1;for(let n=0;n<e.count;n++){const o=e.getX(n),r=e.getZ(n),a=t(o,r);if(a>1.15){const l=Math.min(.28,(a-1.15)*.25);e.setY(n,this.meshVertexHeights[n]-l),i=!0}}i&&(e.needsUpdate=!0)}applyHalfpipeUnderbedClearance(t){const s=this.mesh.geometry,e=s.attributes.position;let i=!1;for(let n=0;n<e.count;n++){const o=e.getX(n),r=e.getZ(n),a=e.getY(n),l=t(o,r,this.meshVertexHeights[n]);l!==null&&l<a&&(e.setY(n,l),i=!0)}i&&(e.needsUpdate=!0,s.computeVertexNormals())}buildTerrainMesh(){const t=this.meshSegs,s=new Ot(this.meta.worldSize,this.meta.worldSize,t,t);s.rotateX(-Math.PI/2);const e=s.attributes.position;this.meshVertexHeights=new Float32Array(e.count);for(let r=0;r<e.count;r++){const a=e.getX(r),l=e.getZ(r),c=this.getRawDemHeight(a,l);e.setY(r,c),this.meshVertexHeights[r]=c}s.computeVertexNormals();const i=tl();this.snowNormalMap=i;const n=new ct({color:16777215,roughness:.9,metalness:0});n.onBeforeCompile=r=>{this.mobilePerf&&(r.fragmentShader=r.fragmentShader.replace("#include <lights_fragment_maps>",Ts.lights_fragment_maps.replace("getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )","(iblIrradiance * RECIPROCAL_PI)"))),r.uniforms.uWinterCover={value:this.winterCover.texture},r.uniforms.uCutMap={value:this.imprint.field},r.uniforms.uCutOrigin={value:this.imprint.origin},r.uniforms.uDistrict={value:this.district},r.uniforms.uWear={value:this.traffic},r.uniforms.uDoors={value:this.doors.entries},r.uniforms.uErosion={value:this.scree},r.uniforms.uRockRelief={value:this.rockRelief},r.uniforms.uTracked={value:this.ruttedSnow},r.uniforms.uPowder={value:this.powderRelief},r.uniforms.uSplatMap=this.shaderUniforms.uSplatMap,r.uniforms.uTrailFlowMap=this.shaderUniforms.uTrailFlowMap,r.uniforms.uNoiseTex=this.shaderUniforms.uNoiseTex,r.uniforms.uFlowBounds=this.shaderUniforms.uFlowBounds,r.uniforms.uWorldSize=this.shaderUniforms.uWorldSize,r.uniforms.uHeatmapOpacity=this.shaderUniforms.uHeatmapOpacity,r.uniforms.uNightFactor=this.shaderUniforms.uNightFactor,r.uniforms.uSunDir=this.shaderUniforms.uSunDir,r.uniforms.uSunColor=this.shaderUniforms.uSunColor,r.uniforms.uSnowSparkleTime=this.shaderUniforms.uSnowSparkleTime,r.uniforms.uAlbedoScale=this.shaderUniforms.uAlbedoScale,r.vertexShader=r.vertexShader.replace("#include <common>",`#include <common>
          varying vec3 vWorldPos;
          varying vec3 vWorldNorm;`).replace("#include <worldpos_vertex>",`#include <worldpos_vertex>
          vec4 wp = modelMatrix * vec4(transformed, 1.0);
          vWorldPos = wp.xyz;
          vWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`),r.fragmentShader=r.fragmentShader.replace("#include <common>",`#include <common>
          ${ea()}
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
          ${oa}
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

          // =========================================================================
          // TRUE 3D SNOW THICKNESS: RAYMARCHED PARALLAX OCCLUSION MAPPING (POM)
          // + DIRECTIONAL SUN MICRO SELF-SHADOWING (Groomed Corduroy + Deep Powder + Carve Trench!)
          // =========================================================================
          float pomFade = (1.0 - smoothstep(26.0, 54.0, camD)) * (1.0 - smoothstep(0.14, 0.55, urbanMask)) * (1.0 - smoothstep(0.22, 0.65, rockMask));
          vec2 snowXZ = vWorldPos.xz;
          float hitLat = signedLat;
          float snowSelfShadow = 1.0;
          float pomCavity = 0.0;
          if (pomFade > 0.01) {
            vec3 surfN = normalize(vWorldNorm);
            vec3 vToCam = (cameraPosition - vWorldPos) / max(camD, 0.001);
            float nDotV = max(dot(surfN, vToCam), 0.28);
            // Tangent-plane ray direction going INTO the snowpack away from camera (smoothly capped for zero grazing tearing!)
            vec2 rayDirXZ = (-vToCam.xz + surfN.xz * dot(vToCam, surfN)) / nDotV;
            float rayLen = length(rayDirXZ);
            if (rayLen > 1.85) rayDirXZ *= 1.85 / rayLen;

            float pomPiste = smoothstep(0.18, 0.62, pisteMask);
            float pomPow = 1.0 - pomPiste;
            float pomCordW = smoothstep(0.18, 0.68, flowPiste) * (1.0 - smoothstep(14.0, 44.0, camD));
            // Check whether pixel is near the live rider imprint window
            vec2 cDistV = abs(vWorldPos.xz - uCutOrigin.xy) * uCutOrigin.z;
            float nearCut = 1.0 - smoothstep(0.36, 0.49, max(cDistV.x, cDistV.y));

            // Physical snow relief thickness:
            // - Groomed corduroy: 6.5 cm corrugated ridges + 13 cm carved trench depth
            // - Off-piste deep powder: 20 cm silky rounded billowy snow cushions + 26 cm deep powder trench!
            float reliefDepth = (mix(0.20, 0.065, pomPiste) + nearCut * mix(0.08, 0.075, pomPiste)) * pomFade;
            vec2 driftShift1 = vec2(nMacro * 0.9, -nMacro * 0.7);
            vec2 driftShift2 = vec2(nMid * 0.6, nMacro * 0.5);
            vec2 maxOff = rayDirXZ * reliefDepth;

            const int POM_STEPS = ${this.mobilePerf?5:8};
            float layerStep = 1.0 / float(POM_STEPS);
            float curLayer = 1.0;
            float prevLayer = 1.0;
            float prevH = 1.0;
            float hitH = 0.5;
            vec2 curOff = vec2(0.0);
            vec2 prevOff = vec2(0.0);

            for (int stepIdx = 0; stepIdx <= POM_STEPS; stepIdx++) {
              float frac = float(stepIdx) * layerStep;
              curLayer = 1.0 - frac;
              curOff = maxOff * frac;
              vec2 pXZ = vWorldPos.xz + curOff;
              // Evaluate smooth rounded 3D snow heightfield (0 = trough bottom, 1 = snow crest)
              float hPow = 0.68 * powderPillowH(pXZ * 0.34 + driftShift1)
                         + 0.32 * powderPillowH(pXZ * 0.78 - driftShift2);
              float sLat = signedLat + dot(curOff, trailPerp);
              float cWave = sin(sLat * 58.0);
              float hCord = 0.5 + 0.5 * sign(cWave) * pow(max(abs(cWave), 0.0001), 0.78);
              float hSnow = mix(hPow, mix(0.55, hCord, pomCordW), pomPiste);
              if (nearCut > 0.01) {
                vec4 cf = texture2D(uCutMap, pXZ * uCutOrigin.z);
                float gCut = (0.50196 - cf.r) * 2.0 * nearCut;
                // Carve deeply DOWN into the snowpack where gCut > 0, and pile snow UP on lips where gCut < 0!
                hSnow = clamp(hSnow - max(0.0, gCut) * mix(0.75, 0.62, pomPiste) + max(0.0, -gCut) * 0.28, 0.0, 1.0);
              }
              if (hSnow >= curLayer || stepIdx == POM_STEPS) {
                float dAfter = hSnow - curLayer;
                float dBefore = prevLayer - prevH;
                float denom = dAfter + dBefore;
                float w = denom > 0.0001 ? clamp(dAfter / denom, 0.0, 1.0) : 0.0;
                vec2 finalOff = mix(curOff, prevOff, w);
                snowXZ = vWorldPos.xz + finalOff;
                hitLat = signedLat + dot(finalOff, trailPerp);
                hitH = mix(hSnow, prevH, w);
                break;
              }
              prevOff = curOff;
              prevH = hSnow;
              prevLayer = curLayer;
            }
            pomCavity = (1.0 - hitH) * pomFade;

            // 2-Tap Directional Sun Micro Self-Shadowing: snow ribs, powder pillows & trench walls cast real 3D shadows!
            if (uSunDir.y > 0.04 && uNightFactor < 0.85) {
              vec2 sunRayXZ = uSunDir.xz / max(uSunDir.y, 0.26);
              float sLen = length(sunRayXZ);
              if (sLen > 3.0) sunRayXZ *= 3.0 / sLen;
              float occ = 0.0;
              for (int sh = 1; sh <= 2; sh++) {
                float sf = float(sh) * 0.44;
                vec2 sOff = sunRayXZ * reliefDepth * sf;
                vec2 spXZ = snowXZ + sOff;
                float shPow = 0.68 * powderPillowH(spXZ * 0.34 + driftShift1)
                            + 0.32 * powderPillowH(spXZ * 0.78 - driftShift2);
                float shLat = hitLat + dot(sOff, trailPerp);
                float shWave = sin(shLat * 58.0);
                float shCord = 0.5 + 0.5 * sign(shWave) * pow(max(abs(shWave), 0.0001), 0.78);
                float shH = mix(shPow, mix(0.55, shCord, pomCordW), pomPiste);
                if (nearCut > 0.01) {
                  vec4 scf = texture2D(uCutMap, spXZ * uCutOrigin.z);
                  float sg = (0.50196 - scf.r) * 2.0 * nearCut;
                  shH = clamp(shH - max(0.0, sg) * mix(0.75, 0.62, pomPiste) + max(0.0, -sg) * 0.28, 0.0, 1.0);
                }
                occ = max(occ, (shH - (hitH + sf * 0.62)) * (1.75 / float(sh)));
              }
              snowSelfShadow = 1.0 - clamp(occ, 0.0, 1.0) * pomFade * (0.46 + 0.14 * pomPow) * (1.0 - uNightFactor * 0.85);
            }
          }

          // 1. OFF-PISTE FLUFFY ALTAY POWDER ("蓬松厚实野雪"): deep 2-octave billowy snow cushions & soft drifted pillows!
          float pNearFade = 1.0 - smoothstep(18.0, 96.0, camD);
          float pPillowBroad = powderPillowH(snowXZ * 0.34 + vec2(nMacro * 0.9, -nMacro * 0.7));
          float pPillowSmall = powderPillowH(snowXZ * 0.78 - vec2(nMid * 0.6, nMacro * 0.5));
          float pPillowMid = mix(0.5, flakeField.y, pNearFade);
          float pPillow = mix(pPillowBroad, pPillowSmall * 0.6 + pPillowMid * 0.4, 0.58 * pNearFade);
          float pMicroGrain = mix(.5, pPillowMid, 1. - smoothstep(8., 38., camD));
          vec3 powderHollow = mix(vec3(0.47, 0.61, 0.82), vec3(0.39, 0.54, 0.77), northAspect * 0.55);
          vec3 powderPuff = vec3(0.96, 0.98, 1.00);
          float pillowDome = smoothstep(0.14, 0.84, pPillow * 0.58 + pPillowBroad * 0.42);
          float puffMix = clamp(nMacro * 0.16 + nMid * 0.14 + pillowDome * 0.62 + (pMicroGrain - 0.5) * 0.16, 0.0, 1.0);
          vec3 powderSnow = mix(powderHollow, powderPuff, puffMix);

          // 2. GROOMED PISTE CORDUROY ("机压面条雪"): pure, uniform curve-aligned combed ribs (100% fwidth AA, ZERO coarse zebra lane bands!)
          // Narrow ribs with an irregular dusting of wind-blown grains. Reduce
          // grazing contrast where flow texels disagree at trail junctions.
          // The two snow scans have different grain and footprints. Orient the
          // packed layer diagonally, varying coverage independently of the comb.
          vec2 driftUV = mat2(.882,.471,-.471,.882) * snowXZ;
          vec3 packedScan = vec3(.5);
          vec3 powderScan = vec3(.5);
          if (camD<112.) {
            vec2 packedUV=driftUV*.245+vec2(.09*nFine,.24*nMid);
            ${this.mobilePerf?`
            // Blend windblown powder into the groomer scan. Rotate its
            // tangent-space slope into the track frame before blending.
            powderScan=texture2D(uPowder,snowXZ*.332+vec2(.08*nMid)).rgb;
            vec3 under=texture2D(uTracked,packedUV).rgb;
            vec3 wind=vec3(mat2(.882,.471,-.471,.882)*(powderScan.rg-.5)+.5,powderScan.b);
            packedScan=mix(under,wind,.68*smoothstep(.29,.76,nMid*.69+nFine*.31));`:`packedScan=trackedSnow(packedUV);
              powderScan=texture2D(uPowder,snowXZ*.332+vec2(.08*nMid)).rgb;`}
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
          vec2 cutPos=abs(snowXZ-uCutOrigin.xy)*uCutOrigin.z;
          float cutDistance=max(cutPos.x,cutPos.y);
          vec3 imprint=vec3(0.);
          float steel=0.;
          if(cutDistance<.49){
            vec4 cutField=texture2D(uCutMap,snowXZ*uCutOrigin.z);
            float inside=1.-smoothstep(.35,.49,cutDistance);
            imprint=(.50196-cutField.rgb)*2.*inside;
            steel=cutField.a*inside;
          }
          float groove=imprint.x;
          float compress=smoothstep(.014,.46,abs(groove)+.35*steel);
          // Crisp PistenBully 10.8cm combed "面条雪" corduroy ribs + 4.6m snowcat pass seams (evaluated at POM-displaced hitLat!)
          float cordPhase = hitLat * 58.0 + 1.35*dust + .45*(nFine-.5);
          float passBand = sin(floor(hitLat / 4.6) * 2.13) * 0.5 + 0.5;
          float seam = 1. - smoothstep(.012,.095,abs(fract(hitLat / 4.6 + .5) - .5)*4.6);
          seam *= (1.-smoothstep(10.,58.,camD)) * flowPiste;
          float cordAA = (1.-smoothstep(.55,2.55,fwidth(signedLat * 58.0))) * (1.-smoothstep(16.,64.,camD))
            * smoothstep(.18,.68,flowPiste) * (1.-.38*wear);
          cordAA*=1.-compress;
          float cordWave = sin(cordPhase);
          // Sharper combed ridge profile: crisp sunlit crests with distinct V-troughs (100% NaN-safe!)
          float cordRib = sign(cordWave) * pow(max(abs(cordWave), 0.0001), 0.78);
          float cordSlope = cos(cordPhase);

          // Tactile combed corduroy rib highlight vs cool recessed groove shadow (unmistakable fresh "面条雪"!)
          float cordTone = mix(0.5, cordRib * 0.5 + 0.5, cordAA);
          vec3 cordGrooveCol = vec3(0.75, 0.81, 0.90);
          vec3 cordCrestCol = vec3(0.97, 0.98, 1.00);
          vec3 pisteBase = mix(cordGrooveCol, cordCrestCol, clamp(0.26 + 0.74 * cordTone, 0.0, 1.0));
          // Subtle alternating snowcat grooming-pass reflectance band visible down the whole run
          float passFade = (1. - smoothstep(22., 120., camD)) * smoothstep(.24, .72, flowPiste);
          pisteBase *= 1.0 + (passBand - 0.5) * 0.036 * passFade;
          // Only subtle scraped blue-snow tint on extreme >32 deg black-diamond steeps
          float steepScrape = (1.-smoothstep(.743145,.857167,vWorldNorm.y))*pisteMask;
          vec3 pisteSnow = mix(pisteBase, vec3(0.76, 0.84, 0.94), steepScrape * 0.22);

          pisteSnow *= 1.0 + .048 * (nFine - .5) + .062 * (pMicroGrain - .5) - .095 * seam;
          // Distinct cool-shaded snowcat shoulder berm where crisp groomed corduroy meets thick off-piste powder!
          float pisteEdge = smoothstep(.07,.43,flowPiste)*(1.-smoothstep(.43,.9,flowPiste))*nearSnow;
          vec3 col = mix(powderSnow, pisteSnow, smoothstep(0.20, 0.62, pisteMask));
          col = mix(col, vec3(.55,.66,.82), pisteEdge*(.28+.34*nFine));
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
          // Crisp ski/board carve tracks: deep blue-shaded concave groove + bright pushed-up snow rim!
          // Even deeper, darker trough contrast in soft off-piste powder vs crisp sliced rails on corduroy!
          float offPisteImprint = 1.0 - smoothstep(0.18, 0.60, pisteMask);
          float cutTrough = max(0., groove);
          float cutBankLip = max(0., -groove);
          float scuff = cutTrough*(.34+.46*crust+.42*offPisteImprint) + steel*(.14+.78*crust);
          col *= 1. - clamp(scuff, 0., 1.15) * vec3(.34, .29, .21);
          col += cutBankLip * (.08 + .11 * offPisteImprint) * vec3(.94, .97, 1.03);
          col *= 1. + compress * clamp(dust*.65 + wearLine*.8, -.14, .12);
          // Apply 3D POM micro self-shadowing + cavity ambient occlusion (cool glacier-blue in deep snow hollows & grooves!)
          vec3 microShadeTint = mix(vec3(0.68, 0.78, 0.95), vec3(1.0), snowSelfShadow);
          col *= microShadeTint * (1.0 - pomCavity * vec3(0.14, 0.11, 0.06));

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
          worldBump*=1.-.58*compress;
          float powderMask = (1.0 - smoothstep(0.15, 0.60, pisteMask)) * (1.0 - cliffMix);
          worldBump.xz+=imprint.yz*(.64+.38*powderMask+.24*steel+.16*crust)+.45*lipSlope-tooth*(1.-.85*compress);
          vec2 fissures = (rockSample.rg-.5)*.79+(strataSample.rg-.5)*.48;
          worldBump += vec3(fissures.x,0.,-fissures.y)*outside*(.32+.74*cliffMix);
          worldBump += vec3(erosionSlope.x,0.,erosionSlope.y)*outside;
          if (cordAA > 0.01) {
            float ribGrad = cordSlope * cordAA * .34 + (pMicroGrain - .5) * .058;
            worldBump += vec3(trailPerp.x, 0.0, trailPerp.y) * ribGrad;
          }

          // 2) Off-Piste Thick Billowy Snow-Pillow 3D Normal Perturbation (smooth rounded cushions at POM snowXZ!)
          if (powderMask > 0.02 && pNearFade > 0.01) {
            float pH0 = pPillowBroad;
            float pHx = powderPillowH((snowXZ + vec2(0.85, 0.0)) * 0.34 + vec2(nMacro * 0.9, -nMacro * 0.7));
            float pHz = powderPillowH((snowXZ + vec2(0.0, 0.85)) * 0.34 + vec2(nMacro * 0.9, -nMacro * 0.7));
            float pSx = powderPillowH((snowXZ + vec2(0.42, 0.0)) * 0.78 - vec2(nMid * 0.6, nMacro * 0.5));
            float pSz = powderPillowH((snowXZ + vec2(0.0, 0.42)) * 0.78 - vec2(nMid * 0.6, nMacro * 0.5));
            vec2 pillowGrad = vec2(pH0 - pHx, pH0 - pHz) * 3.1 + vec2(pPillowSmall - pSx, pPillowSmall - pSz) * 1.35;
            worldBump += vec3(pillowGrad.x, 0.0, pillowGrad.y) * powderMask * pNearFade * (1.0 - 0.65 * compress);
            worldBump += vec3(powderScan.r-.5,0.,.5-powderScan.g)*powderMask*pNearFade*.88*(1.0 - 0.5 * compress);
          }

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

          // 1) Soft velvety powder sheen (Oren-Nayar / fuzzy snow edge transmission on thick fluffy off-piste pillows!)
          vec3 surfaceN=normalize(vWorldNorm);
          float rimFresnel = pow(max(1.0 - max(dot(surfaceN, viewDirW), 0.0), 0.0001), 2.0);
          float fluffyPowderRim = (1.0 - smoothstep(0.20, 0.65, pisteMask)) * (1.0 - cliffMix) * rimFresnel * (1.0 - uNightFactor * 0.78);
          gl_FragColor.rgb += mix(vec3(0.84, 0.91, 1.00), uSunColor, 0.28) * fluffyPowderRim * 0.22 * tlSunVis;

          // 2) Golden-Hour Grazing Sheen & Subsurface Scatter on 3D Corduroy & Powder Crests (Altay "橘子海夕阳" snow glow!)
          float lowSun = (1.0 - smoothstep(0.03, 0.30, uSunDir.y)) * (1.0 - smoothstep(0.50, 0.92, uNightFactor));
          float sunBacklit = pow(max(dot(-viewDirW, uSunDir), 0.0001), 4.2);
          float snowSSS = sunBacklit * (0.24 + 0.72 * rimFresnel) * (1.0 - uNightFactor * 0.85);
          // Warm champagne-gold grazing reflection along 3D combed corduroy ribs when skiing toward the setting sun
          vec3 reflSun = reflect(-uSunDir, surfaceN);
          float grazeSpec = 0.;
          if(lowSun>0.)grazeSpec=pow(clamp(dot(reflSun,viewDirW),.0001,1.),5.0)*lowSun*(.24+.86*cordTone);
          vec3 sunsetGold = mix(uSunColor, vec3(1.0, 0.62, 0.32), lowSun * 0.42);
          gl_FragColor.rgb += sunsetGold * (snowSSS * (0.10 + lowSun * 0.11) + grazeSpec * 0.15 * (1.0 - cliffMix)) * tlSunVis;

          // 3) Tiny circular pinpoint dry-snow crystal micro-sparkles (~1.9cm, richer in untracked fluffy powder!)
          if (camDist < 44.0 && tlSunVis>.001 && uNightFactor<.999) {
            vec2 spCoord = vWorldPos.xz * 52.0;
            vec2 cell = floor(spCoord);
            vec2 localF = fract(spCoord) - 0.5;
            float dotShape = 1. - smoothstep(.02, .32, length(localF));
            float rnd = hash21(cell);
            vec3 halfRaw = uSunDir + viewDirW;
            vec3 halfVec = halfRaw / max(length(halfRaw), 0.001);
            float specAlign = pow(clamp(dot(surfaceN, halfVec), 0.0001,1.), 10.0);
            float sparkleThresh = mix(0.962, 0.986, smoothstep(0.2, 0.7, pisteMask));
            float sparkle = step(sparkleThresh, rnd) * dotShape * (0.38 + 0.62 * specAlign) * (1.0 - camDist / 44.0) * (1.0 - uNightFactor * 0.78);
            gl_FragColor.rgb += vec3(1.0, 0.98, 0.94) * sparkle * 0.74 * tlSunVis *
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
          #include <dithering_fragment>`)},ia(n,{receiveCity:!0,snowDepth:this.snowDepth,shadowFootprint:!this.mobilePerf}),this.riderShadow?.patch(n);const o=new et(s,n);o.receiveShadow=!0,o.castShadow=!1,o.name="JiangjunshanTerrain",this.mesh=o}}let Ni=null;const Ui=new Map;function Eo(y,t){return Ui.has(y)||y.addEventListener("dispose",()=>Ui.delete(y)),Ui.set(y,t),y.envMapIntensity=t,Ni&&y.envMap!==Ni&&(y.envMap=Ni,y.needsUpdate=!0),y}function ul(y){Ni=y;for(const[t,s]of Ui){const e=t;e.envMap!==y&&(e.envMap=y,e.envMapIntensity=s,e.needsUpdate=!0)}}function dl(y){let t=0;const s=new Set;return y.traverse(e=>{const i=e;if(!i.isMesh||!i.material)return;const n=Array.isArray(i.material)?i.material:[i.material];for(const o of n){if(!o||s.has(o))continue;s.add(o);const r=o,a=o.isMeshPhysicalMaterial===!0;if(!r.isMeshStandardMaterial&&!a)continue;const l=(r.name||"").toLowerCase();let c=0;l==="alpineglass"?c=.22:l.includes("lens")?c=.68:l.includes("glass")||l.includes("window")||l.includes("chrome")?c=1.35:(l.includes("helmet")||l.includes("steel")||l.includes("galv")||l.includes("carbon"))&&(c=.9),c>0&&(Eo(r,c),t++)}}),t}let ni;function to(){return ni||(ni=new Qi().load(xt("/textures/winter_light.jpg")),ni.wrapS=Bt,ni.colorSpace=Gt),ni}const eo=`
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
`;function fl(y,t){const s=new DataView(y),e=s.getUint32(0,!0),i=s.getUint32(4,!0),n=8+Math.ceil(e/16)*2;if(i<4||i>65535||n+i*2!==y.byteLength)throw Error("Invalid ridge mesh");const o=new Uint8Array(y,8,n-8),r=new Uint16Array(y,n),a=new Float32Array(i*3),l=1024,c=l+1,h=c*c-1,u=new Uint16Array(h+1),d=t.outerWorldSize/l,m=t.outerWorldSize/2,f=t.innerWorldSize/2,p=[];let g=0,x=0;function w(k){if(u[k])return u[k]-1;const S=k%c*d-m,T=Math.floor(k/c)*d-m;let z=r[x]/8-t.baseElev;const R=Math.max(Math.abs(S),Math.abs(T));z-=36*(1-D.smoothstep(R,f-380,f+260)),z-=180*D.smoothstep(Math.hypot(S,T),m*.88,m*1.15);const L=x++;return a[3*L]=S,a[3*L+1]=z,a[3*L+2]=T,u[k]=L+1,L}function v(k,S,T,z){if(z<20){const P=g++;if(o[P>>3]&1<<(P&7)){const F=k+S>>1;w(F),v(T,k,F,z+1),v(S,T,F,z+1);return}}const R=u[k]-1,L=u[S]-1,M=u[T]-1;Math.max(Math.abs(a[R*3]),Math.abs(a[R*3+2]),Math.abs(a[L*3]),Math.abs(a[L*3+2]),Math.abs(a[M*3]),Math.abs(a[M*3+2]))>=f-340&&p.push(R,L,M)}if(w(0),w(h),w(l),w(h-l),v(0,h,l,0),v(h,0,h-l,0),g!==e||x!==i)throw Error("Malformed ridge tree");const b=new kt;return b.setAttribute("position",new yt(a,3)),b.setIndex(p),b.userData.adaptive=!0,b.computeVertexNormals(),b}function pl(y,t,s,e){const i=new Float32Array(e*e).fill(NaN),n=(e-1)/s,o=(e-1)/2,r=y.attributes.position,a=y.index.array,l=new Float32Array(r.count),c=new Float32Array(r.count);for(let g=0;g<l.length;g++)l[g]=r.getX(g)*n+o,c[g]=r.getZ(g)*n+o;for(let g=0;g<a.length;g+=3){const x=a[g],w=a[g+1],v=a[g+2],b=l[x],k=c[x],S=l[w]-b,T=c[w]-k,z=l[v]-b,R=c[v]-k,L=1/(S*R-T*z),M=r.getY(x),A=r.getY(w)-M,P=r.getY(v)-M,F=Math.ceil(Math.min(b,l[w],l[v])),E=Math.floor(Math.max(b,l[w],l[v])),I=Math.floor(Math.max(k,c[w],c[v]));for(let C=Math.ceil(Math.min(k,c[w],c[v]));C<=I;C++)for(let B=F;B<=E;B++){const N=((B-b)*R-(C-k)*z)*L,H=((C-k)*S-(B-b)*T)*L;N>=-1e-6&&H>=-1e-6&&N+H<=1.000001&&(i[C*e+B]=M+N*A+H*P)}}const h=t.attributes.position,u=Math.sqrt(h.count),d=2*Math.abs(h.getX(0))*n,m=o-d/2,f=o+d/2,p=(u-1)/d;for(let g=Math.ceil(m);g<=f;g++)for(let x=Math.ceil(m);x<=f;x++){const w=(x-m)*p,v=(g-m)*p,b=Math.min(u-2,Math.floor(w)),k=Math.min(u-2,Math.floor(v)),S=w-b,T=v-k,z=k*u+b,R=h.getY(z+1),L=h.getY(z+u);i[g*e+x]=S+T<1?h.getY(z)*(1-S-T)+S*R+T*L:h.getY(z+u+1)*(S+T-1)+(1-S)*L+(1-T)*R}return i.includes(NaN)?void 0:i}function ml(y,t,s){const e=y.attributes.position,i=t.attributes.position,n=Math.sqrt(i.count)-1,o=Math.abs(i.getX(0)),r=y.userData.adaptive?1024:Math.sqrt(e.count)-1,a=y.userData.adaptive?2:1,l=s/r,c=Math.fround((Math.ceil(((o+l*.12)/l+r*.5)/a)*a-r*.5)*l),h=new Float32Array((e.count+4*n)*3),u=[[],[],[],[]],d=[],m=(v,b)=>b===0?e.getX(v):b===1?e.getZ(v):b===2?-e.getX(v):-e.getZ(v),f=new Float32Array(e.count);for(let v=0;v<e.count;v++){const b=e.getX(v),k=e.getZ(v),S=Math.max(Math.abs(b),Math.abs(k));f[v]=S,h[3*v]=b,h[3*v+1]=e.getY(v)+36*(1-D.smoothstep(S,o-380,o+260)),h[3*v+2]=k,S===c&&(k===-c&&u[0].push(v),b===c&&u[1].push(v),k===c&&u[2].push(v),b===-c&&u[3].push(v))}const p=y.index.array,g=[];for(let v=0;v<p.length;v+=3){const b=p[v],k=p[v+1],S=p[v+2];if(!(Math.max(f[b],f[k],f[S])<=c)){if(Math.min(f[b],f[k],f[S])<c)return!1;g.push(b,k,S)}}for(let v=0;v<4;v++){const b=u[v].sort((R,L)=>m(R,v)-m(L,v));if(b.length<2||m(b[0],v)!==-c||m(b[b.length-1],v)!==c)return!1;const k=n+1;for(let R=0;R<n;R++){const L=v===0?R:v===1?n+R*k:v===2?i.count-1-R:(n-R)*k,M=e.count+d.length;d.push(L),h[M*3]=i.getX(L),h[M*3+1]=i.getY(L),h[M*3+2]=i.getZ(L)}let S=0,T=0;const z=R=>e.count+(v*n+R)%(4*n);for(;S<n||T+1<b.length;)T+1===b.length||S<n&&(S+1)/n<=(m(b[T+1],v)/c+1)*.5?(g.push(z(S),z(S+1),b[T]),S++):(g.push(z(S),b[T+1],b[T]),T++)}y.setAttribute("position",new yt(h,3)),y.setIndex(g),y.deleteAttribute("normal"),y.computeVertexNormals();const x=y.attributes.normal,w=t.attributes.normal;for(let v=0;v<d.length;v++){const b=d[v];x.setXYZ(e.count+v,w.getX(b),w.getY(b),w.getZ(b))}return!0}class so{frustum=new Ki;eye=new U;offsets=new Float64Array(6);box=new Ys;initialized=!1;angular=.06;travel=21;changed(t,s,e=!1){let i=e||!this.initialized||this.eye.distanceToSquared(s)>this.travel*this.travel;for(let n=0;n<6&&!i;n++){const o=t.planes[n];i=o.normal.distanceToSquared(this.frustum.planes[n].normal)>this.angular*this.angular||Math.abs(o.distanceToPoint(s)-this.offsets[n])>1}if(!i)return!1;this.initialized=!0,this.eye.copy(s),this.frustum.copy(t);for(let n=0;n<6;n++)this.offsets[n]=t.planes[n].distanceToPoint(s);return!0}intersectsSphere(t){const s=t.radius;t.radius+=this.travel+1+this.angular*this.eye.distanceTo(t.center);const e=this.frustum.intersectsSphere(t);return t.radius=s,e}intersects(t){const{min:s,max:e}=t,i=this.eye,n=Math.max(Math.abs(i.x-s.x),Math.abs(i.x-e.x)),o=Math.max(Math.abs(i.y-s.y),Math.abs(i.y-e.y)),r=Math.max(Math.abs(i.z-s.z),Math.abs(i.z-e.z)),a=Math.sqrt(n*n+o*o+r*r);return this.frustum.intersectsBox(this.box.copy(t).expandByScalar(this.travel+1+this.angular*a))}}class ce{constructor(t,s,e=1/0){this.mesh=t,this.range=e;const i=t.geometry;this.casts=t.castShadow;const n=new Map,o=a=>{const l=Math.floor(a.x/s)+Math.floor(a.z/s)*65536;let c=n.get(l);return c||(c={box:new Ys,ids:[]},n.set(l,c),this.cells.push(c)),c},r=new U;if(t.frustumCulled=!1,t instanceof Ut){i.computeBoundingBox();const a=new Ys,l=new vt,c=t.instanceMatrix.array.slice(),h=t.instanceColor?.array.slice();t.instanceMatrix.setUsage(ee),t.instanceColor?.setUsage(ee);for(let u=0;u<t.count;u++){t.getMatrixAt(u,l),a.copy(i.boundingBox).applyMatrix4(l);const d=o(a.getCenter(r));d.box.union(a),d.ids.push(u)}this.pack=u=>{let d=0;const m=t.instanceMatrix.array,f=t.instanceColor?.array;for(const p of u)if(p.active)for(const g of p.ids){for(let x=0;x<16;x++)m[d*16+x]=c[g*16+x];if(h&&f)for(let x=0;x<3;x++)f[d*3+x]=h[g*3+x];d++}if(t.count=d,t.visible=d>0,d){const p=t.instanceMatrix,g=t.instanceColor;p.clearUpdateRanges(),p.addUpdateRange(0,d*16),p.needsUpdate=!0,g&&(g.clearUpdateRanges(),g.addUpdateRange(0,d*3),g.needsUpdate=!0)}}}else{const a=i.index,l=i.attributes.position;a.setUsage(ee);for(let c=0;c<a.count;c+=3){const h=o(r.fromBufferAttribute(l,a.getX(c)));for(let u=c;u<c+3;u++){const d=a.getX(u);h.ids.push(d),h.box.expandByPoint(r.fromBufferAttribute(l,d))}}this.pack=c=>{let h=0;for(const u of c)u.active&&(a.array.set(u.ids,h),h+=u.ids.length);i.setDrawRange(0,h),t.visible=h>0,h&&(a.clearUpdateRanges(),a.addUpdateRange(0,h),a.needsUpdate=!0)}}for(const a of this.cells)a.bounds=a.box.clone().expandByScalar(.14),a.box.expandByScalar(this.casts?85:2);this.casts&&(t.onBeforeShadow=()=>this.limit(this.lightCount),t.onAfterShadow=()=>this.limit(this.cameraCount))}cells=[];guard=new so;pack;previousRange=0;candidates=[];ordered=[];casts;cameraCount=0;lightCount=0;limit(t){this.mesh instanceof Ut?this.mesh.count=t:this.mesh.geometry.setDrawRange(0,t)}refine(t,s,e,i){if(!this.candidates.length)return;let n=!1,o=!1;for(const l of this.candidates){const c=l.bounds,h=this.casts&&s.intersectsBox(c),d=t.intersectsBox(c)&&!i?.hiddenBySlope(e,c)?2:h?1:0;d!==l.mask&&(n=!0),l.mask=d,o||=h}if(this.mesh.castShadow=o,!n)return;const r=this.ordered;r.length=0;let a=0;for(const l of this.candidates)l.mask===2&&(r.push(l),a+=l.ids.length);this.cameraCount=a;for(const l of this.candidates)l.mask===1&&(r.push(l),a+=l.ids.length);this.lightCount=a,this.pack(r),this.cameraCount!==a&&this.limit(this.cameraCount)}update(t,s,e=1){if(s&&!this.guard.changed(t,s,e!==this.previousRange))return;this.previousRange=e;let i=!1;for(const n of this.cells){const o=s?(this.range===1/0||n.box.distanceToPoint(s)<=this.range*e+21)&&this.guard.intersects(n.box):t.intersectsBox(n.box);o!==n.active&&(i=!0),n.active=o}if(i){this.candidates.length=0,this.cameraCount=0;for(const n of this.cells)n.active&&(n.mask=void 0,this.candidates.push(n),this.cameraCount+=n.ids.length);this.lightCount=this.cameraCount,this.mesh.castShadow=this.casts,this.pack(this.candidates)}}}class bi extends et{constructor(){const t=bi.SkyShader,s=new Nt({name:t.name,uniforms:Je.clone(t.uniforms),vertexShader:t.vertexShader,fragmentShader:t.fragmentShader,side:Co,depthWrite:!1});super(new ht(1,1,1),s),this.isSky=!0}}bi.SkyShader={name:"SkyShader",uniforms:{turbidity:{value:2},rayleigh:{value:1},mieCoefficient:{value:.005},mieDirectionalG:{value:.8},sunPosition:{value:new U},up:{value:new U(0,1,0)}},vertexShader:`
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

		}`};const ln={morning:{elevation:16,azimuth:118,turbidity:3.2,rayleigh:1.6,mieCoefficient:.0045,mieDirectionalG:.82,sunColor:16768696,sunIntensity:3.4,hemiSky:8694237,hemiGround:12503251,hemiIntensity:1.47,fogColor:12111848,fogDensity:8e-5,exposure:.86,nightFactor:0,cloudTint:15397628,cloudRim:16766888,cloudOpacity:.72,envIntensity:.18},noon:{elevation:36,azimuth:195,turbidity:1.6,rayleigh:1.85,mieCoefficient:.0018,mieDirectionalG:.8,sunColor:16775403,sunIntensity:3.6,hemiSky:8233682,hemiGround:14082542,hemiIntensity:1.78,fogColor:10076134,fogDensity:46e-6,exposure:.84,nightFactor:0,cloudTint:16054527,cloudRim:16777215,cloudOpacity:.52,envIntensity:.18},sunset:{elevation:7.5,azimuth:286,turbidity:6.4,rayleigh:2.85,mieCoefficient:.008,mieDirectionalG:.88,sunColor:16754268,sunIntensity:3.15,hemiSky:11057378,hemiGround:9866408,hemiIntensity:1.78,fogColor:13936794,fogDensity:52e-6,exposure:.99,nightFactor:.22,cloudTint:7634083,cloudRim:16751181,cloudOpacity:.68,envIntensity:.28},night:{elevation:-8,azimuth:270,turbidity:1.5,rayleigh:.6,mieCoefficient:.002,mieDirectionalG:.7,sunColor:6128841,sunIntensity:.62,hemiSky:1716568,hemiGround:857898,hemiIntensity:.42,fogColor:396312,fogDensity:125e-6,exposure:1.06,nightFactor:1,cloudTint:923950,cloudRim:2835310,cloudOpacity:.3,envIntensity:.1}};function vi(y="#ffffff",t="rgba(255,255,255,0.45)"){const e=document.createElement("canvas");e.width=64,e.height=64;const i=e.getContext("2d"),n=i.createRadialGradient(64/2,64/2,1,64/2,64/2,64/2);n.addColorStop(0,y),n.addColorStop(.35,t),n.addColorStop(1,"rgba(255,255,255,0)"),i.fillStyle=n,i.fillRect(0,0,64,64);const o=new $t(e);return o.needsUpdate=!0,o}class gl{constructor(t,s,e=!1){this.scene=t,this.renderer=s,this.mobilePerf=e,this.pmrem=new qa(s),this.pmrem.compileEquirectangularShader(),this.sky=new bi,this.sky.scale.setScalar(28e3),this.sky.userData.noAO=!0,this.sky.renderOrder=1e3,t.add(this.sky),this.sunLight=new Nn(16751432,2.9),this.sunLight.castShadow=!0;const i=e?2048:4096;this.shadowMapSize=i,this.sunLight.shadow.mapSize.set(i,i);{const n=Math.min(i,s.capabilities.maxTextureSize),o=this.snowDepth=new Zi(n,n);o.compareFunction=_n,o.magFilter=o.minFilter=Qt;const r=new Ie(n,n,{depthTexture:o,minFilter:ps,magFilter:ps});this.sunLight.shadow.map=r}this.sunLight.shadow.camera.near=200,this.sunLight.shadow.camera.far=3200,this.sunLight.shadow.bias=e?-55e-5:-35e-5,this.sunLight.shadow.normalBias=e?.065:.045,this.setShadowFrustum(1400),t.add(this.sunLight),t.add(this.sunLight.target),this.hemiLight=new Ka(6062791,2897492,.68),t.add(this.hemiLight),this.fog=new $a(12100532,84e-6),t.fog=this.fog,this.starField=this.buildStarField(),t.add(this.starField),this.sunsetUniforms={uSunDir:{value:new U(-.9,.08,.25).normalize()},uSunsetStrength:{value:1},uDayStrength:{value:0},uAltFactor:{value:.2}},this.sunsetDome=this.buildSunsetHorizonDome(),this.sunsetDome.userData.noAO=!0,t.add(this.sunsetDome),this.sunGlow=this.buildSunGlow(),this.sunGlow.userData.noAO=!0,t.add(this.sunGlow),this.cloudUniforms={uTime:{value:0},uSunDir:{value:new U(-.9,.08,.25).normalize()},uCloudTint:{value:new wt(5660810)},uCloudRim:{value:new wt(16745784)},uOpacity:{value:.72},uSunsetStrength:{value:1}},this.cloudDome=this.buildCloudDome(),this.cloudDome.userData.noAO=!0,t.add(this.cloudDome),this.peakUniforms={uSunDir:{value:new U(-.9,.08,.25).normalize()},uSunColor:{value:new wt(16748092)},uSunsetStrength:{value:1},uNightFactor:{value:.36},uFogColor:{value:new wt(13210754)},uAirDensity:{value:this.fog.density},uWaterLevelY:{value:-99999},uBaseElev:{value:865},uOuterSunVis:{value:nn()},uOuterSkyVis:{value:nn()},uOuterBounds:{value:new Me(-28e3,-28e3,56e3,56e3)},uOuterLightStrength:{value:1}},this.horizonPeaks=new Mt,t.add(this.horizonPeaks),this.applyPreset("sunset")}sky;sunLight;snowDepth;hemiLight;sunDir=new U;sunColor=new wt(16751432);fog;starField;sunGlow;sunsetDome;sunsetUniforms;cloudDome;cloudUniforms;horizonPeaks;peakUniforms;outerHeights=null;outerGridSize=0;outerWorldSize=0;pmrem;envRT=null;nightFactor=.42;currentPresetMode="sunset";activeWeather=null;geoLatDeg=47.83;geoLonDeg=88.14;geoPeakElevM=1325;lastSolarAzimuthDeg=226.1;lastSolarElevationDeg=6.5;mobilePerf=!1;shadowMapSize=4096;currentShadowExtent=0;tmpShadowTarget=new U;tmpLightRight=new U;tmpLightUp=new U;tmpWorldUp=new U(0,1,0);setGeoContext(t,s,e=88.14){this.geoLatDeg=t,this.geoLonDeg=e,this.geoPeakElevM=s,this.applyPreset(this.currentPresetMode)}computeRealSolarPosition(t){const s=D.clamp(this.geoLatDeg,-66,66),e=s>=0,i=new Date,n=new Date(i.getFullYear(),0,0),o=Math.floor((i.getTime()-n.getTime())/864e5),a=(e?o>=305||o<=80:o>=125&&o<=265)?-23.44*Math.cos(D.degToRad(360/365*(o+10))):e?-21.2:21.5,l=D.degToRad(s),c=D.degToRad(a),h=D.clamp(90-Math.abs(s-a),12,76);if(t==="noon")return{elevDeg:h,azimuthDeg:s>=a?180:0};if(t==="night")return{elevDeg:-8,azimuthDeg:270};const u=t==="sunset"?Math.min(6.5,h*.45):D.clamp(h*.58,9.5,16),d=D.degToRad(u),m=Math.max(1e-4,Math.cos(l)*Math.cos(d)),f=D.clamp((Math.sin(c)-Math.sin(l)*Math.sin(d))/m,-1,1),p=D.radToDeg(Math.acos(f));return this.geoLonDeg,{elevDeg:u,azimuthDeg:t==="sunset"?360-p:p}}buildSunsetHorizonDome(){const t=new Gi(22500,64,32),s=new Nt({uniforms:{...this.sunsetUniforms,uWinter:{value:to()}},vertexShader:`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,fragmentShader:eo+`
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
      `,transparent:!0,depthWrite:!1,side:Co,fog:!1}),e=new et(t,s);return e.renderOrder=-2,e}buildCloudDome(){const t=new Gi(16500,48,24,0,Math.PI*2,0,Math.PI*.48),s=new Nt({uniforms:{...this.cloudUniforms,uCloudNoise:{value:As()}},vertexShader:`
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
      `,transparent:!0,depthWrite:!1,side:Co,fog:!1}),e=new et(t,s);return e.renderOrder=-1,e}horizonVisibility;async loadRealOuterVista(t,s,e,i){const n=t.replace(/\/$/,"");try{const[o,r,a]=await Promise.all([fetch(`${n}/outer_vista_meta.json`).then(w=>w.json()),fetch(`${n}/outer_vista_dem.bin`).then(w=>w.arrayBuffer()),fetch(`${n}/ridge_mesh.bin`).then(w=>w.ok?w.arrayBuffer():null).catch(()=>null)]);for(;this.horizonPeaks.children.length>0;){const w=this.horizonPeaks.children[0];this.horizonPeaks.remove(w),w.geometry?.dispose(),w.material&&w.material.dispose()}const l=o.gridSize,c=new Uint16Array(r),h=o.maxElev-o.minElev,u=o.outerWorldSize*.5,d=o.innerWorldSize*.5,m=new Float32Array(l*l);for(let w=0;w<l*l;w++)m[w]=o.minElev+c[w]/65535*h-o.baseElev;this.outerHeights=m,this.outerGridSize=l,this.outerWorldSize=o.outerWorldSize,this.peakUniforms.uOuterBounds.value.set(-u,-u,o.outerWorldSize,o.outerWorldSize);const f=()=>{const w=new Float32Array(l*l*3),v=[];for(let S=0;S<l;S++){const T=-u+S/(l-1)*o.outerWorldSize;for(let z=0;z<l;z++){const R=-u+z/(l-1)*o.outerWorldSize,L=S*l+z;let A=o.minElev+c[L]/65535*h-o.baseElev;const P=Math.max(Math.abs(R),Math.abs(T));if(P<d+260){const E=1-D.smoothstep(P,d-380,d+260);A-=E*36}const F=Math.hypot(R,T);if(F>u*.88){const E=D.smoothstep(F,u*.88,u*1.15);A-=E*180}w[L*3]=R,w[L*3+1]=A,w[L*3+2]=T}}const b=d-420;for(let S=0;S<l-1;S++){const T=-u+(S+.5)/(l-1)*o.outerWorldSize;for(let z=0;z<l-1;z++){const R=-u+(z+.5)/(l-1)*o.outerWorldSize;if(Math.abs(R)<b&&Math.abs(T)<b)continue;const L=S*l+z,M=L+1,A=(S+1)*l+z,P=A+1;v.push(L,A,M,M,A,P)}}const k=new kt;return k.setAttribute("position",new yt(w,3)),k.setIndex(v),k.computeVertexNormals(),k};let p;try{p=a?fl(a,o):f()}catch(w){console.warn("Using regular horizon DEM",w),p=f()}this.peakUniforms.uBaseElev.value=o.baseElev,this.peakUniforms.uWaterLevelY.value=o.waterLevelElev!==null&&o.waterLevelElev!==void 0?o.waterLevelElev-o.baseElev:-99999;const g=new Nt({uniforms:{...this.peakUniforms,uAlpineSun:Bo,uWinterCover:{value:i},uErosion:{value:e},uRelief:{value:s},uRidgeNoise:{value:As()}},vertexShader:`
          ${Yr}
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
          ${sa}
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
          ${ea(!0)}
          ${oa}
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
        `,fog:!1}),x=new et(p,g);x.receiveShadow=!1,x.castShadow=!1,x.userData.noAO=!0,x.renderOrder=950,x.name="RealOuterVista56km",this.horizonVisibility=void 0,this.horizonPeaks.add(x)}catch(o){console.warn("Outer 56km satellite vista unavailable for",n,o)}}joinTerrain(t){const s=this.horizonPeaks.children[0];if(s){if(ml(s.geometry,t,this.outerWorldSize)&&s.geometry.userData.adaptive){const e=this.mobilePerf?513:1025,i=pl(s.geometry,t,this.outerWorldSize,e);i&&(this.outerHeights=i,this.outerGridSize=e)}this.horizonVisibility=new ce(s,3500)}}update(t,s){this.cloudUniforms.uTime.value=t,s&&(this.sky.position.set(s.x,0,s.z),this.sunsetDome.position.set(s.x,0,s.z),this.cloudDome.position.set(s.x,0,s.z),this.starField.position.set(s.x,0,s.z),this.sunGlow.visible&&(this.sunGlow.position.copy(this.sunDir).multiplyScalar(12e3),this.sunGlow.position.x+=s.x,this.sunGlow.position.z+=s.z))}getOuterHeightFieldSource(){if(!this.outerHeights)return null;const t=this.outerWorldSize*.5;return{heights:this.outerHeights,gridSize:this.outerGridSize,worldSize:this.outerWorldSize,minX:-t,minZ:-t}}setOuterLightTextures(t,s){this.peakUniforms.uOuterSunVis.value=t,this.peakUniforms.uOuterSkyVis.value=s}setOuterLightStrength(t){this.peakUniforms.uOuterLightStrength.value=t}setShadowResolution(t){if(this.shadowMapSize===t)return;this.shadowMapSize=t;const s=this.currentShadowExtent;this.currentShadowExtent=0,s>0&&this.setShadowFrustum(s);const e=this.sunLight.shadow;e.mapSize.set(t,t),e.map?.setSize(t,t)}setShadowFrustum(t){const s=t<=250?1050:200,e=t<=250?1950:3200,i=this.sunLight.shadow.camera;if(Math.abs(t-this.currentShadowExtent)<.001&&Math.abs(i.near-s)<1&&Math.abs(i.far-e)<1)return;this.currentShadowExtent=t;const n=t*2/this.shadowMapSize;this.sunLight.shadow.bias=-D.clamp(n*.68,.014,1.28)/(e-s),this.sunLight.shadow.normalBias=D.clamp(n*.88,.016,.69),i.left=-t,i.right=t,i.top=t,i.bottom=-t,i.near=s,i.far=e,i.updateProjectionMatrix()}focusShadowOn(t,s,e=!1){if(this.setShadowFrustum(s),this.tmpShadowTarget.copy(t),e||this.mobilePerf||s<=250){const i=s*2/this.shadowMapSize;this.tmpLightRight.crossVectors(this.tmpWorldUp,this.sunDir),this.tmpLightRight.lengthSq()<1e-5?this.tmpLightRight.set(1,0,0):this.tmpLightRight.normalize(),this.tmpLightUp.crossVectors(this.sunDir,this.tmpLightRight).normalize();const n=Math.round(this.tmpShadowTarget.dot(this.tmpLightRight)/i)*i,o=Math.round(this.tmpShadowTarget.dot(this.tmpLightUp)/i)*i,r=this.tmpShadowTarget.dot(this.sunDir);this.tmpShadowTarget.set(0,0,0).addScaledVector(this.tmpLightRight,n).addScaledVector(this.tmpLightUp,o).addScaledVector(this.sunDir,r)}this.sunLight.target.position.copy(this.tmpShadowTarget),this.sunLight.position.copy(this.tmpShadowTarget).addScaledVector(this.sunDir,1500),this.sunLight.target.updateMatrixWorld()}buildStarField(){const s=new Float32Array(6e3),e=new Float32Array(2e3*3);for(let r=0;r<2e3;r++){const a=Math.random()*Math.PI*2,l=Math.acos(.06+Math.random()*.94),c=14e3;s[r*3]=c*Math.sin(l)*Math.cos(a),s[r*3+1]=c*Math.cos(l),s[r*3+2]=c*Math.sin(l)*Math.sin(a);const h=.78+Math.random()*.22;e[r*3]=h,e[r*3+1]=h,e[r*3+2]=Math.min(1,h+.14)}const i=new kt;i.setAttribute("position",new yt(s,3)),i.setAttribute("color",new yt(e,3));const n=vi("#ffffff","rgba(200,225,255,0.4)"),o=new js({size:62,map:n,vertexColors:!0,transparent:!0,opacity:0,fog:!1,depthWrite:!1,blending:Vs});return new Ps(i,o)}buildSunGlow(){const s=document.createElement("canvas");s.width=256,s.height=256;const e=s.getContext("2d"),i=e.createRadialGradient(256/2,256/2,2,256/2,256/2,256/2);i.addColorStop(0,"rgba(255, 250, 230, 1.0)"),i.addColorStop(.12,"rgba(255, 210, 135, 0.8)"),i.addColorStop(.38,"rgba(255, 135, 55, 0.22)"),i.addColorStop(1,"rgba(255, 100, 30, 0.0)"),e.fillStyle=i,e.fillRect(0,0,256,256);const n=new $t(s),o=new Qa({map:n,blending:Vs,transparent:!0,depthWrite:!1,fog:!1}),r=new Ja(o);return r.scale.set(2200,2200,1),r}applyPreset(t){this.currentPresetMode=t;const s=ln[t];this.nightFactor=s.nightFactor,this.sunColor.setHex(s.sunColor);const e=this.sky.material.uniforms,i=D.clamp((this.geoPeakElevM-1200)/2300,0,1);e.turbidity.value=Math.max(1.2,s.turbidity*(1-.24*i)),e.rayleigh.value=s.rayleigh*(1+.14*i),e.mieCoefficient.value=s.mieCoefficient*(1-.2*i),e.mieDirectionalG.value=s.mieDirectionalG;const n=this.computeRealSolarPosition(t),o=n.elevDeg,r=n.azimuthDeg;this.lastSolarElevationDeg=o,this.lastSolarAzimuthDeg=r;const a=D.degToRad(Math.max(-10,o)),l=D.degToRad(r),c=Math.cos(a),h=new U(Math.sin(l)*c,Math.sin(a),-Math.cos(l)*c).normalize();if(e.sunPosition.value.copy(h),t==="night")this.sunDir.set(-.55,.62,-.55).normalize(),this.sky.visible=!1,this.scene.background=new wt(396312),this.starField.material.opacity=.92,this.sunGlow.visible=!1;else{this.sunDir.copy(h),this.sky.visible=!0,this.scene.background=null,this.starField.material.opacity=t==="sunset"?.22:0,this.sunGlow.visible=!0,this.sunGlow.position.copy(h).multiplyScalar(12e3);const f=t==="sunset"?1950:1800;this.sunGlow.scale.set(f,f,1);const p=this.sunGlow.material;p.color.setHex(t==="sunset"?16749124:16777215),p.opacity=t==="sunset"?.42:.76}const u=t==="sunset"?1:t==="morning"?.3:0,d=t==="noon"?.95:t==="morning"?.88:0;this.sunsetUniforms.uSunDir.value.copy(this.sunDir),this.sunsetUniforms.uSunsetStrength.value=u,this.sunsetUniforms.uDayStrength.value=d,this.sunsetUniforms.uAltFactor.value=i,this.sunsetDome.visible=u>.01||d>.01,this.cloudUniforms.uSunDir.value.copy(this.sunDir),this.cloudUniforms.uCloudTint.value.setHex(s.cloudTint),this.cloudUniforms.uCloudRim.value.setHex(s.cloudRim),this.cloudUniforms.uOpacity.value=s.cloudOpacity,this.cloudUniforms.uSunsetStrength.value=u,this.peakUniforms.uSunDir.value.copy(this.sunDir),Bo.value.set(this.sunDir.x,this.sunDir.y,this.sunDir.z,u),this.peakUniforms.uSunColor.value.setHex(s.sunColor),this.peakUniforms.uSunsetStrength.value=u,this.peakUniforms.uNightFactor.value=s.nightFactor,this.peakUniforms.uFogColor.value.setHex(s.fogColor),this.sunLight.color.setHex(s.sunColor),this.sunLight.intensity=s.sunIntensity,this.hemiLight.color.setHex(s.hemiSky),this.hemiLight.groundColor.setHex(s.hemiGround),this.hemiLight.intensity=s.hemiIntensity,this.fog.color.setHex(s.fogColor),this.peakUniforms.uAirDensity.value=this.fog.density=s.fogDensity,this.renderer.toneMappingExposure=s.exposure,this.envRT&&(this.envRT.dispose(),this.envRT=null);const m=new Mi;if(t==="night")m.background=new wt(858160);else{const f=new bi;f.scale.setScalar(100),Object.keys(e).forEach(p=>{f.material.uniforms[p].value=e[p].value}),m.add(f)}this.envRT=this.pmrem.fromScene(m,.04),this.scene.environment=this.envRT.texture,this.scene.environmentIntensity=s.envIntensity,ul(this.envRT.texture),this.activeWeather&&this.applyWeather(this.activeWeather)}applyWeather(t){this.activeWeather=t;const s=ln[this.currentPresetMode];let e=1,i=1,n=s.cloudOpacity;t.condition==="clear"?(e=.85,i=1.04,n=Math.min(s.cloudOpacity,.42)):t.condition==="light_snow"?(e=1.38,i=.88,n=Math.max(s.cloudOpacity,.78)):t.condition==="heavy_snow"?(e=2.35,i=.64,n=.96):t.condition==="windy"&&(e=1.55,i=.9,n=Math.max(s.cloudOpacity,.72));const o=.82+(t.humidityPct??52)/100*.36,r=1-D.clamp((this.geoPeakElevM-1300)/3500,0,.28),a=this.currentPresetMode==="sunset";this.peakUniforms.uAirDensity.value=this.fog.density=s.fogDensity*(a?Math.min(e,1.28):e)*o*r,this.sunLight.intensity=s.sunIntensity*(a?Math.max(i,.86):i),this.cloudUniforms.uOpacity.value=this.currentPresetMode==="night"?n*.48:a?Math.min(n,.68):n,a&&(this.sunsetUniforms.uSunsetStrength.value=t.condition==="heavy_snow"?.58:.96)}dispose(){this.sunLight.shadow.dispose(),this.pmrem.dispose(),this.envRT&&this.envRT.dispose()}}function vl(y){const{position:t}=y.attributes;let s=0;for(let e=1;e<t.count;e++)t.getY(e)>t.getY(s)&&(s=e);return[t,...y.morphAttributes.position].map(e=>new U().fromBufferAttribute(e,s))}class xl{transform;crown=new U;set(t,s,e,i,n){this.transform=t,this.crown.copy(s[0]);for(let o=0;o<5;o++)this.crown.addScaledVector(s[o+1],e[5*n+o]);this.crown.addScaledVector(s[6],i[n*2]).addScaledVector(s[7],i[n*2+1])}}class wl{previous;pose=new vt;crown=new U;delta=new U;project(t,s,e,i,n,o){const r=t?.transform;if(!r||!t||r.elements[5]<.61)return this.previous=void 0,!1;const a=r===this.previous&&this.delta.setFromMatrixPosition(r).distanceToSquared(o.setFromMatrixPosition(this.pose))<5.76&&t.crown.distanceToSquared(this.crown)<.25;return a&&(i.copy(r).invert().multiply(s),n.multiplyMatrices(e,this.pose),o.subVectors(this.crown,t.crown)),this.pose.copy(r),this.previous=r,this.crown.copy(t.crown),a}}const Ai=["Hips","Spine1","Spine2","Head","LeftArm","RightArm","LeftForeArm","RightForeArm","LeftHand","RightHand","LeftLeg","RightLeg","LeftFoot","RightFoot"];class Ws{static count=Ai.length;last;valid=0;projected=new Float32Array(Ai.length*2);clip=new Me;project(t,s,e,i,n,o,r){const a=t===this.last?this.valid:0;if(this.valid=0,this.last=t??void 0,!t||!s||!n)return!1;let l=!1;for(let c=0;c<Ai.length;c++){const h=Ai[c],u=t.bones[h],d=c*4,m=c*2;if(o[d+3]=0,!u)continue;const f=u.matrixWorld.elements,p=this.clip.set(f[12],f[13]+(h==="Head"?.106:0),f[14],1);if(o[d]=p.x-s.x,o[d+1]=p.y-s.y,o[d+2]=p.z-s.z,p.applyMatrix4(e),p.w<.24||p.w>18)continue;this.valid|=1<<c;const g=p.x*.5/p.w,x=p.y*.5/p.w,w=this.projected[m]-g,v=this.projected[m+1]-x;this.projected[m]=g,this.projected[m+1]=x,!(!(a&1<<c)||w*w+v*v>.0324)&&(o[d+3]=1,r[m]=w,r[m+1]=v,l||=n*n*((w*i.x)**2+(v*i.y)**2)>.16)}return l}}const xi={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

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


		}`};class Ks{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}}const yl=new qi(-1,1,1,-1,0,1);class bl extends kt{constructor(){super(),this.setAttribute("position",new mt([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new mt([0,2,0,0,2,0],2))}}const Ml=new bl;class io{constructor(t){this._mesh=new et(Ml,t)}dispose(){this._mesh.geometry.dispose()}render(t){t.render(this._mesh,yl)}get material(){return this._mesh.material}set material(t){this._mesh.material=t}}class na extends Ks{constructor(t,s){super(),this.textureID=s!==void 0?s:"tDiffuse",t instanceof Nt?(this.uniforms=t.uniforms,this.material=t):t&&(this.uniforms=Je.clone(t.uniforms),this.material=new Nt({name:t.name!==void 0?t.name:"unspecified",defines:Object.assign({},t.defines),uniforms:this.uniforms,vertexShader:t.vertexShader,fragmentShader:t.fragmentShader})),this.fsQuad=new io(this.material)}render(t,s,e){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=e.texture),this.fsQuad.material=this.material,this.renderToScreen?(t.setRenderTarget(null),this.fsQuad.render(t)):(t.setRenderTarget(s),this.clear&&t.clear(t.autoClearColor,t.autoClearDepth,t.autoClearStencil),this.fsQuad.render(t))}dispose(){this.material.dispose(),this.fsQuad.dispose()}}class cn extends Ks{constructor(t,s){super(),this.scene=t,this.camera=s,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(t,s,e){const i=t.getContext(),n=t.state;n.buffers.color.setMask(!1),n.buffers.depth.setMask(!1),n.buffers.color.setLocked(!0),n.buffers.depth.setLocked(!0);let o,r;this.inverse?(o=0,r=1):(o=1,r=0),n.buffers.stencil.setTest(!0),n.buffers.stencil.setOp(i.REPLACE,i.REPLACE,i.REPLACE),n.buffers.stencil.setFunc(i.ALWAYS,o,4294967295),n.buffers.stencil.setClear(r),n.buffers.stencil.setLocked(!0),t.setRenderTarget(e),this.clear&&t.clear(),t.render(this.scene,this.camera),t.setRenderTarget(s),this.clear&&t.clear(),t.render(this.scene,this.camera),n.buffers.color.setLocked(!1),n.buffers.depth.setLocked(!1),n.buffers.color.setMask(!0),n.buffers.depth.setMask(!0),n.buffers.stencil.setLocked(!1),n.buffers.stencil.setFunc(i.EQUAL,1,4294967295),n.buffers.stencil.setOp(i.KEEP,i.KEEP,i.KEEP),n.buffers.stencil.setLocked(!0)}}class Sl extends Ks{constructor(){super(),this.needsSwap=!1}render(t){t.state.buffers.stencil.setLocked(!1),t.state.buffers.stencil.setTest(!1)}}class kl{constructor(t,s){if(this.renderer=t,this._pixelRatio=t.getPixelRatio(),s===void 0){const e=t.getSize(new Dt);this._width=e.width,this._height=e.height,s=new Ie(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:es}),s.texture.name="EffectComposer.rt1"}else this._width=s.width,this._height=s.height;this.renderTarget1=s,this.renderTarget2=s.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new na(xi),this.copyPass.material.blending=Oe,this.clock=new Un}swapBuffers(){const t=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=t}addPass(t){this.passes.push(t),t.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(t,s){this.passes.splice(s,0,t),t.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(t){const s=this.passes.indexOf(t);s!==-1&&this.passes.splice(s,1)}isLastEnabledPass(t){for(let s=t+1;s<this.passes.length;s++)if(this.passes[s].enabled)return!1;return!0}render(t){t===void 0&&(t=this.clock.getDelta());const s=this.renderer.getRenderTarget();let e=!1;for(let i=0,n=this.passes.length;i<n;i++){const o=this.passes[i];if(o.enabled!==!1){if(o.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(i),o.render(this.renderer,this.writeBuffer,this.readBuffer,t,e),o.needsSwap){if(e){const r=this.renderer.getContext(),a=this.renderer.state.buffers.stencil;a.setFunc(r.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,t),a.setFunc(r.EQUAL,1,4294967295)}this.swapBuffers()}cn!==void 0&&(o instanceof cn?e=!0:o instanceof Sl&&(e=!1))}}this.renderer.setRenderTarget(s)}reset(t){if(t===void 0){const s=this.renderer.getSize(new Dt);this._pixelRatio=this.renderer.getPixelRatio(),this._width=s.width,this._height=s.height,t=this.renderTarget1.clone(),t.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=t,this.renderTarget2=t.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(t,s){this._width=t,this._height=s;const e=this._width*this._pixelRatio,i=this._height*this._pixelRatio;this.renderTarget1.setSize(e,i),this.renderTarget2.setSize(e,i);for(let n=0;n<this.passes.length;n++)this.passes[n].setSize(e,i)}setPixelRatio(t){this._pixelRatio=t,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}}class Tl extends Ks{constructor(t,s,e=null,i=null,n=null){super(),this.scene=t,this.camera=s,this.overrideMaterial=e,this.clearColor=i,this.clearAlpha=n,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this._oldClearColor=new wt}render(t,s,e){const i=t.autoClear;t.autoClear=!1;let n,o;this.overrideMaterial!==null&&(o=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(t.getClearColor(this._oldClearColor),t.setClearColor(this.clearColor,t.getClearAlpha())),this.clearAlpha!==null&&(n=t.getClearAlpha(),t.setClearAlpha(this.clearAlpha)),this.clearDepth==!0&&t.clearDepth(),t.setRenderTarget(this.renderToScreen?null:e),this.clear===!0&&t.clear(t.autoClearColor,t.autoClearDepth,t.autoClearStencil),t.render(this.scene,this.camera),this.clearColor!==null&&t.setClearColor(this._oldClearColor),this.clearAlpha!==null&&t.setClearAlpha(n),this.overrideMaterial!==null&&(this.scene.overrideMaterial=o),t.autoClear=i}}const Pl={uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new wt(0)},defaultOpacity:{value:0}},vertexShader:`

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

		}`};class Zs extends Ks{constructor(t,s,e,i){super(),this.strength=s!==void 0?s:1,this.radius=e,this.threshold=i,this.resolution=t!==void 0?new Dt(t.x,t.y):new Dt(256,256),this.clearColor=new wt(0,0,0),this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let n=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);this.renderTargetBright=new Ie(n,o,{type:es}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let h=0;h<this.nMips;h++){const u=new Ie(n,o,{type:es});u.texture.name="UnrealBloomPass.h"+h,u.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(u);const d=new Ie(n,o,{type:es});d.texture.name="UnrealBloomPass.v"+h,d.texture.generateMipmaps=!1,this.renderTargetsVertical.push(d),n=Math.round(n/2),o=Math.round(o/2)}const r=Pl;this.highPassUniforms=Je.clone(r.uniforms),this.highPassUniforms.luminosityThreshold.value=i,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new Nt({uniforms:this.highPassUniforms,vertexShader:r.vertexShader,fragmentShader:r.fragmentShader}),this.separableBlurMaterials=[];const a=[3,5,7,9,11];n=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);for(let h=0;h<this.nMips;h++)this.separableBlurMaterials.push(this.getSeparableBlurMaterial(a[h])),this.separableBlurMaterials[h].uniforms.invSize.value=new Dt(1/n,1/o),n=Math.round(n/2),o=Math.round(o/2);this.compositeMaterial=this.getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=s,this.compositeMaterial.uniforms.bloomRadius.value=.1;const l=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=l,this.bloomTintColors=[new U(1,1,1),new U(1,1,1),new U(1,1,1),new U(1,1,1),new U(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors;const c=xi;this.copyUniforms=Je.clone(c.uniforms),this.blendMaterial=new Nt({uniforms:this.copyUniforms,vertexShader:c.vertexShader,fragmentShader:c.fragmentShader,blending:Vs,depthTest:!1,depthWrite:!1,transparent:!0}),this.enabled=!0,this.needsSwap=!1,this._oldClearColor=new wt,this.oldClearAlpha=1,this.basic=new te,this.fsQuad=new io(null)}dispose(){for(let t=0;t<this.renderTargetsHorizontal.length;t++)this.renderTargetsHorizontal[t].dispose();for(let t=0;t<this.renderTargetsVertical.length;t++)this.renderTargetsVertical[t].dispose();this.renderTargetBright.dispose();for(let t=0;t<this.separableBlurMaterials.length;t++)this.separableBlurMaterials[t].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this.basic.dispose(),this.fsQuad.dispose()}setSize(t,s){let e=Math.round(t/2),i=Math.round(s/2);this.renderTargetBright.setSize(e,i);for(let n=0;n<this.nMips;n++)this.renderTargetsHorizontal[n].setSize(e,i),this.renderTargetsVertical[n].setSize(e,i),this.separableBlurMaterials[n].uniforms.invSize.value=new Dt(1/e,1/i),e=Math.round(e/2),i=Math.round(i/2)}render(t,s,e,i,n){t.getClearColor(this._oldClearColor),this.oldClearAlpha=t.getClearAlpha();const o=t.autoClear;t.autoClear=!1,t.setClearColor(this.clearColor,0),n&&t.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this.fsQuad.material=this.basic,this.basic.map=e.texture,t.setRenderTarget(null),t.clear(),this.fsQuad.render(t)),this.highPassUniforms.tDiffuse.value=e.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this.fsQuad.material=this.materialHighPassFilter,t.setRenderTarget(this.renderTargetBright),t.clear(),this.fsQuad.render(t);let r=this.renderTargetBright;for(let a=0;a<this.nMips;a++)this.fsQuad.material=this.separableBlurMaterials[a],this.separableBlurMaterials[a].uniforms.colorTexture.value=r.texture,this.separableBlurMaterials[a].uniforms.direction.value=Zs.BlurDirectionX,t.setRenderTarget(this.renderTargetsHorizontal[a]),t.clear(),this.fsQuad.render(t),this.separableBlurMaterials[a].uniforms.colorTexture.value=this.renderTargetsHorizontal[a].texture,this.separableBlurMaterials[a].uniforms.direction.value=Zs.BlurDirectionY,t.setRenderTarget(this.renderTargetsVertical[a]),t.clear(),this.fsQuad.render(t),r=this.renderTargetsVertical[a];this.fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,t.setRenderTarget(this.renderTargetsHorizontal[0]),t.clear(),this.fsQuad.render(t),this.fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,n&&t.state.buffers.stencil.setTest(!0),this.renderToScreen?(t.setRenderTarget(null),this.fsQuad.render(t)):(t.setRenderTarget(e),this.fsQuad.render(t)),t.setClearColor(this._oldClearColor,this.oldClearAlpha),t.autoClear=o}getSeparableBlurMaterial(t){const s=[];for(let e=0;e<t;e++)s.push(.39894*Math.exp(-.5*e*e/(t*t))/t);return new Nt({defines:{KERNEL_RADIUS:t},uniforms:{colorTexture:{value:null},invSize:{value:new Dt(.5,.5)},direction:{value:new Dt(.5,.5)},gaussianCoefficients:{value:s}},vertexShader:`varying vec2 vUv;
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
				}`})}getCompositeMaterial(t){return new Nt({defines:{NUM_MIPS:t},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`varying vec2 vUv;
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
				}`})}}Zs.BlurDirectionX=new Dt(1,0);Zs.BlurDirectionY=new Dt(0,1);const Ci={defines:{PERSPECTIVE_CAMERA:1,SAMPLES:16,NORMAL_VECTOR_TYPE:1,DEPTH_SWIZZLING:"x",SCREEN_SPACE_RADIUS:0,SCREEN_SPACE_RADIUS_SCALE:100,SCENE_CLIP_BOX:0},uniforms:{tNormal:{value:null},tDepth:{value:null},tNoise:{value:null},resolution:{value:new Dt},cameraNear:{value:null},cameraFar:{value:null},cameraProjectionMatrix:{value:new vt},cameraProjectionMatrixInverse:{value:new vt},cameraWorldMatrix:{value:new vt},radius:{value:.25},distanceExponent:{value:1},thickness:{value:1},distanceFallOff:{value:1},scale:{value:1},sceneBoxMin:{value:new U(-1,-1,-1)},sceneBoxMax:{value:new U(1,1,1)}},vertexShader:`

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
		}`},Ri={defines:{PERSPECTIVE_CAMERA:1},uniforms:{tDepth:{value:null},cameraNear:{value:null},cameraFar:{value:null}},vertexShader:`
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

		}`},mo={uniforms:{tDiffuse:{value:null},intensity:{value:1}},vertexShader:`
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
		}`};function zl(y=5){const t=Math.floor(y)%2===0?Math.floor(y)+1:Math.floor(y),s=Al(t),e=s.length,i=new Uint8Array(e*4);for(let o=0;o<e;++o){const r=s[o],a=2*Math.PI*r/e,l=new U(Math.cos(a),Math.sin(a),0).normalize();i[o*4]=(l.x*.5+.5)*255,i[o*4+1]=(l.y*.5+.5)*255,i[o*4+2]=127,i[o*4+3]=255}const n=new he(i,t,t);return n.wrapS=Bt,n.wrapT=Bt,n.needsUpdate=!0,n}function Al(y){const t=Math.floor(y)%2===0?Math.floor(y)+1:Math.floor(y),s=t*t,e=Array(s).fill(0);let i=Math.floor(t/2),n=t-1;for(let o=1;o<=s;){if(i===-1&&n===t?(n=t-2,i=0):(n===t&&(n=0),i<0&&(i=t-1)),e[i*t+n]!==0){n-=2,i++;continue}else e[i*t+n]=o++;n++,i--}return e}const Di={defines:{SAMPLES:16,SAMPLE_VECTORS:aa(16,2,1),NORMAL_VECTOR_TYPE:1,DEPTH_VALUE_SOURCE:0},uniforms:{tDiffuse:{value:null},tNormal:{value:null},tDepth:{value:null},tNoise:{value:null},resolution:{value:new Dt},cameraProjectionMatrixInverse:{value:new vt},lumaPhi:{value:5},depthPhi:{value:5},normalPhi:{value:5},radius:{value:4},index:{value:0}},vertexShader:`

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
		}`};function aa(y,t,s){const e=Cl(y,t,s);let i="vec3[SAMPLES](";for(let n=0;n<y;n++){const o=e[n];i+=`vec3(${o.x}, ${o.y}, ${o.z})${n<y-1?",":")"}`}return i}function Cl(y,t,s){const e=[];for(let i=0;i<y;i++){const n=2*Math.PI*t*i/y,o=Math.pow(i/(y-1),s);e.push(new U(Math.cos(n),Math.sin(n),o))}return e}class Rl{constructor(t=Math){this.grad3=[[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]],this.grad4=[[0,1,1,1],[0,1,1,-1],[0,1,-1,1],[0,1,-1,-1],[0,-1,1,1],[0,-1,1,-1],[0,-1,-1,1],[0,-1,-1,-1],[1,0,1,1],[1,0,1,-1],[1,0,-1,1],[1,0,-1,-1],[-1,0,1,1],[-1,0,1,-1],[-1,0,-1,1],[-1,0,-1,-1],[1,1,0,1],[1,1,0,-1],[1,-1,0,1],[1,-1,0,-1],[-1,1,0,1],[-1,1,0,-1],[-1,-1,0,1],[-1,-1,0,-1],[1,1,1,0],[1,1,-1,0],[1,-1,1,0],[1,-1,-1,0],[-1,1,1,0],[-1,1,-1,0],[-1,-1,1,0],[-1,-1,-1,0]],this.p=[];for(let s=0;s<256;s++)this.p[s]=Math.floor(t.random()*256);this.perm=[];for(let s=0;s<512;s++)this.perm[s]=this.p[s&255];this.simplex=[[0,1,2,3],[0,1,3,2],[0,0,0,0],[0,2,3,1],[0,0,0,0],[0,0,0,0],[0,0,0,0],[1,2,3,0],[0,2,1,3],[0,0,0,0],[0,3,1,2],[0,3,2,1],[0,0,0,0],[0,0,0,0],[0,0,0,0],[1,3,2,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[1,2,0,3],[0,0,0,0],[1,3,0,2],[0,0,0,0],[0,0,0,0],[0,0,0,0],[2,3,0,1],[2,3,1,0],[1,0,2,3],[1,0,3,2],[0,0,0,0],[0,0,0,0],[0,0,0,0],[2,0,3,1],[0,0,0,0],[2,1,3,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[2,0,1,3],[0,0,0,0],[0,0,0,0],[0,0,0,0],[3,0,1,2],[3,0,2,1],[0,0,0,0],[3,1,2,0],[2,1,0,3],[0,0,0,0],[0,0,0,0],[0,0,0,0],[3,1,0,2],[0,0,0,0],[3,2,0,1],[3,2,1,0]]}dot(t,s,e){return t[0]*s+t[1]*e}dot3(t,s,e,i){return t[0]*s+t[1]*e+t[2]*i}dot4(t,s,e,i,n){return t[0]*s+t[1]*e+t[2]*i+t[3]*n}noise(t,s){let e,i,n;const o=.5*(Math.sqrt(3)-1),r=(t+s)*o,a=Math.floor(t+r),l=Math.floor(s+r),c=(3-Math.sqrt(3))/6,h=(a+l)*c,u=a-h,d=l-h,m=t-u,f=s-d;let p,g;m>f?(p=1,g=0):(p=0,g=1);const x=m-p+c,w=f-g+c,v=m-1+2*c,b=f-1+2*c,k=a&255,S=l&255,T=this.perm[k+this.perm[S]]%12,z=this.perm[k+p+this.perm[S+g]]%12,R=this.perm[k+1+this.perm[S+1]]%12;let L=.5-m*m-f*f;L<0?e=0:(L*=L,e=L*L*this.dot(this.grad3[T],m,f));let M=.5-x*x-w*w;M<0?i=0:(M*=M,i=M*M*this.dot(this.grad3[z],x,w));let A=.5-v*v-b*b;return A<0?n=0:(A*=A,n=A*A*this.dot(this.grad3[R],v,b)),70*(e+i+n)}noise3d(t,s,e){let i,n,o,r;const l=(t+s+e)*.3333333333333333,c=Math.floor(t+l),h=Math.floor(s+l),u=Math.floor(e+l),d=1/6,m=(c+h+u)*d,f=c-m,p=h-m,g=u-m,x=t-f,w=s-p,v=e-g;let b,k,S,T,z,R;x>=w?w>=v?(b=1,k=0,S=0,T=1,z=1,R=0):x>=v?(b=1,k=0,S=0,T=1,z=0,R=1):(b=0,k=0,S=1,T=1,z=0,R=1):w<v?(b=0,k=0,S=1,T=0,z=1,R=1):x<v?(b=0,k=1,S=0,T=0,z=1,R=1):(b=0,k=1,S=0,T=1,z=1,R=0);const L=x-b+d,M=w-k+d,A=v-S+d,P=x-T+2*d,F=w-z+2*d,E=v-R+2*d,I=x-1+3*d,C=w-1+3*d,B=v-1+3*d,N=c&255,H=h&255,V=u&255,O=this.perm[N+this.perm[H+this.perm[V]]]%12,_=this.perm[N+b+this.perm[H+k+this.perm[V+S]]]%12,Z=this.perm[N+T+this.perm[H+z+this.perm[V+R]]]%12,X=this.perm[N+1+this.perm[H+1+this.perm[V+1]]]%12;let J=.6-x*x-w*w-v*v;J<0?i=0:(J*=J,i=J*J*this.dot3(this.grad3[O],x,w,v));let Q=.6-L*L-M*M-A*A;Q<0?n=0:(Q*=Q,n=Q*Q*this.dot3(this.grad3[_],L,M,A));let q=.6-P*P-F*F-E*E;q<0?o=0:(q*=q,o=q*q*this.dot3(this.grad3[Z],P,F,E));let G=.6-I*I-C*C-B*B;return G<0?r=0:(G*=G,r=G*G*this.dot3(this.grad3[X],I,C,B)),32*(i+n+o+r)}noise4d(t,s,e,i){const n=this.grad4,o=this.simplex,r=this.perm,a=(Math.sqrt(5)-1)/4,l=(5-Math.sqrt(5))/20;let c,h,u,d,m;const f=(t+s+e+i)*a,p=Math.floor(t+f),g=Math.floor(s+f),x=Math.floor(e+f),w=Math.floor(i+f),v=(p+g+x+w)*l,b=p-v,k=g-v,S=x-v,T=w-v,z=t-b,R=s-k,L=e-S,M=i-T,A=z>R?32:0,P=z>L?16:0,F=R>L?8:0,E=z>M?4:0,I=R>M?2:0,C=L>M?1:0,B=A+P+F+E+I+C,N=o[B][0]>=3?1:0,H=o[B][1]>=3?1:0,V=o[B][2]>=3?1:0,O=o[B][3]>=3?1:0,_=o[B][0]>=2?1:0,Z=o[B][1]>=2?1:0,X=o[B][2]>=2?1:0,J=o[B][3]>=2?1:0,Q=o[B][0]>=1?1:0,q=o[B][1]>=1?1:0,G=o[B][2]>=1?1:0,W=o[B][3]>=1?1:0,j=z-N+l,K=R-H+l,$=L-V+l,Y=M-O+l,tt=z-_+2*l,st=R-Z+2*l,it=L-X+2*l,at=M-J+2*l,nt=z-Q+3*l,ot=R-q+3*l,rt=L-G+3*l,ut=M-W+3*l,lt=z-1+4*l,ft=R-1+4*l,dt=L-1+4*l,pt=M-1+4*l,Pt=p&255,bt=g&255,gt=x&255,St=w&255,Xt=r[Pt+r[bt+r[gt+r[St]]]]%32,Jt=r[Pt+N+r[bt+H+r[gt+V+r[St+O]]]]%32,ue=r[Pt+_+r[bt+Z+r[gt+X+r[St+J]]]]%32,se=r[Pt+Q+r[bt+q+r[gt+G+r[St+W]]]]%32,oe=r[Pt+1+r[bt+1+r[gt+1+r[St+1]]]]%32;let xe=.6-z*z-R*R-L*L-M*M;xe<0?c=0:(xe*=xe,c=xe*xe*this.dot4(n[Xt],z,R,L,M));let Re=.6-j*j-K*K-$*$-Y*Y;Re<0?h=0:(Re*=Re,h=Re*Re*this.dot4(n[Jt],j,K,$,Y));let ne=.6-tt*tt-st*st-it*it-at*at;ne<0?u=0:(ne*=ne,u=ne*ne*this.dot4(n[ue],tt,st,it,at));let Yt=.6-nt*nt-ot*ot-rt*rt-ut*ut;Yt<0?d=0:(Yt*=Yt,d=Yt*Yt*this.dot4(n[se],nt,ot,rt,ut));let ae=.6-lt*lt-ft*ft-dt*dt-pt*pt;return ae<0?m=0:(ae*=ae,m=ae*ae*this.dot4(n[oe],lt,ft,dt,pt)),27*(c+h+u+d+m)}}class ye extends Ks{constructor(t,s,e,i,n,o,r){super(),this.width=e!==void 0?e:512,this.height=i!==void 0?i:512,this.clear=!0,this.camera=s,this.scene=t,this.output=0,this._renderGBuffer=!0,this._visibilityCache=new Map,this.blendIntensity=1,this.pdRings=2,this.pdRadiusExponent=2,this.pdSamples=16,this.gtaoNoiseTexture=zl(),this.pdNoiseTexture=this.generateNoise(),this.gtaoRenderTarget=new Ie(this.width,this.height,{type:es}),this.pdRenderTarget=this.gtaoRenderTarget.clone(),this.gtaoMaterial=new Nt({defines:Object.assign({},Ci.defines),uniforms:Je.clone(Ci.uniforms),vertexShader:Ci.vertexShader,fragmentShader:Ci.fragmentShader,blending:Oe,depthTest:!1,depthWrite:!1}),this.gtaoMaterial.defines.PERSPECTIVE_CAMERA=this.camera.isPerspectiveCamera?1:0,this.gtaoMaterial.uniforms.tNoise.value=this.gtaoNoiseTexture,this.gtaoMaterial.uniforms.resolution.value.set(this.width,this.height),this.gtaoMaterial.uniforms.cameraNear.value=this.camera.near,this.gtaoMaterial.uniforms.cameraFar.value=this.camera.far,this.normalMaterial=new tr,this.normalMaterial.blending=Oe,this.pdMaterial=new Nt({defines:Object.assign({},Di.defines),uniforms:Je.clone(Di.uniforms),vertexShader:Di.vertexShader,fragmentShader:Di.fragmentShader,depthTest:!1,depthWrite:!1}),this.pdMaterial.uniforms.tDiffuse.value=this.gtaoRenderTarget.texture,this.pdMaterial.uniforms.tNoise.value=this.pdNoiseTexture,this.pdMaterial.uniforms.resolution.value.set(this.width,this.height),this.pdMaterial.uniforms.lumaPhi.value=10,this.pdMaterial.uniforms.depthPhi.value=2,this.pdMaterial.uniforms.normalPhi.value=3,this.pdMaterial.uniforms.radius.value=8,this.depthRenderMaterial=new Nt({defines:Object.assign({},Ri.defines),uniforms:Je.clone(Ri.uniforms),vertexShader:Ri.vertexShader,fragmentShader:Ri.fragmentShader,blending:Oe}),this.depthRenderMaterial.uniforms.cameraNear.value=this.camera.near,this.depthRenderMaterial.uniforms.cameraFar.value=this.camera.far,this.copyMaterial=new Nt({uniforms:Je.clone(xi.uniforms),vertexShader:xi.vertexShader,fragmentShader:xi.fragmentShader,transparent:!0,depthTest:!1,depthWrite:!1,blendSrc:Ro,blendDst:di,blendEquation:Ti,blendSrcAlpha:Qo,blendDstAlpha:di,blendEquationAlpha:Ti}),this.blendMaterial=new Nt({uniforms:Je.clone(mo.uniforms),vertexShader:mo.vertexShader,fragmentShader:mo.fragmentShader,transparent:!0,depthTest:!1,depthWrite:!1,blending:On,blendSrc:Ro,blendDst:di,blendEquation:Ti,blendSrcAlpha:Qo,blendDstAlpha:di,blendEquationAlpha:Ti}),this.fsQuad=new io(null),this.originalClearColor=new wt,this.setGBuffer(n?n.depthTexture:void 0,n?n.normalTexture:void 0),o!==void 0&&this.updateGtaoMaterial(o),r!==void 0&&this.updatePdMaterial(r)}dispose(){this.gtaoNoiseTexture.dispose(),this.pdNoiseTexture.dispose(),this.normalRenderTarget.dispose(),this.gtaoRenderTarget.dispose(),this.pdRenderTarget.dispose(),this.normalMaterial.dispose(),this.pdMaterial.dispose(),this.copyMaterial.dispose(),this.depthRenderMaterial.dispose(),this.fsQuad.dispose()}get gtaoMap(){return this.pdRenderTarget.texture}setGBuffer(t,s){t!==void 0?(this.depthTexture=t,this.normalTexture=s,this._renderGBuffer=!1):(this.depthTexture=new Zi,this.depthTexture.format=er,this.depthTexture.type=sr,this.normalRenderTarget=new Ie(this.width,this.height,{minFilter:ps,magFilter:ps,type:es,depthTexture:this.depthTexture}),this.normalTexture=this.normalRenderTarget.texture,this._renderGBuffer=!0);const e=this.normalTexture?1:0,i=this.depthTexture===this.normalTexture?"w":"x";this.gtaoMaterial.defines.NORMAL_VECTOR_TYPE=e,this.gtaoMaterial.defines.DEPTH_SWIZZLING=i,this.gtaoMaterial.uniforms.tNormal.value=this.normalTexture,this.gtaoMaterial.uniforms.tDepth.value=this.depthTexture,this.pdMaterial.defines.NORMAL_VECTOR_TYPE=e,this.pdMaterial.defines.DEPTH_SWIZZLING=i,this.pdMaterial.uniforms.tNormal.value=this.normalTexture,this.pdMaterial.uniforms.tDepth.value=this.depthTexture,this.depthRenderMaterial.uniforms.tDepth.value=this.normalRenderTarget.depthTexture}setSceneClipBox(t){t?(this.gtaoMaterial.needsUpdate=this.gtaoMaterial.defines.SCENE_CLIP_BOX!==1,this.gtaoMaterial.defines.SCENE_CLIP_BOX=1,this.gtaoMaterial.uniforms.sceneBoxMin.value.copy(t.min),this.gtaoMaterial.uniforms.sceneBoxMax.value.copy(t.max)):(this.gtaoMaterial.needsUpdate=this.gtaoMaterial.defines.SCENE_CLIP_BOX===0,this.gtaoMaterial.defines.SCENE_CLIP_BOX=0)}updateGtaoMaterial(t){t.radius!==void 0&&(this.gtaoMaterial.uniforms.radius.value=t.radius),t.distanceExponent!==void 0&&(this.gtaoMaterial.uniforms.distanceExponent.value=t.distanceExponent),t.thickness!==void 0&&(this.gtaoMaterial.uniforms.thickness.value=t.thickness),t.distanceFallOff!==void 0&&(this.gtaoMaterial.uniforms.distanceFallOff.value=t.distanceFallOff,this.gtaoMaterial.needsUpdate=!0),t.scale!==void 0&&(this.gtaoMaterial.uniforms.scale.value=t.scale),t.samples!==void 0&&t.samples!==this.gtaoMaterial.defines.SAMPLES&&(this.gtaoMaterial.defines.SAMPLES=t.samples,this.gtaoMaterial.needsUpdate=!0),t.screenSpaceRadius!==void 0&&(t.screenSpaceRadius?1:0)!==this.gtaoMaterial.defines.SCREEN_SPACE_RADIUS&&(this.gtaoMaterial.defines.SCREEN_SPACE_RADIUS=t.screenSpaceRadius?1:0,this.gtaoMaterial.needsUpdate=!0)}updatePdMaterial(t){let s=!1;t.lumaPhi!==void 0&&(this.pdMaterial.uniforms.lumaPhi.value=t.lumaPhi),t.depthPhi!==void 0&&(this.pdMaterial.uniforms.depthPhi.value=t.depthPhi),t.normalPhi!==void 0&&(this.pdMaterial.uniforms.normalPhi.value=t.normalPhi),t.radius!==void 0&&t.radius!==this.radius&&(this.pdMaterial.uniforms.radius.value=t.radius),t.radiusExponent!==void 0&&t.radiusExponent!==this.pdRadiusExponent&&(this.pdRadiusExponent=t.radiusExponent,s=!0),t.rings!==void 0&&t.rings!==this.pdRings&&(this.pdRings=t.rings,s=!0),t.samples!==void 0&&t.samples!==this.pdSamples&&(this.pdSamples=t.samples,s=!0),s&&(this.pdMaterial.defines.SAMPLES=this.pdSamples,this.pdMaterial.defines.SAMPLE_VECTORS=aa(this.pdSamples,this.pdRings,this.pdRadiusExponent),this.pdMaterial.needsUpdate=!0)}render(t,s,e){switch(this._renderGBuffer&&(this.overrideVisibility(),this.renderOverride(t,this.normalMaterial,this.normalRenderTarget,7829503,1),this.restoreVisibility()),this.gtaoMaterial.uniforms.cameraNear.value=this.camera.near,this.gtaoMaterial.uniforms.cameraFar.value=this.camera.far,this.gtaoMaterial.uniforms.cameraProjectionMatrix.value.copy(this.camera.projectionMatrix),this.gtaoMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(this.camera.projectionMatrixInverse),this.gtaoMaterial.uniforms.cameraWorldMatrix.value.copy(this.camera.matrixWorld),this.renderPass(t,this.gtaoMaterial,this.gtaoRenderTarget,16777215,1),this.pdMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(this.camera.projectionMatrixInverse),this.renderPass(t,this.pdMaterial,this.pdRenderTarget,16777215,1),this.output){case ye.OUTPUT.Off:break;case ye.OUTPUT.Diffuse:this.copyMaterial.uniforms.tDiffuse.value=e.texture,this.copyMaterial.blending=Oe,this.renderPass(t,this.copyMaterial,this.renderToScreen?null:s);break;case ye.OUTPUT.AO:this.copyMaterial.uniforms.tDiffuse.value=this.gtaoRenderTarget.texture,this.copyMaterial.blending=Oe,this.renderPass(t,this.copyMaterial,this.renderToScreen?null:s);break;case ye.OUTPUT.Denoise:this.copyMaterial.uniforms.tDiffuse.value=this.pdRenderTarget.texture,this.copyMaterial.blending=Oe,this.renderPass(t,this.copyMaterial,this.renderToScreen?null:s);break;case ye.OUTPUT.Depth:this.depthRenderMaterial.uniforms.cameraNear.value=this.camera.near,this.depthRenderMaterial.uniforms.cameraFar.value=this.camera.far,this.renderPass(t,this.depthRenderMaterial,this.renderToScreen?null:s);break;case ye.OUTPUT.Normal:this.copyMaterial.uniforms.tDiffuse.value=this.normalRenderTarget.texture,this.copyMaterial.blending=Oe,this.renderPass(t,this.copyMaterial,this.renderToScreen?null:s);break;case ye.OUTPUT.Default:this.copyMaterial.uniforms.tDiffuse.value=e.texture,this.copyMaterial.blending=Oe,this.renderPass(t,this.copyMaterial,this.renderToScreen?null:s),this.blendMaterial.uniforms.intensity.value=this.blendIntensity,this.blendMaterial.uniforms.tDiffuse.value=this.pdRenderTarget.texture,this.renderPass(t,this.blendMaterial,this.renderToScreen?null:s);break;default:console.warn("THREE.GTAOPass: Unknown output type.")}}renderPass(t,s,e,i,n){t.getClearColor(this.originalClearColor);const o=t.getClearAlpha(),r=t.autoClear;t.setRenderTarget(e),t.autoClear=!1,i!=null&&(t.setClearColor(i),t.setClearAlpha(n||0),t.clear()),this.fsQuad.material=s,this.fsQuad.render(t),t.autoClear=r,t.setClearColor(this.originalClearColor),t.setClearAlpha(o)}renderOverride(t,s,e,i,n){t.getClearColor(this.originalClearColor);const o=t.getClearAlpha(),r=t.autoClear;t.setRenderTarget(e),t.autoClear=!1,i=s.clearColor||i,n=s.clearAlpha||n,i!=null&&(t.setClearColor(i),t.setClearAlpha(n||0),t.clear()),this.scene.overrideMaterial=s,t.render(this.scene,this.camera),this.scene.overrideMaterial=null,t.autoClear=r,t.setClearColor(this.originalClearColor),t.setClearAlpha(o)}setSize(t,s){this.width=t,this.height=s,this.gtaoRenderTarget.setSize(t,s),this.normalRenderTarget.setSize(t,s),this.pdRenderTarget.setSize(t,s),this.gtaoMaterial.uniforms.resolution.value.set(t,s),this.gtaoMaterial.uniforms.cameraProjectionMatrix.value.copy(this.camera.projectionMatrix),this.gtaoMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(this.camera.projectionMatrixInverse),this.pdMaterial.uniforms.resolution.value.set(t,s),this.pdMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(this.camera.projectionMatrixInverse)}overrideVisibility(){const t=this.scene,s=this._visibilityCache;t.traverse(function(e){s.set(e,e.visible),(e.isPoints||e.isLine)&&(e.visible=!1)})}restoreVisibility(){const t=this.scene,s=this._visibilityCache;t.traverse(function(e){const i=s.get(e);e.visible=i}),s.clear()}generateNoise(t=64){const s=new Rl,e=t*t*4,i=new Uint8Array(e);for(let o=0;o<t;o++)for(let r=0;r<t;r++){const a=o,l=r;i[(o*t+r)*4]=(s.noise(a,l)*.5+.5)*255,i[(o*t+r)*4+1]=(s.noise(a+t,l)*.5+.5)*255,i[(o*t+r)*4+2]=(s.noise(a,l+t)*.5+.5)*255,i[(o*t+r)*4+3]=(s.noise(a+t,l+t)*.5+.5)*255}const n=new he(i,t,t,fs,Wn);return n.wrapS=Bt,n.wrapT=Bt,n.needsUpdate=!0,n}}ye.OUTPUT={Off:-1,Default:0,Diffuse:1,Depth:2,Normal:3,AO:4,Denoise:5};class Dl extends ye{constructor(t,s,e,i,n=!0){super(t,s,e,i);for(const r of[this.gtaoRenderTarget,this.pdRenderTarget])r.depthBuffer=!1,n&&(r.texture.format=$i);this.pdMaterial.defines.SAMPLE_LUMINANCE="a.r";const o=this.blendMaterial;o.blending=Oe,o.uniforms.tScene={value:null},o.fragmentShader=`
      uniform sampler2D tScene,tDiffuse;
      uniform float intensity;
      varying vec2 vUv;
      void main(){
        float ao=texture2D(tDiffuse,vUv).r;
        // A non-finite texel must not reach the HDR bloom chain or temporal history.
        float safeAo=ao>=0. && ao<=1.?ao:1.;
        vec4 sc=texture2D(tScene,vUv);
        sc.rgb=vec3(
          (sc.r>=0. && sc.r<32.)?sc.r:(sc.r>=32.?32.:0.),
          (sc.g>=0. && sc.g<32.)?sc.g:(sc.g>=32.?32.:0.),
          (sc.b>=0. && sc.b<32.)?sc.b:(sc.b>=32.?32.:0.)
        );
        gl_FragColor=sc*vec4(vec3(mix(1.,safeAo,intensity)),1.);
      }`}render(t,s,e,i,n){if(this.output!==ye.OUTPUT.Default)return super.render(t,s,e,i,n);this.output=ye.OUTPUT.Off;try{super.render(t,s,e,i,n)}finally{this.output=ye.OUTPUT.Default}const o=this.blendMaterial;o.uniforms.tScene.value=e.texture,o.uniforms.tDiffuse.value=this.pdRenderTarget.texture,o.uniforms.intensity.value=this.blendIntensity,this.renderPass(t,o,this.renderToScreen?null:s)}dispose(){this.blendMaterial.dispose(),this.gtaoMaterial.dispose(),super.dispose()}}const Ll={uniforms:{tDiffuse:{value:null},tPrevious:{value:null},uTemporal:{value:0},uSunScreenPos:{value:new Dt(.5,.7)},uSunVisible:{value:0},uSunTint:{value:new wt(16751693)},uSpeedBlur:{value:0},uDepth:{value:null},uClipToLast:{value:new vt},uToRider:{value:new vt},uShutter:{value:0},uPassing:{value:!1},uToGuest:{value:new vt},uGuestLast:{value:new vt},uGuestFlex:{value:new U},uMoving:{value:!1},uJoint:{value:new Float32Array(4*Ws.count)},uSweep:{value:new Float32Array(2*Ws.count)},uPoleNow:{value:new Float32Array(8)},uPoleLast:{value:new Float32Array(8)},uPoleScale:{value:new Dt},uFrame:{value:new Dt},uTime:{value:0},uNightFactor:{value:.35},uContrast:{value:.02},uSaturation:{value:.925},uVignette:{value:.08},uGrain:{value:.013}},vertexShader:`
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
    uniform vec4 uJoint[${Ws.count}];
    uniform vec2 uSweep[${Ws.count}];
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
        // Sky pixels (far plane) need neither depth reprojection, temporal AA nor shutter blur (~35-45% of screen!)
        if(depth<.9999) {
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
          for(int k=0;k<${Ws.count};k++){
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
          vec3 a=sanitizeColor(texture2D(tDiffuse,vUv+vec2(d.x,0.)).rgb);
          vec3 b=sanitizeColor(texture2D(tDiffuse,vUv-vec2(d.x,0.)).rgb);
          vec3 c=sanitizeColor(texture2D(tDiffuse,vUv+vec2(0.,d.y)).rgb);
          vec3 e=sanitizeColor(texture2D(tDiffuse,vUv-vec2(0.,d.y)).rgb);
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
  `};class Fl{constructor(t,s,e,i,n,o=!1){if(this.renderer=t,this.scene=s,this.camera=e,this.bypass=o,this.width=i,this.height=n,o)return;const r=t.capabilities.isWebGL2;this.renderTarget=new Ie(i,n,{type:es,samples:r?4:0}),this.composer=new kl(t,this.renderTarget),this.composer.renderTarget1.samples=0,this.composer.renderTarget1.depthBuffer=!1,this.composer.addPass(new Tl(s,e)),this.gtaoPass=new Dl(s,e,i,n,t.extensions.has("EXT_color_buffer_float"));const a=new Zi(i,n,En);this.composer.renderTarget2.depthTexture=a,this.gtaoPass.setGBuffer(a),this.gtaoPass.updateGtaoMaterial({radius:1.5,distanceExponent:1.7,thickness:1,scale:.9,samples:8,distanceFallOff:1,screenSpaceRadius:!1}),this.gtaoPass.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:6,radiusExponent:1.5,rings:2,samples:8}),this.gtaoPass.blendIntensity=.24,this.composer.addPass(this.gtaoPass),this.applyAoSize(),this.bloomPass=new Zs(new Dt(Math.max(256,Math.floor(i*.5)),Math.max(256,Math.floor(n*.5))),.16,.45,.94);const l=this.bloomPass;for(const h of[l.renderTargetBright,...l.renderTargetsHorizontal,...l.renderTargetsVertical])h.depthBuffer=!1;const c=this.bloomPass.materialHighPassFilter;c?.fragmentShader?.includes("vec4 texel = texture2D( tDiffuse, vUv );")&&(c.fragmentShader=c.fragmentShader.replace("vec4 texel = texture2D( tDiffuse, vUv );",`vec4 texel = texture2D( tDiffuse, vUv );
        texel.rgb = vec3(
          (texel.r >= 0.0 && texel.r < 32.0) ? texel.r : (texel.r >= 32.0 ? 32.0 : 0.0),
          (texel.g >= 0.0 && texel.g < 32.0) ? texel.g : (texel.g >= 32.0 ? 32.0 : 0.0),
          (texel.b >= 0.0 && texel.b < 32.0) ? texel.b : (texel.b >= 32.0 ? 32.0 : 0.0)
        );`),c.needsUpdate=!0),this.composer.addPass(this.bloomPass),this.bloomPass.setSize(Math.max(256,i>>1),Math.max(256,n>>1)),this.cinemaPass=new na(Ll),this.composer.addPass(this.cinemaPass)}composer=null;bloomPass=null;cinemaPass=null;gtaoPass=null;renderTarget=null;previous=null;canReuse=!1;tmpVec=new U;bypass;riderShadow;panes;reusePanes=!1;width=1;height=1;aoScale=.5;pixelRatio=0;exposure=new Ws;passing=new wl;poleProjection=new vt;polePoint=new Me;priorPoleMask=0;lastTime=-1;lastPosition=new U;lastRotation=new Kt;lastProjection=new vt;lastFov=0;invViewProjection=new vt;applyAoSize(){if(!this.gtaoPass)return;const t=this.renderer.getPixelRatio();this.gtaoPass.setSize(Math.max(64,Math.floor(this.width*t*this.aoScale)),Math.max(64,Math.floor(this.height*t*this.aoScale)))}setAmbientOcclusion(t,s=.24,e=.5){this.gtaoPass&&(this.gtaoPass.enabled!==t&&(this.canReuse=!1),!t&&this.previous&&(this.previous.dispose(),this.previous=null,this.cinemaPass.uniforms.tPrevious.value=null),this.gtaoPass.enabled=t,this.gtaoPass.blendIntensity=s,e!==this.aoScale&&(this.aoScale=e,this.applyAoSize()))}setSize(t,s){const e=this.renderer.getPixelRatio();if(this.width===t&&this.height===s&&this.pixelRatio===e||(this.width=t,this.height=s,this.pixelRatio=e,this.bypass||!this.composer||!this.bloomPass))return;const i=Math.max(1,Math.floor(t*e)),n=Math.max(1,Math.floor(s*e)),o=this.composer;o._width=t,o._height=s,o._pixelRatio=e,this.composer.renderTarget1.setSize(i,n),this.composer.renderTarget2.setSize(i,n),this.canReuse=!1,this.previous&&(this.previous.dispose(),this.previous=null),this.cinemaPass&&(this.cinemaPass.uniforms.tPrevious.value=null,this.cinemaPass.uniforms.uTemporal.value=0),this.panes&&(this.panes.previous.value=null,this.panes.valid.value=0),this.bloomPass.setSize(Math.max(256,Math.floor(t*.5)),Math.max(256,Math.floor(s*.5))),this.applyAoSize()}precompile(t){if(this.bypass||!this.composer)return;const s=this.renderer.getRenderTarget();try{this.renderer.setRenderTarget(this.composer.renderTarget2);for(const e of t)this.renderer.compile(e,this.camera,this.scene)}finally{this.renderer.setRenderTarget(s)}}configureMood(t,s,e,i){this.bypass||!this.bloomPass||!this.cinemaPass||(this.bloomPass.strength=t,this.bloomPass.threshold=s,this.cinemaPass.uniforms.uSunTint.value.copy(e),this.cinemaPass.uniforms.uNightFactor.value=i)}setGrading(t){if(!this.cinemaPass)return;const s=this.cinemaPass.uniforms;t.contrast!==void 0&&(s.uContrast.value=t.contrast),t.saturation!==void 0&&(s.uSaturation.value=t.saturation),t.vignette!==void 0&&(s.uVignette.value=t.vignette),t.grain!==void 0&&(s.uGrain.value=t.grain)}update(t,s,e,i,n,o,r,a,l){if(this.bypass||!this.cinemaPass)return;const c=this.cinemaPass.uniforms;c.uTime.value=o;const h=o-this.lastTime,u=h>0&&h<.08&&this.lastPosition.distanceToSquared(t.position)<16&&this.lastRotation.angleTo(t.quaternion)<.12&&Math.abs(t.fov-this.lastFov)<3;this.reusePanes=u||h===0&&this.lastPosition.distanceToSquared(t.position)<.01&&this.lastRotation.angleTo(t.quaternion)<.01&&t.fov===this.lastFov,c.uShutter.value=u&&r&&this.gtaoPass?.enabled?Math.min(.44,(1/200+e*.003)/h):0,c.uDepth.value=this.gtaoPass?.depthTexture??null,this.renderer.getDrawingBufferSize(c.uFrame.value),r&&c.uShutter.value>0&&(this.invViewProjection.multiplyMatrices(t.matrixWorld,t.projectionMatrixInverse),c.uClipToLast.value.multiplyMatrices(this.lastProjection,this.invViewProjection),c.uToRider.value.makeTranslation(-r.x,-r.y,-r.z).multiply(this.invViewProjection)),c.uPassing.value=this.passing.project(c.uShutter.value>0?l:void 0,this.invViewProjection,this.lastProjection,c.uToGuest.value,c.uGuestLast.value,c.uGuestFlex.value),this.lastTime=o,this.lastFov=t.fov,this.lastPosition.copy(t.position),this.lastRotation.copy(t.quaternion),this.lastProjection.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse);const d=c.uPoleScale.value;d.set(0,0);let m=0;if(c.uMoving.value=this.exposure.project(a,r,this.lastProjection,c.uFrame.value,c.uShutter.value,c.uJoint.value,c.uSweep.value),a?.poleL&&c.uShutter.value>0){const v=c.uFrame.value,b=c.uPoleLast.value,k=c.uPoleNow.value;b.set(k);for(let S=0;S<2;S++){const T=S?a.poleR:a.poleL;if(!T?.visible)continue;this.poleProjection.multiplyMatrices(this.lastProjection,T.matrixWorld);const z=this.polePoint.set(0,0,0,1).applyMatrix4(this.poleProjection);if(z.w<.21||z.w>16)continue;const R=4*S;k[R]=(.5+.5*z.x/z.w)*v.x,k[R+1]=(.5+.5*z.y/z.w)*v.y,z.set(0,-1.18,0,1).applyMatrix4(this.poleProjection),!(z.w<.21)&&(k[R+2]=(.5+.5*z.x/z.w)*v.x,k[R+3]=(.5+.5*z.y/z.w)*v.y,m|=1<<S,this.priorPoleMask&1<<S&&d.setComponent(S,.5*v.y*t.projectionMatrix.elements[5]/z.w))}}this.priorPoleMask=m;const p=this.tmpVec.set(0,0,-1).applyQuaternion(t.quaternion).dot(s);if(p>.15&&e<.85){this.tmpVec.copy(t.position).addScaledVector(s,1e4),this.tmpVec.project(t);const v=this.tmpVec.x*.5+.5,b=this.tmpVec.y*.5+.5;this.cinemaPass.uniforms.uSunScreenPos.value.set(v,b);const k=1-D.smoothstep(Math.hypot(v-.5,b-.5),.45,1.15);this.cinemaPass.uniforms.uSunVisible.value=D.smoothstep(p,.15,.72)*k*(1-e*.75)}else this.cinemaPass.uniforms.uSunVisible.value=0;const g=D.clamp((i-42)/52,0,1),x=g*g*(3-2*g),w=Math.min(1.12,x*.94+(n&&i>55?.18:0));this.cinemaPass.uniforms.uSpeedBlur.value=D.lerp(this.cinemaPass.uniforms.uSpeedBlur.value,w,.14)}render(){if(this.bypass||!this.composer){this.renderer.render(this.scene,this.camera);return}this.riderShadow?.render(this.renderer,this.camera,!!this.gtaoPass?.enabled);const t=this.composer.renderTarget1,s=this.cinemaPass.uniforms,e=!!this.gtaoPass?.enabled&&t.width*t.height<=32e5;s.uTemporal.value=e&&this.canReuse&&this.previous?1:0,s.tPrevious.value=s.uTemporal.value?this.previous.texture:null,this.panes&&(this.panes.previous.value=s.tPrevious.value,this.panes.valid.value=this.reusePanes?s.uTemporal.value:0),this.composer.readBuffer=this.composer.renderTarget2,this.composer.writeBuffer=t,this.composer.render(),this.panes?.viewProjection.value.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse),e&&(this.composer.renderTarget1=this.previous??t.clone(),this.previous=t),this.canReuse=e}dispose(){for(const t of this.composer?.passes??[])t.dispose();this.riderShadow?.dispose(),this.previous?.dispose(),this.composer?.dispose()}}function pe(y,t=!1){const s=y[0].index!==null,e=new Set(Object.keys(y[0].attributes)),i=new Set(Object.keys(y[0].morphAttributes)),n={},o={},r=y[0].morphTargetsRelative,a=new kt;let l=0;for(let c=0;c<y.length;++c){const h=y[c];let u=0;if(s!==(h.index!==null))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+c+". All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them."),null;for(const d in h.attributes){if(!e.has(d))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+c+'. All geometries must have compatible attributes; make sure "'+d+'" attribute exists among all geometries, or in none of them.'),null;n[d]===void 0&&(n[d]=[]),n[d].push(h.attributes[d]),u++}if(u!==e.size)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+c+". Make sure all geometries have the same number of attributes."),null;if(r!==h.morphTargetsRelative)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+c+". .morphTargetsRelative must be consistent throughout all geometries."),null;for(const d in h.morphAttributes){if(!i.has(d))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+c+".  .morphAttributes must be consistent throughout all geometries."),null;o[d]===void 0&&(o[d]=[]),o[d].push(h.morphAttributes[d])}if(t){let d;if(s)d=h.index.count;else if(h.attributes.position!==void 0)d=h.attributes.position.count;else return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+c+". The geometry must have either an index or a position attribute"),null;a.addGroup(l,d,c),l+=d}}if(s){let c=0;const h=[];for(let u=0;u<y.length;++u){const d=y[u].index;for(let m=0;m<d.count;++m)h.push(d.getX(m)+c);c+=y[u].attributes.position.count}a.setIndex(h)}for(const c in n){const h=hn(n[c]);if(!h)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the "+c+" attribute."),null;a.setAttribute(c,h)}for(const c in o){const h=o[c][0].length;if(h===0)break;a.morphAttributes=a.morphAttributes||{},a.morphAttributes[c]=[];for(let u=0;u<h;++u){const d=[];for(let f=0;f<o[c].length;++f)d.push(o[c][f][u]);const m=hn(d);if(!m)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the "+c+" morphAttribute."),null;a.morphAttributes[c].push(m)}}return a}function hn(y){let t,s,e,i=-1,n=0;for(let l=0;l<y.length;++l){const c=y[l];if(t===void 0&&(t=c.array.constructor),t!==c.array.constructor)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes."),null;if(s===void 0&&(s=c.itemSize),s!==c.itemSize)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes."),null;if(e===void 0&&(e=c.normalized),e!==c.normalized)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes."),null;if(i===-1&&(i=c.gpuType),i!==c.gpuType)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.gpuType must be consistent across matching attributes."),null;n+=c.count*s}const o=new t(n),r=new yt(o,s,e);let a=0;for(let l=0;l<y.length;++l){const c=y[l];if(c.isInterleavedBufferAttribute){const h=a/s;for(let u=0,d=c.count;u<d;u++)for(let m=0;m<s;m++){const f=c.getComponent(u,m);r.setComponent(u+h,m,f)}}else o.set(c.array,a);a+=c.count*s}return i!==void 0&&(r.gpuType=i),r}function un(y,t){if(t===ir)return console.warn("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles."),y;if(t===Do||t===Gn){let s=y.getIndex();if(s===null){const o=[],r=y.getAttribute("position");if(r!==void 0){for(let a=0;a<r.count;a++)o.push(a);y.setIndex(o),s=y.getIndex()}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible."),y}const e=s.count-2,i=[];if(t===Do)for(let o=1;o<=e;o++)i.push(s.getX(0)),i.push(s.getX(o)),i.push(s.getX(o+1));else for(let o=0;o<e;o++)o%2===0?(i.push(s.getX(o)),i.push(s.getX(o+1)),i.push(s.getX(o+2))):(i.push(s.getX(o+2)),i.push(s.getX(o+1)),i.push(s.getX(o)));i.length/3!==e&&console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles.");const n=y.clone();return n.setIndex(i),n.clearGroups(),n}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:",t),y}const ra=.416;function Bl(){const y=[[.379,-.21],[ra,.46],[.399,.75],[.414,1.42],[.396,1.81],[.391,1.99],[.344,2.048],[.189,2.053]],t=10,s=new jn([...y,[.106,14.5]].map(([a,l])=>new Dt(a,l)),t),e=s.attributes.position;for(let a=0;a<e.count;a++){const l=e.getX(a),c=e.getZ(a),h=e.getY(a);h>1.86&&h<2.05&&e.setY(a,h+.011*Math.sin(l*18+c*8)-.009)}s.computeVertexNormals();const i=s.attributes.normal,n=new U,o=n.clone();for(let a=0;a<=t;a++)for(let l=7;l<=8;l++){const c=a*9+l;n.set(e.getX(c),.0012,e.getZ(c)).normalize(),i.setXYZ(c,n.x,n.y,n.z)}for(let a=0;a<7;a++){const l=a+9*t;n.fromBufferAttribute(i,a).add(o.fromBufferAttribute(i,l)).normalize();for(const c of[a,l])i.setXYZ(c,n.x,n.y,n.z)}const r=new ct({roughness:.52,metalness:.67});return r.name="FloodlightPadding",r.onBeforeCompile=a=>{const l=`varying vec4 vPad;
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
 metalnessFactor*=1.-pad;`)},{geometry:s,material:r}}class Il{constructor(t,s,e,i,n,o,r){this.poles=s,this.heads=e;const a=new jn([[.397,-.21],[.407,1.99],[.189,2.053],[.106,14.5]].map(([c,h])=>new Dt(c,h)),6),l=pe([new ht(2.25,.117,.158).translate(0,-.34,0),...[-1,1].map(c=>new ht(1.026,.632,.53).translate(.52*c,0,-.017))]);this.detailed=new Uint8Array(s.length),this.banks=[[a,l],[i,o]].map(c=>c.map((h,u)=>{const d=new Ut(h,u?r:n,s.length);return d.frustumCulled=!1,d.castShadow=!0,d.instanceMatrix.setUsage(ee),t.add(d),d}))}guard=new so;guardScale=0;sphere=new Ji(new U,8.1);detailed;banks;update(t,s,e){const i=Math.max(107,.151*e);if(!this.guard.changed(t,s,Math.abs(i-this.guardScale)>i*.075))return;this.guardScale=i;let n=0,o=0;const r=this.sphere;r.radius=8.1+85;for(let a=0;a<this.poles.length;a++){if(r.center.setFromMatrixPosition(this.poles[a]).y+=7.2,!this.guard.intersectsSphere(r))continue;const l=i*(this.detailed[a]?1.17:1)+21,c=this.detailed[a]=r.center.distanceToSquared(s)<l*l?1:0,h=this.banks[c],u=c?o++:n++;h[0].setMatrixAt(u,this.poles[a]),h[1].setMatrixAt(u,this.heads[a])}for(let a=0;a<2;a++)for(const l of this.banks[a])l.count=a?o:n,l.visible=l.count>0,l.visible&&(l.instanceMatrix.clearUpdateRanges(),l.instanceMatrix.addUpdateRange(0,l.count*16),l.instanceMatrix.needsUpdate=!0)}}const Li=96,Ue=28,Hs=Ue*2+4;class El{constructor(t,s){this.terrain=t,this.poles=s;const e=new kt,i=[];for(let o=0;o<Li;o++){for(let a=0;a<Ue-1;a++){const l=o*Hs+a*2;i.push(l,l+1,l+2,l+2,l+1,l+3)}const r=o*Hs+2*Ue;i.push(r,r+1,r+2,r+2,r+1,r+3)}e.setAttribute("position",this.pos.setUsage(ee)),e.setAttribute("uv",this.uv.setUsage(ee)),e.setIndex(i);const n=new Nt({transparent:!0,side:Wt,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-1,uniforms:{uMap:{value:new vt},uBounds:_t.uTlBounds,uSun:_t.uTlSunVis,uFade:{value:0}},vertexShader:`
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
        }`});n.forceSinglePass=!0,this.mesh=new et(e,n),this.mesh.frustumCulled=!1,this.mesh.userData.noAO=!0,this.mesh.visible=!1}mesh;last=new U(1e8,0,0);dir=new U;pos=new yt(new Float32Array(3*Li*Hs),3);uv=new yt(new Float32Array(2*Li*Hs),2);focus(t,s,e,i){const{mesh:n}=this;if(i>.83||s.y<.053){n.visible=!1;return}if(n.material.uniforms.uMap.value=e,n.material.uniforms.uFade.value=1-i,n.visible=!0,this.last.distanceToSquared(t)<36**2&&this.dir.distanceToSquared(s)<1e-7)return;this.dir.copy(s),this.last.copy(t);const o=1/Math.max(.001,Math.hypot(s.x,s.z)),r=-s.x*o,a=-s.z*o,l=s.y*o,c=(u,d)=>this.terrain.getBaseHeight(u,d);let h=0;for(let u=0;u<this.poles.length&&h<Li;u+=3){const d=this.poles[u],m=this.poles[u+1],f=this.poles[u+2];if((d-t.x)**2+(f-t.z)**2>335**2)continue;let p=0;for(;p<74&&m-p*l>c(d+r*p,f+a*p);)p+=2;let g=Math.max(0,p-2),x=p;for(let v=0;v<7;v++){const b=(g+x)*.5;m-b*l>c(d+r*b,f+a*b)?g=b:x=b}const w=p<74;for(let v=0;v<Ue;v++){const b=v>=Ue-4,k=b?x+[-.37,-.26,.35,.67][v-Ue+4]:(x-.55)*v/(Ue-5),S=k/Math.max(x,1),T=1-D.smoothstep(k*l,1.18,2.14),z=b&&w?1.05:.28+.18*S+.29*T,R=(b&&w?.53:.58-.32*S)*(v===Ue-1?0:1),L=h*Hs+2*v;for(let M=0;M<2;M++){const A=M*2-1,P=d+r*k-A*a*z,F=f+a*k+A*r*z;this.pos.setXYZ(L+M,P,c(P,F)+.033,F),this.uv.setXY(L+M,A,R)}}for(let v=0;v<4;v++){const b=v&1?1:-1,k=v&2?1:-1,S=h*Hs+2*Ue+v,T=d+b*.97,z=f+k*.97;this.pos.setXYZ(S,T,c(T,z)+.033,z),this.uv.setXY(S,b,k-2)}h++}n.geometry.setDrawRange(0,h*Ue*6),this.pos.needsUpdate=this.uv.needsUpdate=!0}}function _l(y=!1){let t=18527;const s=()=>((t=Math.imul(t,1664525)+1013904223)>>>0)/4294967296,e=document.createElement("canvas");e.width=1024,e.height=384;const i=e.getContext("2d");i.lineCap="round",i.scale(.5,1);const n=[],o=[],r=[],a=new U,l=a.clone(),c=a.clone(),h=a.clone(),u=new wt(4800058),d=new wt(12174800);function m(b,k,S,T){a.subVectors(k,b).normalize(),l.set(1,0,0).cross(a).normalize(),c.crossVectors(a,l);const z=n.length/3,R=S>.086?7:4;for(let L=0;L<R;L++){const M=L*2*Math.PI/R,A=Math.cos(M),P=Math.sin(M),F=D.smoothstep(A*l.y+P*c.y,.28,.76)*(.41+s()*.52),E=u.clone().lerp(d,F).multiplyScalar(.79+s()*.47);for(const[B,N]of[[b,S],[k,T]])h.copy(B).addScaledVector(l,N*A).addScaledVector(c,N*P),n.push(h.x,h.y,h.z),o.push(E.r,E.g,E.b);const I=z+2*L,C=z+2*((L+1)%R);r.push(I,C,I+1,C,C+1,I+1)}for(let L=0;L<4;L++){const M=L*.85+.26,A=32*Math.cos(M),P=32*Math.sin(M),F=L*256+128+b.x*A+b.z*P,E=383-b.y*32,I=L*256+128+k.x*A+k.z*P,C=383-k.y*32;if(i.strokeStyle=S>.055?"#4a413c":"#72655b",i.lineWidth=1.28+33*(S+T),i.beginPath(),i.moveTo(F,E),i.lineTo(I,C),i.stroke(),S<.026){i.lineWidth=.94;for(let B=0;B<4;B++)i.beginPath(),i.moveTo(I,C),i.lineTo(I+(s()-.5)*17,C-s()*13),i.stroke()}}}const f=new U;for(let b=0;b<11;b++){const k=b/11,S=f.clone().add(new U(.088*Math.sin(b*.79),.941,(s()-.5)*.21));if(m(f,S,.202-.169*k,.188-.169*k),b>1)for(let T=0;T<2;T++){const z=b*2.36+3.25*T+s()*.53,R=.87+.87*s(),L=(1.56+s()*.87)*(1-.76*k),M=f.clone().lerp(S,T*.51),A=M.clone().add(new U(L*Math.cos(z),R,L*Math.sin(z)));m(M,A,.095-.067*k,.042-.026*k);for(let P=0;P<6;P++){const F=z+(P%2?1:-1)*(.46+s()*.92),E=.29+s()*.68,I=M.clone().lerp(A,.33+P*.134),C=I.clone().add(new U(E*Math.cos(F),(.28+.91*s())*(1-.5*k),E*Math.sin(F)));m(I,C,.033,.011);for(let B=0;B<3;B++){const N=I.clone().lerp(C,.43+.28*B),H=N.clone().add(new U(.43*(s()-.5),.13+.37*s(),.53*(s()-.5)));m(N,H,.014,.004)}}}f.copy(S)}for(const b of[1,3]){let k=function(S,T,z,R,L,M){const A=S+Math.sin(z)*R,P=T-Math.cos(z)*R;if(i.beginPath(),i.strokeStyle=M>3?"#645144":"#836e63",i.moveTo(S,T),i.lineTo(A,P),i.lineWidth=L,i.stroke(),!M)return;const F=(s()-.5)*.53;k(A,P,.82*z+F,R*(.65+s()*.29),Math.max(.93,L*.77),M-1),k(A,P,.71*z+F+(F<0?.58:-.58),R*(.49+s()*.33),Math.max(.97,L*.62),M-1)};i.save(),i.translate(128+256*b,383),i.beginPath(),i.rect(-126,-380,252,380),i.clip();for(const S of[-1,1])for(let T=0;T<=b;T++)k(0,-21-T*26,S*(.17+s()*.49),36+s()*28,3.32,6);i.restore()}for(let b=0;b<4;b++){let k=function(M,A,P,F,E,I){const C=M+Math.sin(P)*F,B=A-Math.cos(P)*F;if(i.strokeStyle=I>=3?"#51443e":I>1?"#685447":"#796552",i.lineWidth=E,i.beginPath(),i.moveTo(M,A),i.lineTo(C,B),i.stroke(),I>=3&&Math.abs(P)>.63&&(i.lineWidth=E*.38,i.strokeStyle="#b0b6bb",i.beginPath(),i.moveTo(M,A-E*.37),i.lineTo(C,B-E*.37),i.stroke()),!I)return;const N=(s()-.5)*.52,H=C*.005;k(C,B,P*.79+N-H*.37,F*(.69+s()*.21),Math.max(.98,E*.76),I-1);const V=(s()<.5?-1:1)*(.32+s()*.61);k(C,B,.68*P+V-H,F*(.48+.37*s()),Math.max(.94,E*.58),I-1)};i.save(),i.translate(128+(b+4)*256,383),i.beginPath(),i.rect(-121,-382,242,382),i.clip();const S=[-.031,.067,-.054,.038][b],T=[.27,.53,.34,.21][b],z=[.42,.98,.62,.89][b],R=[343,303,355,281][b];let L=0;for(let M=0;M<12;M++){const A=-M*R/12,P=L+S*R/12+(s()-.5)*4;i.lineWidth=2+10*(1-M/12),i.strokeStyle="#493f39",i.beginPath(),i.moveTo(L,A),i.lineTo(P,A-R/12),i.stroke();const F=M/12;if(F>=T&&M<11){const E=M%2?1:-1,I=Math.min(52,(1-F)*R*.28);k(L,A,E*z*(.45+.76*s())+S,I,4.8-F*2,6),M%3===1&&k(L,A,-E*z*.59,I*.89,3.7,5)}L=P}if(b!==1)for(const M of[-1,1])k(0,-26-s()*33,S+M*z*(.23+.35*s()),58+s()*12,6.4,6);i.restore()}const p=new kt;p.setIndex(r),p.setAttribute("position",new mt(n,3)),p.setAttribute("color",new mt(o,3)),p.computeVertexNormals();const g={geo:p,mat:new zs({vertexColors:!0})},x=new Ot(8,12,1,2).translate(0,6,0),w=new $t(e);w.colorSpace=Gt;const v=new zs({map:w,alphaTest:.108,alphaToCoverage:y,side:Wt});return v.onBeforeCompile=b=>{const k=`varying vec2 vBark;
`;b.fragmentShader=k+b.fragmentShader.replace("#include <alphatest_fragment>",`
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
    `),b.vertexShader=k+b.vertexShader.replace("#include <begin_vertex>",`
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
    `)},{close:g,far:{geo:pe([x,x.clone().rotateY(Math.PI/2)]),mat:v}}}class Ss{constructor(t,s,e,i,n,o,r){this.owner=t,this.x=s,this.z=e,this.w=n,this.d=o,this.top=r,this.c=Math.cos(i),this.s=Math.sin(i),this.extentX=Math.abs(this.c)*n+Math.abs(this.s)*o,this.extentZ=Math.abs(this.s)*n+Math.abs(this.c)*o}c;s;extentX;extentZ;overlaps(t,s=0){const e=t.x-this.x,i=t.z-this.z,n=Math.abs(this.c*t.c+this.s*t.s),o=Math.abs(this.c*t.s-this.s*t.c);return Math.abs(e*this.c-i*this.s)<this.w+t.w*n+t.d*o+s&&Math.abs(e*this.s+i*this.c)<this.d+t.d*n+t.w*o+s&&Math.abs(e*t.c-i*t.s)<t.w+this.w*n+this.d*o+s&&Math.abs(e*t.s+i*t.c)<t.d+this.d*n+this.w*o+s}contains(t,s,e){const i=t-this.x,n=s-this.z;return Math.abs(i*this.c-n*this.s)<this.w+e&&Math.abs(i*this.s+n*this.c)<this.d+e}cameraFraction(t,s,e){const i=t.x-this.x,n=t.z-this.z,o=i*this.c-n*this.s,r=i*this.s+n*this.c,a=s.x-t.x,l=s.z-t.z,c=a*this.c-l*this.s,h=a*this.s+l*this.c,u=this.w+e,d=this.d+e;if(Math.abs(c)<1e-8&&Math.abs(o)>u||Math.abs(h)<1e-8&&Math.abs(r)>d)return 1;const m=Math.abs(c)<1e-8?0:((c>0?-u:u)-o)/c,f=Math.abs(h)<1e-8?0:((h>0?-d:d)-r)/h,p=Math.abs(c)<1e-8?1:((c>0?u:-u)-o)/c,g=Math.abs(h)<1e-8?1:((h>0?d:-d)-r)/h,x=t.y>this.top+e?s.y>=t.y?1:(this.top+e-t.y)/(s.y-t.y):0,w=Math.max(0,m,f,x);return w>Math.min(1,p,g)||t.y+(s.y-t.y)*w>this.top+e+.001?1:w}push(t,s,e){if(t.y>this.top+.08)return 0;const i=t.x-this.x,n=t.z-this.z,o=i*this.c-n*this.s,r=i*this.s+n*this.c,a=this.w+e-Math.abs(o),l=this.d+e-Math.abs(r);if(a<=0||l<=0)return 0;const c=a<l,h=(c?o:r)<0?-1:1,u=h*(c?this.c:this.s),d=h*(c?-this.s:this.c),m=Math.min(a,l)+.015;t.x+=u*m,t.z+=d*m;const f=Math.max(0,-s.x*u-s.z*d);return s.x+=u*f*1.12,s.z+=d*f*1.12,f}}const la=[{east:1063.5,north:1434.4,wings:[[1006,-1459,1091,-1452,21,7],[1098,-1449,1156,-1417,16,6],[997,-1445,961,-1393,21,5]]},{east:1183.6,north:1399.5,wings:[[1163,-1406,1199,-1402,19,5],[1177,-1390,1206,-1387,9,3]]},{east:1041.8,north:1394.2,wings:[[1048,-1431,1041,-1361,31,7],[993,-1388,1023,-1386,14,4],[1063,-1380,1092,-1378,14,5]]}],Hl=[[[0,.22,.04,.97,2,.36],[.22,.74,.1,.94,0,.29],[.74,1,.01,.98,1,.95]],[[0,.61,.06,.9,0,1.32],[.61,1,.11,.98,2,.86]],[[0,.35,.08,.88,0,.49],[.35,1,.04,.98,1,1.56]],[[0,.64,.08,.92,0,1.58],[.64,1,.21,.98,2,.55]],[[0,1,.03,.97,0,1.08]],[[0,.29,.08,.88,3,.41],[.29,.82,.18,.96,0,.39],[.82,1,.04,.89,2,.32]],[[0,1,.09,.96,0,1.42]],[[0,.31,0,.88,1,.32],[.31,1,.08,.96,0,.39]]],Nl=new Map(la.flatMap(y=>y.wings).map((y,t)=>[y,Hl[t]])),Xi=new WeakMap;function Ul(y,t){const s=[];for(const e of y){const i=la.find(n=>n.east===e[0]&&n.north===-e[2]);if(!i){s.push(e);continue}for(const n of i.wings){const[o,r,a,l,c,h]=n,u=(o+a)*.5,d=(r+l)*.5,m=[u,t(u,d),d,Math.hypot(a-o,l-r),h*3.3,c,Math.atan2(l-r,a-o)];Xi.set(m,Nl.get(n)),s.push(m)}}return s}function Ol(y){const t=[],s=new Map;for(const e of y.slice().sort((i,n)=>n[4]-i[4])){const[i,n,o,r,a,l,c]=e,h=Math.hypot(r,l)*.5+1,u=[];for(let d=Math.floor((i-h)/96);d<=Math.floor((i+h)/96);d++)for(let m=Math.floor((o-h)/96);m<=Math.floor((o+h)/96);m++){const f=d*65536+m;let p=s.get(f);p||(p=[],s.set(f,p)),u.push(p)}for(const d of[1,.94,.85,.74,.62,.5]){if(Math.min(r,l)*d<2.9)break;const m=new Ss("city",i,o,-c,r*d*.5,l*d*.5,n+a);if(u.some(g=>g.some(x=>m.overlaps(x,.69))))continue;u.forEach(g=>g.push(m));const f=[i,n,o,r*d,a,l*d,c],p=Xi.get(e);p&&Xi.set(f,p),t.push(f);break}}return t}function Wl(y,t){const s=[],e=[],i=[];for(const[n,o]of y.entries()){const[r,a,l,c,h,u,d]=o,m=c>u,f=m?c:u,p=m?u:c,g=m?d:d+Math.PI/2,x=Math.cos(g),w=Math.sin(g),v=Math.min(6,h*.32),b=f>39&&p>12&&h>12?Math.min(3,Math.ceil(f/39)):0,k=(z,R,L,M,A,P,F)=>{const E=r+x*z-w*R,I=l+w*z+x*R;s.push([E,L,I,M,A,P,g]);const C=Math.sin(E*1.731+I*3.98)*4312.71,B=C-Math.floor(C),N=F===void 0&&!b&&h<18.5&&p<28&&B<.88,H=F??(N?Math.min(3.4,p*(.19+B*.13)):.32),V=N?.92:.41;e.push([E,L+A-.02,I,M+V,H,P+V,g]),i.push(N?B+.01:F&&F>.85?.65+.21*B:0)};let S=a-6;if(t&&f>26)for(const z of[-f*.5,f*.5])for(const R of[-p*.5,p*.5])S=Math.min(S,t(r+x*z-w*R,l+w*z+x*R)-.75);const T=Xi.get(o);if(T){k(0,0,S,f,a-S+3.42,p,.23);for(const[z,R,L,M,A,P]of T){const F=f*((z+R-1)*.5),E=p*((L+M-1)*.5),I=f*(R-z),C=p*(M-L),B=a+h-3.3*A;if(k(F,E,a+3.42,I,B-a-3.42,C,P),P>.6||I<10||C<8)continue;const N=L+M>=1?-1:1,H=Math.min(I*.38,9.8),V=I*.27-H*.25;k(F+V*N,E+C*.14,B+.048,H,1.55,Math.min(C*.38,5.7),.31),I>23&&k(F-I*.29*N,E-C*.21,B+.048,3.1,.94,2.15,.25)}continue}k(0,0,S,f,a-S+(b?v:h),p);for(let z=0;z<b;z++){const R=z===0?0:Math.min(7,(h-v)*.27)*(.4+.6*Math.sin(n*3.9+z)**2),L=.5+.5*Math.sin(1.65*r-.11*l+z*2.17),M=f/b*(.78+.18*L),A=f*((z+.5)/b-.5),P=p*.091*Math.cos(n+z*2.2);k(A,P,a+v+.09,M,h-v-R-.09,p*(.61+.18*Math.cos(z+.77*n))),(z===0||L>.31)&&k(A+M*(.245-.51*L),P,a+h-R+.09,M*(.21+.18*L),1.21+.53*L,Math.min(7,p*.26))}!b&&h>17&&p>8&&k(f*.13,0,a+h+.09,Math.min(11,f*.42),1.55,Math.min(7,p*.45))}return{walls:s,roofs:e,pitch:i}}function Gl(){const y=[[-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5],[-.5,.12,-.5],[.5,.12,-.5],[.5,.12,.5],[-.5,.12,.5],[-.435,1,0],[.435,1,0]],t=[],s=[],e=[];function i(o,...r){const a=t.length/3;for(const l of r)t.push(...y[l]),e.push(o,o,o);for(let l=1;l<r.length-1;l++)s.push(a,a+l,a+l+1)}i(1,4,8,9,5),i(.94,7,6,9,8),i(.91,4,7,8),i(.97,5,9,6);for(let o=0;o<4;o++){const r=(o+1)%4;i(.39,o,o+4,r+4,r)}i(.22,0,1,2,3);const n=new kt;return n.setAttribute("position",new mt(t,3)),n.setAttribute("color",new mt(e,3)),n.setIndex(s),n.computeVertexNormals(),n}function dn(y,t){const s=[],e=[],i=[],n=[],o=t?5:13,r=t?[-.65,.63,1]:[-.65,.09,.22,.34,.55,.69,.78,.94,1];for(let l=-1;l<=1;l++){const c=s.length/3,h=y*8+l*3.7,u=(l===0?1:.72)+.17*Math.cos(h),d=l*.566,m=Math.cos(h*3)*.18;for(const[p,g]of r.entries()){const x=D.smoothstep(g,.66,1);for(let w=0;w<=o;w++){const v=2*Math.PI*(w%o)/o,b=.87+.13*Math.sin(v*4+h)+.092*Math.sin(g*17+h),k=(1-.19*g-.29*x)*b,S=d+.44*Math.cos(v)*k,T=g*u+.18*S+.067*Math.sin(h+v*3+g),z=m+.78*Math.sin(v)*k-.09*g;s.push(S,T,z),i.push(w/o+h,g*.53);const R=.77+.17*Math.cos(v*3+h)+.19*Math.sin(h-g*19);if(e.push(.125*R+.62*x,.105*R+.68*x,.101*R+.77*x),w&&p){const L=s.length/3-1;n.push(L-o-2,L-1,L,L-o-2,L,L-o-1)}}}const f=c+(r.length-1)*(o+1);for(let p=1;p<o-1;p++)n.push(f,f+p+1,f+p)}const a=new kt;return a.setAttribute("position",new mt(s,3)),a.setAttribute("color",new mt(e,3)),a.setAttribute("uv",new mt(i,2)),a.setIndex(n),a.computeVertexNormals(),a}function jl(y){const t=new zs({vertexColors:!0});return t.name="DistantLedge",t.customProgramCacheKey=()=>"projected-ledge",t.onBeforeCompile=s=>{s.uniforms.uViewHeight=y,s.vertexShader=`uniform float uViewHeight;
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
      `)},t}function Vl(y){const t=new ct({vertexColors:!0,roughness:.91,normalMap:y});return t.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace("#include <normal_fragment_maps>",Ts.normal_fragment_maps.replace("vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;",`vec3 face=texture2D(normalMap,vNormalMapUv).rgb;
         vec2 xy=(face.rg-.5)*1.44;
         vec3 mapN=vec3(xy,sqrt(max(.12,1.-dot(xy,xy))));
         diffuseColor.rgb*=.37+1.24*face.b;
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.77,.79,.81),
             smoothstep(.57,.77,face.b+face.g*.28)*.44);`))},t}function Xl(y,t){const s=2*(t+1),e=new kt,i=new yt(new Float32Array(3*s),3),n=new yt(new Float32Array(3*s),3),o=new yt(new Int8Array(s),1),r=[],a=new U,l=new U;for(let c=0;c<=t;c++){y.getPointAt(c/t,a),y.getTangentAt(c/t,l);const h=c*2;for(let u=h;u<=h+1;u++)i.setXYZ(u,a.x,a.y,a.z),n.setXYZ(u,l.x,l.y,l.z),o.setX(u,u===h?-1:1);c<t&&r.push(h,h+1,h+2,h+2,h+1,h+3)}return e.setAttribute("position",i),e.setAttribute("normal",n),e.setAttribute("ropeSide",o),e.setAttribute("railRadius",new mt(new Float32Array(s),1)),e.setIndex(r),e}function Yl(y,t,s){const e=y.find(({geo:x})=>x.attributes.position.count===5472)?.geo;if(!e||!t.length)return;const{position:i,color:n}=e.attributes;if(!n)return;const o=[];for(let x=0;x<i.count;x++)if(!(i.getY(x)<=9.44)){if(Math.abs(Math.abs(i.getX(x))-5.86)>.036||Math.abs(i.getZ(x))>9.32||i.getY(x)>10.42)return;o.push(x)}if(o.length!==480)return;const r=new mt(new Float32Array(n.count*n.itemSize),n.itemSize);for(let x=0;x<n.count;x++)r.setXYZ(x,n.getX(x),n.getY(x),n.getZ(x)),n.itemSize===4&&r.setW(x,n.getW(x));for(const x of o)r.setX(x,-1);e.setAttribute("color",r);const a=[],l=[],c=[],h=[],u=[],d=new U,m=d.clone(),f=d.clone(),p=(x,w,v,b,k,S,T)=>{d.set(w,v,b).applyMatrix4(x),m.set(w,v+k,b+S).applyMatrix4(x),f.subVectors(m,d).normalize();const z=T*Math.hypot(x.elements[0],x.elements[2]),R=c.length;for(const L of[d,m])a.push(L.x,L.y,L.z,L.x,L.y,L.z),l.push(f.x,f.y,f.z,f.x,f.y,f.z),c.push(-1,1),h.push(z,z);u.push(R,R+1,R+2,R+2,R+1,R+3)};for(const[x,w]of t.entries())for(const v of[-5.86,5.86]){const b=s[x]===3?11.13:10.886;p(w,v,b,-9.34,0,18.68,.056),p(w,v,10.38,-9.31,0,18.62,.039);for(let k=-4;k<=4;k++)p(w,v,9.485,2.31*k,b-9.485,0,.04)}const g=new kt;return g.setAttribute("position",new mt(a,3)),g.setAttribute("normal",new mt(l,3)),g.setAttribute("ropeSide",new Vn(c,1)),g.setAttribute("railRadius",new mt(h,1)),g.setIndex(u),g}function Zl(y){const t=new ct({color:2304820,roughness:.43,metalness:.72,transparent:!0,depthWrite:!1,side:Wt,forceSinglePass:!0});return t.onBeforeCompile=s=>{s.uniforms.uBufferHeight=y;const e=`varying vec3 vWire;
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
        normal=right*x+cross(axis,right)*sqrt(1.-x*x);`)},t}function fn(y){const s=new Float32Array(147456),e=new Uint8Array(384*384*4),i=new Uint8Array(e.length),n=a=>{const l=Math.imul(a^a>>>16,73244475);return((l^l>>>16)>>>0)/4294967296};for(let a=0;a<384;a++){const l=Math.floor(a/(y?32:16)),c=Math.floor(n(l*31+48)*384);for(let h=0;h<384;h++){const u=a*384+h,d=(h+c)%(y?64:384),m=a%(y?32:16),f=Math.min(d,(y?64:384)-d,m,(y?32:16)-m),p=n(u*13+324)-.5,g=Math.sin(d*.049+l)*1.4+Math.cos(d*.098+m*.31),x=y?p*.22+Math.sin(h*.27+a*.11)*.06:p*.052+Math.sin(g+m*2.8)*.055+Math.cos(g*.6+m)*.044,w=n(l*863+(y?Math.floor((h+c)%384/64):0)+53),v=(.68+w*.25+x)*(f<1?.41:f<2?.86:1);s[u]=x*.38+Math.min(f/2,1)*(.27+w*.22);const b=Math.min(255,v*255);e[u*4]=b,e[u*4+1]=b*(.94+w*.06),e[u*4+2]=b*(y?1:.89+w*.11),e[u*4+3]=255}}for(let a=0;a<384;a++)for(let l=0;l<384;l++){const c=a*384+l,h=s[a*384+(l+384-1)%384]-s[a*384+(l+1)%384],u=s[(a+384-1)%384*384+l]-s[(a+1)%384*384+l],d=127/Math.sqrt(1+h*h+u*u);i[c*4]=128+h*d,i[c*4+1]=128+u*d,i[c*4+2]=128+d,i[c*4+3]=255}const o=a=>{const l=new he(a,384,384);return l.wrapS=l.wrapT=Bt,l.magFilter=Qt,l.minFilter=ss,l.generateMipmaps=!0,l.anisotropy=4,l.repeat.set(.25,.25),l.needsUpdate=!0,l},r=o(e);return{map:r,normalMap:o(i),roughnessMap:r}}class ql{useHistory=!1;previous={value:null};viewProjection={value:new vt};valid={value:0};boxes={value:new Float32Array(64)};count={value:0};last=new U(1e6,1e6,1e6);candidates=[];set(t,s){this.candidates=t.map(e=>({box:e,base:s(e.x,e.z)-1,dist:1/0})),this.last.setScalar(1e6)}focus(t){if(this.last.distanceToSquared(t)<25)return;this.last.copy(t);let s=1/0;for(const i of this.candidates){const n=i.box;i.dist=(t.x-n.x)**2+(t.z-n.z)**2+(t.y-n.top)**2,s=Math.min(s,i.dist)}if(this.count.value=0,s>205**2)return;this.candidates.sort((i,n)=>i.dist-n.dist);const e=this.boxes.value;for(const{box:i,base:n,dist:o}of this.candidates){if(o>235**2||this.count.value>=8)break;const r=8*this.count.value++;e[r]=i.x,e[r+1]=i.z,e[r+2]=i.w,e[r+3]=i.d,e[r+4]=i.c,e[r+5]=i.s,e[r+6]=n,e[r+7]=i.top}}}const Kl=`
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
`,$l=`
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
  }`;function pn(y,t,s,e=!1){const i=y.name==="CoffeeRoom";if(i){const n=new Qi().load(xt("/textures/coffee.webp"));n.colorSpace=Gt,n.anisotropy=2,y.map=n}y.name="AlpineGlass",y.roughness=.234,y.metalness=.085,y.envMapIntensity=.15,y.emissive.setScalar(0),y.customProgramCacheKey=()=>(i?"window-cafe":e?"window-bays":"window-grid")+(s.useHistory?"-reproject":""),y.onBeforeCompile=n=>{if(i&&(n.fragmentShader=n.fragmentShader.replace("#include <map_fragment>","").replace("#include <map_pars_fragment>",`#include <map_pars_fragment>
`+$l+`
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
      `),n.fragmentShader=o+n.fragmentShader}n.uniforms.uWinter={value:to()},n.uniforms.uWindowNight=t,n.uniforms.uSunlitWalls=s.boxes,n.uniforms.uWallCount=s.count,s.useHistory&&(n.uniforms.uPaneScene=s.previous,n.uniforms.uPaneVP=s.viewProjection,n.uniforms.uPaneReady=s.valid,n.uniforms.uPaneDEM=_t.uTlHeight,n.uniforms.uPaneBounds=_t.uTlBounds),n.fragmentShader=eo+(s.useHistory?Kl:"")+`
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
        #include <opaque_fragment>`)}}function _o(y){y.onBeforeCompile=t=>{t.vertexShader=t.vertexShader.replace("#include <begin_vertex>",`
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
    `),t.uniforms.uRoofGrain={value:As()},t.fragmentShader=`uniform sampler2D uRoofGrain;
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
      `)}}class Ql{reflections=new ql;wood=fn(!1);masonry=fn(!0);night={value:0};shared=new Map;setNightFactor(t){this.night.value=D.smoothstep(t,.12,.85)}prepare(...t){for(const s of t)s.traverse(e=>{if(!(e instanceof et))return;const i=e.material;if(this.shared.has(i.name)){e.material=this.shared.get(i.name);return}i.name==="AlpineCedar"&&Object.assign(i,this.wood),i.name==="AlpineMasonry"&&Object.assign(i,this.masonry),i.name==="AlpineFinish"&&_o(i),i.name==="AlpineGlass"&&pn(i,this.night,this.reflections,!0),this.shared.set(i.name,i)})}decorate(t,s){_o(s.snowCap);const e=[s.timberWarm,s.timberDark,s.museumBrown,s.woodDeck],i=[s.stonePlinth,s.brickRed];for(const n of e)Object.assign(n,this.wood);for(const n of i)Object.assign(n,this.masonry);for(const n of[s.glassWarm,s.glassTeal,s.coffeeRoom])n&&pn(n,this.night,this.reflections);t.traverse(n=>{if(!(n instanceof et)||![...e,...i].includes(n.material))return;const o=n.geometry,{position:r,normal:a,uv:l}=o.attributes;for(let c=0;c<r.count;c++)l.setXY(c,Math.abs(a.getX(c))>.65?r.getZ(c):r.getX(c),Math.abs(a.getY(c))>.65?r.getZ(c):r.getY(c));n.receiveShadow=!0})}}function Jl(y){const t=new Map;for(const s of y.children){if(!(s instanceof et)||Array.isArray(s.material))continue;const e=t.get(s.material)??[];e.push(s),t.set(s.material,e)}for(const[s,e]of t){if(e.length<2)continue;const i=e.map(r=>{r.updateMatrix();const a=r.geometry;return(a.index?a.toNonIndexed():a.clone()).applyMatrix4(r.matrix)}),n=pe(i);if(!n)continue;const o=new et(n,s);o.castShadow=e.some(r=>r.castShadow),o.receiveShadow=!0,y.remove(...e),y.add(o)}}function ts(y,t,s,e,i,n,o=.56){const r=Math.cos(e),a=Math.sin(e);let c=y.getBaseHeight(t,s);for(const h of[n,0,-n])for(const u of[-i,0,i]){const d=y.getBaseHeight(t+u*r+h*a,s-u*a+h*r);c=Math.max(c,d-(u===0&&h>0?Math.min(.08,o):o))}return c}function ca(y,t,s,e,i){return ts(y,t,s,e,5.2*i,10.3*i,-.14)}function tc(){const t=new Uint8Array(1048576),s=new Uint8Array(512*512);let e=37302;const i=()=>((e=Math.imul(e,1664525)+1013904223)>>>0)/4294967296;for(let o=0;o<77;o++){const a=(o%2?-1:1)*(2.09+i()*2.23),l=.34+i()*.24,c=(i()-.48)*.084,h=(i()-.5)*.077,u=9.17+i()*1.3,d=i()*6.28,m=i()>.53?1:-1;for(let f=-10;f<=24;f++){const p=f%2===0?m:-m,g=f*l,x=u+g+.11*i(),w=a+g*c+Math.max(g,0)**2*h+p*(.08+.069*i())+.12*Math.sin(g*1.5+d),v=c+Math.max(0,g)*h*2+p*(.15+i()*.23),b=Math.cos(v),k=Math.sin(v),S=(.5+w/16)*512,T=(x-3)/16*512;for(let z=Math.max(0,Math.floor(T)-6);z<=Math.min(511,T+6);z++)for(let R=Math.max(0,Math.floor(S)-6);R<=Math.min(511,S+6);R++){const L=(R-S)*b-(z-T)*k,M=m*((R-S)*k+(z-T)*b),A=Math.abs(M),P=Math.abs(L);if(A>5.6||P>2.15-.026*A*A||Math.abs(M+1.2)<.71)continue;const F=Math.abs(Math.sin(M*1.84))>.43&&P>.4,E=z*512+R;s[E]=Math.min(255,s[E]+(F?69:24)+i()*47)}}}for(let o=0;o<512;o++){const r=3+(o+.5)*16/512;for(let a=0;a<512;a++){const l=(a+.5)*16/512-8,c=o*512+a,h=s[c]/255,u=D.smoothstep(Math.abs(Math.abs(l)-3.27),.4,2.03),d=.42*Math.cos(l*3.47+r*1.587)+.21*Math.sin(6.41*l-4.03*r)+.23*Math.cos(13.22*r+12.61*l)+.26*Math.sin(l*1.27-r*1.72),m=i()-.5,f=1-D.smoothstep(Math.abs(l),5.66,6.68),p=D.smoothstep(r,3.25,6.8)*(1-D.smoothstep(r+.63*d+Math.sin(l)*.68,10.36,15.7))*f,g=r-10.24,x=D.smoothstep(g+.27*d+.13*m,-.31,.24),w=D.smoothstep(g*.23+.34*u+.44*d+.51*m,-.46,.12),v=D.lerp((.68*w+.58*h)*(.74+.26*m),(.11+.42*h+.116*d+.08*m)*(1-.63*u),x),b=D.lerp(.57+.15*d+.2*m-.14*h,.29+.12*d+.13*m-.18*h,x),k=255*D.clamp(b,.07,.88);t.set([k*.88,k*.92,k,255*p*D.clamp(v,0,1)],c*4)}}const n=new he(t,512,512);return n.magFilter=Qt,n.minFilter=ss,n.generateMipmaps=!0,n.needsUpdate=!0,n}class ec{p=[];uv=[];ix=[];add(t,s,e,i,n,o){const r=this.p.length/3,a=t.clone().invert(),l=new U,c=(u,d,m)=>{this.uv.push(.5+(o?-1:1)*u/16,(-m-3)/16),l.set(u,d,m).applyMatrix4(t),this.p.push(l.x,l.y,l.z)};for(let u=i;u<s.length;u+=3)l.fromArray(s,u).applyMatrix4(a),c(l.x,l.y,l.z);for(let u=n;u<e.length;u++)this.ix.push(r+e[u]-i/3);const h=this.p.length/3;for(const u of[-3,-10.17])for(const d of[-6.67,6.67])c(d,.383,u);this.ix.push(h,h+1,h+2,h+2,h+1,h+3)}mesh(){const t=new kt;t.setAttribute("position",new mt(this.p,3)),t.setAttribute("uv",new mt(this.uv,2)),t.setIndex(this.ix),t.computeVertexNormals();const s=new zs({map:tc(),transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),e=new et(t,s);return e.receiveShadow=!0,e}}function sc(y,t,s,e=!1){const i=[],n=[],o=[],r=[],a=[],l=new ec,c=[],h=new ht,u=new U,d=new wt,m=(T,z)=>{i.push(T.x,T.y,T.z),n.push(z.r,z.g,z.b)};for(const[T,z]of t.entries()){const R=z.elements[12]*.817+z.elements[14]*.32,L=Math.hypot(z.elements[0],z.elements[2]),M=z.elements[13],A=r.length,P=a.length;y.aprons.add(z,y,r,a),l.add(z,r,a,A,P,T%2===1),c.push({first:A/3,last:r.length/3});const F=r.length/3,E=200,I=[[-.27,.83],[.01,.98],[.105,1],[.19,.88],[.32,.48],[.46,.15],[.63,.04],[.94,0]];for(let W=0;W<E;W++){const j=W<40?-1+W/20:W<100?1:W<140?1-(W-100)/20:-1,K=W<40?-1:W<100?-1+(W-40)/30:W<140?1:1-(W-140)/30,$=W*Math.PI*2/E,Y=.5+.24*Math.sin($*5+R)+.17*Math.sin($*12+R*7)+.09*Math.sin($*29);u.set(j*6.72,0,K*10.24).applyMatrix4(z);const tt=M+.29*L-y.getBaseHeight(u.x,u.z),st=.52+.48*Math.cos(3*$+R),it=.26+.74*Y+.26*st+.09*Math.cos(61*$),nt=(K===-1?D.smoothstep(Math.abs(j),.68,.96):1)*Math.max(.025,Math.min(it,tt*.94+.055))*Math.max(tt>.48?.97:.34,Math.abs(j)),ot=.79+Y*.33+st*.22;for(const[lt,ft]of I){const dt=.029*Math.cos($*37+lt*12)+.016*Math.sin($*55+lt*29);u.set(j*(6.72+lt*ot+dt),0,K*(10.25+lt*ot+dt)).applyMatrix4(z);const pt=y.getBaseHeight(u.x,u.z);u.y=pt+ft*(nt+dt)-(ft===0?.085:.003),r.push(u.x,u.y,u.z)}const rt=F+W*I.length,ut=F+(W+1)%E*I.length;for(let lt=0;lt<I.length-1;lt++)a.push(rt+lt,ut+lt,rt+lt+1,rt+lt+1,ut+lt,ut+lt+1)}const C=(W,j,K,$,Y,tt,st)=>{const it=i.length/3;st===-1?d.setRGB(-1,0,0):d.setHex(st);for(let at=0;at<h.attributes.position.count;at++)u.fromBufferAttribute(h.attributes.position,at),u.set(W+u.x*$,j+u.y*Y,K+u.z*tt).applyMatrix4(z),m(u,d);for(const at of h.index.array)o.push(it+at)},B=s[T],N=5267301,H=15003126,V=2306107,O=B%2?1:-1,_=[9383194,2315117,10443305,2382182][B],Z=[1,3,2,2][B],X=B===3||B===0?1:-1;for(const W of[-1,1]){const j=X*1.49*(4-.5*Z),K=Z*1.49-.12;C(j,7.95,W*10.39,K,2.05,.074,V);const $=[6,9,8,11][B];for(let Y=0;Y<$;Y++){const tt=7.057+1.76*Y/($-1);C(j,tt,W*10.449,K-.07,.99/$,.091,[12825501,7635856,11835255,3822937][B])}if(C(j,6.958,W*10.461,K+.13,.128,.232,N),C(j,7.04,W*10.477,K+.09,.049,.164,H),C(0,6.36,W*10.371,12.91,.52,.035,_),C(X*6.031,7.712,W*10.45,.69,2.484,.19,_),C(-X*6.031,7.712,W*10.45,.69,2.484,.19,_),B===3||B===0){const Y=(8-Z)*1.49;C(-X*Z*.745,7.61,W*10.405,Y,.093,.14,N),C(-X*Z*.745,7.68,W*10.432,Y,.054,.124,H)}}if(B!==0)for(const W of[-1,1])C(W*6.439,6.34,0,.046,.51,20.77,_),C(W*6.504,8.89,0,.16,.38,20.64,_);const J=r.length/3,Q=64,q=6;for(let W=0;W<=q;W++)for(let j=0;j<=Q;j++){const K=13.4*(j/Q-.5),$=W/q,Y=.53+.27*Math.cos(K*2.21+R)+.093*Math.sin(K*9.28+R*1.4)+.093*Math.cos(K*13.5)+.05*Math.sin(K*5.1),tt=D.smoothstep(Math.abs(Math.abs(K)-3.28),.44,2.37),st=.12+(.35+1.48*tt)*Y+.89*Math.pow(Math.abs(K)/6.7,9),it=.316+(1-$)*(.092+.147*tt*Y)+.031*Math.sin(K*13.29+$*8.7)*Y*$;if(u.set(K,it,-10.36+$*st).applyMatrix4(z),r.push(u.x,u.y,u.z),W&&j){const at=J+W*(Q+1)+j;a.push(at-Q-2,at-1,at,at-Q-2,at,at-Q-1)}}for(let W=0;W<8;W++){const j=W*27.1+R,K=Math.cos(j)*.46+.37*Math.sin(W*43.93+R*7);if(K<[.08,.3,-.06,.42][B]||W===(X===1?7:0))continue;const $=.19+1.72*K,Y=(W-3.5)*1.49;C(Y,8.9-$*.5,-10.285,1.32,$,.019,[12423776,8028813,9664083,2244684][B]),C(Y,8.9-$,-10.302,1.34,.044,.042,V)}const G=[5588796,3167085,9130028,2373695][B];if(B===3||B===1){C(0,3.36,-9.43,3.34,.21,1.77,G),C(0,3.49,-9.49,3.42,.081,1.77,H);for(const W of[-1.41,1.41])C(W,1.82,-10.18,.083,2.96,.081,N);C(0,3.08,-10.25,2.77,.42,.085,G),C(0,3.24,-10.31,2.51,.036,.048,11967850)}else for(const W of[-1.47,1.47])for(let j=0;j<5;j++)C(W,.69+.31*j,-9.23,.124,.24,2.12,G);for(const W of[-1,1]){for(let j=0;j<10;j++){const K=(j-4.5)*1.33,$=W*10.25;u.set(K,0,$).applyMatrix4(z);const Y=(M-y.getBaseHeight(u.x,u.z))/L+.29;Y<.21||(C(K,.015-Y*.5,$,1.3,Y+.47,.118,j%3===0?6842984:7632501),j%4===1&&C(K,.245-Y*.38,$+W*.053,.08,Y*.8,.09,5463653))}if(B===1||B===2){C(0,8.94,W*10.31,12.7,.25,.15,B===2?10642485:3167085);for(let j=-3;j<=3;j++)C(j*1.49,8.13,W*10.35,.18,1.77,.071,N)}}if(B<2){C(O*6.16,3,-.2,.214,5.27,18.48,N),C(O*6.29,3.42,-.2,.057,2.59,17.88,2506062);for(let W=-5;W<=5;W++)C(O*6.35,3.24,W*1.65,.142,4.82,.12,10200488);C(O*6.36,4.98,-.19,.59,.21,18.51,H)}if(B===3){const j=Y=>{const tt=Y/44*2-1;return[6.54*tt,9.51+1.72*(1-tt*tt)]};for(const Y of[-1,1]){const tt=i.length/3;for(let st=0;st<=44;st++){const[it,at]=j(st);for(const nt of[9.33,at+.066])u.set(it,nt,Y*10.41).applyMatrix4(z),m(u,d.setHex(st%5===0?5662569:4411477));if(st){const nt=tt+st*2;Y>0?o.push(nt-2,nt,nt-1,nt,nt+1,nt-1):o.push(nt-2,nt-1,nt,nt,nt-1,nt+1)}}C(0,9.22,Y*10.46,13.02,.28,.113,2708072);for(let st=-4;st<=4;st++){C(st*.92,9.93,Y*10.44,.88,.46,.056,V);for(let it=0;it<4;it++)C(st*.92,9.79+it*.1,Y*10.49,.83,.046,.08,N)}}const K=i.length/3,$=18;for(let Y=0;Y<=$;Y++)for(let tt=0;tt<=44;tt++){const[st,it]=j(tt),at=(Y/$-.5)*20.97,nt=.5+.26*Math.sin(st*1.3+at*.24+R)+.19*Math.sin(.65*at-st*.6)+.07*Math.sin(Y*71+tt*32),ot=Math.pow(Math.abs(st)*.152,7)*(.023+.17*nt),rt=.095+.24*nt+ot;if(u.set(st,it+rt,at).applyMatrix4(z),m(u,d.setHex(H).multiplyScalar(.82+.23*nt)),!tt||!Y)continue;const ut=K+Y*45+tt;o.push(ut-44-2,ut-1,ut,ut-44-2,ut,ut-44-1)}for(const Y of[-1,1]){let tt=K+(Y>0?$*45:0);const st=tt;for(let it=0;it<3;it++){const at=i.length/3;for(let nt=0;nt<=44;nt++){const[ot,rt]=j(nt),ut=.5+.29*Math.sin(ot*1.22+R)+.14*Math.sin(ot*4.51+Y);u.fromArray(i,3*(st+nt));const lt=z.elements[13]+(rt+.025)*L;u.y=lt+(u.y-lt)*[.82,.34,-.24][it];const ft=Y*[.124,.16,-.09][it]*(.61+ut*.63);if(u.x+=z.elements[8]*ft,u.z+=z.elements[10]*ft,m(u,d.setHex(H).multiplyScalar((.91+.14*ut)*(1-.17*it))),!nt)continue;const dt=tt+nt,pt=at+nt;Y>0?o.push(dt-1,pt-1,dt,dt,pt-1,pt):o.push(dt-1,dt,pt-1,dt,pt,pt-1)}tt=at}}for(const Y of[-1,1])C(Y*6.43,9.46,0,.26,.42,20.96,N),C(Y*6.47,9.71,0,.31,.113,20.99,H),C(Y*6.41,8.91,0,.17,.3,20.8,2708072);C(1.85,11.31,1.6,1.64,.43,6.65,N),C(1.85,11.56,1.6,1.72,.18,6.78,H);for(let Y=0;Y<4;Y++)C(1.85,11.27+Y*.071,-1.74,1.49,.044,.09,V)}else{const W=i.length/3,j=20,K=34;for(let Y=0;Y<=K;Y++)for(let tt=0;tt<=j;tt++){const st=(tt/j-.5)*13.18,it=(Y/K-.5)*21.07,at=!Y||!tt||Y===K||tt===j,nt=.45+.22*Math.sin(.71*st+R+.23*it)+.18*Math.cos(.85*it-.51*st)+.1*Math.sin(2.5*st+.39*it)+.06*Math.cos(4*it+.31*st),ot=tt===1||tt===j-1||Y===1||Y===K-1?.076*nt:0,rt=at?9.37+.12*nt:9.545+.19*nt+ot,ut=at?.063*(nt-.34):0;if(u.set(st+ut*Math.sign(st),rt,it+ut*Math.sign(it)).applyMatrix4(z),m(u,d.setHex(H).multiplyScalar(.91+.14*nt)),!tt||!Y)continue;const lt=W+Y*(j+1)+tt;o.push(lt-j-2,lt-1,lt,lt-j-2,lt,lt-j-1)}for(const[Y,tt,st]of[[W,1,j],[W+j,j+1,K],[W+K*(j+1)+j,-1,j],[W+K*(j+1),-j-1,K]]){let it=0;for(let at=0;at<=st;at++){const nt=Y+at*tt,ot=i.length/3;u.fromArray(i,3*nt),u.y=M+(9.27+.06*Math.sin(at*2+R))*L,m(u,d.setHex(11452109)),at&&o.push(nt-tt,nt,ot,nt-tt,ot,it),it=ot}}const $=[2,1,3,2][B];for(let Y=0;Y<$;Y++){const tt=O*(B===3&&Y?-3.6:3.6),st=(Y-($-1)/2)*(B===2?4:8.1)+Math.sin(R)*1.3,it=.58+B*.18;C(tt,9.52+it*.5,st,2.36,it,3.08,N);for(const at of[-1,1]){C(tt,9.5+it*.52,st+at*1.548,2.09,it*.72,.031,V);for(let nt=0;nt<4;nt++)C(tt,9.53+it*(.19+nt*.17),st+at*1.58,2.11,.041,.08,8030867)}C(tt,9.54+it,st,2.57,.08,3.31,V),C(tt,9.62+it,st,2.53,.115,3.29,H),C(tt*.58,9.75,st,.86,.42,.82,N)}C(O*1.76,9.72,0,.52,.33,13,N),C(O*1.76,9.905,0,.54,.067,13.11,H);for(let Y=0;Y<2+B;Y++){const tt=(Y-(1+B)*.5)*3.24,st=O*(B===3?-.45:-2.61);C(st,9.615,tt,3.37,.21,2.53,V),C(st,9.74,tt,3.26,.148,2.43,B===1?4545641:H)}}for(const W of[-1,1]){const j=W*5.86,K=B===3?11.13:10.886;C(j,K,0,.104,.103,18.68,e?-1:4741472);for(let $=-4;$<=4;$++){const Y=$*2.31;C(j,(10.38+K)*.5,Y,.082,K-10.38,.082,e?-1:N),C(j,K-.067,Y,.137,.138,.153,V),B===3&&C(j,10.173,Y,.221,.083,.243,N)}B===3&&C(j,10.161,0,.149,.146,18.785,3556938)}if(B===3||B===1){const W=B===3?3101544:9589802;C(0,1,-9.673,2.65,.97,.11,W),C(0,3.34,-9.76,3.06,.32,.41,W),C(0,3.16,-9.81,2.83,.052,.21,15389612);for(let j=-5;j<=5;j++)C(j*.235,1.01,-9.745,.038,.94,.07,N)}for(const W of[-1,1])C(W*1.31,1,-9.9,.137,1.24,.14,15838261),C(W*1.31,1.42,-9.9,.144,.137,.145,V),C(W*5.8,1.21,-9.58,.8,1.67,.32,B%2?3241352:10958886),C(W*5.8,1.86,-9.76,.71,.11,.07,15655095);for(const W of[-1,1]){const j=W*3.31;for(const K of[-1,1]){const $=j+K*.985;C($,.472,-8.94,.326,.18,1.84,V),C($,.966,-8.94,.193,1.04,1.54,N),C($,1.524,-8.94,.247,.128,1.63,9345182),C($,1.71,-9.55,.29,.321,.233,V),C($,1.74,-9.671,.216,.15,.022,3492436),C($,1.626,-9.677,.246,.042,.025,W===1?9030816:14762283),C($,.986,-9.74,.188,.83,.115,W===1?1926020:12008234),C($,1.87,-9.55,.295,.04,.241,H);const Y=$-K*.2;for(const tt of[-8.19,-6.83])C(Y,.948,tt,.072,1.125,.077,N);C(Y,1.517,-7.5,.098,.081,1.51,12360278)}C(j,.392,-9.91,1.86,.02,.133,14068571);for(let K=-4;K<=4;K++)C(j+K*.197,.395,-9.79,.112,.018,.054,10330780)}for(const W of[-1,1]){C(W*6.18,3.17,-7.82,.13,5.49,.13,9082261),C(W*6.32,3.17,-7.82,.055,5.49,.081,V);for(let j=0;j<6;j++)C(W*6.22,.7+j,-7.82,.32,.039,.18,V);C(W*3.38,.273,-10.26,5.63,.129,.074,13086066)}}h.dispose();const f=new kt;f.setAttribute("position",new mt(i,3)),f.setAttribute("color",new mt(n,3)),f.setIndex(o),f.computeVertexNormals();const p=new et(f,new ct({vertexColors:!0,roughness:.89}));_o(p.material),p.castShadow=p.receiveShadow=!0;const g=new kt;g.setAttribute("position",new mt(r,3)),g.setIndex(a),g.computeVertexNormals();const x=l.mesh(),w=g.attributes.normal,v=new U,b=new U;let k=0;for(const{first:T,last:z}of c){for(let R=T;R<z;R++,k++){const L=r[R*3],M=r[R*3+2],A=r[R*3+1]-y.getBaseHeight(L,M);if(A>.29)continue;v.set(y.getBaseHeight(L-1,M)-y.getBaseHeight(L+1,M),2,y.getBaseHeight(L,M-1)-y.getBaseHeight(L,M+1)).normalize();const P=1-D.smoothstep(A,.026,.29);b.fromBufferAttribute(w,R).lerp(v,P).normalize(),w.setXYZ(R,b.x,b.y,b.z),x.geometry.attributes.normal.setXYZ(k,b.x,b.y,b.z)}k+=4}const S=new et(g,y.mesh.material);return S.receiveShadow=!0,[p,S,x]}function Ho(y){switch(y){case"service":return 1.76;case"unclassified":case"residential":return 2.51;case"trunk":return 5.8;case"secondary":return 4.38;default:return 3.3}}function ic(y,t){let s=54102;const e=()=>((s=Math.imul(s,1664525)+1013904223)>>>0)/4294967296,i=new Map,n=(a,l)=>Math.floor(a/48)*65536+Math.floor(l/48),o=y.flatMap(({kind:a,pts:l})=>{const c=[];for(let h=1;h<l.length;h++){const[u,,d]=l[h-1],[m,,f]=l[h],p=Math.hypot(u-m,d-f);if(p<.01)continue;const g=Ho(a)+1.42,x={x:u,z:d,d:p,c:(m-u)/p,s:(f-d)/p,r:g};for(let v=Math.floor((Math.min(u,m)-g)/48);v<=Math.floor((Math.max(u,m)+g)/48);v++)for(let b=Math.floor((Math.min(d,f)-g)/48);b<=Math.floor((Math.max(d,f)+g)/48);b++){const k=v*65536+b;i.has(k)||i.set(k,[]),i.get(k).push(x)}if(p<33||Math.max(Math.abs(u),Math.abs(d))>3330)continue;const w=Math.abs(u-1070)<350&&Math.abs(d+1390)<245;c.push({x:u,z:d,d:p,c:(m-u)/p,s:(f-d)/p,r:Ho(a),rank:e()+(w?1:0)})}return c}).sort((a,l)=>l.rank-a.rank);let r=0;for(const{x:a,z:l,d:c,c:h,s:u,r:d}of o){const m=7.34+5.8*e(),f=Math.min(3+Math.floor(e()*7),Math.floor((c-19)/m)),p=(e()>.5?-1:1)*(d+3.3+e()*4.4),g=10+(c-20-(f-1)*m)*e(),x=.84+e()*.53,w=e()<.39,v=e()*6.283,b=f*m;for(let k=0;k<f;k++){const S=k*m/b*4.1+v,T=g+m*k+(w?.97:3.8)*(e()-.5),z=w?.45*e():1.67+1.41*Math.sin(S)+2.3*e(),R=p+z*Math.sign(p);if(e()<(w?.08:.21))continue;const L=a+h*T-u*R,M=l+u*T+h*R;if(i.get(n(L,M))?.some(P=>{const F=L-P.x,E=M-P.z,I=Math.max(0,Math.min(P.d,F*P.c+E*P.s));return(F-P.c*I)**2+(E-P.s*I)**2<P.r**2}))continue;const A=w?.71+.51*e():.41+.76*e()+.09*Math.cos(S);if(t(L,M,x*A,e()*Math.PI*2)&&r++,r>=1380)return}}}function go(y,t,s,e,i,n){const o=y.image.width,r=t/o,a=y.image.data;for(const l of s){const c=l.elements,h=o*.5+c[12]/r-.5,u=o*.5+c[14]/r-.5,d=Math.hypot(c[0],c[2],c[8],c[10])*.7071*i,m=Math.hypot(.83,d/r),f=n*Math.min(1,d/(.42*r)),p=2*e*Math.abs(c[5])*f;for(let g=Math.max(0,Math.ceil(u-m));g<=Math.min(o-1,u+m);g++)for(let x=Math.max(0,Math.ceil(h-m));x<=Math.min(o-1,h+m);x++){const w=1-((x-h)**2+(g-u)**2)/(m*m);if(w<=0)continue;const v=(g*o+x)*2;a[v]=Math.max(a[v],Math.round(61*f*w)),a[v+1]=Math.max(a[v+1],Math.min(255,Math.round(p*Math.sqrt(w))))}}y.needsUpdate=!0}function oc(y,t,s,e){const i=t?1024:2048,n=new Uint8Array(i*i*2),o=y/i,r=y*.5,a=m=>Math.max(0,Math.floor((m+r)/o)),l=m=>Math.min(i,Math.ceil((m+r)/o));function c(m,f,p,g,x,w,v,b,k=0){const S=Math.abs(x)*p+Math.abs(w)*g+v,T=Math.abs(w)*p+Math.abs(x)*g+v,z=l(m+S),R=l(f+T),L=a(m-S);for(let M=a(f-T);M<R;M++){const A=(M+.5)*o-r-f;for(let P=L;P<z;P++){const F=(P+.5)*o-r-m,E=Math.max(Math.abs(F*x-A*w)-p,0),I=Math.max(Math.abs(F*w+A*x)-g,0),C=Math.max(0,1-(E*E+I*I)/(v*v)),B=(M*i+P)*2;n[B]=Math.max(n[B],b*C*C),k&&E*E+I*I<o*o*.14&&(n[B+1]=Math.max(n[B+1],Math.min(255,Math.round(k*2))))}}}const h=new Map,u=([m,,f])=>Math.round(m/3)+"/"+Math.round(f/3);for(const{pts:m}of s.roads)for(const f of m)h.set(u(f),(h.get(u(f))??0)+1);for(const{kind:m,pts:f}of s.roads){if(f.length<2)continue;const p=m==="service"||m==="residential"||m==="unclassified",g=Ho(m),x=h.get(u(f[0]))===1,w=h.get(u(f[f.length-1]))===1,v=[0];for(let S=1;S<f.length;S++)v.push(v[S-1]+Math.hypot(f[S][0]-f[S-1][0],f[S][2]-f[S-1][2]));const b=v[v.length-1],k=Math.min(b*.39,74);for(let S=1;S<f.length;S++){const[T,,z]=f[S-1],[R,,L]=f[S],M=v[S]-v[S-1];if(M<.1)continue;const A=(R-T)/M,P=(z-L)/M,F=Math.ceil(M/13),E=M/F;for(let I=0;I<F;I++){const C=(I+.5)*E,B=v[S-1]+C,N=Math.min(1,x?B/k:1,w?(b-B)/k:1),H=T+C*A,V=z-C*P,O=.13*Math.sin(H*.025+V*.013)+.074*Math.sin(H*.041-V*.043),_=.86-.061*Math.sin(B*.086+z)+O,Z=(.09+.91*N*N*(3-2*N))*_*(p?.81:1),X=p?1.64:2.65;c(H,V,E*.5,g+X,A,P,2.7+o*.53,(p?62:77)*Z),c(H,V,E*.5,g+.42+O*1.27,A,P,o*.83,166*Z);for(const J of[-1,1])c(H+J*P*g*.46,V+J*A*g*.46,E*.5,g*.31,A,P,o*.54,Math.min(249,239*Z))}}}for(const[m,,f,p,g,x,w]of s.buildings){const v=Math.cos(w),b=-Math.sin(w),k=.68+.29*Math.sin(.087*m+.047*f);c(m,f,p*.5,x*.5,v,b,Math.min(6.5,2.8+.18*g),161,g);const T=(Math.sin(.69*m+1.1*f)>0?1:-1)*(Math.min(p,x)*.5+6),z=m+T*(p>x?b:v),R=f+T*(p>x?v:-b),L=Math.max(p,x)*.5+5;c(z,R,p>x?L:3.7,p>x?3.7:L,v,b,7,156*k)}for(const m of e){const f=.68+.29*Math.cos(.11*m.x+.19*m.z),p=m.owner.startsWith("station-"),g=p?-1:1;c(m.x,m.z,m.w,m.d,m.c,m.s,2.46,83);const x=g*(m.d+1.24);c(m.x+x*m.s,m.z+x*m.c,m.w*(p?.78:.48),1.8,m.c,m.s,3.3+f*2.4,(p?111:87)*f)}const d=new he(n,i,i,or);return d.magFilter=Qt,d.minFilter=Hn,d.generateMipmaps=!0,d.anisotropy=t?1:2,d.needsUpdate=!0,d}class oo extends nr{constructor(t){super(t),this.dracoLoader=null,this.ktx2Loader=null,this.meshoptDecoder=null,this.pluginCallbacks=[],this.register(function(s){return new cc(s)}),this.register(function(s){return new hc(s)}),this.register(function(s){return new wc(s)}),this.register(function(s){return new yc(s)}),this.register(function(s){return new bc(s)}),this.register(function(s){return new dc(s)}),this.register(function(s){return new fc(s)}),this.register(function(s){return new pc(s)}),this.register(function(s){return new mc(s)}),this.register(function(s){return new lc(s)}),this.register(function(s){return new gc(s)}),this.register(function(s){return new uc(s)}),this.register(function(s){return new xc(s)}),this.register(function(s){return new vc(s)}),this.register(function(s){return new ac(s)}),this.register(function(s){return new Mc(s)}),this.register(function(s){return new Sc(s)})}load(t,s,e,i){const n=this;let o;if(this.resourcePath!=="")o=this.resourcePath;else if(this.path!==""){const l=gi.extractUrlBase(t);o=gi.resolveURL(l,this.path)}else o=gi.extractUrlBase(t);this.manager.itemStart(t);const r=function(l){i?i(l):console.error(l),n.manager.itemError(t),n.manager.itemEnd(t)},a=new Xn(this.manager);a.setPath(this.path),a.setResponseType("arraybuffer"),a.setRequestHeader(this.requestHeader),a.setWithCredentials(this.withCredentials),a.load(t,function(l){try{n.parse(l,o,function(c){s(c),n.manager.itemEnd(t)},r)}catch(c){r(c)}},e,r)}setDRACOLoader(t){return this.dracoLoader=t,this}setKTX2Loader(t){return this.ktx2Loader=t,this}setMeshoptDecoder(t){return this.meshoptDecoder=t,this}register(t){return this.pluginCallbacks.indexOf(t)===-1&&this.pluginCallbacks.push(t),this}unregister(t){return this.pluginCallbacks.indexOf(t)!==-1&&this.pluginCallbacks.splice(this.pluginCallbacks.indexOf(t),1),this}parse(t,s,e,i){let n;const o={},r={},a=new TextDecoder;if(typeof t=="string")n=JSON.parse(t);else if(t instanceof ArrayBuffer)if(a.decode(new Uint8Array(t,0,4))===ha){try{o[Tt.KHR_BINARY_GLTF]=new kc(t)}catch(h){i&&i(h);return}n=JSON.parse(o[Tt.KHR_BINARY_GLTF].content)}else n=JSON.parse(a.decode(t));else n=t;if(n.asset===void 0||n.asset.version[0]<2){i&&i(new Error("THREE.GLTFLoader: Unsupported asset. glTF versions >=2.0 are supported."));return}const l=new _c(n,{path:s||this.resourcePath||"",crossOrigin:this.crossOrigin,requestHeader:this.requestHeader,manager:this.manager,ktx2Loader:this.ktx2Loader,meshoptDecoder:this.meshoptDecoder});l.fileLoader.setRequestHeader(this.requestHeader);for(let c=0;c<this.pluginCallbacks.length;c++){const h=this.pluginCallbacks[c](l);h.name||console.error("THREE.GLTFLoader: Invalid plugin found: missing name"),r[h.name]=h,o[h.name]=!0}if(n.extensionsUsed)for(let c=0;c<n.extensionsUsed.length;++c){const h=n.extensionsUsed[c],u=n.extensionsRequired||[];switch(h){case Tt.KHR_MATERIALS_UNLIT:o[h]=new rc;break;case Tt.KHR_DRACO_MESH_COMPRESSION:o[h]=new Tc(n,this.dracoLoader);break;case Tt.KHR_TEXTURE_TRANSFORM:o[h]=new Pc;break;case Tt.KHR_MESH_QUANTIZATION:o[h]=new zc;break;default:u.indexOf(h)>=0&&r[h]===void 0&&console.warn('THREE.GLTFLoader: Unknown extension "'+h+'".')}}l.setExtensions(o),l.setPlugins(r),l.parse(e,i)}parseAsync(t,s){const e=this;return new Promise(function(i,n){e.parse(t,s,i,n)})}}function nc(){let y={};return{get:function(t){return y[t]},add:function(t,s){y[t]=s},remove:function(t){delete y[t]},removeAll:function(){y={}}}}const Tt={KHR_BINARY_GLTF:"KHR_binary_glTF",KHR_DRACO_MESH_COMPRESSION:"KHR_draco_mesh_compression",KHR_LIGHTS_PUNCTUAL:"KHR_lights_punctual",KHR_MATERIALS_CLEARCOAT:"KHR_materials_clearcoat",KHR_MATERIALS_DISPERSION:"KHR_materials_dispersion",KHR_MATERIALS_IOR:"KHR_materials_ior",KHR_MATERIALS_SHEEN:"KHR_materials_sheen",KHR_MATERIALS_SPECULAR:"KHR_materials_specular",KHR_MATERIALS_TRANSMISSION:"KHR_materials_transmission",KHR_MATERIALS_IRIDESCENCE:"KHR_materials_iridescence",KHR_MATERIALS_ANISOTROPY:"KHR_materials_anisotropy",KHR_MATERIALS_UNLIT:"KHR_materials_unlit",KHR_MATERIALS_VOLUME:"KHR_materials_volume",KHR_TEXTURE_BASISU:"KHR_texture_basisu",KHR_TEXTURE_TRANSFORM:"KHR_texture_transform",KHR_MESH_QUANTIZATION:"KHR_mesh_quantization",KHR_MATERIALS_EMISSIVE_STRENGTH:"KHR_materials_emissive_strength",EXT_MATERIALS_BUMP:"EXT_materials_bump",EXT_TEXTURE_WEBP:"EXT_texture_webp",EXT_TEXTURE_AVIF:"EXT_texture_avif",EXT_MESHOPT_COMPRESSION:"EXT_meshopt_compression",EXT_MESH_GPU_INSTANCING:"EXT_mesh_gpu_instancing"};class ac{constructor(t){this.parser=t,this.name=Tt.KHR_LIGHTS_PUNCTUAL,this.cache={refs:{},uses:{}}}_markDefs(){const t=this.parser,s=this.parser.json.nodes||[];for(let e=0,i=s.length;e<i;e++){const n=s[e];n.extensions&&n.extensions[this.name]&&n.extensions[this.name].light!==void 0&&t._addNodeRef(this.cache,n.extensions[this.name].light)}}_loadLight(t){const s=this.parser,e="light:"+t;let i=s.cache.get(e);if(i)return i;const n=s.json,a=((n.extensions&&n.extensions[this.name]||{}).lights||[])[t];let l;const c=new wt(16777215);a.color!==void 0&&c.setRGB(a.color[0],a.color[1],a.color[2],is);const h=a.range!==void 0?a.range:0;switch(a.type){case"directional":l=new Nn(c),l.target.position.set(0,0,-1),l.add(l.target);break;case"point":l=new Lo(c),l.distance=h;break;case"spot":l=new ar(c),l.distance=h,a.spot=a.spot||{},a.spot.innerConeAngle=a.spot.innerConeAngle!==void 0?a.spot.innerConeAngle:0,a.spot.outerConeAngle=a.spot.outerConeAngle!==void 0?a.spot.outerConeAngle:Math.PI/4,l.angle=a.spot.outerConeAngle,l.penumbra=1-a.spot.innerConeAngle/a.spot.outerConeAngle,l.target.position.set(0,0,-1),l.add(l.target);break;default:throw new Error("THREE.GLTFLoader: Unexpected light type: "+a.type)}return l.position.set(0,0,0),l.decay=2,$e(l,a),a.intensity!==void 0&&(l.intensity=a.intensity),l.name=s.createUniqueName(a.name||"light_"+t),i=Promise.resolve(l),s.cache.add(e,i),i}getDependency(t,s){if(t==="light")return this._loadLight(s)}createNodeAttachment(t){const s=this,e=this.parser,n=e.json.nodes[t],r=(n.extensions&&n.extensions[this.name]||{}).light;return r===void 0?null:this._loadLight(r).then(function(a){return e._getNodeRef(s.cache,r,a)})}}class rc{constructor(){this.name=Tt.KHR_MATERIALS_UNLIT}getMaterialType(){return te}extendParams(t,s,e){const i=[];t.color=new wt(1,1,1),t.opacity=1;const n=s.pbrMetallicRoughness;if(n){if(Array.isArray(n.baseColorFactor)){const o=n.baseColorFactor;t.color.setRGB(o[0],o[1],o[2],is),t.opacity=o[3]}n.baseColorTexture!==void 0&&i.push(e.assignTexture(t,"map",n.baseColorTexture,Gt))}return Promise.all(i)}}class lc{constructor(t){this.parser=t,this.name=Tt.KHR_MATERIALS_EMISSIVE_STRENGTH}extendMaterialParams(t,s){const i=this.parser.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=i.extensions[this.name].emissiveStrength;return n!==void 0&&(s.emissiveIntensity=n),Promise.resolve()}}class cc{constructor(t){this.parser=t,this.name=Tt.KHR_MATERIALS_CLEARCOAT}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:ve}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[],o=i.extensions[this.name];if(o.clearcoatFactor!==void 0&&(s.clearcoat=o.clearcoatFactor),o.clearcoatTexture!==void 0&&n.push(e.assignTexture(s,"clearcoatMap",o.clearcoatTexture)),o.clearcoatRoughnessFactor!==void 0&&(s.clearcoatRoughness=o.clearcoatRoughnessFactor),o.clearcoatRoughnessTexture!==void 0&&n.push(e.assignTexture(s,"clearcoatRoughnessMap",o.clearcoatRoughnessTexture)),o.clearcoatNormalTexture!==void 0&&(n.push(e.assignTexture(s,"clearcoatNormalMap",o.clearcoatNormalTexture)),o.clearcoatNormalTexture.scale!==void 0)){const r=o.clearcoatNormalTexture.scale;s.clearcoatNormalScale=new Dt(r,r)}return Promise.all(n)}}class hc{constructor(t){this.parser=t,this.name=Tt.KHR_MATERIALS_DISPERSION}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:ve}extendMaterialParams(t,s){const i=this.parser.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=i.extensions[this.name];return s.dispersion=n.dispersion!==void 0?n.dispersion:0,Promise.resolve()}}class uc{constructor(t){this.parser=t,this.name=Tt.KHR_MATERIALS_IRIDESCENCE}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:ve}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[],o=i.extensions[this.name];return o.iridescenceFactor!==void 0&&(s.iridescence=o.iridescenceFactor),o.iridescenceTexture!==void 0&&n.push(e.assignTexture(s,"iridescenceMap",o.iridescenceTexture)),o.iridescenceIor!==void 0&&(s.iridescenceIOR=o.iridescenceIor),s.iridescenceThicknessRange===void 0&&(s.iridescenceThicknessRange=[100,400]),o.iridescenceThicknessMinimum!==void 0&&(s.iridescenceThicknessRange[0]=o.iridescenceThicknessMinimum),o.iridescenceThicknessMaximum!==void 0&&(s.iridescenceThicknessRange[1]=o.iridescenceThicknessMaximum),o.iridescenceThicknessTexture!==void 0&&n.push(e.assignTexture(s,"iridescenceThicknessMap",o.iridescenceThicknessTexture)),Promise.all(n)}}class dc{constructor(t){this.parser=t,this.name=Tt.KHR_MATERIALS_SHEEN}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:ve}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[];s.sheenColor=new wt(0,0,0),s.sheenRoughness=0,s.sheen=1;const o=i.extensions[this.name];if(o.sheenColorFactor!==void 0){const r=o.sheenColorFactor;s.sheenColor.setRGB(r[0],r[1],r[2],is)}return o.sheenRoughnessFactor!==void 0&&(s.sheenRoughness=o.sheenRoughnessFactor),o.sheenColorTexture!==void 0&&n.push(e.assignTexture(s,"sheenColorMap",o.sheenColorTexture,Gt)),o.sheenRoughnessTexture!==void 0&&n.push(e.assignTexture(s,"sheenRoughnessMap",o.sheenRoughnessTexture)),Promise.all(n)}}class fc{constructor(t){this.parser=t,this.name=Tt.KHR_MATERIALS_TRANSMISSION}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:ve}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[],o=i.extensions[this.name];return o.transmissionFactor!==void 0&&(s.transmission=o.transmissionFactor),o.transmissionTexture!==void 0&&n.push(e.assignTexture(s,"transmissionMap",o.transmissionTexture)),Promise.all(n)}}class pc{constructor(t){this.parser=t,this.name=Tt.KHR_MATERIALS_VOLUME}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:ve}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[],o=i.extensions[this.name];s.thickness=o.thicknessFactor!==void 0?o.thicknessFactor:0,o.thicknessTexture!==void 0&&n.push(e.assignTexture(s,"thicknessMap",o.thicknessTexture)),s.attenuationDistance=o.attenuationDistance||1/0;const r=o.attenuationColor||[1,1,1];return s.attenuationColor=new wt().setRGB(r[0],r[1],r[2],is),Promise.all(n)}}class mc{constructor(t){this.parser=t,this.name=Tt.KHR_MATERIALS_IOR}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:ve}extendMaterialParams(t,s){const i=this.parser.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=i.extensions[this.name];return s.ior=n.ior!==void 0?n.ior:1.5,Promise.resolve()}}class gc{constructor(t){this.parser=t,this.name=Tt.KHR_MATERIALS_SPECULAR}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:ve}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[],o=i.extensions[this.name];s.specularIntensity=o.specularFactor!==void 0?o.specularFactor:1,o.specularTexture!==void 0&&n.push(e.assignTexture(s,"specularIntensityMap",o.specularTexture));const r=o.specularColorFactor||[1,1,1];return s.specularColor=new wt().setRGB(r[0],r[1],r[2],is),o.specularColorTexture!==void 0&&n.push(e.assignTexture(s,"specularColorMap",o.specularColorTexture,Gt)),Promise.all(n)}}class vc{constructor(t){this.parser=t,this.name=Tt.EXT_MATERIALS_BUMP}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:ve}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[],o=i.extensions[this.name];return s.bumpScale=o.bumpFactor!==void 0?o.bumpFactor:1,o.bumpTexture!==void 0&&n.push(e.assignTexture(s,"bumpMap",o.bumpTexture)),Promise.all(n)}}class xc{constructor(t){this.parser=t,this.name=Tt.KHR_MATERIALS_ANISOTROPY}getMaterialType(t){const e=this.parser.json.materials[t];return!e.extensions||!e.extensions[this.name]?null:ve}extendMaterialParams(t,s){const e=this.parser,i=e.json.materials[t];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();const n=[],o=i.extensions[this.name];return o.anisotropyStrength!==void 0&&(s.anisotropy=o.anisotropyStrength),o.anisotropyRotation!==void 0&&(s.anisotropyRotation=o.anisotropyRotation),o.anisotropyTexture!==void 0&&n.push(e.assignTexture(s,"anisotropyMap",o.anisotropyTexture)),Promise.all(n)}}class wc{constructor(t){this.parser=t,this.name=Tt.KHR_TEXTURE_BASISU}loadTexture(t){const s=this.parser,e=s.json,i=e.textures[t];if(!i.extensions||!i.extensions[this.name])return null;const n=i.extensions[this.name],o=s.options.ktx2Loader;if(!o){if(e.extensionsRequired&&e.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures");return null}return s.loadTextureImage(t,n.source,o)}}class yc{constructor(t){this.parser=t,this.name=Tt.EXT_TEXTURE_WEBP,this.isSupported=null}loadTexture(t){const s=this.name,e=this.parser,i=e.json,n=i.textures[t];if(!n.extensions||!n.extensions[s])return null;const o=n.extensions[s],r=i.images[o.source];let a=e.textureLoader;if(r.uri){const l=e.options.manager.getHandler(r.uri);l!==null&&(a=l)}return this.detectSupport().then(function(l){if(l)return e.loadTextureImage(t,o.source,a);if(i.extensionsRequired&&i.extensionsRequired.indexOf(s)>=0)throw new Error("THREE.GLTFLoader: WebP required by asset but unsupported.");return e.loadTexture(t)})}detectSupport(){return this.isSupported||(this.isSupported=new Promise(function(t){const s=new Image;s.src="data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA",s.onload=s.onerror=function(){t(s.height===1)}})),this.isSupported}}class bc{constructor(t){this.parser=t,this.name=Tt.EXT_TEXTURE_AVIF,this.isSupported=null}loadTexture(t){const s=this.name,e=this.parser,i=e.json,n=i.textures[t];if(!n.extensions||!n.extensions[s])return null;const o=n.extensions[s],r=i.images[o.source];let a=e.textureLoader;if(r.uri){const l=e.options.manager.getHandler(r.uri);l!==null&&(a=l)}return this.detectSupport().then(function(l){if(l)return e.loadTextureImage(t,o.source,a);if(i.extensionsRequired&&i.extensionsRequired.indexOf(s)>=0)throw new Error("THREE.GLTFLoader: AVIF required by asset but unsupported.");return e.loadTexture(t)})}detectSupport(){return this.isSupported||(this.isSupported=new Promise(function(t){const s=new Image;s.src="data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAABcAAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQAMAAAAABNjb2xybmNseAACAAIABoAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAAB9tZGF0EgAKCBgABogQEDQgMgkQAAAAB8dSLfI=",s.onload=s.onerror=function(){t(s.height===1)}})),this.isSupported}}class Mc{constructor(t){this.name=Tt.EXT_MESHOPT_COMPRESSION,this.parser=t}loadBufferView(t){const s=this.parser.json,e=s.bufferViews[t];if(e.extensions&&e.extensions[this.name]){const i=e.extensions[this.name],n=this.parser.getDependency("buffer",i.buffer),o=this.parser.options.meshoptDecoder;if(!o||!o.supported){if(s.extensionsRequired&&s.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files");return null}return n.then(function(r){const a=i.byteOffset||0,l=i.byteLength||0,c=i.count,h=i.byteStride,u=new Uint8Array(r,a,l);return o.decodeGltfBufferAsync?o.decodeGltfBufferAsync(c,h,u,i.mode,i.filter).then(function(d){return d.buffer}):o.ready.then(function(){const d=new ArrayBuffer(c*h);return o.decodeGltfBuffer(new Uint8Array(d),c,h,u,i.mode,i.filter),d})})}else return null}}class Sc{constructor(t){this.name=Tt.EXT_MESH_GPU_INSTANCING,this.parser=t}createNodeMesh(t){const s=this.parser.json,e=s.nodes[t];if(!e.extensions||!e.extensions[this.name]||e.mesh===void 0)return null;const i=s.meshes[e.mesh];for(const l of i.primitives)if(l.mode!==ze.TRIANGLES&&l.mode!==ze.TRIANGLE_STRIP&&l.mode!==ze.TRIANGLE_FAN&&l.mode!==void 0)return null;const o=e.extensions[this.name].attributes,r=[],a={};for(const l in o)r.push(this.parser.getDependency("accessor",o[l]).then(c=>(a[l]=c,a[l])));return r.length<1?null:(r.push(this.parser.createNodeMesh(t)),Promise.all(r).then(l=>{const c=l.pop(),h=c.isGroup?c.children:[c],u=l[0].count,d=[];for(const m of h){const f=new vt,p=new U,g=new Kt,x=new U(1,1,1),w=new Ut(m.geometry,m.material,u);for(let v=0;v<u;v++)a.TRANSLATION&&p.fromBufferAttribute(a.TRANSLATION,v),a.ROTATION&&g.fromBufferAttribute(a.ROTATION,v),a.SCALE&&x.fromBufferAttribute(a.SCALE,v),w.setMatrixAt(v,f.compose(p,g,x));for(const v in a)if(v==="_COLOR_0"){const b=a[v];w.instanceColor=new Fo(b.array,b.itemSize,b.normalized)}else v!=="TRANSLATION"&&v!=="ROTATION"&&v!=="SCALE"&&m.geometry.setAttribute(v,a[v]);Be.prototype.copy.call(w,m),this.parser.assignFinalMaterial(w),d.push(w)}return c.isGroup?(c.clear(),c.add(...d),c):d[0]}))}}const ha="glTF",ai=12,mn={JSON:1313821514,BIN:5130562};class kc{constructor(t){this.name=Tt.KHR_BINARY_GLTF,this.content=null,this.body=null;const s=new DataView(t,0,ai),e=new TextDecoder;if(this.header={magic:e.decode(new Uint8Array(t.slice(0,4))),version:s.getUint32(4,!0),length:s.getUint32(8,!0)},this.header.magic!==ha)throw new Error("THREE.GLTFLoader: Unsupported glTF-Binary header.");if(this.header.version<2)throw new Error("THREE.GLTFLoader: Legacy binary file detected.");const i=this.header.length-ai,n=new DataView(t,ai);let o=0;for(;o<i;){const r=n.getUint32(o,!0);o+=4;const a=n.getUint32(o,!0);if(o+=4,a===mn.JSON){const l=new Uint8Array(t,ai+o,r);this.content=e.decode(l)}else if(a===mn.BIN){const l=ai+o;this.body=t.slice(l,l+r)}o+=r}if(this.content===null)throw new Error("THREE.GLTFLoader: JSON content not found.")}}class Tc{constructor(t,s){if(!s)throw new Error("THREE.GLTFLoader: No DRACOLoader instance provided.");this.name=Tt.KHR_DRACO_MESH_COMPRESSION,this.json=t,this.dracoLoader=s,this.dracoLoader.preload()}decodePrimitive(t,s){const e=this.json,i=this.dracoLoader,n=t.extensions[this.name].bufferView,o=t.extensions[this.name].attributes,r={},a={},l={};for(const c in o){const h=No[c]||c.toLowerCase();r[h]=o[c]}for(const c in t.attributes){const h=No[c]||c.toLowerCase();if(o[c]!==void 0){const u=e.accessors[t.attributes[c]],d=Xs[u.componentType];l[h]=d.name,a[h]=u.normalized===!0}}return s.getDependency("bufferView",n).then(function(c){return new Promise(function(h,u){i.decodeDracoFile(c,function(d){for(const m in d.attributes){const f=d.attributes[m],p=a[m];p!==void 0&&(f.normalized=p)}h(d)},r,l,is,u)})})}}class Pc{constructor(){this.name=Tt.KHR_TEXTURE_TRANSFORM}extendTexture(t,s){return(s.texCoord===void 0||s.texCoord===t.channel)&&s.offset===void 0&&s.rotation===void 0&&s.scale===void 0||(t=t.clone(),s.texCoord!==void 0&&(t.channel=s.texCoord),s.offset!==void 0&&t.offset.fromArray(s.offset),s.rotation!==void 0&&(t.rotation=s.rotation),s.scale!==void 0&&t.repeat.fromArray(s.scale),t.needsUpdate=!0),t}}class zc{constructor(){this.name=Tt.KHR_MESH_QUANTIZATION}}class ua extends br{constructor(t,s,e,i){super(t,s,e,i)}copySampleValue_(t){const s=this.resultBuffer,e=this.sampleValues,i=this.valueSize,n=t*i*3+i;for(let o=0;o!==i;o++)s[o]=e[n+o];return s}interpolate_(t,s,e,i){const n=this.resultBuffer,o=this.sampleValues,r=this.valueSize,a=r*2,l=r*3,c=i-s,h=(e-s)/c,u=h*h,d=u*h,m=t*l,f=m-l,p=-2*d+3*u,g=d-u,x=1-p,w=g-u+h;for(let v=0;v!==r;v++){const b=o[f+v+r],k=o[f+v+a]*c,S=o[m+v+r],T=o[m+v]*c;n[v]=x*b+w*k+p*S+g*T}return n}}const Ac=new Kt;class Cc extends ua{interpolate_(t,s,e,i){const n=super.interpolate_(t,s,e,i);return Ac.fromArray(n).normalize().toArray(n),n}}const ze={POINTS:0,LINES:1,LINE_LOOP:2,LINE_STRIP:3,TRIANGLES:4,TRIANGLE_STRIP:5,TRIANGLE_FAN:6},Xs={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},gn={9728:ps,9729:Qt,9984:hr,9985:cr,9986:lr,9987:ss},vn={33071:Ge,33648:ur,10497:Bt},vo={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16},No={POSITION:"position",NORMAL:"normal",TANGENT:"tangent",TEXCOORD_0:"uv",TEXCOORD_1:"uv1",TEXCOORD_2:"uv2",TEXCOORD_3:"uv3",COLOR_0:"color",WEIGHTS_0:"skinWeight",JOINTS_0:"skinIndex"},ls={scale:"scale",translation:"position",rotation:"quaternion",weights:"morphTargetInfluences"},Rc={CUBICSPLINE:void 0,LINEAR:Zn,STEP:yr},xo={OPAQUE:"OPAQUE",MASK:"MASK",BLEND:"BLEND"};function Dc(y){return y.DefaultMaterial===void 0&&(y.DefaultMaterial=new ct({color:16777215,emissive:0,metalness:1,roughness:1,transparent:!1,depthTest:!0,side:Kn})),y.DefaultMaterial}function bs(y,t,s){for(const e in s.extensions)y[e]===void 0&&(t.userData.gltfExtensions=t.userData.gltfExtensions||{},t.userData.gltfExtensions[e]=s.extensions[e])}function $e(y,t){t.extras!==void 0&&(typeof t.extras=="object"?Object.assign(y.userData,t.extras):console.warn("THREE.GLTFLoader: Ignoring primitive type .extras, "+t.extras))}function Lc(y,t,s){let e=!1,i=!1,n=!1;for(let l=0,c=t.length;l<c;l++){const h=t[l];if(h.POSITION!==void 0&&(e=!0),h.NORMAL!==void 0&&(i=!0),h.COLOR_0!==void 0&&(n=!0),e&&i&&n)break}if(!e&&!i&&!n)return Promise.resolve(y);const o=[],r=[],a=[];for(let l=0,c=t.length;l<c;l++){const h=t[l];if(e){const u=h.POSITION!==void 0?s.getDependency("accessor",h.POSITION):y.attributes.position;o.push(u)}if(i){const u=h.NORMAL!==void 0?s.getDependency("accessor",h.NORMAL):y.attributes.normal;r.push(u)}if(n){const u=h.COLOR_0!==void 0?s.getDependency("accessor",h.COLOR_0):y.attributes.color;a.push(u)}}return Promise.all([Promise.all(o),Promise.all(r),Promise.all(a)]).then(function(l){const c=l[0],h=l[1],u=l[2];return e&&(y.morphAttributes.position=c),i&&(y.morphAttributes.normal=h),n&&(y.morphAttributes.color=u),y.morphTargetsRelative=!0,y})}function Fc(y,t){if(y.updateMorphTargets(),t.weights!==void 0)for(let s=0,e=t.weights.length;s<e;s++)y.morphTargetInfluences[s]=t.weights[s];if(t.extras&&Array.isArray(t.extras.targetNames)){const s=t.extras.targetNames;if(y.morphTargetInfluences.length===s.length){y.morphTargetDictionary={};for(let e=0,i=s.length;e<i;e++)y.morphTargetDictionary[s[e]]=e}else console.warn("THREE.GLTFLoader: Invalid extras.targetNames length. Ignoring names.")}}function Bc(y){let t;const s=y.extensions&&y.extensions[Tt.KHR_DRACO_MESH_COMPRESSION];if(s?t="draco:"+s.bufferView+":"+s.indices+":"+wo(s.attributes):t=y.indices+":"+wo(y.attributes)+":"+y.mode,y.targets!==void 0)for(let e=0,i=y.targets.length;e<i;e++)t+=":"+wo(y.targets[e]);return t}function wo(y){let t="";const s=Object.keys(y).sort();for(let e=0,i=s.length;e<i;e++)t+=s[e]+":"+y[s[e]]+";";return t}function Uo(y){switch(y){case Int8Array:return 1/127;case Uint8Array:return 1/255;case Int16Array:return 1/32767;case Uint16Array:return 1/65535;default:throw new Error("THREE.GLTFLoader: Unsupported normalized accessor component type.")}}function Ic(y){return y.search(/\.jpe?g($|\?)/i)>0||y.search(/^data\:image\/jpeg/)===0?"image/jpeg":y.search(/\.webp($|\?)/i)>0||y.search(/^data\:image\/webp/)===0?"image/webp":y.search(/\.ktx2($|\?)/i)>0||y.search(/^data\:image\/ktx2/)===0?"image/ktx2":"image/png"}const Ec=new vt;class _c{constructor(t={},s={}){this.json=t,this.extensions={},this.plugins={},this.options=s,this.cache=new nc,this.associations=new Map,this.primitiveCache={},this.nodeCache={},this.meshCache={refs:{},uses:{}},this.cameraCache={refs:{},uses:{}},this.lightCache={refs:{},uses:{}},this.sourceCache={},this.textureCache={},this.nodeNamesUsed={};let e=!1,i=-1,n=!1,o=-1;if(typeof navigator<"u"){const r=navigator.userAgent;e=/^((?!chrome|android).)*safari/i.test(r)===!0;const a=r.match(/Version\/(\d+)/);i=e&&a?parseInt(a[1],10):-1,n=r.indexOf("Firefox")>-1,o=n?r.match(/Firefox\/([0-9]+)\./)[1]:-1}typeof createImageBitmap>"u"||e&&i<17||n&&o<98?this.textureLoader=new Qi(this.options.manager):this.textureLoader=new rr(this.options.manager),this.textureLoader.setCrossOrigin(this.options.crossOrigin),this.textureLoader.setRequestHeader(this.options.requestHeader),this.fileLoader=new Xn(this.options.manager),this.fileLoader.setResponseType("arraybuffer"),this.options.crossOrigin==="use-credentials"&&this.fileLoader.setWithCredentials(!0)}setExtensions(t){this.extensions=t}setPlugins(t){this.plugins=t}parse(t,s){const e=this,i=this.json,n=this.extensions;this.cache.removeAll(),this.nodeCache={},this._invokeAll(function(o){return o._markDefs&&o._markDefs()}),Promise.all(this._invokeAll(function(o){return o.beforeRoot&&o.beforeRoot()})).then(function(){return Promise.all([e.getDependencies("scene"),e.getDependencies("animation"),e.getDependencies("camera")])}).then(function(o){const r={scene:o[0][i.scene||0],scenes:o[0],animations:o[1],cameras:o[2],asset:i.asset,parser:e,userData:{}};return bs(n,r,i),$e(r,i),Promise.all(e._invokeAll(function(a){return a.afterRoot&&a.afterRoot(r)})).then(function(){for(const a of r.scenes)a.updateMatrixWorld();t(r)})}).catch(s)}_markDefs(){const t=this.json.nodes||[],s=this.json.skins||[],e=this.json.meshes||[];for(let i=0,n=s.length;i<n;i++){const o=s[i].joints;for(let r=0,a=o.length;r<a;r++)t[o[r]].isBone=!0}for(let i=0,n=t.length;i<n;i++){const o=t[i];o.mesh!==void 0&&(this._addNodeRef(this.meshCache,o.mesh),o.skin!==void 0&&(e[o.mesh].isSkinnedMesh=!0)),o.camera!==void 0&&this._addNodeRef(this.cameraCache,o.camera)}}_addNodeRef(t,s){s!==void 0&&(t.refs[s]===void 0&&(t.refs[s]=t.uses[s]=0),t.refs[s]++)}_getNodeRef(t,s,e){if(t.refs[s]<=1)return e;const i=e.clone(),n=(o,r)=>{const a=this.associations.get(o);a!=null&&this.associations.set(r,a);for(const[l,c]of o.children.entries())n(c,r.children[l])};return n(e,i),i.name+="_instance_"+t.uses[s]++,i}_invokeOne(t){const s=Object.values(this.plugins);s.push(this);for(let e=0;e<s.length;e++){const i=t(s[e]);if(i)return i}return null}_invokeAll(t){const s=Object.values(this.plugins);s.unshift(this);const e=[];for(let i=0;i<s.length;i++){const n=t(s[i]);n&&e.push(n)}return e}getDependency(t,s){const e=t+":"+s;let i=this.cache.get(e);if(!i){switch(t){case"scene":i=this.loadScene(s);break;case"node":i=this._invokeOne(function(n){return n.loadNode&&n.loadNode(s)});break;case"mesh":i=this._invokeOne(function(n){return n.loadMesh&&n.loadMesh(s)});break;case"accessor":i=this.loadAccessor(s);break;case"bufferView":i=this._invokeOne(function(n){return n.loadBufferView&&n.loadBufferView(s)});break;case"buffer":i=this.loadBuffer(s);break;case"material":i=this._invokeOne(function(n){return n.loadMaterial&&n.loadMaterial(s)});break;case"texture":i=this._invokeOne(function(n){return n.loadTexture&&n.loadTexture(s)});break;case"skin":i=this.loadSkin(s);break;case"animation":i=this._invokeOne(function(n){return n.loadAnimation&&n.loadAnimation(s)});break;case"camera":i=this.loadCamera(s);break;default:if(i=this._invokeOne(function(n){return n!=this&&n.getDependency&&n.getDependency(t,s)}),!i)throw new Error("Unknown type: "+t);break}this.cache.add(e,i)}return i}getDependencies(t){let s=this.cache.get(t);if(!s){const e=this,i=this.json[t+(t==="mesh"?"es":"s")]||[];s=Promise.all(i.map(function(n,o){return e.getDependency(t,o)})),this.cache.add(t,s)}return s}loadBuffer(t){const s=this.json.buffers[t],e=this.fileLoader;if(s.type&&s.type!=="arraybuffer")throw new Error("THREE.GLTFLoader: "+s.type+" buffer type is not supported.");if(s.uri===void 0&&t===0)return Promise.resolve(this.extensions[Tt.KHR_BINARY_GLTF].body);const i=this.options;return new Promise(function(n,o){e.load(gi.resolveURL(s.uri,i.path),n,void 0,function(){o(new Error('THREE.GLTFLoader: Failed to load buffer "'+s.uri+'".'))})})}loadBufferView(t){const s=this.json.bufferViews[t];return this.getDependency("buffer",s.buffer).then(function(e){const i=s.byteLength||0,n=s.byteOffset||0;return e.slice(n,n+i)})}loadAccessor(t){const s=this,e=this.json,i=this.json.accessors[t];if(i.bufferView===void 0&&i.sparse===void 0){const o=vo[i.type],r=Xs[i.componentType],a=i.normalized===!0,l=new r(i.count*o);return Promise.resolve(new yt(l,o,a))}const n=[];return i.bufferView!==void 0?n.push(this.getDependency("bufferView",i.bufferView)):n.push(null),i.sparse!==void 0&&(n.push(this.getDependency("bufferView",i.sparse.indices.bufferView)),n.push(this.getDependency("bufferView",i.sparse.values.bufferView))),Promise.all(n).then(function(o){const r=o[0],a=vo[i.type],l=Xs[i.componentType],c=l.BYTES_PER_ELEMENT,h=c*a,u=i.byteOffset||0,d=i.bufferView!==void 0?e.bufferViews[i.bufferView].byteStride:void 0,m=i.normalized===!0;let f,p;if(d&&d!==h){const g=Math.floor(u/d),x="InterleavedBuffer:"+i.bufferView+":"+i.componentType+":"+g+":"+i.count;let w=s.cache.get(x);w||(f=new l(r,g*d,i.count*d/c),w=new Yn(f,d/c),s.cache.add(x,w)),p=new qn(w,a,u%d/c,m)}else r===null?f=new l(i.count*a):f=new l(r,u,i.count*a),p=new yt(f,a,m);if(i.sparse!==void 0){const g=vo.SCALAR,x=Xs[i.sparse.indices.componentType],w=i.sparse.indices.byteOffset||0,v=i.sparse.values.byteOffset||0,b=new x(o[1],w,i.sparse.count*g),k=new l(o[2],v,i.sparse.count*a);r!==null&&(p=new yt(p.array.slice(),p.itemSize,p.normalized)),p.normalized=!1;for(let S=0,T=b.length;S<T;S++){const z=b[S];if(p.setX(z,k[S*a]),a>=2&&p.setY(z,k[S*a+1]),a>=3&&p.setZ(z,k[S*a+2]),a>=4&&p.setW(z,k[S*a+3]),a>=5)throw new Error("THREE.GLTFLoader: Unsupported itemSize in sparse BufferAttribute.")}p.normalized=m}return p})}loadTexture(t){const s=this.json,e=this.options,n=s.textures[t].source,o=s.images[n];let r=this.textureLoader;if(o.uri){const a=e.manager.getHandler(o.uri);a!==null&&(r=a)}return this.loadTextureImage(t,n,r)}loadTextureImage(t,s,e){const i=this,n=this.json,o=n.textures[t],r=n.images[s],a=(r.uri||r.bufferView)+":"+o.sampler;if(this.textureCache[a])return this.textureCache[a];const l=this.loadImageSource(s,e).then(function(c){c.flipY=!1,c.name=o.name||r.name||"",c.name===""&&typeof r.uri=="string"&&r.uri.startsWith("data:image/")===!1&&(c.name=r.uri);const u=(n.samplers||{})[o.sampler]||{};return c.magFilter=gn[u.magFilter]||Qt,c.minFilter=gn[u.minFilter]||ss,c.wrapS=vn[u.wrapS]||Bt,c.wrapT=vn[u.wrapT]||Bt,c.generateMipmaps=!c.isCompressedTexture&&c.minFilter!==ps&&c.minFilter!==Qt,i.associations.set(c,{textures:t}),c}).catch(function(){return null});return this.textureCache[a]=l,l}loadImageSource(t,s){const e=this,i=this.json,n=this.options;if(this.sourceCache[t]!==void 0)return this.sourceCache[t].then(h=>h.clone());const o=i.images[t],r=self.URL||self.webkitURL;let a=o.uri||"",l=!1;if(o.bufferView!==void 0)a=e.getDependency("bufferView",o.bufferView).then(function(h){l=!0;const u=new Blob([h],{type:o.mimeType});return a=r.createObjectURL(u),a});else if(o.uri===void 0)throw new Error("THREE.GLTFLoader: Image "+t+" is missing URI and bufferView");const c=Promise.resolve(a).then(function(h){return new Promise(function(u,d){let m=u;s.isImageBitmapLoader===!0&&(m=function(f){const p=new ds(f);p.needsUpdate=!0,u(p)}),s.load(gi.resolveURL(h,n.path),m,void 0,d)})}).then(function(h){return l===!0&&r.revokeObjectURL(a),$e(h,o),h.userData.mimeType=o.mimeType||Ic(o.uri),h}).catch(function(h){throw console.error("THREE.GLTFLoader: Couldn't load texture",a),h});return this.sourceCache[t]=c,c}assignTexture(t,s,e,i){const n=this;return this.getDependency("texture",e.index).then(function(o){if(!o)return null;if(e.texCoord!==void 0&&e.texCoord>0&&(o=o.clone(),o.channel=e.texCoord),n.extensions[Tt.KHR_TEXTURE_TRANSFORM]){const r=e.extensions!==void 0?e.extensions[Tt.KHR_TEXTURE_TRANSFORM]:void 0;if(r){const a=n.associations.get(o);o=n.extensions[Tt.KHR_TEXTURE_TRANSFORM].extendTexture(o,r),n.associations.set(o,a)}}return i!==void 0&&(o.colorSpace=i),t[s]=o,o})}assignFinalMaterial(t){const s=t.geometry;let e=t.material;const i=s.attributes.tangent===void 0,n=s.attributes.color!==void 0,o=s.attributes.normal===void 0;if(t.isPoints){const r="PointsMaterial:"+e.uuid;let a=this.cache.get(r);a||(a=new js,fo.prototype.copy.call(a,e),a.color.copy(e.color),a.map=e.map,a.sizeAttenuation=!1,this.cache.add(r,a)),e=a}else if(t.isLine){const r="LineBasicMaterial:"+e.uuid;let a=this.cache.get(r);a||(a=new dr,fo.prototype.copy.call(a,e),a.color.copy(e.color),a.map=e.map,this.cache.add(r,a)),e=a}if(i||n||o){let r="ClonedMaterial:"+e.uuid+":";i&&(r+="derivative-tangents:"),n&&(r+="vertex-colors:"),o&&(r+="flat-shading:");let a=this.cache.get(r);a||(a=e.clone(),n&&(a.vertexColors=!0),o&&(a.flatShading=!0),i&&(a.normalScale&&(a.normalScale.y*=-1),a.clearcoatNormalScale&&(a.clearcoatNormalScale.y*=-1)),this.cache.add(r,a),this.associations.set(a,this.associations.get(e))),e=a}t.material=e}getMaterialType(){return ct}loadMaterial(t){const s=this,e=this.json,i=this.extensions,n=e.materials[t];let o;const r={},a=n.extensions||{},l=[];if(a[Tt.KHR_MATERIALS_UNLIT]){const h=i[Tt.KHR_MATERIALS_UNLIT];o=h.getMaterialType(),l.push(h.extendParams(r,n,s))}else{const h=n.pbrMetallicRoughness||{};if(r.color=new wt(1,1,1),r.opacity=1,Array.isArray(h.baseColorFactor)){const u=h.baseColorFactor;r.color.setRGB(u[0],u[1],u[2],is),r.opacity=u[3]}h.baseColorTexture!==void 0&&l.push(s.assignTexture(r,"map",h.baseColorTexture,Gt)),r.metalness=h.metallicFactor!==void 0?h.metallicFactor:1,r.roughness=h.roughnessFactor!==void 0?h.roughnessFactor:1,h.metallicRoughnessTexture!==void 0&&(l.push(s.assignTexture(r,"metalnessMap",h.metallicRoughnessTexture)),l.push(s.assignTexture(r,"roughnessMap",h.metallicRoughnessTexture))),o=this._invokeOne(function(u){return u.getMaterialType&&u.getMaterialType(t)}),l.push(Promise.all(this._invokeAll(function(u){return u.extendMaterialParams&&u.extendMaterialParams(t,r)})))}n.doubleSided===!0&&(r.side=Wt);const c=n.alphaMode||xo.OPAQUE;if(c===xo.BLEND?(r.transparent=!0,r.depthWrite=!1):(r.transparent=!1,c===xo.MASK&&(r.alphaTest=n.alphaCutoff!==void 0?n.alphaCutoff:.5)),n.normalTexture!==void 0&&o!==te&&(l.push(s.assignTexture(r,"normalMap",n.normalTexture)),r.normalScale=new Dt(1,1),n.normalTexture.scale!==void 0)){const h=n.normalTexture.scale;r.normalScale.set(h,h)}if(n.occlusionTexture!==void 0&&o!==te&&(l.push(s.assignTexture(r,"aoMap",n.occlusionTexture)),n.occlusionTexture.strength!==void 0&&(r.aoMapIntensity=n.occlusionTexture.strength)),n.emissiveFactor!==void 0&&o!==te){const h=n.emissiveFactor;r.emissive=new wt().setRGB(h[0],h[1],h[2],is)}return n.emissiveTexture!==void 0&&o!==te&&l.push(s.assignTexture(r,"emissiveMap",n.emissiveTexture,Gt)),Promise.all(l).then(function(){const h=new o(r);return n.name&&(h.name=n.name),$e(h,n),s.associations.set(h,{materials:t}),n.extensions&&bs(i,h,n),h})}createUniqueName(t){const s=fr.sanitizeNodeName(t||"");return s in this.nodeNamesUsed?s+"_"+ ++this.nodeNamesUsed[s]:(this.nodeNamesUsed[s]=0,s)}loadGeometries(t){const s=this,e=this.extensions,i=this.primitiveCache;function n(r){return e[Tt.KHR_DRACO_MESH_COMPRESSION].decodePrimitive(r,s).then(function(a){return xn(a,r,s)})}const o=[];for(let r=0,a=t.length;r<a;r++){const l=t[r],c=Bc(l),h=i[c];if(h)o.push(h.promise);else{let u;l.extensions&&l.extensions[Tt.KHR_DRACO_MESH_COMPRESSION]?u=n(l):u=xn(new kt,l,s),i[c]={primitive:l,promise:u},o.push(u)}}return Promise.all(o)}loadMesh(t){const s=this,e=this.json,i=this.extensions,n=e.meshes[t],o=n.primitives,r=[];for(let a=0,l=o.length;a<l;a++){const c=o[a].material===void 0?Dc(this.cache):this.getDependency("material",o[a].material);r.push(c)}return r.push(s.loadGeometries(o)),Promise.all(r).then(function(a){const l=a.slice(0,a.length-1),c=a[a.length-1],h=[];for(let d=0,m=c.length;d<m;d++){const f=c[d],p=o[d];let g;const x=l[d];if(p.mode===ze.TRIANGLES||p.mode===ze.TRIANGLE_STRIP||p.mode===ze.TRIANGLE_FAN||p.mode===void 0)g=n.isSkinnedMesh===!0?new ks(f,x):new et(f,x),g.isSkinnedMesh===!0&&g.normalizeSkinWeights(),p.mode===ze.TRIANGLE_STRIP?g.geometry=un(g.geometry,Gn):p.mode===ze.TRIANGLE_FAN&&(g.geometry=un(g.geometry,Do));else if(p.mode===ze.LINES)g=new pr(f,x);else if(p.mode===ze.LINE_STRIP)g=new mr(f,x);else if(p.mode===ze.LINE_LOOP)g=new gr(f,x);else if(p.mode===ze.POINTS)g=new Ps(f,x);else throw new Error("THREE.GLTFLoader: Primitive mode unsupported: "+p.mode);Object.keys(g.geometry.morphAttributes).length>0&&Fc(g,n),g.name=s.createUniqueName(n.name||"mesh_"+t),$e(g,n),p.extensions&&bs(i,g,p),s.assignFinalMaterial(g),h.push(g)}for(let d=0,m=h.length;d<m;d++)s.associations.set(h[d],{meshes:t,primitives:d});if(h.length===1)return n.extensions&&bs(i,h[0],n),h[0];const u=new Mt;n.extensions&&bs(i,u,n),s.associations.set(u,{meshes:t});for(let d=0,m=h.length;d<m;d++)u.add(h[d]);return u})}loadCamera(t){let s;const e=this.json.cameras[t],i=e[e.type];if(!i){console.warn("THREE.GLTFLoader: Missing camera parameters.");return}return e.type==="perspective"?s=new Oo(D.radToDeg(i.yfov),i.aspectRatio||1,i.znear||1,i.zfar||2e6):e.type==="orthographic"&&(s=new qi(-i.xmag,i.xmag,i.ymag,-i.ymag,i.znear,i.zfar)),e.name&&(s.name=this.createUniqueName(e.name)),$e(s,e),Promise.resolve(s)}loadSkin(t){const s=this.json.skins[t],e=[];for(let i=0,n=s.joints.length;i<n;i++)e.push(this._loadNodeShallow(s.joints[i]));return s.inverseBindMatrices!==void 0?e.push(this.getDependency("accessor",s.inverseBindMatrices)):e.push(null),Promise.all(e).then(function(i){const n=i.pop(),o=i,r=[],a=[];for(let l=0,c=o.length;l<c;l++){const h=o[l];if(h){r.push(h);const u=new vt;n!==null&&u.fromArray(n.array,l*16),a.push(u)}else console.warn('THREE.GLTFLoader: Joint "%s" could not be found.',s.joints[l])}return new vr(r,a)})}loadAnimation(t){const s=this.json,e=this,i=s.animations[t],n=i.name?i.name:"animation_"+t,o=[],r=[],a=[],l=[],c=[];for(let h=0,u=i.channels.length;h<u;h++){const d=i.channels[h],m=i.samplers[d.sampler],f=d.target,p=f.node,g=i.parameters!==void 0?i.parameters[m.input]:m.input,x=i.parameters!==void 0?i.parameters[m.output]:m.output;f.node!==void 0&&(o.push(this.getDependency("node",p)),r.push(this.getDependency("accessor",g)),a.push(this.getDependency("accessor",x)),l.push(m),c.push(f))}return Promise.all([Promise.all(o),Promise.all(r),Promise.all(a),Promise.all(l),Promise.all(c)]).then(function(h){const u=h[0],d=h[1],m=h[2],f=h[3],p=h[4],g=[];for(let x=0,w=u.length;x<w;x++){const v=u[x],b=d[x],k=m[x],S=f[x],T=p[x];if(v===void 0)continue;v.updateMatrix&&v.updateMatrix();const z=e._createAnimationTracks(v,b,k,S,T);if(z)for(let R=0;R<z.length;R++)g.push(z[R])}return new xr(n,void 0,g)})}createNodeMesh(t){const s=this.json,e=this,i=s.nodes[t];return i.mesh===void 0?null:e.getDependency("mesh",i.mesh).then(function(n){const o=e._getNodeRef(e.meshCache,i.mesh,n);return i.weights!==void 0&&o.traverse(function(r){if(r.isMesh)for(let a=0,l=i.weights.length;a<l;a++)r.morphTargetInfluences[a]=i.weights[a]}),o})}loadNode(t){const s=this.json,e=this,i=s.nodes[t],n=e._loadNodeShallow(t),o=[],r=i.children||[];for(let l=0,c=r.length;l<c;l++)o.push(e.getDependency("node",r[l]));const a=i.skin===void 0?Promise.resolve(null):e.getDependency("skin",i.skin);return Promise.all([n,Promise.all(o),a]).then(function(l){const c=l[0],h=l[1],u=l[2];u!==null&&c.traverse(function(d){d.isSkinnedMesh&&d.bind(u,Ec)});for(let d=0,m=h.length;d<m;d++)c.add(h[d]);return c})}_loadNodeShallow(t){const s=this.json,e=this.extensions,i=this;if(this.nodeCache[t]!==void 0)return this.nodeCache[t];const n=s.nodes[t],o=n.name?i.createUniqueName(n.name):"",r=[],a=i._invokeOne(function(l){return l.createNodeMesh&&l.createNodeMesh(t)});return a&&r.push(a),n.camera!==void 0&&r.push(i.getDependency("camera",n.camera).then(function(l){return i._getNodeRef(i.cameraCache,n.camera,l)})),i._invokeAll(function(l){return l.createNodeAttachment&&l.createNodeAttachment(t)}).forEach(function(l){r.push(l)}),this.nodeCache[t]=Promise.all(r).then(function(l){let c;if(n.isBone===!0?c=new wr:l.length>1?c=new Mt:l.length===1?c=l[0]:c=new Be,c!==l[0])for(let h=0,u=l.length;h<u;h++)c.add(l[h]);if(n.name&&(c.userData.name=n.name,c.name=o),$e(c,n),n.extensions&&bs(e,c,n),n.matrix!==void 0){const h=new vt;h.fromArray(n.matrix),c.applyMatrix4(h)}else n.translation!==void 0&&c.position.fromArray(n.translation),n.rotation!==void 0&&c.quaternion.fromArray(n.rotation),n.scale!==void 0&&c.scale.fromArray(n.scale);return i.associations.has(c)||i.associations.set(c,{}),i.associations.get(c).nodes=t,c}),this.nodeCache[t]}loadScene(t){const s=this.extensions,e=this.json.scenes[t],i=this,n=new Mt;e.name&&(n.name=i.createUniqueName(e.name)),$e(n,e),e.extensions&&bs(s,n,e);const o=e.nodes||[],r=[];for(let a=0,l=o.length;a<l;a++)r.push(i.getDependency("node",o[a]));return Promise.all(r).then(function(a){for(let c=0,h=a.length;c<h;c++)n.add(a[c]);const l=c=>{const h=new Map;for(const[u,d]of i.associations)(u instanceof fo||u instanceof ds)&&h.set(u,d);return c.traverse(u=>{const d=i.associations.get(u);d!=null&&h.set(u,d)}),h};return i.associations=l(n),n})}_createAnimationTracks(t,s,e,i,n){const o=[],r=t.name?t.name:t.uuid,a=[];ls[n.path]===ls.weights?t.traverse(function(u){u.morphTargetInfluences&&a.push(u.name?u.name:u.uuid)}):a.push(r);let l;switch(ls[n.path]){case ls.weights:l=tn;break;case ls.rotation:l=en;break;case ls.position:case ls.scale:l=Jo;break;default:switch(e.itemSize){case 1:l=tn;break;case 2:case 3:default:l=Jo;break}break}const c=i.interpolation!==void 0?Rc[i.interpolation]:Zn,h=this._getArrayFromAccessor(e);for(let u=0,d=a.length;u<d;u++){const m=new l(a[u]+"."+ls[n.path],s.array,h,c);i.interpolation==="CUBICSPLINE"&&this._createCubicSplineTrackInterpolant(m),o.push(m)}return o}_getArrayFromAccessor(t){let s=t.array;if(t.normalized){const e=Uo(s.constructor),i=new Float32Array(s.length);for(let n=0,o=s.length;n<o;n++)i[n]=s[n]*e;s=i}return s}_createCubicSplineTrackInterpolant(t){t.createInterpolant=function(e){const i=this instanceof en?Cc:ua;return new i(this.times,this.values,this.getValueSize()/3,e)},t.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline=!0}}function Hc(y,t,s){const e=t.attributes,i=new Ys;if(e.POSITION!==void 0){const r=s.json.accessors[e.POSITION],a=r.min,l=r.max;if(a!==void 0&&l!==void 0){if(i.set(new U(a[0],a[1],a[2]),new U(l[0],l[1],l[2])),r.normalized){const c=Uo(Xs[r.componentType]);i.min.multiplyScalar(c),i.max.multiplyScalar(c)}}else{console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.");return}}else return;const n=t.targets;if(n!==void 0){const r=new U,a=new U;for(let l=0,c=n.length;l<c;l++){const h=n[l];if(h.POSITION!==void 0){const u=s.json.accessors[h.POSITION],d=u.min,m=u.max;if(d!==void 0&&m!==void 0){if(a.setX(Math.max(Math.abs(d[0]),Math.abs(m[0]))),a.setY(Math.max(Math.abs(d[1]),Math.abs(m[1]))),a.setZ(Math.max(Math.abs(d[2]),Math.abs(m[2]))),u.normalized){const f=Uo(Xs[u.componentType]);a.multiplyScalar(f)}r.max(a)}else console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.")}}i.expandByVector(r)}y.boundingBox=i;const o=new Ji;i.getCenter(o.center),o.radius=i.min.distanceTo(i.max)/2,y.boundingSphere=o}function xn(y,t,s){const e=t.attributes,i=[];function n(o,r){return s.getDependency("accessor",o).then(function(a){y.setAttribute(r,a)})}for(const o in e){const r=No[o]||o.toLowerCase();r in y.attributes||i.push(n(e[o],r))}if(t.indices!==void 0&&!y.index){const o=s.getDependency("accessor",t.indices).then(function(r){y.setIndex(r)});i.push(o)}return sn.workingColorSpace!==is&&"COLOR_0"in e&&console.warn(`THREE.GLTFLoader: Converting vertex colors from "srgb-linear" to "${sn.workingColorSpace}" not supported.`),$e(y,t),Hc(y,t,s),Promise.all(i).then(function(){return t.targets!==void 0?Lc(y,t.targets,s):y})}function Nc(y,t){const s=[];for(let o=1;o<y.pylons.length;o++){const[r,,a]=y.pylons[o-1],[l,,c]=y.pylons[o],h=Math.max(1,Math.ceil(Math.hypot(l-r,c-a)/3));for(let u=s.length?1:0;u<=h;u++){const d=D.lerp(r,l,u/h),m=D.lerp(a,c,u/h),f=Math.max(...[-1.1,1.1].flatMap(p=>[-1.1,1.1].map(g=>t.getBaseHeight(d+p,m+g))));s.push(new U(d,Math.max(f+.13,t.getBaseHeight(d,m)+.5),m))}}const e=o=>{const r=[],a=[],l=o.length;s.forEach((h,u)=>{const d=s[Math.max(0,u-1)],m=s[Math.min(u+1,s.length-1)],f=m.x-d.x,p=m.z-d.z,g=Math.max(.001,Math.hypot(f,p));o.forEach(([x,w],v)=>{if(r.push(h.x+x*p/g,h.y+w,h.z-x*f/g),u&&v){const b=u*l+v;a.push(b-l-1,b-1,b-l,b-l,b-1,b)}})});const c=new kt;return c.setAttribute("position",new mt(r,3)),c.setIndex(a),c.computeVertexNormals(),c},i=e([[-1.2,-1.05],[-1.2,0],[1.2,0],[1.2,-1.05]]),n=e(Array.from({length:13},(o,r)=>{const a=Math.PI*r/12;return[-1.52*Math.cos(a),.53+1.91*Math.sin(a)]}));return{points:s,belt:i,cover:n}}class fi extends Ce{coeff;before=new U;constructor(t){super(t);const s=t.length-1;this.coeff=new Float64Array(12*s);const e=new U,i=new U;for(let n=0;n<s;n++){this.getPoint((n+1/3)/s,e),this.getPoint((n+2/3)/s,i);for(let o=0;o<3;o++){const r=t[n].getComponent(o),a=t[n+1].getComponent(o),l=e.getComponent(o)-r,c=i.getComponent(o)-e.getComponent(o)-l,h=a-i.getComponent(o)-l-2*c,u=12*n+4*o;this.coeff[u]=r,this.coeff[u+1]=3*l-1.5*c+h,this.coeff[u+2]=4.5*(c-h),this.coeff[u+3]=4.5*h}}}sample(t,s){const e=this.coeff,i=e.length/12,n=t*i,o=Math.min(i-1,Math.floor(n)),r=n-o,a=12*o;return s.set(e[a]+r*(e[a+1]+r*(e[a+2]+r*e[a+3])),e[a+4]+r*(e[a+5]+r*(e[a+6]+r*e[a+7])),e[a+8]+r*(e[a+9]+r*(e[a+10]+r*e[a+11])))}frameAt(t,s,e){const i=this.getUtoTmapping(t,0);this.sample(i,s),this.sample(Math.max(0,i-1e-4),this.before),this.sample(Math.min(1,i+1e-4),e).sub(this.before).normalize()}}function Uc(y,t,s,e){const i=[],n=(r,a)=>[r,t.getBaseHeight(r,a),a],o=(r,a)=>{const l=a[0]-r[0],c=a[2]-r[2],h=Math.hypot(l,c);let u=h>160;if(!u&&h>55){const d=-c*s/h,m=l*s/h,f=h*.018;for(let p=1;p<16;p++){const g=p/16,x=r[0]+l*g,w=r[2]+c*g,v=Math.max(t.getBaseHeight(x+d,w+m),t.getBaseHeight(x-d,w-m));if(r[1]+(a[1]-r[1])*g+e-f*4*g*(1-g)-v<9.5){u=!0;break}}}if(u){const d=n(r[0]+l*.5,r[2]+c*.5);o(r,d),o(d,a)}else i.push(a)};for(const[r,,a]of y.pylons){const l=n(r,a);i.length?o(i[i.length-1],l):i.push(l)}return i}function Oc(y){const t=y.map(e=>({...e,pylons:e.pylons.slice()})),s=t.flatMap(e=>e.type==="magic_carpet"||e.pylons.length<2?[]:[0,e.pylons.length-1].map(i=>{const n=e.pylons[i],o=e.pylons[i?i-1:1],r=Math.atan2(o[0]-n[0],o[2]-n[2]),a=e.type==="gondola"?1:.82;return{lift:e,i,shape:c=>new Ss(e.id,n[0]+c*Math.sin(r),n[2]+c*Math.cos(r),r,6.73*a,10.5*a,1/0),shift:0,max:Math.min(36,Math.hypot(o[0]-n[0],o[2]-n[2])*.46)}}));for(let e=1;e<s.length;e++)for(let i=0;i<e;i++){const n=s[e],o=s[i];if(!(n.lift===o.lift||!n.shape(n.shift).overlaps(o.shape(o.shift),.45)))t:for(let r=1;r<=Math.max(n.max,o.max);r++)for(let a=0;a<=r;a++)for(const l of[-1,1]){const c=r-(l<0?a:0),h=r-(l>0?a:0);if(c<n.shift||c>n.max||h<o.shift||h>o.max)continue;const u=n.shape(c),d=o.shape(h);if(!u.overlaps(d,.45)&&!s.some(m=>m!==n&&m!==o&&(u.overlaps(m.shape(m.shift),.45)||d.overlaps(m.shape(m.shift),.45)))){n.shift=c,o.shift=h;break t}}}for(const e of s)if(e.shift){const i=e.shape(e.shift);e.lift.pylons[e.i]=[i.x,e.lift.pylons[e.i][1],i.z]}return t}function Wc(y,t,s,e,i,n){const o=(y.x-t.x)*.5,r=(y.z-t.z)*.5,a=(s.x-y.x)*r-(s.z-y.z)*o>=0?1:-1,l=Math.cos(e*Math.PI),c=Math.sin(e*Math.PI)*a,h=l*o-c*r,u=l*r+c*o;i.set(y.x-o+h,y.y+(t.y-y.y)*e,y.z-r+u),n.set(-u*a,0,h*a).normalize()}const be=32;function yo(y,t){const s=[];for(let e=0;e<be;e+=t)for(let i=0;i<be;i+=t){const n=e*y+i,o=n+t*y,r=o+t,a=n+t;if(t===1||i>0&&e>0&&i+t<be&&e+t<be){s.push(n,o,a,o,r,a);continue}const l=(n+r)/2,c=(h,u,d)=>{const m=d?t:1,f=(u-h)/m;for(let p=0;p<m;p++,h+=f)s.push(h,h+f,l)};c(n,o,i===0),c(o,r,e+t===be),c(r,a,i+t===be),c(a,n,e===0)}return new Uint32Array(s)}class Gc{constructor(t,s){this.piste=s;const e=t.geometry,i=e.attributes.position,n=this.cols=Math.sqrt(i.count);this.pitch=(i.getX(n-1)-i.getX(0))/(n-1);const o=[yo(n,1),yo(n,2),yo(n,4)],r=new U;let a=0;for(let c=0;c<n-1;c+=be)for(let h=0;h<n-1;h+=be){const u=c*n+h,d=new Ys;for(let f=0;f<=be;f++)for(let p=0;p<=be;p++)d.expandByPoint(r.fromBufferAttribute(i,u+f*n+p));const m=o.map(f=>f.map(p=>p+u));m.push(s?.tile(m[0])??m[0]),a+=m[3].length,this.tiles.push({bounds:d.expandByScalar(2),levels:m,selected:-2})}if(s){s.extend(e);const c=new Uint32Array(a);let h=0;for(const u of this.tiles)c.set(u.levels[3],h),h+=u.levels[3].length;e.setIndex(new yt(c,1)),e.boundingBox=null,e.boundingSphere=null}const l=new kt;for(const[c,h]of Object.entries(e.attributes))l.setAttribute(c,h);this.index=new yt(new Uint32Array(e.index.count),1),this.index.setUsage(ee),l.setIndex(this.index),this.mesh=new et(l,t.material),this.mesh.name="TerrainTiles",this.mesh.receiveShadow=!0,this.mesh.frustumCulled=!1}mesh;guard=new so;previousRange=0;tiles=[];index;cols;pitch;hiddenBySlope(t,s){const{min:e,max:i}=s,n=Math.abs(e.x+i.x-2*t.x)>Math.abs(e.z+i.z-2*t.z),o=n?"x":"z",r=n?"z":"x",a=e[o]>t[o]?1:-1,l=a>0?e[o]-t[o]:t[o]-i[o];if(l<36||!this.mesh.visible)return!1;const c=l+i[o]-e[o],h=this.cols,u=h-1,d=this.pitch,m=u*d*.5;if(Math.max(Math.abs(t.x),Math.abs(t.z))>=m)return!1;const f=this.mesh.geometry.attributes.position,p=this.piste,g=(t[o]+m)/d,x=Math.min(225,l-2);t:for(let w=Math.round(g);w>0&&w<u;w+=a){const v=a*(w-g)*d;if(v<7)continue;if(v>x)break;const b=v/l,k=v/c,S=t.y+(i.y-t.y)*(i.y>t.y?b:k)+.18,T=e[r]-t[r],z=i[r]-t[r],R=(m+t[r]+Math.min(b*T,k*T)-.03)/d,L=(m+t[r]+Math.max(b*z,k*z)+.03)/d;if(!(R<0||L>=u)){for(let M=Math.floor(R);M<=L;M++){const A=n?w:M,P=n?M:w,F=this.tiles[Math.floor(P/be)*(u/be)+Math.floor(A/be)].selected;if(F!==0&&F!==3)continue t;const E=A+h*P,I=F===3&&p?p.offset[E]:-1,C=I>=0&&p?p.split:1,B=I>=0?h*h+I:E,N=n?I>=0&&p?p.stride:h:1,H=Math.max(0,(R-M)*C),V=Math.min(C,(L-M)*C);for(let O=Math.floor(H);O<V;O++){const _=f.getY(B+O*N),Z=f.getY(B+(O+1)*N)-_,X=Z>0?Math.max(0,H-O):Math.min(1,V-O);if(_+Z*X<S)continue t}}return!0}}return!1}update(t,s,e){if(!this.guard.changed(s,t,this.previousRange!==e))return;this.previousRange=e;let i=!1;for(const o of this.tiles){let r=-1;if(this.guard.intersects(o.bounds)){const a=o.bounds.distanceToPoint(t)-21,l=(o.selected===0||o.selected===3?920:840)*e,c=(o.selected===1?2850:2650)*e,h=o.selected===3?196:145;r=a<h&&o.levels[3]!==o.levels[0]?3:a<l?0:a<c?1:2}i||=r!==o.selected,o.selected=r}if(!i)return;let n=0;for(const o of this.tiles){if(o.selected<0)continue;const r=o.levels[o.selected];this.index.array.set(r,n),n+=r.length}this.mesh.geometry.setDrawRange(0,n),this.index.clearUpdateRanges(),this.index.addUpdateRange(0,n),this.index.needsUpdate=!0}}function us(y){y.updateMatrixWorld(!0);const t=[];return y.traverse(s=>{s instanceof et&&t.push({geo:s.geometry.clone().applyMatrix4(s.matrixWorld),mat:s.material})}),t}function ri(y,t,s,e,i,n,o){const r=new Fo(new Float32Array(s*16),16);r.setUsage(ee);const a=t.map(({geo:u,mat:d})=>{const m=new Ut(u,d,s);return m.instanceMatrix=r,m.count=0,m.frustumCulled=!1,m.castShadow=m.receiveShadow=e,m.userData.noAO=!e,y.add(m),m}),l=n&&s?n.length/s:0,c=l?t[0].geo.morphAttributes.position?.length??0:0;let h;if(c>=l&&l&&t.every(u=>u.geo.morphAttributes.position?.length===c)){h=new he(new Float32Array(s*(c+1)),c+1,s,$i,Wo);for(const u of a)u.morphTexture=h}return i&&(a[0].instanceColor=new Fo(new Float32Array(s*3),3).setUsage(ee)),{buffer:r,meshes:a,pack(u,d,m){if(h&&n){const f=h.image.data,p=d*(c+1);f[p]=1;for(let g=0;g<l;g++)f[p+g+1]=n[u*l+g];o&&c===l+2&&(f[p+l+1]=o[u*2],f[p+l+2]=o[u*2+1])}i&&a[0].setColorAt(d,i[u]),m.toArray(r.array,d*16)},finish(u){if(h&&u&&(h.needsUpdate=!0),i&&u){const d=a[0].instanceColor;d.clearUpdateRanges(),d.addUpdateRange(0,u*3),d.needsUpdate=!0}for(const d of a)d.count=u,d.visible=u>0;u>0&&(r.clearUpdateRanges(),r.addUpdateRange(0,u*16),r.needsUpdate=!0)}}}class pi{constructor(t,s,e,i,n,o,r=!0,a,l,c,h=0,u,d=0,m){if(this.matrices=i,this.distance=n,this.closeDistance=h,this.midDistance=d,this.castRequested=r,this.near=ri(t,s,i.length,r,a,l,m),this.far=ri(t,[e],i.length,!1,a),this.sphere.radius=o,this.count=i.length,this.detailed=new Uint8Array(i.length),!c){this.colourOnly=new Uint32Array(i.length);for(const f of this.near.meshes)f.onBeforeShadow=()=>{f.count=this.shadowCount},f.onAfterShadow=()=>{f.count=this.visibleCount}}if(c){this.close=ri(t,c,i.length,!1,a,l,m),u&&(this.intermediate=ri(t,u,i.length,!1,a,l,m)),this.second=new Uint16Array(i.length),this.makeLocal=()=>ri(t,u??s,i.length,!1,void 0,l,m);for(const f of this.near.meshes){const p=f.geometry,g=p.userData.sunIndices;f.onBeforeShadow=(x,w,v,b)=>{f.count=this.shadowCount,g&&p.setDrawRange(0,b instanceof qi&&b.right-b.left>=140?g:1/0)},f.onAfterShadow=()=>{f.count=this.visibleCount,g&&p.setDrawRange(0,this.omitTrim?g:1/0)}}}}near;far;sphere=new Ji;detailed;close;intermediate;second;local;makeLocal;colourOnly;castRequested;visibleCount=0;shadowCount=0;omitTrim=!1;fixed;cachePlantings(){this.fixed={guard:new so,range:0,candidates:[],cards:0}}count;setShadows(t){this.castRequested=t;for(const s of this.near.meshes)s.castShadow=t}guestPass(t,s){if(this.close){if(t==="shadow"&&s&&this.makeLocal){let e=0;for(let i=0;i<this.count;i++){const n=this.matrices[i];this.sphere.center.setFromMatrixPosition(n),s.intersectsSphere(this.sphere)&&(this.local??=this.makeLocal()).pack(i,e++,n)}this.local?.finish(e);for(const i of[this.near,this.close,this.intermediate,this.far])if(i)for(const n of i.meshes)n.visible=!1;return}if(this.local)for(const e of this.local.meshes)e.visible=!1;for(const e of this.far.meshes)e.visible=t==="colour"&&e.count>0;if(this.intermediate)for(const e of this.intermediate.meshes)e.visible=t==="colour"&&e.count>0;for(const e of this.close.meshes)e.visible=t==="colour"&&e.count>0;for(const e of this.near.meshes)e.count=t==="shadow"?this.shadowCount:this.visibleCount,e.visible=t==="colour"?this.shadowCount>0:e.count>0}}update(t,s,e,i,n=0){let o=1/0,r=0,a=0,l=0,c=0,h=this.count,u=0;const d=this.fixed,m=d?.guard.changed(s,t,d.range!==e);if(d){if(m){d.candidates.length=0,d.range=e;const p=(this.distance*e*1.1+22)**2;for(let g=0;g<this.count;g++){const x=this.matrices[g];this.sphere.center.setFromMatrixPosition(x).distanceToSquared(t)<p?d.candidates.push(g):(this.detailed[g]=0,d.guard.intersectsSphere(this.sphere)&&this.far.pack(g,a++,x))}d.cards=a}else a=d.cards;if(!m&&!d.candidates.length)return}const f=d?d.candidates.length:this.count;for(let p=0;p<f;p++){const g=d?d.candidates[p]:p,x=this.matrices[g],w=this.sphere.center.setFromMatrixPosition(x),v=w.distanceToSquared(t),b=this.distance*e*(this.detailed[g]?1.1:1),k=this.closeDistance*(this.detailed[g]===2?1.18:1),S=this.midDistance*(this.detailed[g]>=2?1.12:1);if(v<b*b){this.detailed[g]=1;const T=!i||s.intersectsSphere(this.sphere),z=this.castRequested&&(!i||i.intersectsSphere(this.sphere));if(!T){if(!z)continue;if(this.second){this.second[--h]=g;continue}}if(this.colourOnly&&!z){this.colourOnly[u++]=g;continue}this.close&&v<k*k&&T?(this.detailed[g]=2,this.second[c+l]=g,this.close.pack(g,l++,x)):this.intermediate&&v<S*S&&T?(this.detailed[g]=3,this.second[c+l]=g,this.intermediate.pack(g,c++,x)):(this.second&&(o=Math.min(o,s.planes[5].distanceToPoint(w))),this.near.pack(g,r++,x))}else this.detailed[g]=0,s.intersectsSphere(this.sphere)&&this.far.pack(g,a++,x)}if(this.second){this.omitTrim=n>0&&o-this.sphere.radius>n*(this.omitTrim?.069:.082);for(const p of this.near.meshes){const g=p.geometry,x=g.userData.sunIndices;x&&g.setDrawRange(0,this.omitTrim?x:1/0)}this.visibleCount=r;for(let p=0;p<l+c;p++){const g=this.second[p];this.near.pack(g,r++,this.matrices[g])}for(let p=h;p<this.count;p++){const g=this.second[p];this.near.pack(g,r++,this.matrices[g])}this.shadowCount=r}if(this.colourOnly){this.shadowCount=r;for(let p=0;p<u;p++){const g=this.colourOnly[p];this.near.pack(g,r++,this.matrices[g])}this.visibleCount=r;for(const p of this.near.meshes)p.castShadow=this.castRequested&&this.shadowCount>0}this.close?.finish(l),this.intermediate?.finish(c),this.near.finish(r),this.second&&this.guestPass("colour"),this.far.finish(a)}}function jc(y){const n={chair:[[0,-1.35,0,.12,2.7,.12,3752010],[0,-3.42,0,3.22,.9,.85,3752010],[0,-2.85,0,3.22,.36,1.12,16292152]],gondola:[[0,-1.4,0,.16,2.8,.25,3752010],[0,-3.59,0,2.72,1.68,3.18,4348266],[0,-4.94,0,2.82,1.12,3.3,13186596],[0,-2.8,0,2.78,.2,3.25,14082017]],pylon:[[0,6.9,0,.94,14,.94,9015450],[0,13.88,0,7,.66,1.5,3752010],[0,1.46,0,1.5,2.42,1.5,15117330]],station:[[0,-6.21,0,13.4,13,20.4,7961984],[0,7.73,0,12.6,2.9,20.5,4348266],[0,6.34,0,12.85,.46,20.7,13186596],[0,9.4,0,13,.3,20.9,15397628],...[-1,1].flatMap(o=>[-1,1].map(r=>[o*5.9,3.3,r*7.4,.55,6.1,.65,3752010]))]}[y].map(([o,r,a,l,c,h,u])=>{const d=new ht(l,c,h).translate(o,r,a),m=new wt(u),f=new Float32Array(d.attributes.position.count*3);for(let p=0;p<f.length;p+=3)m.toArray(f,p);return d.setAttribute("color",new yt(f,3)),d});return{geo:pe(n),mat:new zs({vertexColors:!0})}}function Vc(y,t=!1){const s=document.createElement("canvas");s.width=768,s.height=384;const e=s.getContext("2d");let i=y?3121:7703;const n=()=>((i=Math.imul(i,1664525)+1013904223)>>>0)/4294967296;for(let u=0;u<4;u++){e.save(),e.translate(u*192,0),e.beginPath(),e.rect(1,0,190,384),e.clip(),e.lineCap="round";const d=(x,w,v,b,k,S)=>{e.strokeStyle=S,e.lineWidth=k,e.beginPath(),e.moveTo(x,w),e.lineTo(v,b),e.stroke()},m="#483b36",f=[304,253,329,216][u],p=[6,11,4,31][u],g=[.64,.41,.28,.76][u];d(96,384,96,p+94,6,m),d(96,p+94,96,p,3,m);for(const x of[-1,1]){const w=1-x*.072*u;let b=u===1?220:f-23*n();for(;b>0;){const k=b/f,S=(4+82*k**[.78,.52,1.2,.34][u])*(.56+.55*n())*w,T=n()<.11*u*k,z=u===3?1-.45*k:1,R=Math.min(86,S*z),L=p+b,M=R*(.16+.48*n()),A=x*R,P=(n()+g)*.65;d(96,L,96+A,L+M,1+k*2,m);for(let F=0;F<3&&!T;F++){const E=A*(1-F*.18),I=M*(1-.22*F),C=L+F*4,B=F===0?"#173032":F===1?"#254038":"#375449";for(let N=0;N<=12;N++){const H=N/12,V=96+E*H,O=C+I*H+(5+5*k)*Math.sin(3.14*H),_=(5+13*n())*(.36+.64*k);if(d(V,O,V+x*_*.52,O+_,3.4+n()*4,B),F===2&&n()<P){const Z=P*(.54+.56*n());d(V,O-2,V+x*_*.67,O-1,Z*(4+6*k),"#91a6b8"),d(V,O-5,V+x*_*.41,O-4,Z*(3+5*k),"#e1ebf3")}}}b-=(3+9*n()+u*1.2)*(1+.62*k)}}if(u===1||u===3){const x=u===1?-1:1;d(96,338,96+x*32,98,3.6,m);for(let w=0;w<24;w++){const v=103+6*w,b=96+x*(338-v)/7.5,k=(4+w*1.57)*(.53+.54*n());d(b,v,b+x*k,v+.72*k,5+5*n(),"#243931"),n()<g&&d(b,v-3,b+x*k,v+.69*k-4,6,"#cad7de")}}e.restore()}const o=y?6.8:5.1,r=y?9:10,a=new Ot(o,r,1,3).translate(0,r/2,0),l=pe([a,a.clone().rotateY(Math.PI/2)]),c=new $t(s);c.colorSpace=Gt;for(let u=0;u<l.attributes.normal.count;u++){const d=l.attributes.normal;d.setXYZ(u,d.getX(u)*.5,.866,d.getZ(u)*.5)}const h=new zs({map:c,alphaTest:.32,alphaToCoverage:t,side:Wt,emissive:1909803});return h.onBeforeCompile=u=>{const d=`varying vec3 vCrown;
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
    `)},{geo:l,mat:h}}const We=14871802,jt=3424841,ie=2572096,Lt=11901307,Ct=8603689,Le=11955256,zt=3679521,Ke=9981240,He=14731952,Qe=2502967,Oi=new ht,Yi=new Ot,qs=new kt;qs.setAttribute("position",new mt([-.5,0,0,.5,0,0,0,1,0],3));qs.setAttribute("normal",new mt([0,0,1,0,0,1,0,0,1],3));qs.setIndex([0,1,2]);class bo{positions=[];normals=[];colors=[];indices=[];uv=[];put(t,s,e,i=1){const n=this.positions.length/3,o=new wt(e),r=new U,a=t.attributes,l=[Lt,8418927,7958374].includes(e)?1:[Ct,Le,Ke,zt,9918258].includes(e)?0:[jt,ie,Qe].includes(e)?2:3,c=[0,1,2].map(h=>Math.min(.49,r.setFromMatrixColumn(s,h).length()*.019));for(let h=0;h<a.position.count;h++){r.fromBufferAttribute(a.position,h).applyMatrix4(s),this.positions.push(r.x,r.y,r.z),r.fromBufferAttribute(a.normal,h).transformDirection(s),this.normals.push(r.x,r.y,r.z);const u=t===Oi&&r.y<-.5?.64:1;if(this.colors.push(o.r*u,o.g*u,o.b*u),t===Yi)this.uv.push(a.uv.getX(h)*i,a.uv.getY(h));else{const d=t===Oi?a.uv.getX(h):a.position.getX(h)+.5,m=t===Oi?a.uv.getY(h):a.position.getY(h);this.uv.push(.005+l%2*.5+d*c[a.normal.getX(h)?2:0],.505-Math.floor(l/2)*.5+m*c[a.normal.getY(h)?2:1])}}for(const h of t.index.array)this.indices.push(h+n)}mesh(t,s){const e=new kt;for(const[n,o]of Object.entries({position:this.positions,normal:this.normals,color:this.colors,uv:this.uv}))o.length&&e.setAttribute(n,new mt(o,n==="uv"?2:3));e.setIndex(this.indices);const i=new et(e,t);return i.castShadow=s,i.receiveShadow=!0,i}}function Go(y,t,s){const e=document.createElement("canvas");e.width=y,e.height=t,s(e.getContext("2d"));const i=new $t(e);return i.colorSpace=Gt,i.anisotropy=4,i.wrapS=Bt,i}function Xc(){return Go(1024,1024,y=>{let t=37;const s=()=>(t=Math.imul(1664525,t)+1013904223>>>0)/4294967296,e=n=>{y.fillStyle="rgb("+n+","+n+","+n+")"};e(251),y.fillRect(0,0,1024,1024),e(150),y.fillRect(0,0,512,512);for(let n=0;n<512;n+=5){e(Math.floor(216+39*s())),y.fillRect(n,0,4.6,512);for(let o=0;o<22;o++)e(Math.floor(196+52*s())),y.fillRect(n+s()*4,s()*512,.62,25+s()*55)}e(170),y.fillRect(512,0,512,512);for(let n=0;n<512;){const o=5+Math.floor(s()*5);for(let r=512;r<1024;){const a=8+Math.floor(s()*15);e(Math.floor(185+s()*70)),y.fillRect(r,n,a-1,o-.9),e(250),y.fillRect(r,n,a-1,.62),r+=a}n+=o}for(let n=0;n<512;n+=11)e(190),y.fillRect(n,512,1,512);const i=y.getImageData(0,0,1024,1024);for(let n=0;n<i.data.length;n+=4){const o=(s()-.5)*(n<2097152?35:11);for(let r=0;r<3;r++)i.data[n+r]+=o}y.putImageData(i,0,0)})}function Yc(){const y=Go(256,256,t=>{t.fillStyle="#1c2228",t.fillRect(0,0,256,256);const s=t.createLinearGradient(0,0,0,256);for(const[e,i]of["#243441","#435564","#748999","#435465","#263747","#516574"].entries())s.addColorStop(e/5,i);for(let e=0;e<2;e++){const i=e*124+7;t.fillStyle=s,t.fillRect(i,7,118,241),t.fillStyle="#1529369c";for(let n=0;n<118;n++){const o=147+15*Math.sin((n+i)*.04)+6*Math.cos(n*2);t.fillRect(i+n,o,1,248-o)}t.fillStyle="#c0a58b4f";for(let n=0;n<5;n++)t.fillRect(i+n*23,194+n%3*7,10,47);t.fillStyle="#ffffff40",t.fillRect(i,7,3,241),t.fillStyle="#efebe633",t.fillRect(i,7,14+e*7,241),t.fillStyle="#252830",t.fillRect(i,60,118,6)}});return new ct({map:y,vertexColors:!0,roughness:.27,emissive:16757601,emissiveMap:y,emissiveIntensity:0})}class Ne{constructor(t,s){this.owner=t,this.id=s}solid=new bo;detail=new bo;glass=new bo;frame=new vt;at(t,s,e,i=0,n=1){return this.frame.makeRotationY(i).scale(new U(n,n,n)).setPosition(t,s,e),this}place(t,s,e,i,n,o,r=0,a=0,l=0){return new vt().makeRotationFromEuler(new $n(l,r,a,"YXZ")).scale(new U(i,n,o)).setPosition(t,s,e).premultiply(this.frame)}box(t,s,e,i,n,o,r,a=0,l=0,c=!1){(c?this.detail:this.solid).put(Oi,this.place(t,s,e,i,n,o,0,a,l),r)}window(t,s,e,i,n,o,r=0,a=16777215){this.glass.put(Yi,this.place(t,s,e,i,n,1,r),a,o)}sign(t,s,e,i,n,o,r="#322622"){const a=Go(768,96,c=>{c.fillStyle=r,c.fillRect(0,0,768,96),c.fillStyle="#fff4da",c.font="bold 64px system-ui",c.textAlign="center",c.fillText(t,384,70,724)}),l=new et(Yi,new te({map:a}));l.applyMatrix4(this.place(s,e,i,n,o,1)),this.owner.group.add(l),this.owner.near.push(l)}roof(t,s,e,i,n,o,r=zt,a=Ct,l=.86){const c=Math.atan2(o,i/2),h=(i/2+l)/Math.cos(c);for(const u of[-1,1]){this.solid.put(qs,this.place(t,s,e+u*n/2,i,o,1,u<0?Math.PI:0),a);const d=t+u*(i/2+l)/2,m=s+o-h*Math.sin(c)/2;this.box(d,m,e,h+.17,.48,n+l*2,r,-u*c),this.box(d,m+.32,e,h+.12,.22,n+l*1.85,We,-u*c),this.box(d,m-.07,e+n/2+l,h+.18,.55,.21,a,-u*c,0,!0)}}rail(t,s,e,i){this.box(t,s+1.03,e,i,.13,.16,zt,0,0,!0),this.box(t,s+.45,e,i,.07,.1,Qe,0,0,!0);const n=Math.ceil(i/1.25);for(let o=0;o<=n;o++)this.box(t-i/2+i*o/n,s+.52,e,.085,1.04,.1,Qe,0,0,!0)}stairs(t,s,e){for(let i=0;i<e;i++){const n=1.2-i*.18;this.box(0,n-3,s+.35*i,t+i*.17,6,.38,7958374,0,0,!0)}}block(t,s,e,i,n,o,r,a){const l=a??ts(this.owner.terrain,t,s,e,i/2,n/2,1.1);return this.at(t,l,s,e),this.owner.world.addBox("jilin-"+this.id,t,s,e,i/2,n/2,l+o+2),this.box(0,-5.55,0,i+.32,14,n+.32,8418927),this.box(0,o/2+.5,0,i,o-1,n,r),l}wing(t,s,e,i,n,o,r,a=jt,l=!1){const c=Math.hypot(e-t,i-s),h=Math.atan2(e-t,i-s),u=(t+e)/2,d=(s+i)/2,m=o*3.27+1.75,f=this.block(u,d,h,n,c,m,r);this.roof(0,m,0,n,c,Math.min(4.8,n*.22),a,r,1.13);const p=Math.max(2,Math.round(c/4.3)),g=c/p;for(const x of[-1,1]){this.box(x*n/2,2.5,0,.45,3.6,c,Lt);for(let w=0;w<o;w++){const v=w*3.27+1.3;this.window(0,v+1.55,x*(c/2+.13),n*.65,2.12,Math.round(n/4),x<0?Math.PI:0),this.box(0,v+.26,x*(c/2+.24),n*.72,.16,.55,a,0,0,!0);for(let b=0;b<p;b++){const k=-c/2+(b+.5)*g;this.window(x*(n/2+.25),v+1.57,k,g*(w?.69:.86),w?2.05:2.6,1,x*Math.PI/2,(b*3+w*5)%7===0?13346690:16777215),w&&l&&b%4!==3&&(this.box(x*(n/2+.65),v,k,1.58,.17,g-.13,zt,0,0,!0),this.box(x*(n/2+1.3),v+.56,k,.12,.96,g-.24,a,0,0,!0),this.box(x*(n/2+1.3),v+1.08,k,.18,.08,g-.2,We,0,0,!0))}}for(let w=0;w<=p;w++){const v=-c/2+w*g;this.box(x*(n/2+.17),m/2,v,.62,m,.57,w%4===0?Lt:zt)}this.box(x*n/2,4.55,0,1.7,.38,c+.5,a),this.box(x*n/2,4.8,0,1.8,.12,c+.6,We)}if(o>3){for(const x of[-1,1]){const w=Math.min(4.8,n*.22);this.box(0,m+.02,x*(c/2+.28),n+.62,.44,.69,zt);for(let v=-2;v<=2;v++){const b=w*(.79-Math.abs(v)*.16);this.window(v*n*.13,m+b/2+.18,x*(c/2+.13),n*.114,b,1,x>0?0:Math.PI)}for(let v=-c/2+6;v<=c/2-3;v+=12)this.at(u+Math.cos(h)*x*n*.355+Math.sin(h)*v,f,d-Math.sin(h)*x*n*.355+Math.cos(h)*v,h+x*Math.PI/2),this.box(0,m+1,0,4,3.3,5,r),this.roof(0,m+2.65,0,4,5,1.45,a,zt,.44),this.window(0,m+1.62,2.57,2.73,1.7,2),this.box(0,m+.66,2.6,3.26,.22,.7,a,0,0,!0);this.at(u,f,d,h)}for(let x=0;x<c-9;x+=14){const w=x-c/2+6;this.box(0,m+2.4,w,2,6.1,1.7,Lt),this.box(0,m+5.5,w,2.32,.38,2,a),this.box(0,m+5.75,w,2.4,.16,2.05,We)}}return f}finish(){const t=this.owner;for(const[s,e]of[[this.solid,t.wall],[this.detail,t.wall],[this.glass,t.glazing]]){if(!s.positions.length)continue;const i=s.mesh(e,s===this.solid);i.name="吉林 · "+this.id,t.group.add(i),s!==this.solid&&t.near.push(i)}}}class Zc{constructor(t,s,e){this.terrain=t,this.world=s,this.beidahu=e,e?this.northLake():this.songhua()}group=new Mt;near=[];wall=new ct({map:Xc(),vertexColors:!0,roughness:.82});glazing=Yc();entrance(t,s){const e=s?20:15,i=10.3;t.box(0,5.55,-.8,e,9.5,1.55,Ct),t.roof(0,i,-7,e,14,e*.257,zt,Le),t.window(0,3.26,.08,e-.65,3.92,6);for(let o=-2;o<=2;o++){t.box(o*e*.166,3.05,.18,.15,3.8,.25,Qe);for(const r of[-1,1])t.box(o*e*.166+r*.23,2.6,.34,.06,.78,.08,He,0,0,!0)}t.window(0,8.1,.08,e-.65,4.48,6);for(let o=-4;o<=4;o++){const r=(5-Math.abs(o))*e*.048;t.window(o*e/10,i+r/2,.095,e/10-.065,r,1)}for(const o of[-1,1])t.box(o*e*.48,6,.18,.65,10.1,.56,Le),t.box(o*e*.155,10,.19,.43,7,.45,Le),t.box(o*e*.48,3,.2,.92,4.4,.88,Lt),t.box(o*e*.25,i+e*.128,.46,e*.575,.45,1.1,Ct,-o*.475);if(t.box(0,5.45,.32,e+.8,1.72,1.52,zt),t.sign(s?"北大湖     BDH   HEY! BEIDAHU":"松花湖    SONGHUA LAKE",0,5.45,1.1,e+.5,1.59),s){for(let o=0;o<6;o++)t.box(0,12.87,.33,1.98,1.98,.27,13194792,o*Math.PI/12);for(let o=0;o<12;o++)t.box(.85*Math.sin(o*Math.PI/6),12.87+.85*Math.cos(o*Math.PI/6),.48,.1,.14,.08,He,o*Math.PI/6);t.box(0,13.19,.54,.12,.73,.12,zt),t.box(.28,12.87,.54,.62,.12,.12,zt)}const n=new U(0,1.3,1.74).applyMatrix4(t.frame);this.world.addBox("jilin-"+t.id+"入口",n.x,n.z,s?0:-.21,e/2+.5,2,n.y+12),t.box(0,-1.79,1.74,e+1,6,3.7,6642773),t.stairs(e,3.76,14);for(const o of[-1,1]){t.rail(o*(e*.5+3.5),1.22,1.9,6);for(let r=0;r<3;r++){const a=o*(e*.5+2.5+r*3.6);t.box(a,-.5,5,3.32,1.32,1.23,Ct),t.box(a,.22,5,3.4,.19,1.3,We),t.box(a,.65,6.75,3,.12,.14,zt);for(let l=-4;l<=4;l++)t.box(a+l*.27,.37,6.6,.132,1.86,.11,[16732945,jt,12918837,16432177][(l+4)%4],.14*Math.sin(r+l),-.18,!0)}}}northLake(){const t=new Ne(this,"北大湖雪具大厅");t.wing(-338,-777,-341,-742,18,2,Ct),t.wing(-349,-748,-300,-721,20,2,Ct),t.wing(-261,-732,-225,-766,22,2,Ct),t.wing(-227,-762,-219,-810,21,2,Ct),t.wing(-219,-806,-227,-831,22,2,Ct);const s=t.block(-282,-735,0,53,42,10.2,Ct);t.at(-282,s,-714),t.box(0,2.45,0,53,4,.6,Lt);for(const r of[-1,1]){t.window(16*r,3,.36,10,3.4,4),t.window(16*r,7.26,.13,10,3.12,4),t.box(16*r,4.85,.3,10,.25,.91,zt),t.box(13.56*r,1.04,1.35,6.82,.53,4.44,Lt),t.box(13.56*r,-.95,1.35,6.82,3.93,4.44,Lt),t.box(r*12,13,-8,2,7,1.8,Lt),t.box(r*12,16.62,-8,2.27,.26,2.1,We),t.box(r*21,6.1,.45,8.6,13,6,Lt),t.box(r*21,12.45,.46,8.64,4.5,6.06,9918258),t.roof(r*21,14.65,-4,8.7,15.2,2.9,zt,Ct),t.window(r*21,3,3.52,6.72,3.78,3),t.window(r*21,8.06,3.52,5.16,3.15,2),t.box(r*21,5.69,3.93,6.16,.45,2,zt),t.rail(r*21,5.87,4.87,6);for(let a=-2;a<=2;a++)t.box(r*21+1.48*a,12.54,3.53,.115,3.86,.1,zt,0,0,!0)}t.at(-282,s,-735,Math.PI/2),t.roof(0,10.2,0,42,53,5.38,zt,Ct),t.at(-282,s,-712),this.entrance(t,!0),t.finish();const e=new Ne(this,"Club Med");e.wing(-301,-933,-258,-926,23,6,He,jt,!0),e.wing(-261,-929,-242,-897,22,5,Lt,jt,!0),e.wing(-251,-902,-205,-898,22,6,He,jt,!0),e.wing(-211,-904,-189,-876,22,5,Lt,jt,!0),e.wing(-358,-995,-358,-959,26,6,He,jt,!0),e.wing(-360,-966,-339,-935,25,5,Lt,jt,!0),e.wing(-344,-939,-313,-939,23,6,He,jt,!0),e.block(-240,-890,0,15,15,9,Ct),e.roof(0,9,0,15,15,4.5),e.window(0,4.2,7.56,12,5,4),e.sign("Club Med   ·   北大湖",0,7.7,7.65,12,1.55),e.finish();const i=new Ne(this,"假日酒店");i.wing(-696,-803,-696,-752,18,9,He,jt,!0),i.wing(-696,-759,-680,-737,19,8,Le,jt,!0),i.wing(-681,-744,-701,-696,18,7,He,jt,!0),i.block(-671,-741,1.57,16,13,6.2,Lt),i.roof(0,6.2,0,16,13,3),i.window(0,3,6.6,14,4,5),i.sign("Holiday Inn   假日酒店",0,5.8,6.66,13,1.32,"#345535"),i.finish();const n=new Ne(this,"北美时光");n.wing(-749,-893,-673,-852,21,8,He,jt,!0),n.wing(-678,-858,-678,-806,20,9,9985347,jt,!0),n.block(-701,-855,-.49,14,16,30,Ct),n.box(0,30.2,0,16,1,18,jt),n.box(0,30.79,0,16,.21,18,We);for(let r=0;r<8;r++)n.window(0,3+r*3.39,8.1,10,2.68,4);n.sign("北美时光   BEIDAHU",0,28.35,8.3,13,1.45),n.finish();const o=new Ne(this,"G 索站侧咖啡区");o.block(-1076,1325,2.867,16,11,5.3,Ct),o.roof(0,5.3,0,16,11,2.06,jt);for(const r of[-1,1])o.window(0,2.94,r*5.6,14,3.1,6,r<0?Math.PI:0),o.window(r*8.1,2.94,0,8,3.1,3,r*Math.PI/2);o.sign("G    ·    COFFEE",0,4.92,5.64,10,1.01),o.rail(0,1.05,6.8,15),o.box(0,-2,5.9,16,6,2.4,Lt),o.finish()}songhua(){const t=new Ne(this,"松花湖雪具大厅");t.wing(452,-1226,452,-1164,26,3,Ke,ie),t.wing(450,-1175,476,-1168,17,2,Lt,ie);const s=t.block(457,-1168,-.21,30,27,10.4,8475973);t.roof(0,10.4,0,30,27,5.1,ie,Ct),t.at(454.1,s,-1154,-.21);for(const d of[-1,1])t.box(11.5*d,5.4,0,6,10.8,6,Lt),t.roof(11.5*d,10.8,0,6.4,6.2,2.4,ie,Ke),t.window(11.5*d,5.4,3.12,4,7.7,2),t.box(11.5*d,5.4,3.12,4.2,.48,.4,zt);t.at(453.68,s,-1151.8,-.21),this.entrance(t,!1),t.finish();const e=new Ne(this,"西武王子大饭店");e.wing(514,-1152,543,-1181,19,6,Ke,ie,!0),e.wing(541,-1176,530,-1235,19,5,Ke,ie,!0),e.wing(589,-1194,657,-1196,19,6,Ke,ie,!0),e.wing(652,-1201,652,-1142,21,5,11233617,ie,!0),e.wing(617,-1237,618,-1200,19,5,Lt,ie,!0),e.wing(641,-1225,641,-1197,19,5,Ke,ie,!0),e.wing(651,-1216,651,-1198,20,5,Ke,ie,!0),e.wing(601,-1186,639,-1148,23,5,Lt,ie,!0),e.wing(540,-1197,599,-1197,29,4,8735284,ie,!0);for(const[d,m,f]of[[571,-1182,0],[565,-1215,Math.PI]]){const p=e.block(d,m,f,27,20,12,Lt);e.roof(0,12,0,27,20,6.8,ie,Ct,1.64),e.window(0,7.33,10.15,23,8.91,9);for(let g=-4;g<=4;g++){const x=5.85-Math.abs(g)*1.21;e.window(g*2.38,12+x/2,10.18,2.15,x,1)}e.box(0,12,10.3,26,.55,1.25,zt);for(const g of[-1,1])e.box(g*6.5,15.45,10.44,15,.53,1.55,zt,-g*.46);for(let g=-3;g<=3;g++)e.box(g*3.71,6.43,10.3,.5,11.6,.82,zt);e.at(d+Math.sin(f)*14,p,m+Math.cos(f)*14,f),e.box(0,5,0,18,.73,10,Ct),e.roof(0,5.36,0,18,10,3.66,ie);for(const g of[-1,1])e.box(g*7.5,2,4,1.32,6,1.4,Lt),e.box(g*6.6,4,4,.47,3,.63,zt,-g*.88);e.sign("西武王子大饭店   PRINCE HOTEL",0,5.45,5.14,15,1.36)}e.finish();const i=new Ne(this,"吉林 ONE"),n=ts(this.terrain,402,1286,Math.PI,19,16,.7);i.block(402,1286,Math.PI,41,37,1.9,Lt,n),i.box(0,1.96,0,42,.23,38,We),i.box(0,-7,0,41.7,17.68,37.6,8418927),this.world.addBox("jilin-吉林 ONE",402,1286,Math.PI,20.85,18.8,n+15);for(const d of[-1,1]){for(let m=-18;m<=18;m+=6)i.box(m,-5.8,d*18.9,.85,15.3,.65,Lt),m<18&&i.window(m+3,-1.21,d*18.88,4.9,3.33,2,d>0?0:Math.PI);for(let m=-15;m<=15;m+=5)i.box(d*20.93,-5.8,m,.78,15.3,.96,Lt);i.box(0,.82,d*18.9,42,.52,.58,Ct)}i.rail(0,2.1,18.8,41);for(const d of[-1,1]){i.box(d*20.6,3.1,0,.18,.16,37,zt);for(let m=-18;m<=18;m+=2)i.box(d*20.6,2.53,m,.12,1,.12,zt,0,0,!0)}for(const[d,m,f,p,g,x]of[[0,-4,18,26,10,Ct],[-12,-4,10,20,7.6,Lt],[12,-6,10,19,6,zt],[4,9,14,10,5.35,Ct]]){i.at(402-d,n+2,1286-m,Math.PI),i.box(0,g/2,0,f,g,p,x),i.roof(0,g,0,f,p,f*.274,jt,x);for(const w of[-1,1])i.window(0,g*.52,w*(p/2+.06),f*.82,g*.69,Math.ceil(f/3),w<0?Math.PI:0),i.window(w*(f/2+.07),g*.52,0,p*.87,g*.67,Math.ceil(p/3),w*Math.PI/2);i.box(0,g-.08,p/2+.16,f,.26,.32,Le),i.box(0,g+f*.137,p/2+.12,.32,f*.274,.35,zt);for(const w of[-1,1])i.box(w*f*.43,g/2,p/2+.17,.45,g,.48,Le),i.box(w*f*.2,g+f*.065,p/2+.14,.32,f*.16,.37,Le);g>6&&i.box(0,g*.57,0,f+.55,.42,p+.55,zt),d===4&&i.sign("吉林   ONE",0,4.82,5.15,10,1.1)}i.at(402,n,1286,Math.PI);for(let d=0;d<4;d++){const m=-15+d*3.5;i.box(m,2.8,13,2.32,.16,1.15,Ct,0,0,!0);for(const f of[-1,1])i.box(m+f*.81,2.4,13,.12,.83,.82,Qe,0,0,!0),i.box(m,2.48,13+f,2.16,.65,.42,Le,0,0,!0)}i.finish();const o=new Ne(this,"森之舞台"),r=[718,1295],a=[724,1319],l=[710,1310],c=Math.max(...[r,a,l].map(([d,m])=>this.terrain.getBaseHeight(d,m)))+.4,h=Math.hypot(r[0]-a[0],r[1]-a[1])/2,u=-Math.atan2(a[1]-r[1],a[0]-r[0]);this.world.addBox("jilin-lookout",718,1308,u,11,3.5,c+5),this.world.addBox("jilin-lookout",713,1309,u,5,3.5,c+5);for(const[d,m]of[[r,l],[l,a]]){const f=-Math.atan2(m[1]-d[1],m[0]-d[0]);o.at((d[0]+m[0])/2,c,(d[1]+m[1])/2,f);const p=Math.hypot(m[0]-d[0],m[1]-d[1]);o.box(0,2.46,0,p,5.15,.39,jt),o.box(0,2.3,-.24,p,4.5,.16,Le);for(let g=0;g<p;g+=.41)o.box(g-p/2,2.3,.21,.07,4.6,.1,Qe,0,0,!0)}o.at(721,c,1307,u);for(const[d,m]of[[.26,Le],[4.55,Ct],[5.18,We]])o.solid.put(qs,o.place(0,d,0,h*2,11.41,1,0,0,Math.PI/2),m),o.solid.put(qs,o.place(0,d,0,h*2,11.41,1,Math.PI,0,-Math.PI/2),m);o.box(0,4.83,0,h*2,.59,.35,zt),o.box(0,5.11,0,h*2,.14,.46,We),o.box(0,.01,0,h*2,.5,.38,Ct);for(const d of[-1,1])o.box(d*5,-5,2,.33,10,.33,Qe);o.rail(0,.25,0,h*2),o.finish()}terminal(t,s,e,i,n,o,r){if(!(this.beidahu?["G索","大G","E索","K索"]:["A索","C索","B索"]).includes(t))return;const a=new Ne(this,t+(s?"下站":"上站"));a.at(e,i,n,o,r);const l=!this.beidahu,c=l&&s;a.roof(0,10.62,0,13.8,21.4,c?3.88:2,l?ie:jt,l?Ct:zt,1);for(const h of[-1,1]){a.box(h*6.65,9.33,0,.37,2.68,21.25,l?Ct:Qe),a.window(h*6.87,9.22,0,20,1.9,9,h*Math.PI/2),a.box(h*6.94,7.97,0,.28,.37,21.6,l?Ke:12669733);for(const u of[-1,1])a.box(h*6.23,4.81,u*10.3,.76,11.42,.72,l?Ct:Qe),a.box(h*6.23,1.38,u*10.3,1.05,3.78,1,Lt),a.box(h*5.3,8.4,u*10.65,.37,3.35,.47,Ct,-h*.68)}a.box(0,9.73,0,13.34,2.03,21.55,zt),a.sign(t+(s?"   下站   BASE":"   上站   SUMMIT"),0,9.86,10.82,11.45,1.66,l?"#683927":"#183442"),l&&s&&t==="A索"&&(a.box(0,12,10.8,1.73,1.73,.18,He,Math.PI/4),a.box(0,12.31,10.93,.11,.62,.07,zt),a.box(.22,12,10.93,.45,.12,.07,zt)),a.finish()}prepareView(t){for(const s of this.near){s.geometry.boundingSphere||s.geometry.computeBoundingSphere();const e=s.geometry.boundingSphere,i=s.geometry===Yi?s.position:e.center;s.visible=t.distanceToSquared(i)<(600+e.radius)**2}}}function Ae(y,t,s){const e=y/t,i=Math.floor(e),n=e-i,o=a=>{let l=Math.imul(a+Math.round(s*3251),2246822507);return l=Math.imul(l^l>>>16,3266489909),((l^l>>>13)>>>0)/4294967296},r=o(i);return r+(o(i+1)-r)*n*n*(3-2*n)}function wn(y,t,s,e){return{x:(s>0?y*.185:y*.052)+1.37*e,z:s*t*(.436+.087*e*s+.041*Math.sin(e+y))}}function yn(y,t,s,e,i,n,o=!1){const r=o?t:y,a=Math.ceil(r*4.3),l=new Ot(1,1,a,5),c=l.attributes.position,h=new Float32Array(c.count),u=new U,d=[[.046,-.31],[.21,.78],[.337,1],[.474,.72],[.605,.17],[.695,-.25]];i.updateMatrix();for(let g=0;g<=a;g++){const x=(g/a-.5)*e*r,v=.57*Ae(x,3.24,r*e)+.31*Ae(x,.87,t-.54*e)+.12*Ae(x,.37,3*t),b=D.smoothstep(v,.11,.46),k=!o&&e>0?D.smoothstep(Math.abs(x),.54*y/s,1.1*y/s):1,T=D.smoothstep(.5*r-Math.abs(x),.06,.51)*k*b,z=T*(.104+.45*v),R=.35*Ae(x,1.49,e*t)+.65*Ae(x,.64,y+.7);for(let L=0;L<d.length;L++){const[M,A]=d[L],P=g+(a+1)*L,F=e*((o?y:t)*.5+M+Math.max(0,M-.31)*(.31*v-.14)*T),E=o?F:x,I=o?-x:F;u.set(E,0,I).applyMatrix4(i.matrix);const C=n(u.x,u.z)-i.position.y,B=.043*Math.cos(6*x+L*2+t)+.016*Math.sin(x*2.1+L),N=D.smoothstep(M,.36,.64)*(.029+.132*R),H=C+(L===5?-.104:A*z+T*B-N-(1-T)*.11);c.setXYZ(P,E,H,I),h[P]=D.smoothstep(H-C,.016,.203)}}l.computeVertexNormals();const m=l.attributes.normal,f=new U,p=i.quaternion.clone().invert();for(let g=0;g<c.count;g++){u.fromBufferAttribute(c,g).applyMatrix4(i.matrix);const{x,z:w}=u;f.set(n(x-1,w)-n(x+1,w),2,n(x,w-1)-n(x,w+1)).normalize().applyQuaternion(p),u.fromBufferAttribute(m,g).lerp(f,1-.71*h[g]).normalize(),m.setXYZ(g,u.x,u.y,u.z)}return l}function qc(y,t){const s=[];let e=Math.round(y*3267)+61*t>>>0;const i=()=>((e=Math.imul(e,1664525)+1013904223)>>>0)/4294967296;let n=-y*.48+i();for(;n<y*.48;){const o=.12+.46*i()**1.7,r=1+Math.floor(7*i()**1.48),a=(i()-.5)*.13;for(let l=0;l<r&&n<y*.48;l++){const c=(l+.35)/r-.5,h=o*(1.04-2.01*c*c)*(.58+.6*i()),u=.009+h*.056+.009*i();s.push({x:n,drop:h,r:u,lean:a+(i()-.5)*.15}),n+=.054+i()*.105}n+=.38+i()**1.43*2.64}return s}class Kc{constructor(t,s,e,i,n,o=!1){this.terrain=t,this.collisions=s,this.architecture=e,this.summitTemplate=i,this.baseTemplate=n,this.mobilePerf=o}group=new Mt;fixed=[];hotAirBalloon=null;balloonBaseY=0;elapsed=0;detailPropGroups=[];build(t,s,e){const i=[],n=new ct({color:12091719,roughness:.78,metalness:.04}),o=new ct({color:6045740,roughness:.82,metalness:.05}),r=new ct({color:9258806,roughness:.86,metalness:.02}),a=new ct({color:4541527,roughness:.9,metalness:.04}),l=new ct({color:7293494,roughness:.76,metalness:.06}),c=new ct({color:2501427,roughness:.72,metalness:.14}),h=new ct({color:15857147,roughness:.92,metalness:0,vertexColors:!0});h.shadowSide=Wt;const u=new ct({color:3886435,emissive:new wt(16757852),emissiveIntensity:.36,roughness:.18,metalness:.45,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),d=new ct({color:3104878,emissive:new wt(10216168),emissiveIntensity:.16,roughness:.14,metalness:.55,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),m=new ct({color:14234150,roughness:.42,metalness:.08}),f=new ct({color:14476526,roughness:.42,metalness:.45}),p=new ct({color:1843499,roughness:.46,metalness:.65});p.shadowSide=c.shadowSide=o.shadowSide=Wt;const g=new ct({color:10186823,roughness:.84,metalness:.02}),x={timberWarm:n,timberDark:o,brickRed:r,stonePlinth:a,museumBrown:l,roofSlate:c,snowCap:h,glassWarm:u,glassTeal:d,accentRed:m,steelWhite:f,steelDark:p,woodDeck:g};for(const w of t.landmarks)w.kind==="summit_lodge"?this.buildSummitPlazaComplex(w.pos[0],w.pos[2],x,s,e,i):w.id==="base_a"?this.buildZoneABaseComplex(w.pos[0],w.pos[2],x,s,e,i):w.id==="base_b"&&this.buildZoneBBaseComplex(w.pos[0],w.pos[2],x,s,e,i);this.buildGondolaTerminalSignage(t,x),this.buildHillsideLandmarkSign(760,-760,.42,"将军山 · ALTAY SKI"),this.group.traverse(w=>{if(!(w instanceof et)||w.material!==h||w.geometry.hasAttribute("color"))return;const v=new Float32Array(w.geometry.attributes.position.count*3).fill(1);w.geometry.setAttribute("color",new yt(v,3))}),this.architecture.decorate(this.group,x);for(const w of this.group.children){if(w===this.hotAirBalloon||(w instanceof Mt&&Jl(w),this.detailPropGroups.some(b=>b.obj===w)))continue;const v=new Ys().setFromObject(w,!0);v.isEmpty()||this.fixed.push({root:w,bounds:v.expandByScalar(.1)})}return i}prepareView(t,s,e,i){for(const{root:n,bounds:o}of this.fixed)n.visible=i.intersectsBox(o)||e.intersectsBox(o)&&!t.hiddenBySlope(s,o)}update(t,s){if(this.elapsed+=t,this.hotAirBalloon&&(this.hotAirBalloon.position.y=this.balloonBaseY+Math.sin(this.elapsed*.72)*1.15,this.hotAirBalloon.rotation.y=Math.sin(this.elapsed*.28)*.14),this.mobilePerf&&s&&this.detailPropGroups.length>0)for(let i=0;i<this.detailPropGroups.length;i++){const n=this.detailPropGroups[i],o=s.x-n.x,r=s.z-n.z;n.obj.visible=o*o+r*r<=144400}}signs=[];setNightFactor(t){for(const s of this.signs)s.emissiveIntensity=.035+.93*t*t}createSignMaterial(t,s=.4){const e=new ct({map:t,emissiveMap:t,emissive:16770750,emissiveIntensity:.035,roughness:s,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-4});return this.signs.push(e),e}createCanvasSignTexture(t,s,e,i,n){const o=document.createElement("canvas");o.width=1024,o.height=256;const r=o.getContext("2d");r.fillStyle=e,r.fillRect(0,0,o.width,o.height),n&&(r.fillStyle=n,r.fillRect(0,0,o.width,18),r.fillRect(0,o.height-18,o.width,18)),r.fillStyle=i,r.textAlign="center",r.textBaseline="middle",r.font='bold 92px "PingFang SC", "Microsoft YaHei", sans-serif',r.fillText(t,o.width*.5,s?104:128),s&&(r.font='600 44px "Inter", "PingFang SC", sans-serif',r.globalAlpha=.88,r.fillText(s,o.width*.5,192));const a=new $t(o);return a.colorSpace=Gt,a.anisotropy=4,a}addPitchedSnowRoof(t,s,e,i,n,o,r,a=!1){const l=new Mr,c=e*.5+.9;l.moveTo(-c,0),l.lineTo(0,n),l.lineTo(c,0),l.closePath();const h=a?s-.28:s+1.6,u=new Sr(l,{depth:h,bevelEnabled:!1});u.translate(0,0,-h*.5),u.rotateY(Math.PI/2);const d=new et(u,o);d.position.y=i,d.castShadow=!0,d.receiveShadow=!0,t.add(d);const m=Math.hypot(c,n),f=Math.atan2(n,c);for(const p of[-1,1]){const g=-m*.5,x=[[0,.178],[.052,.154],[.096,.094],[.117,.027],[.108,-.036],[.069,-.093],[-.032,-.127],[-.167,-.156]],w=a,v=Math.ceil(s*(w?this.mobilePerf?2.53:4.87:1.16)),b=w?this.mobilePerf?12:17:5;w||(x.splice(1,2),x.splice(3,1));const k=new Ot(1,1,v+4,b+x.length-1),S=k.attributes.position,T=m*.5,z=a?[-1,1].map(A=>wn(s-.4,c,p,A)):[],R=Array.from({length:v+1},(A,P)=>{const F=p*(P/v-.5)*(s+1.52),E=.51*Ae(F,3.77,e*p)+.35*Ae(F,1.35,s*p)+.14*Ae(F,.54,s+.471),I=Ae(F,.73,p*e+.173),C=D.smoothstep(.72*I+.28*E,.52,.91);return{load:E,runoff:C,tooth:Ae(F,.38,e*p+2.13)-.5}}),L=new yt(new Float32Array(3*S.count),3);k.setAttribute("color",L);for(let A=0;A<=b+x.length-1;A++)for(let P=-2;P<=v+2;P++){const F=p*(D.clamp(P/v,0,1)-.5),E=Math.max(-P,P-v,0),I=F*(s+1.52),C=Math.min(A/b,1),[B,N]=A<b?[0,.19]:x[A-b],H=p*(D.lerp(g,T,C)+B),V=.051*Math.cos(I*.67+H*.76)+.023*Math.cos(I*2.02+H*1.36),O=D.smoothstep(Math.abs(F),.394,.497),{load:_,runoff:Z,tooth:X}=R[Math.max(0,Math.min(v,P))],J=D.smoothstep(C,.69,1),Q=(.058*_+.039*Z)*X,q=p*c*.48+H*Math.cos(f)-p*N*Math.sin(f);let G=0,W=0;for(const at of z){const nt=Math.max(0,Math.abs(I-at.x)-.77),ot=(q-at.z)*p,rt=Math.max(0,Math.abs(ot)-.94);G+=.57*Math.exp(-5.4*(nt*nt+rt*rt)),W+=(.089+.052*Math.cos(I*4.1+ot))*Math.exp(-3.75*(nt*nt+(ot+1.08)**2))}const j=p*q-(c-1.01),K=a?.19*Math.exp(-11.8*j*j):0,$=Math.max(.43,1-G-K-.17*Z*J);L.setXYZ(A*(v+5)+P+2,$,Math.pow($,.87),Math.pow($,.64));const Y=N+V+W+J*(.262*_-.097-.126*Z+Q)-O*.064+D.smoothstep(I,-s*.4,s*.42)*.094*(1-J),tt=.36*_-.095+.12*Z-.13*O+.58*Q,st=E===1?.093:E===2?-.029:0,it=E===1?Y-.095:E===2?-.28:Y;S.setXYZ(A*(v+5)+P+2,I+Math.sign(F)*st+O*.042*Math.sin(4*H+e),it,H+p*J*tt)}k.computeVertexNormals();const M=new et(k,r);M.position.set(0,i+n*.52+.16,p*c*.48),M.rotation.x=p*f,M.castShadow=M.receiveShadow=!0,t.add(M)}}hallDetails(t,s,e,i,n,o,r){const a=(v,b,k,S,T,z,R)=>{const L=new et(new ht(T,z,R),s[v]);return L.position.set(b,k,S),L.castShadow=L.receiveShadow=!0,t.add(L),L},l=Math.atan2(o,i*.5+1.2),c=(e-.84)/r;for(const v of[-1,1]){const b=v*(i*.5+.07);a("timberDark",0,n-.32,b,e,.29,.34);for(let F=0;F<=r;F++){const E=(F-r*.5)*c;if(a("timberDark",E,n*.49,b+v*.042,.21,n,.32),a("stonePlinth",E,.57,b+v*.07,.29,.98,.34),a("timberWarm",E,n-.05,b+v*.36,.115,.19,1.66).rotation.x=v*l,F===r)continue;const I=F===Math.floor(r*.5)&&v>0,C=E+c*.5,B=I?2.09:2.52,N=I?3.24:2.65;a("timberDark",C,B,b,c-.14,N+.31,.18);const H=e<18&&v>0;H&&!s.coffeeRoom&&(s.coffeeRoom=s.glassWarm.clone(),s.coffeeRoom.name="CoffeeRoom");const V=a(H?"coffeeRoom":"glassWarm",C,B,b+v*.105,c-.33,N,.078);if(H){const{position:_,uv:Z}=V.geometry.attributes;for(let X=0;X<_.count;X++)Z.setXY(X,C+_.getX(X),B+_.getY(X)-2.65)}a("steelDark",C,B,b+v*.17,.072,N,.12),a("steelDark",C,B+N*.254,b+v*.17,c-.25,.072,.12),a("roofSlate",C,B-N*.5,b+v*.19,c-.21,.08,.36);const O=.5+.33*Math.sin(3.61*F+e*v)+.17*Math.cos(11.83*F+i);if(!I&&O>.31){const _=.23+1.97*O*O,Z=B+N*.5,X=F%3===1?"steelWhite":"woodDeck",J=c-.38,Q=C+.038*Math.sin(8*F);a(X,Q,Z-_*.5,b+v*.154,J,_,.018),a("steelDark",Q,Z-_,b+v*.184,J,.046,.066);for(let q=1;q<_/.18;q++)a("timberDark",Q,Z-.18*q,b+v*.167,J,.016,.021)}if(!I&&(F===0||F===r-1))for(let _=0;_<6;_++){const Z=C+Math.sign(C)*(c*.5-.18-.129*_);a("timberWarm",Z,B,b+v*.23,.063,N+.23,.118).rotation.y=v*.48}if(I){a("roofSlate",C,3.92,b+v*.45,c+.52,.17,1.47),a("snowCap",C,4.054,b+v*.45,c+.48,.138,1.52);for(const _ of[-1,1])a("steelWhite",C+_*.19,1.67,b+v*.23,.047,.66,.06)}}for(let F=-1;F<=1;F++)a("timberDark",v*(e*.5+.032),2.54,F*i*.27,.21,2.86,i*.22),a("glassWarm",v*(e*.5+.15),2.57,F*i*.27,.07,2.53,i*.19),a("timberDark",v*(e*.5+.21),2.54,F*i*.27,.06,2.72,.095);const k=v*(e*.5+.149),S=i*.5+1.2,T=Math.ceil(o/.187);for(let F=0;F<T;F++){const E=o/T,I=S*(1-(F+.66)/T),C=F%7===4||F===0?"timberDark":"timberWarm";a(C,k+v*.007*Math.sin(7*F),n+E*(F+.48),0,.121,.958*E,2*I)}a("timberDark",k+.063*v,n+.02,0,.236,.261,i+.24);const z=Math.hypot(S,o);for(const F of[-1,1])a("roofSlate",0,n+o*.5+.021,F*S*.5,e+1.926,.126,z+.06).rotation.x=F*l,a("timberDark",v*(e*.5+.956),n+o*.5-.065,F*S*.5,.126,.292,z+.06).rotation.x=F*l,a("timberWarm",v*(e*.5+1.026),n+o*.5-.032,F*S*.5,.026,.122,z+.06).rotation.x=F*l;for(let F=-2;F<=2;F++){const E=F*i*.225,I=o*(1-Math.abs(E)/S);F&&a("timberDark",k+v*.102,n+I*.5-.11,E,.156,I,.185),a("timberDark",v*(e*.5+.525),n+I-.197,E,.986,.253,.221)}const R=n+o*.545;a("timberDark",k+v*.133,R,0,.189,1.16,1.64),a("steelDark",k+v*.235,R,0,.038,.919,1.406);for(let F=-3;F<=3;F++)a("woodDeck",k+v*.287,R+F*.121,0,.127,.057,1.43).rotation.z=-v*.38;a("timberDark",k+v*.265,R+.608,0,.376,.11,1.81);for(const F of[-1,1]){const{x:E,z:I}=wn(e,i*.5+1.2,v,F),C=n+o-Math.abs(I)*Math.tan(l),B=(N,H,V,O,_,Z,X)=>{const J=V*Math.cos(l),Q=a(N,E+H,C+O-Math.sin(l)*V,I+v*J,_,Z,X);Q.rotation.x=v*l};B("roofSlate",0,0,.369,1.41,.52,2.08),B("steelDark",0,0,.659,1.52,.139,2.17),B("glassTeal",0,0,.742,1.34,.069,1.91),B("steelDark",0,.03,.79,1.4,.046,.062);for(const N of[!0,!1]){if(F===-1&&!N)continue;const H=new Ot(1,1,this.mobilePerf?14:24,this.mobilePerf?9:17),V=H.attributes.position,O=F<0?.12:.58,_=new mt(new Float32Array(3*V.count),3);H.setAttribute("color",_);for(let X=0;X<V.count;X++){const J=2*V.getX(X),Q=.5-V.getY(X),q=E*v+(N?2.45:-1),G=.67*Ae(J,.71,q)+.33*Ae(J,.28,q-.42),W=(N?1.04:.78)+Q*(1.19+O*G)-(.22+O*G)+.046*Math.cos(5.2*J+E),j=1-D.smoothstep(Math.abs(J),.39,.99),K=1-D.smoothstep(Q,.38,.995),$=Math.exp(-(((Q-.232-.141*G)/(.32+.13*G))**2)),Y=.176+(.69+.17*O+.103*G)*$*j*K,tt=J*(N?1.25:1.53)+.093*Q*Math.sin(E),st=1-.38*j*Math.exp(-Q*6.9)-.079*(1-G);_.setXYZ(X,st,st**.81,st**.56);const it=N?-v*tt:-W,at=N?-W:v*tt;V.setXYZ(X,it,Y-Math.sin(l)*at,v*Math.cos(l)*at)}H.computeVertexNormals();const Z=new et(H,s.snowCap);Z.position.set(E,C,I),Z.castShadow=Z.receiveShadow=!0,t.add(Z)}}const L=v*(i*.5+.19);for(const F of[0,.18])a("steelDark",0,n+1.16+F,L,e+.27,.064,.096);for(let F=0;F<=r;F++)a("steelDark",(F-r*.5)*c,n+1.04,L,.065,.68,.078);a("timberDark",0,n-.046,v*(i*.5+1.04),e+1.8,.28,.17);for(const{x:F,drop:E,r:I,lean:C}of qc(e,v)){const B=new et(new _i(I,E,5),s.snowCap);B.rotation.z=Math.PI+C,B.position.set(F,n+.058-E*.5,v*(i*.5+1.108)),B.receiveShadow=!0,t.add(B)}const M=(F,E)=>this.terrain.getBaseHeight(F,E),A=pe([yn(e,i,r,v,t,M),yn(e,i,r,v,t,M,!0)]),P=new et(A,this.terrain.mesh.material);P.castShadow=P.receiveShadow=!0,t.add(P),a("steelDark",v*(e*.5-.24),n*.5,v*(i*.5+.26),.12,n,.13)}const h=e<19;this.terrain.doors.set(this.terrain.traffic,h?0:1,t,.5*i+.24);const u=this.createCanvasSignTexture(h?"山顶咖啡":"雪友休息厅",h?"SUMMIT COFFEE":"MOUNTAIN LOUNGE",h?"#243936":"#45322a","#f3ead6",h?"#bd703c":"#93765a"),d=new et(new Ot(3.48,.87),this.createSignMaterial(u)),m=-e*.246,f=3.28,p=.5*i+.357;a("timberDark",m,f,p-.037,3.63,1.014,.069),d.position.set(m,f,p+.006),t.add(d);const g=-e*.31,x=-i*.2,w=n+o+.52;a("brickRed",g,w-1.45,x,1.19,2.9,1.34),a("steelDark",g,w+.17,x,1.03,.43,1.1),a("roofSlate",g,w+.38,x,1.5,.14,1.61),a("snowCap",g,w+.51,x,1.49,.16,1.6)}buildSummitPlazaComplex(t,s,e,i,n,o){const[r,a]=n(t-28,s-24,15),l=ts(this.terrain,r,a,.62,15,9.65),c=this.summitTemplate.clone(!0);c.position.set(r,l,a),c.rotation.y=.62,c.traverse(w=>{w instanceof et&&(w.castShadow=w.receiveShadow=!0)});const h=this.createCanvasSignTexture("光明顶 · 夕阳观景大厅","JIANGJUNSHAN SUMMIT","#231f20","#fff7e8","#e63b2e"),u=new et(new Ot(6.8,1.6),this.createSignMaterial(h,.4));u.position.set(0,8.95,9.05),c.add(u),this.group.add(c),this.collisions.addLodge(c,30,12),o.push([r,a]);const d=(w,v,b,k)=>{const S=(L,M)=>o.every(([A,P],F)=>Math.hypot(L-A,M-P)>b+(F===0?20:13)),T=n(w,v,k);if(S(...T)&&i(...T,k))return T;let z=null,R=1/0;for(let L=10;L<=90;L+=10)for(let M=0;M<24;M++){const A=w+L*Math.cos(M*Math.PI/12),P=v+L*Math.sin(M*Math.PI/12);if(!S(A,P)||!i(A,P,k))continue;const F=L+3*this.terrain.getSlopeDeg(A,P);F<R&&(R=F,z=[A,P])}return z},m=d(r+24,a-18,12,11);if(m){const[w,v]=m,b=this.terrain.getBaseHeight(w,v),k=new Mt;k.position.set(w,b,v),k.rotation.y=.28;const S=new et(new ht(18,3.6,10.6),e.stonePlinth);S.position.y=-1.3;const T=new et(new ht(17.4,4.4,10),e.timberWarm);T.position.y=2.6,T.castShadow=!0,k.add(S,T),this.hallDetails(k,e,17.4,10,4.75,3.4,7),this.addPitchedSnowRoof(k,17.8,10.6,4.75,3.4,e.roofSlate,e.snowCap,!0),this.group.add(k),this.collisions.addBox("cafe",w,v,k.rotation.y,9,5.45,b+9.28),o.push([w,v])}const f=d(t-28,s+28,13,12);if(f){const[w,v]=f,b=this.terrain.getBaseHeight(w,v),k=new Mt;k.position.set(w,b,v),k.rotation.y=2.25;const S=new et(new ht(21,3.8,11.4),e.stonePlinth);S.position.y=-1.4;const T=new et(new ht(20.4,5.2,10.8),e.timberWarm);T.position.y=3,T.castShadow=!0,k.add(S,T),this.hallDetails(k,e,20.4,10.8,5.55,4,9),this.addPitchedSnowRoof(k,20.8,11.4,5.55,4,e.roofSlate,e.snowCap,!0),this.group.add(k),this.collisions.addBox("west",w,v,k.rotation.y,10.5,5.85,b+10.7),o.push([w,v])}const p=d(t-10,s-8,6,6);if(p){const[w,v]=p,b=this.terrain.getBaseHeight(w,v),k=new Mt;k.position.set(w,b,v),k.rotation.y=.55;const S=new et(new ht(8.2,2.6,6.2),e.stonePlinth);S.position.y=-.8;const T=new et(new ht(7.8,3.4,5.8),e.brickRed);T.position.y=2,T.castShadow=!0;const z=new et(new ht(1.4,2.3,.16),e.timberDark);z.position.set(0,1.4,2.94),k.add(S,T,z),this.addPitchedSnowRoof(k,8,6.2,3.65,2.2,e.roofSlate,e.snowCap),this.group.add(k),this.collisions.addBox("cabin",w,v,k.rotation.y,4.1,3.1,b+6),o.push([w,v])}const g=r+14,x=a+15;if(i(g,x,5)){const w=this.terrain.getBaseHeight(g,x),v=new Mt,b=new Mt;b.position.set(g-6,w,x-4),b.rotation.y=.6;const k=new et(new ht(.32,3.6,.32),e.accentRed);k.position.set(-2.2,1.8,0);const S=new et(new ht(.32,3.6,.32),e.accentRed);S.position.set(2.2,1.8,0);const T=new et(new ht(4.72,.42,.34),e.accentRed);T.position.set(0,3.5,0);const z=new et(new ht(4.72,.36,.45),e.accentRed);z.position.set(0,.25,0),b.add(k,S,T,z),v.add(b);for(const[M,A]of[[0,0],[4.2,1.5],[-3.5,3.8],[1.8,5.2]]){const P=g+M,F=x+A,E=this.terrain.getBaseHeight(P,F),I=new et(new ht(2,.82,1),e.woodDeck);I.position.set(P,E+.41,F),I.castShadow=!this.mobilePerf,v.add(I)}const R=new et(new Ft(.18,.28,17.5,10),e.steelWhite);R.position.set(g-9,w+8.7,x+7),R.castShadow=!this.mobilePerf;const L=new et(new Hi(.95,.16,8,16),new te({color:16774095}));L.rotation.x=Math.PI/2,L.position.set(g-9,w+17.4,x+7),v.add(R,L),this.group.add(v),this.detailPropGroups.push({obj:v,x:g,z:x})}}buildZoneABaseComplex(t,s,e,i,n,o){const[r,a]=n(t,s,22),l=.35,c=ts(this.terrain,r,a,l,21.5,12.5),h=this.baseTemplate.clone(!0);h.position.set(r,c,a),h.rotation.y=l,h.traverse(v=>{v instanceof et&&(v.castShadow=v.receiveShadow=!0)});const u=this.createCanvasSignTexture("将军山 A区雪具大厅","ZONE A SKI SERVICE HALL","#1e2430","#ffffff","#e63b2e"),d=new et(new Ot(9.8,2.2),this.createSignMaterial(u,.4));d.position.set(0,8.95,12.04),h.add(d),this.group.add(h),this.collisions.addLodge(h,43,18),o.push([r,a]);const m=Math.cos(l),f=Math.sin(l),p=r+m*56-f*8,g=a-f*56-m*8;if(i(p,g,14)){const v=this.terrain.getBaseHeight(p,g),b=new Mt;b.position.set(p,v,g),b.rotation.y=l+.12;const k=new et(new ht(46,8.4,18),e.museumBrown);k.position.y=3.8,k.castShadow=!0;const S=new et(new ht(45.4,.5,17.4),e.snowCap);S.position.y=8.2;const T=new et(new ht(15,5.2,11),e.timberWarm);T.position.set(13.5,10.6,0),T.castShadow=!0;const z=new et(new ht(12.2,3.6,.25),e.glassWarm);z.position.set(13.5,10.6,5.55),b.add(k,S,T,z);const R=new Mt;R.position.x=13.5,this.addPitchedSnowRoof(R,15.6,11.6,13.1,2.2,e.roofSlate,e.snowCap),b.add(R);const L=this.createCanvasSignTexture("阿勒泰 人类滑雪起源地博物馆","MUSEUM OF THE ORIGIN OF SKIING","#6f4a36","#f7ede2"),M=new et(new Ot(24,4.2),this.createSignMaterial(L,.65));M.position.set(-4,5.4,9.08),b.add(M),this.group.add(b),this.collisions.addBox("museum",p,g,b.rotation.y,23,9,v+15.7),o.push([p,g])}for(let v=1;v<=4;v++){const b=r-m*(34+v*24)-f*(v*4),k=a+f*(34+v*24)-m*(v*4);if(!i(b,k,11))continue;const S=this.terrain.getBaseHeight(b,k),T=new Mt;T.position.set(b,S,k),T.rotation.y=l-.08*v;const z=new et(new ht(19,11.8,12.6),e.timberDark);z.position.y=5.4,z.castShadow=!this.mobilePerf;const R=new et(new ht(15.4,8.8,.22),e.glassWarm);R.position.set(0,5.6,6.35),T.add(z,R),this.addPitchedSnowRoof(T,19.4,13,11.2,3.6,e.roofSlate,e.snowCap),this.group.add(T),this.collisions.addBox("hotel-"+v,b,k,T.rotation.y,9.5,6.5,S+15),o.push([b,k])}const x=r-42,w=a+46;if(i(x,w,10)){const v=this.terrain.getBaseHeight(x,w),b=this.createHotAirBalloon();this.balloonBaseY=v+14.5,b.position.set(x,this.balloonBaseY,w),this.group.add(b),this.hotAirBalloon=b}}buildZoneBBaseComplex(t,s,e,i,n,o){const[r,a]=n(t,s,22),l=this.terrain.getBaseHeight(r,a),c=-.8,h=new Mt;h.position.set(r,l,a),h.rotation.y=c;const u=new et(new ht(52,4,20),e.stonePlinth);u.position.y=-1.4;const d=new et(new ht(50,9.6,18.6),e.glassTeal);d.position.y=5.2,d.castShadow=!0;const m=new et(new ht(51.4,.9,19.6),e.steelWhite);m.position.y=10.2;const f=new et(new ht(50.2,.45,18.4),e.snowCap);f.position.y=10.8;const p=new et(new ht(8.8,9.8,19.2),e.timberWarm);p.position.set(0,5.2,.15);const g=this.createCanvasSignTexture("将军山","ALTAY SKI","#b88147","#ffffff"),x=new et(new Ot(7.8,3.2),this.createSignMaterial(g,.48));x.position.set(0,7.2,9.88);const w=this.createCanvasSignTexture("将  军  山  滑  雪  场","","#d93226","#ffffff"),v=new et(new ht(38,4.2,.55),this.createSignMaterial(w,.35));v.position.set(0,12.8,8.8),v.castShadow=!this.mobilePerf;const b=new et(new ht(56,1.2,12.5),e.woodDeck);b.position.set(0,.4,15.2),b.receiveShadow=!0,h.add(u,d,m,f,p,x,v,b),this.group.add(h),this.collisions.addBox("B",r,a,c,26,10,l+15),this.collisions.addBox("B",r,a,c,28,6.25,l+1,15.2),o.push([r,a]);const k=Math.cos(c),S=Math.sin(c),T=r+k*42,z=a-S*42;if(i(T,z,12)){const R=this.terrain.getBaseHeight(T,z),L=new Mt;L.position.set(T,R,z),L.rotation.y=c+.15;const M=new et(new ht(24,12.6,14),e.timberDark);M.position.y=5.8,M.castShadow=!this.mobilePerf;const A=new et(new ht(20,9.6,.22),e.glassWarm);A.position.set(0,6,7.05),L.add(M,A),this.addPitchedSnowRoof(L,24.4,14.4,12,3.8,e.roofSlate,e.snowCap),this.group.add(L),this.collisions.addBox("hotel-b",T,z,L.rotation.y,12,7.2,R+16),o.push([T,z])}}buildGondolaTerminalSignage(t,s){const e=new ct({color:9425908,roughness:.32,metalness:.15});for(const i of t.lifts){if(i.type!=="gondola"||i.pylons.length<2)continue;const n=i.name.includes("3号"),o=i.name.includes("5号"),r=i.name.includes("7号");if(!n&&!o&&!r)continue;const a=n?"3号索道":o?"5号索道":"7号索道",l=`L=${i.length}m · ΔH=${i.topElevation-i.baseElevation}m`,c=this.createCanvasSignTexture(a,l,"#141923","#ffffff","#e63b2e"),h=this.createSignMaterial(c,.35),u=i.pylons[i.pylons.length-2],d=i.pylons[i.pylons.length-1],m=Math.atan2(d[0]-u[0],d[2]-u[2])+Math.PI,f=new Mt;f.position.set(d[0],ca(this.terrain,d[0],d[2],m,1),d[2]),f.rotation.y=m;const p=new et(new ht(12.92,.12,20.8),s.accentRed);p.position.set(0,6.65,0);const g=new et(new Ot(8.2,1.74),h);g.position.set(-6.52,7.92,0),g.rotation.y=-Math.PI/2;const x=new et(new Ot(8.2,1.74),h);if(x.position.set(6.52,7.92,0),x.rotation.y=Math.PI/2,f.add(p,g,x),n){const w=new et(new ht(11.6,.28,.14),e);w.position.set(0,6.72,10.43),f.add(w)}this.group.add(f)}}buildHillsideLandmarkSign(t,s,e,i){const n=this.terrain.getBaseHeight(t,s),o=this.createCanvasSignTexture(i,"中国雪都 · 阿勒泰","#162030","#ffffff","#e63b2e"),r=new et(new ht(30,6.2,.45),new ct({map:o,roughness:.45}));r.position.set(t,n+3.4,s),r.rotation.y=e,r.castShadow=!this.mobilePerf,this.group.add(r)}createHotAirBalloon(){const t=new Mt,s=document.createElement("canvas");s.width=512,s.height=256;const e=s.getContext("2d"),i=["#e63b2e","#f59e0b","#facc15","#22c55e","#0ea5e9","#6366f1"],n=12;for(let u=0;u<n;u++)e.fillStyle=i[u%i.length],e.fillRect(u/n*s.width,0,s.width/n+1,s.height);const o=new $t(s);o.colorSpace=Gt;const r=new Gi(5.6,20,14);r.scale(1,1.22,1);const a=new et(r,new ct({map:o,roughness:.65}));a.position.y=7.4,a.castShadow=!this.mobilePerf;const l=new et(new Ft(2.1,1.3,2.2,14),new ct({color:15088430,roughness:.65}));l.position.y=1.6;const c=new et(new ht(1.7,1.35,1.7),new ct({color:8147762,roughness:.88}));c.position.y=-1.6;const h=new te({color:3359061});for(const[u,d]of[[-.75,-.75],[.75,-.75],[-.75,.75],[.75,.75]]){const m=new et(new Ft(.03,.03,2.6,4),h);m.position.set(u,-.2,d),t.add(m)}return t.add(a,l,c),t}}class $c{constructor(t,s,e,i=!1,n=!1){this.terrain=t,this.collisions=s,this.park=e,this.mobilePerf=i,this.treeCoverage=n,this.group.add(this.trailRibbonGroup),this.group.add(this.nightLightsGroup)}group=new Mt;trailRibbonGroup=new Mt;trailHitMeshes=[];trailMaterials=new Map;animatedLifts=[];gondolas=[];chairs=[];forest=[];details=[];view=new vt;frustum=new Ki;tiles;staticBatches=[];detailRange=1;frameHeight={value:720};stationDetails=[];architecture=new Ql;get windowReflections(){return this.architecture.reflections}liftDummy=new Be;liftPosTmp=new U;liftTanTmp=new U;cityMaterial=null;nightLightsGroup=new Mt;flagUniforms={uTime:{value:0}};snowCannonEmitters=[];cannonMistGeo=null;cannonMistPos=null;cannonMistSeeds=null;loader=new oo;jilin=null;jjLandmarks=null;mobileStepAcc=0;mobileFrameToggle=!1;async buildAll(t,s,e){const[i,n,o,r,a,l,c,h,u,d,m,f]=await Promise.all([Vt(this.loader,xt("/models/gondola_pro.glb?v=2"),164e3),Vt(this.loader,xt("/models/chairlift_pro.glb"),56e3),Vt(this.loader,xt("/models/lift_pylon.glb?v=2"),153e3),Vt(this.loader,xt("/models/lift_terminal.glb?v=4"),253456),Vt(this.loader,xt("/models/summit_lodge.glb?v=5"),782216),Vt(this.loader,xt("/models/base_lodge.glb?v=5"),1042336),Vt(this.loader,xt("/models/resort_chalet.glb?v=5"),319532),Vt(this.loader,xt("/models/pine_tree.glb"),105e3),Vt(this.loader,xt("/models/pine_larch.glb"),16e4),Vt(this.loader,xt("/models/snow_cannon.glb"),1e4),Vt(this.loader,xt("/models/snowcat.glb"),38e3),Vt(this.loader,xt("/models/ski_jump_tower.glb"),18e3)]);t={...t,lifts:Oc(t.lifts)},this.tiles=new Gc(this.terrain.mesh,this.terrain.pisteSurface),this.group.add(this.tiles.mesh),this.architecture.prepare(l.scene,a.scene,c.scene,r.scene),(t.footprints?.[1363031691]||t.footprints?.[906756831])&&(this.jilin=new Zc(this.terrain,this.collisions,!!t.footprints[1363031691]),this.group.add(this.jilin.group)),this.buildTrailsGuardrailsAndProps(t.trails,d.scene,e),this.buildLifts(t.lifts,i.scene,n.scene,o.scene,r.scene);const p=this.buildLandmarks(t,a.scene,l.scene,c.scene,m.scene,f.scene);this.buildAltayCity(s,t.trails,t.landmarks),this.buildForest(h.scene,u.scene,t.trails,t.lifts,t.landmarks,p,s),this.buildSnowMonsters(t),this.buildSignatureResortLandmarks(t),this.buildAlpineRockOutcrops(t.trails,t.lifts),this.buildNightFloodlights(t.trails),this.buildCannonSnowPlumes()}createSafetyNetTexture(t){const s=document.createElement("canvas");s.width=768,s.height=256;const e=s.getContext("2d");e.fillStyle=t,e.globalAlpha=.022,e.fillRect(0,8,s.width,s.height-8);const i=(o,r)=>{const a=o*Math.PI/24,l=Math.sin(r*.182);return[o*16+3.9*Math.sin(3*a+.25*r)+l*3.1*Math.sin(11*a-r),9+14*r+l*(4.1*Math.sin(a*6+.43*r)+2.2*Math.cos(a*13-r*.34))]};e.lineJoin="round",e.lineCap="round";for(const o of[1,-1])for(let r=-18;r<68;r+=2){e.beginPath();for(let a=0;a<18;a++){const[l,c]=i(r+o*a,a);e.lineTo(l,c),e.globalAlpha=.91,e.fillRect(l-2.4,c-2.65,4.8,5.3)}e.globalAlpha=o===1?.92:.76,e.strokeStyle=t,e.lineWidth=2.53+.32*Math.sin(r*2.61),e.stroke()}for(const o of[6,239]){e.globalAlpha=1,e.fillStyle=t,e.fillRect(0,o,768,o===6?12:6),e.fillStyle="#792f25",e.globalAlpha=.47,e.fillRect(0,o+11,768,3),e.fillStyle="#ffd598",e.fillRect(0,o+1,768,1.7);for(let r=0;r<768;r+=8)e.fillRect(r,o+9,4,1.05)}e.globalCompositeOperation="source-atop";for(let o=0;o<768;o++){const r=o*Math.PI/384,a=24+12*Math.cos(r*2)+6*Math.sin(r*9)+4*Math.cos(r*31),l=e.createLinearGradient(0,256-a,0,256);l.addColorStop(0,"rgba(226,235,245,0)"),l.addColorStop(1,"rgba(226,235,245,.95)"),e.fillStyle=l,e.globalAlpha=1,e.fillRect(o,256-a,1,a)}const n=new $t(s);return n.wrapS=Bt,n.wrapT=Ge,n.colorSpace=Gt,n.anisotropy=4,n}buildTrailsGuardrailsAndProps(t,s,e){const i=this.createSafetyNetTexture("#e84518"),n=this.createSafetyNetTexture("#1e80e0"),o=new ct({map:i,transparent:!0,alphaTest:.105,depthWrite:!1,side:Wt,forceSinglePass:!0,roughness:.65}),r=new ct({map:n,transparent:!0,alphaTest:.105,depthWrite:!1,side:Wt,forceSinglePass:!0,roughness:.65}),a=new Ft(.065,.075,2.25,6);a.translate(0,1.05,0);const l=new ct({roughness:.35,metalness:.15}),c=[],h=new Ft(.042,.048,1.95,6);h.translate(0,.92,0);const u=[],d=us(s),m=[],f=[],p=[],g=new ht(.45,5.2,.45);new ht(10.5,.85,.55);const x=new ct({color:1448482,roughness:.35,metalness:.65}),w=new ct({color:15088430,roughness:.3}),v=new Be,b={pos:[],uv:[],idx:[],vertCount:0},k={pos:[],uv:[],idx:[],vertCount:0},S=(M,A)=>{if(M.length<3)return;const P=A===o?b:k;let F=0;const E=this.mobilePerf?3:7,I=C=>C.y+1.67+.139*Math.sin(C.x*.85+C.z*.31);for(let C=1;C<M.length;C++){const B=M[C-1],N=M[C],H=N.x-B.x,V=N.z-B.z,O=Math.max(.01,Math.hypot(H,V)),_=M[Math.floor((C-1)/2)*2],Z=.315+.131*Math.sin(_.x*1.43+_.z*.59),X=C===M.length-1&&C%2===1?1:2,J=M[Math.floor((C-1)/2)*2+X],Q=I(_),q=I(J);for(let G=C===1?0:1;G<=E;G++){const W=G/E,j=((C-1)%2+W)/X,K=4*j*(1-j),$=B.x+H*W,Y=B.z+V*W,tt=K*(.123+.042*Math.sin($*.93+Y*.52)),st=this.terrain.getBaseHeight($,Y),it=D.clamp(Q+(q-Q)*j-Z*K+K*.026*Math.sin($*1.14+Y*.42),st+1.084,st+1.97),at=D.clamp(_.x+(J.x-_.x)*j,$-.12,$+.12),nt=D.clamp(_.z+(J.z-_.z)*j,Y-.12,Y+.12),ot=K*(.063+.042*Math.cos(2.6*$+.81*Y)+.026*Math.sin(Y*4.34-$)),rt=st-.016+ot,ut=(F+O*W)/6.124,lt=P.vertCount;P.pos.push($,rt,Y,at+V*tt/O,it,nt-H*tt/O),P.uv.push(ut,0,ut+.022*K,1),G&&P.idx.push(lt-2,lt,lt-1,lt-1,lt,lt+1),P.vertCount+=2}F+=O}for(let C=0;C<M.length-1;C++)this.collisions.addFenceSegment(M[C].x,M[C].z,M[C+1].x,M[C+1].z)},T=48,z=new Map;for(const M of t){if(M.points.length<2)continue;const A=new Ce(M.points.map(I=>new U(I[0],I[1],I[2]))),P=Math.max(10,Math.floor(M.length/6)),F=Math.min(18,Math.max(10.5,M.width*.36)),E=F*F;for(let I=0;I<=P;I++){const C=I/P,B=A.getPointAt(C),N=Math.floor(B.x/T),H=Math.floor(B.z/T),V=`${N},${H}`;let O=z.get(V);O||(O=[],z.set(V,O)),O.push({trailId:M.id,x:B.x,z:B.z,r2:E,distM:C*M.length})}}const R=(M,A,P,F,E,I,C)=>{const B=Math.floor(P/T),N=Math.floor(F/T),H=C*2.15;for(let V=-1;V<=1;V++)for(let O=-1;O<=1;O++){const _=z.get(`${B+V},${N+O}`);if(_)for(let Z=0;Z<_.length;Z++){const X=_[Z];if(X.trailId!==M||Math.abs(X.distM-A)<26)continue;const J=X.x-P,Q=X.z-F;if(!(J*E+Q*I<=0)&&Math.hypot(J,Q)<H)return!0}}return!1},L=(M,A,P,F=1)=>{const E=Math.floor(A/T),I=Math.floor(P/T),C=49,B=F*F;for(let N=-1;N<=1;N++)for(let H=-1;H<=1;H++){const V=z.get(`${E+N},${I+H}`);if(V)for(let O=0;O<V.length;O++){const _=V[O],Z=_.x-A,X=_.z-P,J=Z*Z+X*X;if(_.trailId===M){if(J<C)return!0}else if(J<_.r2*B)return!0}}return!1};for(const M of t){if(M.points.length<2)continue;const A=qo[M.difficulty]??qo.intermediate,P=M.points.map(V=>new U(V[0],V[1]+2.5,V[2])),F=new Ce(P),E=Math.min(180,Math.max(24,Math.floor(M.length/18))),I=M.featured?2.8:1.7,C=new kr(F,E,I,6,!1),B=new te({color:A.hex,transparent:!0,opacity:M.featured?.9:.58}),N=new et(C,B);N.userData.noAO=!0,N.userData.trailId=M.id,this.trailRibbonGroup.add(N),this.trailMaterials.set(M.id,B),this.trailHitMeshes.push({mesh:N,trail:M});const H=t.some(V=>V.name==="金光大道"||V.name==="将军山跳台 K95");if(M.grooming!=="backcountry"&&(M.pisteType==="downhill"||M.pisteType==="snow_park"||M.pisteType==="ski_jump")&&M.length>140){const V=Math.min(26,Math.max(15,M.width*.48)),O=H?M.startElevation>965:M.difficulty==="advanced"||M.difficulty==="expert",_=O?o:r,Z=new wt(O?15222040:1999072),X=new wt(2041134),J=t.some(q=>q.featured);if((M.featured||!J&&M===t[0])&&M.points.length>=5){let q=Math.min(M.points.length-3,Math.max(0,Math.floor(.02*(M.points.length-1))));for(;q<M.points.length-5&&(M.points[q+1][1]>=M.points[q][1]-.12||M.name==="1号道"&&q<6);)q++;const G=M.points[q],W=M.points[Math.min(M.points.length-1,q+1)],j=W[0]-G[0],K=W[2]-G[2],$=Math.max(.01,Math.hypot(j,K)),Y=G[0]+j/$*18,tt=G[2]+K/$*18,st=new Mt,it=this.terrain.getBaseHeight(Y,tt);st.position.set(Y,it-.25,tt),st.rotation.y=Math.atan2(j,K);const at=new et(g,x);at.position.set(-5.6,2.5,0),at.castShadow=!0;const nt=new et(g,x);nt.position.set(5.6,2.5,0),nt.castShadow=!0;const ot=new et(new ht(11.8,.85,.55),x);ot.position.set(0,5,0),ot.castShadow=!0;const rt=new et(new ht(11.9,.22,.6),w);rt.position.set(0,4.55,0);const ut=sl(M.name,M.en,A.color,`${M.length}M · MAX ${M.maxSlope}°`,e),lt=new ct({map:ut,roughness:.42,metalness:.1}),ft=new et(new Ot(7.6,2.3),lt);ft.position.set(0,5.2,-.32),ft.rotation.y=Math.PI;const dt=new et(new Ot(7.6,2.3),lt);dt.position.set(0,5.2,.32),st.add(at,nt,ot,rt,dt,ft),st.updateMatrixWorld(!0);for(const pt of[at,nt,ot,rt]){const Pt=pt.geometry.clone().applyMatrix4(pt.matrixWorld),bt=new Float32Array(Pt.attributes.position.count*3);for(let gt=0;gt<bt.length;gt+=3)pt.material.color.toArray(bt,gt);if(Pt.setAttribute("color",new yt(bt,3)),p.push(Pt),pt===at||pt===nt){const gt=pt.matrixWorld.elements;this.collisions.addCircle(gt[12],gt[14],.3,"pylon")}st.remove(pt)}this.group.add(st)}const Q=Math.max(16,Math.floor(M.length/6.5));for(const q of[-1,1]){let G=[],W=[],j=!1;const K=()=>{if(G.length>=3){if(S(G,O||j?o:_),G.length%2===0){const $=G[G.length-1].clone();$.y-=.15,W.push({pos:$,color:X})}for(let $=0;$<W.length;$++)c.push(W[$])}G=[],W=[],j=!1};for(let $=1;$<Q;$++){const Y=$/Q,tt=F.getPointAt(Y),st=F.getTangentAt(Y),it=new U(-st.z,0,st.x).normalize(),at=it.x*q,nt=it.z*q,ot=tt.x+at*V,rt=tt.z+nt*V,ut=this.terrain.getBaseHeight(ot,rt);if($%3===1){const bt=tt.x+at*Math.max(4.5,V-1.2),gt=tt.z+nt*Math.max(4.5,V-1.2);if(!L(M.id,bt,gt,.72)&&!this.park.isNearFeature(bt,gt,9.5)){const St=this.terrain.getBaseHeight(bt,gt);u.push({pos:new U(bt,St,gt),color:new wt(q<0?15088430:1999072)})}}if(R(M.id,Y*M.length,tt.x,tt.z,at,nt,V)){K();continue}const lt=G.length>0?G[G.length-1]:null,ft=lt?Math.hypot(ot-lt.x,rt-lt.z)>15.5:!1,dt=lt?L(M.id,(lt.x+ot)*.5,(lt.z+rt)*.5)||L(M.id,lt.x*.75+ot*.25,lt.z*.75+rt*.25)||L(M.id,lt.x*.25+ot*.75,lt.z*.25+rt*.75)||this.park.isNearFeature((lt.x+ot)*.5,(lt.z+rt)*.5,11):!1;if(L(M.id,ot,rt)||this.park.isNearFeature(ot,rt,11)||dt){K();continue}ft&&K();const Pt=this.terrain.getBaseHeight(ot+at*6,rt+nt*6);if(ut-Pt>1.25&&(j=!0),G.push(new U(ot,ut,rt)),G.length%2===1&&W.push({pos:new U(ot,ut-.15,rt),color:$%6===0?Z:X}),M.featured&&q===1&&$%24===6){const bt=tt.x+it.x*(V+3.8),gt=tt.z+it.z*(V+3.8),St=this.terrain.getBaseHeight(bt,gt);v.position.set(bt,St,gt),v.rotation.set(0,Math.atan2(-it.x,-it.z),0),v.scale.setScalar(1),v.updateMatrix(),m.push(v.matrix.clone()),this.collisions.addCircle(bt,gt,1,"cannon"),this.snowCannonEmitters.push(new U(bt,St+3.8,gt))}if(M.featured&&q===-1&&$%34===14){const bt=tt.x-it.x*(V+2.2),gt=tt.z-it.z*(V+2.2);if(!L(M.id,bt,gt)){const St=this.terrain.getBaseHeight(bt,gt);v.position.set(bt,St,gt),v.rotation.set(0,Math.atan2(-st.x,-st.z),0),v.scale.setScalar(1),v.updateMatrix(),f.push(v.matrix.clone())}}}K()}}}if(p.length){const M=new et(pe(p),new ct({vertexColors:!0,roughness:.46,metalness:.37}));M.castShadow=M.receiveShadow=!0,this.staticBatches.push(new ce(M,160)),this.group.add(M)}for(const[M,A]of[[b,o],[k,r]]){if(M.vertCount===0)continue;const P=new kt;P.setAttribute("position",new mt(M.pos,3)),P.setAttribute("uv",new mt(M.uv,2)),P.setIndex(M.idx),P.computeVertexNormals();const F=new et(P,A);F.castShadow=!this.mobilePerf,this.mobilePerf||(F.customDepthMaterial=new yi({depthPacking:Wi,map:A.map,alphaTest:.64,side:Wt})),F.receiveShadow=!this.mobilePerf,F.userData.noAO=!0,this.staticBatches.push(new ce(F,126,this.mobilePerf?615:910)),this.group.add(F)}if(c.length>0){const M=new Ut(a,l,c.length);M.castShadow=M.receiveShadow=!0,c.forEach((A,P)=>{v.position.copy(A.pos),v.rotation.set(.013*Math.sin(P*36.9),0,.021*Math.cos(P*7.01)),v.scale.set(1,.968+.061*Math.sin(A.pos.x*.85+A.pos.z*.31),1),v.updateMatrix(),M.setMatrixAt(P,v.matrix),M.setColorAt(P,A.color)}),M.instanceMatrix.needsUpdate=!0,M.instanceColor&&(M.instanceColor.needsUpdate=!0),this.staticBatches.push(new ce(M,96,this.mobilePerf?385:570)),this.group.add(M)}if(u.length>0){const M=new Ut(h,l,u.length);u.forEach((A,P)=>{v.position.copy(A.pos),v.rotation.set(0,0,0),v.scale.set(1,1,1),v.updateMatrix(),M.setMatrixAt(P,v.matrix),M.setColorAt(P,A.color)}),M.instanceMatrix.needsUpdate=!0,M.instanceColor&&(M.instanceColor.needsUpdate=!0),this.staticBatches.push(new ce(M,96,this.mobilePerf?285:450)),this.group.add(M)}if(f.length>0){const M=document.createElement("canvas");M.width=512,M.height=384;const A=M.getContext("2d");A.fillStyle="#facc15",A.fillRect(0,0,512,384),A.strokeStyle="#111827",A.lineWidth=18,A.strokeRect(14,14,484,356),A.beginPath(),A.moveTo(256,42),A.lineTo(318,142),A.lineTo(194,142),A.closePath(),A.fillStyle="#dc2626",A.fill(),A.fillStyle="#ffffff",A.font="bold 62px system-ui",A.textAlign="center",A.fillText("!",256,130),A.fillStyle="#111827",A.font="900 76px system-ui",A.fillText("SLOW",256,232),A.font='bold 46px system-ui, "PingFang SC", sans-serif',A.fillText("减速慢行 · 注意道口",256,306);const P=new $t(M);P.colorSpace=Gt,P.anisotropy=4;const F=new ht(1.55,1.15,.08);F.translate(0,2.35,0);const E=[new ct({color:1976635,roughness:.6}),new ct({color:1976635,roughness:.6}),new ct({color:1976635,roughness:.6}),new ct({color:1976635,roughness:.6}),new ct({map:P,roughness:.42}),new ct({color:3359061,roughness:.7})],I=new Ut(F,E,f.length);I.castShadow=!this.mobilePerf;const C=pe([new Ft(.055,.06,2.85,6).translate(-.52,1.38,0),new Ft(.055,.06,2.85,6).translate(.52,1.38,0)]),B=new Ut(C,new ct({color:2238774,roughness:.45,metalness:.4}),f.length);f.forEach((N,H)=>{I.setMatrixAt(H,N),B.setMatrixAt(H,N)}),I.instanceMatrix.needsUpdate=!0,B.instanceMatrix.needsUpdate=!0,this.staticBatches.push(new ce(I,84,this.mobilePerf?260:420),new ce(B,84,this.mobilePerf?260:420)),this.group.add(I,B)}if(m.length>0)for(const M of d){const A=new Ut(M.geo,M.mat,m.length);A.castShadow=!this.mobilePerf,m.forEach((P,F)=>A.setMatrixAt(F,P)),A.instanceMatrix.needsUpdate=!0,this.staticBatches.push(new ce(A,108,this.mobilePerf?580:1120)),this.group.add(A)}}highlightTrail(t,s){this.trailRibbonGroup.visible=s;for(const[e,i]of this.trailMaterials.entries())t?e===t?i.opacity=1:i.opacity=.2:i.opacity=.72}buildLifts(t,s,e,i,n){const o=[],r=document.createElement("canvas");r.width=1024,r.height=64*Math.max(1,2*t.length);const a=r.getContext("2d"),l=Zl(this.frameHeight),c=new ct({color:2239802,roughness:.75}),h=new ct({color:7055318,roughness:.25,metalness:.2,transparent:!0,opacity:.42}),u=us(n),d=us(i),m=us(s),f=us(e);for(const M of[...m,...f]){const A=M.mat;(A.name==="OmegaGlass"||A.name==="OrangeBubble")&&(A.roughness=.14,A.metalness=.41,A.name==="OrangeBubble"&&(A.name="OrangeBubbleGlass"))}const p=[],g=[],x=[],w=[],v=[],b=new Be;let k=0,S=0;const T=new Tr(4.2,5.1,32);T.rotateX(-Math.PI/2);const z=new te({color:15088430,transparent:!0,opacity:.52,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2});for(const M of t){if(M.pylons.length<2)continue;const A=Ca(M),P=M.pylons[0],F=M.pylons[M.pylons.length-1],E=new U(P[0],this.terrain.getBaseHeight(P[0],P[2]),P[2]),I=new U(F[0],this.terrain.getBaseHeight(F[0],F[2]),F[2]),C=T.clone();C.translate(E.x,0,E.z);const B=C.attributes.position;for(let ot=0;ot<B.count;ot++)B.setY(ot,this.terrain.getBaseHeight(B.getX(ot),B.getZ(ot))+.043);if(w.push(C),M.type==="magic_carpet"){const{points:ot,belt:rt,cover:ut}=Nc(M,this.terrain);this.group.add(new et(rt,c),new et(ut,h));const lt=new fi(ot),ft=new fi([...ot].reverse());this.animatedLifts.push({lift:M,category:A.category,categoryLabel:A.categoryLabel,detachable:A.detachable,isGondola:!1,isMagicCarpet:!0,basePos:E,topPos:I,curveUp:lt,curveDown:ft,length:Math.max(30,lt.getLength()),speed:A.speedMs,cabins:[]});continue}const N=M.type==="gondola",H=N?14:12.2,V=N?3.3:2.7,O=N?1:.82,_=Uc(M,this.terrain,V,H),Z=[],X=ot=>{const rt=_[ot];return ot===0||ot===_.length-1?Z[ot===0?0:1]+O*6.2:rt[1]+H},J=[],Q=[],q=_[0],G=_[1],W=_[_.length-2],j=_[_.length-1],K=Math.atan2(G[0]-q[0],G[2]-q[2]),$=Math.atan2(j[0]-W[0],j[2]-W[2]);for(const[ot,rt]of[[q,K],[j,$+Math.PI]]){const ut=ca(this.terrain,ot[0],ot[2],rt,O);this.jilin?.terminal(M.name,Z.length===0,ot[0],ut,ot[2],rt,O),Z.push(ut),b.position.set(ot[0],ut,ot[2]),b.rotation.set(0,rt,0),b.scale.setScalar(O),b.updateMatrix();const lt=p.length,ft=new Set;p.forEach((St,Xt)=>{(St.elements[12]-ot[0])**2+(St.elements[14]-ot[2])**2<1e4&&ft.add(g[Xt])});let dt=(Math.floor(lt/2)+lt%2*3)%4;for(;ft.size<4&&ft.has(dt);)dt=(dt+1)%4;g.push(dt),p.push(b.matrix.clone());const pt=lt*64;a.fillStyle=["#351f1e","#152f41","#412d19","#112e34"][dt],a.fillRect(0,pt,1024,64),a.fillStyle=M.type==="gondola"?"#d74825":"#278296",a.fillRect(0,pt+3,72,58),a.fillStyle="#f5f5eb",a.font="bold 41px system-ui",a.textAlign="center",a.fillText(Z.length===1?"↑":"↓",36,pt+47),a.textAlign="left",a.fillText(M.name,95,pt+47,410),a.font="600 26px system-ui",a.fillStyle="#bfced7",a.fillText(M.en,521,pt+43,312),a.textAlign="right",a.fillStyle="#fff",a.font="bold 32px system-ui",a.fillText(Math.round(Z.length===1?M.baseElevation:M.topElevation)+" m",996,pt+45);const Pt=new Ot(10.95,.69),bt=Pt.attributes.uv;for(let St=0;St<bt.count;St++)bt.setY(St,1-(pt+62-bt.getY(St)*60)/r.height);const gt=Pt.clone().translate(0,6.59,10.415).applyMatrix4(b.matrix);Pt.rotateY(Math.PI).translate(0,6.59,-10.415).applyMatrix4(b.matrix),o.push(Pt,gt),this.collisions.addBox("station-"+M.id+"-"+Z.length,ot[0],ot[2],rt,6.73*O,10.4*O,ut+(dt===3?11.69:10.62)*O)}for(let ot=0;ot<_.length;ot++){const rt=_[ot],ut=_[Math.max(0,ot-1)],lt=_[Math.min(_.length-1,ot+1)],ft=new U(lt[0]-ut[0],0,lt[2]-ut[2]).normalize(),dt=new U(-ft.z,0,ft.x).normalize();ot>0&&ot<_.length-1&&(b.position.set(rt[0],rt[1],rt[2]),b.rotation.set(0,Math.atan2(ft.x,ft.z),0),b.scale.set(V/3.25,H/14.22,1),b.updateMatrix(),v.push(b.matrix.clone()),this.collisions.addCircle(rt[0],rt[2],1.55,"pylon"));const pt=X(ot);if(J.push(new U(rt[0]+dt.x*V,pt,rt[2]+dt.z*V)),Q.push(new U(rt[0]-dt.x*V,pt,rt[2]-dt.z*V)),ot<_.length-1){const Pt=_[ot+1],bt=Math.hypot(Pt[0]-rt[0],Pt[2]-rt[2]),gt=Math.min(3.4,bt*.018),St=(rt[0]+Pt[0])*.5,Xt=(rt[2]+Pt[2])*.5,Jt=this.terrain.getBaseHeight(St,Xt),ue=(pt+X(ot+1))*.5-gt,se=Math.max(ue,Jt+10.2);J.push(new U(St+dt.x*V,se,Xt+dt.z*V)),Q.push(new U(St-dt.x*V,se,Xt-dt.z*V))}}for(const ot of[J,Q])for(const rt of[ot.length-1,0]){const ut=rt===0?1:rt-1,lt=ot[rt],ft=ot[ut],dt=Math.hypot(lt.x-ft.x,lt.z-ft.z);if(dt<16)continue;const pt=lt.clone().lerp(ft,10.4*O/dt);pt.y=lt.y,ot.splice(rt===0?1:rt,0,pt)}const Y=new fi(J),tt=new fi(Q.reverse()),st=Math.min(280,Math.max(48,Math.ceil(M.length/11)));for(const ot of[Y,tt])x.push(Xl(ot,st));const it=M.capacityHr&&M.seats&&M.ratedSpeed?3600*M.seats*M.ratedSpeed/M.capacityHr:N?62:46,at=M.carriersPerSide??Math.max(5,Math.min(28,Math.floor(M.length/it))),nt=[];for(let ot=0;ot<at;ot++)for(const rt of[!0,!1]){const ut=N?k++:S++,lt=(ot+(rt?0:.5))/at,ft=(rt?Y:tt).getPointAt(lt);nt.push({pos:ft,t:lt,goingUp:rt,swayPhase:Math.random()*Math.PI*2,instanceIdx:ut})}this.animatedLifts.push({lift:M,category:A.category,categoryLabel:A.categoryLabel,detachable:A.detachable,isGondola:N,isMagicCarpet:!1,basePos:E,topPos:I,curveUp:Y,curveDown:tt,length:Math.max(100,M.length),speed:A.speedMs,cabins:nt})}const R=Yl(u,p,g);R&&x.push(R);for(const[M,A]of[[x,l],[w,z]]){if(!M.length)continue;const P=new et(pe(M),A);P.userData.noAO=!0,this.staticBatches.push(new ce(P,190)),this.group.add(P)}if(p.length)for(const M of sc(this.terrain,p,g,!!R))this.stationDetails.push(new ce(M,64,this.mobilePerf?434:596)),this.group.add(M);if(o.length){const M=new $t(r);M.anisotropy=4,M.colorSpace=Gt;const A=new et(pe(o),new ct({map:M,roughness:.61}));A.receiveShadow=!0,this.staticBatches.push(new ce(A,110)),this.group.add(A)}for(let M=0;M<k;M++)this.gondolas.push(new vt);for(let M=0;M<S;M++)this.chairs.push(new vt);const L=this.mobilePerf?.72:1;for(const[M,A,P,F,E]of[["station",u,p,530,22],["pylon",d,v,260,18],["gondola",m,this.gondolas,225,8],["chair",f,this.chairs,200,7]])P.length&&this.details.push(new pi(this.group,A,jc(M),P,F*L,E));if(v.length>0){const M=document.createElement("canvas");M.width=256,M.height=256;const A=M.getContext("2d");A.fillStyle="#f59e0b",A.fillRect(0,0,256,256),A.fillStyle="#ea580c",A.fillRect(0,0,256,36),A.fillRect(0,220,256,36),A.fillStyle="#18181b",A.fillRect(0,36,256,12),A.fillRect(0,208,256,12),A.fillStyle="#fef08a";for(let H=-256;H<512;H+=64)A.beginPath(),A.moveTo(H,48),A.lineTo(H+26,48),A.lineTo(H-22,208),A.lineTo(H-48,208),A.closePath(),A.fill();const P=new $t(M);P.wrapS=Bt,P.colorSpace=Gt;const F=new Ft(.88,.96,2.85,10);F.translate(0,1.38,0);const E=new ct({map:P,roughness:.72,metalness:.04}),I=new Ut(F,E,v.length);I.castShadow=!this.mobilePerf,I.receiveShadow=!0;const C=new U,B=new Kt,N=new U;for(let H=0;H<v.length;H++)v[H].decompose(C,B,N),b.position.copy(C),b.quaternion.copy(B),b.scale.set(1,1,1),b.updateMatrix(),I.setMatrixAt(H,b.matrix);I.instanceMatrix.needsUpdate=!0,this.staticBatches.push(new ce(I,90,this.mobilePerf?300:480)),this.group.add(I)}this.updateCabins(0,0)}buildWindFlag(t,s,e,i){const n=new Mt;n.position.set(t,s,e);const o=new et(new Ft(.05,.07,5.2,6),new ct({color:1975341,roughness:.4,metalness:.7}));o.position.y=2.6,o.castShadow=!0;const r=new Ot(1.15,2.8,4,8);r.translate(.6,3.6,0);const a=new Nt({uniforms:{uTime:this.flagUniforms.uTime,uColor:{value:new wt(i)}},vertexShader:`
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
      `,side:Wt}),l=new et(r,a);n.add(o,l),this.group.add(n)}buildCannonSnowPlumes(){if(this.snowCannonEmitters.length===0)return;const s=Math.min(240,this.snowCannonEmitters.length*12),e=new Float32Array(s*3),i=new Float32Array(s);for(let l=0;l<s;l++)i[l]=Math.random();const n=new kt;n.setAttribute("position",new yt(e,3));const o=vi("rgba(255,255,255,0.65)","rgba(225,238,255,0.22)"),r=new js({map:o,size:6.5,sizeAttenuation:!0,transparent:!0,opacity:.42,depthWrite:!1}),a=new Ps(n,r);a.frustumCulled=!1,this.group.add(a),this.cannonMistGeo=n,this.cannonMistPos=e,this.cannonMistSeeds=i}isPointNearTrailOrLift(t,s,e,i,n=14){for(let o=0;o<e.length;o++){const r=e[o],a=Math.max(22,r.width*.58)+n,l=a*a,c=r.points;for(let h=0;h<c.length-1;h++){const u=c[h][0],d=c[h][2],m=c[h+1][0],f=c[h+1][2],p=m-u,g=f-d,x=p*p+g*g,w=x>.01?D.clamp(((t-u)*p+(s-d)*g)/x,0,1):0,v=t-(u+p*w),b=s-(d+g*w);if(v*v+b*b<l)return!0}}for(let o=0;o<i.length;o++){const r=i[o].pylons,a=256;for(let l=0;l<r.length-1;l++){const c=r[l][0],h=r[l][2],u=r[l+1][0],d=r[l+1][2],m=u-c,f=d-h,p=m*m+f*f,g=p>.01?D.clamp(((t-c)*m+(s-h)*f)/p,0,1):0,x=t-(c+m*g),w=s-(h+f*g);if(x*x+w*w<a)return!0}}return!1}buildLandmarks(t,s,e,i,n,o){const r=[],a=(d,m,f)=>{for(const p of[0,6,11,16,22])for(let g=0;g<(p?12:1);g++){const x=d+p*Math.sin(g*Math.PI/6),w=m+p*Math.cos(g*Math.PI/6);if(this.isPointNearTrailOrLift(x,w,t.trails,t.lifts,4))continue;const v=this.terrain.getBaseHeight(x,w),b=new Ss("cat",x,w,f,2.4,3.75,v+3.8);if(this.collisions.structures.some(S=>S.overlaps(b,1.5))||this.terrain.getSlopeDeg(x,w)>15)continue;const k=n.clone(!0);k.position.set(x,v,w),k.quaternion.setFromUnitVectors(new U(0,1,0),this.terrain.getNormal(x,w)),k.rotateY(f),k.traverse(S=>{S instanceof et&&(S.castShadow=S.receiveShadow=!0)}),this.group.add(k),this.collisions.addBox("snowcat-"+x,x,w,f,2.4,3.75,v+3.82);return}},l=(d,m,f)=>{for(const[p,g,x]of f){const w=d+p,v=m+g;if(this.isPointNearTrailOrLift(w,v,t.trails,t.lifts,10))continue;const b=new Ss("chalet",w+3.5*Math.sin(x),v+3.5*Math.cos(x),x,7.3,10.7,1/0);if(this.collisions.structures.some(T=>T.overlaps(b,1.2)))continue;const k=ts(this.terrain,w,v,x,6,7.6),S=i.clone(!0);S.position.set(w,k,v),S.rotation.y=x,S.traverse(T=>{T.isMesh&&(T.castShadow=!0,T.receiveShadow=!0)}),this.group.add(S),this.collisions.addLodge(S,12,8),r.push([w,v])}},c=t.resort.name.includes("将军山"),h=(d,m,f)=>{if((c||this.terrain.getSlopeDeg(d,m)<10)&&!this.isPointNearTrailOrLift(d,m,t.trails,t.lifts,f))return[d,m];const p=Math.max(1500,this.terrain.meta.worldSize*.46);let g=[d+f+22,m-f-18],x=999;for(const w of[34,48,64,82,104]){let v=!1;for(let b=0;b<16;b++){const k=b/16*Math.PI*2+.35,S=D.clamp(d+Math.cos(k)*w,-p,p),T=D.clamp(m+Math.sin(k)*w,-p,p);if(this.isPointNearTrailOrLift(S,T,t.trails,t.lifts,f))continue;const z=this.terrain.getSlopeDeg(S,T);z<x&&(x=z,g=[S,T],v=!0)}if(v&&x<(c?24:8))break}return g};if(c){this.jjLandmarks=new Kc(this.terrain,this.collisions,this.architecture,s,e,this.mobilePerf);const d=this.jjLandmarks.build(t,(m,f,p)=>!this.isPointNearTrailOrLift(m,f,t.trails,t.lifts,p),h);this.group.add(this.jjLandmarks.group);for(const m of d)r.push(m)}for(const d of t.landmarks)if(!(c&&(d.kind==="summit_lodge"||d.kind==="base_lodge"))){if(d.kind==="summit_lodge"){const[m,f]=h(d.pos[0]-8.5,d.pos[2]-26,16.5),p=s.clone(!0),g=ts(this.terrain,m,f,.25,15,9.65);p.position.set(m,g,f),p.rotation.y=.25,p.traverse(x=>{x.isMesh&&(x.castShadow=!0,x.receiveShadow=!0)}),this.group.add(p),r.push([m,f]),this.collisions.addLodge(p,30,12),l(m,f,[[-28,-22,.55]]),a(m-24,f+12,-.7),this.buildWindFlag(m-18,this.terrain.getBaseHeight(m-18,f-11),f-11,15088430),this.buildWindFlag(m-18,this.terrain.getBaseHeight(m-18,f+11),f+11,1448998)}else if(d.kind==="base_lodge"){const[m,f]=h(d.pos[0],d.pos[2],26),p=e.clone(!0),g=d.id==="base_a"?.35:-.8,x=ts(this.terrain,m,f,g,21.5,12.5);p.position.set(m,x,f),p.rotation.y=g,p.traverse(w=>{w.isMesh&&(w.castShadow=!0,w.receiveShadow=!0)}),this.group.add(p),r.push([m,f],[m-9,f],[m+9,f]),this.collisions.addLodge(p,43,18),l(m,f,[[-46,14,g+.32],[46,16,g-.35],[-38,-24,g+.15],[42,-22,g-.2]]);for(const[w,v,b]of[[34,18,g+.6],[-34,20,g-.5]])a(m+w,f+v,b);for(const w of[-26,-18,18,26]){const v=m+w,b=f+18;this.isPointNearTrailOrLift(v,b,t.trails,t.lifts,3.5)||this.buildWindFlag(v,this.terrain.getBaseHeight(v,b),b,w%16===0?1448998:15088430)}}else if(d.id.includes("sayram")||d.name.includes("赛里木湖")){const m=2073.5-this.terrain.meta.baseElev,f=new Ot(13500,11500,1,1);f.rotateX(-Math.PI/2);const p=new Nt({uniforms:{uSunColor:this.terrain.shaderUniforms.uSunColor},vertexShader:`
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
          `,transparent:!0,depthWrite:!1}),g=new et(f,p);g.position.set(-7200,m,-5800),g.renderOrder=-1,this.group.add(g)}}let u=0;for(const d of t.landmarks){if(u>=8)break;if(d.kind!=="hotel"&&d.kind!=="facility"||r.some(([v,b])=>Math.hypot(v-d.pos[0],b-d.pos[2])<26))continue;const[m,f]=h(d.pos[0],d.pos[2],14);if(r.some(([v,b])=>Math.hypot(v-m,b-f)<22))continue;const p=u*1.13%(Math.PI*2)-Math.PI,g=new Ss("chalet",m+3.5*Math.sin(p),f+3.5*Math.cos(p),p,7.3,10.7,1/0);if(this.collisions.structures.some(v=>v.overlaps(g,3)))continue;const x=i.clone(!0),w=ts(this.terrain,m,f,p,7.3,10.7);x.position.set(m,w,f),x.rotation.y=p,x.traverse(v=>{v.isMesh&&(v.castShadow=!0,v.receiveShadow=!0)}),this.group.add(x),r.push([m,f]),this.collisions.addLodge(x,16,12),u++}return r}buildSnowMonsters(t){const s=t.resort?.name??"",e=s.includes("藏王"),i=s.includes("志贺");if(!e&&!i)return;const n=e?1320:1740,o=this.terrain.meta.baseElev,r=this.mobilePerf?280:520,a=[],l=[[1.1,1.55,1.35,1.45,0],[2.6,1.38,1.45,1.28,.22],[4.2,1.15,1.35,1.05,.52],[5.6,.85,1.1,.8,.84],[6.7,.52,.78,.5,1.12],[2.9,.92,.85,.85,-.78],[4.5,.72,.78,.68,-.42]];for(const[g,x,w,v,b]of l){const k=new Pr(1,1),S=k.attributes.position,T=new Float32Array(S.count*3);for(let z=0;z<S.count;z++){const R=S.getX(z),L=S.getY(z),M=S.getZ(z),A=.86+.24*Math.sin(R*4.3+g*1.9+M*3.7);S.setXYZ(z,R*x*A+b,L*w*A+g,M*v*A);const P=Math.min(1,Math.max(0,(L*w+g)/7.5));T[z*3]=.84+.15*P,T[z*3+1]=.9+.09*P,T[z*3+2]=.97+.03*P}k.setAttribute("color",new yt(T,3)),k.computeVertexNormals(),a.push(k)}const c=pe(a),h=new ct({vertexColors:!0,roughness:.78,metalness:.02}),u=[],d=new Be;let m=884217;const f=()=>(m=m*1664525+1013904223>>>0,m/4294967296);for(const g of t.trails){if(u.length>=r)break;if(!(g.startElevation<n))for(let x=0;x<g.points.length&&!(u.length>=r);x+=2){const w=g.points[x];if(w[1]+o<n)continue;const b=g.points[Math.min(g.points.length-1,x+1)],k=g.points[Math.max(0,x-1)],S=b[0]-k[0],T=b[2]-k[2],z=Math.hypot(S,T)||1,R=-T/z,L=S/z,M=Math.max(14,g.width*.54);for(const A of[-1,1])for(let P=0;P<2&&!(u.length>=r);P++){const F=M+7.5+P*13.5+f()*9,E=w[0]+A*R*F+(f()-.5)*8,I=w[2]+A*L*F+(f()-.5)*8;if(this.isPointNearTrailOrLift(E,I,t.trails,t.lifts,4.5))continue;const C=this.terrain.getBaseHeight(E,I);if(C+o<n-15)continue;const B=.68+f()*.65;d.position.set(E,C-.35,I),d.rotation.set((f()-.5)*.08,-.55+(f()-.5)*.45,(f()-.5)*.08),d.scale.set(B*(.88+f()*.25),B*(.92+f()*.35),B*(.88+f()*.25)),d.updateMatrix(),u.push(d.matrix.clone())}}}if(u.length===0)return;const p=new Ut(c,h,u.length);p.castShadow=!this.mobilePerf,p.receiveShadow=!0;for(let g=0;g<u.length;g++)p.setMatrixAt(g,u[g]);p.instanceMatrix.needsUpdate=!0,this.staticBatches.push(new ce(p,180,this.mobilePerf?820:1450)),this.group.add(p)}buildSignatureResortLandmarks(t){const s=t.resort?.name??"",e=t.landmarks.find(n=>n.kind==="base_lodge"),i=t.landmarks.find(n=>n.kind==="summit_lodge");if(s.includes("TOMAMU")&&e){const n=document.createElement("canvas");n.width=256,n.height=512;const o=n.getContext("2d");o.fillStyle="#e8ecf0",o.fillRect(0,0,256,512);const r=["#f1f5f9","#e2e8f0","#cbd5e1","#15803d","#166534","#d97706","#c2410c","#92400e","#f59e0b"];for(let u=0;u<32;u++)for(let d=0;d<16;d++){const m=(u*37+d*73)%100;o.fillStyle=m<54?r[m%3]:r[3+m%6],o.fillRect(d*16+1,u*16+2,14,10),m%7===0&&(o.fillStyle="#fef3c7",o.fillRect(d*16+3,u*16+4,10,6))}const a=new $t(n);a.colorSpace=Gt;const l=new ct({map:a,roughness:.55,metalness:.12}),c=new ct({color:16054524,roughness:.82}),h=new Mt;for(const[u,d,m,f]of[[72,46,98,.28],[106,22,108,-.32]]){const p=e.pos[0]+u,g=e.pos[2]+d,x=this.terrain.getBaseHeight(p,g)-2,w=new et(new ht(24,m,14),l);w.position.set(p,x+m*.5,g),w.rotation.y=f,w.castShadow=!this.mobilePerf,w.receiveShadow=!0;const v=new et(new ht(24.6,2.2,14.6),c);v.position.set(p,x+m+1.1,g),v.rotation.y=f,h.add(w,v),this.collisions.addBox(`tomamu-tower-${u}`,p,g,f,13,8,x+m)}this.group.add(h)}if(s.includes("安比")&&e){const n=e.pos[0]+68,o=e.pos[2]+38,r=this.terrain.getBaseHeight(n,o)-2,a=new Mt,l=new ct({color:16038210,roughness:.52,metalness:.08}),c=new ct({color:16317180,roughness:.6}),h=new et(new ht(26,68,16),l);h.position.set(n,r+34,o),h.rotation.y=.2,h.castShadow=!this.mobilePerf;const u=new et(new ht(44,22,18),c);u.position.set(n-18,r+11,o+10),u.rotation.y=.2;const d=new et(new ht(27,2.4,17),c);d.position.set(n,r+69.2,o),d.rotation.y=.2,a.add(h,u,d),this.group.add(a)}if(s.includes("云顶")&&i){const n=i.pos[0]+24,o=i.pos[2]+18,r=this.terrain.getBaseHeight(n,o)-.8,a=new Mt;a.position.set(n,r,o);const l=new ct({color:14078929,roughness:.78}),c=new ct({color:8138002,roughness:.62}),h=new ct({color:14261030,roughness:.36,metalness:.42}),u=new ct({color:16054524,roughness:.85}),d=new et(new Ft(12.5,14,3.2,8),l);d.position.y=1.6;const m=new et(new Ft(9.6,10.2,6.4,8),c);m.position.y=6.4;const f=new et(new _i(13.6,3.8,8),h);f.position.y=11.2;const p=new et(new Ft(6.6,7,5.2,8),c);p.position.y=14.2;const g=new et(new _i(10.2,4.4,8),h);g.position.y=18.6;const x=new et(new Gi(.95,10,8),h);x.position.y=21.4;const w=new et(new Hi(10.8,.55,6,8),u);w.rotation.x=Math.PI/2,w.position.y=10.1,a.add(d,m,f,p,g,x,w),a.traverse(v=>{v.isMesh&&(v.castShadow=!this.mobilePerf,v.receiveShadow=!0)}),this.group.add(a),this.collisions.addBox("yunding-jinhuage",n,o,0,14,14,r+22)}if(s.includes("雪如意")&&i){const n=i.pos[0]+45,o=i.pos[2]-32,r=this.terrain.getBaseHeight(n,o)-1,a=new Mt;a.position.set(n,r,o),a.rotation.y=.45;const l=new ct({color:15857145,roughness:.35,metalness:.32}),c=new ct({color:3718648,roughness:.15,metalness:.55}),h=new et(new Ft(2.2,3,26,10),l);h.position.set(-10,13,0);const u=new et(new Ft(2.2,3,26,10),l);u.position.set(10,13,0);const d=new et(new Hi(19,3.2,12,32),l);d.rotation.x=Math.PI/2,d.position.set(0,27,4);const m=new et(new Hi(19,1.4,8,32),c);m.rotation.x=Math.PI/2,m.position.set(0,27,4);const f=new et(new ht(11,2.2,58),l);f.position.set(0,14,34),f.rotation.x=.48,a.add(h,u,d,m,f),this.group.add(a)}}buildForest(t,s,e,i,n,o,r){if((this.terrain.meta.forestDensity??1)<=.01)return;const a=e.some(O=>O.osmWays),l=this.terrain.meta.treelineMinElev??900,c=this.terrain.meta.treelineMaxElev??1275,h=us(t),u=us(s);if(h.length===0)return;const d=48,m=new Map,f=(O,_,Z,X,J)=>{const Q={ax:O,az:_,bx:Z,bz:X,r2:J*J},q=Math.floor((Math.min(O,Z)-J)/d),G=Math.floor((Math.max(O,Z)+J)/d),W=Math.floor((Math.min(_,X)-J)/d),j=Math.floor((Math.max(_,X)+J)/d);for(let K=q;K<=G;K++)for(let $=W;$<=j;$++){const Y=`${K},${$}`;let tt=m.get(Y);tt||(tt=[],m.set(Y,tt)),tt.push(Q)}};for(const O of e){if(O.points.length<2)continue;const _=Math.min(26,Math.max(15,O.width*.48)),Z=a?Math.max(_,O.width*.5)+8:Math.max(_+14,O.width*.68+12),X=O.points.map(G=>new U(G[0],G[1],G[2])),J=new Ce(X),Q=Math.max(12,Math.floor(O.length/10));let q=J.getPointAt(0);for(let G=1;G<=Q;G++){const W=J.getPointAt(G/Q);f(q.x,q.z,W.x,W.z,Z),q=W}}for(const O of i)for(let _=0;_<O.pylons.length-1;_++)f(O.pylons[_][0],O.pylons[_][2],O.pylons[_+1][0],O.pylons[_+1][2],14.5);const p=[],g=[],x=new Be;let w=133791;const v=()=>(w=w*1664525+1013904223>>>0,w/4294967296),b=(O,_,Z=!1)=>{if(this.collisions.inBuilding(O,_,4)||this.park.isNearFeature(O,_,11))return!1;const X=Math.floor(O/d),J=Math.floor(_/d),Q=m.get(`${X},${J}`);if(Q)for(let G=0;G<Q.length;G++){const W=Q[G],j=W.bx-W.ax,K=W.bz-W.az,$=j*j+K*K,Y=$>.01?D.clamp(((O-W.ax)*j+(_-W.az)*K)/$,0,1):0,tt=O-(W.ax+j*Y),st=_-(W.az+K*Y);if(tt*tt+st*st<W.r2)return!1}if(this.jilin&&n.some(G=>G.kind==="facility"&&Math.hypot(O-G.pos[0],_-G.pos[2])<23))return!1;for(let G=0;G<n.length;G++){const W=n[G];if(!(W.kind==="city"||W.kind==="peak"||W.kind==="hotel"||W.kind==="facility")&&Math.hypot(O-W.pos[0],_-W.pos[2])<58)return!1}for(let G=0;G<o.length;G++)if(Math.hypot(O-o[G][0],_-o[G][1])<20)return!1;if(a){const[G,W,j,K]=this.terrain.sampleSplat(O,_);return G<.08&&W<.54&&j>.28&&K<.1}const q=[[0,0],[18,0],[-18,0],[0,18],[0,-18]];for(const[G,W]of q){const[j,,,K]=this.terrain.sampleSplat(O+G,_+W);if(j>.02||K>(Z?.74:.06))return!1}return!0},k=new Map,S=(O,_,Z=!1)=>{if(!b(O,_,Z))return!1;const X=Math.floor(O/8),J=Math.floor(_/8);for(let G=-1;G<=1;G++)for(let W=-1;W<=1;W++){const j=k.get(`${X+G},${J+W}`);if(j)for(let K=0;K<j.length;K++){const $=j[K][0]-O,Y=j[K][1]-_;if($*$+Y*Y<49)return!1}}const Q=`${X},${J}`;let q=k.get(Q);return q||(q=[],k.set(Q,q)),q.push([O,_]),!0},T=(O,_,Z)=>{this.collisions.addCircle(O,Z,.72,"tree");const X=(a?.94:.67)+v()*1.17;x.position.set(O,_-.85,Z),x.rotation.set((v()-.5)*.07,v()*Math.PI*2,(v()-.5)*.07),x.scale.set(X*(.71+v()*.55),X,X*(.79+v()*.49)),x.updateMatrix(),u.length>0&&v()<.38?g.push(x.matrix.clone()):p.push(x.matrix.clone())};for(const O of e){if(O.pisteType!=="downhill"||O.points.length<4)continue;const _=a?1:O.featured?2:4;for(let Z=1;Z<O.points.length-1;Z+=_){const X=O.points[Z],J=O.points[Z+1],Q=J[0]-X[0],q=J[2]-X[2],G=Math.max(1,Math.hypot(Q,q)),W=-q/G,j=Q/G;for(const K of[-1,1]){if(v()>(a?this.mobilePerf&&!O.featured?.36:.86:.65))continue;const $=a?Math.max(15,O.width*.5)+10+v()*18:Math.max(25,O.width*.65)+16+v()*38,Y=X[0]+W*$*K+(v()-.5)*12,tt=X[2]+j*$*K+(v()-.5)*12,[,st]=this.terrain.sampleSplat(Y,tt);if(st>.58||!S(Y,tt))continue;const it=this.terrain.getBaseHeight(Y,tt),at=it+this.terrain.meta.baseElev;at>c||at<l||T(Y,it,tt)}}}let z=1/0,R=-1/0,L=1/0,M=-1/0;for(const O of e)for(const _ of O.points)_[0]<z&&(z=_[0]),_[0]>R&&(R=_[0]),_[2]<L&&(L=_[2]),_[2]>M&&(M=_[2]);Number.isFinite(z)||(z=-1200,R=2400,L=-2400,M=2400);const A=650,P=Math.max(1200,R-z+A*2),F=Math.max(1200,M-L+A*2),E=a?this.mobilePerf?3300:9200:this.mobilePerf?1680:5600,I=Math.round(E*Math.min(1.25,this.terrain.meta.forestDensity??1));let C=0;for(;p.length+g.length<I&&C<8e4;){C++;let O,_;if(p.length+g.length<I*.72)O=z-A+v()*P,_=L-A+v()*F;else{const q=this.terrain.meta.worldSize*.47;O=(v()*2-1)*q,_=(v()*2-1)*q}const[,Z,X]=this.terrain.sampleSplat(O,_);if(Z>.52||X<.1||v()>X*1.45||!S(O,_))continue;const J=this.terrain.getBaseHeight(O,_),Q=J+this.terrain.meta.baseElev;Q>c||Q<l||T(O,J,_)}const B=[];let N=0;for(const O of g){const _=O.elements[12],Z=O.elements[14];Math.sin(_*.027+Z*.011)+Math.cos(Z*.064-_*.007)+.59*Math.sin(_+Z)>.11?B.push(O):g[N++]=O}g.length=N;const H=this.terrain.meta;H.originLat===47.83&&H.originLon===88.15&&ic(r.roads,(O,_,Z,X)=>{const J=this.terrain.getBaseHeight(O,_);return J+H.baseElev>(H.valleyBuildingMaxElev??985)||!S(O,_,!0)?!1:(this.collisions.addCircle(O,_,.23*Z,"tree"),x.position.set(O,J-.28,_),x.rotation.set(.021*Math.cos(_),X,.026*Math.sin(O)),x.scale.set(Z*.93,Z,Z),x.updateMatrix(),B.push(x.matrix.clone()),!0)});const V=this.terrain.district;if(V&&(go(V,H.worldSize,B,10.35,2.57,.47),go(V,H.worldSize,p,10,2.27,.78),go(V,H.worldSize,g,9,2.81,.84)),B.length){const O=_l(this.treeCoverage),_=new pi(this.group,[O.close],O.far,B,this.mobilePerf?74:123,24);_.cachePlantings(),this.forest.push(_),this.details.push(_)}for(const[O,_,Z]of[[h,p,!1],[u,g,!0]]){if(!_.length)continue;const X=new pi(this.group,O,Vc(Z,this.treeCoverage),_,this.mobilePerf?105:165,24);X.cachePlantings(),this.forest.push(X),this.details.push(X)}}buildAlpineRockOutcrops(t,s){const e=Vl(this.terrain.rockRelief),i=this.terrain.meta.worldSize*.44,n=h=>{const u=Math.sin(h*127.1+311.7)*43758.5453;return u-Math.floor(u)},o=[],r=[],a=new Be;let l=0;const c=580;for(;o.length+r.length<c&&l<7500;){l++;const h=(n(l*1.37)*2-1)*i,u=(n(l*2.91)*2-1)*i,d=this.terrain.getSlopeDeg(h,u);if(d<21.5||d>62)continue;const m=this.terrain.sampleSplat(h,u);if(m[0]>.08||m[3]>.35||this.isPointNearTrailOrLift(h,u,t,s,16)||this.park.isNearFeature(h,u,16))continue;const f=this.terrain.getBaseHeight(h,u),p=1.9+n(l*4.13)**2*5.2,g=.68+n(l*5.71)*1.38,x=Math.min(p*.74,1.18+n(l*6.83)*1.42),w=this.terrain.getNormal(h,u,void 0,4),v=Math.atan2(w.x,w.z)+(n(l*8.41)-.5)*.42,b=Math.min(1.04,Math.acos(w.y))*.91;if(!this.collisions.inBuilding(h,u,5)){for(const k of[-.64,0,.64]){const S=Math.hypot(p*.34,x*(k===0?.82:.61));this.collisions.addCircle(h+k*p*Math.cos(v),u-k*p*Math.sin(v),S,"rock")}a.position.set(h,f-.24*g,u),a.rotation.set(b,v,0,"YXZ"),a.scale.set(p,g,x),a.updateMatrix(),l%2===0?o.push(a.matrix.clone()):r.push(a.matrix.clone())}}for(const[h,u]of[[1.1,o],[4.7,r]]){if(!u.length)continue;const d=jl(this.frameHeight);this.details.push(new pi(this.group,[{geo:dn(h,!1),mat:e}],{geo:dn(h,!0),mat:d},u,this.mobilePerf?150:300,24))}}buildAltayCity(t,s,e){const i=this.terrain.meta.valleyBuildingMaxElev??985,n=(T,z)=>this.terrain.getBaseHeight(T,z),{originLat:o,originLon:r}=this.terrain.meta,a=o===47.83&&r===88.15?Ul(t.buildings,n):t.buildings,l=Ol(a.filter(T=>{const[z,R,L,M,,A,P]=T,F=new Ss("city",z,L,-P,M*.5,A*.5,R);if(this.collisions.structures.some(I=>I.overlaps(F,2))||R+this.terrain.meta.baseElev>i)return!1;for(let I=0;I<e.length;I++){const C=e[I];if(!(C.kind==="city"||C.kind==="peak"||C.kind==="hotel"||C.kind==="facility")&&Math.hypot(z-C.pos[0],L-C.pos[2])<65)return!1}for(let I=0;I<s.length;I++){const C=s[I].points;for(let B=0;B<C.length;B+=2){const N=z-C[B][0],H=L-C[B][2];if(N*N+H*H<1764)return!1}}return!0}));if(this.architecture.reflections.set(this.collisions.structures,(T,z)=>this.terrain.getBaseHeight(T,z)),this.terrain.district=oc(this.terrain.meta.worldSize,this.mobilePerf,{...t,buildings:l},this.collisions.structures),l.length===0)return;const{wallTex:h,emitTex:u}=el(),d=new ht(1,1,1);d.translate(0,.5,0);const m=new ct({map:h,emissiveMap:u,emissive:new wt(16757850),emissiveIntensity:.14,roughness:.72,metalness:.16});m.onBeforeCompile=T=>{T.uniforms.uTlHeight=_t.uTlHeight,T.vertexShader=`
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
      `+T.vertexShader.replace("#include <uv_vertex>",`#include <uv_vertex>
        vec3 corner=(instanceMatrix*vec4(position,1.)).xyz;
        vWallHeight=corner.y-grade(corner.xz);
        float faceWidth = abs(normal.x) > .5 ? length(instanceMatrix[2].xyz) : length(instanceMatrix[0].xyz);
        float floors = max(1., floor(length(instanceMatrix[1].xyz) / 3.2 + .5));
        vec2 units = vec2(max(1.,floor(faceWidth / 3.05 + .5)),floors);
        vec2 offset = mod(floor(instanceMatrix[3].xz), vec2(14.));
        // Storeys below the downhill facade do not count as upper windows.
        vElevation=vec3(uv.x*units.x,(1.-uv.y)*units.y,fract(dot(instanceMatrix[3].xz,vec2(.0173,.0311))));
        vMapUv = (uv * units + offset) / 14.;
        vEmissiveMapUv = vMapUv;`),T.fragmentShader=`varying float vWallHeight; varying vec3 vElevation;
`+T.fragmentShader.replace("#include <color_fragment>",`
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
        `)};const f=new ct({color:14871283,vertexColors:!0,roughness:.58});this.cityMaterial=m;const p=d.index.array;d.setIndex([...p.slice(0,12),...p.slice(24)]),d.clearGroups();const g=Wl(l,n),x=new Ut(d,m,g.walls.length),w=new Ut(Gl(),f,g.roofs.length);w.receiveShadow=!0,x.receiveShadow=!0;const v=new Be,b=new wt;l.forEach((T,z)=>{const[R,L,M,A,P,F,E]=T;this.collisions.addBox("city-"+z,R,M,-E,A*.5,F*.5,L+P+2.1)});const k=[16248278,13027516,12814696,12041418,14398872,10122096,8428200,15327183];g.walls.forEach(([T,z,R,L,M,A,P],F)=>{v.position.set(T,z,R),v.rotation.set(0,-P,0),v.scale.set(L,M,A),v.updateMatrix(),x.setMatrixAt(F,v.matrix);const[E,I,C,B,N,H]=g.roofs[F];v.position.set(E,I,C),v.scale.set(B,N,H),v.updateMatrix(),w.setMatrixAt(F,v.matrix);const V=g.pitch[F],O=.5+.5*Math.cos(3.76*E+.31*C),_=.55+.17*Math.cos(.019*E-.027*C)+.29*O,Z=V>.46?(V-.46)*1.29:0;b.setRGB(_*(1-.5*Z),_*(1-.87*Z),_*(1-.74*Z)),w.setColorAt(F,b);const X=.58+.44*O,J=Math.floor((.5+.5*Math.sin(.119*T+.048*R))*7.999);b.setHex(k[M<2?6:J]).multiplyScalar(X),x.setColorAt(F,b)}),x.instanceMatrix.needsUpdate=!0,x.instanceColor&&(x.instanceColor.needsUpdate=!0),w.instanceMatrix.needsUpdate=!0,x.userData.noAO=w.userData.noAO=!0,this.staticBatches.push(new ce(x,270),new ce(w,270)),this.group.add(x,w);const S=[];for(const T of t.roads)if(T.kind!=="service")for(let z=0;z<T.pts.length;z+=T.kind==="residential"?5:2){const R=T.pts[z];S.push(R[0],R[1]+5.5,R[2])}if(S.length>0){const T=new kt;T.setAttribute("position",new mt(S,3));const z=vi("#ffe5b4","rgba(255,175,70,0.45)"),R=new js({color:16760678,map:z,size:14,sizeAttenuation:!0,transparent:!0,opacity:.85,blending:Vs,depthWrite:!1});this.nightLightsGroup.add(new Ps(T,R))}}nightConeMat=null;nightHeadMat=null;createLightConeTexture(){const t=document.createElement("canvas");t.width=64,t.height=256;const s=t.getContext("2d"),e=s.createLinearGradient(0,0,0,256);e.addColorStop(0,"rgba(255, 248, 224, 0.46)"),e.addColorStop(.28,"rgba(255, 236, 195, 0.20)"),e.addColorStop(.75,"rgba(255, 224, 170, 0.05)"),e.addColorStop(1,"rgba(255, 215, 160, 0.0)"),s.fillStyle=e,s.fillRect(0,0,64,256);const i=new $t(t);return i.needsUpdate=!0,i}mastShadows;mastDetail;buildNightFloodlights(t){const{geometry:s,material:e}=Bl(),i=new ct({color:2831942,roughness:.48,metalness:.72}),n=pe([new ht(2.27,.095,.13).translate(0,-.34,0),new ht(.21,.51,.22).translate(0,-.38,-.12),...[-1,1].flatMap(f=>[new ht(.96,.6,.39).translate(f*.52,0,.05),new ht(1.02,.064,.58).translate(f*.52,.316,.114),new ht(.13,.52,.12).translate(f*1.041,-.106,0),new ht(.49,.34,.2).translate(f*.52,0,-.214),new Ft(.078,.078,.27,6,1,!0).rotateZ(Math.PI*.5).translate(f*1.006,0,.014)])]),o=new ht(.84,.48,.045);o.translate(0,0,.285);const r=new ct({color:14082535,emissive:16774103,emissiveIntensity:0});this.nightHeadMat=r;const a=new _i(9.5,19,12,1,!0);a.translate(0,-9.5,0);const l=new te({color:16773324,map:this.createLightConeTexture(),transparent:!0,opacity:0,blending:Vs,depthWrite:!1,side:Wt});this.nightConeMat=l;const c=[],h=[],u=[],d=[],m=new Be;for(const f of t){if(f.grooming==="backcountry"||f.points.length<4||f.pisteType!=="downhill"&&f.pisteType!=="snow_park"||!f.featured&&f.pisteType!=="snow_park"&&f.length<700)continue;const p=new Ce(f.points.map(v=>new U(v[0],v[1],v[2]))),g=f.featured||f.pisteType==="snow_park"?54:78,x=Math.max(3,Math.floor(f.length/g)),w=Math.min(27,Math.max(15,f.width*.5));for(let v=1;v<x;v++){const b=v/x,k=p.getPointAt(b),S=p.getTangentAt(b),T=Math.max(.01,Math.hypot(S.x,S.z)),z=S.x/T,L=-(S.z/T),M=z,A=v%2===0?1:-1,P=k.x+L*w*A,F=k.z+M*w*A;if(this.park.isNearFeature(P,F,8)||this.jilin&&this.collisions.structures.some(C=>C.owner.startsWith("jilin-")&&C.contains(P,F,C.owner==="jilin-lookout"?22:4))||this.collisions.inBuilding(P,F,1.3))continue;const E=this.terrain.getBaseHeight(P,F);this.collisions.addCircle(P,F,ra,"pylon");const I=Math.atan2(-L*A,-M*A);m.position.set(P,E-.3,F),m.rotation.set(0,I,0),m.scale.set(1,1,1),m.updateMatrix(),c.push(m.matrix.clone()),m.position.set(P,E+14.3,F),m.rotation.set(.68,I,0,"YXZ"),m.updateMatrix(),h.push(m.matrix.clone()),m.position.set(P,E+14.1,F),m.rotation.set(-.76,I,0,"YXZ"),m.updateMatrix(),u.push(m.matrix.clone()),d.push(P,E+14.3,F)}}if(c.length>0){this.mastDetail=new Il(this.group,c,h,s,e,n,i);const f=new Ut(o,r,h.length*2),p=new vt,g=new Ut(a,l,u.length);for(let b=0;b<c.length;b++)f.setMatrixAt(b*2,p.makeTranslation(-.52,0,0).premultiply(h[b])),f.setMatrixAt(b*2+1,p.makeTranslation(.52,0,0).premultiply(h[b])),g.setMatrixAt(b,u[b]);g.instanceMatrix.needsUpdate=!0,this.mastShadows=new El(this.terrain,d),this.group.add(f,this.mastShadows.mesh),this.staticBatches.push(new ce(f,120)),this.nightLightsGroup.add(g);const x=vi("#fffdf5","rgba(255,232,175,0.42)"),w=new kt;w.setAttribute("position",new mt(d,3));const v=new js({color:16774619,map:x,size:11.5,sizeAttenuation:!0,transparent:!0,opacity:.88,blending:Vs,depthWrite:!1});this.nightLightsGroup.add(new Ps(w,v))}}setNightFactor(t){this.architecture.setNightFactor(t),this.jilin&&(this.jilin.glazing.emissiveIntensity=t*2.6),this.jjLandmarks?.setNightFactor(t),this.cityMaterial&&(this.cityMaterial.emissiveIntensity=.02+Math.pow(t,2.2)*2.15),this.nightLightsGroup.visible=t>.15;const s=D.smoothstep(t,.5,.95);this.nightConeMat&&(this.nightConeMat.opacity=s*.22),this.nightHeadMat&&(this.nightHeadMat.emissiveIntensity=3.2*s),this.nightLightsGroup.traverse(e=>{e.isPoints&&(e.material.opacity=Math.min(.98,.35+t*.65))})}setForestShadowCast(t){for(const s of this.forest)s.setShadows(t)}prepareView(t,s,e=720){this.frameHeight.value=e,t.updateMatrixWorld(),this.view.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this.frustum.setFromProjectionMatrix(this.view),this.architecture.reflections.focus(t.position),this.mastDetail?.update(this.frustum,t.position,e*t.projectionMatrix.elements[5]*.5),this.tiles.update(t.position,this.frustum,this.detailRange);for(const i of this.staticBatches)i.update(this.frustum,t.position),this.mobilePerf||i.refine(this.frustum,s,t.position);for(const i of this.stationDetails)i.update(this.frustum,t.position,this.detailRange),this.mobilePerf||i.refine(this.frustum,s,t.position,this.tiles);this.park.ramps?.update(this.frustum,s),this.jilin?.prepareView(t.position),this.jjLandmarks?.prepareView(this.tiles,t.position,this.frustum,s);for(const i of this.details)i.update(t.position,this.frustum,this.detailRange,s);return this.frustum}update(t,s,e,i){this.flagUniforms.uTime.value=s;let n=t;if(this.mobilePerf){if(this.mobileStepAcc+=t,e!==void 0){if(!e)return}else if(this.mobileFrameToggle=!this.mobileFrameToggle,this.mobileFrameToggle)return;n=this.mobileStepAcc,this.mobileStepAcc=0}if(this.cannonMistGeo&&this.cannonMistPos&&this.cannonMistSeeds&&this.snowCannonEmitters.length>0){const o=this.cannonMistSeeds.length,r=Math.max(1,Math.floor(o/this.snowCannonEmitters.length));for(let a=0;a<o;a++){const l=this.snowCannonEmitters[Math.floor(a/r)%this.snowCannonEmitters.length],c=(s*.42+this.cannonMistSeeds[a])%1;this.cannonMistPos[a*3]=l.x-c*14+Math.sin(s+a)*1.4,this.cannonMistPos[a*3+1]=l.y+c*4.5-c*c*3.8,this.cannonMistPos[a*3+2]=l.z+c*7.5+Math.cos(s*.8+a)*1.2}this.cannonMistGeo.attributes.position.needsUpdate=!0}this.jjLandmarks&&this.jjLandmarks.update(n,i),this.updateCabins(n,s)}updateCabins(t,s){for(const e of this.animatedLifts){const i=e.speed*t/e.length,n=e.isGondola?this.gondolas:this.chairs,o=e.isGondola?0:Math.PI;for(const r of e.cabins){r.t+=i;const a=r.goingUp?e.curveUp:e.curveDown;if(r.t<1)a.frameAt(r.t,this.liftPosTmp,this.liftTanTmp);else{const l=r.goingUp?e.curveDown:e.curveUp,c=a.points.length-1,h=a.points[c],u=l.points[0],m=Math.max(.001,Math.PI*.5*h.distanceTo(u))/e.length*(e.detachable?2.1:1);r.t>=1+m?(r.t-=1+m,r.goingUp=!r.goingUp,l.frameAt(r.t,this.liftPosTmp,this.liftTanTmp)):Wc(h,u,a.points[c-1],(r.t-1)/m,this.liftPosTmp,this.liftTanTmp)}r.pos.copy(this.liftPosTmp),this.liftDummy.position.copy(this.liftPosTmp),this.liftDummy.rotation.set(0,Math.atan2(this.liftTanTmp.x,this.liftTanTmp.z)+o,Math.sin(s*1.3+r.swayPhase)*.032),this.liftDummy.scale.setScalar(1),this.liftDummy.updateMatrix(),n[r.instanceIdx].copy(this.liftDummy.matrix)}}}syncPlayerCabin(t,s,e){if(t.isMagicCarpet||t.cabins.length===0)return;const i=t.cabins[0];i.goingUp=!0,i.t=s,t.curveUp.frameAt(s,this.liftPosTmp,this.liftTanTmp),i.pos.copy(this.liftPosTmp);const n=t.isGondola?0:Math.PI;this.liftDummy.position.copy(this.liftPosTmp),this.liftDummy.rotation.set(0,Math.atan2(this.liftTanTmp.x,this.liftTanTmp.z)+n,Math.sin(e*1.3+i.swayPhase)*.032),this.liftDummy.scale.setScalar(1),this.liftDummy.updateMatrix(),(t.isGondola?this.gondolas:this.chairs)[i.instanceIdx].copy(this.liftDummy.matrix)}}class Qc{mesh;sections=[];start=0;end=0;length=0;index;constructor(t,s){const e=pe(t),i=this.index=e.getIndex();i.setUsage(ee);let n=0;for(const r of t){r.computeBoundingBox();const a=r.getIndex().count,l=i.array.slice(n,n+a);this.sections.push({box:r.boundingBox.clone().expandByScalar(.05),indices:l,mask:-1}),n+=a}const o=this.mesh=new et(e,s);o.name="ParkSnow",o.frustumCulled=!1,o.castShadow=o.receiveShadow=!0,o.onBeforeShadow=()=>e.setDrawRange(0,this.end),o.onAfterShadow=()=>e.setDrawRange(this.start,this.length-this.start)}update(t,s){let e=!1;for(const n of this.sections){const o=(t.intersectsBox(n.box)?2:0)|(s.intersectsBox(n.box)?1:0);n.mask!==o&&(e=!0,n.mask=o)}if(!e)return;let i=0;for(const n of[1,3,2]){for(const o of this.sections)o.mask===n&&(this.index.array.set(o.indices,i),i+=o.indices.length);n===1&&(this.start=i),n===3&&(this.end=i)}this.length=i,this.mesh.castShadow=this.end>0,this.mesh.visible=i>0,this.mesh.geometry.setDrawRange(this.start,i-this.start),i&&(this.index.clearUpdateRanges(),this.index.addUpdateRange(0,i),this.index.needsUpdate=!0)}}class Jc{constructor(t){this.terrain=t}group=new Mt;kickers=[];halfpipes=[];rails=[];loader=new oo;surfaces=[];ramps;async build(t){const[s,e]=await Promise.all([Vt(this.loader,xt("/models/park_rail.glb"),9e3),Vt(this.loader,xt("/models/park_box.glb"),6e3)]),i=t.filter(l=>l.pisteType==="halfpipe"||l.name.includes("U型")||l.name.includes("U槽")),n=t.filter(l=>l.pisteType!=="halfpipe"&&!l.name.includes("U型")&&!l.name.includes("U槽")&&(l.name.includes("PARK")||l.name.includes("公园")||l.pisteType==="snow_park")),o=t.filter(l=>l.grooming==="backcountry"&&l.pisteType!=="halfpipe"&&!l.name.includes("U槽")),r=t.filter(l=>l.name==="金光大道"||l.name==="银光大道"||l.name==="佛光道"),a=r.length>0?r:t.filter(l=>!l.osmWays&&l.featured&&l.length>850&&l.pisteType!=="ski_jump"&&l.pisteType!=="snow_park"&&l.pisteType!=="halfpipe").slice(0,2);for(const l of i)l.points.length<3||this.createSculptedHalfpipe(l);for(const l of n){if(l.points.length<4)continue;const c=new Ce(l.points.map(u=>new U(u[0],u[1],u[2])));[.2,.38,.54,.72,.86].forEach((u,d)=>{const m=c.getPointAt(u),f=c.getTangentAt(u),p=Math.max(.01,Math.hypot(f.x,f.z)),g=f.x/p,x=f.z/p,w=-x,v=g;if(d===0||d===2)this.createSmoothSnowKicker({id:`park_kicker_${l.id}_${d}`,name:d===0?"心流 Big Air 1号大跳台":"心流 Big Air 2号大跳台",kind:"park_kicker",cx:m.x,cz:m.z,fx:g,fz:x,rx:w,rz:v,approachLen:15.5,tableLen:9,landingLen:16,width:11,skirtW:5.5,peakHeight:d===0?3.5:3.9,lipAngleRad:.42});else if(d===4)for(const b of[-14,0,14])this.createSmoothSnowKicker({id:`park_roller_${l.id}_${b}`,name:`${l.name} 波浪雪包`,kind:"roller",cx:m.x+g*b,cz:m.z+x*b,fx:g,fz:x,rx:w,rz:v,approachLen:6,tableLen:1.4,landingLen:6,width:10,skirtW:4.5,peakHeight:1.35,lipAngleRad:.24});else{const b=Math.min(4.2,l.width*.14);this.addRailOrBox(m.x-w*b,m.z-v*b,g,x,"rail",s.scene,`rail_${l.id}_${d}`),this.addRailOrBox(m.x+w*b,m.z+v*b,g,x,"box",e.scene,`box_${l.id}_${d}`)}})}for(const l of o){if(l.points.length<4)continue;const c=new Ce(l.points.map(d=>new U(d[0],d[1],d[2]))),h=c.getPointAt(.05),u=c.getTangentAt(.05);this.buildBackcountryGate(h.x,h.z,Math.atan2(u.x,u.z));for(const d of[.26,.56,.8]){const m=c.getPointAt(d),f=c.getTangentAt(d),p=Math.max(.01,Math.hypot(f.x,f.z));this.createSmoothSnowKicker({id:`bc_${l.id}_${d}`,name:`${l.name} 野雪粉雪飞包`,kind:"backcountry_lip",cx:m.x,cz:m.z,fx:f.x/p,fz:f.z/p,rx:-f.z/p,rz:f.x/p,approachLen:13,tableLen:6.5,landingLen:14,width:10,skirtW:5.5,peakHeight:3.1,lipAngleRad:.42})}}for(const l of a){if(l.points.length<6||l.name==="佛光道"||l.difficulty==="expert")continue;const c=new Ce(l.points.map(h=>new U(h[0],h[1],h[2])));for(const[h,u]of[.3,.64].entries())for(let d=0;d<4;d++){const m=Math.min(.92,u+d*19/Math.max(300,l.length)),f=c.getPointAt(m),p=c.getTangentAt(m),g=Math.max(.01,Math.hypot(p.x,p.z)),x=p.x/g,w=p.z/g,v=-w,b=x,k=Math.min(11.5,l.width*.27)*(h===0?1:-1);this.createSmoothSnowKicker({id:`roller_${l.id}_${h}_${d}`,name:`${l.name} 侧边波浪雪包`,kind:"roller",cx:f.x+v*k,cz:f.z+b*k,fx:x,fz:w,rx:v,rz:b,approachLen:6.2,tableLen:1.5,landingLen:6.2,width:7.4,skirtW:3.6,peakHeight:1.25+d%2*.22,lipAngleRad:.24})}}this.surfaces.length&&(this.ramps=new Qc(this.surfaces,this.rampMaterial()),this.group.add(this.ramps.mesh),this.surfaces.length=0),this.terrain.applyKickerUnderbedClearance((l,c)=>this.getKickerDelta(l,c)),this.halfpipes.length>0&&this.terrain.applyHalfpipeUnderbedClearance((l,c,h)=>this.getHalfpipeUnderbedY(l,c,h))}evalKickerDelta(t,s,e){const i=s-t.cx,n=e-t.cz,o=i*t.fx+n*t.fz,r=i*t.rx+n*t.rz,a=t.width*.5,l=a+t.skirtW;if(Math.abs(r)>=l||o<=-t.approachLen||o>=t.tableLen+t.landingLen)return{dy:0,edgeFade:0,onTakeoffLip:!1,launchTan:0};let c=1;if(Math.abs(r)>a){const p=1-(Math.abs(r)-a)/t.skirtW;c=p*p*(3-2*p)}let h=0,u=!1,d=0;if(o<=0){const p=(o+t.approachLen)/t.approachLen;h=p*p*p*(2-p),p>.76&&Math.abs(r)<=a&&(u=!0,d=Math.max(Math.tan(t.lipAngleRad),t.peakHeight*2/t.approachLen))}else if(o<=t.tableLen){const p=o/t.tableLen,g=p*p*(3-2*p);h=D.lerp(1,.78,g)}else{const p=(o-t.tableLen)/t.landingLen;h=.78*(1-p*p*(3-2*p))}const m=t.peakHeight*h*c,f=D.smoothstep(h*c,0,.1);return{dy:m,edgeFade:f,onTakeoffLip:u,launchTan:d}}getKickerDelta(t,s){let e=0;for(let i=0;i<this.kickers.length;i++){const n=this.kickers[i];if(Math.abs(t-n.cx)>36||Math.abs(s-n.cz)>36)continue;const{dy:o}=this.evalKickerDelta(n,t,s);o>e&&(e=o)}return e}intersects(t,s,e){return this.halfpipes.some(i=>t+e>=i.minX&&t-e<=i.maxX&&s+e>=i.minZ&&s-e<=i.maxZ)||this.kickers.some(i=>Math.abs(t-i.cx)<=36+e&&Math.abs(s-i.cz)<=36+e)}getWorldHeight(t,s,e){let i=e;const n=this.evalHalfpipes(t,s,e);return n.inside&&(i=n.y),i+this.getKickerDelta(t,s)}isInsideHalfpipe(t,s){for(let e=0;e<this.halfpipes.length;e++){const i=this.halfpipes[e];if(t<i.minX||t>i.maxX||s<i.minZ||s>i.maxZ)continue;const n=this.projectOnHalfpipe(i,t,s);if(n&&Math.abs(n.lat)<i.flatHalfW+i.wallRadius+i.deckW)return!0}return!1}queryHalfpipeWall(t,s,e,i){for(let n=0;n<this.halfpipes.length;n++){const o=this.halfpipes[n];if(t<o.minX||t>o.maxX||s<o.minZ||s>o.maxZ)continue;const r=this.projectOnHalfpipe(o,t,s);if(!r)continue;const a=Math.abs(r.lat),l=o.flatHalfW+r.exitFlare*6.5;if(a>l+o.wallRadius+2.4||r.s<2||r.s>o.totalLen+4)continue;const c=r.lat>=0?1:-1,h=D.clamp((a-l)/Math.max(.1,o.wallRadius),0,1.15),u=(e*r.rx+i*r.rz)*c,d=e*r.fx+i*r.fz;return{inPipe:!0,onWall:h>.04&&r.wallEnv>.35,onUpperWall:h>.66&&h<1.08&&r.wallEnv>.65,wallSign:c,rx:r.rx,rz:r.rz,fx:r.fx,fz:r.fz,lat:r.lat,wallU:h,wallEnv:r.wallEnv,outwardSpeed:u,downPipeSpeed:d,pipeName:o.name,isNatural:o.isNatural}}return null}projectOnHalfpipe(t,s,e){const i=t.spine;let n=1/0,o=0,r=0,a=0,l=0,c=1,h=1,u=0;const d=t.flatHalfW+6.5+t.wallRadius+t.deckW+t.outerBermW,m=d*d;for(let R=0;R<i.length-1;R++){const L=i[R],M=i[R+1],A=M.x-L.x,P=M.z-L.z,F=A*A+P*P;if(F<1e-4)continue;const E=D.clamp(((s-L.x)*A+(e-L.z)*P)/F,0,1),I=L.x+A*E,C=L.z+P*E,B=s-I,N=e-C,H=B*B+N*N;if(H<n){n=H;const V=1/Math.sqrt(F),O=A*V,_=P*V,Z=-_,X=O;o=L.s+(M.s-L.s)*E,r=B*Z+N*X,a=L.y+(M.y-L.y)*E,l=O,c=_,h=Z,u=X}}if(n>=m)return null;const f=i[0],p=i[i.length-1],g=(s-f.x)*f.fx+(e-f.z)*f.fz,x=(s-p.x)*p.fx+(e-p.z)*p.fz;if(g<-10||x>14)return null;const w=D.smoothstep(o,0,16),v=1-D.smoothstep(o,Math.max(24,t.totalLen-32),t.totalLen-1.5),b=Math.min(w,v),k=D.smoothstep(o,Math.max(24,t.totalLen-32),t.totalLen),S=D.smoothstep(g,-8,2),T=1-D.smoothstep(x,0,12),z=Math.min(S,T);return{s:o,lat:r,spineY:a,fx:l,fz:c,rx:h,rz:u,wallEnv:b,floorEnv:z,exitFlare:k}}evalHalfpipeCrossHeight(t,s,e,i){const n=t.flatHalfW+e*6.5,o=n+t.wallRadius,r=o+t.deckW,a=t.wallHeight*i;if(s<=n)return{wallH:0,deckBlend:1,effFlatHalfW:n,effLipLat:o};if(s<=o){const h=(s-n)/t.wallRadius,u=.96,d=1-Math.sqrt(1-u*u),m=(1-Math.sqrt(Math.max(0,1-h*u*(h*u))))/d;return{wallH:a*m,deckBlend:1,effFlatHalfW:n,effLipLat:o}}if(s<=r)return{wallH:a,deckBlend:1,effFlatHalfW:n,effLipLat:o};const l=D.clamp((s-r)/Math.max(.1,t.outerBermW),0,1),c=1-l*l*(3-2*l);return{wallH:a,deckBlend:c,effFlatHalfW:n,effLipLat:o}}evalHalfpipes(t,s,e){for(let i=0;i<this.halfpipes.length;i++){const n=this.halfpipes[i];if(t<n.minX||t>n.maxX||s<n.minZ||s>n.maxZ)continue;const o=this.projectOnHalfpipe(n,t,s);if(!o||o.floorEnv<=.001)continue;const{wallH:r,deckBlend:a}=this.evalHalfpipeCrossHeight(n,Math.abs(o.lat),o.exitFlare,o.wallEnv),l=a*o.floorEnv;if(l<=.001)continue;const c=o.spineY+r;return{inside:!0,y:D.lerp(e,c,l)}}return{inside:!1,y:e}}getHalfpipeUnderbedY(t,s,e){for(let i=0;i<this.halfpipes.length;i++){const n=this.halfpipes[i];if(t<n.minX-18||t>n.maxX+18||s<n.minZ-18||s>n.maxZ+18)continue;const o=this.projectOnHalfpipe(n,t,s);if(!o||o.floorEnv<.05)continue;const l=n.flatHalfW+o.exitFlare*6.5+n.wallRadius+n.deckW;if(Math.abs(o.lat)<=l+14.5)return Math.min(e,o.spineY-4.8)}return null}createSculptedHalfpipe(t){const s=t.grooming==="backcountry"||t.name.includes("天然"),e=s?4.8:3.4,i=s?8.2:6.4,n=s?4.4:5.6,o=s?2.4:3.8,r=20,a=e+6.5+i+o+r,l=new Ce(t.points.map(M=>new U(M[0],M[1],M[2]))),c=Math.max(80,l.getLength()),h=Math.max(64,Math.min(260,Math.floor(c/3.2))),u=[];let d=1/0,m=-1/0,f=1/0,p=-1/0;for(let M=0;M<=h;M++){const A=M/h,P=l.getPointAt(A),F=l.getTangentAt(A),E=Math.max(.01,Math.hypot(F.x,F.z)),I=F.x/E,C=F.z/E,B=-C,N=I,H=this.terrain.getBaseHeight(P.x,P.z);u.push({x:P.x,y:H,z:P.z,s:A*c,fx:I,fz:C,rx:B,rz:N}),P.x-a-10<d&&(d=P.x-a-10),P.x+a+10>m&&(m=P.x+a+10),P.z-a-10<f&&(f=P.z-a-10),P.z+a+10>p&&(p=P.z+a+10)}if(!s&&u.length>4){const M=u[0].y,A=u[u.length-1].y;for(let P=1;P<u.length-1;P++){const F=P/(u.length-1),E=D.lerp(M,A,F);u[P].y=D.lerp(u[P].y,E,.78)}}for(let M=0;M<10;M++)for(let A=1;A<u.length-1;A++)u[A].y=u[A-1].y*.25+u[A].y*.5+u[A+1].y*.25;for(let M=1;M<u.length;M++)u[M].y>u[M-1].y-.14&&(u[M].y=u[M-1].y-.14);const g={id:`halfpipe_${t.id}`,name:t.name,isNatural:s,spine:u,totalLen:c,flatHalfW:e,wallRadius:i,wallHeight:n,deckW:o,outerBermW:r,minX:d,maxX:m,minZ:f,maxZ:p};this.halfpipes.push(g);const x=56,w=[],v=[],b=[],k=[];for(let M=0;M<=h;M++){const A=u[M],P=D.smoothstep(A.s,0,16),F=1-D.smoothstep(A.s,Math.max(24,c-32),c-1.5),E=Math.min(P,F),I=D.smoothstep(A.s,Math.max(24,c-32),c),C=e+I*6.5,B=C+i,N=B+o+r,H=M===0||M===h;for(let V=0;V<=x;V++){const O=D.lerp(-N,N,V/x),_=V===0||V===x,Z=A.x+A.rx*O,X=A.z+A.rz*O,J=this.terrain.getBaseHeight(Z,X),Q=Math.abs(O),{wallH:q,deckBlend:G}=this.evalHalfpipeCrossHeight(g,Q,I,E),W=A.y+q,j=D.lerp(J,W,G),K=_||H?-.3:G<.06?-.14:.02;w.push(Z,j+K,X),v.push(O,A.s);const $=!s&&E>.45&&Math.abs(Q-B)<.48,Y=!s&&E>.45&&Math.abs(Q-C)<.36,tt=!s&&E>.6&&Q>C+.5&&Q<B-.3&&A.s%16<.65;if(!s&&Math.abs(A.s-(c-10))<.9&&Q<C*.95)b.push(.86,.2,.16);else if($)b.push(.11,.44,.88);else if(Y)b.push(.24,.54,.9);else if(tt)b.push(.55,.73,.94);else if(Q<=C)b.push(.85,.9,.96);else if(Q<=B){const it=(Q-C)/i,at=D.lerp(.82,.95,it);b.push(at*.97,at*1,Math.min(1,at*1.05))}else Q<=B+o?b.push(.92,.94,.98):b.push(.83,.87,.93)}}const S=x+1;for(let M=0;M<h;M++)for(let A=0;A<x;A++){const P=M*S+A,F=P+1,E=P+S,I=E+1;k.push(P,F,E,F,I,E)}const T=new kt;T.setAttribute("position",new mt(w,3)),T.setAttribute("uv",new mt(v,2)),T.setAttribute("color",new mt(b,3)),T.setIndex(k),T.computeVertexNormals();const z=this.terrain.snowNormalMap?this.terrain.snowNormalMap.clone():null;z&&(z.repeat.set(.06,.06),z.needsUpdate=!0);const R=new ct({vertexColors:!0,roughness:s?.94:.82,metalness:0,normalMap:z,normalScale:new Dt(.35,.35)}),L=new et(T,R);if(L.castShadow=!0,L.receiveShadow=!0,this.group.add(L),!s){const M=new ct({color:1999072,roughness:.35}),A=new ct({color:15088430,roughness:.45,side:Wt}),P=new Ft(.05,.055,2.2,6),F=[];for(let _=0;_<=h;_++){const Z=u[_],X=D.smoothstep(Z.s,0,16),J=1-D.smoothstep(Z.s,Math.max(24,c-32),c-1.5);Math.min(X,J)>.78&&F.push(_)}for(let _=0;_<F.length;_+=4){const Z=u[F[_]],X=D.smoothstep(Z.s,Math.max(24,c-32),c),Q=e+X*6.5+i+o*.72;for(const q of[-1,1]){const G=Z.x+Z.rx*Q*q,W=Z.z+Z.rz*Q*q,j=Z.y+n,K=new et(P,M);K.position.set(G,j+.95,W),K.castShadow=!0,this.group.add(K)}}for(const _ of[-1,1]){const Z=[],X=[];let J=0;for(let Q=0;Q<F.length;Q+=2){const q=u[F[Q]],G=D.smoothstep(q.s,Math.max(24,c-32),c),j=e+G*6.5+i+o*.72,K=q.x+q.rx*j*_,$=q.z+q.rz*j*_,Y=q.y+n;if(Z.push(K,Y+.22,$),Z.push(K,Y+1.32,$),J>0){const tt=(J-1)*2,st=tt+1,it=J*2,at=it+1;X.push(tt,it,st,st,it,at)}J++}if(X.length>0){const Q=new kt;Q.setAttribute("position",new mt(Z,3)),Q.setIndex(X),Q.computeVertexNormals();const q=new et(Q,A);this.group.add(q)}}const E=u[Math.min(2,u.length-1)],I=new Mt;I.position.set(E.x,E.y,E.z),I.rotation.y=Math.atan2(E.fx,E.fz);const C=new ct({color:1120295,roughness:.4}),B=new ct({color:1999072,roughness:.35});for(const _ of[-e-2.2,e+2.2]){const Z=new et(new Ft(.18,.22,6.2,8),C);Z.position.set(_,2.9,0),Z.castShadow=!0,I.add(Z)}const N=new et(new ht((e+2.5)*2,.85,.35),B);N.position.set(0,5.8,0),N.castShadow=!0,I.add(N),this.group.add(I);const H=u[Math.max(0,u.length-4)],V=new Mt;V.position.set(H.x,H.y,H.z),V.rotation.y=Math.atan2(H.fx,H.fz);const O=new ct({color:15088430,roughness:.35});for(const _ of[-11.5,11.5]){const Z=new et(new Ft(.2,.24,5.8,8),C);Z.position.set(_,2.7,0),Z.castShadow=!0;const X=new et(new ht(.15,2.4,.8),O);X.position.set(_,4.3,0),V.add(Z,X)}this.group.add(V)}}isNearFeature(t,s,e=3.5){for(let i=0;i<this.halfpipes.length;i++){const n=this.halfpipes[i];if(t<n.minX-e||t>n.maxX+e||s<n.minZ-e||s>n.maxZ+e)continue;const o=this.projectOnHalfpipe(n,t,s);if(o&&Math.abs(o.lat)<n.flatHalfW+n.wallRadius+n.deckW+n.outerBermW*.65+e)return!0}for(let i=0;i<this.kickers.length;i++){const n=this.kickers[i];if(Math.abs(t-n.cx)>36||Math.abs(s-n.cz)>36)continue;const o=t-n.cx,r=s-n.cz,a=o*n.fx+r*n.fz,l=o*n.rx+r*n.rz;if(Math.abs(l)<n.width*.5+n.skirtW+e&&a>-n.approachLen-e&&a<n.tableLen+n.landingLen+e)return!0}for(let i=0;i<this.rails.length;i++){const n=this.rails[i],o=(n.ax+n.bx)*.5,r=(n.az+n.bz)*.5;if(Math.hypot(t-o,s-r)<n.length*.55+e)return!0}return!1}queryLipLaunch(t,s){for(let e=0;e<this.kickers.length;e++){const i=this.kickers[e];if(Math.abs(t-i.cx)>36||Math.abs(s-i.cz)>36)continue;const n=this.evalKickerDelta(i,t,s);if(n.onTakeoffLip)return{onLip:!0,launchTan:n.launchTan,kicker:i}}return{onLip:!1,launchTan:0,kicker:null}}rampMaterial(){const t=this.terrain.snowNormalMap?this.terrain.snowNormalMap.clone():null;t&&(t.repeat.set(.08,.08),t.needsUpdate=!0);const s=new ct({vertexColors:!0,roughness:.86,metalness:0,normalMap:t,normalScale:new Dt(.45,.45),transparent:!1,depthWrite:!0});return s.onBeforeCompile=e=>{e.uniforms.uSunDir=this.terrain.shaderUniforms.uSunDir,e.uniforms.uSunColor=this.terrain.shaderUniforms.uSunColor,e.uniforms.uNightFactor=this.terrain.shaderUniforms.uNightFactor,e.vertexShader=e.vertexShader.replace("#include <common>",`#include <common>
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
          #include <dithering_fragment>`)},s}createSmoothSnowKicker(t){this.kickers.push(t);const s=28,e=44,i=t.width*.5+t.skirtW,n=-t.approachLen,o=t.tableLen+t.landingLen,r=new kt,a=[],l=[],c=[],h=[];for(let d=0;d<=e;d++){const m=D.lerp(n,o,d/e),f=d===0||d===e;for(let p=0;p<=s;p++){const g=D.lerp(-i,i,p/s),x=p===0||p===s,w=t.cx+t.fx*m+t.rx*g,v=t.cz+t.fz*m+t.rz*g,b=this.terrain.getBaseHeight(w,v),{dy:k}=this.evalKickerDelta(t,w,v),S=x||f?-.22:D.lerp(-.12,.015,D.smoothstep(k,0,.28));a.push(w,b+k+S,v),l.push(g,m);const T=Math.abs(g),z=t.width*.5,R=t.kind==="park_kicker"&&Math.abs(T-z*.94)<.48&&k>.25,L=t.kind==="park_kicker"&&Math.abs(m+.35)<.65&&T<z*.96,M=t.kind==="park_kicker"&&Math.abs(m-t.tableLen)<.65&&T<z*.96;if(L)c.push(.86,.2,.14);else if(R||M)c.push(.16,.45,.82);else if(T>z){const A=D.clamp((T-z)/Math.max(.1,t.skirtW),0,1),P=D.lerp(.72,.8,A);c.push(P*.94,P*.98,Math.min(1,P*1.06))}else if(m>0&&m<t.tableLen)c.push(.9,.93,.97);else{const A=D.lerp(.83,.9,D.clamp(k/Math.max(.5,t.peakHeight),0,1));c.push(A*.98,A*1,Math.min(1,A*1.04))}}}const u=s+1;for(let d=0;d<e;d++)for(let m=0;m<s;m++){const f=d*u+m,p=f+1,g=f+u,x=g+1;h.push(f,p,g,p,x,g)}if(r.setAttribute("position",new mt(a,3)),r.setAttribute("uv",new mt(l,2)),r.setAttribute("color",new mt(c,3)),r.setIndex(h),r.computeVertexNormals(),this.surfaces.push(r),t.kind!=="roller"){const d=new ct({color:t.kind==="backcountry_lip"?16096779:15088430,roughness:.35}),m=new ct({color:1999072,roughness:.35});for(const f of[-1,1]){const p=t.cx+t.rx*(t.width*.52)*f,g=t.cz+t.rz*(t.width*.52)*f,x=this.terrain.getBaseHeight(p,g)+this.evalKickerDelta(t,p,g).dy,w=new et(new Ft(.055,.055,2.8,6),d);w.position.set(p,x+1.2,g),w.castShadow=!0,this.group.add(w);const v=t.cx+t.fx*(t.tableLen+3)+t.rx*(t.width*.54)*f,b=t.cz+t.fz*(t.tableLen+3)+t.rz*(t.width*.54)*f,k=this.terrain.getBaseHeight(v,b)+this.evalKickerDelta(t,v,b).dy,S=new et(new Ft(.05,.05,2.2,6),m);S.position.set(v,k+1,b),this.group.add(S)}}}addRailOrBox(t,s,e,i,n,o,r){const a=n==="rail"?14:12,l=a*.5,c=t-e*l,h=s-i*l,u=t+e*l,d=s+i*l,m=this.terrain.getBaseHeight(c,h),f=this.terrain.getBaseHeight(u,d),p=(m+f)*.5,g=Math.atan2(f-m,a),x=o.clone(!0);x.position.set(t,p-.12,s),x.scale.setScalar(1.22);const w=Math.atan2(e,i);x.rotation.order="YXZ",x.rotation.y=w,x.rotation.x=-g,x.traverse(S=>{S.isMesh&&(S.castShadow=!0,S.receiveShadow=!0)}),this.group.add(x);const v=n==="rail"?1.05:1.18;this.createSmoothSnowKicker({id:`${r}_entry`,name:`${n}_entry`,kind:"roller",cx:c-e*.8,cz:h-i*.8,fx:e,fz:i,rx:-i,rz:e,approachLen:5.5,tableLen:1.2,landingLen:2.2,width:n==="rail"?2.6:3.2,skirtW:2.2,peakHeight:v-.12,lipAngleRad:.14});const b=new ct({color:16096779,roughness:.35}),k=new et(new Ft(.055,.055,2.3,6),b);k.position.set(c-e*2.5-i*1.9,m+1,h-i*2.5+e*1.9),k.castShadow=!0,this.group.add(k),this.rails.push({id:r,name:n==="rail"?"50-50 RAIL GRIND":"FUNBOX BOARDSLIDE",kind:n,ax:c,ay:m+v,az:h,bx:u,by:f+v,bz:d,dirX:e,dirZ:i,length:a,width:n==="rail"?1.05:1.55,topY:p+v})}buildBackcountryGate(t,s,e){const i=new Mt,n=this.terrain.getBaseHeight(t,s);i.position.set(t,n-.35,s),i.rotation.y=e;const o=new ct({color:16096779,roughness:.38}),r=new ct({color:1119258,roughness:.5});for(const l of[-4.2,4.2]){const c=new et(new Ft(.14,.16,4.8,8),r);c.position.set(l,2.2,0),c.castShadow=!0;const h=new et(new Ft(.17,.17,1.1,8),o);h.position.set(l,3.6,0),i.add(c,h)}const a=new et(new ht(8.8,.42,.25),o);a.position.set(0,4.1,0),i.add(a),this.group.add(i)}checkRailGrind(t,s){if(s>3.5)return null;for(let e=0;e<this.rails.length;e++){const i=this.rails[e],n=i.bx-i.ax,o=i.bz-i.az,r=n*n+o*o,a=((t.x-i.ax)*n+(t.z-i.az)*o)/r;if(a<.02||a>.98)continue;const l=i.ax+n*a,c=i.az+o*a,h=i.ay+(i.by-i.ay)*a,u=Math.hypot(t.x-l,t.z-c),d=t.y-h;if(u<i.width&&d>-.8&&d<.95)return{rail:i,snapX:l,snapY:h,snapZ:c,t:a}}return null}}class th{constructor(t){this.terrain=t}group=new Mt;hills=[];hillByTrailId=new Map;ledMat=null;build(t){const s=new ct({color:15133682,roughness:.72,metalness:.08}),e=new ct({color:1975858,roughness:.42,metalness:.78}),i=new ct({color:15857404,roughness:.78,metalness:0}),n=new ct({color:9352153,roughness:.48,metalness:.08}),o=new ct({color:10143464,transparent:!0,opacity:.26,depthWrite:!1,roughness:.14,metalness:.18,side:Wt}),r=new ct({color:15088430,roughness:.38}),a=new te({color:16774100});this.ledMat=a;for(const l of t){if(l.pisteType!=="ski_jump"||l.points.length<4)continue;const c=l.name.includes("K95")?95:l.name.includes("K70")?70:l.name.includes("K37")?37:18,h=c===95?106:c===70?75:c===37?42:22,u=c===95?84:c===70?64:c===37?42:24,d=c===95?5.8:c===70?4.4:c===37?2.8:1.6,m=c===95?.68:c===70?.62:c===37?.54:.44,f=c===95?-.075:c===70?-.07:-.06,p=c===95?26.8:c===70?22.8:c===37?17.8:13.4,g=l.points[0],x=l.points[Math.min(l.points.length-1,4)],w=x[0]-g[0],v=x[2]-g[2],b=Math.max(.1,Math.hypot(w,v)),k=w/b,S=v/b,T=-S,z=k,R=g[0],L=g[2],M=this.terrain.getBaseHeight(R,L)+d,A={trailId:l.id,name:l.name,kPoint:c,hillSize:h,lipX:R,lipZ:L,lipY:M,fx:k,fz:S,rx:T,rz:z,inrunLen:u,deckHalfW:2.35,steepTan:m,lipTan:f,startX:0,startY:0,startZ:0,targetSpeedMs:p},P=-u+3.5;A.startX=R+k*P,A.startZ=L+S*P,A.startY=this.evalInrunY(A,P),this.hills.push(A),this.hillByTrailId.set(l.id,A),this.buildElevatedTowerMesh(A,s,e,i,n,o,r,a),this.buildLandingDistanceLines(A,l)}this.batchStatic()}batchStatic(){const t=new Map;this.group.updateMatrixWorld(!0),this.group.traverse(e=>{if(!(e instanceof et)||Array.isArray(e.material))return;const i=e.material,n=[i.type,i.color.getHex(),i.metalness,i.roughness,i.opacity,i.side,e.material===this.ledMat,e.castShadow,e.receiveShadow,!!e.geometry.attributes.uv].join("/"),o=t.get(n)??[];o.push(e),t.set(n,o)});const s=new vt().copy(this.group.matrixWorld).invert();for(const e of t.values()){if(e.length<2)continue;const i=e.map(a=>{const l=a.geometry.clone();return l.index||l.setIndex(Array.from({length:l.attributes.position.count},(c,h)=>h)),l.applyMatrix4(new vt().multiplyMatrices(s,a.matrixWorld)),l}),n=pe(i);if(!n)continue;const o=e[0],r=new et(n,o.material);r.castShadow=o.castShadow,r.receiveShadow=o.receiveShadow;for(const a of e)a.removeFromParent();this.group.add(r)}}evalInrunY(t,s){const e=Math.max(0,-s),i=t.inrunLen*.48,n=-t.lipTan,o=t.steepTan;if(e<=i){const a=e/i;return t.lipY+n*e+.5*(o-n)*i*a*a}return t.lipY+n*i+.5*(o-n)*i+o*(e-i)}evalInrunSlope(t,s){const e=Math.max(0,-s),i=t.inrunLen*.48,n=-t.lipTan,o=t.steepTan;if(e<=i){const r=e/i;return-(n+(o-n)*r)}return-o}getHillForTrail(t){return this.hillByTrailId.get(t)??null}queryInrun(t,s,e){const i=n=>{const o=t-n.lipX,r=s-n.lipZ,a=o*n.fx+r*n.fz;if(a<-n.inrunLen-2||a>.35)return null;const l=o*n.rx+r*n.rz;if(Math.abs(l)>n.deckHalfW+1.4)return null;const c=this.evalInrunY(n,Math.min(0,a)),h=this.evalInrunSlope(n,Math.min(0,a));return{hill:n,s:a,lat:l,deckY:c,slopeDyDs:h}};if(e){const n=this.hillByTrailId.get(e);if(n){const o=i(n);if(o)return o}}for(let n=0;n<this.hills.length;n++){const o=i(this.hills[n]);if(o)return o}return null}buildElevatedTowerMesh(t,s,e,i,n,o,r,a){const c=t.deckHalfW,h=t.kPoint>=70?2.4:1.7,u=[],d=[],m=[],f=[],p=[],g=[],x=[],w=[],v=(X,J,Q,q,G,W)=>{const j=X.length/3;X.push(Q.x,Q.y,Q.z,q.x,q.y,q.z,G.x,G.y,G.z,W.x,W.y,W.z),J.push(j,j+1,j+2,j,j+2,j+3)},b=[],k=[],S=[],T=[],z=[],R=[];for(let X=0;X<=36;X++){const J=D.lerp(-t.inrunLen,0,X/36),Q=this.evalInrunY(t,J),q=t.lipX+t.fx*J,G=t.lipZ+t.fz*J;b.push(new U(q-t.rx*c,Q,G-t.rz*c)),k.push(new U(q+t.rx*c,Q,G+t.rz*c)),S.push(new U(q-t.rx*(c+.35),Q-h,G-t.rz*(c+.35))),T.push(new U(q+t.rx*(c+.35),Q-h,G+t.rz*(c+.35))),z.push(new U(q-t.rx*(c+.06),Q+.88,G-t.rz*(c+.06))),R.push(new U(q+t.rx*(c+.06),Q+.88,G+t.rz*(c+.06)))}for(let X=0;X<36;X++){v(u,d,b[X],k[X],k[X+1],b[X+1]),v(m,f,S[X],b[X],b[X+1],S[X+1]),v(m,f,k[X],T[X],T[X+1],k[X+1]),v(m,f,T[X],S[X],S[X+1],T[X+1]),v(p,g,b[X],z[X],z[X+1],b[X+1]),v(p,g,R[X],k[X],k[X+1],R[X+1]);for(const J of[-.3,.3]){const Q=D.lerp(-t.inrunLen,0,X/36),q=D.lerp(-t.inrunLen,0,(X+1)/36),G=this.evalInrunY(t,Q)+.025,W=this.evalInrunY(t,q)+.025,j=t.lipX+t.fx*Q+t.rx*J,K=t.lipZ+t.fz*Q+t.rz*J,$=t.lipX+t.fx*q+t.rx*J,Y=t.lipZ+t.fz*q+t.rz*J,tt=.09;v(x,w,new U(j-t.rx*tt,G,K-t.rz*tt),new U(j+t.rx*tt,G,K+t.rz*tt),new U($+t.rx*tt,W,Y+t.rz*tt),new U($-t.rx*tt,W,Y-t.rz*tt))}}v(m,f,b[36],k[36],T[36],S[36]);const L=(X,J,Q,q=!0)=>{const G=new kt;G.setAttribute("position",new mt(X,3)),G.setIndex(J),G.computeVertexNormals();const W=new et(G,Q);W.castShadow=q,W.receiveShadow=!0,this.group.add(W)};L(u,d,i,!0),L(m,f,s,!0),L(x,w,n,!1),L(p,g,o,!1);const M=Math.atan2(t.fx,t.fz),A=new et(new ht(c*2+.5,.35,1.1),r);A.position.set(t.lipX-t.fx*.4,t.lipY+.02,t.lipZ-t.fz*.4),A.rotation.y=M,this.group.add(A);const P=t.kPoint>=70?4:t.kPoint>=37?3:2;for(let X=0;X<P;X++){const J=.08+X/Math.max(1,P-1)*.86,Q=-t.inrunLen*J,q=t.lipX+t.fx*Q,G=t.lipZ+t.fz*Q,W=this.evalInrunY(t,Q),j=this.terrain.getBaseHeight(q,G),K=Math.max(4,W-h*.5-(j-5)),$=t.kPoint>=70?3.8:2.8,Y=t.kPoint>=70?2.8:2,tt=new et(new ht($,K,Y),s);tt.position.set(q,j-5+K*.5,G),tt.rotation.y=M,tt.castShadow=!0,tt.receiveShadow=!0,this.group.add(tt)}const F=t.lipX-t.fx*(t.inrunLen+1.2),E=t.lipZ-t.fz*(t.inrunLen+1.2),I=this.evalInrunY(t,-t.inrunLen)+.8,C=new Mt;C.position.set(F,I,E),C.rotation.y=M;const B=c*2+3.2,N=new et(new ht(B,.75,6.2),e);N.position.set(0,5.4,-.4),N.castShadow=!0;const H=new et(new ht(B+.12,.28,6.3),r);H.position.set(0,4.95,-.4);const V=new et(new ht(B,5.4,1.1),s);V.position.set(0,2.6,-3.4),V.castShadow=!0;const O=new et(new ht(.42,5.3,5.8),e);O.position.set(-B*.5+.21,2.6,-.4);const _=O.clone();_.position.x=B*.5-.21;const Z=new et(new ht(B-1.2,.22,.22),a);if(Z.position.set(0,4.82,2.75),C.add(N,H,V,O,_,Z),this.group.add(C),t.kPoint>=90){const X=t.kPoint*.48,J=t.lipX+t.fx*X+t.rx*20.5,Q=t.lipZ+t.fz*X+t.rz*20.5,q=this.terrain.getBaseHeight(J,Q),G=new Mt;G.position.set(J,q-2.5,Q),G.rotation.y=M-Math.PI*.5;const W=new et(new ht(4.2,16.5,3.8),s);W.position.set(0,8.25,0),W.castShadow=!0;const j=new et(new ht(7.2,2.6,4.8),e);j.position.set(0,14.8,.3),j.castShadow=!0;const K=new et(new ht(8,3.6,5.2),e);K.position.set(0,18.2,.5),K.castShadow=!0;const $=new et(new ht(8.15,.35,5.35),r);$.position.set(0,19.9,.5);const Y=new et(new ht(7.2,2,5.35),o);Y.position.set(0,18.3,.5),G.add(W,j,K,$,Y),this.group.add(G);const tt=new ct({color:5660264,roughness:.88}),st=new ct({color:15594233,roughness:.9});for(let lt=0;lt<7;lt++){const ft=18+lt*17,dt=-17.5-lt*1.1,pt=t.lipX+t.fx*ft+t.rx*dt,Pt=t.lipZ+t.fz*ft+t.rz*dt,bt=this.terrain.getBaseHeight(pt,Pt),gt=new et(new ht(11,2.4,15.5),st);gt.position.set(pt,bt+.6,Pt),gt.rotation.y=M,gt.receiveShadow=!0,this.group.add(gt)}for(let lt=0;lt<6;lt++){const ft=20+lt*18,dt=t.lipX+t.fx*ft+t.rx*13.8,pt=t.lipZ+t.fz*ft+t.rz*13.8,Pt=this.terrain.getBaseHeight(dt,pt),bt=new et(new ht(.9,4.2,17.5),tt);bt.position.set(dt,Pt+1.2,pt),bt.rotation.y=M,bt.castShadow=!0,this.group.add(bt)}const it=t.hillSize+52,at=t.lipX+t.fx*it+t.rx*32,nt=t.lipZ+t.fz*it+t.rz*32,ot=this.terrain.getBaseHeight(at,nt),rt=new et(new ht(14,5.4,10.5),new ct({color:15331060,roughness:.72}));rt.position.set(at,ot+2.2,nt),rt.rotation.y=M,rt.castShadow=!0;const ut=new et(new ht(4.2,3.2,19.5),new ct({color:2976335,roughness:.76}));ut.position.set(at-t.rx*11,ot+1.3,nt-t.rz*11),ut.rotation.y=M,ut.castShadow=!0,this.group.add(rt,ut)}}buildLandingDistanceLines(t,s){const e=Math.min(13.5,s.width*.52),i=[{dist:Math.round(t.kPoint*.65),color:1999072,width:.65},{dist:t.kPoint,color:15088430,width:1.15},{dist:t.hillSize,color:12131356,width:.85}];for(let n=25;n<t.hillSize+20;n+=15)Math.abs(n-t.kPoint)>6&&Math.abs(n-t.hillSize)>5&&i.push({dist:n,color:2972220,width:.32});for(const n of i){const r=[],a=[];for(let h=0;h<=14;h++){const u=D.lerp(-e,e,h/14);for(const d of[-n.width*.5,n.width*.5]){const m=n.dist+d,f=t.lipX+t.fx*m+t.rx*u,p=t.lipZ+t.fz*m+t.rz*u,g=this.terrain.getBaseHeight(f,p)+.08;r.push(f,g,p)}if(h<14){const d=h*2;a.push(d,d+1,d+2,d+1,d+3,d+2)}}const l=new kt;l.setAttribute("position",new mt(r,3)),l.setIndex(a),l.computeVertexNormals();const c=new te({color:n.color,transparent:!0,opacity:n.color===2972220?.55:.88,forceSinglePass:!0,side:Wt,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2});if(this.group.add(new et(l,c)),n.dist===t.kPoint){const h=new ct({color:15088430,roughness:.35}),u=new Ft(.11,.13,3.8,8);for(const d of[-1,1]){const m=t.lipX+t.fx*n.dist+t.rx*(e+.8)*d,f=t.lipZ+t.fz*n.dist+t.rz*(e+.8)*d,p=this.terrain.getBaseHeight(m,f),g=new et(u,h);g.position.set(m,p+1.8,f),g.castShadow=!0,this.group.add(g)}}}}setNightFactor(t){this.ledMat&&this.ledMat.color.setHex(t>.45?16775394:14213355)}}class eh{cellSize=24;buildingCells=new Map;structures=[];delta=new U;addBox(t,s,e,i,n,o,r,a=0,l=0){const c=new Ss(t,s+Math.sin(i)*a+Math.cos(i)*l,e+Math.cos(i)*a-Math.sin(i)*l,i,n,o,r);t.startsWith("city-")||this.structures.push(c);const h=c.extentX+5,u=c.extentZ+5;for(let d=Math.floor((c.x-h)/this.cellSize);d<=Math.floor((c.x+h)/this.cellSize);d++)for(let m=Math.floor((c.z-u)/this.cellSize);m<=Math.floor((c.z+u)/this.cellSize);m++){const f=this.key(d,m),p=this.buildingCells.get(f);p?p.push(c):this.buildingCells.set(f,[c])}}addLodge(t,s,e){const{x:i,y:n,z:o}=t.position,r=t.rotation.y,a="lodge-"+this.structures.length,l=s>12?2.25:.48;this.addBox(a,i,o,r,s*.5+.27,e*.5+l,n+(s>12?13.2:8.8));const c=e*.5+10;this.addBox(a,i,o,r,Math.min(5.2,s*.2)+.42,2.1,n+14.7,e*.5+1.95),this.addBox(a,i,o,r,Math.min(5.2,s*.2)+.42,3.2,n+1.7,c-3.2)}nearBuildings(t,s){return this.buildingCells.get(this.key(Math.floor(t/this.cellSize),Math.floor(s/this.cellSize)))}inBuilding(t,s,e=.8){const i=this.nearBuildings(t,s);if(i){for(const n of i)if(n.contains(t,s,e))return!0}return!1}clipCamera(t,s){this.delta.subVectors(s,t);const e=Math.max(1,Math.ceil(this.delta.length()/4));let i=1;for(let n=0;n<=e;n++){const o=this.nearBuildings(t.x+this.delta.x*n/e,t.z+this.delta.z*n/e);if(o)for(const r of o)i=Math.min(i,r.cameraFraction(t,s,.32))}i<1&&s.copy(t).addScaledVector(this.delta,i)}freePoint(t,s,e,i=1.3){if(t=D.clamp(t,-e,e),s=D.clamp(s,-e,e),!this.isBlocked(t,s,i))return{x:t,z:s};for(let n=1;n<=120;n+=1.5)for(let o=0;o<32;o++){const r=t+n*Math.cos(o*Math.PI/16),a=s+n*Math.sin(o*Math.PI/16);if(Math.max(Math.abs(r),Math.abs(a))<=e&&!this.isBlocked(r,a,i))return{x:r,z:a}}return{x:t,z:s}}move(t,s,e,i,n){const o=Math.max(1,Math.ceil(Math.hypot(s.x,s.z)*e/.46)),r=e/o;let a=!1,l=!1,c=0;for(let h=0;h<o;h++){t.addScaledVector(s,r);const u=this.resolve(t,s,i,n);a||=u.hitSolid,l||=u.hitFence,c=Math.max(c,u.impactSpeed)}return{hitSolid:a,hitFence:l,impactSpeed:c}}obstacleCells=new Map;fenceSegments=[];fenceCells=new Map;key(t,s){return t*65536+s}clear(){this.obstacleCells.clear(),this.fenceCells.clear(),this.fenceSegments.length=0,this.buildingCells.clear(),this.structures.length=0}isBlocked(t,s,e=2.5){if(this.inBuilding(t,s,e))return!0;const i=Math.floor(t/this.cellSize),n=Math.floor(s/this.cellSize);for(let o=-1;o<=1;o++)for(let r=-1;r<=1;r++){const a=this.obstacleCells.get(this.key(i+o,n+r));if(a)for(let l=0;l<a.length;l++){const c=a[l],h=c.r+e,u=t-c.x,d=s-c.z;if(u*u+d*d<h*h)return!0}}return!1}addCircle(t,s,e,i){const n=Math.floor(t/this.cellSize),o=Math.floor(s/this.cellSize),r=this.key(n,o);let a=this.obstacleCells.get(r);a||(a=[],this.obstacleCells.set(r,a)),a.push({x:t,z:s,r:e,kind:i})}nearFence(t,s,e){const i=this.cellSize;for(let n=Math.floor((t-e)/i);n<=Math.floor((t+e)/i);n++)for(let o=Math.floor((s-e)/i);o<=Math.floor((s+e)/i);o++){const r=this.fenceCells.get(this.key(n,o));if(r)for(const a of r){const l=a.bx-a.ax,c=a.bz-a.az,h=t-a.ax,u=s-a.az,d=D.clamp((h*l+u*c)/Math.max(1e-4,l*l+c*c),0,1);if((h-d*l)**2+(u-d*c)**2<e*e)return!0}}return!1}addFenceSegment(t,s,e,i){const n=Math.floor(Math.min(t,e)/this.cellSize),o=Math.floor(Math.max(t,e)/this.cellSize),r=Math.floor(Math.min(s,i)/this.cellSize),a=Math.floor(Math.max(s,i)/this.cellSize),l={ax:t,az:s,bx:e,bz:i};this.fenceSegments.push(l);for(let c=n;c<=o;c++)for(let h=r;h<=a;h++){const u=this.key(c,h);let d=this.fenceCells.get(u);d||(d=[],this.fenceCells.set(u,d)),d.push(l)}}resolve(t,s,e=.55,i=0){const n=Math.floor(t.x/this.cellSize),o=Math.floor(t.z/this.cellSize);let r=!1,a=!1,l=0;for(let h=-1;h<=1;h++)for(let u=-1;u<=1;u++){const d=this.obstacleCells.get(this.key(n+h,o+u));if(d)for(let m=0;m<d.length;m++){const f=d[m];if((f.kind==="cannon"||f.kind==="rock")&&i>3.6)continue;const p=t.x-f.x,g=t.z-f.z,x=f.r+e,w=p*p+g*g;if(w<x*x){const v=Math.sqrt(w),b=v>1e-6?p/v:1,k=v>1e-6?g/v:0;t.x=f.x+b*(x+.04),t.z=f.z+k*(x+.04);const S=s.x*b+s.z*k;S<0&&(l=Math.max(l,-S),s.x-=b*S*1.35,s.z-=k*S*1.35,s.x*=.72,s.z*=.72,r=!0)}}}if(i<1.9)for(let h=-1;h<=1;h++)for(let u=-1;u<=1;u++){const d=this.fenceCells.get(this.key(n+h,o+u));if(d)for(let m=0;m<d.length;m++){const f=d[m],p=f.bx-f.ax,g=f.bz-f.az,x=p*p+g*g;if(x<1e-4)continue;const w=D.clamp(((t.x-f.ax)*p+(t.z-f.az)*g)/x,0,1),v=f.ax+p*w,b=f.az+g*w,k=t.x-v,S=t.z-b,T=e+.35,z=k*k+S*S;if(z<T*T){const R=Math.sqrt(z),L=s.x*g-s.z*p>0?-1:1,M=R>1e-6?k/R:L*g/Math.sqrt(x),A=R>1e-6?S/R:-L*p/Math.sqrt(x);t.x=v+M*(T+.05),t.z=b+A*(T+.05);const P=s.x*M+s.z*A;P<0&&(s.x-=M*P*1.45,s.z-=A*P*1.45,s.x*=.85,s.z*=.85,a=!0)}}}const c=this.nearBuildings(t.x,t.z);if(c)for(const h of c){const u=h.push(t,s,e+.38);u>0&&(r=!0,l=Math.max(l,u))}return{hitSolid:r,hitFence:a,impactSpeed:l}}}function da(y){const t=[],s=[],e=[],i=y?.83:.9964,n=y?.83:.8836,o=8,r=d=>{const m=d<0,f=m?i:n,p=Math.abs(d)/f,g=y?.164:m?.188:.137,x=Math.max(0,1-(f-Math.abs(d))/g),w=y?.098:m?.125:.062,v=y?.601:m?.627:.694,b=w*Math.pow(Math.max(0,(Math.abs(d)-v)/(f-v)),2.13),k=(y?.131+.03*p*p:.059+.021*(d+.056)**2)*Math.sqrt(Math.max(.001,1-x**2)),S=y?.016-.004*p:.018-.0054*p,T=Math.min(k*.3,.0036),z=[[-k,0],[k,0],[k,.0021],[k-7e-4,S-.0028],[k-T,S],[T-k,S],[7e-4-k,S-.0028],[-k,.0021]];for(let R=0;R<o;R++){const L=t.length/3,M=L-o*2;for(const[A,P]of[z[R],z[(R+1)%o]])t.push(A,b+P,d),e.push(A/k,R);M>=0&&s.push(M,M+1,L,M+1,L+1,L)}};for(let d=24;d>0;d--)r(-i+.37*(1-Math.sin(Math.PI*d/48)));for(let d=0;d<=18;d++)r(-i+.37+(i+n-.68)*d/18);for(let d=1;d<=24;d++)r(n-.31+.31*Math.sin(Math.PI*d/48));const a=t.length/3-o*2;for(const d of[0,a]){const m=t.length/3;for(let f=0;f<o;f++){const p=(d+f*2)*3;t.push(t[p],t[p+1],t[p+2]),e.push(0,8)}for(let f=1;f<o-1;f++)d?s.push(m,m+f,m+f+1):s.push(m,m+f+1,m+f)}const l=new kt;if(l.setAttribute("position",new mt(t,3)),l.setAttribute("uv",new mt(e,2)),l.setIndex(s),l.computeVertexNormals(),y)return l;const c=new ht(.097,.014,.32).translate(0,.023,0),h=c.attributes.uv;for(let d=0;d<h.count;d++)h.setXY(d,0,8);const u=pe([l,c]);return c.dispose(),l.dispose(),u}function sh(){const y=new Mt,t=da(!1),s=new ct({name:"SkiCarbon"});for(const e of[-1,1]){const i=new Mt;i.name=e<0?"ski_L":"ski_R",i.position.x=e*.13,i.add(new et(t,s)),y.add(i)}return y}class ih{value=new Dt(.33,.28);step(t,s,e,i,n,o,r){const a=D.smoothstep(e,1,14),l=s?a*(.14+1.47*Math.abs(i)+1.86*o):0,c=D.clamp(i,-1,1),h=a*(.29+.58*Math.abs(n)+.81*c*c)+r*8;for(let u=0;u<2;u++){const d=l*(1+(u===0?-1:1)*.74*c),m=d+h;if(m<=0)continue;const f=this.value.getComponent(u);this.value.setComponent(u,f+(d/m-f)*-Math.expm1(-t*m))}}}function bn(y,t,s){const e=y.name==="BoardCarbon",i=y.userData.ink=[new wt(14891810),new wt(16775930)];y.roughness=.48,y.metalness=.072,y.envMapIntensity=.32,y.customProgramCacheKey=()=>e?"board-core":"ski-core",y.onBeforeCompile=n=>{n.uniforms.uInk={value:i},n.uniforms.uHanded={value:t},n.uniforms.uDeckSnow=s,n.vertexShader=`varying vec4 vDeck;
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
        metalnessFactor=mix(metalnessFactor,.76,edge);`)}}class oh{a=new U;b=new U;direction=new U;pole=new U;target=new U;delta=new U;toParent=new vt;linear=new zr;oldLower=new Kt;newLower=new Kt;change=new Kt;place(t,s,e,i,n,o,r,a=0){if(!t?.parent||s?.parent!==t||e?.parent!==s)return;const{a:l,b:c,direction:h,pole:u,target:d,delta:m,change:f,oldLower:p,newLower:g}=this;this.toParent.copy(t.parent.matrixWorld).invert().multiply(i.matrixWorld),m.set(n,o,r).applyMatrix3(this.linear.setFromMatrix4(this.toParent)),p.multiplyQuaternions(t.quaternion,s.quaternion),l.copy(s.position).applyQuaternion(t.quaternion),c.copy(e.position).applyQuaternion(p);const x=l.length(),w=c.length();if(h.addVectors(l,c).add(m),u.crossVectors(l,c),x<1e-6||w<1e-6||h.lengthSq()<1e-12||u.lengthSq()<1e-16)return;const v=D.clamp(h.length(),Math.abs(x-w)+1e-7,x+w-1e-7);h.normalize(),u.crossVectors(h,u).normalize(),a&&(m.set(1,0,Math.sign(a)*.36).applyMatrix3(this.linear),m.addScaledVector(h,-m.dot(h)).normalize(),u.lerp(m,.91*Math.abs(a)).normalize());const b=(x*x-w*w+v*v)/(2*v),k=Math.sqrt(Math.max(0,x*x-b*b));d.copy(h).multiplyScalar(b).addScaledVector(u,k),f.setFromUnitVectors(l.normalize(),m.copy(d).normalize()),t.quaternion.premultiply(f),h.multiplyScalar(v).sub(d).normalize(),g.setFromUnitVectors(c.normalize(),h).multiply(p),s.quaternion.copy(t.quaternion).invert().multiply(g),e.quaternion.premultiply(f.copy(g).invert().multiply(p))}}class nh{elbow=0;shoulder=0;update(t,s,e){const i=Math.max(-.42,Math.min(.42,.5*(s-t)))*e;this.elbow=.3043*i;const n=.3951*(.232/.28)*i;this.shoulder=(n-.19*this.elbow)/.273}}function fa(y,t,s){function e(i,n,o){if(s?.(n))return!0;let r=0;for(let a=0;a<3;a++){const l=y[3*n+a]-.5*(y[3*i+a]+y[3*o+a]);r+=l*l}return r>.00355**2}return function(n,o,r,a,l,c,h,u,d,m){function f(x,w,v){n?t.push(x,v,w):t.push(x,w,v)}const p=e(o,c,a),g=e(r,h,l);if(u!==void 0&&d!==void 0&&m!==void 0){const x=e(o,u,r),w=e(a,m,l);if(x||w||g||p||e(r,d,a)){x?(f(o,u,d),f(u,r,d)):f(o,r,d),g?(f(r,h,d),f(h,l,d)):f(r,l,d),w?(f(l,m,d),f(m,a,d)):f(l,a,d),p?(f(a,c,d),f(c,o,d)):f(a,o,d);return}}else if(g&&p){f(o,r,c),f(c,r,h),f(c,h,a),f(a,h,l);return}p?(f(o,r,c),f(c,r,a)):f(o,r,a),g?(f(a,r,h),f(a,h,l)):f(a,r,l)}}const Et=D.smoothstep,li=D.lerp,{sin:Ns,cos:cs,PI:Mn,abs:Fi}=Math;function ah(y){return new vt().set(1,0,0,-.0403*y,0,1,0,0,0,-.33,1,-.00682,0,0,0,1)}function rh(y,t){const s=v=>{const b=y.bones.findIndex(k=>k.name.endsWith(v));if(b<0)throw Error("Missing trouser joint "+v);return b},e=s("Hips"),i=[],n=[],o=[],r=[],a=[],l=48,c=l/8,h=73,u=[],d=[],m=[],f=fa(i,u,v=>Math.abs(i[3*v])<.014&&i[3*v+1]>.675&&i[3*v+1]<.79&&Math.abs(i[3*v+2])<.051),p=new Map,g=[.175,.147,.142,.148,.16,.171,.18];for(let v=7;v<=h;v++)g.push(.193+(.8-.193)*(v-7)/(h-7));for(let v=1;v<=16;v++)g.push(.8+v*.015);for(const v of[-1,1]){m.push([i.length/3,l,8,h-11,1]);const b=v<0?"Left":"Right",k=s(b+"Leg"),S=s(b+"UpLeg"),T=s(b+(t?"Foot":"HandPinky2")),z=[],R=[],L=[];for(const[M,A]of g.entries()){const P=A+(t?0:.052*(1-Et(A,.19,.514))),F=M>h,E=F?c:0,I=l-E,C=[],B=t?0:1-Et(P,.271,.505),N=Et(P,.656,.8),H=Et(P,.797,1.021),V=(t?.228:.208)-H*(t?.061:.039),O=1-Et(P,.214,.373),_=1-Et(Fi(P-.576),.01,.14),Z=Math.min(.14,Math.max(-.14,P-.576)),X=.01*_*(1-.27*(Z/.14)**2),J=Et(P,.203,.263)*(1-Et(P,.43,.561)),Q=Et(P,.196,.322)*(1-Et(P,.436,.54));for(let G=E;G<=I;G++){const W=Math.min(G,l-G),j=M===h?W<=c:F&&W===c,K=M*l+G%l;if(!F&&G===l){C[G]=C[0];continue}if(j&&v>0){C[G]=p.get(K);continue}const $=(G/l-.25)*2*Mn,Y=D.clamp((G-c)/(l-2*c),0,1)*Mn,tt=Ns($),st=Et(P,.275,.683),it=.1015+.003*st,at=tt<0?.081+.009*st:(t?.112:.098)+.009*st-.005*_-.006*Q,nt=(t?.112:.102)+.009*st+.006*O-.008*_-.004*Q,ot=.021-.044*st-X,rt=(.56+.73*O+.13*_)*(1-.76*J),ut=P+.018*Ns(3*$+v*1.13)+.012*cs(2*$+v*P*8),lt=(.0049*Ns(ut*66+v*2.41)+.0027*cs(ut*108-$*2)+.0032*Ns($*6-P*19+v*.37))*rt,ft=M<7?[-.024,-.019,-.012,.002,.004,-8e-4,.001][M]:0,dt=(t?.009:.004)*O,pt=.0025*cs(7*$+v*2.9),Pt=Et(tt,.29,.81)*Et(P,.595,.659)*(1-Et(P,.74,.797)),gt=.012*(Et(P,.707,.741)*(1-Et(P,.743,.773)))+.0034*cs($*9+.34*v),St=P-.603-.044*tt+.026*cs($),Xt=Et(tt,.05,.84)*(.006*(1-Et(Fi(St+.021),.002,.041))-.005*(1-Et(Fi(St-.009),.003,.028))),Jt=(.51-.28*_)*lt+ft+dt+pt+.53*Xt+Pt*((t?.017:.011)+.78*gt),ue=1-Math.min(1,W/c),se=j?0:Ns(Y),oe=.126+(t?.009:0)-.021*H,xe=v*li(li(it+tt*(at+Jt),.1015+tt*(.103+Jt*.59),B),se*(V+.46*lt),N),Re=li(li(ot-(nt+Jt)*cs($),.021-(.116+Jt*.61)*cs($),B),-.011-.004*H-(oe+se*lt*.46)*cs(Y)*(1-ue),N),ne=P-.031*N*ue+.005*Ns(3*$+ut*11+v)*(1-N)*Et(P,.146,.205),Yt=Et(ne,.475,.677),ae=Et(ne,.749,.962),je=N*(1-Et(Fi(xe),0,.113)),De=li(ae,1,je),Ve=t?0:1-Et(ne,.268,.504);C[G]=i.length/3,j&&p.set(K,C[G]),i.push(xe,ne,Re),n.push(G/l*.895,ne+.039*v*(1-N)),r.push(k,S,e,T),o.push((1-Yt)*(1-De)*(1-Ve),Yt*(1-De)*(1-Ve),De,Ve)}const q=(G,W,j)=>{for(let K=E;K<I;K+=j){const $=W[K],Y=C[K],tt=W[K+j],st=C[K+j];v>0?G.push($,Y,tt,tt,Y,st):G.push($,tt,Y,tt,st,Y)}};if(M&&q(a,z,1),M===1||M===h||M===g.length-1||M%8===0||M>=64&&M<h&&M%2===0){M&&q(d,L,6);for(let G=E;G<=I;G++)L[G]=C[G]}if(M<=7||M%2===1||M>=h-2){if(M)for(let G=E;G<I;G+=2){const W=R[G],j=C[G],K=R[G+2],$=C[G+2];z[G]===W?f(v<0,W,j,K,$,R[G+1],C[G+1]):f(v<0,W,j,K,$,R[G+1],C[G+1],z[G],z[G+1],z[G+2])}for(let G=E;G<=I;G++)R[G]=C[G]}for(let G=E;G<=I;G++)z[G]=C[G]}}const x=new kt;x.setAttribute("position",new mt(i,3)),x.setAttribute("uv",new mt(n,2)),x.setAttribute("skinIndex",new wi(r,4)),x.setAttribute("skinWeight",new mt(o,4)),x.setIndex(a),x.computeVertexNormals();const w=new Int8Array(i.length/3).fill(-1,0,m[1][0]).fill(1,m[1][0]);return x.setAttribute("patternSide",new Vn(w,1)),x.userData.seamRuns=m,x.userData.chaseIndex=Uint16Array.from(u),x.userData.sunIndex=Uint16Array.from(d),x}function lh(y,t,s,e,i){const n=Math.max(0,Math.min(6,y*6)),o=Math.min(5,Math.floor(n)),r=n-o,a=1-r;s.setXYZW(i,t[Math.max(0,o-2)],t[Math.max(0,o-1)],t[Math.min(4,o)],t[Math.min(4,o+1)]),e.setXYZW(i,a*a*a/6,(4-6*r*r+3*r*r*r)/6,(4-6*a*a+3*a*a*a)/6,r*r*r/6)}function ch(y,t,s,e,i){let n=-1,o=0;for(let l=0;l<4;l++){const c=e.getComponent(i,l);if(!c)continue;const h=s.getComponent(i,l);if(!(h===t[0]||h===t[4])){if(n!==-1&&n!==h)return;n=h,o+=c}}if(o>.999999||o>0&&y>=1/3&&y<2/3||(lh(y,t,s,e,i),!o))return;const r=y<.5?0:3,a=y<.5?1:2;e.setComponent(i,a,e.getComponent(i,a)+e.getComponent(i,r));for(let l=0;l<4;l++)e.setComponent(i,l,e.getComponent(i,l)*(1-o));s.setComponent(i,r,n),e.setComponent(i,r,o)}function hh(y,t,s,e,i,n,o,r){n.copy(y).applyQuaternion(e).sub(o.copy(y).applyQuaternion(s)).applyQuaternion(r.slerpQuaternions(s,e,.5).invert());const a=t<0?0:2,l=y.x?n.y:n.x,c=1/Math.max(.14,Math.hypot(l,n.z));i[a]=l*c,i[a+1]=n.z*c}function uh(y){const{position:t,skinIndex:s,skinWeight:e}=y.attributes,i=new Int16Array(3*t.count),n=(o,r)=>{let a=0;for(let l=0;l<4;l++)s.getComponent(o,l)===r&&(a+=e.getComponent(o,l));return a};for(const[o,r,a,l,c]of y.userData.seamRuns??[])for(let h=o+a*r;h<o+l*r;h++){const u=t.getComponent(h+r,c)-t.getComponent(h-r,c);if(!(Math.abs(u)<.001))for(let d=0;d<3;d++){const m=s.getComponent(h,d);if(d>0&&m===s.getX(h)||d>1&&m===s.getY(h))continue;const f=(n(h+r,m)-n(h-r,m))/u;i[h*3+d]=Math.round(32767*D.clamp(f/16,-1,1))}}y.setAttribute("seamSlope",new Ar(i,3,!0))}class dh{strain=new Float32Array(64);station=new Float64Array(12);boots=[];spans=[];A=new vt;B=new vt;mid=new vt;qa=new Kt;qb=new Kt;q=new Kt;p=new U;d=new U;target=new U;incoming=new U;outgoing=new U;seam=new U;sa=new U;sb=new U;constructor(t,s){const e=n=>t.bones.findIndex(o=>o.name.endsWith(n)),i=new Set;for(const{geometry:n}of s){const o=n.attributes.skinIndex.array,r=n.attributes.skinWeight.array;for(let a=0;a<o.length;a++)r[a]>0&&i.add(o[a])}for(const n of[-1,1]){const o=n<0?"Left":"Right",r=e(o+"HandPinky2");i.has(r)&&this.boots.push({from:e(o+"Foot"),to:r,offset:ah(n)})}for(const n of[-1,1])for(const o of[!1,!0]){const r=n<0?"Left":"Right",a=(o?["Middle3","Ring2","Ring3"]:["Index2","Index3","Middle2"]).map(p=>e(r+"Hand"+p));if(a.some(p=>p<0||i.has(p)))continue;const l=e(r+(o?"Arm":"Leg")),c=e(r+(o?"ForeArm":"UpLeg"));if(l<0||c<0)continue;const h=t.boneInverses[o?c:l].clone().invert(),u=new U().setFromMatrixPosition(h),d=o?new U(n,0,0):new U(0,1,0),m=o?.171:.196,f=[l,...a,c];for(const{geometry:p,material:g}of s){if(Array.isArray(g)||g.name!==(o?"Mat_JacketPrimary":"Mat_SnowPants"))continue;const{position:x,skinIndex:w,skinWeight:v}=p.attributes;for(let b=0;b<x.count;b++){if((o?x.getX(b):p.attributes.patternSide.getX(b))*n<=0)continue;const k=o?(x.getX(b)-u.x)*n:x.getY(b)-u.y;Math.abs(k)>=m||ch((k/m+1)*.5,f,w,v,b)}}this.spans.push({ids:f,centre:u,axis:d,r:m,sign:n})}for(const{geometry:n}of s)n.userData.seamRuns&&uh(n)}fabricLengths(t,s,e,i,n,o,r){const a=e.x!==0,l=((a?0:2)+(n>0?1:0))*16,c=this.station,h=this.d,u=this.mid,d=this.seam,m=a?.077:.105,f=.5*i*Math.max(1e-6,r),p=a?d.y:d.x,g=d.z,x=a?1:n;for(let w=0;w<=4;w++){u.fromArray(o,t[w]*16);for(let v=0;v<4;v++){const b=v<2?m:-m,k=b*(v%2?-g*x:p),S=b*(v%2?p*x:g);h.set(a?0:k,a?k:0,S).add(s).addScaledVector(e,(w-2)*.5*i).applyMatrix4(u);const T=v*3;if(w){const z=h.x-c[T],R=h.y-c[T+1],L=h.z-c[T+2];this.strain[l+4*(w-1)+v]=D.clamp(1-Math.sqrt(z*z+R*R+L*L)/f,-.8,.86)}c[T]=h.x,c[T+1]=h.y,c[T+2]=h.z}}}update(t,s,e){const{A:i,B:n,qa:o,qb:r,q:a,p:l,d:c,sa:h,sb:u,target:d,mid:m,incoming:f,outgoing:p,seam:g}=this;for(const{from:x,to:w,offset:v}of this.boots)m.fromArray(t,x*16).multiply(v).toArray(t,w*16);for(const{ids:x,centre:w,axis:v,r:b,sign:k}of this.spans){i.fromArray(t,x[0]*16).decompose(l,o,h),n.fromArray(t,x[4]*16).decompose(l,r,u);const S=v.x?s:e;hh(v,k,o,r,S,c,d,a);const T=k<0?0:2;g.set(v.x?0:S[T],v.x?S[T]:0,S[T+1]),f.copy(v).applyQuaternion(o),p.copy(v).applyQuaternion(r);const z=Math.acos(D.clamp(f.dot(p),-1,1)),R=D.clamp((z-1.18)*.55,0,.64),L=v.x?.073:.101;f.multiplyScalar(v.x?h.x:h.y),p.multiplyScalar(v.x?u.x:u.y),l.copy(w).applyMatrix4(i);for(let M=1;M<4;M++){const A=(M-2)*.5,P=D.smoothstep(z,1.12,1.65),F=.5+(.41+(v.x?.04:.125)*(1-P))*A,E=A*b,I=A*(1+.008*D.smoothstep(z,0,.68)),C=M===2?.38:.575;if(d.copy(l).addScaledVector(f,.5*b*(I-C)).addScaledVector(p,.5*b*(I+C)),a.slerpQuaternions(o,r,F),c.copy(h).lerp(u,F),m.makeRotationFromQuaternion(a).scale(c),R>0){const B=R*(1-A**4),N=m.elements;c.copy(g).applyMatrix4(m).multiplyScalar(B);for(let H=0;H<3;H++){const V=g.getComponent(H);N[4*H]-=c.x*V,N[4*H+1]-=c.y*V,N[4*H+2]-=c.z*V}d.addScaledVector(c,-L)}c.copy(w).addScaledVector(v,E).applyMatrix4(m),m.setPosition(d.sub(c)).toArray(t,x[M]*16)}this.fabricLengths(x,w,v,b,k,t,v.x?.5*(h.x+u.x):.5*(h.y+u.y))}}}const le=12,Mo=y=>Math.max(0,Math.min(1,y));class fh{pack={value:0};elbowPlane={value:new Float32Array([0,-1,0,-1])};kneePlane={value:new Float32Array([0,1,0,1])};knee={value:new Float32Array(2)};slip={value:new Float32Array(4)};slideRate=new Float32Array(4);offsets=new Float32Array(16*le);sleeves={value:this.offsets.subarray(0,8*le)};legs={value:this.offsets.subarray(8*le)};tabs={value:new Float32Array(4)};tabSpeed=new Float32Array(4);velocity=new Float32Array(16*le);rest=new Float32Array(16*le);force=new Float32Array(16*le);span=new Float32Array(16*le);compression=new Float32Array(16*le);phase=0;constructor(){for(let t=0;t<4;t++)for(let s=1;s<le-1;s++)for(let e=0;e<4;e++){const i=(t*le+s)*4+e,n=e*.92+s*.31+t;this.rest[i]=this.offsets[i]=.0028*Math.sin(s*1.92+n)+.0017*Math.cos(s*1.43-n*1.16)}}step(t,s,e,i,n,o,r,a=i,l){if(t=Math.min(.05,Math.max(0,t)),!t)return;const c=1-Math.exp(-16*t),h=1-Math.exp(-24*t),u=1-Math.exp(-11*t);this.knee.value[0]+=(i-this.knee.value[0])*c,this.knee.value[1]+=(a-this.knee.value[1])*c;const d=Math.ceil(t*180),m=t/d,f=this.offsets,p=this.velocity;this.phase+=t*(4+n*9);for(let g=0;g<4;g++){const x=this.tabs.value,w=g<2?-1:1,v=Mo(n),b=g%2===0?-.27*o+w*.24*r+v*(.35*Math.sin(this.phase*1.32+w)+w*.14+.16*Math.sin(this.phase*.65)):v*(.41+.34*Math.cos(this.phase*1.79+.97*w))+.39*r;for(let k=0;k<d;k++){this.tabSpeed[g]+=m*((b-x[g])*(w<0?208:151)-8.3*this.tabSpeed[g]);const S=x[g]+m*this.tabSpeed[g];x[g]=Math.min(.87,Math.max(g%2?0:-.68,S)),(S<(g%2?0:-.68)||S>.87)&&(this.tabSpeed[g]=0)}}for(let g=0;g<4;g++){const x=g<2,w=g%2?1:-1,v=x?g?e:s:this.knee.value[g-2]+.1*o*w+.24*r,b=Mo((v-.14)*.79),k=x?.031:.043,S=g*le*4,T=this.phase*(x?1:.79)+g*1.93,z=this.slip.value,R=(x?.033:.052)*b+w*.008*o+.013*r;for(let M=0;M<d;M++){const A=(R-z[g])*(x?118:92);this.slideRate[g]+=m*(A-(x?13.3:11.4)*this.slideRate[g]);const P=z[g]+m*this.slideRate[g];z[g]=Math.max(-.018,Math.min(.068,P)),(P<-.018||P>.068)&&(this.slideRate[g]=0)}const L=Mo(n)*(2.41+.85*Math.sin(this.phase*1.6+g));for(let M=0;M<4;M++){const A=M===1?w:M===3?-w:0,P=M===0?1:M===2?-.21:.52+o*A*.13;for(let I=0;I<le-1;I++){const C=S+I*4+M,B=Math.max(0,Math.min(3,((I+.5)/(le-1)-(x?.5:.675))*(x?4.2:4.8)+1.5)),N=Math.min(2,Math.floor(B)),H=g*16+N*4+M,O=(l?l[H]+(l[H+4]-l[H])*(B-N):0)-this.compression[C];this.compression[C]+=O*(O>0?h:u);const _=this.compression[C],Z=l?.064*b*P+.61*_:.152*b*P;this.span[C]=k*Math.max(.73,Math.min(1.12,.967-Z));const X=Math.sin(I*1.44+.68*M+g*.93+this.phase*.37);this.force[C]=O*(M%2?75:35)*X+Math.max(0,_)*X*7.4}const F=T+M*1.57,E=L*Math.cos(F)+A*o*1.28;for(let I=1;I<le-1;I++){const C=S+I*4+M,B=L*(1.47*Math.sin(F-1.13*I)+.63*Math.cos(F*.72+1.39*I));this.force[C]+=E+B+this.rest[C]*(428+L*127)}}for(let M=0;M<d;M++){for(let A=0;A<4;A++){let P=0;for(let F=0;F<le-1;F++){const E=S+F*4,I=E+A,C=this.span[I],B=f[I+4]-f[I],N=B*(1-k/Math.sqrt(C*C+B*B))*5870;if(F){const H=f[I-4]+f[I+4]-2*f[I],V=f[E+(A+1)%4]+f[E+(A+3)%4]-2*f[I],O=N-P+H*158+V*103+this.force[I]-428*f[I];p[I]+=(O-21*p[I])*m}P=N}}for(let A=S+4;A<S+(le-1)*4;A++){const P=f[A]+m*p[A];f[A]=Math.max(-.008,Math.min(x?.017:.021,P)),f[A]!==Math.fround(P)&&(p[A]=0)}}}}}const Bi=12,So=(y,t)=>Math.min(t,Math.max(-t,y));class ph{offsets={value:new Float32Array(Bi*2)};speed=new Float32Array(Bi*2);force=new Float32Array(Bi*2);phase=0;previous=0;step(t,s,e,i,n,o,r){t=Math.min(.05,Math.max(0,t));const a=Math.max(1,Math.ceil(t*120)),l=t/a,c=r?.8:-.08;this.phase+=t*(1.9+s*6.1);const h=So((e-this.previous)/Math.max(t,.004),3.2);this.previous=e;for(let m=0;m<Bi;m++){const f=Math.PI*m/6,p=Math.sin(f),g=-Math.cos(f),w=.19+Math.max(0,g*Math.cos(c)+p*Math.sin(c))*.81,v=this.phase-.63*f+.52*i,b=s*(.52+.57*s)*(Math.sin(1.71*v-f)+.65*Math.cos(2.43*v+3*f)),k=So(n,.9)+.6*o,S=m===0?.23:1;this.force[m*2]=S*(w*(s*2.1+b*6.9)-p*h*1.35+g*k*2.1+i*p),this.force[m*2+1]=S*(w*(b*7.6+s*1.7)+3.7*k+p*(e*4.7+h*1.43))}const u=this.offsets.value,d=this.speed;for(let m=0;m<a;m++){for(let f=0;f<u.length;f++){const p=(f+u.length-2)%u.length,g=(f+2)%u.length;d[f]+=(this.force[f]-u[f]*(f<2?330:158)-d[f]*10+(u[p]+u[g]-2*u[f])*92)*l}for(let f=0;f<u.length;f++){const p=u[f]+d[f]*l,g=f%2?So(p,.054):Math.max(-.009,Math.min(.041,p));u[f]=g,p!==g&&(d[f]*=.2)}}}}class mh{parts=[];reduced=!1;wide=!1;fittings=new Set;prepare(t,s,e){s.traverse(n=>{!(n instanceof et)||Array.isArray(n.material)||["GoggleStrap","GoggleFoam","ShoulderWebbing"].includes(n.material.name)&&this.fittings.add(n.material)});const i=(n,o,r)=>{const a=n.userData.sunIndex,l=new Uint16Array(o+r.length+(a?.length??0));l.set(n.index.array),l.set(r,o),a&&(l.set(a,o+r.length),n.userData.sunRange={start:o+r.length,count:a.length},delete n.userData.sunIndex),n.setIndex(new yt(l,1)),n.setDrawRange(0,o),this.parts.push({geo:n,full:o,compact:r.length})};if(s.traverse(n=>{if(!(n instanceof ks))return;const o=n.geometry;o.index&&o.userData.chaseIndex&&(i(o,o.index.count,o.userData.chaseIndex),delete o.userData.chaseIndex)}),!(!e||e.byteLength<1024||e.byteLength%2))try{const n=JSON.parse(new TextDecoder().decode(new Uint8Array(e,0,1024)));let o=1024;const r=new Map;for(const[a,[l,c,h]]of Object.entries(n)){const u=t.getObjectByName(a)?.geometry;if(!u?.index||u.attributes.position.count!==c||!h||h%3)return;let d=2166136261;for(const f of u.index.array)d=Math.imul(d^f,16777619);if(d!==l)return;const m=new Uint16Array(e,o,h);if(m.some(f=>f>=c))return;o+=h*2,r.set(u,{full:u.index.count,compact:m})}if(o!==e.byteLength)return;s.traverse(a=>{if(!(a instanceof et))return;const l=a.geometry,c=r.get(l);!c||!l.index||(r.delete(l),i(l,c.full,c.compact))})}catch{}}mobileShadows(t,s){const e=new Map(this.parts.map(i=>[i.geo,i]));t.traverse(i=>{if(!(i instanceof et))return;const n=e.get(i.geometry);if(!n)return;const{geo:o,full:r,compact:a}=n,l=o.userData.sunRange;let c=0,h=0;i.onBeforeShadow=()=>{c=o.drawRange.start,h=o.drawRange.count;const u=(s.camera.right-s.camera.left)/s.mapSize.x;l&&u>=.16?o.setDrawRange(l.start,l.count):c===0&&u>=.0074&&o.setDrawRange(r,a)},i.onAfterShadow=()=>o.setDrawRange(c,h)})}update(t,s,e){const i=Math.max(.01,e.distanceTo(t.position)-1.15),n=.0037*.5*s*t.projectionMatrix.elements[5]/i,o=n<(this.reduced?.96:.78),r=n<(this.wide?.066:.046);if(!(r===this.wide&&o===this.reduced)){if(r!==this.wide){for(const a of this.fittings)a.visible=!r;this.wide=r}this.reduced=o,this.draw(o)}}shadowMode(t){this.reduced||this.draw(t)}draw(t){for(const{geo:s,full:e,compact:i}of this.parts){const n=s.userData.sunRange;this.wide&&n?s.setDrawRange(n.start,n.count):s.setDrawRange(t?e:0,t?i:e)}}}class Sn{rails=[];world=new U;add(t){const s=t.geometry.attributes.position,e=new Map;for(let o=0;o<s.count;o++){const r=s.getY(o),a=s.getX(o),l=s.getZ(o);if(r>.044)continue;const c=Math.round(l*1e4)*2+(a>0?1:0),h=e.get(c);(!h||r<h.y||h.y===r&&Math.abs(a)>Math.abs(h.x))&&e.set(c,new U(a,r,l))}const i=new Float32Array(e.size*3);let n=0;for(const o of e.values())o.toArray(i,n),n+=3;this.rails.push({part:t,points:i})}clearance(t){let s=1/0;const e=this.world;for(const{part:i,points:n}of this.rails){i.updateWorldMatrix(!0,!1);for(let o=0;o<n.length;o+=3)e.fromArray(n,o).applyMatrix4(i.matrixWorld),s=Math.min(s,e.y-t.getHeight(e.x,e.z))}return s}}function gh(y,t,s,e,i,n){const o=i*i+n*n;if(o<.04)return 0;const r=.066*.066+.82*.82/o,a=Math.sqrt(r),l=i*a,c=n*a;return(y.getHeight(t+l,s+c)+y.getHeight(t-l,s-c)-2*e)/r}function vh(y,t){const s=y>0?.54:Math.max(.015,.82*(t-.048)),e=.067*y;return e*s/Math.sqrt(s*s+e*e)}function xh(y,t,s,e,i){const n=Math.cos(e),o=Math.sin(e),r=.626,a=.197,l=n*a,c=-o*a,h=o*r,u=n*r,d=y.getHeight(t-l-h,s-c-u),m=y.getHeight(t+l-h,s+c-u),f=y.getHeight(t-l+h,s-c+u),p=y.getHeight(t+l+h,s+c+u),g=(d+f-m-p)/4/a,x=(d+m-f-p)/4/r;return i.set(n*g+o*x,1,-o*g+n*x).normalize()}const qt=(y,t,s)=>D.smoothstep(y,t,s),wh=Math.PI*2;function yh(y,t){const s=y.attributes.position,e=t.attributes.position,i=t.attributes._tail,n=new Uint8Array(s.count),o=new U,r=new U,a=new Cr,l=new Map,c=1/.054,h=(f,p,g)=>f+64*(p+64*g);for(let f=0;f<s.count;f++){if(s.getY(f)<1.027||Math.abs(s.getX(f))>.264)continue;const p=h(Math.floor(s.getX(f)*c),Math.floor(s.getY(f)*c),Math.floor(s.getZ(f)*c));let g=l.get(p);g||l.set(p,g=[]),g.push(f)}const u=t.index,d=new U,m=new U;for(let f=0;f<(u?.count??e.count);f+=3){const p=u?u.getX(f):f,g=u?u.getX(f+1):f+1,x=u?u.getX(f+2):f+2;if(!(i&&i.getX(p)+i.getX(g)+i.getX(x)>0)){a.setFromAttributeAndIndices(e,p,g,x),d.copy(a.a).min(a.b).min(a.c).multiplyScalar(c).floor().addScalar(-1),m.copy(a.a).max(a.b).max(a.c).multiplyScalar(c).floor().addScalar(1);for(let w=d.z;w<=m.z;w++)for(let v=d.y;v<=m.y;v++)for(let b=d.x;b<=m.x;b++){const k=l.get(h(b,v,w));if(k)for(const S of k){o.fromBufferAttribute(s,S);const T=a.closestPointToPoint(o,r).distanceToSquared(o);if(T>.054*.054)continue;const z=(1-qt(T,35e-5,.002916))/(1+2150*T);n[S]=Math.max(n[S],Math.round(255*z))}}}}y.setAttribute("webbingShade",new Rr(n,1,!0))}function bh(y,t){const s=f=>{const p=y.bones.findIndex(g=>g.name.endsWith(f));if(p<0)throw Error("Missing jacket joint "+f);return p},e=[s("Hips"),s("Spine"),s("Spine1"),s("Spine2")],i=f=>f<1.165?[e[0],e[1],qt(f,.997,1.165)]:f<1.285?[e[1],e[2],qt(f,1.165,1.285)]:[e[2],e[3],qt(f,1.285,1.405)];class n{xyz=[];uv=[];index=[];joints=[];weights=[];compact=[];distant=[];runs=[];cut=fa(this.xyz,this.compact,p=>p<305);seams=[];loft(p,g,x,w,v=!1,b=!1){const k=this.xyz.length/3;if(this===o){const S=b?7:5;for(let T=b?0:1;T<g-1;T+=6)for(let z=0;z<p;z+=S){const R=k+T*(p+1)+z,L=k+Math.min(g-1,T+6)*(p+1)+z;v?this.distant.push(R,R+S,L,L,R+S,L+S):this.distant.push(R,L,R+S,L,L+S,R+S)}}b&&this.runs.push([k,p+1,22,g-4,0]);for(let S=0;S<g;S++)for(let T=0;T<=p;T++){const z=x(S,wh*(T%p)/p),[R,L,M]=w(S,z);this.xyz.push(...z),this.uv.push(T/p,S/(g-1)),this.joints.push(R,L,0,0),this.weights.push(1-M,M,0,0);const A=p+1,P=k+S*A+T;if(T===p&&this.seams.push([P-p,P]),!(S===0||T===0)&&(v?this.index.push(P-1-A,P-A,P-1,P-1,P-A,P):this.index.push(P-1-A,P-1,P-A,P-1,P,P-A),T%2===0&&(!b||S<=3||S%2===1))){const F=b&&S>3,E=P-2,I=E-A*(F?2:1);F?this.cut(v,I,E,I+2,E+2,I+1,E+1,E-A,E+1-A,E+2-A):this.cut(v,I,E,I+2,E+2,I+1,E+1)}}}mesh(){const p=new kt;p.setAttribute("position",new mt(this.xyz,3)),p.setAttribute("uv",new mt(this.uv,2)),p.setAttribute("skinIndex",new wi(this.joints,4)),p.setAttribute("skinWeight",new mt(this.weights,4)),p.setIndex(this.index),p.computeVertexNormals();const g=p.attributes.normal,x=new U,w=x.clone();for(const[v,b]of this.seams){x.fromBufferAttribute(g,v).add(w.fromBufferAttribute(g,b)).normalize();for(const k of[v,b])g.setXYZ(k,x.x,x.y,x.z)}if(this===o){const v=this.seams[1][0];for(let b=v;b<2*v;b++)x.fromBufferAttribute(g,b).lerp(w.fromBufferAttribute(g,b+v),.34).normalize(),g.setXYZ(b,x.x,x.y,x.z);p.userData.seamRuns=this.runs,p.userData.chaseIndex=Uint16Array.from(this.compact),p.userData.sunIndex=Uint16Array.from(this.distant)}return p}}const o=new n,r=new n,a=new n,l=t?.882:.908,c=t?1.044:1,h=(f,p,g=0)=>{const x=Math.exp(-(((f-1.23)/.156)**2)),w=qt(f,1.41,1.56),v=qt(f,1.498,1.584),b=1-qt(f,l,l+.046),k=1-qt(f,l,.99),S=Math.pow(Math.abs(Math.sin(p)),2),z=(Math.sin(f*51+Math.sin(3*p+.5)*2.7)*.007+Math.sin(f*81-3.1*Math.cos(p*2))*.003+Math.sin(p*11-4*f)*.0035)*(.29+.71*x+.54*S)+.004*Math.cos(19*p+f*4)*b,R=Math.max(0,Math.cos(p)),L=Math.pow(R,58),M=g+z*(1-.94*L)+.004*L-.014*b,A=Math.max(0,-Math.cos(p)),P=(.231-.029*x-.111*v+.014*w)*c+M-.012*k,F=(.184-.022*x-.05*w+.008*v)*c+M-(.011+.027*A)*k;return[P*Math.sin(p),f+k*(.009*Math.sin(4*p+.32)+.016*Math.cos(p)),.023+.027*w-F*Math.cos(p)-.021*R*w]},u=[l+.005,l,l+.009,l+.021];for(let f=0;f<32;f++)u.push(l+.033+(1.56-l-.033)*f/31);u.push(1.573,1.578,1.563);const d=(f,p)=>i(p[1]);o.loft(60,u.length,(f,p)=>h(u[f],p,f===0?-.01:f===u.length-1?-.022:0),d),a.loft(36,12,(f,p)=>{const g=f/11,x=.5-.5*Math.cos(p),w=.029*Math.sin(g*Math.PI);return[(.126+w+.015*x)*Math.sin(p),1.492+g*(.072+.06*x)+.008*Math.sin(3*p-g),.041-(.152+w+.015*x)*Math.cos(p)]},d);for(const f of[-1,1]){const p=f<0?"Left":"Right",g=s(p+"Arm"),x=s(p+"ForeArm"),w=s(p+"Hand"),v=(S,T)=>{const z=Math.abs(T[0]);return z<.32?[e[3],g,qt(z,.132,.275)]:z<.56?[g,x,qt(z,.355,.522)]:[x,w,qt(z,.638,.715)]},b=(S,T,z=0)=>{const R=qt(S,.236,.655),L=Math.exp(-(((S-.463)/.088)**2)),M=qt(S,.517,.61),A=qt(S,.608,.665),P=(.38+L+.61*M)*(1-.84*A),F=4*Math.sin(T+.53)*L+f*.48,E=.5-.5*Math.sin(T),I=Math.sin(T*3+f*1.6)*.021+Math.cos(T*2+S*24)*.011,C=(S+I)*119+f*2+Math.sin(2*T+S*26),B=(.0031*Math.sin(S*79+F)+.0014*Math.sin(S*139+Math.cos(T*4)*2)+.0028*Math.cos(T*6+S*25)+.0044*E*Math.sin(C))*P,N=A*.0038*(Math.sin(T*7+f*3)+.61*Math.cos(T*3)),H=c*(.098-.022*R-.019*A)+z+B*(.35-.306*L)+N;return[(S+N*.68)*f,1.478+H*Math.cos(T)-.014*(1-A),.058+H*.985*Math.sin(T)]};o.loft(56,80,(S,T)=>S<3?b(.098+.011*S,T,[-.089,-.048,-.022][S]):b(.131+(S-3)*(.528/76),T),v,f>0,!0);const k=[[.621,.006],[.631,.007],[.643,.006],[.654,.005],[.663,.004],[.667,.001],[.667,-.006],[.659,-.01],[.655,-.014],[.673,-.013],[.686,-.016],[.696,-.022],[.696,-.048],[.691,-.052]];a.loft(28,k.length,(S,T)=>{const[z,R]=k[S];return b(z,T,R+.001*Math.sin(9*T)*qt(S,6,10))},v,f>0),r.loft(32,4,(S,T)=>b(.637+S*.0027+.003*Math.sin(2*T+f),T,.0101),v,f>0)}r.loft(8,u.length-2,(f,p)=>{const g=h(u[f+1],0,.003);return[.0065*Math.sin(p),g[1],g[2]-.003*Math.cos(p)]},d);function m(f){const p=f.clone(),g=p.attributes.position,x=new Uint16Array(g.count*4),w=new Float32Array(g.count*4),v=y.boneInverses[e[3]].clone().invert().multiply(new vt().makeTranslation(0,-9,-13.4)).multiply(new vt().makeRotationY(Math.PI)).scale(new U(98,98,98));p.applyMatrix4(v),p.hasAttribute("_tail")||p.setAttribute("_tail",new yt(new Float32Array(g.count),1));for(let b=0;b<g.count;b++){const k=g.getX(b),S=g.getY(b),T=g.getZ(b),[z,R,L]=i(S);x[b*4]=z,x[b*4+1]=R,w[b*4]=1-L,w[b*4+1]=L;const M=(1-qt(T,-.094,-.025))*qt(S,1.238,1.293)*(1-qt(S,1.409,1.502)),A=Math.max(1-qt(S,1.264,1.39),M);if(!A)continue;const P=Math.atan2(k*.797,.023-T),[F,,E]=h(S,P,.01-.004*M),I=Math.hypot(k,T-.023),C=Math.hypot(F,E-.023),B=Math.max(-.002,Math.min(.018,(.22-.117*M)*(I-C))),N=1+A*((C+B)/Math.max(.001,I)-1);g.setXYZ(b,k*N,S,.023+(T-.023)*N)}return p.setAttribute("skinIndex",new wi(x,4)),p.setAttribute("skinWeight",new mt(w,4)),p.computeVertexNormals(),p.computeBoundingSphere(),p}return{fitHarness:m,Mat_JacketPrimary:o.mesh(),Mat_JacketSecondary:a.mesh(),Mat_JacketAccent:r.mesh()}}const Mh=["ProSkiHelmet","WinterNeckGaiter","GoggleStrap","GoggleFoam","GoggleLens"];function Sh(y,t,s){for(const i of Mh){const o=y.getObjectByName(i).geometry,r=o.attributes.position,a=new Uint16Array(r.count*4),l=new Float32Array(r.count*4),c=t.getObjectByName(i),h=s.getObjectByName(i),u=p=>{const g=c.skeleton.bones.findIndex(x=>x.name.endsWith(p));if(g<0||!h.skeleton.bones[g]?.name.endsWith(p))throw new Error("Unexpected rider skeleton");return g},d=u("Head"),m=u("Neck"),f=u("Spine2");for(let p=0;p<r.count;p++){const g=r.getY(p),x=i==="WinterNeckGaiter"?D.smoothstep(g,1.52,1.605):1,w=i==="WinterNeckGaiter"?1-D.smoothstep(g,1.47,1.545):0;a[p*4]=d,a[p*4+1]=m,a[p*4+2]=f,l[p*4]=x,l[p*4+1]=(1-x)*(1-w),l[p*4+2]=(1-x)*w}o.setAttribute("skinIndex",new yt(a,4)),o.setAttribute("skinWeight",new yt(l,4));for(const p of[c,h])if(p.geometry=o,i!=="ProSkiHelmet"&&i!=="GoggleLens"){const g=new ct({vertexColors:!0,roughness:.82});g.name=i,p.material=g}}for(const i of[t,s]){let n;const o=[],r=[];if(i.traverse(h=>{if(!(h instanceof ks))return;const u=h.material.name;if(u==="Mat_JacketAccent"&&h.parent?.name==="ChunkySnowBoots"){const d=h.material.clone();d.name="BootLacing",h.material=d}else if(u==="Mat_FaceSkin"){const d=y.getObjectByName("AlpineCheek").geometry,m=h.skeleton.bones.findIndex(x=>x.name.endsWith("Head"));if(m<0)throw Error("Missing head joint");const f=d.attributes.position.count,p=new Uint16Array(f*4),g=new Float32Array(f*4);for(let x=0;x<f;x++)p[x*4]=m,g[x*4]=1;d.setAttribute("skinIndex",new wi(p,4)),d.setAttribute("skinWeight",new mt(g,4)),h.geometry=d,h.material=new ct({vertexColors:!0,roughness:.65}),h.material.name="Mat_FaceSkin"}else h.name.includes("EarPad")||u==="Mat_JacketAccent"&&(h.parent?.name==="BaggySnowCargoPants"||h.parent?.name.includes("SnowMitten"))?r.push(h):h.parent?.name==="LooseSnowParka"&&u.startsWith("Mat_Jacket")?(n??=bh(h.skeleton,i===s),h.geometry=n[u],o.push(h)):u==="Mat_SnowPants"&&(h.geometry=rh(h.skeleton,i===s))}),!n)throw Error("Missing rider parka");const a=o[0],l=y.getObjectByName("ShoulderHarness"),c=new ks(n.fitHarness(l.geometry),new ct({vertexColors:!0,roughness:.84}));yh(n.Mat_JacketPrimary,c.geometry),c.name="ShoulderHarness",c.material.name="ShoulderWebbing",c.bind(a.skeleton,a.bindMatrix),a.parent.add(c),r.forEach(h=>h.removeFromParent())}const e=t.getObjectByName("FaceAndGloves");for(const i of e?.children.slice()??[])i.material?.name==="Mat_BootsGloves"&&i.removeFromParent();return t.getObjectByName("ChunkySnowBoots")?.removeFromParent(),s.traverse(i=>{if(!(i instanceof ks)||!i.name.includes("SnowMitten")||i.material.name!=="Mat_BootsGloves")return;i.geometry.computeBoundingBox();const n=i.geometry.boundingBox.max.x<0,r=y.getObjectByName(n?"GloveL":"GloveR").geometry,a=n?"LeftHand":"RightHand",l=i.skeleton.bones.findIndex(f=>f.name.endsWith(a)),c=["Index1","Middle1","Ring1","Pinky1"].map(f=>i.skeleton.bones.findIndex(p=>p.name.endsWith(a+f)));if(l<0)return;const h=r.attributes.position.count,u=r.attributes._digit,d=new Uint16Array(h*4),m=new Float32Array(h*4);for(let f=0;f<h;f++){const p=Math.abs(r.attributes.position.getX(f)),g=r.attributes.position.getZ(f),x=u?u.getX(f)-1:D.clamp(Math.round((g-.014)/.025),0,3),w=c[x]??-1,v=w<0?0:D.smoothstep(p,.746-.001*x,.779-.002*x)*(u?1:D.smoothstep(g,-.002,.011));d[f*4]=l,d[f*4+1]=w<0?l:w,m[f*4]=1-v,m[f*4+1]=v}r.setAttribute("skinIndex",new yt(d,4)),r.setAttribute("skinWeight",new yt(m,4)),i.geometry=r,i.material=new ct({vertexColors:!0,roughness:.68}),i.material.name="WinterMitten"}),y.getObjectByName("pack_main")}function ko(y){const t=y.name.startsWith("GloveGrip");if(y.name==="PackPrimary"||y.name==="Webbing"){y.roughness=y.name==="Webbing"?.67:.57,y.customProgramCacheKey=()=>"woven-pack",y.onBeforeCompile=s=>{Vi(s),s.vertexShader=`varying vec3 vPod;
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
      `)};return}!t&&y.name!=="BootShell"||(y.roughness=t?.78:.41,y.envMapIntensity=t?.25:.53,y.customProgramCacheKey=()=>t?"palm-grain":"boot-cam",y.onBeforeCompile=s=>{Vi(s),s.vertexShader=`varying vec3 vGear;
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
        metalnessFactor+=.62*alloy;`)})}function kn(y){return y==="WinterMitten"?"mitt":y==="Mat_FaceSkin"?"skin":y==="Mat_HelmetShell"?"helmet":y==="ShoulderWebbing"?"webbing":y==="GoggleStrap"?"tape":y.includes("GoggleLens")?"mirror":y==="WinterNeckGaiter"?"knit":y.includes("JacketPrimary")?"shell":y.includes("JacketAccent")||y.includes("JacketSecondary")?"trim":y.includes("SnowPants")?"pants":""}const Tn=`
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
`;function kh(y,t,s,e,i,n,o,r){if(!t)return;if(t!=="mirror"&&Vi(y),t==="mitt"){const c=`varying vec3 vGlove;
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
        roughnessFactor+=.16-.29*hide+.18*aa*grain;`);return}if(t==="skin"||t==="helmet"||t==="tape"||t==="webbing"){t==="webbing"&&(y.uniforms.uTabs=o.tabs,y.uniforms.uLoad=s,y.uniforms.uArmMotion=n,y.uniforms.uBend=e,y.vertexShader=Tn+`attribute float _tail; uniform vec4 uLoad,uArmMotion,uTabs,uBend;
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
        `)),y.uniforms.uFinish={value:As()};const c=`varying vec3 vRestHead;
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
      #endif`));return}if(t==="mirror"){y.uniforms.uWinter={value:to()},y.uniforms.uVisorDEM=_t.uTlHeight,y.uniforms.uVisorBounds=_t.uTlBounds;const c=`varying vec4 vVisor; varying vec2 vMirror;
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
    `:"";r&&Object.assign(y.uniforms,r.uniforms),y.fragmentShader=h+eo+c+y.fragmentShader.replace("#include <opaque_fragment>",`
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
`+y.vertexShader.replace("#include <skinnormal_vertex>",Ts.skinnormal_vertex.replace("objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;",`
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
`+y.fragmentShader;const c=Ts.normal_fragment_maps.replace("vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;",`vec2 shellUv=vNormalMapUv;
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
       mapN.xy-=vec2(dot(tbn[0],shift),dot(tbn[1],shift))*(.88/(1.+.87*dot(shift,shift)));`);t==="shell"&&(y.fragmentShader=y.fragmentShader.replace("#include <normal_fragment_maps>",c)),y.vertexShader=Tn+(t==="shell"?"attribute float webbingShade;":"")+`uniform float uPack; uniform vec4 uParka, uSleeves, uElbowPlane; uniform vec2 uHemOffsets[12], uShin; varying vec3 vDrape;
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
`+y.fragmentShader.replace("#include <normal_fragment_maps>",Ts.normal_fragment_maps.replace("vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;",`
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
      ${l}`)}function Pn(y){const t=new Map,s=new Map,e=y.clone();return pa(y,e,function(i,n){t.set(n,i),s.set(i,n)}),e.traverse(function(i){if(!i.isSkinnedMesh)return;const n=i,o=t.get(i),r=o.skeleton.bones;n.skeleton=o.skeleton.clone(),n.bindMatrix.copy(o.bindMatrix),n.skeleton.bones=r.map(function(a){return s.get(a)}),n.bind(n.skeleton,n.bindMatrix)}),e}function pa(y,t,s){s(y,t);for(let e=0;e<y.children.length;e++)pa(y.children[e],t.children[e],s)}class Rt{constructor(t=120,s=14){this.stiffness=t,this.damping=s}value=0;velocity=0;step(t,s){const e=Math.min(s,.04),i=(t-this.value)*this.stiffness-this.velocity*this.damping;return this.velocity+=i*e,this.value+=this.velocity*e,this.value}impulse(t){this.velocity+=t}reset(t=0){this.value=t,this.velocity=0}}class Th{container=new Mt;visor;trickGroup=new Mi;detail=new mh;contactShadow;skierRig=null;boarderRig=null;style="snowboard";outfitId="crimson_pro";contact={edge:0,left:-.12,right:.12};firstPersonMode=!1;poseLoad={value:new Me};deckSnow=new ih;skiBase=new Sn;boardBase=new Sn;baseNormal=new U;parka={value:new Me};sleeves={value:new Me};boardLeg=new oh;parallel=new nh;boardTransfer=new Rt(114,16);counterReach=new Rt(103,13);elbowFollow=new Rt(121,13);clothLag=[new Rt(84,10),new Rt(96,11)];palmCurl=[new Rt(127,13),new Rt(133,14)];packSway=new Rt(78,8.1);packHeading;packSpeed=0;chatterPhase=0;packLift=new Rt(142,12);packPitch=new Rt(117,11);packTwist=new Rt(77,9);folds=new fh;skirt=new ph;fabricTurn=new Rt(82,8);fabricBumpMap;shellFolds;get fabricRelief(){return this.shellFolds}edgeSpring=new Rt(95,13.5);kneeSpring=new Rt(135,15.5);torsoSpring=new Rt(85,12);spineLoad=new Rt(144,16.2);shoulderLoad=new Rt(91,11.7);armWaveSpring=new Rt(70,9.5);headSpring=new Rt(110,15);tuckSpring=new Rt(90,14);brakeSpring=new Rt(110,14);grabSpring=new Rt(140,15);grindSpring=new Rt(140,14);butterSpring=new Rt(105,13);ollieSpring=new Rt(135,16.5);airSpring=new Rt(120,15);popExtendTimer=0;prevOllieCharge=0;boardGoofyProgress=0;boardRevertDir=1;prevBoardGoofyTarget=!1;skiSwitchProgress=0;skiRevertDir=1;prevSkiSwitchTarget=!1;wasAirborne=!1;stanceInitialized=!1;prevEdgeSign=0;polePlantTimer=0;polePlantSide=1;prevLandingImpact=0;smoothNormal=new U(0,1,0);loader=new oo;tmpEuler=new $n(0,0,0,"XYZ");tmpQuat=new Kt;tmpQuat2=new Kt;tmpQuat3=new Kt;tmpBodyQuatInv=new Kt;tmpInvMat=new vt;tmpInvMeshWorld=new vt;tmpBoneOffset=new vt;identityMat=new vt;tmpHandL=new U;tmpHandR=new U;tmpTipPos=new U;tmpPoleDir=new U;aeroBlend=new Rt(196,28);poleStroke=new Rt(169,26);poleInertia=[new U,new U];poleDownAxis=new U(0,-1,0);upAxis=new U(0,1,0);rightAxis=new U(1,0,0);stanceAxis=new U;thighRay=new U;ankleRay=new U;parentTurn=new Kt;bootCenterLocalL=new U(-3.6726,12.8399,13.2218);bootToeLocalL=new U(-3.6726,29.0699,13.2218);bootCenterLocalR=new U(3.6476,12.8397,13.2218);bootToeLocalR=new U(3.6476,29.0697,13.2218);tmpToeL=new U;tmpToeR=new U;tmpSoleL=new U;tmpSoleR=new U;constructor(){this.container.add(this.trickGroup),this.contactShadow=this.buildContactShadow(),this.container.add(this.contactShadow),this.fabricBumpMap=Ra()}buildContactShadow(){const s=document.createElement("canvas");s.width=64,s.height=64;const e=s.getContext("2d"),i=e.createRadialGradient(64/2,64/2,2,64/2,64/2,64/2);i.addColorStop(0,"rgba(15, 28, 48, 0.31)"),i.addColorStop(.55,"rgba(15, 28, 48, 0.105)"),i.addColorStop(1,"rgba(15, 28, 48, 0.0)"),e.fillStyle=i,e.fillRect(0,0,64,64);const n=new $t(s),o=new Ot(1.14,1.84);o.rotateX(-Math.PI/2);const r=new te({map:n,transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-3}),a=new et(o,r);return a.position.y=.03,a.userData.noAO=!0,a}async load(t){const s=m=>t?(f,p)=>t(m,f,p):void 0,[e,i,n,o,r,a]=await Promise.all([Vt(this.loader,xt("/models/skier_pro.glb?v=24"),155e4,s("skier_pro")),Vt(this.loader,xt("/models/snowboarder_pro.glb?v=24"),145e4,s("snowboarder_pro")),Vt(this.loader,xt("/models/snowboard_pro.glb?v=26"),75e3,s("snowboard_pro")),Vt(this.loader,xt("/models/rider_kit.glb?v=23"),2101716,s("freeride_pack")),new Qi().loadAsync(xt("/textures/shell_folds.jpg")).catch(()=>{}),fetch(xt("/models/rider_lod.bin?v=23")).then(m=>m.ok?m.arrayBuffer():void 0).catch(()=>{})]);r&&(r.wrapS=r.wrapT=Bt,r.anisotropy=2,this.shellFolds=r);const l=Pn(e.scene),c=Pn(i.scene),h=Sh(o.scene,l,c);this.skierRig=this.setupMixamoRig(l,"ski",sh(),null,o.scene.getObjectByName("TourPole"),h.clone(!0),o.scene),this.boarderRig=this.setupMixamoRig(c,"snowboard",null,n.scene.clone(!0),null,h.clone(!0),o.scene);const u=this.boarderRig.sharedSkeleton?.bones??[],d=this.boarderRig.knuckles=[];for(const m of[-1,1]){const f=m<0?"LeftHand":"RightHand",p=u.findIndex(g=>g.name.endsWith(f));for(const[g,x]of["Index1","Middle1","Ring1","Pinky1"].entries()){const w=u.findIndex(v=>v.name.endsWith(f+x));p>=0&&w>=0&&d.push({hand:p,index:w,side:m,digit:g})}}this.trickGroup.add(this.skierRig.root),this.trickGroup.add(this.boarderRig.root),this.detail.prepare(o.scene,this.trickGroup,a),this.applyOutfit(this.outfitId),this.setStyle(this.style),this.setFirstPersonMode(this.firstPersonMode)}setupMixamoRig(t,s,e,i,n,o,r){const a=new Mt,l=new Mt,c=new Mt;c.add(t),l.add(c),a.add(l);const h={},u={},d=[],m=[];t.traverse(A=>{if(A.isMesh){const P=A;P.castShadow=!0,P.receiveShadow=!0,P.frustumCulled=!1,P.material=this.upgradeGarmentMaterial(P.material),d.push(P),P.isSkinnedMesh&&m.push(P)}if(A.isBone){const P=A,F=P.name.replace(/^mixamorig:?/i,"");h[F]=P,u[F]=P.quaternion.clone()}});const f=m[0],p=f?.skeleton,g=Math.max(1,p?p.bones.length:49),x=new Float32Array(g*16);for(let A=0;A<g;A++)this.identityMat.toArray(x,A*16);const w={value:x},v=[];let b;const k=new Map;if(p&&f){let A=Math.ceil(Math.sqrt(g*4)/4)*4;A=Math.max(A,4);for(let P=0;P<4;P++){const F=new Float32Array(A*A*4);F.set(x);const E=new he(F,A,A,fs,Wo);E.needsUpdate=!0,v.push(E)}p.boneMatrices=v[0].image.data,p.boneTexture=v[0],b=new yi({depthPacking:Wi}),this.injectUniformSkinning(b,g,w);for(const P of m){P.skeleton!==p&&P.bind(p,this.identityMat),P.bindMode=Dr,P.bindMatrix.identity(),P.bindMatrixInverse.identity();const F=Array.isArray(P.material)?"":P.material.name,E=kn(F);if(E==="pants"||E==="shell"||E==="trim"||E==="webbing"){let C=k.get(E);C||(C=new yi({depthPacking:Wi,side:Wt}),C.name=F,this.injectUniformSkinning(C,g,w),k.set(E,C)),P.customDepthMaterial=C}else P.customDepthMaterial=b;const I=Array.isArray(P.material)?P.material:[P.material];for(const C of I)this.injectUniformSkinning(C,g,w)}}const S=h.Hips?h.Hips.position.clone():new U(0,0,106);c.updateMatrixWorld(!0);const T=new Kt;c.getWorldQuaternion(T).invert();const z=new Kt,R=new Kt;h.LeftFoot&&h.LeftFoot.getWorldQuaternion(z).premultiply(T),h.RightFoot&&h.RightFoot.getWorldQuaternion(R).premultiply(T);let L;h.Spine2&&(o.scale.setScalar(98),o.position.set(0,-9,-10.6),o.rotation.set(0,Math.PI,0),o.traverse(A=>{if(A.isMesh){const P=A;P.castShadow=!0,P.receiveShadow=!0,Array.isArray(P.material)?P.material=P.material.map(F=>F.clone()):P.material&&(P.material=P.material.clone(),ko(P.material))}}),h.Spine2.add(o),L=o);const M={root:a,stanceGroup:l,bodyYawGroup:c,bodyMeshes:d,sharedSkeleton:p,anchorSkinnedMesh:f,boneUniformData:x,boneUniformRef:w,boneTexRing:v,boneTexRingIdx:0,syncedThisStep:!1,depthMaterial:b,garmentDepth:k,packNode:L,bones:h,restQuats:u,restHipsPos:S,restFootBodyQuatL:z,restFootBodyQuatR:R};if(p&&(M.bends=new dh(p,m),p.update=()=>{if(M.syncedThisStep){M.syncedThisStep=!1;return}this.syncRigSkinning(M)}),s==="ski"&&e){for(const A of["ski_L","ski_R"]){const P=r.getObjectByName("HardShell").clone();A==="ski_R"&&(P.scale.x=-1),e.getObjectByName(A).add(P)}if(e.traverse(A=>{if(A.isMesh){const P=A;P.castShadow=!0,P.receiveShadow=!0,P.material=P.material.clone(),P.material.name==="SkiCarbon"?(this.skiBase.add(P),bn(P.material,P.parent?.name==="ski_L"?-1:1,this.deckSnow)):ko(P.material)}}),l.add(e),M.skisGroup=e,M.skiL=e.getObjectByName("ski_L")??void 0,M.skiR=e.getObjectByName("ski_R")??void 0,n&&h.LeftHand&&h.RightHand){const A=E=>{const I=n.clone(!0);return I.add(r.getObjectByName(E).clone()),I.traverse(C=>{if(C.isMesh){const B=C;B.castShadow=!0,B.material=B.material.clone(),ko(B.material)}}),I},P=A("GripLeft");l.add(P),M.poleL=P;const F=A("GripRight");l.add(F),M.poleR=F,M.leftRelease=P.getObjectByName("GripLeft").morphTargetInfluences,M.rightRelease=F.getObjectByName("GripRight").morphTargetInfluences}}else s==="snowboard"&&i&&(c.rotation.y=-Math.PI*.5,i.traverse(A=>{if(A.isMesh){const P=A;if(P.castShadow=!0,P.receiveShadow=!0,P.material=P.material.clone(),P.material.name==="BoardCarbon"&&(P.geometry=da(!0),this.boardBase.add(P),bn(P.material,1,this.deckSnow)),P.material.name==="BoardWhite"&&(P.visible=!1),P.material.name==="BoardRed"){const F=P.geometry.clone(),E=F.index,I=F.attributes.position,C=[];for(let B=0;B<E.count;B+=3){const N=E.getX(B),H=E.getX(B+1),V=E.getX(B+2);Math.max(I.getY(N),I.getY(H),I.getY(V))>.021&&C.push(N,H,V)}F.setIndex(C),P.geometry=F}}}),l.add(i),M.boardGroup=i);return a.updateMatrixWorld(!0),this.syncRigSkinning(M),M}injectUniformSkinning(t,s,e){const i=kn(t.name),n=t.customProgramCacheKey?.bind(t);t.customProgramCacheKey=()=>`${n?n():""}_rigLocalSkin_${s}_${i}`,t.onBeforeCompile=o=>{kh(o,i,this.parka,this.poseLoad,this.skirt.offsets,this.sleeves,this.folds,this.visor),o.uniforms.uBoneMats=e,o.vertexShader=o.vertexShader.replace("#include <skinning_pars_vertex>",`#ifdef USE_SKINNING
          const mat4 bindMatrix = mat4( 1.0 );
          const mat4 bindMatrixInverse = mat4( 1.0 );
          uniform mat4 uBoneMats[ ${s} ];
          mat4 getBoneMatrix( const in float i ) {
            int idx = clamp( int( i ), 0, ${s-1} );
            return uBoneMats[ idx ];
          }
        #endif`)}}syncRigSkinning(t){const s=t.sharedSkeleton,e=t.anchorSkinnedMesh;if(!s||!e)return;this.tmpInvMeshWorld.copy(e.matrixWorld).invert();const i=s.bones,n=s.boneInverses,o=t.boneUniformData;for(let r=0,a=i.length;r<a;r++){const l=i[r]?i[r].matrixWorld:this.identityMat;this.tmpBoneOffset.copy(this.tmpInvMeshWorld).multiply(l).multiply(n[r]),this.tmpBoneOffset.toArray(o,r*16)}if(t.knuckles)for(const{hand:r,index:a,side:l,digit:c}of t.knuckles){const h=this.palmCurl[l<0?0:1].value,u=l*(.72-.086*c-h*(1.19-.037*c)),d=l*(.76-.002*c),m=1.467,f=Math.cos(u),p=Math.sin(u);this.tmpBasis.makeRotationZ(u),this.tmpBasis.setPosition(d*(1-f)+m*p,m*(1-f)-d*p,0),this.tmpBoneOffset.fromArray(o,r*16).multiply(this.tmpBasis).toArray(o,a*16)}if(t.bends?.update(o,this.folds.elbowPlane.value,this.folds.kneePlane.value),t.boneTexRing.length>0){t.boneTexRingIdx=(t.boneTexRingIdx+1)%t.boneTexRing.length;const r=t.boneTexRing[t.boneTexRingIdx];r.image.data.set(o),r.needsUpdate=!0,s.boneMatrices=r.image.data,s.boneTexture=r}}dispose(){this.fabricBumpMap.dispose(),this.shellFolds?.dispose(),this.visor?.dispose();const t=this.contactShadow.material;t.map?.dispose(),t.dispose(),this.contactShadow.geometry.dispose();for(const s of[this.skierRig,this.boarderRig])if(s){s.depthMaterial?.dispose();for(const e of s.garmentDepth.values())e.dispose();for(const e of s.boneTexRing)e.dispose()}}upgradeGarmentMaterial(t){const s=t,e=s.name||"";if(s.vertexColors)return s;if(e.includes("Mat_GoggleLens"))return Eo(new ve({name:e,color:16747546,metalness:.94,roughness:.04,clearcoat:1,clearcoatRoughness:.03,iridescence:0,iridescenceIOR:1.45,envMapIntensity:.68}),.68);if(e.includes("Mat_HelmetShell"))return Eo(new ve({name:e,color:1316639,vertexColors:!0,metalness:.14,roughness:.24,clearcoat:.72,clearcoatRoughness:.14,envMapIntensity:.85}),.85);if(e.includes("Mat_FaceSkin"))return new ve({name:e,color:14856080,roughness:.62,metalness:0,clearcoat:.04,sheen:.18,sheenRoughness:.78,sheenColor:new wt(16768976),envMapIntensity:.28});const i=e.includes("Jacket")||e.includes("SnowPants"),n=e.includes("Mat_SnowPants"),o=e.includes("Mat_Jacket")||n,r=e==="Mat_JacketPrimary"&&this.shellFolds,a=r||n&&this.shellFolds||!o&&s.normalMap||null,l=!!a;return new ve({name:e,side:i?Wt:Kn,color:s.color?s.color.clone():new wt(16777215),map:o?null:s.map||null,normalMap:a,normalScale:new Dt().setScalar(r?.94:n?.54:1.25),bumpMap:!l&&i?this.fabricBumpMap:null,bumpScale:!l&&i?.009:0,roughness:i?.68:.54,metalness:i?0:.02,clearcoat:i?0:.12,clearcoatRoughness:.58,sheen:i?.09:.08,sheenRoughness:.78,sheenColor:new wt(14412542),envMapIntensity:i?.32:.45})}applyOutfit(t){this.outfitId=t;const s=Ko(t);this.folds.pack.value=s.hasPack?1:0;for(const e of[this.skierRig,this.boarderRig])if(e){for(const i of e.bodyMeshes){const n=i;if(!n.isMesh||!n.material)continue;const o=n.material,r=o.name||"";r==="ShoulderWebbing"?(n.visible=s.hasPack&&!this.firstPersonMode,o.color.setHex(s.packSecondary).lerp(new wt(16777215),.8)):r.includes("Mat_JacketPrimary")?(o.color.setHex(s.jacketPrimary),o.roughness=.56+s.jacketRoughness*.41-s.jacketClearcoat*.09):r.includes("Mat_JacketSecondary")?(o.color.setHex(s.jacketSecondary),o.roughness=Math.max(.72,s.jacketRoughness)-s.jacketClearcoat*.04):r==="BootLacing"?(o.color.setHex(s.jacketAccent),o.roughness=.66):r.includes("Mat_JacketAccent")?(o.color.setHex(s.jacketAccent),o.roughness=.36):r.includes("Mat_SnowPants")?(o.color.setHex(s.snowPants),o.roughness=s.pantsRoughness):r.includes("Mat_BootsGloves")?(o.color.setHex(s.bootsGloves),o.roughness=.44):r.includes("Mat_HelmetShell")?(o.color.setHex(s.helmetShell),o.roughness=Math.max(.417,s.helmetRoughness),o.clearcoat=s.helmetClearcoat*.39):r.includes("Mat_GoggleLens")&&(o.color.setHex(s.goggleLens),o.emissive.setHex(s.goggleEmissive),o.emissiveIntensity=.045)}e.packNode&&(e.packNode.visible=s.hasPack&&!this.firstPersonMode,e.packNode.traverse(i=>{const n=i;if(!n.isMesh||!n.material)return;const o=Array.isArray(n.material)?n.material:[n.material];for(const r of o){const a=r,l=a.name||"";l.includes("PackPrimary")?a.color.setHex(s.packPrimary):l.includes("PackSecondary")?a.color.setHex(s.packSecondary):l.includes("Webbing")?a.color.setHex(s.packSecondary).lerp(new wt(16777215),.8):l.includes("PackAccent")&&(a.color.setHex(s.packAccent),a.emissive.setHex(s.packAccent),a.emissiveIntensity=.16,a.roughness=.28)}})),e.root.traverse(i=>{const n=i;if(!n.isMesh||!n.material)return;const o=n.material,r=o.name||"";r.includes("SkiSignalRed")||r.includes("BoardRed")||r.includes("PoleAccent")?o.color.setHex(s.gearAccent):r.includes("SkiCarbon")||r.includes("BoardCarbon")?(o.color.setHex(s.gearBase),o.userData.ink?.[0].setHex(s.gearAccent),o.userData.ink?.[1].setHex(s.gearSecondary)):(r.includes("SkiWhite")||r.includes("BoardWhite"))&&o.color.setHex(s.gearSecondary)})}}setStyle(t){this.style=t,this.skierRig&&(this.skierRig.root.visible=t==="ski"),this.boarderRig&&(this.boarderRig.root.visible=t==="snowboard"),this.setFirstPersonMode(this.firstPersonMode)}get exposureRig(){return this.container.visible?this.style==="ski"?this.skierRig:this.boarderRig:null}setVisible(t){this.container.visible=t}setFirstPersonMode(t){this.firstPersonMode=t;const s=Ko(this.outfitId);for(const e of[this.skierRig,this.boarderRig])if(e){for(const i of e.bodyMeshes)i.visible=!t&&(i.name!=="ShoulderHarness"||s.hasPack);e.packNode&&(e.packNode.visible=!t&&s.hasPack)}}getHeadWorldPosition(t=new U){const s=this.style==="ski"?this.skierRig:this.boarderRig;return s?.bones.Head?(s.bones.Head.getWorldPosition(t),t.y+=.16,t):(t.copy(this.container.position),t.y+=1.55,t)}tmpFwd=new U;tmpRight=new U;tmpSlopeFwd=new U;tmpSlopeFwdNeg=new U;tmpBasis=new vt;rotateBone(t,s,e,i,n){const o=t.bones[s],r=t.restQuats[s];!o||!r||(this.tmpEuler.set(e,i,n,"XYZ"),this.tmpQuat.setFromEuler(this.tmpEuler),o.quaternion.copy(r).multiply(this.tmpQuat))}lockFootFlatInBody(t,s,e,i=0){const n=s?t.bones.LeftFoot:t.bones.RightFoot,o=s?t.bones.LeftLeg:t.bones.RightLeg,r=s?t.restFootBodyQuatL:t.restFootBodyQuatR;!n||!o||(t.bodyYawGroup.getWorldQuaternion(this.tmpBodyQuatInv).invert(),o.getWorldQuaternion(this.tmpQuat).premultiply(this.tmpBodyQuatInv),this.tmpQuat2.setFromAxisAngle(this.upAxis,e),Math.abs(i)>1e-4&&(this.tmpQuat3.setFromAxisAngle(this.rightAxis,i),this.tmpQuat2.multiply(this.tmpQuat3)),this.tmpQuat2.multiply(r),n.quaternion.copy(this.tmpQuat).invert().multiply(this.tmpQuat2))}smootherstep(t){const s=D.clamp(t,0,1);return s*s*s*(s*(s*6-15)+10)}measureBootSolesInStance(t){const s=t.bones.LeftFoot,e=t.bones.RightFoot;return!s||!e?!1:(t.stanceGroup.updateWorldMatrix(!0,!1),s.updateWorldMatrix(!0,!1),e.updateWorldMatrix(!0,!1),this.tmpInvMat.copy(t.stanceGroup.matrixWorld).invert(),this.tmpSoleL.copy(this.bootCenterLocalL).applyMatrix4(s.matrixWorld).applyMatrix4(this.tmpInvMat),this.tmpToeL.copy(this.bootToeLocalL).applyMatrix4(s.matrixWorld).applyMatrix4(this.tmpInvMat),this.tmpSoleR.copy(this.bootCenterLocalR).applyMatrix4(e.matrixWorld).applyMatrix4(this.tmpInvMat),this.tmpToeR.copy(this.bootToeLocalR).applyMatrix4(e.matrixWorld).applyMatrix4(this.tmpInvMat),!0)}fitStance(t,s,e){this.fitLimb(t.bones[s+"UpLeg"],t.bones[s+"Foot"],e)}fitLimb(t,s,e){if(!t?.parent||!s)return;const i=this.thighRay,n=this.ankleRay,o=this.stanceAxis;i.setFromMatrixPosition(s.matrixWorld).sub(n.setFromMatrixPosition(t.matrixWorld));const r=i.length(),a=i.dot(o),l=D.clamp(a+e,-.89*r,.89*r);if(n.copy(i).addScaledVector(o,-a),n.lengthSq()<1e-6)return;n.setLength(Math.sqrt(Math.max(0,r*r-l*l))).addScaledVector(o,l);const c=t.parent.getWorldQuaternion(this.parentTurn).invert();i.applyQuaternion(c).normalize(),n.applyQuaternion(c).normalize(),t.quaternion.premultiply(this.tmpQuat.setFromUnitVectors(i,n))}gripClearance(t,s,e,i){const n=t.bones[s+"Arm"],o=t.bones[s+"Hand"],r=t.bones[s+"UpLeg"],a=t.bones[s+"Leg"],l=this.tmpTipPos,c=e*l.setFromMatrixPosition(r.matrixWorld).applyMatrix4(this.tmpInvMat).x,h=e*l.setFromMatrixPosition(a.matrixWorld).applyMatrix4(this.tmpInvMat).x,u=e*l.setFromMatrixPosition(n.matrixWorld).applyMatrix4(this.tmpInvMat).x,m=Math.max(c+.191,h+.164,u+.021)-e*i.x;if(m>-.02){const f=m>.02?m:(m+.02)**2/.08;this.fitLimb(n,o,f*e),o.getWorldPosition(i).applyMatrix4(this.tmpInvMat)}return Math.max(c+.16,h+.157)}elbowPoint=new U;foreDirection=new U;palmDirection=new U;shaftFrame=new Kt;elbowFrame=new vt;fitGrip(t,s,e,i,n){const o=t.bones[s+"ForeArm"],r=t.bones[s+"Hand"],a=this.elbowPoint.setFromMatrixPosition(o.matrixWorld).applyMatrix4(this.tmpInvMat),l=this.foreDirection.subVectors(i,a).normalize(),c=e.quaternion.setFromUnitVectors(this.poleDownAxis,n),h=this.palmDirection.copy(l).applyQuaternion(this.shaftFrame.copy(c).invert()),u=D.clamp(Math.atan2(-h.x,Math.max(.12,-h.z)),-.53,.53);c.multiply(this.shaftFrame.setFromAxisAngle(this.upAxis,u));const d=h.set(0,0,-1).applyQuaternion(c),m=l.angleTo(d);if(m>.28){const f=this.tmpQuat.setFromUnitVectors(l,d);f.slerp(this.tmpQuat2.identity(),.28/m);const p=this.elbowFrame.multiplyMatrices(this.tmpInvMat,o.parent.matrixWorld);p.extractRotation(p);const g=this.parentTurn.setFromRotationMatrix(p);o.quaternion.premultiply(f.multiply(g).premultiply(g.invert())),r.getWorldPosition(i).applyMatrix4(this.tmpInvMat)}e.position.copy(i).addScaledVector(d,.052)}update(t){const s=Math.min(t.dt,.045),e=this.edgeSpring.step(t.edgeAngle,s),i=this.edgeSpring.velocity,n=this.tuckSpring.step(t.tucking?1:0,s),o=this.brakeSpring.step(t.braking,s),r=this.airSpring.step(t.airborne?1:0,s),a=this.grabSpring.step(t.grabbing?1:0,s),l=this.grindSpring.step(t.grinding?1:0,s),c=this.butterSpring.step(t.buttering,s),h=this.ollieSpring.step(t.ollieCharge,s);this.prevOllieCharge>.08&&t.airborne&&!this.wasAirborne&&(this.popExtendTimer=.24,this.kneeSpring.impulse(-4.5),this.armWaveSpring.impulse(3.2)),this.prevOllieCharge=t.ollieCharge,this.popExtendTimer=Math.max(0,this.popExtendTimer-s);const u=Math.sin(D.clamp(this.popExtendTimer/.24,0,1)*Math.PI);t.landingImpact>this.prevLandingImpact+.12&&(this.kneeSpring.impulse(t.landingImpact*5.2),this.armWaveSpring.impulse((Math.random()>.5?1:-1)*t.landingImpact*3.8)),this.prevLandingImpact=t.landingImpact;const d=Math.abs(i)*.14,m=.165+.074*Math.abs(e)+.08*n,f=d*m/Math.sqrt(m*m+d*d)*(1-r),p=.24+n*.3*(1-h*.85*(1-r))+Math.abs(e)*(t.technique==="carve"?.3:.2)+o*.26-f-u*.45,g=!t.airborne&&!t.grinding&&!t.wipedOut;this.deckSnow.step(s,g,t.speedMs,e,i,Math.max(0,o),t.landingImpact);const x=g?vh(t.slopeChangeRate,p):0,w=D.clamp(this.kneeSpring.step(p+x,s),.02,1.38),v=(1-r)*(1-h)*(1-c)*(1-l)*(1-a),b=this.spineLoad.step(v*D.clamp(.54*(w-.24)+.23*x+.052*this.kneeSpring.velocity,-.21,.36),s);this.shoulderLoad.step(b,s);const k=this.torsoSpring.step(e*.38+o*.32,s),S=this.armWaveSpring.step(-i*.25+(l>.3?Math.sin(t.elapsed*7.5)*.75:0),s),T=D.smoothstep(t.speedMs,1.3,9)*(1-r)*(1-a)*(1-h)*(1-l)*(1-c)*(1-.9*n),z=(t.trafficYaw??0)*T,R=this.headSpring.step(D.clamp(-t.steerInput*.32-e*.22+z,-.73,.73),s),L=t.elapsed,M=.64*Math.sin(L*2.97+.64*Math.sin(L*1.67))+.36*Math.sin(L*5.46+.91),A=D.clamp(this.kneeSpring.velocity*.38,-1,1),P=this.counterReach.step(T*D.clamp(.47*M+.42*z-.41*i+.31*A+.29*(b-this.shoulderLoad.value),-1,1),s);this.elbowFollow.step(T*(P+.28*A),s);const F=Math.abs(e)>.24?Math.sign(e):0;F!==0&&F!==this.prevEdgeSign&&!t.airborne&&(this.polePlantTimer=.48,this.polePlantSide=F,this.prevEdgeSign=F,this.armWaveSpring.impulse(F*2.4)),this.polePlantTimer=Math.max(0,this.polePlantTimer-s);const E=t.ground&&!t.airborne&&!t.wipedOut&&!t.grinding;if(E&&t.ground){const{x:K,z:$}=this.container.position;xh(t.ground,K,$,t.headingRad,this.baseNormal),this.smoothNormal.copy(this.baseNormal)}else this.smoothNormal.lerp(t.slopeNormal,Math.min(1,s*11)).normalize();this.tmpFwd.set(-Math.sin(t.headingRad),0,-Math.cos(t.headingRad)),this.tmpRight.crossVectors(this.tmpFwd,this.smoothNormal).normalize(),this.tmpSlopeFwd.crossVectors(this.smoothNormal,this.tmpRight).normalize(),this.tmpSlopeFwdNeg.copy(this.tmpSlopeFwd).negate(),this.tmpBasis.makeBasis(this.tmpRight,this.smoothNormal,this.tmpSlopeFwdNeg),this.container.quaternion.setFromRotationMatrix(this.tmpBasis);const I=Math.max(0,1-t.airHeight/5.5)*(t.grinding?.25:1);this.contactShadow.material.opacity=I,this.contactShadow.position.y=Math.max(-t.airHeight+.04,-5),this.contactShadow.scale.setScalar(1+t.airHeight*.14);const C=D.clamp(t.speedMs/24,0,1.25),B=D.clamp(t.powderDepth??0,0,1),N=Math.sin(t.elapsed*2.4)*.035;this.chatterPhase=(this.chatterPhase+s*(9.5+C*8))%(Math.PI*2);const H=(Math.sin(this.chatterPhase)*.8+Math.sin(t.elapsed*16.3)*.45)*C*(1-.82*B),V=Math.sin(t.elapsed*3.6)*.32*B*Math.min(1,C+.25),O=(H+V)*(1-r)*(1-l);if(this.style==="ski"&&this.skierRig?this.animateSkier(this.skierRig,t,{edge:e,edgeVel:i,kneeFlex:w,torsoTwist:k,armMomentum:S,headLook:R,tuck:n,brake:o,air:r,grab:a,grind:l,butter:c,ollie:h,popExtend:u,breathe:N,snowChatter:O,speedFactor:C}):this.style==="snowboard"&&this.boarderRig&&this.animateSnowboarder(this.boarderRig,t,{edge:e,edgeVel:i,kneeFlex:w,torsoTwist:k,armMomentum:S,headLook:R,tuck:n,brake:o,air:r,grab:a,grind:l,butter:c,ollie:h,popExtend:u,breathe:N,snowChatter:O,speedFactor:C}),E&&t.ground){const $=(this.style==="ski"?this.skiBase:this.boardBase).clearance(t.ground);if(Number.isFinite($)){const Y=t.buttering>.01||this.trickGroup.position.y>.05?0:.025;let tt=D.clamp(.002-$,-Y,.28);if(B>.01&&t.buttering<.05){const st=D.smoothstep(t.speedMs,3,19),it=B*(this.style==="snowboard"?D.lerp(.18,.095,st):D.lerp(.21,.115,st)),at=Math.sin(t.elapsed*3.2+this.container.position.x*.28)*.022*B;tt-=it+at;const nt=B*(.068+.055*st)*(1-r);this.container.rotateX(nt)}this.container.position.y+=tt,this.contactShadow.position.y-=tt}}const _=this.style==="ski"?this.skierRig:this.boarderRig;if(_){const{bones:K,restQuats:$}=_;this.poseLoad.value.set(w,this.style==="snowboard"?1:0,K.LeftForeArm?.quaternion.angleTo($.LeftForeArm)??0,K.RightForeArm?.quaternion.angleTo($.RightForeArm)??0)}const Z=this.fabricTurn.step(D.clamp(i*.72+e*.52,-1.84,1.84),s),{z:X,w:J}=this.poseLoad.value,Q=this.clothLag[0],q=this.clothLag[1];this.sleeves.value.set(Q.step(X-.13*Z+.044*this.kneeSpring.velocity,s),q.step(J+.16*Z+.041*this.kneeSpring.velocity,s),D.clamp(Q.velocity*.19,-1,1),D.clamp(q.velocity*.19,-1,1));const G=_?.bones.LeftLeg?.quaternion.angleTo(_.restQuats.LeftLeg)??w,W=_?.bones.RightLeg?.quaternion.angleTo(_.restQuats.RightLeg)??w;this.folds.step(s,Q.value,q.value,G,C,Z,t.landingImpact,W,_?.bends?.strain),this.skirt.step(s,C,e,k,this.kneeSpring.velocity,t.landingImpact,this.style==="snowboard"),this.parka.value.set(t.elapsed,Math.min(1,C),Z,t.landingImpact),this.contact.edge=e;const j=_?.packNode;if(j){const K=t.headingRad-(this.packHeading??t.headingRad),$=s>.001&&this.packHeading!==void 0&&Math.abs(t.speedMs-this.packSpeed)<3,Y=$?D.clamp(Math.sin(K)*t.speedMs/(9.81*s),-1,1):0,tt=$?D.clamp((t.speedMs-this.packSpeed)/(9.81*s),-1,1):0;this.packHeading=t.headingRad,this.packSpeed=t.speedMs;const st=_.bodyYawGroup.rotation.y,it=Y*Math.cos(st)-tt*Math.sin(st),at=tt*Math.cos(st)+Y*Math.sin(st),nt=this.packSway.step(D.clamp(-i*.072-e*.061+.038*O+.104*P+.084*it,-.156,.156),s),ot=D.clamp(this.kneeSpring.velocity*.46+t.landingImpact,-1,1),rt=D.clamp(t.slopeChangeRate*.24,-.84,.84)*(1-r),ut=this.packLift.step(3.83*ot+O*3.32+2.04*rt+.7*Math.abs(it)+7.8*(b-this.shoulderLoad.value),s),lt=this.packTwist.step(.168*(P-S)-.076*i-.094*it,s),ft=this.packPitch.step(.086*ot+.038*n+.054*rt+.023*Math.abs(i)+.074*at,s);j.rotation.z=D.clamp(nt,-.157,.157),j.rotation.y=Math.PI+D.clamp(lt,-.13,.13),j.rotation.x=D.clamp(ft-.068,-.147,.074),j.position.x=-Math.sin(j.rotation.z)*16.4+1.1*Math.sin(lt),j.position.y=-9+D.clamp(ut,-3.6,3.6),j.position.z=-10.6-Math.abs(nt)*5-Math.max(0,ft)*3-.44*Math.abs(ut)}this.wasAirborne=t.airborne,this.stanceInitialized=!0,this.container.updateMatrixWorld(!0),_&&(this.syncRigSkinning(_),_.syncedThisStep=!0)}animateSkier(t,s,e){const i=s.technique==="carve"?1.12:.88,n=s.grabVariant,o=e.ollie*(1-e.air),r=(1-D.smoothstep(s.speedMs,2.5,9.5))*(1-e.tuck)*(1-e.brake)*(1-e.air)*(1-o),a=this.aeroBlend.step(D.smoothstep(s.speedMs,10.5,17.5),s.dt),l=e.tuck*a*(1-e.air),c=e.brake*(1-D.smoothstep(s.speedMs,5.5,11.5))*(1-e.air),h=e.brake*D.smoothstep(s.speedMs,6.5,13)*(1-e.air),u=D.clamp(-e.edge*(.4+e.speedFactor*.24)*i,-.74,.74),d=h*1.05*(e.edge>=0?1:-1),m=e.grind*1.05,f=s.butterVariant??0,p=s.butterProgress??0,g=s.butterDir??1,x=e.butter*(1-e.air),w=f===0,v=f===1,b=f===2,k=f===3,S=k&&p>.3&&p<.82?Math.sin((p-.3)/.52*Math.PI):0,T=k&&p>.04&&p<.34?Math.sin((p-.04)/.3*Math.PI):0,z=w?x*.42:v?-x*.45:b?-x*.16:k?p<.3?x*.22:-S*.14:0,R=b?-g*x*.2:w?-g*x*.1:0,L=S*.4,M=Math.abs(Math.sin(z))*.66,A=u*(1-e.air*.72)*(1-e.grind)*(1-x*.65),P=Math.abs(s.airFlipPitch)>.25?.14:0,F=e.grab*(n===2?-.44:n===3?.18:.38),E=e.grab*e.air*(n===2?.3:n===1?-.18:.14);if(s.wipedOut){const ns=s.wipeoutTime;let we=1;ns<.3?we=D.smoothstep(ns,0,.3):ns>.85&&(we=1-D.smoothstep(ns,.85,1.25));const Ds=e.edge>=0?1:-1;this.trickGroup.position.set(0,.22*we,0),this.trickGroup.rotation.order="YXZ",this.trickGroup.rotation.set(-.32*we,Ds*.65*we,Ds*1.38*we)}else this.trickGroup.rotation.order="YXZ",this.trickGroup.rotation.set(s.airFlipPitch+z+e.air*.12,d+m+s.airSpinYaw+s.butterSpinYaw+F,A+E+R);const I=!!s.ridingSwitch,C=this.wasAirborne&&!s.airborne&&I!==this.prevSkiSwitchTarget;!this.stanceInitialized||C?this.skiSwitchProgress=I?1:0:I!==this.prevSkiSwitchTarget&&(this.skiRevertDir=Math.abs(e.edge)>.12?Math.sign(e.edge):this.skiRevertDir*-1,this.kneeSpring.impulse(2.1),this.armWaveSpring.impulse(this.skiRevertDir*2.2)),this.prevSkiSwitchTarget=I;const B=s.dt/.78;I?this.skiSwitchProgress=Math.min(1,this.skiSwitchProgress+B):this.skiSwitchProgress=Math.max(0,this.skiSwitchProgress-B);const N=this.smootherstep(this.skiSwitchProgress),H=Math.sin(N*Math.PI),V=I?this.skiRevertDir:-this.skiRevertDir;t.stanceGroup.rotation.y=N*Math.PI*this.skiRevertDir,t.bodyYawGroup.rotation.y=0;const O=s.tucking&&!s.airborne&&N<.15&&o<.15,_=this.poleStroke.step(O?1-D.smoothstep(s.speedMs,10.5,17.5):0,s.dt),Z=s.elapsed*1.55%1,X=_*Math.sin(Z*Math.PI*2),J=1-o*.88,Q=e.tuck*J,q=l*J,G=Math.abs(s.airFlipPitch)>.3?.55:0,W=H*.16,j=.54-r*.22+e.kneeFlex*.82+q*.109+c*.18-W-e.popExtend*.84+e.air*(.3+e.grab*(n===3?.52:.82)+G)*(1-e.popExtend*.75),K=e.edge*.46*(1-e.air)*(1-H*.7)*(1-o*.55),$=(e.edge*.16+e.butter*.12)*(1-e.air)*(1-H*.7)*(1-o*.5),Y=e.grab*(n===3?.28:0),tt=.12-r*.06+Q*.048+q*.074+o*.12-e.popExtend*.14,st=o*.82,it=o*.91,at=b&&g<0?x:0,nt=b&&g>0?x:0,ot=v?x*.24*g:0,rt=S*.44,ut=D.clamp(j*.64+st-K*.48-$-Y*.5+at*.56+ot+rt*.7,.06,1.62),lt=D.clamp(j*1.18+it-K*.72-Y*.8+at*.74+ot*.8+rt,.1,2.28),ft=D.clamp(j*.64+st+K*.48+$+Y*.35+nt*.56-ot+rt*.7,.06,1.62),dt=D.clamp(j*1.18+it+K*.72+Y*.55+nt*.74-ot*.8+rt,.1,2.28);t.bones.Hips&&t.bones.Hips.position.set(t.restHipsPos.x,t.restHipsPos.y,t.restHipsPos.z+e.snowChatter),t.bodyYawGroup.position.set(0,0,0);const pt=Math.sin(s.elapsed*.85)*.22*r,Pt=w?x*.28:v?-x*.18:0,bt=g*x*(p<.14?-.24:.42),gt=.15-r*.08+Q*.046+q*.092-o*.06-e.popExtend*.18+e.grab*(n===2?.22:.38)+Math.max(0,X)*.052+Pt+G*.25,St=gt+o*.02+e.breathe+.36*this.spineLoad.value,Xt=gt*.88-o*.05,Jt=gt*.68-o*.06-e.breathe+.27*this.shoulderLoad.value,ue=-d*.65,se=H*.3*V+bt,oe=1-2*N;this.rotateBone(t,"Hips",tt,-e.torsoTwist*.55+ue*.35,-e.edge*.08*oe),this.rotateBone(t,"Spine",St,e.torsoTwist*.58+ue*.45+se,u*.48*oe),this.rotateBone(t,"Spine1",Xt,e.torsoTwist*.46+ue*.3+se*.75,u*.36*oe),this.rotateBone(t,"Spine2",Jt,e.torsoTwist*.25+se*.5,u*.22*oe);const xe=Math.max(0,tt+St+Xt+Jt),Re=N*(this.skiRevertDir>=0?1.12:-1.12);this.rotateBone(t,"Head",D.clamp(-(.14+xe*.68),-1.15,.25),e.headLook*(1-N*.4)+pt-d*.45+Re,u*.38*oe),this.rotateBone(t,"LeftShoulder",0,0,e.edge*.12+e.armMomentum*.08),this.rotateBone(t,"RightShoulder",0,0,e.edge*.12+e.armMomentum*.08);const ne=1-D.smoothstep(Math.max(e.air,e.butter,e.grab,e.grind,e.popExtend),.02,.6),Yt=(ns,we)=>{const Ds=.37+.104*D.smoothstep(we,.47,1.53)+.07*o,ti=tt+we-ns+.043-Ds;return ns+ne*Math.max(0,ti)*.94},ae=.125+c*.124+o*.043,je=c*.139;this.rotateBone(t,"LeftUpLeg",-Yt(ut,lt),.02-c*.1,-ae),this.rotateBone(t,"LeftLeg",lt,0,ae*.82),this.rotateBone(t,"RightUpLeg",-Yt(ft,dt),-.02+c*.1,ae),this.rotateBone(t,"RightLeg",dt,0,-ae*.82);const De=at*.28+S*.2*g,Ve=-nt*.28-S*.2*g;t.bodyYawGroup.updateMatrixWorld(!0),this.lockFootFlatInBody(t,!0,-je+De,at*.14),this.lockFootFlatInBody(t,!1,je+Ve,nt*.14);const Cs=Math.sin(this.polePlantTimer/.48*Math.PI)*.72,ms=this.polePlantSide<0?Cs:0,Rs=this.polePlantSide>0?Cs:0,Si=this.counterReach.value,gs=this.elbowFollow.value,os=Math.sin(s.elapsed*3.1)*.06+e.armMomentum*.28+Si*.148,$s=e.grind*.62+e.air*.3+e.butter*.46+e.brake*.3+H*.34+o*.22+e.popExtend*.46-r*.1,Qs=e.grab*(n===0||n===1?.92:-.32),Js=e.grab*(n===2||n===3?.88:-.3),vs=(1-e.air)*(1-e.grab)*(1-e.grind)*(1-e.butter)*(1-q),Zt=.19*Math.abs(e.edgeVel)+.32*Math.abs(X)+.23*e.brake+.31*Q,Ht=D.clamp(.63-Zt+.37*e.edge-.97*ms-.27*e.armMomentum,0,.96),de=D.clamp(.52-Zt-.33*e.edge-.97*Rs+.29*e.armMomentum,0,.96);t.leftRelease&&(t.leftRelease[0]=this.palmCurl[0].step(Ht,s.dt)),t.rightRelease&&(t.rightRelease[0]=this.palmCurl[1].step(de,s.dt));const Xe=(1-N)*(1-o)*(1-e.brake)*(1-c)*(1-_)*(1-Q)*(1-Cs)*D.smoothstep(s.speedMs,2,8);this.parallel.update(lt,dt,vs*Xe);const xs=.1*e.armMomentum+.038*Math.sin(2.16*s.elapsed+.84)+Si*.36,ws=vs*(.048+.19*e.edge*(1-Xe)+xs*(1-.46*Xe))+this.parallel.shoulder,Vo=(e.armMomentum*.28-gs*.375)*(1-.53*Xe*vs)+this.parallel.elbow,va=D.clamp(1.06+r*.1-$s+q*.014+o*.08-e.popExtend*.58-ms*.28+e.grab*(n<=1?.3:-.38)+os,.12,1.32),xa=D.clamp(1.06+r*.1-$s+q*.014+o*.08-e.popExtend*.58-Rs*.28+e.grab*(n>=2?.3:-.38)-os,.12,1.32);if(this.rotateBone(t,"LeftArm",-(.4-r*.14-Q*.3-q*.4-o*.16+e.popExtend*.82+ms+X*.31+Qs+ws),-.12-q*.28+o*.08+os*.35,va),this.rotateBone(t,"LeftForeArm",-(1.06-r*.22+Q*.092+q*.31-o*.08-e.popExtend*.48+Math.max(0,Qs)*.35-e.grind*.42-e.air*.2-ms*.31+Vo+e.breathe*1.4-gs*.015),-.15,.08),this.rotateBone(t,"RightArm",.4-r*.14-Q*.3-q*.4-o*.16+e.popExtend*.82+Rs+X*.31+Js-ws,.12+q*.28-o*.08-os*.35,xa),this.rotateBone(t,"RightForeArm",1.06-r*.22+Q*.092+q*.31-o*.08-e.popExtend*.48+Math.max(0,Js)*.35-e.grind*.42-e.air*.2-Rs*.31-Vo-e.breathe-gs*.015,.15,-.08),this.measureBootSolesInStance(t)){const we=.137+.115*c+.021*o-(this.tmpSoleR.x-this.tmpSoleL.x)*.5;we>1e-4&&(this.stanceAxis.setFromMatrixColumn(t.stanceGroup.matrixWorld,0).normalize(),this.fitStance(t,"Left",-we),this.fitStance(t,"Right",we),this.lockFootFlatInBody(t,!0,-je+De,at*.14),this.lockFootFlatInBody(t,!1,je+Ve,nt*.14),this.measureBootSolesInStance(t));const Ds=Math.tan(A)*Math.cos(t.stanceGroup.rotation.y),ti=.5*ne*((this.tmpSoleR.x-this.tmpSoleL.x)*Ds+this.tmpSoleR.y-this.tmpSoleL.y);if(Math.abs(ti)>2e-4){const re=t.bones;this.boardLeg.place(re.LeftUpLeg,re.LeftLeg,re.LeftFoot,t.stanceGroup,0,ti,0),this.boardLeg.place(re.RightUpLeg,re.RightLeg,re.RightFoot,t.stanceGroup,0,-ti,0),this.measureBootSolesInStance(t)}const ao=.03,wa=Math.min(this.tmpSoleL.y,this.tmpSoleR.y),ro=(this.tmpSoleL.z+this.tmpSoleR.z)*.5,lo=ao-wa;t.bodyYawGroup.position.set(0,lo,-ro);const ei=this.tmpSoleL.x,Xo=this.tmpSoleL.y+lo-ao,ya=this.tmpSoleL.z-ro,si=this.tmpSoleR.x,Yo=this.tmpSoleR.y+lo-ao,ba=this.tmpSoleR.z-ro,Ls=Math.cos(t.stanceGroup.rotation.y);this.contact.left=Math.min(ei*Ls,si*Ls),this.contact.right=Math.max(ei*Ls,si*Ls);const Ma=Math.atan2(-(this.tmpToeL.x-this.tmpSoleL.x),-(this.tmpToeL.z-this.tmpSoleL.z)),Sa=Math.atan2(-(this.tmpToeR.x-this.tmpSoleR.x),-(this.tmpToeR.z-this.tmpSoleR.z));if(t.skisGroup){const re=t.skiL??t.skisGroup.getObjectByName("ski_L"),Ee=t.skiR??t.skisGroup.getObjectByName("ski_R");re&&(re.position.set(ei,Xo,ya),re.rotation.set(0,Ma,0)),Ee&&(Ee.position.set(si,Yo,ba),Ee.rotation.set(0,Sa,0))}if(!s.wipedOut){const re=Math.sin(A),Ee=Math.cos(A),ys=ei*Ls*re+Xo*Ee,It=si*Ls*re+Yo*Ee,co=H*.055*(1-e.air),Fs=(-Math.min(ys,It)+.008)*(1-e.air);this.trickGroup.position.set(0,Fs+co+M+L+e.air*.08+P,0)}if(t.poleL&&t.poleR&&t.bones.LeftHand&&t.bones.RightHand){t.bones.LeftHand.getWorldPosition(this.tmpHandL).applyMatrix4(this.tmpInvMat),t.bones.RightHand.getWorldPosition(this.tmpHandR).applyMatrix4(this.tmpInvMat),this.stanceAxis.setFromMatrixColumn(t.stanceGroup.matrixWorld,0).normalize();const re=(Ee,ys,It)=>{const co=this.gripClearance(t,It<0?"Left":"Right",It,ys),Fs=ys.x+It*.006,ii=ys.y-.02,_e=ys.z-.038;Ee.position.set(Fs,ii,_e);let Se=It*.46+.48*ws,ke=.08+H*.14,Te=_e+.88+It*ws*.78;if(s.airborne||S>.15)Se=It*.6,ke=ii-.52,Te=_e+.82;else if(T>.05&&It===(g>0?-1:1))Se=It*.42,ke=D.lerp(.14,.03,T),Te=_e+D.lerp(.65,-.24,T);else if(x>.15)Se=It*(.68+x*.16),ke=ii-.32,Te=_e+.58;else{if(this.polePlantTimer>0&&this.polePlantSide===It){const fe=Math.sin(this.polePlantTimer/.48*Math.PI);Se=D.lerp(Se,It*.44,fe),ke=D.lerp(ke,.03,fe),Te=D.lerp(Te,_e-.22,fe)}const rs=D.smoothstep(q,.12,.82),Ye=D.lerp(Se,It*.38,rs),Ta=D.lerp(ke,ii-.66,rs),Pa=D.lerp(Te,_e+.97,rs);if(Z<.3){const fe=Z/.3;Se=It*D.lerp(.5,.42,fe),ke=D.lerp(.24,.03,fe),Te=_e+D.lerp(.45,-.3,fe)}else if(Z<.72){const fe=(Z-.3)/.42;Se=It*D.lerp(.42,.52,fe),ke=D.lerp(.03,.14,fe),Te=_e+D.lerp(-.3,.96,fe)}else{const fe=(Z-.72)/.28;Se=It*D.lerp(.52,.5,fe),ke=D.lerp(.14,.24,fe),Te=_e+D.lerp(.96,.45,fe)}Se=D.lerp(Ye,Se,_),ke=D.lerp(Ta,ke,_),Te=D.lerp(Pa,Te,_)}this.tmpTipPos.set(Se,ke,Te),this.tmpPoleDir.subVectors(this.tmpTipPos,Ee.position).normalize();const At=this.tmpPoleDir,ki=this.poleInertia[It<0?0:1],ka=It*(.24+.12*_)*(1-D.smoothstep(Math.abs(At.z),0,.45));if(At.x+=ka,At.normalize(),ki.lengthSq()>.5){const rs=Math.min(.045,s.dt),Ye=Math.min(1,Math.max(1e-4,rs)*5.6/Math.max(.001,At.angleTo(ki)));At.lerp(ki,1-Math.min(Ye,1-Math.exp(-rs*18))).normalize()}const oi=Math.sin(A)*Math.cos(t.stanceGroup.rotation.y),Bs=Math.cos(A),as=(.025-this.trickGroup.position.y-Fs*oi-ii*Bs)/1.18,ho=At.x*oi+At.y*Bs;ho<as&&as<0&&e.air<.1&&!s.wipedOut&&(At.x-=ho*oi,At.y-=ho*Bs,At.lengthSq()<1e-4&&(At.z=1),At.setLength(Math.sqrt(Math.max(0,1-as*as))),At.x+=as*oi,At.y+=as*Bs,At.normalize());const Zo=Math.max((co-Fs*It)/.59,((It<0?-ei:si)+.141-Fs*It)/1.06);if(At.x*It<Zo){At.x=It*Math.min(.73,Zo);const rs=At.x*oi,Ye=Math.sqrt(Math.max(0,1-At.x*At.x));At.y=Math.max(-Ye,Math.min(Ye,At.y)),as<0&&e.air<.1&&!s.wipedOut&&Bs>.1&&(At.y=Math.min(Ye,Math.max(At.y,(as-rs)/Bs))),At.z=(At.z<0?-1:1)*Math.sqrt(Math.max(0,Ye*Ye-At.y*At.y))}ki.copy(At),this.fitGrip(t,It<0?"Left":"Right",Ee,ys,At)};re(t.poleL,this.tmpHandL,-1),re(t.poleR,this.tmpHandR,1)}}}animateSnowboarder(t,s,e){const i=s.preferredStance==="goofy"!=!!s.ridingSwitch,n=this.wasAirborne&&!s.airborne&&i!==this.prevBoardGoofyTarget;!this.stanceInitialized||n?this.boardGoofyProgress=i?1:0:i!==this.prevBoardGoofyTarget&&(this.boardRevertDir=1,this.kneeSpring.impulse(2.2),this.armWaveSpring.impulse((i?1:-1)*2.5)),this.prevBoardGoofyTarget=i;const o=s.dt/.78;i?this.boardGoofyProgress=Math.min(1,this.boardGoofyProgress+o):this.boardGoofyProgress=Math.max(0,this.boardGoofyProgress-o);const r=this.smootherstep(this.boardGoofyProgress),a=Math.sin(r*Math.PI),l=1-2*r,c=i?this.boardRevertDir:-this.boardRevertDir;t.stanceGroup.rotation.y=r*Math.PI*this.boardRevertDir,t.bodyYawGroup.rotation.y=-Math.PI*.5;const h=s.technique==="carve"?1.25:.96,u=s.grabVariant,d=e.ollie*(1-e.air),m=e.edge*(l>=0?1:-1)>0,f=(1-D.smoothstep(s.speedMs,2.5,9))*(1-e.tuck)*(1-e.brake)*(1-e.air)*(1-d),p=this.aeroBlend.step(D.smoothstep(s.speedMs,10.5,16.5),s.dt),g=e.tuck*p*(1-e.air),x=D.clamp(-e.edge*(.46+e.speedFactor*.28)*h,-.82,.82),w=e.brake*1.18,v=e.grind*1.28,b=s.butterVariant??0,k=s.butterProgress??0,S=s.butterDir??1,T=e.butter*(1-e.air),z=b===0,R=b===1,L=b===2,M=b===3,A=M&&k>.36&&k<.84?Math.sin((k-.36)/.48*Math.PI):0,P=M&&k<=.38?Math.sin(k/.38*Math.PI*.72):0,F=z?T*.44:R?-T*.48:L?T*.38:M?P*.44-A*.12:0,E=L?-S*T*.24:z?-S*T*.14:R?S*T*.12:0,I=A*.36,C=Math.abs(Math.sin(F))*.6,B=x*(1-e.air*.68)*(1-e.grind)*(1-a*.55)*(1-T*.65),N=u===1,H=u===2,V=u===3,O=e.grab*(N?.52:H?-.38:V?.22:.36),_=e.grab*e.air*(N?.4:H?-.24:.22);if(s.wipedOut){const Zt=s.wipeoutTime;let Ht=1;Zt<.3?Ht=D.smoothstep(Zt,0,.3):Zt>.85&&(Ht=1-D.smoothstep(Zt,.85,1.25));const de=e.edge>=0?1:-1;this.trickGroup.position.set(0,.24*Ht,0),this.trickGroup.rotation.order="YXZ",this.trickGroup.rotation.set(-.38*Ht,de*.72*Ht,de*1.42*Ht)}else{const Zt=Math.abs(s.airFlipPitch)>.25?.14:0,Ht=a*.062*(1-e.air),de=Math.abs(Math.sin(B))*.125*(1-e.air)+C+I+Ht;this.trickGroup.position.set(0,de+e.air*.08+Zt,0),this.trickGroup.rotation.order="YXZ",this.trickGroup.rotation.set(s.airFlipPitch+F+e.air*.12,w+v+s.airSpinYaw+s.butterSpinYaw+O,B+_+E)}const Z=1-d*.88,X=e.tuck*Z,J=g*Z,Q=Math.abs(s.airFlipPitch)>.3?.6:0,q=Math.sin(s.elapsed*2.6)*.045*(1-e.air),G=a*.16,W=.68-f*.2+e.kneeFlex*.82+J*.141+q-G-e.popExtend*.86+e.air*(.32+e.grab*(N?.92:V?.55:.82)+Q)*(1-e.popExtend*.75),j=m?0:Math.abs(e.edge)*.3,K=m?Math.abs(e.edge)*.24:0,$=.1-f*.05+J*.063+d*.1-e.popExtend*.14+j*.3*(1-d*.45)-K*.18-(N?e.grab*.22:0),Y=d*.67+A*.36,tt=d*.73+A*.5,it=((R?T*.34:z||L?-T*.32:-P*.28)+d*.07+(V?e.grab*.28:0))*(1-a),at=D.clamp(W*.6+X*.083+J*.078+Y+j*.38-it*.65,.08,1.62),nt=D.clamp(W*1.14+tt+j*.6+K*.32-it*1.05,.12,2.28),ot=D.clamp(W*.6+X*.083+J*.078+Y+j*.38+it*.45,.08,1.62),rt=D.clamp(W*1.14+tt+j*.6+K*.32+it*.75,.12,2.28);t.bones.Hips&&t.bones.Hips.position.set(t.restHipsPos.x,t.restHipsPos.y,t.restHipsPos.z+e.snowChatter),t.bodyYawGroup.position.set(0,0,0);const ut=Math.sin(s.elapsed*.82)*.2*f,lt=L?T*.52:R?-T*.16:z?T*.18:0,ft=.093-f*.041+X*.096+J*.079-d*.06-e.popExtend*.16+j*.25*(1-d*.45)+e.grab*(N?.18:.56)+lt+Q*.28,dt=ft+d*.02+e.breathe+.58*this.spineLoad.value,pt=ft*.82-d*.045,Pt=ft*.55-d*.055-e.breathe+.34*this.shoulderLoad.value,bt=S*T*(k<.14?-.26:.48),gt=a*.32*c+bt,St=l*(.42+e.torsoTwist*.85-e.brake*.45+(N?e.grab*.35:0))+gt;this.rotateBone(t,"Hips",$,0,0),this.rotateBone(t,"Spine",dt,St*.62,x*.28*l),this.rotateBone(t,"Spine1",pt,St*.48,x*.2*l),this.rotateBone(t,"Spine2",Pt,St*.32,x*.14*l);const Xt=Math.max(0,$+dt+pt+Pt);this.rotateBone(t,"Head",D.clamp(-(.12+Xt*.52),-.95,.25),l*1.12+e.headLook+ut-l*e.brake*.35,x*.26*l),this.rotateBone(t,"LeftShoulder",0,0,e.armMomentum*.14-e.edge*.14),this.rotateBone(t,"RightShoulder",0,0,-e.armMomentum*.14+e.edge*.14);const Jt=it*.32,ue=D.degToRad(12),se=Zt=>{const Ht=Zt*.72;this.rotateBone(t,"LeftUpLeg",-at,.05,-Zt),this.rotateBone(t,"LeftLeg",nt,0,Ht),this.rotateBone(t,"RightUpLeg",-ot,-.05,Zt),this.rotateBone(t,"RightLeg",rt,0,-Ht),t.bodyYawGroup.updateMatrixWorld(!0),this.lockFootFlatInBody(t,!0,ue,Jt),this.lockFootFlatInBody(t,!1,-ue,Jt)};let oe=D.clamp(.3+W*.11+d*.14,.26,.64);if(se(oe),this.measureBootSolesInStance(t)){const Ht=.25-Math.abs(this.tmpSoleR.z-this.tmpSoleL.z)*.5;Math.abs(Ht)>.004&&(oe=D.clamp(oe+Ht*1.95,.22,.7),se(oe))}const Re=.038+.054*Math.tanh(Math.abs(e.edgeVel)*.78)-.132*Math.abs(e.edge)-.082*e.brake-.032*Math.tanh(this.kneeSpring.velocity*.84),ne=this.boardTransfer.step(D.clamp(Re,-.089,.092)*l,s.dt),Yt=1-D.smoothstep(Math.max(e.air,e.grab,T,e.grind,a),0,.46);if(Yt>1e-5&&this.measureBootSolesInStance(t)){const Zt=this.tmpSoleL,Ht=this.tmpSoleR,de=t.bones,Xe=(Ht.x-Zt.x)*.5*Yt,xs=(Ht.y-Zt.y)*.5*Yt,ws=((Ht.z-Zt.z)*.5-.25)*Yt,no=Yt*ne*D.smoothstep(Math.min(nt,rt),.35,.84);this.boardLeg.place(de.LeftUpLeg,de.LeftLeg,de.LeftFoot,t.stanceGroup,Xe,xs,ws+no,-Yt),this.boardLeg.place(de.RightUpLeg,de.RightLeg,de.RightFoot,t.stanceGroup,-Xe,-xs,-ws+no,Yt)}const ae=this.counterReach.value,je=this.elbowFollow.value,De=Math.sin(s.elapsed*2.8)*.08+e.armMomentum*.42+ae*.51,Ve=m?Math.abs(e.edge)*.48:0,Cs=.57*this.shoulderLoad.value+e.grind*.54+e.butter*.42+e.brake*.36+a*.38+d*.22+e.popExtend*.58+Math.abs(e.edge)*.18-f*.08,ms=L?T*.72:0,Rs=R?T*.46:0,Si=z?T*.42:0,gs=e.grab*(N?.96:-.45)+ms-Rs,os=e.grab*(N?-.52:.94)+ms-Si;this.rotateBone(t,"LeftArm",-.26-ae*.31-e.edge*.38-gs-Ve*.45+J*.15+d*.1+e.popExtend*.58,.08+De*.35,D.clamp(.86+f*.08-Cs+J*.055+d*.14-e.popExtend*.5+e.grab*(N?.48:-.42)+Ve*.28+De*.35,.1,1.28)),this.rotateBone(t,"LeftForeArm",-(.84-f*.18+J*.38-d*.12-e.popExtend*.42+Math.max(0,gs)*.52-e.grind*.35+e.edge*.24+e.armMomentum*.32+e.breathe*1.6-je*.31),-.12,.06),this.rotateBone(t,"RightArm",.24-ae*.34-e.edge*.36+os-J*.13-d*.1-e.popExtend*.58,-.08-De*.35,D.clamp(.78+f*.08-Cs+J*.045+d*.14-e.popExtend*.5+e.grab*(N?-.46:.46)-De*.35,.1,1.28)),this.rotateBone(t,"RightForeArm",.78-f*.18+J*.42-d*.12-e.popExtend*.42+Math.max(0,os)*.48-e.grind*.32-e.edge*.27-e.armMomentum*.31-e.breathe*1.5+je*.44,.12,-.06);const $s=D.clamp(e.edgeVel*.22+e.edge*.29,-.48,.48),Qs=this.palmCurl[0].step(D.clamp(.37+$s+.64*Math.max(0,gs)+.16*J,0,1),s.dt),Js=this.palmCurl[1].step(D.clamp(.32-$s+.64*Math.max(0,os)+.17*J,0,1),s.dt);this.rotateBone(t,"LeftHand",.07+.17*e.armMomentum,.14-.35*Qs,.23-.48*Qs),this.rotateBone(t,"RightHand",-.06+.16*e.armMomentum,-.13+.35*Js,-.22+.48*Js);let vs=0;if(this.measureBootSolesInStance(t)){const Ht=(this.tmpSoleL.x+this.tmpSoleR.x)*.5,de=(this.tmpSoleL.y+this.tmpSoleR.y)*.5,Xe=(this.tmpSoleL.z+this.tmpSoleR.z)*.5;t.bodyYawGroup.position.set(-Ht,.032-de,-Xe);const xs=this.tmpSoleR.z-this.tmpSoleL.z;Math.abs(xs)>.15&&(vs=D.clamp(Math.atan2(this.tmpSoleL.y-this.tmpSoleR.y,xs),-.35,.35))}t.boardGroup&&(t.boardGroup.position.set(0,.032*(1-Math.cos(vs)),0),t.boardGroup.rotation.set(vs,0,0))}}class Ph{constructor(t,s,e){this.terrain=t,this.park=s,this.collisions=e}pos=new U;vel=new U;headingRad=0;edgeAngle=0;airborne=!1;airTime=0;landingImpact=0;style="snowboard";preferredStance="regular";ridingSwitch=!1;technique="carve";autoCruise=!1;airFlipPitch=0;airSpinYaw=0;grabbing=!1;grabVariant=0;grinding=!1;buttering=0;butterSpinYaw=0;butterVariant=0;butterProgress=0;butterDir=1;ollieCharge=0;wipedOut=!1;wipeoutTime=0;activeRail=null;railCooldown=0;prevJumpHeld=!1;airStartY=0;airTotalSpinDeg=0;airTotalFlipDeg=0;airFlipSignedDeg=0;airGrabTime=0;poleElapsed=0;grindTime=0;butterSpinActive=!1;butterSpinDir=1;butterEntryTag="顺势平花";lastNeutralButterDir=-1;butterChainCount=0;butterCooldown=0;totalScore=0;comboMultiplier=1;comboDecayTimer=0;bannerSeq=1;lastBanner=null;bannerTimer=0;startElevationM=1300;totalDistanceM=0;activeTrail=null;allTrails=[];resortShortName="雪场";liftTerminals=[];trailGrid=new Map;trailGridCell=96;cruiseIndex=0;cruisePhase=0;lastSlopeChangeRate=0;airHeight=0;powderDepth=0;normalTmp=new U(0,1,0);gravity=13.6;crowdCollider=null;skiJumps=null;onJumpInrun=null;jumpFlightHill=null;halfpipeAir=!1;jumpFlightDistM=0;lastJumpLandingDistM=0;carveHoldSec=0;carveActiveSign=0;carveChain=0;carveDecaySec=0;weatherPowderDrag=0;weatherWindX=0;weatherWindZ=0;setSkiJumpSystem(t){this.skiJumps=t}isOnJumpInrun(){return this.onJumpInrun!==null}getJumpInrunNormal(t=new U){if(!this.onJumpInrun||!this.skiJumps)return null;const s=this.onJumpInrun,e=(this.pos.x-s.lipX)*s.fx+(this.pos.z-s.lipZ)*s.fz,i=this.skiJumps.evalInrunSlope(s,Math.min(0,Math.max(-s.inrunLen,e)));return t.set(-i*s.fx,1,-i*s.fz).normalize()}setCrowdCollider(t){this.crowdCollider=t}setWeatherParams(t,s,e){this.weatherPowderDrag=t,this.weatherWindX=s,this.weatherWindZ=e}getTotalScore(){return this.totalScore}consumeLastJumpDistance(){const t=this.lastJumpLandingDistM;return this.lastJumpLandingDistM=0,t}setResortName(t){this.resortShortName=t||"雪场"}setTrails(t,s=[]){this.allTrails=t,this.liftTerminals=[];for(const e of s){if(e.type==="magic_carpet"||e.pylons.length<2)continue;const i=e.pylons[0],n=e.pylons[e.pylons.length-1];this.liftTerminals.push({x:i[0],z:i[2]},{x:n[0],z:n[2]})}this.trailGrid.clear();for(const e of t)for(let i=0;i<e.points.length;i+=2){const n=e.points[i][0],o=e.points[i][2],r=Math.floor(n/this.trailGridCell),a=Math.floor(o/this.trailGridCell),l=`${r},${a}`;let c=this.trailGrid.get(l);c||(c=[],this.trailGrid.set(l,c)),c.push({trail:e,x:n,z:o})}}getGrabName(){return this.style==="ski"?["MUTE GRAB","SAFETY GRAB","JAPAN GRAB","TAIL GRAB"][this.grabVariant]:["INDY GRAB","METHOD AIR","STALEFISH GRAB","TAIL GRAB"][this.grabVariant]}resetTrickAirState(){this.airFlipPitch=0,this.airSpinYaw=0,this.airTotalSpinDeg=0,this.airTotalFlipDeg=0,this.airFlipSignedDeg=0,this.airGrabTime=0,this.grabbing=!1,this.grabVariant=0}awardTrick(t,s,e,i=!1){if(i){this.comboMultiplier=1,this.comboDecayTimer=0,this.lastBanner={id:this.bannerSeq++,title:t,subtitle:s,points:0,failed:!0},this.bannerTimer=2.6;return}const n=Math.round(e*this.comboMultiplier);this.totalScore+=n,this.comboMultiplier=Math.min(5,this.comboMultiplier+1),this.comboDecayTimer=8,this.lastBanner={id:this.bannerSeq++,title:t,subtitle:s,points:n,failed:!1},this.bannerTimer=3}isNearLiftTerminal(t,s,e=14.5){const i=e*e;for(let n=0;n<this.liftTerminals.length;n++){const o=t-this.liftTerminals[n].x,r=s-this.liftTerminals[n].z;if(o*o+r*r<i)return!0}return!1}spawnOnTrail(t,s=.02){this.activeTrail=t,this.onJumpInrun=null,this.jumpFlightHill=null,this.jumpFlightDistM=0;const e=s<=.1?this.skiJumps?.getHillForTrail(t.id)??null:null;if(e){this.onJumpInrun=e,this.pos.set(e.startX,e.startY,e.startZ),this.headingRad=Math.atan2(-e.fx,-e.fz),this.vel.set(e.fx*6.5,e.steepTan*-6.5,e.fz*6.5),this.edgeAngle=0,this.airborne=!1,this.airTime=0,this.landingImpact=0,this.grinding=!1,this.activeRail=null,this.buttering=0,this.butterSpinYaw=0,this.butterSpinActive=!1,this.ollieCharge=0,this.wipedOut=!1,this.wipeoutTime=0,this.resetTrickAirState(),this.startElevationM=e.startY+this.terrain.meta.baseElev,this.totalDistanceM=0,this.cruiseIndex=0,this.cruisePhase=0;return}const i=t.points;let n=Math.min(i.length-2,Math.max(0,Math.floor(s*(i.length-1))));if(s<=.08)for(;n<i.length-5&&(i[n+1][1]>=i[n][1]-.12||this.collisions.isBlocked(i[n][0],i[n][2],3.2)||this.isNearLiftTerminal(i[n][0],i[n][2],16)||this.isNearLiftTerminal(i[n+2][0],i[n+2][2],16)||t.name==="1号道"&&n<6);)n++;if(this.collisions.isBlocked(i[n][0],i[n][2],1.35))for(let k=1;k<i.length;k++){const S=n+k,T=n-k;if(S<i.length-1&&!this.collisions.isBlocked(i[S][0],i[S][2],1.35)){n=S;break}if(T>=0&&!this.collisions.isBlocked(i[T][0],i[T][2],1.35)){n=T;break}}const o=i[n],r=i[Math.min(i.length-1,n+1)],a=i[Math.min(i.length-1,n+2)],l=r[0]-o[0],c=r[2]-o[2],h=a[0]-r[0],u=a[2]-r[2],d=Math.max(.001,Math.hypot(l,c)),m=Math.max(.001,Math.hypot(h,u)),f=(l*h+c*u)/(d*m),p=i.length>6&&f>.88?a:r,g=this.collisions.freePoint(o[0],o[2],this.terrain.meta.worldSize*.465);this.pos.set(g.x,this.terrain.getHeight(g.x,g.z),g.z);const x=p[0]-o[0],w=p[2]-o[2];this.headingRad=Math.atan2(-x,-w);const v=-Math.sin(this.headingRad),b=-Math.cos(this.headingRad);this.vel.set(v*6,0,b*6),this.edgeAngle=0,this.airborne=!1,this.airTime=0,this.landingImpact=0,this.grinding=!1,this.activeRail=null,this.buttering=0,this.butterSpinYaw=0,this.butterProgress=0,this.butterSpinActive=!1,this.ollieCharge=0,this.wipedOut=!1,this.wipeoutTime=0,this.resetTrickAirState(),this.startElevationM=this.terrain.getElevationMeters(this.pos.x,this.pos.z),this.totalDistanceM=0,this.cruiseIndex=n,this.cruisePhase=0}spawnAtWorldPoint(t,s){const e=this.terrain.meta.worldSize*.45,{x:i,z:n}=this.collisions.freePoint(t,s,e),o=this.terrain.getHeight(i,n),r=this.terrain.getNormal(i,n,this.normalTmp,4),a=Math.hypot(r.x,r.z),l=a>.02?r.x/a:-1,c=a>.02?r.z/a:0;this.activeTrail=null,this.onJumpInrun=null,this.jumpFlightHill=null,this.jumpFlightDistM=0,this.autoCruise=!1,this.pos.set(i,o,n),this.headingRad=Math.atan2(-l,-c);const h=-Math.sin(this.headingRad),u=-Math.cos(this.headingRad);this.vel.set(h*5,0,u*5),this.edgeAngle=0,this.airborne=!1,this.airTime=0,this.landingImpact=0,this.grinding=!1,this.activeRail=null,this.buttering=0,this.butterSpinYaw=0,this.butterProgress=0,this.butterSpinActive=!1,this.ollieCharge=0,this.wipedOut=!1,this.wipeoutTime=0,this.resetTrickAirState(),this.startElevationM=this.terrain.getElevationMeters(i,n),this.totalDistanceM=0}boundaryCooldown=0;guardBoundary(t){const s=this.terrain.meta.worldSize*.47-.6;this.boundaryCooldown=Math.max(0,this.boundaryCooldown-t);for(const e of["x","z"]){const i=Math.sign(this.pos[e]),n=s-Math.abs(this.pos[e]),o=i*this.vel[e];if(n>=24||(n<0&&(this.pos[e]=i*s),o<=0))continue;this.boundaryCooldown<=0&&!this.wipedOut&&(this.lastBanner={id:this.bannerSeq++,title:"接近雪场边界",subtitle:"请转向雪场内侧",points:0,failed:!1},this.bannerTimer=2,this.boundaryCooldown=6);const r=1-D.smoothstep(n,0,24);this.vel[e]=i*(n<=.1?-Math.min(4,1+.18*o):o*Math.exp(-t*r*6))}}step(t,s){const e=Math.min(t,.05);if(this.lastSlopeChangeRate=0,this.landingImpact=Math.max(0,this.landingImpact-e*3.8),this.railCooldown=Math.max(0,this.railCooldown-e),this.butterCooldown=Math.max(0,this.butterCooldown-e),this.bannerTimer>0&&(this.bannerTimer-=e,this.bannerTimer<=0&&(this.lastBanner=null)),this.comboDecayTimer>0&&(this.comboDecayTimer-=e,this.comboDecayTimer<=0&&(this.comboMultiplier=1)),this.wipedOut){if(this.wipeoutTime+=e,this.vel.x*=Math.exp(-3.2*e),this.vel.z*=Math.exp(-3.2*e),this.vel.y=0,this.collisions.move(this.pos,this.vel,e,.76,0),this.guardBoundary(e),this.pos.y=this.terrain.getHeight(this.pos.x,this.pos.z),this.wipeoutTime>1.25){this.wipedOut=!1,this.wipeoutTime=0;const C=-Math.sin(this.headingRad),B=-Math.cos(this.headingRad);this.vel.set(C*5,0,B*5),this.guardBoundary(0)}return this.buildTelemetry(0,!1,!1,!1)}const i=(s.left?1:0)-(s.right?1:0),n=s.analogSteer??0;let o=Math.abs(n)>.01?D.clamp(n,-1,1):i;const r=s.analogThrottle??0;let a=(s.tuck||r>.38)&&!this.airborne,l=this.airborne?0:Math.max(s.brake?1:0,r<-.25?Math.min(1,(-r-.25)/.75):0);if((Math.abs(o)>.05||l>.1||s.jump||s.trick)&&(this.autoCruise=!1),this.autoCruise&&this.activeTrail&&this.activeTrail.points.length>2){this.cruisePhase+=e*1.65;const C=this.activeTrail.points;let B=this.cruiseIndex,N=1/0;const H=Math.max(0,this.cruiseIndex-2);for(let nt=H;nt<C.length;nt++){const ot=Math.hypot(C[nt][0]-this.pos.x,C[nt][2]-this.pos.z);ot<N&&(N=ot,B=nt)}this.cruiseIndex=Math.max(this.cruiseIndex,B);const V=Math.min(C.length-1,this.cruiseIndex+2),O=C[V],_=C[Math.max(0,V-1)],Z=O[0]-_[0],X=O[2]-_[2],J=Math.max(.1,Math.hypot(Z,X)),Q=-X/J,q=Z/J;let W=Math.atan2(-(O[0]-this.pos.x),-(O[2]-this.pos.z))-this.headingRad;for(;W>Math.PI;)W-=Math.PI*2;for(;W<-Math.PI;)W+=Math.PI*2;const j=D.clamp(1-Math.abs(W)*2.6,0,1),K=this.activeTrail.name.includes("PARK")?1.5:Math.min(7.5,this.activeTrail.width*.18),$=Math.sin(this.cruisePhase)*K*j,Y=O[0]+Q*$,tt=O[2]+q*$;let it=Math.atan2(-(Y-this.pos.x),-(tt-this.pos.z))-this.headingRad;for(;it>Math.PI;)it-=Math.PI*2;for(;it<-Math.PI;)it+=Math.PI*2;o=D.clamp(it*3.4,-1,1);const at=Math.hypot(this.vel.x,this.vel.z);Math.abs(W)>.42&&at>14?l=.45:at>23&&(l=.2),at<13&&Math.abs(W)<.35&&(a=!0),(this.cruiseIndex>=C.length-2||Math.hypot(C[C.length-1][0]-this.pos.x,C[C.length-1][2]-this.pos.z)<28)&&this.spawnOnTrail(this.activeTrail,.02)}const c=this.terrain.getHeight(this.pos.x,this.pos.z),h=this.park.queryHalfpipeWall(this.pos.x,this.pos.z,this.vel.x,this.vel.z),u=!!h?.inPipe,d=this.terrain.getNormal(this.pos.x,this.pos.z,this.normalTmp,u?.75:2.2),m=this.terrain.samplePisteMask(this.pos.x,this.pos.z),f=m>.12||u,p=u?0:D.clamp(1-m*2.1,0,1);this.powderDepth=D.lerp(this.powderDepth,p,Math.min(1,e*6.5));const g=this.style==="ski",x=this.technique==="freestyle";if(this.onJumpInrun){const C=this.onJumpInrun,B=this.pos.x-C.lipX,N=this.pos.z-C.lipZ,H=B*C.fx+N*C.fz,V=B*C.rx+N*C.rz,O=Math.max(6,Math.hypot(this.vel.x,this.vel.z)),_=Math.abs(this.skiJumps.evalInrunSlope(C,Math.min(0,H))),Z=_/Math.sqrt(1+_*_),X=s.tuck||this.autoCruise?1.18:1,J=(10.5*Z*X-(s.brake?7.5:.25))*e,Q=D.clamp(O+J,5.5,C.targetSpeedMs*(s.tuck?1.06:.98)),q=H+Q*e,G=D.clamp(V*Math.exp(-3.5*e)-o*1.2*e,-C.deckHalfW+.55,C.deckHalfW-.55);if(this.headingRad=Math.atan2(-C.fx,-C.fz),this.edgeAngle=D.lerp(this.edgeAngle,0,e*10),this.pos.x=C.lipX+C.fx*q+C.rx*G,this.pos.z=C.lipZ+C.fz*q+C.rz*G,q>=0){const K=s.jump||this.prevJumpHeld||this.autoCruise?2.45:.45,$=Q*C.lipTan+K;return this.pos.y=C.lipY+.05,this.vel.set(C.fx*Q,$,C.fz*Q),this.onJumpInrun=null,this.jumpFlightHill=C,this.jumpFlightDistM=0,this.airborne=!0,this.airTime=0,this.airStartY=this.pos.y,this.resetTrickAirState(),this.prevJumpHeld=s.jump,this.buildTelemetry(0,!0,!1,!1)}const W=this.skiJumps.evalInrunY(C,q),j=this.skiJumps.evalInrunSlope(C,q);return this.pos.y=W,this.vel.set(C.fx*Q,Q*j,C.fz*Q),this.totalDistanceM+=Q*e,this.prevJumpHeld=s.jump,this.buildTelemetry(s.brake?.5:0,!0,!1,!1)}if(this.grinding&&this.activeRail){const C=this.activeRail,B=Math.max(11.5,Math.hypot(this.vel.x,this.vel.z));this.vel.x=C.dirX*B,this.vel.z=C.dirZ*B,this.pos.x+=this.vel.x*e,this.pos.z+=this.vel.z*e;const N=C.bx-C.ax,H=C.bz-C.az,V=((this.pos.x-C.ax)*N+(this.pos.z-C.az)*H)/(N*N+H*H);if(this.grindTime+=e,this.headingRad=Math.atan2(-C.dirX,-C.dirZ),this.edgeAngle=D.lerp(this.edgeAngle,-o*.4,e*8),V>=.99||V<=.01||s.jump){const O=Math.round(450+this.grindTime*550);this.awardTrick(C.name,`${this.grindTime.toFixed(1)}S CLEAN SLIDE`,O),this.grinding=!1,this.activeRail=null,this.railCooldown=.55,this.airborne=!0,this.airTime=0,this.airStartY=this.pos.y,this.vel.y=s.jump?3.8:1.6,this.grindTime=0}else this.pos.x=C.ax+N*V,this.pos.z=C.az+H*V,this.pos.y=C.ay+(C.by-C.ay)*V;return this.prevJumpHeld=s.jump,this.buildTelemetry(0,!1,!1,!f)}if(this.airborne)this.buttering=0,this.butterSpinYaw=0,this.butterProgress=0,this.butterSpinActive=!1;else{const C=Math.hypot(this.vel.x,this.vel.z);if((s.trick||x&&this.butterSpinActive)&&C>5&&!this.butterSpinActive&&this.butterCooldown<=0&&(x||s.trick)){const N=this.preferredStance==="goofy"!==this.ridingSwitch?-1:1;let H,V;Math.abs(o)>.12?(H=o>0?1:-1,g?V=H>0?"左倾切入":"右倾切入":V=this.edgeAngle*N>.06||-o*N>.12?"前刃顺势切入":"后刃顺势切入"):Math.abs(this.edgeAngle)>.08?(H=this.edgeAngle<0?1:-1,g?V=H>0?"左弯顺势":"右弯顺势":V=this.edgeAngle*N>0?"前刃压板切入":"后刃压板切入"):(g?(H=this.lastNeutralButterDir===1?-1:1,this.lastNeutralButterDir=H):(H=this.butterChainCount%2===0?N:N===1?-1:1,this.lastNeutralButterDir=H),V="直滑顺势平花");let O;l>.25?O=1:a?O=this.butterChainCount%2===0?0:3:O=this.butterChainCount%4,this.butterSpinActive=!0,this.butterSpinDir=H,this.butterDir=H,this.butterVariant=O,this.butterEntryTag=V,this.butterProgress=0,this.butterSpinYaw=0}if(this.butterSpinActive){const B=this.butterVariant===2?1.08:this.butterVariant===3?.96:1,N=x?B*.88:B;this.butterProgress=Math.min(1,this.butterProgress+e/N);const H=this.butterProgress,V=H<.14?-Math.sin(H/.14*Math.PI)*.14:0,O=D.clamp((H-.08)/.86,0,1),_=O*O*O*(O*(O*6-15)+10),Z=_-Math.sin(_*Math.PI*2)*.055;if(this.butterSpinYaw=this.butterSpinDir*(V+Z*Math.PI*2),this.buttering=Math.sin(Math.pow(H,.82)*Math.PI),this.butterProgress>=1){this.butterSpinYaw=0,this.butterProgress=0,this.buttering=0,this.butterSpinActive=!1,this.butterCooldown=.45,this.butterChainCount+=1;const J=this.preferredStance==="goofy"!==this.ridingSwitch?-1:1,q=this.butterSpinDir*J>0?"FS":"BS",G=this.butterSpinDir>0?"左转":"右转";let W,j=680;g?this.butterVariant===0?W=`双板压板头 ${G} NOSE BUTTER 360°`:this.butterVariant===1?W=`双板翘板头 ${G} TAIL WHEELIE 360°`:this.butterVariant===2?(W=`双板单脚剪刀 ${G} SCISSOR BUTTER 360°`,j=760):(W=`双板点杖弹跳 ${G} POLE-POP 360°`,j=780):this.butterVariant===0?W=`单板板头压板 ${q} NOSE PRESS 360°`:this.butterVariant===1?W=`单板翘头轮滑 ${q} TAIL WHEELIE 360°`:this.butterVariant===2?(W=`单板三点摸雪 ${q} TRIPOD 360°`,j=780):(W=`单板点板弹跳 ${q} NOLLIE POP 360°`,j=760),this.awardTrick(W,`${this.butterEntryTag} · GROUND FREESTYLE`,j)}}else this.buttering=D.lerp(this.buttering,0,e*10)}const w=Math.hypot(this.vel.x,this.vel.z),v=this.powderDepth,b=(g?1.42:1.28)*(x?1.12:1)*(1-.14*v),k=(g?f?.022:.056:f?.026:.042)+this.weatherPowderDrag*(.35+.65*v),S=a?55e-5:.00112,T=-o,z=(o!==0?g?4.6:4:g?5.6:4.8)*(1-.24*v);if(this.edgeAngle=D.lerp(this.edgeAngle,T,Math.min(1,e*z)),this.airborne)if(this.jumpFlightHill){const C=s.tuck?-.32:-.2;if(this.airFlipPitch=D.lerp(this.airFlipPitch,C,Math.min(1,e*6.5)),this.airSpinYaw=D.lerp(this.airSpinYaw,0,Math.min(1,e*6.5)),o!==0){const B=this.jumpFlightHill;this.vel.x-=B.rx*o*2.2*e,this.vel.z-=B.rz*o*2.2*e}s.trick?(this.grabbing=!0,this.grabVariant=0,this.airGrabTime+=e):this.grabbing=!1}else{const C=x?7.6:6.4,B=x?7.8:6.8,N=!!(s.shiftMod&&s.tuck||s.flipFwd),H=!!(s.shiftMod&&s.brake||s.flipBack);if(this.autoCruise&&this.airTime>.12)this.grabbing=!0,this.grabVariant=Math.floor(this.totalDistanceM/120)%4,this.airGrabTime+=e;else{if(o!==0){const V=o*C*e;this.airSpinYaw+=V,this.airTotalSpinDeg+=Math.abs(D.radToDeg(V))}if(N){const V=-B*e;this.airFlipPitch+=V,this.airFlipSignedDeg+=D.radToDeg(V),this.airTotalFlipDeg+=Math.abs(D.radToDeg(V))}else if(H&&!s.trick){const V=B*e;this.airFlipPitch+=V,this.airFlipSignedDeg+=D.radToDeg(V),this.airTotalFlipDeg+=Math.abs(D.radToDeg(V))}else if(this.airTotalFlipDeg<=35){const V=s.tuck?-.14:s.brake?.1:0;this.airFlipPitch=D.lerp(this.airFlipPitch,V,Math.min(1,e*8.5))}s.trick?(this.grabbing||(s.left?this.grabVariant=1:s.right?this.grabVariant=2:s.brake?this.grabVariant=3:this.grabVariant=0),this.grabbing=!0,this.airGrabTime+=e):this.grabbing=!1}}else{const C=.52+Math.min(.56,w/20);this.headingRad+=-this.edgeAngle*b*C*e}const R=new U(-Math.sin(this.headingRad),0,-Math.cos(this.headingRad)),L=new U(Math.cos(this.headingRad),0,-Math.sin(this.headingRad));let M=0;if(this.airborne?this.ollieCharge=0:s.jump?this.ollieCharge=Math.min(1,this.ollieCharge+e*1.95):this.prevJumpHeld&&this.ollieCharge>.02?(M=((x?3.2:2.75)+this.ollieCharge*(x?1.85:1.45))*(1-.14*v),this.ollieCharge=0):this.ollieCharge=Math.max(0,this.ollieCharge-e*6),this.prevJumpHeld=s.jump,this.airborne){this.airTime+=e;const C=this.jumpFlightHill?7.6:this.halfpipeAir?11.8:this.gravity;this.vel.y-=C*e;const B=this.jumpFlightHill?.015:.05;if(this.vel.x=this.vel.x*Math.exp(-B*e)+this.weatherWindX*.08*e,this.vel.z=this.vel.z*Math.exp(-B*e)+this.weatherWindZ*.08*e,this.jumpFlightHill){const H=this.jumpFlightHill;this.jumpFlightDistM=Math.max(0,(this.pos.x-H.lipX)*H.fx+(this.pos.z-H.lipZ)*H.fz)}if(!!!(s.shiftMod&&(s.tuck||s.brake)||s.flipFwd||s.flipBack)&&!this.jumpFlightHill&&this.airTotalFlipDeg>35){const H=Math.round(this.airFlipPitch/(Math.PI*2))*(Math.PI*2),V=Math.max(0,this.pos.y-c),O=this.vel.y<-.5?V/-this.vel.y:1.5;if(Math.abs(H-this.airFlipPitch)<1.35){const _=O<.42?14.5:7.8;this.airFlipPitch=D.lerp(this.airFlipPitch,H,Math.min(1,e*_))}}if(this.railCooldown<=0&&this.airTime>.08){const H=this.park.checkRailGrind(this.pos,this.vel.y);if(H)return this.grinding=!0,this.activeRail=H.rail,this.grindTime=0,this.airborne=!1,this.pos.set(H.snapX,H.snapY,H.snapZ),this.vel.y=0,this.resetTrickAirState(),this.buildTelemetry(0,!1,!1,!f)}}else{this.halfpipeAir=!1;const C=new U(0,-this.gravity,0),B=C.dot(d),N=C.clone().addScaledVector(d,-B);if(h&&h.inPipe&&h.wallEnv>.25){const J=h.onWall?1.06:1;this.vel.addScaledVector(N,e*J);const Q=this.vel.dot(d);this.vel.addScaledVector(d,-Q);const q=this.vel.length();if(l<=.1&&q>1){let rt=0;h.onWall&&h.outwardSpeed<-.8&&q<18.5?rt=(a?3:2.1)*h.wallEnv:!h.onWall&&a&&q<15.5?rt=2:a&&q<13&&(rt=1.4),rt>0&&this.vel.addScaledVector(this.vel,rt*e/q)}const G=this.vel.x*R.x+this.vel.z*R.z,W=this.vel.x*L.x+this.vel.z*L.z,j=h.onWall?D.lerp(1,.28,h.wallU):.85,K=(l>.1?2.2:g?4.8:4.2)*j,$=W*Math.exp(-K*e),Y=Math.abs(W-$)*(l>.1?0:.55);let tt=G+(G>=0?Y:-Y*.4);const st=h.isNatural?.024:.011,it=Math.hypot(tt,$),at=st*this.gravity+.0014*it*it+l*14.5;tt>=0?tt=Math.max(0,tt-at*e):tt=Math.min(0,tt+at*e);const nt=a?20.5:18.2;Math.abs(tt)>nt&&(tt=Math.sign(tt)*D.lerp(Math.abs(tt),nt,e*3.2)),this.vel.x=R.x*tt+L.x*$,this.vel.z=R.z*tt+L.z*$;const ot=Math.hypot(this.vel.x,this.vel.z);if(h.onWall&&h.wallU>.3&&ot>3.5&&Math.abs(o)<.25){let ut=Math.atan2(-this.vel.x,-this.vel.z)-this.headingRad;for(;ut>Math.PI;)ut-=Math.PI*2;for(;ut<-Math.PI;)ut+=Math.PI*2;this.headingRad+=ut*Math.min(1,e*(1.8+h.wallU*2.8))}}else{this.vel.addScaledVector(N,e),a&&w<(g?14.5:11.5)&&this.vel.addScaledVector(R,(g?5.8:3.8)*e);const J=this.vel.x*R.x+this.vel.z*R.z,Q=this.vel.x*L.x+this.vel.z*L.z,q=(l>.1?2:x?4.6:g?7.6:6)*(1-.42*v),G=Q*Math.exp(-q*e),W=Math.abs(Q-G)*(l>.1?0:(x?.18:.3)*(1-.45*v));let j=J+W;const K=Math.hypot(j,G),$=Math.abs(this.edgeAngle)*(this.technique==="carve"?.024:.036)*(1+.65*v),Y=l*(g?14:16.5)*(1+.22*v);this.poleElapsed+=e;const tt=g&&a&&!this.ridingSwitch&&K<16.5?(2.2+2.4*Math.max(0,Math.sin(this.poleElapsed*9.6)))*(1-K/18):0,st=(k+$)*this.gravity+S*K*K+Y;j>=0?j=Math.max(0,j+tt*e-st*e):j=Math.min(0,j+st*e);const it=a?g?32:29:g?26.5:24.5;j>it&&(j=D.lerp(j,it,e*2.5)),this.vel.x=R.x*j+L.x*G,this.vel.z=R.z*j+L.z*G}const H=this.pos.x+this.vel.x*e,V=this.pos.z+this.vel.z*e,_=(this.terrain.getHeight(H,V)-c)/Math.max(.001,e);this.lastSlopeChangeRate=gh(this.terrain,this.pos.x,this.pos.z,c,this.vel.x,this.vel.z);const Z=this.park.queryLipLaunch(this.pos.x,this.pos.z),X=this.park.queryHalfpipeWall(this.pos.x,this.pos.z,this.vel.x,this.vel.z);if(X&&X.onUpperWall&&X.outwardSpeed>3&&(X.wallU>.87||M>0)){this.airborne=!0,this.halfpipeAir=!0,this.airTime=0,this.airStartY=this.pos.y,this.resetTrickAirState();const J=Math.hypot(X.outwardSpeed,Math.max(0,_)),Q=D.clamp(J*.82+M*.55,5,10.4);this.vel.y=Q;const q=D.clamp(X.downPipeSpeed,4.8,12.8),G=D.clamp(1.25+X.outwardSpeed*.16,1.3,2.8);this.vel.x=X.fx*q-X.rx*X.wallSign*G,this.vel.z=X.fz*q-X.rz*X.wallSign*G}else if(M>0)if(this.airborne=!0,this.airTime=0,this.airStartY=this.pos.y,this.resetTrickAirState(),Z.onLip){const J=Math.max(1.2,_);this.vel.y=D.clamp(J+M*.72,3.6,7.6)}else this.vel.y=_*.55+M;else Z.onLip&&w>8.5?this.park.queryLipLaunch(this.pos.x+R.x*1.4,this.pos.z+R.z*1.4).onLip?this.vel.y=_:(this.airborne=!0,this.airTime=0,this.airStartY=this.pos.y,this.resetTrickAirState(),this.vel.y=D.clamp(Math.max(.8,_)+w*.16,2.4,5.4)):this.vel.y-_>4.2&&w>15.5?(this.airborne=!0,this.airTime=0,this.airStartY=this.pos.y,this.resetTrickAirState()):this.vel.y=_}const A=this.pos.x,P=this.pos.z,F=this.airborne?Math.max(0,this.pos.y-c):0,E=this.collisions.move(this.pos,this.vel,e,.55,F);if(E.hitSolid&&E.impactSpeed>17.5&&!this.autoCruise&&(this.wipedOut=!0,this.wipeoutTime=0,this.airborne=!1,this.resetTrickAirState(),this.awardTrick("碰撞摔倒 WIPEOUT","高速撞击障碍物",0,!0)),this.crowdCollider&&!this.wipedOut){const C=this.crowdCollider(this.pos,this.vel,F);C.collided&&(this.collisions.resolve(this.pos,this.vel,.55,F),C.impactSpeed>=12.2&&!this.autoCruise?(this.wipedOut=!0,this.wipeoutTime=0,this.airborne=!1,this.landingImpact=.88,this.resetTrickAirState(),this.awardTrick(C.isPrepSkier?"准备区撞击 WIPEOUT":"雪友碰撞摔倒 WIPEOUT",C.isPrepSkier?"高速冲入出发/山顶准备区":"雪道客流密集 · 未及时避让",0,!0)):C.impactSpeed>=2.2&&(this.landingImpact=Math.max(this.landingImpact,.45),this.lastBanner={id:this.bannerSeq++,title:C.isPrepSkier?"准备区擦碰 PREP ZONE":"雪道擦碰避让 WATCH OUT",subtitle:C.isPrepSkier?"减速通过山顶/道口准备区":"客流密集 · 注意控制车距",points:0,failed:!0},this.bannerTimer=2))}if(this.guardBoundary(e),!this.airborne&&this.weatherPowderDrag>.001){const C=Math.exp(-this.weatherPowderDrag*e);this.vel.x*=C,this.vel.z*=C}const I=this.terrain.getHeight(this.pos.x,this.pos.z);if(this.airHeight=Math.max(0,this.pos.y-I),this.airborne){if(this.pos.y<=I){const C=this.halfpipeAir;this.pos.y=I,this.airborne=!1,this.halfpipeAir=!1,this.landingImpact=Math.min(1,this.airTime*.85);const B=this.park.queryHalfpipeWall(this.pos.x,this.pos.z,this.vel.x,this.vel.z);if(B&&B.onWall){const J=this.terrain.getNormal(this.pos.x,this.pos.z,new U,.75),Q=this.vel.dot(J);Q<0&&(this.vel.addScaledVector(J,-Q),this.vel.multiplyScalar(.94),Math.hypot(this.vel.x,this.vel.z)>3&&(this.headingRad=Math.atan2(-this.vel.x,-this.vel.z))),this.landingImpact*=.65}else v>.15&&(this.landingImpact*=1-.38*v);const N=(this.airFlipPitch%(Math.PI*2)+Math.PI*2)%(Math.PI*2),H=Math.min(N,Math.PI*2-N),V=H>1.38&&this.airTotalFlipDeg>135,O=H<.36&&this.airTotalFlipDeg>=260,_=(this.airSpinYaw%(Math.PI*2)+Math.PI*3)%(Math.PI*2)-Math.PI,Z=Math.abs(_)>Math.PI*.5;if(Z&&!V&&!this.jumpFlightHill&&(this.ridingSwitch=!this.ridingSwitch),this.jumpFlightHill){const J=this.jumpFlightHill,Q=Math.round(Math.max(0,(this.pos.x-J.lipX)*J.fx+(this.pos.z-J.lipZ)*J.fz)*10)/10;this.lastJumpLandingDistM=Q;const q=Q>=J.kPoint,G=Q>=J.hillSize,W=Math.round(Q*28+(q?600:0)+(G?800:0)),j=G?`超越 HS${J.hillSize} 场地纪录！`:q?`超越 K${J.kPoint} 构造点！`:`目标 K${J.kPoint} 构造点 · 滞空 ${this.airTime.toFixed(1)}S`;this.awardTrick(`K${J.kPoint} 跳台着陆 · ${Q.toFixed(1)}M`,j,W),this.jumpFlightHill=null,this.jumpFlightDistM=0}else if(V&&!this.autoCruise)this.wipedOut=!0,this.wipeoutTime=0,this.carveChain=0,this.awardTrick("落地失误 WIPEOUT","未及时松开空翻键回正",0,!0);else if(this.airTime>.42||this.airTotalSpinDeg>130||this.airTotalFlipDeg>240||this.airGrabTime>.15){const J=Math.round(this.airTotalFlipDeg/360),Q=Math.round(this.airTotalSpinDeg/180)*180,q=[];let G=Math.round(this.airTime*300);if(J>=1){const W=this.airFlipSignedDeg<0?"前空翻 FRONTFLIP":"后空翻 BACKFLIP";q.push(J>1?`${J}× ${W}`:W),G+=J*1200}if(Q>=180){const W=Z?this.style==="snowboard"?" SWITCH 反脚":" SWITCH 倒滑":"";q.push(`${Q}°${W}`),G+=Q*2.5+(Z?200:0)}this.airGrabTime>.12&&(q.push(`${this.getGrabName()} 抓板`),G+=Math.round(450+this.airGrabTime*550)),O&&(q.push("PERFECT STOMP"),G+=300),q.length===0&&q.push(C?"U型池腾空 HALFPIPE AIR":f?"BIG AIR 腾空":"野雪飞跃 BACKCOUNTRY AIR"),f||(G=Math.round(G*1.35)),this.awardTrick(q.join(" + "),`滞空 ${this.airTime.toFixed(1)}S · 落差 ${Math.max(1,Math.round(this.airStartY-this.pos.y))}M`,G)}const X=Z?_-Math.sign(_)*Math.PI:_;this.headingRad+=D.clamp(X,-.42,.42),this.resetTrickAirState(),this.airTime=0}}else if(this.pos.y=I,!this.grinding&&!this.wipedOut&&f&&w>11.8&&l<.08&&Math.abs(this.edgeAngle)>.46){const C=this.edgeAngle>0?1:-1;if(this.carveDecaySec=2.8,C===this.carveActiveSign)this.carveHoldSec+=e;else{if(this.carveHoldSec>=.46&&(this.carveChain++,this.carveChain>=2)){const B=150+Math.min(8,this.carveChain)*65;this.awardTrick(`完美换刃 PERFECT CARVE ×${this.carveChain}`,`立刃 ${Math.round(Math.abs(this.edgeAngle)*52)}° · 节奏刻滑心流`,B)}this.carveActiveSign=C,this.carveHoldSec=e}}else this.carveDecaySec-=e,this.carveDecaySec<=0&&(this.carveChain=0,this.carveHoldSec=0,this.carveActiveSign=0);return this.totalDistanceM+=Math.hypot(this.pos.x-A,this.pos.z-P),this.buildTelemetry(l,a,!1,!f)}buildTelemetry(t,s,e,i){const n=this.terrain.getNormal(this.pos.x,this.pos.z,this.normalTmp),o=D.radToDeg(Math.acos(D.clamp(n.y,-1,1)));let r=this.activeTrail,a=95;const l=Math.floor(this.pos.x/this.trailGridCell),c=Math.floor(this.pos.z/this.trailGridCell);for(let v=-1;v<=1;v++)for(let b=-1;b<=1;b++){const k=this.trailGrid.get(`${l+v},${c+b}`);if(k)for(let S=0;S<k.length;S++){const T=k[S],z=Math.hypot(T.x-this.pos.x,T.z-this.pos.z);z<a&&(a=z,r=T.trail)}}const h=Math.hypot(this.vel.x,this.vel.z),u=this.pos.y+this.terrain.meta.baseElev,d=(D.radToDeg(-this.headingRad)%360+360)%360,m=!!(r&&(r.name.includes("PARK")||r.name.includes("公园")||r.pisteType==="snow_park"||r.pisteType==="ski_jump"||r.pisteType==="halfpipe")),f=!!(r&&r.grooming!=="backcountry"&&a<Math.max(24,r.width*.65)),p=!m&&!f&&(!!(r&&r.grooming==="backcountry"&&a<85)||i&&a>34);let g="",x=0;if(this.grinding&&this.activeRail)g=`${this.activeRail.name} · ${this.grindTime.toFixed(1)}S`,x=Math.round(450+this.grindTime*550);else if(this.onJumpInrun)g=`K${this.onJumpInrun.kPoint} 高架助滑道 · [SPACE] 起跳`,x=0;else if(this.jumpFlightHill&&this.airborne)g=`K${this.jumpFlightHill.kPoint} 空中滑翔 · ${this.jumpFlightDistM.toFixed(1)}M`,x=Math.round(this.jumpFlightDistM*28);else if(this.airborne&&this.airTime>.15){const v=[];this.airTotalFlipDeg>110&&v.push(this.airFlipSignedDeg<0?"前空翻 FRONTFLIP":"后空翻 BACKFLIP"),this.airTotalSpinDeg>100&&v.push(`${Math.round(this.airTotalSpinDeg/90)*90}°`),this.grabbing&&v.push(this.getGrabName()),g=v.length>0?v.join(" + "):`AIR ${this.airTime.toFixed(1)}S`,x=Math.round(this.airTime*300+this.airTotalSpinDeg*2+this.airTotalFlipDeg*3.2+this.airGrabTime*500)}else if(this.buttering>.25){const v=this.preferredStance==="goofy"!==this.ridingSwitch,b=this.butterSpinDir*(v?-1:1)>0?"FS":"BS";this.style==="ski"?g=["NOSE BUTTER 压板头","TAIL WHEELIE 翘板头","SCISSOR 单脚剪刀腿","POLE-POP 点杖弹跳"][this.butterVariant]:g=[`${b} NOSE PRESS 压板头`,`${b} TAIL WHEELIE 翘板头`,`${b} TRIPOD 三点摸雪`,`${b} NOLLIE POP 点板弹跳`][this.butterVariant],x=this.butterVariant>=2?420:360}const w=this.preferredStance==="goofy"!==this.ridingSwitch?"goofy":"regular";return{speedKmh:Math.round(h*3.6),elevationM:Math.round(u),slopeDeg:Math.round(o*10)/10,verticalDroppedM:Math.max(0,Math.round(this.startElevationM-u)),distanceM:Math.round(this.totalDistanceM),edgeAngleDeg:Math.round(Math.abs(this.edgeAngle)*52),airborne:this.airborne,airTimeSec:Math.round(this.airTime*10)/10,grinding:this.grinding,buttering:this.buttering>.35,wipedOut:this.wipedOut,inBackcountry:p,inPark:m,ollieCharge:this.ollieCharge,liveTrickText:g,liveTrickPoints:x,totalScore:this.totalScore,comboMultiplier:this.comboMultiplier,lastBanner:this.lastBanner,currentTrailName:a<85&&r?r.name:`${this.resortShortName}野雪区 BACKCOUNTRY`,currentTrailDiff:a<85&&r?r.difficulty:"expert",headingDeg:Math.round(d),posX:this.pos.x,posZ:this.pos.z,carvingIntensity:Math.abs(this.edgeAngle)*Math.min(1,h/16),brakingIntensity:t*Math.min(1,h/8),tucking:s,airFlipDeg:this.airborne&&this.airTotalFlipDeg>35?Math.round((D.radToDeg(this.airFlipPitch)%360+360)%360):0,stompReady:(()=>{if(!this.airborne||this.airTotalFlipDeg<=35)return!0;const v=(this.airFlipPitch%(Math.PI*2)+Math.PI*2)%(Math.PI*2);return Math.min(v,Math.PI*2-v)<.95})(),carveChain:this.carveChain,ridingSwitch:this.ridingSwitch,effectiveStance:w}}}const ge=[[-1.78,.002,-.24,.94,0],[-1.24,.034,-.16,1.03,.88],[-.92,.036,.12,.98,.9],[-.56,.005,.42,.56,.74],[.48,.005,-.42,.58,.72],[.92,.036,-.12,.98,.9],[1.24,.034,.16,1.03,.88],[1.78,.002,.24,.94,0]],Us=384,Pe=ge.length*2,jo=3,qe=Pe*2+jo*5,zh=(ge.length-1)*12+jo*12;function Ms(y){let t=Math.imul(y^y>>>16,2146121005);return t=Math.imul(t^t>>>15,2221713035),((t^t>>>16)>>>0)/4294967296}const zn=[1,.16,-.83,-.31,.14],An=[.12,-.92,-.28,1,-.23];class Ah{constructor(t){this.terrain=t;const s=new kt,e=new Float32Array(Us*qe*4),i=[];for(let n=0;n<Us*qe;n++){const o=n%qe;if(o>=2*Pe){const c=(o-2*Pe)%5;c===0&&i.push(n,n+1,n+4,n+1,n+2,n+4,n+2,n+3,n+4,n+3,n,n+4),c===4?e.set([.974,.98,1,2],n*4):e.set([.69,.76,.87,1.012],n*4);continue}const r=o%ge.length,[,,,a,l]=ge[r];e.set([a*.77,a*.84,a*.88,l],n*4),n%qe<Pe&&r<ge.length-1&&i.push(n,n+1,n+Pe,n+Pe,n+1,n+Pe+1)}s.setIndex(i),s.setAttribute("position",this.position.setUsage(ee)),s.setAttribute("normal",this.normal.setUsage(ee)),s.setAttribute("color",new yt(e,4)),s.setDrawRange(0,0),this.mesh=new et(s,new ct({vertexColors:!0,transparent:!0,roughness:.97,depthWrite:!1,side:Wt,forceSinglePass:!0,polygonOffset:!0,polygonOffsetFactor:-1})),this.mesh.material.onBeforeCompile=n=>{n.uniforms.uSnowBits={value:As()},n.fragmentShader=`uniform sampler2D uSnowBits;
`+n.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        vec3 flake = texture2D(uSnowBits,vTlWorldPos.xz*.69).rgb;
        float patchWear = texture2D(uSnowBits,vTlWorldPos.xz*.056).g;
        float crumble = smoothstep(.31,.66,flake.g*.54+patchWear*.46);
        float grains = texture2D(uSnowBits,vTlWorldPos.xz*1.93).g;
        diffuseColor.rgb *= .76+.26*flake.r+.26*grains;
        float breakup=smoothstep(.19,.64,grains*.55+crumble*.45);
        float crumbs=smoothstep(.36,.68,patchWear*.5+grains*.29+flake.r*.21);
        float compact=diffuseColor.a*(.34+.62*crumbs)*(.54+.66*breakup);
        float loose=smoothstep(1.01,1.62,diffuseColor.a+.25*(crumble-.5)+.48*(grains-.51));
        loose*=.72+.30*flake.r;
        diffuseColor.a=mix(min(compact,.88),min(loose,.96),step(1.,diffuseColor.a))
          *(1.-smoothstep(24.,96.,length(vViewPosition)));
      `).replace("#include <opaque_fragment>",`
        // Narrow triangles may nearly graze the camera at a high edge
        // angle. Reject non-finite samples before alpha compositing.
        if(!all(greaterThanEqual(outgoingLight,vec3(0.))))discard;
        #include <opaque_fragment>`)},this.mesh.receiveShadow=!0,this.mesh.frustumCulled=!1,this.mesh.userData.noAO=!0}mesh;last=new U;slope=new U;edge=new Float32Array(Pe*6);coverage=new Float32Array(Pe);position=new yt(new Float32Array(Us*qe*3),3);normal=new yt(new Float32Array(Us*qe*3),3);cursor=0;count=0;connected=!1;runLength=0;style;break(){this.connected=!1,this.runLength=0}clear(){this.terrain.imprint?.clear(),this.break(),this.count=this.cursor=0,this.mesh.geometry.setDrawRange(0,0)}stamp(t,s,e,i,n=0,o=-.12,r=.12,a=0){this.style!==e&&this.break(),this.style=e;const l=this.last.distanceToSquared(t);if(this.connected&&l<.04)return;const c=this.connected&&l<25,h=this.cursor*qe,u=Math.sqrt(l),d=this.runLength;this.runLength=c?d+u:0;const m=this.mesh.geometry.getAttribute("color"),f=Math.cos(s),p=-Math.sin(s),g=e==="ski",x=D.clamp(a,0,1),w=Math.tanh(Math.abs(n)*3.6),v=c?Math.abs((t.x-this.last.x)*f+(t.z-this.last.z)*p)/u:0;this.terrain.imprint?.stamp(t.x,t.z,f,p,g,o,r,n,v,i,c,x);const b=ji(t.x,t.z),k=.39*Math.sin(t.x*13.7+t.z*21.3)+1.22*(b-.5),S=((g?.044:.086)*(1-.74*w)*(1+.4*k)+Math.min(g?.088:.185,v*(g?.24:.42)))*(1+.88*x),T=(g?.038:.113)*Math.tanh(n*4.2),z=this.terrain.getNormal(t.x,t.z,this.slope,.34),R=this.terrain.getHeight(t.x,t.z),L=Math.abs(R-t.y)<.25;for(let M=0;M<Pe;M++){const[A,P,F]=ge[!g&&M>=ge.length?0:M%ge.length],E=Math.tanh(n*4)*(g?M<ge.length?1:-1:0),I=Math.max(0,-A*Math.tanh(n*3.1)),C=Math.sin(t.z*1.65+t.x*1.35+A*1.1+(M<ge.length?0:2.1)),B=Math.sin(t.z*5.2+t.x*4.1+A*2.4),N=I*(.014+.058*i+.068*v+.052*x)*(.55+.75*b)*(1+.18*C),H=A*(S*(1+.22*E+.09*C)+N),V=g?(M<ge.length?o:r)+T*.65+H:M<ge.length?T+H:0,O=t.x+f*V,_=t.z+p*V,Z=L?this.terrain.getHeight(O,_):t.y-(z.x*f+z.z*p)*V/Math.max(.25,z.y),X=Math.min(2.85,(1+.36*i+.14*k+.4*I)*(1+1.55*x)),J=Z+P*X*(1+.06*C),Q=h+M,q=Q+Pe,G=M*6,W=ge[M%ge.length][4]*(g?.92:.9)*D.clamp(.74+.38*E+.16*B+.36*k+.3*i+.42*I+.54*v+.5*x,.24,1.5)*D.smoothstep(this.runLength,0,1.8);c&&(m.setW(Q,this.coverage[M]),m.setW(q,W),this.position.setXYZ(Q,this.edge[G],this.edge[G+1],this.edge[G+2]),this.normal.setXYZ(Q,this.edge[G+3],this.edge[G+4],this.edge[G+5])),this.coverage[M]=W,this.edge[G]=O,this.edge[G+1]=J,this.edge[G+2]=_;const j=1+.3*x,K=z.x+f*F*j,$=z.z+p*F*j,Y=1/Math.hypot(K,z.y,$);this.edge[G+3]=K*Y,this.edge[G+4]=z.y*Y,this.edge[G+5]=$*Y,c&&(this.position.setXYZ(q,O,J,_),this.normal.setXYZ(q,this.edge[G+3],this.edge[G+4],this.edge[G+5]))}if(c){const M=n<0?1:-1,P=(g?M<0?o:r:0)+T*(g?.65:1),F=Math.min(1,i*.45+v*1.41+w*.69+.35*x),E=D.smoothstep(F,.08,.8),I=Math.imul(Math.floor(t.x*53),2654435761)^Math.imul(Math.floor(t.z*53),1597334677);for(let C=0;C<jo;C++){const B=I+11*C,N=Ms(B),H=Ms(B+1),V=Ms(B+2),O=Ms(B+3)*6.283185,_=Math.cos(O),Z=Math.sin(O),X=P+M*(S*(.82+.72*Ms(B+4))+(.01+.18*H*H)*F),J=D.lerp(this.last.x,t.x,V)+f*X,Q=D.lerp(this.last.z,t.z,V)+p*X,q=this.terrain.getHeight(J,Q),G=E*(.012+.042*N*N)*(.54+.32*b+.36*Ms(B+5))*(1+.28*x);for(let W=0;W<5;W++){const j=h+Pe*2+5*C+W,K=zn[W]*_-An[W]*Z,$=An[W]*_+zn[W]*Z,Y=K*f-$*p*(1+.45*H),tt=K*p+$*f*(1+.45*H),it=(W===4?.26+.18*Ms(B+6):-.04)-(z.x*Y+z.z*tt)/Math.max(.25,z.y);this.position.setXYZ(j,J+Y*G,q+it*G,Q+tt*G),this.normal.setXYZ(j,z.x+.38*Y,z.y,z.z+.38*tt)}}}if(this.last.copy(t),this.connected=!0,!!c){m.addUpdateRange(h*4,qe*4),m.needsUpdate=!0;for(const M of[this.position,this.normal])M.addUpdateRange(h*3,qe*3),M.needsUpdate=!0;this.cursor=(this.cursor+1)%Us,this.count=Math.min(Us,this.count+1),this.mesh.geometry.setDrawRange(0,this.count*zh)}}}const mi=1800,To=2200;class Ch{fraction=0;balance=new Float64Array(4);edge=new Float64Array(8);reset(){this.fraction=0,this.balance.fill(0),this.edge.fill(0)}grain(t,s){const e=this.balance;e[0]+=s,e[1]+=.69-.22*t-s,e[2]+=.17+.04*t,e[3]+=.14+.18*t;const i=e[0]>e[1]?0:1,n=e[2]>e[3]?2:3,o=e[i]>e[n]?i:n;return e[o]--,o}choose(t,s,e){const i=this.edge[t]+s;return i>.19+.62*e?(this.edge[t]=i-1,!0):(this.edge[t]=i,!1)}take(t,s,e){const i=Math.min(mi-180,s)*(e?.38:1),n=this.fraction+Math.max(0,t*i),o=Math.floor(n);return this.fraction=n-o,o}}function Rh(y,t){return t===1?180:t===2?y===0?117:63:y===0?101:y===1?51:28}class Dh{constructor(t,s=!1){this.terrain=t,this.mobilePerf=s,s&&(this.activeFlurryCount=260),this.sprayGeo=new kt;for(const[o,r,a]of[["position",3,0],["aVelocity",3,3],["aSize",1,6],["aBirth",1,7],["aLife",1,8],["aSlope",1,9]])this.sprayGeo.setAttribute(o,new qn(this.spray,r,a));this.sprayMat=new Nt({uniforms:{uSnowTime:{value:0},uPreviousView:{value:new vt},uInterval:{value:0},uBufferHeight:{value:720},uTurbulence:{value:As()},uColor:{value:new wt(16773604)},uSunDir:{value:new U(-.9,.08,.25).normalize()},uSunColor:{value:new wt(16748092)},uNightFactor:{value:.36}},vertexShader:`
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
          // Diameter distinguishes crisp groomed ice/snow chips, directional edge-shave sheets, and thick buoyant powder clouds.
          float grain=1.-step(.092,aSize);
          float sheet=step(.092,aSize)-step(.14,aSize);
          float clump=step(.05,aSize)*grain;
          float billow=smoothstep(.24,.38,aSize);
          // A suspended cloud takes longer to form than a broken chip.
          // Fade near the base before the cloud crosses the ski silhouette.
          float formation=smoothstep(.001,.084-.065*grain-.052*sheet-.025*billow,age);
          vAlpha=(1.-smoothstep(.095+.08*billow,.97,t))*formation*(.112+.415*grain+.147*sheet+.115*billow);
          vSwirl = vec2(aLife*9.17+t*.043,aSize*10.31+t*.14);
          float seed=fract(127.33*aLife+159.2*aSize);
          vIce=vec4(grain,seed,clump,smoothstep(.012,.29,age));
          vAlpha*=mix(1.,mix(.34+.61*seed,.94,clump),grain);
          // Integrate in a local tangent plane. Thick off-piste powder clouds stay cohesive and
          // cascade in a dense waist-high billowing wave (never detaching into stray cotton balls),
          // while groomed chips fly crisp, low & ballistic!
          float drag=mix(mix(2.81,2.25,billow),1.21,grain)+.54*fract(73.*aLife)+2.32*sheet;
          float g=mix(mix(3.21,2.45,billow),9.81,grain)+2.55*sheet;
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
          float eddyScale=1.+.28*billow;
          travel.xz+=volume*age*eddyScale*vec2(.39+.94*swirl,-.27+.87*cos(8.*age+dot(position.xz,vec2(1.71,2.39))));
          travel.y=aSlope*run+max(lift,rebound)+volume*(.043+.091*t+.047*swirl+.11*billow*smoothstep(0.,.65,t));
          vAlpha*=1.-smoothstep(.015,mix(.18+.10*billow,.073,grain)+.25*flight,sink);
          vAlpha*=mix(.85+.20*billow,1.25,grain);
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
          // Project metres with this camera's focal length. Small groomed grains
          // pick up sharp glints while deep off-piste powder clouds billow into a cohesive soft wave!
          float grow = mix(.56+.37*sheet+(1.61-.49*sheet+.45*billow)*smoothstep(0.,.78,t),1.-.21*t+.33*clump*vIce.w,grain);
          float focal=.5*uBufferHeight*projectionMatrix[1][1];
          float diameter=aSize*grow*focal/max(1.65,-mvPos.z);
          float trail=min(length(sweep),mix(4.,9.,grain));
          float span=min(74.+26.*billow,diameter+trail);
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
      `,transparent:!0,depthWrite:!1});const e=new Ps(this.sprayGeo,this.sprayMat);e.frustumCulled=!1,this.group.add(e),this.tracks=new Ah(t),this.group.add(this.tracks.mesh);for(let o=0;o<To;o++)this.flurryPositions[o*3]=(Math.random()-.5)*90,this.flurryPositions[o*3+1]=Math.random()*44,this.flurryPositions[o*3+2]=(Math.random()-.5)*90;this.flurryGeo=new kt,this.flurryGeo.setAttribute("position",new yt(this.flurryPositions,3));const i=vi("#ffffff","rgba(235,245,255,0.5)"),n=new js({color:16777215,map:i,size:.22,sizeAttenuation:!0,transparent:!0,opacity:.52,depthWrite:!1});this.flurryMat=n,this.flurryGeo.setDrawRange(0,this.activeFlurryCount),this.flurryPoints=new Ps(this.flurryGeo,n),this.flurryPoints.frustumCulled=!1,this.group.add(this.flurryPoints)}group=new Mt;spray=new Yn(new Float32Array(mi*10),10).setUsage(ee);snowTime=0;lastView=new vt;lastExposure=-1;guestCarry=new Float32Array(3);gustSeed=42793;gust(){return this.gustSeed=Math.imul(this.gustSeed,1664525)+1013904223>>>0,this.gustSeed/4294967296}lastExpiry=0;sprayGeo;sprayMat;sprayCursor=0;uploadStart=0;tracks;right=new U;emission=new U;bedNormal=new U;wake=0;budget=new Ch;velocity=new U;flurryPositions=new Float32Array(To*3);flurryGeo;flurryMat;flurryPoints;activeFlurryCount=650;flurryWindX=-1.6;flurryFallY=-2.2;flurryWindZ=.8;mobilePerf;setWeather(t){const s=D.degToRad(t.windDirDeg),e=Math.max(1.5,t.windKmh/3.6);t.condition==="clear"?(this.activeFlurryCount=240,this.flurryMat.size=.17,this.flurryMat.opacity=.36,this.flurryFallY=-1.3,this.flurryWindX=-Math.sin(s)*e*.45,this.flurryWindZ=-Math.cos(s)*e*.45):t.condition==="light_snow"?(this.activeFlurryCount=1150,this.flurryMat.size=.24,this.flurryMat.opacity=.62,this.flurryFallY=-2.5,this.flurryWindX=-Math.sin(s)*e*.65,this.flurryWindZ=-Math.cos(s)*e*.65):t.condition==="heavy_snow"?(this.activeFlurryCount=To,this.flurryMat.size=.34,this.flurryMat.opacity=.82,this.flurryFallY=-4.2,this.flurryWindX=-Math.sin(s)*e*.85,this.flurryWindZ=-Math.cos(s)*e*.85):(this.activeFlurryCount=1650,this.flurryMat.size=.26,this.flurryMat.opacity=.68,this.flurryFallY=-1.9,this.flurryWindX=-Math.sin(s)*Math.max(9.5,e*1.15),this.flurryWindZ=-Math.cos(s)*Math.max(9.5,e*1.15)),this.flurryGeo.setDrawRange(0,this.activeFlurryCount)}expose(t,s,e){const i=this.sprayMat.uniforms,n=e-this.lastExposure;i.uBufferHeight.value=s,i.uInterval.value=n>0&&n<.08?n:0,i.uPreviousView.value.copy(this.lastView),this.lastView.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this.lastExposure=e}clearTracks(){this.budget.reset(),this.guestCarry.fill(0),this.wake=this.lastExpiry=this.snowTime=0,this.sprayCursor=this.uploadStart=0,this.spray.array.fill(0),this.spray.clearUpdateRanges(),this.spray.addUpdateRange(0,this.spray.array.length),this.spray.needsUpdate=!0,this.sprayGeo.setDrawRange(0,0),this.tracks.clear()}breakTrack(){this.wake=0,this.tracks.break()}setTint(t,s,e,i){this.sprayMat.uniforms.uColor.value.setHex(t),s&&this.sprayMat.uniforms.uSunDir.value.copy(s),e&&this.sprayMat.uniforms.uSunColor.value.copy(e),i!==void 0&&(this.sprayMat.uniforms.uNightFactor.value=i)}spawnParticle(t,s,e,i,n,o=0){const r=this.spray.array,a=this.sprayCursor*10;this.sprayCursor=(this.sprayCursor+1)%mi,t.toArray(r,a),s.toArray(r,a+3),r[a+6]=e,r[a+7]=this.snowTime-n,r[a+8]=i,r[a+9]=o,this.lastExpiry=Math.max(this.lastExpiry,this.snowTime+i-n)}guestWake(t,s,e,i,n,o,r,a){s=Math.min(.05,s);const l=e.elements,c=Math.min(31,Math.hypot(i,n)),h=Math.min(1,Math.abs(i*l[0]+n*l[2])*.29),u=Math.min(1,Math.abs(o)+h*.56),d=ji(l[12],l[14]),m=c*(8+14*u)*(.58+.84*d),f=this.guestCarry[t]+s*Math.min(Rh(t,a),m)*(this.mobilePerf?.42:1),p=Math.floor(f);this.guestCarry[t]=f-p;for(let g=0;g<p;g++){const x=s*(g+.5)/p,w=this.gust()<.5+.47*u?o>0?-1:1:o>0?1:-1,v=w*(r?.112:.178),b=(r?.32:.43)+.39*this.gust(),k=l[12]+v*l[0]+b*l[8]-i*x,S=l[14]+v*l[2]+b*l[10]-n*x;this.emission.set(k,this.terrain.getHeight(k,S)+.031,S);const T=this.gust(),z=T<.36,R=T>.68,L=w*(.38+this.gust())*(.88+c*u*.39)*(z?.57:1),M=-c*((z?.41:.1)+.25*this.gust()),A=L*l[1]+M*l[9];this.velocity.set(L*l[0]+M*l[8],.33+(.61+u*1.34)*this.gust()*(.63+.75*d),L*l[2]+M*l[10]),this.spawnParticle(this.emission,this.velocity,z?.097+.04*this.gust():R?.204+.26*this.gust():.014+.057*this.gust(),z?.28+.112*this.gust():.41+.31*this.gust(),x-s,A)}}fallSpray(t,s,e,i,n,o){if(i<.01)return;const r=Math.hypot(s,e);if(r<.21)return;const a=t.elements,l=a[12]+a[4]*.39*i,c=a[14]+a[6]*.39*i,h=this.terrain.getHeight(l,c),u=Math.min(this.mobilePerf?9:24,Math.floor(n*r*(42+78*i)+Math.random()));for(let d=0;d<u;d++){const m=(Math.random()-.5)*(.3+.84*i),f=n*(d+.5)/u,p=(Math.random()-.46-o*.12)*(1.74+.37*r),g=Math.random()<.42;this.emission.set(l+a[10]*m-s*f,h+.066+Math.random()*.072,c-a[8]*m-e*f),this.velocity.set(s*.23+a[10]*p,.22+Math.random()**1.78*(1.05+.18*r),e*.23-a[8]*p),this.spawnParticle(this.emission,this.velocity,g?.18+Math.random()*.29:.014+Math.random()*.035,g?.39+Math.random()*.28:.26+Math.random()*.11,f)}}update(t,s,e,i,n,o,r,a,l,c,h,u=!1,d=-.12,m=.12,f=0){const p=Math.min(t,.05);this.snowTime+=p,this.sprayMat.uniforms.uSnowTime.value=this.snowTime;const g=this.uploadStart;if(h&&(!a||u)){const v=Math.hypot(i.x,i.z),b=u?0:D.clamp(f,0,1),k=Math.abs(o)*1.35+r*2.8+l*3.4+(u?2:0),S=Math.abs(i.x*Math.cos(n)-i.z*Math.sin(n)),T=Math.min(1,.19*S+k*1.14+Math.min(.108,v*.007)+.22*b),z=Math.min(1,T*.74+l+r*.45+.26*b);this.wake+=(z-this.wake)*(1-Math.exp(-p*(z>this.wake?17:5.2)));const R=ji(e.x,e.z),L=(.37+.89*R)*(1+.55*b),M=D.clamp(.47*this.wake+.41*T+.13*L,.055,1),A=1.12+.8*b,P=this.budget.take(p,v>1.8?v*(22+M*164)*L*A:0,this.mobilePerf),F=this.right.set(Math.cos(n),0,-Math.sin(n)),E=-Math.tanh(6.2*o),I=this.emission,C=this.velocity,B=Math.sin(n)*.61,N=Math.cos(n)*.61,H=this.terrain.getHeight(e.x+B,e.z+N),V=Math.min(1,T+.19+.29*this.wake),O=this.terrain.getNormal(e.x,e.z,this.bedNormal,.72),_=-(O.x*F.x+O.z*F.z)/Math.max(O.y,.37),Z=-(O.x*i.x+O.z*i.z)/Math.max(O.y,.37),X=.013+.082*T+.023*R+.045*b,J=Math.tanh(o*3.7),Q=((.84+.48*v)*(.32+.7*V)+.66*S)*(1-.14*b),q=(.26+1.46*T+.92*r+1.52*l)*(1+.36*b),G=.86+.22*Math.sin(5.21*e.x+2.17*e.z)+.37*R;for(let W=0;W<P;W++){let j=this.budget.grain(this.wake,X),K=!1;if(b>.15){const St=Math.random();j===1&&St<b*.8?j=St<b*.18?0:3:j===2&&St<b*.52&&(j=3),j===3&&Math.random()<.3*b&&(K=!0)}else j===3&&Math.random()<.45&&(j=Math.random()<.58?1:2);const $=j<2,Y=j===0,tt=j===2,st=j===3&&b>.15,it=K?Math.random()<.5?1:-1:this.budget.choose(j,.5+.455*T*E,Math.random())?1:-1,at=c==="ski"?(this.budget.choose(4+j,.5+.38*T*E,Math.random())?m:d)+.036*J:.106*J+it*(.1*(1-Math.abs(J))+(K?.14:0)),nt=p*(W+.5)/P,ot=Math.random(),rt=K?D.lerp(-.85,-.15,ot):D.lerp($?-.5:tt?.04:.45,c==="ski"?1.35:1.22,ot*(1+(.76*T+.22)*(1-ot)));I.set(e.x+B*rt+at*F.x-nt*i.x,e.y+(H-e.y)*Math.max(-.4,rt)+_*at+.026+(st?.06*Math.random():Math.random()*.038)-nt*Z,e.z+N*rt+at*F.z-nt*i.z);const ut=Math.random(),lt=.48+.21*R+.16*Math.sin(5.28*I.z+3.16*I.x),ft=Q*G*(K?.52+ut*.58:$?(.38+ut*1.22)*(Y?.68:1):tt?.46*lt+.38*ut:st?.44+ut*(.34+.38*T):lt+ut*(.17+.37*T)),dt=(tt?.52:st?.3:.17)+Math.random()*($?.32:st?.24:.144),pt=Z*dt+_*it*ft,Pt=st?K?.96:1.06:Y?.86+.25*b:$?1.38:tt?.62:.72;C.set(i.x*dt+F.x*it*ft,.18+(.16+Math.random()**1.72)*(.58+q)*(.65+.5*ut)*L*Pt,i.z*dt+F.z*it*ft);const bt=Y?.052+Math.random()**2.2*(.032+.026*b):$?.005+Math.random()**1.75*.024:tt?.096+Math.random()*.042:st?.24+Math.random()**1.2*(.18+.16*M*b):.142+Math.random()**1.4*(.13+.18*M),gt=$?.24+Math.random()*.32:tt?.24+Math.random()*.16:st?.56+Math.random()*.48:.42+Math.random()*.38;this.spawnParticle(I,C,bt,gt,nt,pt)}u?this.tracks.break():this.tracks.stamp(e,n,c,Math.min(1,k+.35*b),o,d,m,b)}else this.tracks.break();if(g!==this.sprayCursor&&(this.sprayCursor<g?(this.spray.addUpdateRange(g*10,(mi-g)*10),this.sprayCursor&&this.spray.addUpdateRange(0,this.sprayCursor*10)):this.spray.addUpdateRange(g*10,(this.sprayCursor-g)*10),this.spray.needsUpdate=!0,this.uploadStart=this.sprayCursor),this.sprayGeo.setDrawRange(0,this.snowTime<this.lastExpiry?mi:0),!this.activeFlurryCount)return;const x=90,w=x*.5;for(let v=0;v<this.activeFlurryCount;v++){const b=v*3;this.flurryPositions[b]+=this.flurryWindX*p,this.flurryPositions[b+1]+=this.flurryFallY*p,this.flurryPositions[b+2]+=this.flurryWindZ*p;let k=this.flurryPositions[b]-s.x,S=this.flurryPositions[b+1]-s.y,T=this.flurryPositions[b+2]-s.z;Math.abs(k)>w&&(k-=x*Math.round(k/x)),Math.abs(S)>24&&(S-=48*Math.round(S/48)),Math.abs(T)>w&&(T-=x*Math.round(T/x)),this.flurryPositions[b]=s.x+k,this.flurryPositions[b+1]=s.y+S,this.flurryPositions[b+2]=s.z+T}this.flurryGeo.attributes.position.needsUpdate=!0}}class Cn{constructor(t=!1){this.waiting=t}x=0;z=0;vx=0;vz=0;goalX=0;goalZ=0;yaw=0;tilt=0;lastX=0;lastZ=0;down=0;radius=.82;mobility=1;frame=-1}class Lh{group=[];size=0;frame=0;dt=0;restore=0;scratch=new U;velocity=new U;begin(t){this.size=0,this.frame++,this.dt=Math.min(t,.06),this.restore=Math.exp(-1.63*this.dt)}plan(t,s,e,i,n,o){const r=s-t.goalX,a=e-t.goalZ,l=t.frame===this.frame-1&&r*r+a*a<16,c=l?this.restore:0;t.lastX=t.x,t.lastZ=t.z,t.x=s+(t.x-t.goalX)*c,t.z=e+(t.z-t.goalZ)*c,t.goalX=s,t.goalZ=e;const h=l&&this.dt>1e-4?1/this.dt:0;t.vx=r*h,t.vz=a*h,t.yaw=i,t.tilt=n,t.down=o,t.radius=(t.waiting?.735:.865)+.56*o,t.mobility=(t.waiting?.19:1)*(1-.81*o),t.frame=this.frame,this.group[this.size++]=t}solve(t){const s=this.group,e=this.size,i=this.dt;s.length=e,s.sort(Rn);let n=!1;for(let o=0;o<e;o++){const r=s[o];for(let a=o+1;a<e;a++){const l=s[a],c=l.x-r.x,h=l.z-r.z;if(c>29)break;if(Math.abs(h)>29)continue;c*c+h*h<12&&(n=!0);const u=l.vx-r.vx,d=l.vz-r.vz,m=-(c*u+h*d)/(.001+u*u+d*d);if(m<=0||m>.62)continue;let f=c+m*u,p=h+m*d;const g=r.radius+l.radius+.63;if(f*f+p*p>g*g)continue;let x=Math.hypot(f,p);if(x<.025){const v=Math.hypot(u,d)||1;f=d/v,p=-u/v,x=1}const w=Math.min(i*5.3,(g-x)*i*2.25/Math.max(.19,m));Po(r,l,f*w/x,p*w/x)}}for(let o=0;o<10;o++){let r=!1;if(n){s.sort(Rn);for(let a=0;a<e;a++){const l=s[a];for(let c=a+1;c<e;c++){const h=s[c],u=h.x-l.x,d=h.z-l.z;if(u>4.5)break;const m=u*u+d*d,f=l.radius+h.radius;if(!(m>=(f-.001)**2)){if(m<1e-9)Po(l,h,f,0);else{const p=f/Math.sqrt(m)-1;Po(l,h,u*p,d*p)}r=!0}}}}if(t)for(const a of s){if(!t.inBuilding(a.x,a.z,.69))continue;const l=this.scratch.set(a.x,0,a.z);t.resolve(l,this.velocity.setScalar(0),.71),a.x=l.x,a.z=l.z,n=r=!0}if(!r)break}if(i>1e-4)for(const o of s){if(o.waiting||o.down>0)continue;const r=o.x-o.lastX,a=o.z-o.lastZ;if(r*r+a*a>16||r*r+a*a<4e-5)continue;const l=Math.atan2(-r,-a)-o.yaw;o.yaw+=D.clamp(Math.sin(l)*.72,-.36,.36)}}}function Rn(y,t){return y.x-t.x}function Po(y,t,s,e){const i=y.mobility/(y.mobility+t.mobility);y.x-=i*s,y.z-=i*e,t.x+=(1-i)*s,t.z+=(1-i)*e}const Fe=576,Gs=16,ci=Fe*Gs;function zo(y){let t=Math.max(0,Math.min(255,Math.floor(128+y*56)));return t=(t|t<<8)&61455,t=(t|t<<4)&798915,(t|t<<2)&2396745}function Ii(y,t,s,e,i,n,o,r){const a=n>=0?0:3,l=o>=0?1:4,c=r>=0?2:5,h=Math.abs(n),u=Math.abs(o),d=Math.abs(r);let m=0;for(let f=0;f<6;f++,t+=6){const p=f?s[e+f-1]:i;p>0?m+=p*(h*y[t+a]+u*y[t+l]+d*y[t+c]):p<0&&(m-=p*(h*y[t+3-a]+u*y[t+5-l]+d*y[t+7-c]))}return m+2e-6}class Fh{plane=new U;probes=[];radius=0;constructor(t){for(const{geo:s}of t){const e=[s.attributes.position,...s.morphAttributes.position],i=e[0],n=s.attributes._touring,o=[[],[],[],[]],r=new Uint32Array(i.count);for(let a=0;a<i.count;a++){const l=i.getX(a),c=i.getY(a),h=i.getZ(a);r[a]=zo(l)|zo(c)<<1|zo(h)<<2,o[(c<.32?0:1)+(n?.getX(a)>.5?2:0)].push(a)}for(const[a,l]of o.entries()){if(!l.length)continue;l.sort((d,m)=>r[d]-r[m]);const c=new Float32Array(l.length*18),h=new Float32Array(Math.ceil(c.length/Fe)*36).fill(-1/0),u=new Float32Array(Math.ceil(c.length/ci)*36).fill(-1/0);for(let d=0;d<l.length;d++){const m=l[d],f=d*18,p=Math.floor(f/Fe)*36;for(let g=0;g<6;g++){const x=e[g],w=f+g*3;c[w]=x.getX(m),c[w+1]=x.getY(m),c[w+2]=x.getZ(m);const v=c[w]+(g?c[f]:0),b=c[w+1]+(g?c[f+1]:0),k=c[w+2]+(g?c[f+2]:0),S=p+6*g;h[S]=Math.max(h[S],v),h[S+3]=Math.max(h[S+3],-v),h[S+1]=Math.max(h[S+1],b),h[S+4]=Math.max(h[S+4],-b),h[S+2]=Math.max(h[S+2],k),h[S+5]=Math.max(h[S+5],-k),this.radius=Math.max(this.radius,v*v+b*b+k*k)}}for(let d=0;d<h.length;d++){const m=Math.floor(d/(Gs*36))*36+d%36;u[m]=Math.max(u[m],h[d])}this.probes.push({foot:!(a&1),pack:a>=2,points:c,bounds:h,parents:u,tip:0,contact:0})}}}tip(t,s,e,i){const n=s*5,o=t[n],r=t[n+1],a=t[n+2],l=t[n+3],c=t[n+4],h=1-o-r-a-l-c,u=.99+.088*Math.cos(i*13.81),d=.965+.091*Math.sin(i*21.37),m=Math.sin(i*6.13)<=.56;let f=1.08;for(let p=0;p<4;p++){const g=Math.sin(f),x=Math.cos(f);let w=1/0,v=1/0,b=0,k=0,S=0,T=0;for(const z of this.probes){if(m&&z.pack)continue;const{points:R,bounds:L,parents:M}=z,A=-g*u*e,P=-x*d;let F=z.foot?w:v;for(let E=-Fe,I=-36;E<R.length;E+=Fe,I+=36){if(E>=0){if(E%ci===0&&-Ii(M,I/Gs,t,n,h,A,P,0)>F){E+=ci-Fe,I+=36*(Gs-1);continue}if(-Ii(L,I,t,n,h,A,P,0)>F)continue}const C=E<0?z.tip+18:Math.min(E+Fe,R.length);for(let B=E<0?z.tip:E;B<C;B+=18){const N=e*u*(R[B]+o*R[B+3]+r*R[B+6]+a*R[B+9]+l*R[B+12]+c*R[B+15]),H=d*(R[B+1]+o*R[B+4]+r*R[B+7]+a*R[B+10]+l*R[B+13]+c*R[B+16]),V=g*N+x*H;V>=F||(F=V,z.tip=B,z.foot?(w=V,b=N,k=H):(v=V,S=N,T=H))}}}if(Math.abs(v-w)<6e-4||T<=k+.001)break;f=Math.min(1.69,Math.max(.53,Math.atan2(T-k,b-S)))}return f}settle(t,s,e,i){const n=e*5,o=t.elements,r=s[n],a=s[n+1],l=s[n+2],c=s[n+3],h=s[n+4];let u=-1/0;const d=Math.sqrt(this.radius*Math.max(o[0]**2+o[1]**2+o[2]**2,o[4]**2+o[5]**2+o[6]**2,o[8]**2+o[9]**2+o[10]**2)),m=this.plane,f=1-r-a-l-c-h,p=f>=-1e-6&&i.upperPlane?.(o[12],o[14],d+.001,m),g=m.x*o[0]+m.z*o[2]-o[1],x=m.x*o[4]+m.z*o[6]-o[5],w=m.x*o[8]+m.z*o[10]-o[9],v=o[8]*o[8]+o[9]*o[9]+o[10]*o[10]<1;for(const b of this.probes){if(v&&b.pack)continue;const{points:k,bounds:S,parents:T}=b;for(let z=p?-Fe:0,R=p?-36:0;z<k.length;z+=Fe,R+=36){if(p&&z>=0){if(z%ci===0&&m.y+Ii(T,R/Gs,s,n,f,g,x,w)<u){z+=ci-Fe,R+=36*(Gs-1);continue}if(m.y+Ii(S,R,s,n,f,g,x,w)<u)continue}const L=z<0?b.contact+18:Math.min(z+Fe,k.length);for(let M=z<0?b.contact:z;M<L;M+=18){const A=k[M]+r*k[M+3]+a*k[M+6]+l*k[M+9]+c*k[M+12]+h*k[M+15],P=k[M+1]+r*k[M+4]+a*k[M+7]+l*k[M+10]+c*k[M+13]+h*k[M+16],F=k[M+2]+r*k[M+5]+a*k[M+8]+l*k[M+11]+c*k[M+14]+h*k[M+17];if(p&&m.y+g*A+x*P+w*F<u)continue;const E=o[12]+o[0]*A+o[4]*P+o[8]*F,I=o[14]+o[2]*A+o[6]*P+o[10]*F,C=i.getHeight(E,I)-(o[1]*A+o[5]*P+o[9]*F);C>u&&(u=C,b.contact=M)}}}o[13]=u+.002}}const hi=512,ui=80,hs=14,Bh=17;class Ih{mesh;position=new yt(new Float32Array((hi+ui*hs)*12),3);stamp=new yt(new Float32Array((hi+ui*hs)*4),1);pressure=new yt(new Float32Array((hi+ui*hs)*8),2);transfer=new Float32Array(240);now={value:0};head={value:new Dt};previous=new Float32Array(1440);imprint=new Float32Array(240);count=0;cursor=0;start=-1;end=0;constructor(){const t=new kt,s=[],e=[];for(let i=0;i<hi+ui*hs;i++){const n=i*4;s.push(n,n+1,n+2,n+1,n+3,n+2),e.push(-1,0,1,0,-1,1,1,1)}t.setAttribute("position",this.position.setUsage(ee)),t.setAttribute("born",this.stamp.setUsage(ee)),t.setAttribute("pressure",this.pressure.setUsage(ee)),t.setAttribute("uv",new mt(e,2)),t.setIndex(s),t.setDrawRange(0,0),this.mesh=new et(t,new Nt({transparent:!0,depthWrite:!1,side:Wt,forceSinglePass:!0,blending:On,blendSrc:Ro,blendDst:Fr,blendSrcAlpha:di,blendDstAlpha:Lr,polygonOffset:!0,polygonOffsetFactor:-1,uniforms:{now:this.now,ring:this.head},vertexShader:`
        attribute float born;
        attribute vec2 pressure;
        uniform float now;
        uniform vec2 ring;
        varying vec4 vCut;
        varying vec2 vGround;
        void main(){
          float age = now-abs(born);
          float visible = (1.-smoothstep(66.,109.,distance(cameraPosition,position)))
            * (1.-smoothstep(5.,${Bh}.,age));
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
        }`})),this.mesh.frustumCulled=!1,this.mesh.userData.noAO=!0}segment(t,s,e,i,n,o,r,a,l,c,h,u,d,m=1,f=1,p=0,g=0){const x=t*4,w=this.position,v=(b,k,S)=>(d?d.getHeight(b,S):k)+.026;w.setXYZ(x,s-n,v(s-n,e,i-o),i-o),w.setXYZ(x+1,s+n,v(s+n,e,i+o),i+o),w.setXYZ(x+2,r-c,v(r-c,a,l-h),l-h),w.setXYZ(x+3,r+c,v(r+c,a,l+h),l+h),this.pressure.setXY(x,m,p).setXY(x+1,m,p),this.pressure.setXY(x+2,f,g).setXY(x+3,f,g),this.stamp.array.fill(u,x,x+4),this.start=this.start<0?t:Math.min(this.start,t),this.end=Math.max(this.end,t+1)}stage(t,s){let e=s.wx,i=s.wz,n=t.getHeight(e,i),o=s.baseYaw;const r=s.isSnowboard?.23:.26,a=.67+.29*Math.cos(s.idlePhase*8.12),l=h=>(1-D.smoothstep(h,hs*.46,hs))*(.6+.27*Math.sin(.93*h+s.idlePhase)),c=h=>s.isSnowboard?0:.48*Math.sin(s.idlePhase-.63*h);for(let h=0;h<hs&&this.count<ui*hs;h++){const u=o+.081*Math.sin(h*.34+s.idlePhase),d=e+Math.sin(u)*a,m=i+Math.cos(u)*a,f=t.getHeight(d,m);this.segment(this.count++,e,n,i,r*Math.cos(o),-r*Math.sin(o),d,f,m,r*Math.cos(u),-r*Math.sin(u),s.isSnowboard?-1e7:1e7,t,l(h),l(h+1),c(h),c(h+1)),e=d,n=f,i=m,o=u}}sample(t,s,e,i,n=0,o=!1,r=0){const a=this.previous,l=t*6,c=s.elements,h=c[12]+c[4]*.39*n,u=c[14]+c[6]*.39*n,d=n&&i?i.getHeight(h,u):c[13],m=(a[l]-h)**2+(a[l+2]-u)**2;if(a[l+5]>0&&m<(n?.0225:o?.064:.3844)&&this.now.value-a[l+5]<.5)return;const f=e||n>.1?0:D.clamp(r,-.96,.96),p=(e?.16:.233)+n*(.31+.052*Math.sin(7*h+u*12)),g=p*(n?c[10]:c[0]),x=p*(n?-c[8]:c[2]);if(m<5&&a[l+5]>0&&this.now.value-a[l+5]<.5&&(!o||m>.008&&g*a[l+3]+x*a[l+4]>0)){const w=Math.abs(g*a[l+4]-x*a[l+3]),v=Math.sqrt((g*g+x*x)*(a[l+3]**2+a[l+4]**2)*m),b=Math.min(1,w/Math.max(1e-4,v)),k=.68+.19*Math.sin(h*2.85+u*1.36+t)+.118*Math.sin(h*4.71-u*5.19),S=h-a[l],T=u-a[l+2],z=Math.min(1,Math.abs(S*g+T*x)/Math.max(1e-4,p*Math.sqrt(m))),R=n>.1?1:k+Math.min(.65,b*.82+z*.75),L=this.imprint[t]||R,M=L+.73*(R-L);this.imprint[t]=M;const A=this.transfer[t];this.transfer[t]=A+.79*(f-A),this.segment(this.count+this.cursor,a[l],a[l+1],a[l+2],a[l+3],a[l+4],h,d,u,g,x,e||n>.1?-this.now.value:this.now.value,i,L,M,A,this.transfer[t]),this.cursor=(this.cursor+1)%hi}else this.imprint[t]=0,this.transfer[t]=f;a[l]=h,a[l+1]=d,a[l+2]=u,a[l+3]=g,a[l+4]=x,a[l+5]=this.now.value}tick(t){this.now.value+=t}flush(){if(this.start<0)return;this.head.value.set(this.count,this.cursor);const t=this.mesh.geometry;t.setDrawRange(0,Math.max(t.drawRange.count,this.end*6));for(const s of[this.position,this.stamp,this.pressure]){const e=s.itemSize*4;s.clearUpdateRanges(),s.addUpdateRange(this.start*e,(this.end-this.start)*e),s.needsUpdate=!0}this.start=-1,this.end=0}}function Ei(y,t){return D.smootherstep(t-y,0,.57)*D.smootherstep(y,0,1.03)}function Eh(y,t){const s=t-y;return Math.max(1-D.smoothstep(s,.04,.91),1-D.smoothstep(y,0,.63))}function Dn(y,t,s,e){const i=t*5,n=D.smoothstep(s,0,.25)*(1-D.smoothstep(s,.25,.89)),o=D.smoothstep(s,.25,1),r=s*.146,a=1-r;y[i+3]=a*n,y[i+4]=a*(1-n)*o;const l=a*(1-n)*(1-o);y[i]=y[i]*l+(e>0?r:0),y[i+1]=y[i+1]*l+(e<0?r:0),y[i+2]*=l}function _h(y,t,s){let e=0;for(const i of[0,.86,1.65]){const n=t[12]+i*t[4]-y.x,o=t[14]+i*t[6]-y.z,r=t[13]+i*t[5]+.46+s*.7,a=1-D.smootherstep(Math.sqrt(n*n+o*o),.88+s,3.66+s);e=Math.max(e,(r-y.y)*a)}return e}function Hh(y){return y.points.length<4||y.length<=320?!1:y.pisteType==="downhill"||y.pisteType==="snow_park"||!y.pisteType&&y.verticalDrop>20&&y.points[0][1]>y.points[y.points.length-1][1]}const ma=2.48;function Nh(y,t,s,e){const i=Math.min(ma,t*.347),n=t*.5-i,o=Math.PI*i,r=2*n+o,a=r/Math.min(1.09+.29*Math.cos(s),.62*i),l=a+2.18+1.63*(1+Math.sin(s*1.8)),c=(y+s*4.87)%(2*l),h=c>=l,u=Math.min(1,(h?c-l:c)/a),d=u*u*(3-2*u)*r,m=D.clamp((d-n)/i,0,Math.PI),f=t*.5+Math.min(d,n)-Math.max(0,d-n-o)+i*Math.sin(m),p=i*Math.cos(m),g=4*u*(1-u);return e.set(h?t-f:f,m+(h?Math.PI:0),g,h?-p:p)}const Ln=[13022098,3155506,12474156,11913924,1910058,3436439,7897680,2373189,15386937,9861508,1988682,15130582,5529728,14427686,165063,15357964,366185,13273604,15857145,5195493,12456508,889992,3359061];function Fn(y,t,s){const e=y+(t?83:0)+s*173,i=(y>>3)+s*3,n=(y*7+i*11+(t?13:0))%Ln.length;return new wt(Ln[n]).offsetHSL(.046*Math.sin(e*3.76),-.14+.09*Math.cos(e*5.57),.092*Math.sin(e*8.95))}class Uh{constructor(t,s=!1,e){this.terrain=t,this.mobilePerf=s,this.powder=e,this.group.add(this.tracks.mesh,this.riders)}group=new Mt;riders=new Mi;nearestSq=1/0;fromEye=1/0;portrait=new U;passing=new xl;eye=new U;spraySeats=new Float32Array(3);passers=new Int32Array(3);wakeView=new Ki;guestBounds=new Ji(new U,1.08);skiInst;boardInst;activeSki=[];activeBoard=[];prepSki=[];prepBoard=[];maxActivePerType=80;maxPrepPerType=40;maxInstPerType=120;targetActivePerType=28;targetPrepPerType=14;dummy=new Be;loader=new oo;fabric;cloth(t,s){if(Vi(t),!this.fabric)return;t.uniforms.uGuestFabric={value:this.fabric};const e=`varying vec3 vThread;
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
      `)}ready=!1;normal=new U;across=new U;back=new U;basis=new vt;pt=new U;tangent=new U;side=new U;contactVelocity=new U;collisions;contact=this.buildContacts();tracks=new Ih;spacing=new Lh;buildContacts(){const t=document.createElement("canvas");t.width=t.height=64;const s=t.getContext("2d"),e=s.createRadialGradient(32,32,1,32,32,32);e.addColorStop(0,"rgba(19,32,52,.58)"),e.addColorStop(.53,"rgba(19,32,52,.26)"),e.addColorStop(1,"rgba(19,32,52,0)"),s.fillStyle=e,s.fillRect(0,0,64,64);const i=new Ot(1.32,2.2).rotateX(-Math.PI/2).translate(0,.031,0),n=new te({map:new $t(t),transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2}),o=new Ut(i,n,2*this.maxInstPerType);return o.count=0,o.instanceMatrix.setUsage(ee),o.frustumCulled=!1,o.userData.noAO=!0,this.group.add(o),o}glide=new Me;setObstacles(t){this.collisions=t;const s=[...this.prepSki,...this.prepBoard];for(const e of s){const i=t.freePoint(e.wx,e.wz,this.terrain.meta.worldSize*.465,1.1);e.wx=e.stagingX=i.x,e.wz=e.stagingZ=i.z,e.wy=this.terrain.getHeight(i.x,i.z),e.slide=0}for(const e of s){const i=e.zone==="summit"&&!e.isSnowboard,n=i?11.8+2.3*Math.cos(e.idlePhase):e.zone==="lift_queue"?.8:2.1;let o=0,r=0,a=e.baseYaw;for(const l of i?[0,.76,-.76,1.49,-1.49,2.34,-2.34,Math.PI]:[0]){const c=e.baseYaw+l,h=-Math.sin(c),u=-Math.cos(c);let d=i;const m=1.26+ma,f=this.terrain.meta.worldSize*.465;d=d&&!t.isBlocked(e.wx,e.wz,m)&&!t.nearFence(e.wx,e.wz,m)&&Math.max(Math.abs(e.wx),Math.abs(e.wz))+m<=f;for(let p=.28;p<=n;p+=.28){const g=e.wx+p*h,x=e.wz+p*u;if(Math.max(Math.abs(g),Math.abs(x))>this.terrain.meta.worldSize*.465||t.isBlocked(g,x,1.18)||Math.abs(this.terrain.getHeight(g,x)-e.wy)>p*(i?.128:.22)||s.some(w=>{if(w===e)return!1;const v=g-w.wx,b=x-w.wz,k=D.clamp(-v*Math.sin(w.baseYaw)-b*Math.cos(w.baseYaw),0,w.slide);return(v+k*Math.sin(w.baseYaw))**2+(b+k*Math.cos(w.baseYaw))**2<2.72}))break;p>e.slide&&(e.slide=p,a=c),d&&(t.isBlocked(g,x,m)||t.nearFence(g,x,m)||Math.max(Math.abs(g),Math.abs(x))+m>f?d=!1:p>6.4&&p>o&&(o=p,r=c))}}e.baseYaw=o?r:a,e.slide=o||Math.min(e.slide,2.1),this.tracks.stage(this.terrain,e)}}align(t,s,e,i,n){const o=this.terrain.getNormal(t,e,this.normal,.85);this.back.set(Math.sin(i),0,Math.cos(i)),this.across.crossVectors(o,this.back).normalize(),this.back.crossVectors(this.across,o),this.dummy.quaternion.setFromRotationMatrix(this.basis.makeBasis(this.across,o,this.back)),n&&this.dummy.rotateZ(n),this.dummy.position.set(t,s,e)}fitGuest(t,s){const e=.965+.091*Math.sin(s*21.37),i=.99+.088*Math.cos(s*13.81),n=Math.sin(s*6.13),o=n>.56?1.005+(n-.56)*.103:.972+.031*n;this.dummy.scale.set(i,e,o),this.dummy.updateMatrix(),t.copy(this.dummy.matrix),this.dummy.scale.setScalar(1)}buildInstancedGroup(t,s,e){const i=us(t),n=i.findIndex(w=>!Array.isArray(w.mat)&&w.mat.name.includes("Jacket"));n>0&&([i[0],i[n]]=[i[n],i[0]]);const o=i[0].mat;Array.isArray(o)||(o.onBeforeCompile=w=>{w.vertexShader=`varying vec4 vGuest;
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
        `),this.cloth(w,!0)});const r=i.find(w=>!Array.isArray(w.mat)&&w.mat.name.includes("DarkGear"))?.mat;r&&!Array.isArray(r)&&(r.onBeforeCompile=w=>{Qn(w),w.vertexShader=`varying vec3 vKit;
`+w.vertexShader.replace("#include <begin_vertex>",`
          #include <begin_vertex>
          vKit=vec3(position.y,fract(length(instanceMatrix[0].xyz)*13.71),
                    fract(length(instanceMatrix[1].xyz)*27.43));
        `),w.uniforms.uWinter={value:to()},w.uniforms.uGuestDEM=_t.uTlHeight,w.uniforms.uGuestBounds=_t.uTlBounds,w.uniforms.uGuestSun=_t.uTlSunVis,w.fragmentShader=eo+`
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
          #include <opaque_fragment>`),this.cloth(w,!1)});const a=Array.from({length:s},()=>new vt),l=[],c=new Ft(.22,.13,1.58,5,3).translate(0,.81,0),h=c.attributes.position,u=new Float32Array(h.count*3);for(let w=0;w<h.count;w++){const v=h.getY(w);u.fill(v<.7?.09:v>1.5?.28:1,w*3,w*3+3)}c.setAttribute("color",new yt(u,3));const d={geo:c,mat:new zs({vertexColors:!0})},m=new Float32Array(s*5),f=new Float32Array(s*2),p=i.map(({geo:w,mat:v})=>({geo:Wr(w),mat:v})),g=Or(i,e),x=new pi(this.riders,g??i,d,a,this.mobilePerf?168:246,2.5,!0,l,m,p,this.mobilePerf?8.5:14,g?i:void 0,this.mobilePerf?26:35,f);x.count=0;for(const w of this.riders.children)w.receiveShadow=!1,w instanceof Ut&&w.material===r&&w.castShadow&&(w.customDepthMaterial=Jn());return{poses:a,jackets:l,batch:x,weights:m,reach:f,support:new Fh(p),marker:vl(i[1].geo)}}writeReflections(t,s){let e=0;if(this.ready&&this.group.visible)for(const i of[this.skiInst,this.boardInst])for(let n=0;n<i.batch.count&&e<t.instanceMatrix.count;n++){const o=i.poses[n];this.pt.setFromMatrixPosition(o).distanceToSquared(s)>9216||(t.setMatrixAt(e,o),t.setColorAt(e++,i.jackets[n]))}t.count=e,e&&(t.instanceMatrix.needsUpdate=!0,t.instanceColor.needsUpdate=!0)}glance(t,s){if(!this.ready||!this.group.visible)return 0;const e=Math.sin(s),i=Math.cos(s);let n=0,o=0;for(const r of[this.skiInst,this.boardInst])for(let a=0;a<r.batch.count;a++){const l=r.poses[a].elements,c=l[12]-t.x,h=l[14]-t.z,u=c*c+h*h;if(u>196||Math.abs(l[13]-t.y)>6)continue;const d=-c*e-h*i,m=-c*i+h*e;if(d<-.6||Math.abs(m)>7)continue;const f=(1-D.smoothstep(u,9,196))*D.smoothstep(d,-.6,1.9);f<=o||(o=f,n=f*D.clamp(Math.atan2(m,Math.max(.84,d)),-.62,.62))}return n}cameraRise(t,s){if(!this.ready||!this.group.visible)return 0;let e=0;for(const i of[this.skiInst,this.boardInst])for(let n=0;n<i.batch.count;n++){const o=i.poses[n].elements,r=o[12]-t.x,a=o[14]-t.z;r*r+a*a>36||(e=Math.max(e,_h(t,o,s)))}return e}guestPass(t,s){!this.ready||!this.group.visible||(this.skiInst.batch.guestPass(t,s),this.boardInst.batch.guestPass(t,s))}get nearGuest(){return this.group.visible&&this.nearestSq<7.4*7.4}get guestFocus(){return this.group.visible&&this.fromEye<121?this.portrait:null}prepareView(t,s,e,i,n,o=0){this.eye.copy(t),this.wakeView.copy(s),this.nearestSq=this.fromEye=1/0,this.passing.transform=void 0;let r=8.4*8.4;if(!this.ready||!this.group.visible)return;this.skiInst.batch.update(t,s,e,i,o),this.boardInst.batch.update(t,s,e,i,o);const a=this.contact;let l=0;for(const c of[this.skiInst,this.boardInst])for(let h=0;h<c.batch.count;h++){const u=c.poses[h];if(this.pt.setFromMatrixPosition(u).distanceToSquared(t)>12100)continue;if(n){this.nearestSq=Math.min(this.nearestSq,this.pt.distanceToSquared(n));const m=this.pt.distanceToSquared(t);m<r&&(this.guestBounds.center.copy(this.pt).y+=.91,s.intersectsSphere(this.guestBounds)&&(this.passing.set(u,c.marker,c.weights,c.reach,h),r=m)),m<this.fromEye&&s.containsPoint(this.pt)&&(this.fromEye=m,this.portrait.copy(this.pt))}const d=c.weights[h*5]-c.weights[h*5+1];if(h<this.targetActivePerType){const m=c===this.boardInst,f=(m?this.activeBoard:this.activeSki)[h],p=Ei(f.knockedTimer,3.2);this.tracks.sample(h+(m?this.maxActivePerType:0),u,m,this.terrain,p,!1,d)}else{const m=c===this.boardInst,f=h-this.targetActivePerType,p=(m?this.prepBoard:this.prepSki)[f];if(p.slide>.6){const g=this.maxActivePerType*2+(m?this.maxPrepPerType:0);this.tracks.sample(g+f,u,m,this.terrain,Ei(p.knockedTimer,3.4),!0,d)}}u.elements[5]>.69&&a.setMatrixAt(l++,u)}this.tracks.flush(),a.visible=l>0,a.count=l,l&&(a.instanceMatrix.clearUpdateRanges(),a.instanceMatrix.addUpdateRange(0,l*16),a.instanceMatrix.needsUpdate=!0)}async init(t,s=[],e=[],i){this.fabric=i;const[n,o,r]=await Promise.all([Vt(this.loader,xt("/models/npc_ski.glb?v=23"),1276848),Vt(this.loader,xt("/models/npc_snowboard.glb?v=23"),1405432),fetch(xt("/models/guest_lod.bin?v=17")).then(g=>g.ok?g.arrayBuffer():void 0).catch(()=>{})]);this.skiInst=this.buildInstancedGroup(n.scene,this.maxInstPerType,r),this.boardInst=this.buildInstancedGroup(o.scene,this.maxInstPerType,r);const a=t.filter(Hh);if(a.length===0)return;const l=[...a].sort((g,x)=>(x.featured?1:0)-(g.featured?1:0)),c=l.map(g=>({trail:g,curve:new fi(g.points.map(x=>new U(x[0],x[1],x[2])))})),h=g=>{const x=[];for(let w=0;w<this.maxActivePerType;w++){const v=w<52?w%Math.min(8,c.length):w%c.length,{trail:b,curve:k}=c[v],T=b.difficulty==="novice"||b.difficulty==="easy"?6.2+Math.random()*3.8:10.2+Math.random()*9,z=Fn(w,g,1);x.push({route:new Cn,curve:k,trailLen:Math.max(100,b.length),trailWidth:b.width,t:w<4?.012+Math.random()*.033:.04+Math.random()*.92,speed:T,weaveAmp:Math.min(T*.48,b.width*(.09+Math.random()*.15)),weaveFreq:.76+Math.random()*.57,edgeLoad:0,phase:Math.random()*Math.PI*2,isSnowboard:g,jacketColor:z,wx:0,wy:0,wz:0,vx:0,vz:0,knockedTimer:0,fallSide:1,delay:0,hitCooldown:0})}return x},u=[],d=e.find(g=>g.kind==="summit_lodge");if(d)for(let g=0;g<24;g++){const x=g/24*Math.PI*2+Math.random()*.3,w=11+Math.random()*24;u.push({x:d.pos[0]+Math.cos(x)*w,z:d.pos[2]+Math.sin(x)*w,yaw:Math.random()*Math.PI*2,zone:"summit"})}const m=l.slice(0,Math.min(8,l.length));for(const g of m){const x=new Ce(g.points.map(w=>new U(w[0],w[1],w[2])));for(let w=0;w<4;w++){const v=x.getPointAt(.015+w*.012),b=x.getTangentAt(.015+w*.012),k=-b.z,S=b.x,T=Math.max(.01,Math.hypot(k,S)),z=w%2===0?1:-1,R=(9.5+Math.random()*5)*z;u.push({x:v.x+k/T*R,z:v.z+S/T*R,yaw:Math.atan2(-b.x,-b.z)+(Math.random()-.5)*.7,zone:"trailhead"})}}const f=s.filter(g=>g.type!=="magic_carpet"&&g.pylons.length>=2);for(const g of f){const x=g.pylons[0],w=g.pylons[1],v=w[0]-x[0],b=w[2]-x[2],k=Math.max(1,Math.hypot(v,b)),S=v/k,T=b/k,z=-T,R=S;for(let L=0;L<5;L++){const M=7.5+L*2.4+Math.random()*.6,A=(L%2-.5)*2.2+(Math.random()-.5)*.6;u.push({x:x[0]-S*M+z*A,z:x[2]-T*M+R*A,yaw:Math.atan2(-S,-T)+(Math.random()-.5)*.3,zone:"lift_queue"})}}const p=g=>{const x=[];for(let w=0;w<this.maxPrepPerType;w++){const v=u[(w*2+(g?1:0))%Math.max(1,u.length)],b=v?v.x:1260+(Math.random()-.5)*30,k=v?v.z:175+(Math.random()-.5)*30,S=this.terrain.getHeight(b,k),T=Fn(w,g,2);x.push({route:new Cn(!0),wx:b,wy:S,wz:k,stagingX:b,stagingZ:k,slide:0,routeTime:0,baseYaw:v?v.yaw:Math.random()*Math.PI*2,idlePhase:Math.random()*Math.PI*2,zone:v?v.zone:"summit",isSnowboard:g,jacketColor:T,knockedTimer:0,knockedDirX:0,knockedDirZ:0,hitCooldown:0})}return x};this.activeSki=h(!1),this.activeBoard=h(!0),this.prepSki=p(!1),this.prepBoard=p(!0),this.ready=!0,this.setDynamicCounts(56,28)}setDynamicCounts(t,s){const e=this.mobilePerf?.38:1;this.targetActivePerType=Math.min(this.maxActivePerType,Math.max(0,Math.round(t*.5*e))),this.targetPrepPerType=Math.min(this.maxPrepPerType,Math.max(0,Math.round(s*.5*e))),this.group.visible=this.ready&&this.targetActivePerType+this.targetPrepPerType>0}setLevel(t){t==="empty"?this.setDynamicCounts(14,8):t==="normal"||t==="auto"?this.setDynamicCounts(58,28):t==="peak"?this.setDynamicCounts(112,54):this.setDynamicCounts(160,80)}resolvePlayerCollision(t,s,e){const i={collided:!1,impactSpeed:0,isPrepSkier:!1};if(!this.ready||e>1.85)return i;const n=1.18,o=n*n,r=l=>{for(let c=0;c<this.targetActivePerType;c++){const h=l[c];if(h.hitCooldown>0)continue;const u=t.x-h.wx,d=t.z-h.wz,m=u*u+d*d;if(m<o&&m>1e-5){const f=Math.sqrt(m),p=u/f,g=d/f;t.x=h.wx+p*(n+.06),t.z=h.wz+g*(n+.06);const x=s.x-h.vx,w=s.z-h.vz,v=x*p+w*g,b=Math.max(2.5,Math.abs(v));v<0?(s.x-=p*v*.92,s.z-=g*v*.92):(s.x+=p*3,s.z+=g*3),s.x*=.76,s.z*=.76,h.knockedTimer=3.2,h.fallSide=h.vx*g-h.vz*p>=0?1:-1,h.hitCooldown=3.25,i.collided=!0,i.impactSpeed=Math.max(i.impactSpeed,b),i.isPrepSkier=!1}}},a=l=>{for(let c=0;c<this.targetPrepPerType;c++){const h=l[c];if(h.hitCooldown>0)continue;const u=t.x-h.wx,d=t.z-h.wz,m=u*u+d*d;if(m<o&&m>1e-5){const f=Math.sqrt(m),p=u/f,g=d/f;t.x=h.wx+p*(n+.06),t.z=h.wz+g*(n+.06);const x=s.x*p+s.z*g,w=Math.max(2.5,Math.hypot(s.x,s.z));x<0&&(s.x-=p*x*1.05,s.z-=g*x*1.05),s.x*=.7,s.z*=.7,h.knockedTimer=3.4,h.knockedDirX=-p,h.knockedDirZ=-g,h.hitCooldown=3.45,i.collided=!0,i.impactSpeed=Math.max(i.impactSpeed,w),i.isPrepSkier=!0}}};return r(this.activeSki),r(this.activeBoard),a(this.prepSki),a(this.prepBoard),i}updatePool(t,s,e,i,n){const o=this.pt,r=this.tangent,a=this.side,l=e.weights;for(let c=0;c<this.targetActivePerType;c++){const h=t[c];h.hitCooldown>0&&(h.hitCooldown=Math.max(0,h.hitCooldown-i)),h.knockedTimer=Math.max(0,h.knockedTimer-i);const u=Ei(h.knockedTimer,3.2),d=Eh(h.knockedTimer,3.2);h.delay+=i*(1-d);{const m=D.smoothstep(h.t*h.trailLen,14,88),f=h.speed*(.24+.76*m);h.t+=f*i*d/h.trailLen,h.t>=.985&&(h.t=.015),h.curve.frameAt(h.t,o,r),a.set(-r.z,0,r.x).normalize();const p=Math.sin((n-h.delay)*h.weaveFreq+h.phase),g=Math.cos((n-h.delay)*h.weaveFreq+h.phase),x=p*h.weaveAmp*(.26+.74*m);let w=o.x+a.x*x,v=o.z+a.z*x;if(this.collisions?.inBuilding(w,v,1.1)){const X=this.dummy.position.set(w,this.terrain.getHeight(w,v),v);this.collisions.resolve(X,this.contactVelocity,.72),w=X.x,v=X.z}const b=g*h.weaveAmp*(.26+.74*m)*h.weaveFreq/f,k=r.x+a.x*b,S=r.z+a.z*b,T=Math.max(.01,Math.hypot(k,S));h.vx=k/T*f*d,h.vz=S/T*f*d;const z=Math.atan2(-k,-S),R=.5+.5*Math.sin(7.83*h.phase),L=.5+.5*Math.cos(3.65*h.phase),M=n*(2.12+1.46*L+.054*h.speed)+h.phase*1.73,A=Math.sin(M)*.18+.074*Math.sin(1.74*M+h.phase),E=(i>1e-4&&h.route.frame>=0&&u<.01&&(h.route.goalX-w)**2+(h.route.goalZ-v)**2<16?D.clamp(Math.sin(h.route.yaw-z)*f/(9.81*i),-1.22,1.22):0)-h.edgeLoad;h.edgeLoad+=E*(1-Math.exp(-i*(6.9+4*L)));const I=-p*Math.min(.94,.59-.32*R+h.speed*.028),C=D.clamp(.42*I+.83*h.edgeLoad+A*(1-Math.abs(p)*.52),-.96,.96);l[c*5]=Math.max(0,-C),l[c*5+1]=Math.max(0,C);const B=D.clamp(.18+.47*R+.29*Math.sin(M+.94)+.14*Math.cos(M*.61),0,.96);l[c*5+2]=B*(1-Math.abs(C))*(1-.57*Math.min(1,Math.abs(E)));const N=(.37+.35*L)*Math.sin(1.37*M+h.phase)+.19*Math.sin(.52*M)-.43*C+.25*Math.sin(M*2.07+h.phase*.71)+.32*Math.cos(h.phase*1.57)+.46*E-.29*g,H=u>0?0:(1-.36*Math.abs(C))*(1-D.smoothstep(h.knockedTimer,3.09,3.2));e.reach[c*2]=D.clamp(-N,0,1)*H,e.reach[c*2+1]=D.clamp(N,0,1)*H;const V=3.2-h.knockedTimer,O=h.fallSide;let _=0,Z=0;if(u>0){const X=Math.max(0,V-.53),J=Math.sin(X*14.7)*Math.exp(-X*4.7),Q=D.smootherstep(V,.98,1.51)*(1-D.smootherstep(V,1.51,1.94)),q=D.smootherstep(V,1.79,2.56),G=D.clamp(.988-.2*Q-.076*q-.062*J,.68,1);Dn(l,c,u*G,O);const W=D.smoothstep(u,.02,1),j=u>.42?e.support.tip(l,c,O,h.phase):1.19,K=D.smoothstep(u,.42,.94),$=D.lerp(1.19,j,K);_=O*W*($+.148*J-.063*Q-.042*q),Z=O*u*(.31+.32*D.smoothstep(V,.36,1.19)-.17*Q-.32*q)}else l[c*5+3]=l[c*5+4]=0;this.spacing.plan(h.route,w,v,z+Z,_,u)}e.jackets[c]=h.jacketColor}for(let c=0;c<this.targetPrepPerType;c++){const h=s[c];h.hitCooldown>0&&(h.hitCooldown=Math.max(0,h.hitCooldown-i));const u=this.targetActivePerType+c;h.knockedTimer=Math.max(0,h.knockedTimer-i);const d=Ei(h.knockedTimer,3.4);{const m=n*(1.46+.55*Math.sin(h.idlePhase))+h.idlePhase;let f=0,p=0,g=0,x=0;if(h.wx=h.stagingX,h.wz=h.stagingZ,h.slide>0){const j=n*(h.isSnowboard?.48:.34)+h.idlePhase*1.67,K=D.smoothstep(Math.sin(j),-.76,.83);let $=h.slide*(.96*K+.02*(1+Math.sin(m*.67)));if(h.slide<=3.4)x=Math.cos(j)*4*K*(1-K)*Math.min(1,h.slide*.69);else{h.routeTime+=i*(1-d);const Y=Nh(h.routeTime,h.slide,h.idlePhase,this.glide);$=Y.x,f=Y.y,p=Y.z,g=Y.w}h.wx=h.stagingX-Math.sin(h.baseYaw)*$+Math.cos(h.baseYaw)*g,h.wz=h.stagingZ-Math.cos(h.baseYaw)*$-Math.sin(h.baseYaw)*g}const w=Math.sin(m),v=Math.max(0,Math.cos(m*.67+h.idlePhase)),b=v*v*(h.zone==="lift_queue"?.56:.84),k=Math.abs(Math.sin(f+.048*p)),S=p*p*D.smoothstep(k,0,.56),T=S*Math.sin(f*2),z=Math.sin(m*3.1),R=Math.abs(x),L=p*z*(1-.89*S),M=D.clamp((w*(.154+b*.34)+.32*L+.41*x)*(1-.94*S)-.86*S-.086*T,-.92,.92),A=f+(.034+.042*v)*w*(1-.93*p),P=h.knockedDirZ*Math.sin(h.baseYaw)-h.knockedDirX*Math.cos(h.baseYaw)>0?1:-1,F=h.wx+h.knockedDirX*.64*d,E=h.wz+h.knockedDirZ*.64*d;l[u*5]=Math.max(0,-M),l[u*5+1]=Math.max(0,M),l[u*5+2]=Math.max(0,Math.min(1-Math.abs(M),.83-b+.17*Math.sin(m*1.82)-p*.21-.48*L-.37*S-.44*R));const I=Math.sin(h.idlePhase*17.54),C=n*(.51+.18*I)+h.idlePhase*7.71,B=D.smootherstep(Math.sin(C),.21,.934),N=(1-p)*(1-.86*R)*(h.zone==="lift_queue"?.37:1),H=h.isSnowboard&&I<.23?B*N*.86:0,V=I>=.23?N*B*(h.isSnowboard?.83:.43):0,O=I<-.16?.46*N*(1-B):0,_=1-H-V,Z=u*5,X=1-l[Z]-l[Z+1];l[Z+2]=D.lerp(l[Z+2],X,O);for(let j=0;j<3;j++)l[Z+j]*=_;const J=p*Math.sin(m*3.1-.84)*(1-.79*S),Q=(Math.sin(m*1.35+h.idlePhase)*(.28+.55*v+.09*p)+.51*N*Math.sin(C*2.13)-.59*S-.32*T+.68*J-.48*x)*(d>0?0:1)*(1-.73*H-.69*V);e.reach[u*2]=D.clamp(Q,0,1),e.reach[u*2+1]=D.clamp(-Q,0,1),Dn(l,u,d,P);const q=(1-l[Z+3]-l[Z+4])*(1-d);l[Z+3]+=q*V,l[Z+4]+=q*H;const G=d>.42?e.support.tip(l,u,P,h.idlePhase):1.24,W=D.lerp(1.24,G,D.smoothstep(d,.42,.97));this.spacing.plan(h.route,F,E,h.baseYaw+A,.021*w*(1-d)+P*W*d,d)}e.jackets[u]=h.jacketColor}e.batch.count=this.targetActivePerType+this.targetPrepPerType}place(t,s,e,i){for(let n=0;n<e.batch.count;n++){const o=n<this.targetActivePerType?t[n]:s[n-this.targetActivePerType],{x:r,z:a,yaw:l,tilt:c,down:h}=o.route;if(o.wx=r,o.wz=a,o.wy=this.terrain.getHeight(r,a),this.align(r,o.wy,a,l,c),this.fitGuest(e.poses[n],"phase"in o?o.phase:o.idlePhase),h>0&&e.support.settle(e.poses[n],e.weights,n,this.terrain),"fallSide"in o&&this.powder&&o.knockedTimer<=0){const u=(r-this.eye.x)**2+(a-this.eye.z)**2+(o.wy-this.eye.y)**2,d=this.spraySeats;if(u<d[2]){if(this.guestBounds.center.set(r,o.wy+.28,a),!this.wakeView.intersectsSphere(this.guestBounds))continue;let m=2;for(;m>0&&u<d[m-1];)d[m]=d[m-1],this.passers[m]=this.passers[m-1],m--;d[m]=u,this.passers[m]=o.isSnowboard?~n:n}}"fallSide"in o&&o.knockedTimer>2.12&&this.powder?.fallSpray(e.poses[n],o.vx,o.vz,h,i,o.fallSide)}}update(t,s,e){if(!(!this.ready||this.targetActivePerType+this.targetPrepPerType===0)&&(this.tracks.tick(t),this.spacing.begin(t),this.updatePool(this.activeSki,this.prepSki,this.skiInst,t,s),this.updatePool(this.activeBoard,this.prepBoard,this.boardInst,t,s),this.spacing.solve(this.collisions),this.spraySeats.fill(576),this.place(this.activeSki,this.prepSki,this.skiInst,t),this.place(this.activeBoard,this.prepBoard,this.boardInst,t),this.powder&&this.group.visible))for(let i=0;i<3&&this.spraySeats[i]<576;i++){const n=this.passers[i],o=n<0,r=o?~n:n,a=o?this.boardInst:this.skiInst,l=(o?this.activeBoard:this.activeSki)[r],c=a.weights[r*5+1]-a.weights[r*5],{x:h,z:u,lastX:d,lastZ:m}=l.route,f=h-d,p=u-m;if(t<1e-5||f*f+p*p>4)continue;const g=this.spraySeats[2]<576?3:this.spraySeats[1]<576?2:1;this.powder.guestWake(i,t,a.poses[r],f/t,p/t,c,o,g)}}}const Bn=`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`,ga=`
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
`,Oh=`
  ${ga}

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
`,Wh=`
  ${ga}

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
`;class In{constructor(t,s={}){this.renderer=t,this.opts={resolution:s.resolution??1024,sunSteps:s.sunSteps??160,sunGrowth:s.sunGrowth??1.04,softness:s.softness??12,bias:s.bias??1.2,skyAzimuths:s.skyAzimuths??12,skySteps:s.skySteps??44,skyGrowth:s.skyGrowth??1.1,aoPower:s.aoPower??2.2,tpiNear:s.tpiNear??40,tpiFar:s.tpiFar??180,tpiGain:s.tpiGain??2.4,tpiAmp:s.tpiAmp??.22,splat:s.splat??null,treeHeight:s.treeHeight??13,forestShadow:s.forestShadow??0};const e=n=>new Ie(n,n,{type:Wn,format:fs,minFilter:Qt,magFilter:Qt,wrapS:Ge,wrapT:Ge,depthBuffer:!1,stencilBuffer:!1,generateMipmaps:!1});this.sunRT=e(this.opts.resolution),this.skyRT=e(Math.min(this.opts.resolution,512));const i=()=>({uHeight:{value:null},uSplat:{value:null},uDistrict:{value:null},uHasDistrict:{value:!1},uGrid:{value:1025},uWorld:{value:8400},uOrigin:{value:new Dt(-4200,-4200)},uTexel:{value:8.2},uCenter:{value:0},uHalf:{value:4200},uMaxH:{value:1e3},uBias:{value:this.opts.bias},uSunDir:{value:new U(0,1,0)},uSoft:{value:this.opts.softness},uForestShadow:{value:this.opts.forestShadow},uTreeH:{value:this.opts.treeHeight},uAoPower:{value:this.opts.aoPower},uTpiNear:{value:this.opts.tpiNear},uTpiFar:{value:this.opts.tpiFar},uTpiGain:{value:this.opts.tpiGain},uTpiAmp:{value:this.opts.tpiAmp}});this.sunMat=new Nt({uniforms:i(),vertexShader:Bn,fragmentShader:Oh,defines:{SUN_STEPS:this.opts.sunSteps,SUN_GROWTH:this.opts.sunGrowth.toFixed(4)},depthTest:!1,depthWrite:!1,toneMapped:!1}),this.skyMat=new Nt({uniforms:i(),vertexShader:Bn,fragmentShader:Wh,defines:{SKY_AZ:this.opts.skyAzimuths,SKY_STEPS:this.opts.skySteps,SKY_GROWTH:this.opts.skyGrowth.toFixed(4)},depthTest:!1,depthWrite:!1,toneMapped:!1}),this.quad=new io(this.sunMat)}quad;heightTex=null;sunMat;skyMat;sunRT;skyRT;src=null;maxH=0;minH=0;opts;get heightTexture(){return this.heightTex}get sunTexture(){return this.sunRT.texture}get skyTexture(){return this.skyRT.texture}setHeightField(t){this.src=t,this.heightTex?.dispose();const s=new he(t.heights,t.gridSize,t.gridSize,$i,Wo);s.minFilter=ps,s.magFilter=ps,s.wrapS=Ge,s.wrapT=Ge,s.generateMipmaps=!1,s.needsUpdate=!0,this.heightTex=s;let e=1/0,i=-1/0;for(let n=0;n<t.heights.length;n++){const o=t.heights[n];o<e&&(e=o),o>i&&(i=o)}this.minH=e,this.maxH=i;for(const n of[this.sunMat,this.skyMat]){const o=n.uniforms;o.uHeight.value=s,o.uSplat.value=this.opts.splat,o.uGrid.value=t.gridSize,o.uWorld.value=t.worldSize,o.uOrigin.value.set(t.minX,t.minZ),o.uTexel.value=t.worldSize/(t.gridSize-1),o.uCenter.value=t.minX+t.worldSize*.5,o.uHalf.value=t.worldSize*.5,o.uMaxH.value=i+1,o.uBias.value=this.opts.bias,o.uSoft.value=this.opts.softness,o.uForestShadow.value=this.opts.forestShadow,o.uTreeH.value=this.opts.treeHeight,o.uAoPower.value=this.opts.aoPower,o.uTpiNear.value=this.opts.tpiNear,o.uTpiFar.value=this.opts.tpiFar,o.uTpiGain.value=this.opts.tpiGain,o.uTpiAmp.value=this.opts.tpiAmp}}setSplat(t){this.opts.splat=t,this.sunMat.uniforms.uSplat.value=t,this.skyMat.uniforms.uSplat.value=t}setDistrict(t){this.sunMat.uniforms.uDistrict.value=t??null,this.sunMat.uniforms.uHasDistrict.value=!!t}setForestShadow(t){this.opts.forestShadow=t,this.sunMat.uniforms.uForestShadow.value=t}bakeSun(t){return!this.src||!this.heightTex?this.sunRT.texture:(this.sunMat.uniforms.uSunDir.value.copy(t).normalize(),this.renderTo(this.sunRT,this.sunMat),this.sunRT.texture)}bakeSky(){return!this.src||!this.heightTex?this.skyRT.texture:(this.renderTo(this.skyRT,this.skyMat),this.skyRT.texture)}renderTo(t,s){const e=this.renderer,i=e.getRenderTarget(),n=e.autoClear,o=e.shadowMap.autoUpdate;e.autoClear=!0,e.shadowMap.autoUpdate=!1,this.quad.material=s,e.setRenderTarget(t),this.quad.render(e),e.setRenderTarget(i),e.autoClear=n,e.shadowMap.autoUpdate=o}dispose(){this.heightTex?.dispose(),this.sunRT.dispose(),this.skyRT.dispose(),this.sunMat.dispose(),this.skyMat.dispose(),this.quad.dispose()}}function Gh(y,t,s,e,i,n){const o=n<=500||i<=940&&globalThis.navigator?.maxTouchPoints>0,r=o?8:Math.min(19,Math.max(9,Math.floor(i*n/69e3))),a=[],l=[],c=new U,h=s.position,u=o?10:343,d=o?91:111,m=n-(o?63:91);function f(S,T,z,R,L){const[M,A,P]=z;if(c.set(M,A+3,P).project(s),Math.abs(c.z)>1||Math.abs(c.x)>1||Math.abs(c.y)>1)return!1;const F=Math.round(i*(1+c.x)/2),E=Math.round(n*(1-c.y)/2);if(F<u||F>i-8||E<d||E>m)return!1;for(let C=1;C<24;C++){const B=C/24;if(e.getBaseHeight(M+(h.x-M)*B,P+(h.z-P)*B)>A+8+(h.y-A)*B)return!1}const I=Math.ceil((30+T.replace(/[^\x00-\x7F]/g,"xx").length*7+(R?44:0))/2);for(const[C,B]of[[0,-28],[0,28],[I,-30],[-I,-30],[I,30],[-I,30]]){const N=F+C,H=E+B;if(!(N-I<u||N+I>i-9||H<d+13||H>m-13)&&!(!o&&N+I>i-207&&H<320)&&!l.some(V=>Math.abs(V.x-N)<V.r+I+4&&Math.abs(V.y-H)<34)&&!a.some((V,O)=>Math.abs(V.x-N)<I+4&&Math.abs(V.y-H)<18||Math.abs(V.x+V.dx-F)<l[O].r+4&&Math.abs(V.y+V.dy-E)<18||Math.hypot(V.x-F,V.y-E)<12))return l.push({x:N,y:H,r:I}),a.push({id:S,name:T,sub:R,trail:L,x:F,y:E,dx:C,dy:B}),!0}return!1}function p(S){for(const T of[.4,.64,.2,.82,.08,.95])if(f("run-"+S.id,S.name,S.points[Math.floor((S.points.length-1)*T)],void 0,S))return}t&&p(t);const g=o?2:4,x=[...y.landmarks].sort((S,T)=>+(S.kind==="hotel")-+(T.kind==="hotel"));for(const S of x){if(a.length>=g+1)break;S.kind==="hotel"&&a.some(T=>T.id.startsWith("poi-")&&/酒店|饭店|Club ?Med/.test(T.name))||f("poi-"+S.id,S.name,S.pos,o||S.kind==="city"||S.name.includes("m)")?"":S.elev+"m")}const w=y.lifts.filter(S=>S.type!=="magic_carpet"&&S.pylons.length>1),v=a.length+(o?2:3);for(const S of[!0,!1,!0])for(const T of w){const z="stop-"+T.id+(S?"-top":"-base");if(a.length>=v||a.some(M=>M.id===z))continue;const R=T.pylons[S?T.pylons.length-1:0],L=T.name.replace(/（[A-Z]）/g,"").replace(/\s*\(.*\)/g,"");if(f(z,L+(S?"上站":"下站"),R,o?"":(S?T.topElevation:T.baseElevation)+"m"))break}const b=y.trails.filter(S=>S.id!==t?.id),k=S=>(S.name.startsWith("未命名")?0:1e4)+S.length;for(const S of b.sort((T,z)=>k(z)-k(T))){if(a.length>=r)break;p(S)}return a}class Yh{constructor(t,s,e){this.container=t,this.callbacks=s,this.resortMeta=e?.resortMeta??null,this.resortMeta&&(this.climateCtx=Da(this.resortMeta)),e?.initialRideStyle&&(this.currentRideStyle=e.initialRideStyle),e?.initialStance&&(this.currentStance=e.initialStance),e?.initialOutfit&&(this.currentOutfit=e.initialOutfit),e?.initialTimeOfDay&&(this.currentTimeOfDay=e.initialTimeOfDay),e?.initialWeatherMode&&(this.currentWeatherMode=e.initialWeatherMode),e?.initialCrowdLevel&&(this.currentCrowdLevel=e.initialCrowdLevel);const i=t.clientWidth||window.innerWidth,n=t.clientHeight||window.innerHeight;this.mobilePerf=La(),this.debugPerfDom=typeof window<"u"&&window.location.search.includes("debug=1"),this.quality=new Fa(this.mobilePerf,navigator.hardwareConcurrency,navigator.deviceMemory),this.scene=new Mi,this.camera=new Oo(54,i/n,this.mobilePerf?8:.25,this.mobilePerf?32e3:36e3),this.camera.position.copy(this.overviewCamPos),this.renderer=new Br({antialias:this.mobilePerf,powerPreference:"high-performance",logarithmicDepthBuffer:!1}),this.renderer.setPixelRatio(this.quality.pixelRatio(i,n,window.devicePixelRatio||1)),this.renderer.setSize(i,n),this.renderer.toneMapping=on,this.renderer.toneMappingExposure=this.mobilePerf?1.06:1.02,this.renderer.outputColorSpace=Gt,this.renderer.shadowMap.enabled=!0,this.renderer.shadowMap.type=Ir,this.renderer.shadowMap.autoUpdate=!1,this.renderer.shadowMap.needsUpdate=!0,t.appendChild(this.renderer.domElement),this.postFX=new Fl(this.renderer,this.scene,this.camera,i,n,this.mobilePerf),this.controls=new Ba(this.camera,this.renderer.domElement),this.controls.enableDamping=!0,this.controls.dampingFactor=.065,this.controls.maxPolarAngle=Math.PI*.475,this.controls.minDistance=240,this.controls.maxDistance=8800,this.controls.target.copy(this.overviewLookPos),this.controls.update(),this.terrain=new hl(this.mobilePerf),this.atmosphere=new gl(this.scene,this.renderer,this.mobilePerf),this.terrain.snowDepth=this.atmosphere.snowDepth,this.atmosphere.setGeoContext(this.climateCtx.lat,this.climateCtx.peakElevation),this.innerLightBaker=new In(this.renderer,this.mobilePerf?{resolution:1024,sunSteps:128,sunGrowth:1.048,skyAzimuths:8,skySteps:32,skyGrowth:1.14,softness:11,bias:1.3,forestShadow:.34,treeHeight:13,aoPower:1.52,tpiNear:40,tpiFar:180,tpiGain:1.75,tpiAmp:.12}:{resolution:1025,sunSteps:176,sunGrowth:1.038,skyAzimuths:12,skySteps:44,skyGrowth:1.1,softness:12,bias:1.2,forestShadow:.35,treeHeight:13,aoPower:1.55,tpiNear:40,tpiFar:180,tpiGain:1.8,tpiAmp:.12}),this.outerLightBaker=new In(this.renderer,this.mobilePerf?{resolution:320,sunSteps:96,sunGrowth:1.07,skyAzimuths:8,skySteps:24,skyGrowth:1.2,softness:13,bias:2.8,aoPower:1.5,tpiNear:320,tpiFar:1470,tpiGain:1.7,tpiAmp:.12}:{resolution:512,sunSteps:122,sunGrowth:1.06,skyAzimuths:10,skySteps:34,skyGrowth:1.16,softness:15,bias:1.65,aoPower:1.55,tpiNear:236,tpiFar:1450,tpiGain:1.8,tpiAmp:.12}),this.collisions=new eh,this.park=new Jc(this.terrain),this.skiJumps=new th(this.terrain);const o=this.mobilePerf?this.renderer.getContext().getContextAttributes()?.antialias===!0:this.renderer.capabilities.maxSamples>=4;this.resortBuilder=new $c(this.terrain,this.collisions,this.park,this.mobilePerf,o),this.mobilePerf||(this.postFX.panes=this.resortBuilder.windowReflections,this.postFX.panes.useHistory=!0),this.character=new Th,this.physics=new Ph(this.terrain,this.park,this.collisions),this.physics.preferredStance=this.currentStance,this.vfx=new Dh(this.terrain,this.mobilePerf),this.crowd=new Uh(this.terrain,this.mobilePerf,this.vfx),e?.sharedAudio?(this.audio=e.sharedAudio,this.ownsAudio=!1):(this.audio=new Ia,this.ownsAudio=!0),this.audio.onTrackChange=r=>this.callbacks.onBgmTrackChange?.(r),this.challenges=new Ea(this.terrain),e?.initialHeatmap&&(this.terrain.shaderUniforms.uHeatmapOpacity.value=.72),this.scene.add(this.resortBuilder.group),this.scene.add(this.park.group),this.scene.add(this.skiJumps.group),this.scene.add(this.challenges.group),this.scene.add(this.character.container),this.mobilePerf||(this.character.visor=new Nr(this.terrain,this.collisions,this.crowd),this.terrain.riderShadow=this.postFX.riderShadow=new Gr(this.character,this.atmosphere.sunDir,this.renderer,this.crowd,this.atmosphere.sunLight.shadow)),this.scene.add(this.vfx.group),this.scene.add(this.crowd.group),this.character.setVisible(!1),this.nightPisteLight=new Lo(16774366,0,88,1.5),this.nightAheadLight=new Lo(16773332,0,95,1.5),this.scene.add(this.nightPisteLight,this.nightAheadLight),this.onResizeBound=()=>{this.paused||!this.rafId?this.handleResize():this.pendingResize=!0},this.onKeyDownBound=this.handleKeyDown.bind(this),this.onKeyUpBound=this.handleKeyUp.bind(this),this.onPointerDownBound=this.handlePointerDown.bind(this),this.onPointerMoveBound=this.handlePointerMove.bind(this),this.onPointerUpBound=this.handlePointerUp.bind(this),window.addEventListener("resize",this.onResizeBound),window.addEventListener("keydown",this.onKeyDownBound),window.addEventListener("keyup",this.onKeyUpBound),this.renderer.domElement.addEventListener("pointerdown",this.onPointerDownBound),window.addEventListener("pointermove",this.onPointerMoveBound),window.addEventListener("pointerup",this.onPointerUpBound)}mobilePerf;renderer;postFX;scene;camera;controls;terrain;atmosphere;collisions;park;skiJumps;resortBuilder;character;physics;vfx;crowd;audio;ownsAudio=!0;resortMeta=null;climateCtx=_a;overviewCamPos=new U(-680,960,-1120);overviewLookPos=new U(780,310,120);overviewShadowCenter=new U(600,300,150);overviewShadowRadius=2100;challenges;nightPisteLight;nightAheadLight;feedback=new Ha;prevAirborneAudio=!1;lastClickTime=0;mobileFramePhase=0;activeDragPointerId=null;lastOverviewPinSig="";resortData=null;mode="overview";cameraMode="third";currentRideStyle="snowboard";currentStance="regular";currentOutfit="crimson_pro";selectedTrail=null;gondolaTrackIndex=0;activeLiftTrack=null;rideT=0;rideTimeScale=1;rideCamView="outside";rideYawOffset=0;ridePitchOffset=0;currentNearbyLift=null;currentTimeOfDay="sunset";currentCrowdLevel="auto";currentWeatherMode="live";liveWeatherCache=null;activeWeatherInfo=null;previewProgress=.04;previewFocalMm=35;previewYawOffset=0;previewPitchOffset=0;isDraggingPreview=!1;lastPointerX=0;lastPointerY=0;keys={left:!1,right:!1,tuck:!1,brake:!1,shiftMod:!1,flipFwd:!1,flipBack:!1,jump:!1,trick:!1};raycaster=new Er;pointerDownPos=new Dt;camPosSmooth=new U;camLookSmooth=new U;camRelOffsetSmooth=new U(0,1.4,3.2);chasePosOffsetSmooth=new U(0,1.5,2.8);chaseLookOffsetSmooth=new U(0,-1.2,-18);camHeadingSmooth=0;camRollSmooth=0;pursuitSpeed=0;pursuitSide=0;pursuitVelocity=new U;lateralLoad=0;slopeLoad=0;skiOrbitYaw=0;skiOrbitPitch=0;skiOrbitIdleSec=99;wardrobeShowcaseSec=0;camTransitioning=!1;inspectingLandmark=!1;camTargetPos=new U;camTargetLook=new U;tmpFwdBody=new U;tmpRightBody=new U;tmpFwdCam=new U;tmpRightCam=new U;tmpSlopeFwd=new U;tmpDesiredPos=new U;tmpDesiredLook=new U;tmpDesiredOffset=new U;tmpDesiredLookOffset=new U;crowdClearance=0;cameraAnchor=new U;tmpBehindDir=new U;rafId=0;clock=new Un;elapsed=0;uiEmitAcc=0;disposed=!1;paused=!1;lastTelemetry=null;photoCam=null;innerLightBaker;outerLightBaker;macroLightReady=!1;quality;aoRequested=!0;pendingQualityApply=!1;pendingResize=!1;debugPerfDom;onResizeBound;onKeyDownBound;onKeyUpBound;onPointerDownBound;onPointerMoveBound;onPointerUpBound;async init(){const t=xt(this.resortMeta?.dataDir??"/data/resorts/jiangjunshan").replace(/\/$/,""),s=(f,p,g)=>{this.disposed||this.callbacks.onProgress?.({percent:f,stage:p,detail:g})},e=()=>new Promise(f=>requestAnimationFrame(()=>f())),i=[["gondola_pro",xt("/models/gondola_pro.glb?v=2"),164e3],["chairlift_pro",xt("/models/chairlift_pro.glb"),56e3],["lift_pylon",xt("/models/lift_pylon.glb?v=2"),153e3],["lift_terminal",xt("/models/lift_terminal.glb?v=4"),253456],["summit_lodge",xt("/models/summit_lodge.glb?v=5"),782216],["base_lodge",xt("/models/base_lodge.glb?v=5"),1042336],["resort_chalet",xt("/models/resort_chalet.glb?v=5"),319532],["pine_tree",xt("/models/pine_tree.glb"),105e3],["pine_larch",xt("/models/pine_larch.glb"),16e4],["snow_cannon",xt("/models/snow_cannon.glb"),1e4],["snowcat",xt("/models/snowcat.glb"),38e3],["ski_jump_tower",xt("/models/ski_jump_tower.glb"),18e3],["park_rail",xt("/models/park_rail.glb"),9e3],["park_box",xt("/models/park_box.glb"),6e3],["npc_ski",xt("/models/npc_ski.glb?v=15"),1093712],["npc_snowboard",xt("/models/npc_snowboard.glb?v=15"),1040488]],n={terrain_meta:400,heightmap:21e5,terrain_splat:86e4,resort_data:95e3,city_data:185e3,skier_pro:155e4,snowboarder_pro:145e4,snowboard_pro:75e3,freeride_pack:2101716};for(const[f,,p]of i)n[f]=p;const o=new Na(n,(f,p,g,x)=>{const w=Math.min(1,f/p),v=Math.min(68,Math.max(4,Math.round(4+w*64)));let b="正在并行下载卫星高程 DEM 与雪道贴图";w>.4&&w<=.8?b="正在加载 3D 滑手、缆车与雪场建筑模型":w>.8&&(b="正在解析 3D 模型与远景群山高程"),s(v,b,`${$o(f)} / ${$o(p)} · 资源 ${g}/${x}`)});s(4,"正在连接雪场数据与 3D 资源","初始化卫星 DEM 与模型并发加载");const r=Promise.all(i.map(([f,p,g])=>Ua(p,g,o.makeReporter(f)).catch(()=>null))),[,a,l,c]=await Promise.all([this.terrain.load(t,{onMeta:o.makeReporter("terrain_meta"),onHeightmap:o.makeReporter("heightmap"),onSplat:o.makeReporter("terrain_splat")}),Ao(`${t}/resort_data.json?v=jl3`,95e3,o.makeReporter("resort_data")),Ao(`${t}/city_data.json`,185e3,o.makeReporter("city_data")),(this.resortMeta?.id??"jiangjunshan")==="jiangjunshan"?fetch(`${t}/valley_streets.json`).then(f=>f.ok?f.json():void 0).catch(()=>{}):void 0,this.character.load((f,p,g)=>o.makeReporter(f)(p,g)),this.atmosphere.loadRealOuterVista(t,this.terrain.rockRelief,this.terrain.scree,this.terrain.winterCover.texture),r]);if(this.disposed||(o.emit(!0),s(72,"正在计算实景压雪雪道与高程网格",`${a.trails.length} 条雪道 · ${a.lifts.length} 条索道`),await e(),this.disposed))return;if(c?.roads)for(const f of c.roads){for(const p of f.pts)p[1]=this.terrain.getHeight(p[0],p[2]);l.roads.push(f)}this.resortData=a;const h=this.resortMeta?.id??"jiangjunshan",u=this.resortMeta?.shortName??a.resort.name;if(this.atmosphere.setGeoContext(this.resortMeta?.lat??this.climateCtx.lat??47.83,this.resortMeta?.peakElevation??a.resort.peakElevation??1325,this.resortMeta?.lon??this.climateCtx.lon??88.14),this.challenges.setDefinitions(Oa(h,u,a.trails)),this.terrain.gradeTrails(a.trails),s(80,"正在构建地形公园、U型池与跳台群","对齐雪面高程与起跳台曲线"),await e(),this.disposed||(await this.park.build(a.trails),this.disposed)||(this.terrain.setHeightOverride((f,p,g)=>this.park.getWorldHeight(f,p,g),(f,p,g)=>this.park.intersects(f,p,g)),this.skiJumps.build(a.trails),this.atmosphere.joinTerrain(this.terrain.mesh.geometry),this.physics.setSkiJumpSystem(this.skiJumps),s(88,"正在装配缆车索道、雪具大厅与 AI 滑手","构建雪道护栏、森林与山顶地标"),await e(),this.disposed))return;const d=this.resortMeta?.litBy?`LIT BY @${this.resortMeta.litBy.name||this.resortMeta.litBy.github}`:void 0;if(await Promise.all([this.resortBuilder.buildAll(a,l,d),this.crowd.init(a.trails,a.lifts,a.landmarks,this.character.fabricRelief)]),this.disposed||(s(96,"正在初始化太阳大气光照与实时气象","编译着雪面色器并烘焙首帧阴影"),await e(),this.disposed))return;this.initMacroTerrainLight(),rn(this.scene),this.mobilePerf&&this.character.detail.mobileShadows(this.character.trickGroup,this.atmosphere.sunLight.shadow),this.postFX.riderShadow?.attachReceivers(),dl(this.scene),this.physics.setResortName(u),this.physics.setTrails(a.trails,a.lifts),this.crowd.setObstacles(this.collisions),this.physics.setCrowdCollider((f,p,g)=>this.crowd.resolvePlayerCollision(f,p,g)),this.character.setStyle(this.currentRideStyle),this.character.applyOutfit(this.currentOutfit),this.physics.style=this.currentRideStyle,this.computeOverviewFraming(h,a),this.camera.position.copy(this.overviewCamPos),this.controls.target.copy(this.overviewLookPos),this.controls.update(),this.setTimeOfDay(this.currentTimeOfDay),this.applyQuality(),this.resortBuilder.setForestShadowCast(!1),this.atmosphere.focusShadowOn(this.overviewShadowCenter,this.overviewShadowRadius);const m=a.trails.find(f=>f.name==="金光大道")||a.trails.find(f=>f.featured)||a.trails[0];if(this.selectedTrail=m,this.resortBuilder.highlightTrail(null,!0),this.refreshWeatherAndCrowd(),Wa(this.climateCtx).then(f=>{this.disposed||(this.liveWeatherCache=f,this.refreshWeatherAndCrowd())}),this.renderer.shadowMap.needsUpdate=!0,this.lastOverviewPinSig="",rn(this.scene),this.renderer.extensions.has("KHR_parallel_shader_compile")){s(99,"正在准备雪场材质","预编译雪道、建筑与索道的着色器");const f=this.character.container.visible;this.character.container.visible=!0;const p=[this.resortBuilder.group,this.crowd.riders,this.park.group,this.skiJumps.group,this.character.container];if(this.mobilePerf)for(const g of p)this.renderer.compile(g,this.camera,this.scene);else this.postFX.precompile(p);if(this.character.container.visible=f,await e(),this.disposed)return}s(100,"雪场实景加载完成",`${u} · 准备进入沙盘`),this.callbacks.onLoaded(a),this.clock.start(),this.animate()}computeOverviewFraming(t,s){if(t==="jiangjunshan"){this.overviewLookPos.set(780,310,120),this.overviewCamPos.set(-680,960,-1120),this.overviewShadowCenter.set(600,300,150),this.overviewShadowRadius=2100;return}let e=1/0,i=-1/0,n=1/0,o=-1/0,r=0,a=0,l=0,c=0,h=0,u=0;for(const A of s.trails){if(A.points.length<2)continue;const P=A.points[0],F=A.points[A.points.length-1];h+=F[0]-P[0],u+=F[2]-P[2];for(const E of A.points)E[0]<e&&(e=E[0]),E[0]>i&&(i=E[0]),E[2]<n&&(n=E[2]),E[2]>o&&(o=E[2]),r+=E[0],a+=E[1],l+=E[2],c++}if(c===0)return;const d=r/c,m=a/c,f=l/c,p=Math.max(1400,Math.hypot(i-e,o-n)),g=Math.hypot(h,u),x=g>10?h/g:-.65,w=g>10?u/g:-.76,v=-w,b=x,k=D.clamp(p*.62,1350,3900),S=D.clamp(p*.3,560,1550),T=this.terrain.meta.worldSize*.46,z=D.clamp(d+x*k+v*k*.28,-T,T),R=D.clamp(f+w*k+b*k*.28,-T,T),L=this.terrain.getBaseHeight(z,R),M=Math.max(m+S,L+380);this.overviewLookPos.set(d,m+40,f),this.overviewCamPos.set(z,M,R),this.overviewShadowCenter.set(d,m,f),this.overviewShadowRadius=D.clamp(p*.65,1800,4200)}setTimeOfDay(t){this.currentTimeOfDay=t,this.atmosphere.applyPreset(t),this.rebakeMacroSunLight(),this.terrain.shaderUniforms.uNightFactor.value=this.atmosphere.nightFactor,this.terrain.shaderUniforms.uSunDir.value.copy(this.atmosphere.sunDir),this.terrain.shaderUniforms.uSunColor.value.copy(this.atmosphere.sunColor),this.resortBuilder.setNightFactor(this.atmosphere.nightFactor),this.skiJumps.setNightFactor(this.atmosphere.nightFactor),t==="sunset"?(this.postFX.configureMood(.2,1.75,this.atmosphere.sunColor,this.atmosphere.nightFactor),this.vfx.setTint(16768959,this.atmosphere.sunDir,this.atmosphere.sunColor,this.atmosphere.nightFactor)):t==="night"?(this.postFX.configureMood(.32,.85,this.atmosphere.sunColor,this.atmosphere.nightFactor),this.vfx.setTint(13163775,this.atmosphere.sunDir,this.atmosphere.sunColor,this.atmosphere.nightFactor)):(this.postFX.configureMood(.12,2.6,this.atmosphere.sunColor,this.atmosphere.nightFactor),this.vfx.setTint(16777215,this.atmosphere.sunDir,this.atmosphere.sunColor,this.atmosphere.nightFactor)),this.refreshWeatherAndCrowd(),this.renderer.shadowMap.needsUpdate=!0}setHeatmap(t){this.terrain.shaderUniforms.uHeatmapOpacity.value=t?.72:0}initMacroTerrainLight(){const t=this.terrain.getHeightFieldSource();this.innerLightBaker.setSplat(this.terrain.splatTexture),this.innerLightBaker.setDistrict(this.terrain.district),this.innerLightBaker.setHeightField(t),this.innerLightBaker.bakeSky(),this.innerLightBaker.bakeSun(this.atmosphere.sunDir),_t.uTlHeight.value=this.innerLightBaker.heightTexture,_t.uTlSunVis.value=this.innerLightBaker.sunTexture,_t.uTlSkyVis.value=this.innerLightBaker.skyTexture,_t.uTlBounds.value.set(t.minX,t.minZ,t.worldSize,t.worldSize);const s=this.atmosphere.getOuterHeightFieldSource();s&&(this.outerLightBaker.setHeightField(s),this.outerLightBaker.bakeSky(),this.outerLightBaker.bakeSun(this.atmosphere.sunDir),this.atmosphere.setOuterLightTextures(this.outerLightBaker.sunTexture,this.outerLightBaker.skyTexture)),this.macroLightReady=!0}rebakeMacroSunLight(){if(!this.macroLightReady)return;this.innerLightBaker.bakeSun(this.atmosphere.sunDir),this.atmosphere.getOuterHeightFieldSource()&&(this.outerLightBaker.bakeSun(this.atmosphere.sunDir),this.atmosphere.setOuterLightTextures(this.outerLightBaker.sunTexture,this.outerLightBaker.skyTexture))}setMacroLightStrength(t,s){_t.uTlSunStrength.value=t,_t.uTlAoStrength.value=s,this.atmosphere.setOuterLightStrength(Math.min(t,s))}setMacroLightDebug(t){_t.uTlDebug.value=t}setAmbientOcclusion(t,s=.24,e=.5){this.aoRequested=t,this.postFX.setAmbientOcclusion(t&&this.quality.ao,s,Math.min(e,this.quality.aoScale))}setToneMappingMode(t){const s={agx:Hr,aces:on,neutral:_r};this.renderer.toneMapping=s[t]}setGrading(t){this.postFX.setGrading(t)}setExposure(t){this.renderer.toneMappingExposure=t}setSnowAlbedoScale(t){this.terrain.shaderUniforms.uAlbedoScale.value=t}setLightBudget(t){t.sun!==void 0&&(this.atmosphere.sunLight.intensity=t.sun),t.hemi!==void 0&&(this.atmosphere.hemiLight.intensity=t.hemi),t.env!==void 0&&(this.scene.environmentIntensity=t.env)}setCrowdLevel(t){this.currentCrowdLevel=t,this.refreshWeatherAndCrowd(),this.renderer.shadowMap.needsUpdate=!0}setWeatherMode(t){this.currentWeatherMode=t,this.refreshWeatherAndCrowd(),this.renderer.shadowMap.needsUpdate=!0}refreshWeatherAndCrowd(){const t=this.liveWeatherCache||Ga(this.climateCtx),s=ja(this.currentWeatherMode,t);this.activeWeatherInfo=s,this.atmosphere.applyWeather(s),this.vfx.setWeather(s);const e=D.degToRad(s.windDirDeg),i=s.windKmh/3.6,n=s.condition==="heavy_snow"?.09:s.condition==="light_snow"?.025:0;this.physics.setWeatherParams(n,-Math.sin(e)*i,-Math.cos(e)*i);const o=Va(this.currentCrowdLevel,this.currentTimeOfDay,s,this.climateCtx);this.crowd.setDynamicCounts(o.renderActiveNpcs,o.renderPrepNpcs),this.callbacks.onWeatherUpdate?.(s),this.callbacks.onCrowdReportUpdate?.(o)}setRideStyle(t){const s=this.currentRideStyle!==t;this.currentRideStyle=t,this.character.setStyle(t),this.physics.style=t,this.physics.preferredStance=this.currentStance,s&&(this.physics.ridingSwitch=!1,this.vfx.breakTrack(),this.callbacks.onRideStyleChange?.(t))}getRideStyle(){return this.currentRideStyle}setPreferredStance(t){this.currentStance=t,this.physics.preferredStance=t,this.physics.ridingSwitch=!1,this.callbacks.onStanceChange?.(t)}toggleStance(){if(this.currentRideStyle==="snowboard"){const s=(this.physics.ridingSwitch?this.physics.preferredStance==="regular"?"goofy":"regular":this.physics.preferredStance)==="regular"?"goofy":"regular";this.setPreferredStance(s)}else this.physics.ridingSwitch=!this.physics.ridingSwitch}setOutfit(t,s=!1){this.currentOutfit=t,this.character.applyOutfit(t),s&&this.mode==="ski"&&this.cameraMode==="third"&&(this.wardrobeShowcaseSec=2.8),this.callbacks.onOutfitChange?.(t)}cycleOutfit(){const t=uo.findIndex(e=>e.id===this.currentOutfit),s=uo[(t+1)%uo.length];this.setOutfit(s.id,!0)}setTechnique(t){this.physics.technique=t,this.callbacks.onTechniqueChange?.(t)}syncMobileCameraClipPlanes(){if(!this.mobilePerf)return;let t=.85;const s=32e3;this.mode==="overview"?t=8:this.mode==="ski"&&this.cameraMode==="first"&&(t=.28),(Math.abs(this.camera.near-t)>.001||Math.abs(this.camera.far-s)>1)&&(this.camera.near=t,this.camera.far=s,this.camera.updateProjectionMatrix())}setCameraMode(t){if(this.crowdClearance=0,this.cameraMode=t,t==="filmer"){this.skiOrbitYaw=0,this.skiOrbitPitch=0;const s=new U(-Math.sin(this.physics.headingRad),0,-Math.cos(this.physics.headingRad)),e=new U(Math.cos(this.physics.headingRad),0,-Math.sin(this.physics.headingRad));this.camRelOffsetSmooth.set(s.x*2.45+e.x*1.75,1.24,s.z*2.45+e.z*1.75)}else if(t==="third"){const s=new U(-Math.sin(this.physics.headingRad),0,-Math.cos(this.physics.headingRad));this.pursuitSpeed=0,this.pursuitSide=0,this.lateralLoad=this.slopeLoad=0,this.pursuitVelocity.copy(this.physics.vel),this.chasePosOffsetSmooth.set(-s.x*3.35,1.52,-s.z*3.35),this.chaseLookOffsetSmooth.set(s.x*20,-1.5,s.z*20)}this.mode==="ski"&&(this.character.setVisible(!0),this.character.setFirstPersonMode(t==="first")),this.syncMobileCameraClipPlanes(),this.callbacks.onCameraModeChange?.(t)}setPaused(t){this.paused=t,t||(this.renderer.info.autoReset=!0,this.clock.getDelta())}isPaused(){return this.paused}setPhotoCamera(t,s,e,i,n,o,r=50){const a=new U(t,s,e),l=new U(i,n,o),c=Math.tan(r*Math.PI/360)*this.camera.near,h=Math.max(.42,c*Math.hypot(1,this.camera.aspect)+.19);!this.collisions.inBuilding(i,o,.35)&&a.distanceToSquared(l)<324&&this.collisions.clipCamera(l,a),a.y=Math.max(a.y,this.terrain.getHeight(a.x,a.z)+h),this.photoCam={pos:a,look:l,fov:r}}clearPhotoCamera(){this.photoCam=null}setPhotoCameraRelative(t,s,e,i=1,n=50){const o=this.physics.headingRad,r=-Math.sin(o),a=-Math.cos(o),l=Math.cos(o),c=-Math.sin(o),h=this.physics.pos;this.setPhotoCamera(h.x+r*t+l*s,h.y+e,h.z+a*t+c*s,h.x,h.y+i,h.z,n)}applyPhotoCamera(){if(!this.photoCam)return;this.camera.position.copy(this.photoCam.pos),this.camera.up.set(0,1,0),this.camera.lookAt(this.photoCam.look);const t=D.clamp(this.photoCam.pos.distanceTo(this.photoCam.look)*1.7,this.mobilePerf?56:86,1600);this.atmosphere.focusShadowOn(this.photoCam.look,t,!0),this.renderer.shadowMap.needsUpdate=!0,Math.abs(this.camera.fov-this.photoCam.fov)>.01&&(this.camera.fov=this.photoCam.fov,this.camera.updateProjectionMatrix())}getRenderStats(){const t=this.renderer.info;return{calls:t.render.calls,triangles:t.render.triangles,geometries:t.memory.geometries,textures:t.memory.textures,programs:t.programs?.length??0}}setMuted(t){this.audio.setMuted(t)}setBgmTrack(t){this.audio.unlock(),this.audio.setBgmTrack(t)}cycleBgmTrack(){return this.audio.unlock(),this.audio.cycleBgmTrack()}setAutoCruise(t){this.physics.autoCruise=t,this.callbacks.onAutoCruiseChange(t)}selectTrail(t,s=!0){if(this.selectedTrail=t,this.mode==="overview"){if(this.nightPisteLight.intensity=0,this.nightAheadLight.intensity=0,this.resortBuilder.highlightTrail(t.id,!0),s&&t.points.length>=2){this.inspectingLandmark=!1,this.controls.minDistance=240,this.atmosphere.focusShadowOn(this.overviewShadowCenter,this.overviewShadowRadius),this.renderer.shadowMap.needsUpdate=!0;const e=t.points[Math.floor(t.points.length*.4)],i=t.points[0];this.camTargetLook.set(e[0],e[1],e[2]);const n=t.points[t.points.length-1],o=n[0]-i[0],r=n[2]-i[2],a=Math.max(100,Math.hypot(o,r)),l=o/a,c=r/a;this.camTargetPos.set(e[0]+l*900-c*620,Math.max(i[1]+420,e[1]+580),e[2]+c*900+l*620),this.camTransitioning=!0}}else this.mode==="preview"?this.enterPreviewMode(t,.04):this.mode==="ski"&&this.startSkiing(t,.02)}focusLandmark([,,t,s,e,i,n,o]){if(this.mode!=="overview")return;this.camTransitioning=!1,this.inspectingLandmark=!0,this.controls.minDistance=14;const r=this.terrain.getBaseHeight(t,s)+e;this.resortBuilder.highlightTrail(null,!1),this.controls.target.set(t,r,s),this.camera.position.copy(this.controls.target).add(new U(i,n,o)),this.camera.position.y=Math.max(this.camera.position.y,this.terrain.getBaseHeight(this.camera.position.x,this.camera.position.z)+5),this.controls.update(),this.atmosphere.focusShadowOn(this.controls.target,Math.max(55,Math.hypot(i,o)),!0),this.renderer.shadowMap.needsUpdate=!0}enterOverviewMode(){this.inspectingLandmark=!1,this.controls.minDistance=240,this.mode="overview",this.challenges.stop(),this.callbacks.onChallengeUpdate?.(this.challenges.getStatus()),this.controls.enabled=!0,this.character.setVisible(!1),this.resortBuilder.highlightTrail(this.selectedTrail?.id??null,!0),this.resortBuilder.setForestShadowCast(!1),this.camera.fov=55,this.syncMobileCameraClipPlanes(),this.camera.updateProjectionMatrix(),this.atmosphere.focusShadowOn(this.overviewShadowCenter,this.overviewShadowRadius),this.mobilePerf&&(this.renderer.shadowMap.needsUpdate=!0),this.camTargetLook.copy(this.overviewLookPos),this.camTargetPos.copy(this.overviewCamPos),this.camTransitioning=!0}boardLift(t){this.audio.unlock();const s=this.resortBuilder.animatedLifts;if(s.length===0)return;let e=0;if(t){const a=s.findIndex(l=>l.lift.id===t);e=a>=0?a:0}else e=(this.gondolaTrackIndex+1)%s.length;this.gondolaTrackIndex=e;const i=s[e];this.activeLiftTrack=i,this.rideT=i.isMagicCarpet?.01:.018,this.rideTimeScale=1,this.rideCamView=i.isMagicCarpet?"inside":"outside",this.rideYawOffset=0,this.ridePitchOffset=0,this.currentNearbyLift=null,this.callbacks.onNearbyLiftChange?.(null),this.mode="gondola",this.challenges.stop(),this.callbacks.onChallengeUpdate?.(this.challenges.getStatus()),this.controls.enabled=!1,this.camTransitioning=!1,this.character.setVisible(!1),this.resortBuilder.highlightTrail(null,!1),this.resortBuilder.setForestShadowCast(!0),this.camera.fov=i.isMagicCarpet?64:60,this.syncMobileCameraClipPlanes(),this.camera.updateProjectionMatrix();const n=i.curveUp.getPointAt(this.rideT),o=i.curveUp.getTangentAt(this.rideT),r=new U(-o.z,0,o.x).normalize();this.rideCamView==="outside"?(this.camPosSmooth.copy(n).addScaledVector(o,-10).addScaledVector(r,5.2).add(new U(0,-1.2,0)),this.camLookSmooth.copy(n).addScaledVector(o,20).add(new U(0,-2.5,0))):(this.camPosSmooth.copy(n).add(new U(0,i.isMagicCarpet?1.55:-1.9,0)),this.camLookSmooth.copy(n).addScaledVector(o,24)),this.camera.position.copy(this.camPosSmooth),this.camera.lookAt(this.camLookSmooth),this.callbacks.onModeAutoChange?.("gondola"),this.emitLiftRideStatus(i,i.detachable?1.4:i.speed)}enterGondolaMode(t){const s=this.resortBuilder.animatedLifts;if(s.length!==0)if(t!==void 0){const e=s[t%s.length];this.boardLift(e.lift.id)}else{const e=this.activeLiftTrack?(this.gondolaTrackIndex+1)%s.length:0;this.boardLift(s[e].lift.id)}}setLiftTimeScale(t){this.rideTimeScale=t,this.activeLiftTrack&&this.mode==="gondola"&&this.emitLiftRideStatus(this.activeLiftTrack,this.computeCurrentLiftSpeed(this.activeLiftTrack,this.rideT))}setLiftCamView(t){this.rideCamView=t,this.rideYawOffset=0,this.ridePitchOffset=0,this.activeLiftTrack&&this.mode==="gondola"&&this.emitLiftRideStatus(this.activeLiftTrack,this.computeCurrentLiftSpeed(this.activeLiftTrack,this.rideT))}dismountLiftAtSummit(){const t=this.activeLiftTrack;if(this.activeLiftTrack=null,this.callbacks.onLiftRideUpdate?.({active:!1,liftId:"",name:"",category:"express_gondola",categoryLabel:"",nominalSpeedMs:0,currentSpeedMs:0,timeScale:1,progress:0,elevationM:0,baseElev:0,topElev:0,remainingSec:0,camView:"outside"}),t&&this.resortData){let s=null,e=170;for(const r of this.resortData.trails){if(r.points.length<3)continue;const a=r.points[0],l=Math.hypot(a[0]-t.topPos.x,a[2]-t.topPos.z);l<e&&(e=l,s=r)}if(s){this.callbacks.onModeAutoChange?.("ski"),this.startSkiing(s,.02,!1);return}const i=t.curveUp.getTangentAt(.98),n=t.topPos.x+i.x*16,o=t.topPos.z+i.z*16;this.callbacks.onModeAutoChange?.("ski"),this.dropInAtWorldPoint(n,o);return}this.callbacks.onModeAutoChange?.("ski"),this.startSkiing(this.selectedTrail||void 0,.02,!1)}computeCurrentLiftSpeed(t,s){if(!t.detachable)return t.speed;const e=.032,i=1.4;return s<e?D.lerp(i,t.speed,D.smoothstep(s,0,e)):s>1-e?D.lerp(t.speed,i,D.smoothstep(s,1-e,1)):t.speed}emitLiftRideStatus(t,s){const e=t.curveUp.getPointAt(D.clamp(this.rideT,0,1)),i=Math.round(e.y+this.terrain.meta.baseElev),n=Math.max(0,(1-this.rideT)*t.length),o=Math.round(n/Math.max(.5,t.speed));this.callbacks.onLiftRideUpdate?.({active:!0,liftId:t.lift.id,name:t.lift.name,category:t.category,categoryLabel:t.categoryLabel,nominalSpeedMs:t.speed,currentSpeedMs:Math.round(s*100)/100,timeScale:this.rideTimeScale,progress:D.clamp(this.rideT,0,1),elevationM:i,baseElev:t.lift.baseElevation,topElev:t.lift.topElevation,remainingSec:o,camView:this.rideCamView})}findNearbyLift(t,s){let e=null,i=1/0;for(const n of this.resortBuilder.animatedLifts){const o=Math.hypot(t-n.basePos.x,s-n.basePos.z),r=n.curveUp.getPointAt(.06),a=Math.hypot(t-r.x,s-r.z),l=Math.min(o,a+28),c=n.isMagicCarpet?65:105;l<c&&l<i&&(i=l,e=n)}return e?{liftId:e.lift.id,name:e.lift.name,category:e.category,categoryLabel:e.categoryLabel,speedMs:e.speed,baseElev:e.lift.baseElevation,topElev:e.lift.topElevation,lengthM:Math.round(e.length),distanceM:Math.round(i),estDurationSec:Math.round(e.length/e.speed)}:null}getCurrentGondolaName(){if(this.activeLiftTrack)return this.activeLiftTrack.lift.name;const t=this.resortBuilder.animatedLifts[0];return t?t.lift.name:"3号高速箱式索道"}enterPreviewMode(t,s=.04){const e=t||this.selectedTrail||this.resortData?.trails[0];e&&(this.selectedTrail=e,this.mode="preview",this.challenges.stop(),this.callbacks.onChallengeUpdate?.(this.challenges.getStatus()),this.controls.enabled=!1,this.camTransitioning=!1,this.character.setVisible(!1),this.resortBuilder.highlightTrail(null,!1),this.resortBuilder.setForestShadowCast(!0),this.syncMobileCameraClipPlanes(),this.previewYawOffset=0,this.previewPitchOffset=0,this.setPreviewProgress(s))}setPreviewFocalMm(t){this.previewFocalMm=t;const s=D.radToDeg(2*Math.atan(24/(2*t)));this.camera.fov=s,this.camera.updateProjectionMatrix()}setPreviewProgress(t){if(this.previewProgress=D.clamp(t,0,.96),!this.selectedTrail||this.selectedTrail.points.length<2)return;const s=this.selectedTrail.points,e=this.previewProgress*(s.length-1),i=Math.min(s.length-2,Math.floor(e)),n=e-i,o=s[i],r=s[i+1],a=D.lerp(o[0],r[0],n),l=D.lerp(o[2],r[2],n),c=this.terrain.getHeight(a,l),h=Math.min(s.length-1,i+4),u=s[h],d=u[0],m=u[2],f=this.terrain.getHeight(d,m);this.camera.position.set(a,c+1.72,l),this.setPreviewFocalMm(this.previewFocalMm),this.updatePreviewCameraLook(a,c+1.72,l,d,f+1.1,m),this.atmosphere.focusShadowOn(new U(a,c,l),this.mobilePerf?110:360,this.mobilePerf),this.mobilePerf&&(this.renderer.shadowMap.needsUpdate=!0);const p=Math.round(c+this.terrain.meta.baseElev),g=Math.round(this.terrain.getSlopeDeg(a,l)*10)/10,x=this.selectedTrail.endElevation;this.callbacks.onPreviewUpdate({elevationM:p,slopeDeg:g,remainingLengthM:Math.round(this.selectedTrail.length*(1-this.previewProgress)),remainingDropM:Math.max(0,p-x),progress:this.previewProgress})}updatePreviewCameraLook(t,s,e,i,n,o){const r=new U(i-t,n-s,o-e).normalize(),a=Math.atan2(r.x,r.z),l=Math.asin(D.clamp(r.y,-.95,.95)),c=a+this.previewYawOffset,h=D.clamp(l+this.previewPitchOffset,-1.25,.85),u=new U(Math.sin(c)*Math.cos(h),Math.sin(h),Math.cos(c)*Math.cos(h));this.camera.lookAt(t+u.x*80,s+u.y*80,e+u.z*80)}startSkiing(t,s,e=!1){this.audio.unlock();const i=t||this.selectedTrail||this.resortData?.trails[0];if(!i)return;this.selectedTrail=i;const n=s!==void 0?s:this.mode==="preview"?this.previewProgress:.02;this.mode="ski",this.controls.enabled=!1,this.camTransitioning=!1,this.vfx.clearTracks(),this.resortBuilder.highlightTrail(null,!1),this.resortBuilder.setForestShadowCast(!0),this.physics.style=this.currentRideStyle,this.physics.preferredStance=this.currentStance,this.character.setStyle(this.currentRideStyle),this.character.applyOutfit(this.currentOutfit),this.character.setVisible(!0),this.character.setFirstPersonMode(this.cameraMode==="first"),this.physics.spawnOnTrail(i,n),this.physics.autoCruise=e,this.callbacks.onAutoCruiseChange(e),this.camHeadingSmooth=this.physics.headingRad,this.camRollSmooth=0,this.skiOrbitYaw=0,this.skiOrbitPitch=0,this.wardrobeShowcaseSec=0;const o=new U(-Math.sin(this.physics.headingRad),0,-Math.cos(this.physics.headingRad));if(this.physics.isOnJumpInrun()){const r=this.physics.pos.x-o.x*2.65,a=this.physics.pos.z-o.z*2.65,l=this.skiJumps.queryInrun(r,a,i.id),c=Math.max(this.physics.pos.y+2.8,(l?l.deckY:this.physics.pos.y+1.8)+1.48);this.camPosSmooth.set(r,c,a),this.camLookSmooth.copy(this.physics.pos).addScaledVector(o,26).add(new U(0,-11.5,0))}else this.camPosSmooth.copy(this.physics.pos).addScaledVector(o,-3.35).add(new U(0,1.55,0)),this.camLookSmooth.copy(this.physics.pos).addScaledVector(o,20).add(new U(0,.65,0));this.chasePosOffsetSmooth.subVectors(this.camPosSmooth,this.physics.pos),this.chaseLookOffsetSmooth.subVectors(this.camLookSmooth,this.physics.pos),this.camera.position.copy(this.camPosSmooth),this.camera.lookAt(this.camLookSmooth),this.camera.fov=54,this.syncMobileCameraClipPlanes(),this.camera.updateProjectionMatrix(),this.mobilePerf&&(this.atmosphere.focusShadowOn(this.physics.pos,48,!0),this.renderer.shadowMap.needsUpdate=!0)}startChallenge(t){if(!this.resortData)return;const s=this.challenges.start(t,this.resortData.trails,this.physics.getTotalScore());s&&(this.startSkiing(s,.02,!1),this.callbacks.onChallengeUpdate?.(this.challenges.getStatus()))}stopChallenge(){this.challenges.stop(),this.callbacks.onChallengeUpdate?.(this.challenges.getStatus())}dropInAtWorldPoint(t,s){this.audio.unlock(),this.challenges.stop(),this.callbacks.onChallengeUpdate?.(this.challenges.getStatus()),this.mode="ski",this.controls.enabled=!1,this.camTransitioning=!1,this.vfx.clearTracks(),this.resortBuilder.highlightTrail(null,!1),this.resortBuilder.setForestShadowCast(!0),this.physics.style=this.currentRideStyle,this.physics.preferredStance=this.currentStance,this.character.setStyle(this.currentRideStyle),this.character.applyOutfit(this.currentOutfit),this.character.setVisible(!0),this.character.setFirstPersonMode(this.cameraMode==="first"),this.physics.spawnAtWorldPoint(t,s),this.callbacks.onAutoCruiseChange(!1),this.camHeadingSmooth=this.physics.headingRad,this.camRollSmooth=0;const e=new U(-Math.sin(this.physics.headingRad),0,-Math.cos(this.physics.headingRad));this.camPosSmooth.copy(this.physics.pos).addScaledVector(e,-3.35).add(new U(0,1.55,0)),this.camLookSmooth.copy(this.physics.pos).addScaledVector(e,20).add(new U(0,.65,0)),this.chasePosOffsetSmooth.subVectors(this.camPosSmooth,this.physics.pos),this.chaseLookOffsetSmooth.subVectors(this.camLookSmooth,this.physics.pos),this.camera.position.copy(this.camPosSmooth),this.camera.lookAt(this.camLookSmooth),this.syncMobileCameraClipPlanes(),this.mobilePerf&&(this.atmosphere.focusShadowOn(this.physics.pos,48,!0),this.renderer.shadowMap.needsUpdate=!0),this.callbacks.onDropInTriggered?.()}respawnCurrentRun(){if(this.mode==="ski"){const t=this.challenges.getStatus();t.active&&t.id?this.startChallenge(t.id):this.selectedTrail&&this.startSkiing(this.selectedTrail,.02,this.physics.autoCruise)}}setVirtualInput(t){Object.assign(this.keys,t)}setQuality(t){this.quality.select(t),this.rafId&&!this.paused?this.pendingQualityApply=!0:this.applyQuality()}applyQuality(){this.pendingQualityApply=!1,this.pendingResize=!1,this.resortBuilder.detailRange=this.quality.distance,this.atmosphere.setShadowResolution(this.quality.shadowSize),this.renderer.shadowMap.needsUpdate=!0,this.setAmbientOcclusion(this.aoRequested),this.handleResize()}handleResize(){this.pendingResize=!1;const t=this.container.clientWidth||window.innerWidth,s=this.container.clientHeight||window.innerHeight;this.camera.aspect=t/s,this.camera.updateProjectionMatrix();const e=this.quality.pixelRatio(t,s,window.devicePixelRatio||1),i=Math.max(1,Math.floor(t*e)),n=Math.max(1,Math.floor(s*e)),o=this.renderer.domElement;(e!==this.renderer.getPixelRatio()||o.width!==i||o.height!==n)&&(e!==this.renderer.getPixelRatio()&&this.renderer.setPixelRatio(e),this.renderer.setSize(t,s)),this.postFX.setSize(t,s)}handleKeyDown(t){if(t.target instanceof HTMLInputElement||t.target instanceof HTMLTextAreaElement)return;this.audio.unlock();const s=t.code;if((s==="KeyA"||s==="ArrowLeft")&&(this.keys.left=!0),(s==="KeyD"||s==="ArrowRight")&&(this.keys.right=!0),(s==="KeyW"||s==="ArrowUp")&&(this.keys.tuck=!0),(s==="KeyS"||s==="ArrowDown")&&(this.keys.brake=!0),(s==="ShiftLeft"||s==="ShiftRight")&&(this.keys.shiftMod=!0),s==="KeyZ"&&(this.keys.flipFwd=!0),s==="KeyX"&&(this.keys.flipBack=!0),(s==="KeyQ"||s==="KeyC")&&(this.keys.trick=!0),s==="Space"&&(t.preventDefault(),this.keys.jump=!0),s==="KeyF"&&this.mode==="ski"&&this.setTechnique(this.physics.technique==="carve"?"freestyle":"carve"),s==="KeyR"&&this.mode==="ski"&&this.respawnCurrentRun(),s==="KeyE"&&this.mode==="ski"&&this.setAutoCruise(!this.physics.autoCruise),s==="KeyB"&&this.setRideStyle(this.currentRideStyle==="ski"?"snowboard":"ski"),s==="KeyT"&&!t.repeat&&this.toggleStance(),s==="KeyO"&&this.cycleOutfit(),s==="KeyV"&&this.mode==="ski"){const e=["third","filmer","first","cinema"],i=e[(e.indexOf(this.cameraMode)+1)%e.length];this.setCameraMode(i)}s==="KeyV"&&this.mode==="gondola"&&this.setLiftCamView(this.rideCamView==="outside"?"inside":"outside"),s==="KeyG"&&this.mode==="ski"&&this.currentNearbyLift&&this.boardLift(this.currentNearbyLift.liftId),s==="KeyN"&&!t.repeat&&this.cycleBgmTrack()}handleKeyUp(t){const s=t.code;(s==="KeyA"||s==="ArrowLeft")&&(this.keys.left=!1),(s==="KeyD"||s==="ArrowRight")&&(this.keys.right=!1),(s==="KeyW"||s==="ArrowUp")&&(this.keys.tuck=!1),(s==="KeyS"||s==="ArrowDown")&&(this.keys.brake=!1),(s==="ShiftLeft"||s==="ShiftRight")&&(this.keys.shiftMod=!1),s==="KeyZ"&&(this.keys.flipFwd=!1),s==="KeyX"&&(this.keys.flipBack=!1),(s==="KeyQ"||s==="KeyC")&&(this.keys.trick=!1),s==="Space"&&(this.keys.jump=!1)}handlePointerDown(t){this.audio.unlock(),this.activeDragPointerId===null&&(this.activeDragPointerId=t.pointerId,this.pointerDownPos.set(t.clientX,t.clientY),this.mode==="overview"?(this.nightPisteLight.intensity=0,this.nightAheadLight.intensity=0,this.camTransitioning=!1):(this.mode==="preview"||this.mode==="gondola"||this.mode==="ski")&&(this.isDraggingPreview=!0,this.lastPointerX=t.clientX,this.lastPointerY=t.clientY))}handlePointerMove(t){if(!(this.activeDragPointerId!==null&&t.pointerId!==this.activeDragPointerId)){if(this.mode==="preview"&&this.isDraggingPreview){const s=t.clientX-this.lastPointerX,e=t.clientY-this.lastPointerY;this.lastPointerX=t.clientX,this.lastPointerY=t.clientY,this.previewYawOffset-=s*.0042,this.previewPitchOffset=D.clamp(this.previewPitchOffset-e*.0035,-.75,.75),this.refreshPreviewLook()}else if(this.mode==="gondola"&&this.isDraggingPreview){const s=t.clientX-this.lastPointerX,e=t.clientY-this.lastPointerY;this.lastPointerX=t.clientX,this.lastPointerY=t.clientY,this.rideYawOffset-=s*.0045,this.ridePitchOffset=D.clamp(this.ridePitchOffset-e*.0035,-.65,.55)}else if(this.mode==="ski"&&this.isDraggingPreview&&(this.cameraMode==="third"||this.cameraMode==="filmer")){const s=t.clientX-this.lastPointerX,e=t.clientY-this.lastPointerY;this.lastPointerX=t.clientX,this.lastPointerY=t.clientY,this.skiOrbitYaw-=s*.0055,this.skiOrbitPitch=D.clamp(this.skiOrbitPitch+e*.004,-.35,.65),this.skiOrbitIdleSec=0,this.wardrobeShowcaseSec=0}}}handlePointerUp(t){if(this.activeDragPointerId!==null&&t.pointerId!==this.activeDragPointerId||(this.activeDragPointerId=null,this.isDraggingPreview=!1,this.mode!=="overview"||this.inspectingLandmark)||Math.hypot(t.clientX-this.pointerDownPos.x,t.clientY-this.pointerDownPos.y)>6)return;const e=this.renderer.domElement.getBoundingClientRect(),i=new Dt((t.clientX-e.left)/e.width*2-1,-((t.clientY-e.top)/e.height)*2+1);this.raycaster.setFromCamera(i,this.camera);const n=performance.now(),o=n-this.lastClickTime<340;if(this.lastClickTime=n,o&&this.terrain.mesh){const l=this.raycaster.intersectObject(this.terrain.mesh,!1);if(l.length>0){const c=l[0].point;this.dropInAtWorldPoint(c.x,c.z);return}}const r=this.resortBuilder.trailHitMeshes.map(l=>l.mesh),a=this.raycaster.intersectObjects(r,!1);if(a.length>0){const l=a[0].object.userData.trailId,c=this.resortBuilder.trailHitMeshes.find(h=>h.trail.id===l);c&&(this.selectTrail(c.trail,!0),this.callbacks.onTrailClicked(c.trail))}}refreshPreviewLook(){if(!this.selectedTrail||this.selectedTrail.points.length<2)return;const t=this.selectedTrail.points,s=this.previewProgress*(t.length-1),e=Math.min(t.length-2,Math.floor(s)),i=Math.min(t.length-1,e+4),n=t[i],o=this.terrain.getHeight(n[0],n[2]);this.updatePreviewCameraLook(this.camera.position.x,this.camera.position.y,this.camera.position.z,n[0],o+1.1,n[2])}projectLandmarks(){const t=this.renderer.domElement;return this.resortData?Gh(this.resortData,this.selectedTrail,this.camera,this.terrain,t.clientWidth,t.clientHeight):[]}updateSkiCamera(t,s){const e=this.physics.pos,i=this.physics.headingRad,n=Math.hypot(this.physics.vel.x,this.physics.vel.z),o=this.physics.isOnJumpInrun(),r=D.clamp(s.speedKmh/95,0,1),a=(f,p)=>{let g=f-p;for(;g>Math.PI;)g-=Math.PI*2;for(;g<-Math.PI;)g+=Math.PI*2;return g};let l=i;if(!o&&n>2.4){const f=Math.atan2(-this.physics.vel.x,-this.physics.vel.z);l=f+a(i,f)*.1}const c=1-Math.exp(-t*(o?12:3.8));this.camHeadingSmooth+=a(l,this.camHeadingSmooth)*c,this.isDraggingPreview||(this.skiOrbitIdleSec+=t,this.cameraMode==="third"&&this.skiOrbitIdleSec>2&&(this.skiOrbitYaw=D.lerp(this.skiOrbitYaw,0,Math.min(1,t*4.2)),this.skiOrbitPitch=D.lerp(this.skiOrbitPitch,0,Math.min(1,t*4.2)))),this.wardrobeShowcaseSec>0&&(this.wardrobeShowcaseSec=Math.max(0,this.wardrobeShowcaseSec-t)),this.tmpFwdBody.set(-Math.sin(i),0,-Math.cos(i)),this.tmpRightBody.set(Math.cos(i),0,-Math.sin(i)),this.tmpFwdCam.set(-Math.sin(this.camHeadingSmooth),0,-Math.cos(this.camHeadingSmooth)),this.tmpRightCam.set(Math.cos(this.camHeadingSmooth),0,-Math.sin(this.camHeadingSmooth));const h=this.tmpFwdBody,u=this.tmpRightBody,d=this.tmpFwdCam,m=this.tmpRightCam;if(this.cameraMode==="first"){const f=this.character.getHeadWorldPosition(this.tmpDesiredPos),p=this.physics.getJumpInrunNormal()??this.terrain.getNormal(e.x,e.z),g=this.tmpSlopeFwd.crossVectors(p,u).normalize(),x=Math.sin(this.elapsed*9.5)*.028*r*(s.airborne?0:1),w=-this.physics.landingImpact*.18;f.addScaledVector(h,-.1),f.y+=x+w+.06,this.camera.position.lerp(f,Math.min(1,t*24));const v=this.tmpDesiredLook.copy(f).addScaledVector(g,24).addScaledVector(u,-this.physics.edgeAngle*1.1);v.y-=6.2,this.camera.lookAt(v),this.camRollSmooth=D.lerp(this.camRollSmooth,-this.physics.edgeAngle*.042,Math.min(1,t*4.5)),this.camera.rotateZ(this.camRollSmooth);const b=88+r*11+(s.tucking?4:0);this.camera.fov=D.lerp(this.camera.fov,b,t*5.5),this.camera.updateProjectionMatrix()}else if(this.cameraMode==="filmer"){const f=2.54+this.skiOrbitYaw,p=Math.cos(f),g=Math.sin(f),x=3.15+r*.28,w=1.24+this.skiOrbitPitch*1.8-(s.airborne?.12:0),v=this.tmpDesiredOffset.set((d.x*-p+m.x*g)*x,w,(d.z*-p+m.z*g)*x);this.camRelOffsetSmooth.lerp(v,Math.min(1,t*10.5));const b=this.tmpDesiredPos.copy(e).add(this.camRelOffsetSmooth),k=this.terrain.getHeight(b.x,b.z)+.95;b.y=Math.max(b.y,k);const S=this.tmpDesiredLook.copy(e).addScaledVector(d,-.35).addScaledVector(m,-.22);S.y+=.96-this.physics.landingImpact*.14,this.camPosSmooth.copy(b),this.camLookSmooth.copy(S),this.camera.position.copy(b),this.camera.lookAt(S),this.camRollSmooth=D.lerp(this.camRollSmooth,this.physics.edgeAngle*.014*r,Math.min(1,t*4)),this.camera.rotateZ(this.camRollSmooth),this.camera.fov=D.lerp(this.camera.fov,50+r*6,t*5),this.camera.updateProjectionMatrix()}else if(this.cameraMode==="cinema"){const f=Math.sin(this.elapsed*.28)*.72+.78,p=this.tmpDesiredPos.copy(e).addScaledVector(d,-Math.cos(f)*10.2).addScaledVector(m,Math.sin(f)*9.2);p.y+=5.8;const g=this.terrain.getHeight(p.x,p.z)+3.2;p.y=Math.max(p.y,g),this.camPosSmooth.lerp(p,Math.min(1,t*4.8));const x=this.tmpDesiredLook.copy(e).addScaledVector(d,2.2);x.y+=1.1,this.camLookSmooth.lerp(x,Math.min(1,t*8)),this.camera.position.copy(this.camPosSmooth),this.camera.lookAt(this.camLookSmooth),this.camera.fov=D.lerp(this.camera.fov,53+r*8,t*4),this.camera.updateProjectionMatrix()}else{const f=D.smoothstep(this.wardrobeShowcaseSec,0,.65),p=D.lerp(this.skiOrbitYaw,2.32,f),g=D.lerp(this.skiOrbitPitch,-.06,f),x=o?0:D.smoothstep(s.slopeDeg,19,36)*.36,w=s.airborne?.52:0,v=s.tucking&&!s.airborne?.2:0,b=-this.physics.landingImpact*.24,k=-s.ollieCharge*.08*(1-(s.airborne?1:0)),S=o?2.85+r*.55:3.35+r*.85+v+w-s.ollieCharge*.12,T=s.speedKmh/3.6,z=this.physics.edgeAngle;this.pursuitSpeed+=(T-this.pursuitSpeed)*(1-Math.exp(-t*2.1)),this.pursuitSide+=(z-this.pursuitSide)*(1-Math.exp(-t*2.75));const R=o||s.airborne?0:1-f,L=D.clamp((T-this.pursuitSpeed)*.14,-.31,.45),M=this.pursuitVelocity,A=t>.001&&t<.08&&M.distanceToSquared(this.physics.vel)<6.25;M.sub(this.physics.vel);const P=1-Math.exp(-t*5.4),F=A?D.clamp(M.dot(m)/(.0981+9.81*t),-1,1):0,E=A?D.clamp(M.y/(.07+7.2*t),-1,1):0;this.lateralLoad+=(F-this.lateralLoad)*P,this.slopeLoad+=(E-this.slopeLoad)*P,M.copy(this.physics.vel);const I=D.lerp(S,2.85,f)+R*L,C=(o?1.44+r*.12:1.48+x+r*.12-(s.airborne?.12:0)+b+k)+g*1.6+R*(.146*this.slopeLoad-.082*Math.abs(this.lateralLoad)),B=Math.cos(p),N=Math.sin(p),H=this.tmpBehindDir.set(d.x*-B+m.x*N,0,d.z*-B+m.z*N),V=-z*.25*(1-f)+R*D.clamp((this.pursuitSide-z)*.66+.38*this.lateralLoad,-.47,.47),O=this.tmpDesiredPos.copy(e).addScaledVector(H,I).addScaledVector(m,V);O.y+=C;const _=D.lerp(20,.35,Math.max(f,Math.min(1,Math.abs(p)*.75))),Z=this.terrain.getHeight(e.x+d.x*20,e.z+d.z*20),X=m.x*(-this.physics.edgeAngle*1.3)*(1-f),J=m.z*(-this.physics.edgeAngle*1.3)*(1-f),Q=o?e.y-10.2:s.airborne?e.y-1.05:Math.max(Z+1.65,e.y-4.25-x*1.35)+b*.5,q=this.tmpDesiredLook.set(e.x+d.x*_+X,D.lerp(Q,e.y+1.08,Math.max(f,Math.min(1,Math.abs(p)*.75))),e.z+d.z*_+J);this.tmpDesiredOffset.subVectors(O,e),this.tmpDesiredLookOffset.subVectors(q,e),this.chasePosOffsetSmooth.lerp(this.tmpDesiredOffset,Math.min(1,t*7.2)),this.chaseLookOffsetSmooth.lerp(this.tmpDesiredLookOffset,Math.min(1,t*7.8)),this.camPosSmooth.copy(e).add(this.chasePosOffsetSmooth),this.camLookSmooth.copy(e).add(this.chaseLookOffsetSmooth);const G=(e.x+this.camPosSmooth.x)*.5,W=(e.z+this.camPosSmooth.z)*.5;let j=Math.max(this.terrain.getHeight(this.camPosSmooth.x,this.camPosSmooth.z)+1.12,this.terrain.getHeight(G,W)+.85);const K=this.skiJumps.queryInrun(this.camPosSmooth.x,this.camPosSmooth.z,this.selectedTrail?.id),$=this.skiJumps.queryInrun(G,W,this.selectedTrail?.id);K&&(j=Math.max(j,K.deckY+1.48)),$&&(j=Math.max(j,$.deckY+1.18)),this.camPosSmooth.y<j&&(this.camPosSmooth.y=j,this.chasePosOffsetSmooth.y=j-e.y);const Y=!s.airborne&&!s.inBackcountry&&s.speedKmh>68&&f<.1?(s.speedKmh-68)/45*.0035*(1+Math.abs(this.physics.edgeAngle)*.35):0,tt=Y>0?Math.sin(this.elapsed*38)*Y:0,st=Y>0?Math.cos(this.elapsed*52)*Y:0;this.camera.position.set(this.camPosSmooth.x+tt,this.camPosSmooth.y+st,this.camPosSmooth.z),this.camera.lookAt(this.camLookSmooth);const it=-this.physics.edgeAngle*.018*r*(s.airborne||o?.1:1)*(1-f);this.camRollSmooth=D.lerp(this.camRollSmooth,it,Math.min(1,t*3.8)),this.camera.rotateZ(this.camRollSmooth+.009*R*this.lateralLoad);const at=54+r*6.5+(s.tucking?2:0)+(s.airborne?2.2:0)-s.ollieCharge*2.2;this.camera.fov=D.lerp(this.camera.fov,D.lerp(at,50,f),t*5),this.camera.updateProjectionMatrix()}if(this.cameraMode!=="first"){this.cameraAnchor.copy(e),this.cameraAnchor.y+=1.18,this.collisions.clipCamera(this.cameraAnchor,this.camera.position);const f=this.camera.position,p=this.cameraAnchor,g=Math.hypot(f.x-p.x,f.z-p.z),x=this.crowd.cameraRise(f,this.camera.near);if(this.crowdClearance=Math.max(x,this.crowdClearance*Math.exp(-t*5.8)),this.crowdClearance>.001&&g>1.1){const w=Math.atan2(f.y-p.y,g);f.y+=this.crowdClearance,this.camera.rotateX(w-Math.atan2(f.y-p.y,g))}}}prepareView(){this.renderer.info.autoReset=!1,this.renderer.info.reset();const t=this.atmosphere.sunLight;t.updateMatrixWorld(),t.shadow.updateMatrices(t);const s=t.shadow.getFrustum();this.resortBuilder.mastShadows?.focus(this.camera.position,this.atmosphere.sunDir,t.shadow.matrix,this.atmosphere.nightFactor),this.character.detail.update(this.camera,this.renderer.domElement.height,this.character.container.position),this.character.visor?.capture(this.renderer,this.camera,this.character,this.elapsed,this.mode==="ski"&&!!this.postFX.gtaoPass?.enabled);const e=this.resortBuilder.prepareView(this.camera,s,this.renderer.domElement.height);this.vfx.expose(this.camera,this.renderer.domElement.height,this.elapsed),this.atmosphere.horizonVisibility?.update(e,this.camera.position),this.crowd.prepareView(this.camera.position,e,this.resortBuilder.detailRange,s,this.mobilePerf?void 0:this.character.container.position,this.renderer.domElement.height*.5*this.camera.projectionMatrix.elements[5])}animate=()=>{if(this.disposed)return;this.rafId=requestAnimationFrame(this.animate),this.pendingQualityApply?this.applyQuality():this.pendingResize&&this.handleResize();const t=this.clock.getDelta(),s=Math.min(.05,t);if(this.paused){this.mode==="ski"&&this.lastTelemetry&&this.updateSkiCamera(s,this.lastTelemetry),this.applyPhotoCamera(),this.prepareView(),this.postFX.update(this.camera,this.atmosphere.sunDir,this.atmosphere.nightFactor,0,!1,this.elapsed),this.postFX.render();return}this.elapsed+=s,this.terrain.shaderUniforms.uSnowSparkleTime.value=this.elapsed,this.mobileFramePhase=(this.mobileFramePhase+1)%2;const e=this.mobilePerf&&this.mode!=="overview";if(this.atmosphere.update(this.elapsed,this.camera.position),this.resortBuilder.update(s,this.elapsed,this.mobilePerf?this.mobileFramePhase===0:void 0,this.camera.position),this.crowd.update(s,this.elapsed),this.mode==="overview"){this.nightPisteLight.intensity=0,this.nightAheadLight.intensity=0,this.camTransitioning&&(this.camera.position.lerp(this.camTargetPos,Math.min(1,s*4)),this.controls.target.lerp(this.camTargetLook,Math.min(1,s*4.5)),this.camera.position.distanceTo(this.camTargetPos)<12&&(this.camTransitioning=!1)),this.controls.update(),this.vfx.update(s,this.camera.position,this.physics.pos,this.physics.vel,0,0,0,!1,0,this.physics.style,!1),this.audio.update(0,0,0,!1,!1),this.uiEmitAcc+=s;const o=this.mobilePerf?.1:.05;if(this.uiEmitAcc>o){this.uiEmitAcc=0;const r=this.camera.matrixWorldInverse.elements,a=`${this.selectedTrail?.id}|${this.renderer.domElement.clientWidth}x${this.renderer.domElement.clientHeight}|${this.camera.fov}|${r[0].toFixed(3)},${r[5].toFixed(3)},${r[10].toFixed(3)},${r[12].toFixed(1)},${r[13].toFixed(1)},${r[14].toFixed(1)}`;a!==this.lastOverviewPinSig&&(this.lastOverviewPinSig=a,this.callbacks.onPinsUpdate(this.projectLandmarks()))}}else if(this.mode==="preview")this.vfx.update(s,this.camera.position,this.physics.pos,this.physics.vel,0,0,0,!1,0,this.physics.style,!1),this.audio.update(0,0,0,!1,!1);else if(this.mode==="gondola"){const o=this.activeLiftTrack||this.resortBuilder.animatedLifts[0];if(o){const r=this.computeCurrentLiftSpeed(o,this.rideT);if(this.rideT+=r*this.rideTimeScale*s/o.length,this.rideT>=.996)this.dismountLiftAtSummit();else{const a=D.clamp(this.rideT,.001,.999),l=o.curveUp.getPointAt(a),c=o.curveUp.getTangentAt(a),h=new U(-c.z,0,c.x).normalize();this.resortBuilder.syncPlayerCabin(o,a,this.elapsed);const u=o.isMagicCarpet?0:o.isGondola?.05:.14,d=Math.sin(this.elapsed*1.45)*u;if(this.rideCamView==="inside"){const m=o.isMagicCarpet?1.55:o.isGondola?-2.05:-2.65,f=o.isMagicCarpet?0:o.isGondola?1.35:.88,p=l.clone().addScaledVector(c,f).addScaledVector(h,d).add(new U(0,m,0)),g=Math.atan2(c.x,c.z)+this.rideYawOffset,x=Math.asin(D.clamp(c.y,-.7,.7))-.08+this.ridePitchOffset,w=new U(Math.sin(g)*Math.cos(x),Math.sin(x),Math.cos(g)*Math.cos(x));this.camPosSmooth.lerp(p,Math.min(1,s*14)),this.camera.position.copy(this.camPosSmooth),this.camera.lookAt(p.x+w.x*60,p.y+w.y*60,p.z+w.z*60)}else{const m=Math.atan2(c.x,c.z)+this.rideYawOffset,f=o.isGondola?11.2:8.8,p=m-.48,g=l.clone().add(new U(-Math.sin(p)*f,-1.2+this.ridePitchOffset*5,-Math.cos(p)*f)),x=this.terrain.getHeight(g.x,g.z)+1.8;g.y=Math.max(g.y,x);const w=l.clone().addScaledVector(c,12).add(new U(0,-1.8,0));this.camPosSmooth.lerp(g,Math.min(1,s*8)),this.camLookSmooth.lerp(w,Math.min(1,s*8)),this.camera.position.copy(this.camPosSmooth),this.camera.lookAt(this.camLookSmooth)}this.mobilePerf?e&&this.atmosphere.focusShadowOn(l,110,!0):this.atmosphere.focusShadowOn(l,220),this.uiEmitAcc+=s,this.uiEmitAcc>.08&&(this.uiEmitAcc=0,this.emitLiftRideStatus(o,r))}}this.vfx.update(s,this.camera.position,this.physics.pos,this.physics.vel,0,0,0,!1,0,this.physics.style,!1),this.audio.update(o?o.speed*3.2:12,0,0,!1,!1)}else if(this.mode==="ski"){const o=this.physics.step(s,this.keys);this.lastTelemetry=o,this.character.container.position.copy(this.physics.pos);const r=this.physics.getJumpInrunNormal(),a=r??this.terrain.getNormal(this.physics.pos.x,this.physics.pos.z,void 0,1.4);this.character.update({dt:s,elapsed:this.elapsed,speedMs:Math.hypot(this.physics.vel.x,this.physics.vel.z),verticalVel:this.physics.vel.y,slopeChangeRate:this.physics.lastSlopeChangeRate,trafficYaw:this.crowd.glance(this.physics.pos,this.physics.headingRad),edgeAngle:this.physics.edgeAngle,steerInput:Math.abs(this.keys.analogSteer??0)>.02?this.keys.analogSteer??0:(this.keys.left?1:0)-(this.keys.right?1:0),tucking:o.tucking,braking:o.brakingIntensity,ollieCharge:this.physics.ollieCharge,technique:this.physics.technique,airborne:o.airborne,airHeight:this.physics.airHeight,airTime:o.airTimeSec,airFlipPitch:this.physics.airFlipPitch,airSpinYaw:this.physics.airSpinYaw,grabbing:this.physics.grabbing,grabVariant:this.physics.grabVariant,grinding:this.physics.grinding,buttering:this.physics.buttering,butterSpinYaw:this.physics.butterSpinYaw,butterVariant:this.physics.butterVariant,butterProgress:this.physics.butterProgress,butterDir:this.physics.butterDir,wipedOut:this.physics.wipedOut,wipeoutTime:this.physics.wipeoutTime,landingImpact:this.physics.landingImpact,powderDepth:this.physics.powderDepth,slopeNormal:a,ground:r?void 0:this.terrain,headingRad:this.physics.headingRad,preferredStance:this.physics.preferredStance,ridingSwitch:this.physics.ridingSwitch}),this.mobilePerf?e&&this.atmosphere.focusShadowOn(this.physics.pos,48,!0):this.atmosphere.focusShadowOn(this.physics.pos,110),this.updateSkiCamera(s,o);const l=D.smoothstep(this.atmosphere.nightFactor,.48,.95);if(l>.01){const m=-Math.sin(this.physics.headingRad),f=-Math.cos(this.physics.headingRad),p=o.inBackcountry?.12:1,g=56*l*p,x=42*l*p;this.nightPisteLight.intensity=D.lerp(this.nightPisteLight.intensity,g,Math.min(1,s*6)),this.nightAheadLight.intensity=D.lerp(this.nightAheadLight.intensity,x,Math.min(1,s*6)),this.nightPisteLight.position.set(this.physics.pos.x+m*4,this.physics.pos.y+11.5,this.physics.pos.z+f*4),this.nightAheadLight.position.set(this.physics.pos.x+m*26,this.physics.pos.y+12.5,this.physics.pos.z+f*26)}else this.nightPisteLight.intensity=0,this.nightAheadLight.intensity=0;const c=(o.buttering?.75:0)+(o.wipedOut?1.8:0);this.vfx.update(s,this.camera.position,this.physics.pos,this.physics.vel,this.physics.headingRad,this.character.contact.edge,o.brakingIntensity+c,o.airborne||o.grinding,this.physics.landingImpact,this.physics.style,!0,o.grinding,this.character.contact.left,this.character.contact.right,this.physics.powderDepth),this.feedback.step(s,o,this.physics.landingImpact,this.character.contact.edge),this.prevAirborneAudio&&!o.airborne&&this.audio.playLandingThump(this.physics.landingImpact),this.prevAirborneAudio=o.airborne,this.audio.update(o.speedKmh,o.carvingIntensity,o.brakingIntensity,o.airborne,!0,o.inBackcountry,o.grinding);const h=this.physics.consumeLastJumpDistance(),u=this.challenges.update(s,this.physics.pos,o.speedKmh,o.totalScore,m=>{this.audio.playGateChime(m)},h);this.uiEmitAcc+=s;const d=this.mobilePerf?.1:.05;if(this.uiEmitAcc>d){this.uiEmitAcc=0,this.callbacks.onTelemetry(o),u&&this.callbacks.onChallengeUpdate?.(u);const m=this.findNearbyLift(this.physics.pos.x,this.physics.pos.z);(m?.liftId!==this.currentNearbyLift?.liftId||m&&this.currentNearbyLift&&Math.abs(m.distanceM-this.currentNearbyLift.distanceM)>=3)&&(this.currentNearbyLift=m,this.callbacks.onNearbyLiftChange?.(m))}}const i=this.mode==="ski"?Math.hypot(this.physics.vel.x,this.physics.vel.z)*3.6:0;this.applyPhotoCamera(),this.prepareView(),this.postFX.update(this.camera,this.atmosphere.sunDir,this.atmosphere.nightFactor,i,this.mode==="ski"&&this.physics.airborne,this.elapsed,this.mode==="ski"?this.physics.pos:void 0,this.mode==="ski"?this.character.exposureRig:null,this.crowd.passing),(!this.mobilePerf||e)&&(this.renderer.shadowMap.needsUpdate=!0),this.postFX.render(),!document.hidden&&this.quality.sample(t)&&(this.pendingQualityApply=!0);const n={calls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,geometries:this.renderer.info.memory.geometries,tier:this.quality.tier,dpr:Number(this.renderer.getPixelRatio().toFixed(2))};window.__skiPerf=n,this.debugPerfDom&&this.uiEmitAcc===0&&(this.renderer.domElement.dataset.perf=JSON.stringify(n))};dispose(){this.disposed=!0,cancelAnimationFrame(this.rafId),window.removeEventListener("resize",this.onResizeBound),window.removeEventListener("keydown",this.onKeyDownBound),window.removeEventListener("keyup",this.onKeyUpBound),this.renderer.domElement.removeEventListener("pointerdown",this.onPointerDownBound),window.removeEventListener("pointermove",this.onPointerMoveBound),window.removeEventListener("pointerup",this.onPointerUpBound),this.ownsAudio?this.audio.dispose():this.audio.update(0,0,0,!1,!1);const t=new Set;this.scene.traverse(s=>{s instanceof Ut&&s.dispose();const e=s;if(e.customDepthMaterial?.dispose(),e.geometry&&e.geometry.dispose(),e.material){const i=Array.isArray(e.material)?e.material:[e.material];for(const n of i){for(const o of Object.values(n))o instanceof ds&&!o.isRenderTargetTexture&&t.add(o);n.dispose()}}});for(const s of t)s.dispose();this.innerLightBaker.dispose(),this.outerLightBaker.dispose(),this.terrain.shaderUniforms.uTrailFlowMap.value.dispose(),this.terrain.imprint.field.dispose(),this.terrain.traffic.dispose(),this.terrain.winterCover.texture.dispose(),this.terrain.district?.dispose(),this.terrain.rockRelief.dispose(),this.terrain.scree.dispose(),this.terrain.ruttedSnow.dispose(),this.terrain.powderRelief.dispose(),this.terrain.splatTexture&&this.terrain.splatTexture.dispose(),this.terrain.snowNormalMap&&this.terrain.snowNormalMap.dispose(),this.character.dispose(),this.controls.dispose(),this.postFX.dispose(),this.atmosphere.dispose(),this.renderer.dispose(),this.renderer.domElement.parentNode&&this.renderer.domElement.parentNode.removeChild(this.renderer.domElement)}}export{Yh as SkiEngine};
