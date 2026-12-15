// Test built previews locally. Supply CHROME_BIN and PUPPETEER_CORE as for
// benchmark_motion.mjs. An optional list of resort IDs limits the run.
// node scripts/verify_guest_spacing.mjs http://127.0.0.1:4318/ jiangjunshan
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const [base,...sites]=process.argv.slice(2);
const preview=new URL(base);
if(preview.protocol!=='http:'||preview.hostname!=='127.0.0.1'||!preview.pathname.endsWith('/'))
  throw Error('Pass the URL of a local preview with a trailing slash');
const {activeResorts}=JSON.parse(readFileSync('public/data/china_atlas.json'));
const { launch }=createRequire(import.meta.url)(process.env.PUPPETEER_CORE||'puppeteer-core');
const browser=await launch({
  executablePath:process.env.CHROME_BIN, headless:true,
  args:['--no-first-run','--enable-gpu','--disable-background-timer-throttling',
    '--disable-renderer-backgrounding','--disable-background-networking']
});


// Check the animated GLB skeleton, the separate ski glove mesh and both
// binding frames. Use the actual rig at two frame rates on a planar slope.
function inspectRiderPose(){
  const e=window.__openski,rider=e.character,V=e.camera.position.constructor;
  cancelAnimationFrame(e.rafId);
  const results=[];
  for(const fps of [60,30])for(const style of ['ski','snowboard']){
    const ski=style==='ski',dt=1/fps;
    e.clock.getDelta=()=>dt;
    e.setRideStyle(style);
    e.startSkiing(e.selectedTrail,.06,true);
    let input;
    const update=rider.update;
    rider.update=state=>{input=state;update.call(rider,state)};
    for(let i=0;i<12;i++){e.animate();cancelAnimationFrame(e.rafId)}
    rider.update=update;
    const rig=ski?rider.skierRig:rider.boarderRig;
    const row={style,fps,frames:0,wrist:0,lean:0,side:0,boot:0,swing:0,tip:10};
    const last=[];
    for(const [speed,tucking,turn,charge,braking] of [
      [12,false,0,0,0],[8,true,0,0,0],[23,true,0,0,0],[23,true,.7,0,0],
      [22,true,-.7,0,0],[12,false,0,1,0],[4,false,0,0,1]
    ])for(let i=0;i<fps*1.5;i++){
      input.elapsed+=dt;
      rider.update({...input,dt,speedMs:speed,tucking,braking,edgeAngle:turn,steerInput:turn,
        ollieCharge:charge,ground:undefined,slopeChangeRate:0,airborne:false,landingImpact:0,wipedOut:false});
      const frame=rig.stanceGroup.matrixWorld.clone().invert();
      const level=rider.trickGroup.parent.matrixWorld.clone().invert();
      const at=(node,p=new V())=>p.applyMatrix4(node.matrixWorld).applyMatrix4(frame);
      for(const [j,key] of ['Left','Right'].entries()){
        const bone=k=>rig.bones[key+k],pole=j?rig.poleR:rig.poleL;
        const hand=at(bone('Hand')),fore=hand.clone().sub(at(bone('ForeArm')));
        const palm=ski?at(pole,new V(0,0,-1)).sub(at(pole)):at(bone('HandMiddle1')).sub(hand);
        row.wrist=Math.max(row.wrist,fore.angleTo(palm)*180/Math.PI);
        const shin=at(bone('Leg')).sub(at(bone('Foot')));
        row.side=Math.max(row.side,Math.abs(ski?shin.x:shin.z));
        if(ski){
          row.lean=Math.max(row.lean,Math.abs(Math.atan2(-shin.z,shin.y))*180/Math.PI);
          const tip=new V(0,-1.18,0).applyMatrix4(pole.matrixWorld).applyMatrix4(level);
          row.tip=Math.min(row.tip,tip.y);
          if(last[j])row.swing=Math.max(row.swing,pole.quaternion.angleTo(last[j])*180/Math.PI);
          last[j]=pole.quaternion.clone();
          const height=node=>new V().setFromMatrixPosition(node.matrixWorld).applyMatrix4(level).y;
          row.boot=Math.max(row.boot,Math.abs(height(rig.skiL)-height(rig.skiR)));
        }else{
          const sole=(j?rider.bootCenterLocalR:rider.bootCenterLocalL).clone().applyMatrix4(bone('Foot').matrixWorld);
          row.boot=Math.max(row.boot,rig.boardGroup.worldToLocal(sole).distanceTo(new V(0,.032,j?.25:-.25)));
        }
      }
      row.frames++;
    }
    results.push(row);
  }
  return results;
}

// At this azimuth atan crosses the panorama's periodic seam. Before the
// derivative correction, the red channel jumped by 45/255 for entire
// columns at some subpixel offsets. This test uses the noon sky in Altay.
function inspectSky(){
  const e=window.__openski;
  e.setQuality('high');
  cancelAnimationFrame(e.rafId);
  e.clock.getDelta=()=>1/48;
  const gl=e.renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
  const sun=e.atmosphere.sunDir,a=Math.atan2(sun.z,sun.x)+Math.PI-.63;
  const list=[];
  for(let i=0;i<8;i++){
    const angle=a+(i-3.5)*.00054;
    e.setPhotoCamera(1260,880,180,1260+90*Math.cos(angle),894,180+90*Math.sin(angle),21);
    for(let k=0;k<3;k++){e.animate();cancelAnimationFrame(e.rafId)}
    const pix=new Uint8Array(4*48*420);
    gl.readPixels(w/2-24,h/2-150,48,420,gl.RGBA,gl.UNSIGNED_BYTE,pix);
    let lines=0,max=0;
    for(let y=0;y<420;y++){
      let top=0;
      for(let x=3;x<45;x++) {
        const z=(y*48+x)*4;
        const delta=Math.abs(pix[z]-.5*(pix[z-12]+pix[z+12]));
        top=Math.max(top,delta);
      }
      if(top>9)lines++;
      max=Math.max(max,top);
    }
    list.push([i,lines,max,gl.getError()]);
  }
  return list;
}

// Measure a shaft against the complete trousers, including both legs.
// Palette is in rider bind space, and already includes the curved knee
// sections. This excludes shader-only wrinkles and the shaft radius.
function inspectPoles(){
  const e=window.__openski,rider=e.character;
  cancelAnimationFrame(e.rafId);
  e.clock.getDelta=()=>1/48;
  e.setQuality('high');
  e.setRideStyle('ski');
  e.startSkiing(e.selectedTrail,.06,true);
  const r=rider.skierRig,mesh=r.bodyMeshes.find(m=>m.material.name==='Mat_SnowPants');
  const g=mesh.geometry,{position:p,skinIndex:b,skinWeight:w}=g.attributes;
  const index=g.index.array, V=e.camera.position.constructor, M=mesh.matrixWorld.constructor;
  const pts=Array.from({length:p.count},()=>new V());
  const m=Array.from({length:r.sharedSkeleton.bones.length},()=>new M());
  const h=new M(),temp=new V(),hit=new V(),ray=e.raycaster.ray.clone();
  const previous=new V();
  const poles=[r.poleL,r.poleR];
  let input;
  const update=rider.update,draw=e.postFX.render;
  rider.update=state=>{input=state;update.call(rider,state)};
  e.postFX.render=()=>{};
  const result=[];
  function sample(row,j){
    h.copy(r.stanceGroup.matrixWorld).invert().multiply(mesh.matrixWorld);
    for(let i=0;i<m.length;i++)m[i].fromArray(r.boneUniformData,i*16).premultiply(h);
    for(let i=0;i<p.count;i++){
      const v=pts[i].setScalar(0);
      for(let k=i*4;k<i*4+4;k++)if(w.array[k])
        v.addScaledVector(temp.fromBufferAttribute(p,i).applyMatrix4(m[b.array[k]]),w.array[k]);
    }
    let crosses=false;
    for(const [side,o] of poles.entries()){
      ray.origin.copy(o.position);
      ray.direction.set(0,-1,0).applyQuaternion(o.quaternion);
      let first=Infinity,last=0,dist=Infinity;
      for(const v of pts){
        const s=temp.subVectors(v,ray.origin).dot(ray.direction);
        if(s<0||s>1.18)continue;
        dist=Math.min(dist,temp.addScaledVector(ray.direction,-s).lengthSq());
      }
      for(let i=0;i<index.length;i+=3){
        if(ray.intersectTriangle(pts[index[i]],pts[index[i+1]],pts[index[i+2]],false,hit)){
          const d=ray.origin.distanceTo(hit);
          if(d<1.18){first=Math.min(first,d);last=Math.max(last,d)}
        }
      }
      row.gap=Math.min(row.gap,Math.sqrt(dist));
      if(last>0){
        crosses=true;
        row.hits[side]++;
        if(last-first>row.maxInside){
          row.maxInside=last-first;
          row.worst=[j,side,first,last,ray.origin.toArray(),ray.direction.toArray()];
        }
      }
      if(!side){
        if(j>0)row.swing=Math.max(row.swing,previous.angleTo(ray.direction));
        previous.copy(ray.direction);
      }
    }
    if(crosses)row.frames++;
  }
  for(const [name,speedMs,braking,tucking,ollieCharge] of [
    ['clip',0,0,false,0],['parallel',14,0,false,0],['plough',4,1,false,0],
    ['release',8,.4,false,0],['stroke',8,0,true,0],['tuck',23,0,true,0],['compress',8,0,false,1],['stop',1.5,1,false,0]]){
    const row={name,frames:0,hits:[0,0],gap:10,maxInside:0,swing:0,count:name==='clip'?144:160};
    for(let j=name==='clip'?-40:0;j<row.count;j++){
      if(name==='clip'){e.animate();cancelAnimationFrame(e.rafId)}
      else{
        const steerInput=.94*Math.sin(j*.061);
        rider.update({...input,dt:1/60,elapsed:input.elapsed+1/60,speedMs,braking,tucking,ollieCharge,
          edgeAngle:steerInput,steerInput,ground:undefined,airborne:false,landingImpact:0,wipedOut:false});
      }
      if(j>=0)sample(row,j);
    }
    result.push(row);
  }
  rider.update=update;e.postFX.render=draw;
  return result;
}

// Measure the signed lateral gap of both complete ski outlines, projected
// into the common stance frame. A positive gap excludes all intersections.
function stanceClearance(){
  const e=window.__openski, rider=e.character;
  e.setRideStyle('ski');e.startSkiing(e.selectedTrail,.06,true);
  cancelAnimationFrame(e.rafId);
  e.clock.getDelta=()=>1/60;
  const draw=e.postFX.render;
  e.postFX.render=()=>{};
  let input;
  const update=rider.update;
  rider.update=state=>{input={...state};update.call(rider,state)};
  e.animate();
  cancelAnimationFrame(e.rafId);
  e.postFX.render=draw;rider.update=update;
  const rig=rider.skierRig;
  const skis=['ski_L','ski_R'].map(name=>rig.skisGroup.getObjectByName(name));
  const p=skis[0].children.find(m=>m.material?.name==='SkiCarbon').geometry.attributes.position;
  const results=[];
  for(const [name,speedMs,braking,tucking,ollieCharge] of [
    ['parallel',14,0,false,0],['plough',4,1,false,0],['release',8,.4,false,0],
    ['tuck',19,0,true,0],['compress',8,0,false,1],['stop',1.5,1,false,0]]){
    const row={name,frames:0,min:10,boots:10,max:0};
    for(let j=0;j<160;j++){
      input.elapsed+=1/60;
      const steerInput=.94*Math.sin(j*.061);
      rider.update({...input,dt:1/60,speedMs,braking,tucking,ollieCharge,
        edgeAngle:steerInput,steerInput,ground:undefined,airborne:false,landingImpact:0,wipedOut:false});
      let gap=0;
      for(let k=0;k<2;k++){
        const obj=skis[k],yaw=obj.rotation.y,c=Math.cos(yaw),s=Math.sin(yaw);
        let edge=Infinity;
        for(let i=0;i<p.count;i++){
          const x=obj.position.x+c*p.getX(i)+s*p.getZ(i);
          edge=Math.min(edge,k?x:-x);
        }
        gap+=edge;
      }
      const boots=skis[1].position.x-skis[0].position.x;
      row.min=Math.min(row.min,gap);
      row.boots=Math.min(row.boots,boots);row.max=Math.max(row.max,boots);
      if(gap<0)row.frames++;
    }
    results.push(row);
  }
  return results;
}

function measure(expectedSize){
  const e=window.__openski,c=e.crowd;
  cancelAnimationFrame(e.rafId);
  e.setQuality('high');
  e.clock.getDelta=()=>1/48;
  e.setRideStyle('ski');
  e.startSkiing(e.selectedTrail,.06,true);
  const results=[];
  for(const level of ['normal','dense']){
    if(level==='dense')c.setDynamicCounts(160,80);
    else e.setCrowdLevel('normal');
    const stats={level,pairs:0,frames:0,near:0,buildings:0,min:Infinity,worst:null};
    for(let j=0;j<1200;j++){
      if(j<184&&level==='normal'){
        e.setPhotoCameraRelative(3.92-1.15*(j-40)/144,1.36+.64*(j-40)/144,1.36,.98,36);
        e.animate();
        cancelAnimationFrame(e.rafId);
      }else{
        e.elapsed+=1/48;
        c.update(1/48,e.elapsed);
      }
      const a=c.targetActivePerType,b=c.targetPrepPerType;
      const list=[...c.activeSki.slice(0,a),...c.activeBoard.slice(0,a),
        ...c.prepSki.slice(0,b),...c.prepBoard.slice(0,b)];
      let overlap=false;
      for(let i=0;i<list.length;i++){
        const p=list[i];
        if(!Number.isFinite(p.wx+p.wy+p.wz))throw Error('Non-finite guest root');
        if(c.collisions.inBuilding(p.wx,p.wz,.33))stats.buildings++;
        for(let n=0;n<i;n++){
          const q=list[n],x=p.wx-q.wx,z=p.wz-q.wz;
          if(x*x+z*z>Math.max(1.44,stats.min*stats.min))continue;
          const d=Math.hypot(x,z);
          if(d<stats.min){
            stats.min=d;
            stats.worst=[i,n,j,p.wx,p.wz];
          }
          if(d<1.2){
            overlap=true;
            stats.pairs++;
            if(j<184&&level==='normal'&&Math.hypot(p.wx-e.camera.position.x,p.wz-e.camera.position.z)<40)stats.near++;
          }
        }
      }
      if(overlap)stats.frames++;
    }
    results.push(stats);
  }
  const gl=e.renderer.getContext();
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL error');
  if(e.terrain.winterCover.texture.image.width!==expectedSize)throw Error('Missing winter material');
  const slope=e.terrain.scree.image;
  if(slope.width!==1280||slope.height!==1280)throw Error('Missing slope material');
  return results;
}

// SHADOW_PARITY=1 compares the depth sampler against the original packed
// PCF in one frozen frame. Disabling reception also checks the image
// contains projected shadows rather than comparing two blank surfaces.
function compareSnowShadow(){
  const e=window.__openski,r=e.renderer,gl=r.getContext();
  cancelAnimationFrame(e.rafId);
  if(!e.mobilePerf||!e.terrain.snowDepth)throw Error('Missing mobile comparison texture');
  e.clock.getDelta=()=>1/60;
  e.startSkiing(e.selectedTrail,.06,true);
  for(let k=0;k<75;k++){e.animate();cancelAnimationFrame(e.rafId)}
  const mesh=e.resortBuilder.tiles.mesh,m=mesh.material;
  const compile=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
  const follow=e.camera.clone();
  const results=[];
  let replaced=0;
  for(const [i,tier] of ['low','medium','high','ultra'].entries()){
    e.setQuality(tier);
    e.clearPhotoCamera();
    if(i===1)e.setPhotoCameraRelative(3.55,1.37,1.32,.98,36);
    if(i===2)e.setPhotoCamera(1298,542,221,1270,514,168,50);
    if(i>0&&i<3)e.applyPhotoCamera();
    if(i===3){
      e.camera.position.copy(follow.position);
      e.camera.quaternion.copy(follow.quaternion);
      e.camera.fov=follow.fov;
      e.camera.updateProjectionMatrix();
    }
    e.camera.updateMatrixWorld(true);
    e.atmosphere.focusShadowOn(i===2?e.photoCam.look:e.physics.pos,i===2?126:48,true);
    e.prepareView();
    r.shadowMap.needsUpdate=true;
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
    function draw(packed,receive){
      mesh.receiveShadow=receive;
      m.customProgramCacheKey=()=>key+(packed?'packed':'comparison');
      m.onBeforeCompile=(s,renderer)=>{
        compile(s,renderer);
        const call='getSnowShadow( directionalLightShadow.shadowMapSize';
        if(!s.fragmentShader.includes(call))throw Error('Shadow hook not found');
        if(packed){
          s.fragmentShader=s.fragmentShader.replace(call,'getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize');
          replaced++;
        }
      };
      m.needsUpdate=true;
      e.postFX.render();
      const bytes=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      if(gl.getError()||gl.isContextLost())throw Error('WebGL failed');
      return bytes;
    }
    draw(false,true);
    const depth=draw(false,true),base=draw(true,true),flat=draw(true,false);
    const second=draw(true,true);
    let changed=0,worst=0,over2=0,lit=0,total=0,staticDrift=0,within=0;
    const box=[w,h,0,0];
    for(let j=0;j<base.length;j+=4){
      let delta=0,impact=0;
      for(let k=0;k<3;k++){
        const n=Math.abs(base[j+k]-depth[j+k]);
        delta=Math.max(delta,n);
        impact=Math.max(impact,Math.abs(base[j+k]-flat[j+k]));
        total+=n;
      }
      if(impact>5)lit++;
      if(delta)changed++;
      if(second[j]!==base[j]||second[j+1]!==base[j+1]||second[j+2]!==base[j+2])staticDrift++;
      if(delta>2){
        over2++;
        const x=j/4%w,y=h-1-Math.floor(j/4/w);
        if(impact>5)within++;
        box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],y);
        box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],y);
      }
      worst=Math.max(worst,delta);
    }
    // Evaluate both filters at identical coordinates inside one fragment.
    // Suppress any other geometry after the sun pass. Animated reflections
    // and unstable depth ties cannot change these two channels independently.
    const hidden=[],bg=e.scene.background;
    const saveClear=r.getClearColor(m.color.clone()).clone();
    e.scene.background=null;
    r.setClearColor(0x000000);
    e.scene.traverse(o=>{
      if(o!==mesh&&o.visible&&(o.isMesh||o.isSprite||o.isPoints||o.isLine)){
        hidden.push(o);o.visible=false;
      }
    });
    mesh.receiveShadow=true;
    m.customProgramCacheKey=()=>key+'paired';
    m.onBeforeCompile=(s,renderer)=>{
      compile(s,renderer);
      s.fragmentShader=s.fragmentShader.replace(/}\s*$/,`
        DirectionalLightShadow lamp=directionalLightShadows[0];
        float a0=getShadow(directionalShadowMap[0],lamp.shadowMapSize, lamp.shadowIntensity,
          lamp.shadowBias,lamp.shadowRadius,vDirectionalShadowCoord[0]);
        float a1=getSnowShadow(lamp.shadowMapSize,lamp.shadowIntensity,
          lamp.shadowBias,lamp.shadowRadius,vDirectionalShadowCoord[0]);
        gl_FragColor=vec4(a0,a1,1.,1.);
      }`);
    };
    m.needsUpdate=true;
    e.postFX.render();
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,second);
    if(gl.getError()||gl.isContextLost())throw Error('Dual-path shadow test failed');
    const paired={lit:0,worst:0,over2:0,changed:0};
    for(let j=0;j<second.length;j+=4)if(second[j+2]===255){
      if(second[j]<248)paired.lit++;
      const d=Math.abs(second[j+1]-second[j]);
      paired.worst=Math.max(paired.worst,d);
      if(d)paired.changed++;
      if(d>2)paired.over2++;
    }
    for(const o of hidden)o.visible=true;
    e.scene.background=bg;
    r.setClearColor(saveClear);
    results.push({tier,w,h,paired,map:e.terrain.snowDepth.image.width,lit,changed,worst,over2,within,staticDrift,box,mae:total/(w*h*3)});
    mesh.receiveShadow=true;
  }
  if(!replaced)throw Error('Reference shader not compiled');
  return results;
}

async function run(resort){
  const page=await browser.newPage();
  try{
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    await page.setViewport(process.env.SHADOW_PARITY?
      {width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true}:
      {width:1280,height:720,deviceScaleFactor:1});
    await page.setRequestInterception(true);
    page.on('request',r=>{
      const url=new URL(r.url());
      if(url.protocol==='data:'||url.protocol==='blob:'||url.origin===preview.origin)return r.continue();
      return r.respond({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{}'});
    });
    await page.evaluateOnNewDocument(()=>{
      let seed=42634;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    });

    const url=new URL(preview);
    url.search=new URLSearchParams({debug:1,weather:'clear',autostart:1,progress:.06,
      cruise:1,tod:'noon',trail:'金光大道',resort});
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__openski?.mode==='ski'&&window.__skiPerf?.triangles>0,{timeout:65000});
    await page.evaluate(()=>new Promise(done=>{
      let n=15;
      function tick(){if(--n<=0)done();else requestAnimationFrame(tick)}
      requestAnimationFrame(tick);
    }));
    if(process.env.SHADOW_PARITY){
      const rows=await page.evaluate(compareSnowShadow);
      console.log(JSON.stringify({resort,rows}));
      if(errors.length)throw Error(errors.join('\n'));
      if(rows.some(r=>r.lit<10||r.paired.lit<10||r.paired.over2>r.paired.lit*.005||r.mae>.01))process.exitCode=1;
      return;
    }
    if(process.env.POSE_ONLY){
      const rows=await page.evaluate(inspectRiderPose);
      console.log(JSON.stringify(rows));
      if(errors.length)throw Error(errors.join('\n'));
      if(rows.some(r=>![r.wrist,r.lean,r.side,r.boot,r.swing,r.tip].every(Number.isFinite)||r.wrist>25||
        r.lean>45||r.side>.10||r.boot>.002||r.swing>900/r.fps||r.tip<0))process.exitCode=1;
      return;
    }
    if(process.env.POLES_ONLY){
      const poles=await page.evaluate(inspectPoles);
      console.log(JSON.stringify(poles));
      if(poles.some(row=>row.frames||!Number.isFinite(row.gap)||row.gap<.035))process.exitCode=1;
      if(errors.length)throw Error(errors.join('\n'));
      return;
    }
    const sky=resort==='jiangjunshan'?await page.evaluate(inspectSky):undefined;
    if(sky?.some(([,n,,err])=>n||err))process.exitCode=1;
    const stats=await page.evaluate(measure,resort==='jiangjunshan'?2048:1360);
    if(errors.length)throw Error(errors.join('\n'));

    const stance=resort==='jiangjunshan'?await page.evaluate(stanceClearance):undefined;
    console.log(JSON.stringify({resort,stats,stance,sky}));
    if(stance?.some(r=>!Number.isFinite(r.min)||r.min<=0||r.frames))process.exitCode=1;
    if(stats.some(row=>!Number.isFinite(row.min)||row.frames||row.buildings))process.exitCode=1;
  }finally{await page.close()}
}
try{
  for(const {id} of activeResorts)if(!sites.length||sites.includes(id))await run(id);
}finally{await browser.close()}
