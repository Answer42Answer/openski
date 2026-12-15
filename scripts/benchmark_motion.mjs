// Two local, production-built previews. Requires puppeteer-core and a GPU browser.
// CHROME_BIN=/path/to/Chrome PUPPETEER_CORE=/path/to/puppeteer-core \
//   node scripts/benchmark_motion.mjs 4320 4318
import { createRequire } from 'node:module';

const [base, candidate]=process.argv.slice(2).map(Number);
if(!base||!candidate||base===candidate) throw Error('Pass two different local preview ports');
const { launch }=createRequire(import.meta.url)(process.env.PUPPETEER_CORE||'puppeteer-core');
const browser=await launch({
  executablePath:process.env.CHROME_BIN, headless:true,
  args:['--no-first-run','--enable-gpu','--disable-background-timer-throttling',
    '--disable-renderer-backgrounding','--disable-background-networking']
});

function measure(){
  const e=window.__openski, gl=e.renderer.getContext(), pixel=new Uint8Array(4);
  cancelAnimationFrame(e.rafId);
  e.clock.getDelta=()=>1/60;
  e.setQuality('high');
  const views={};
  for(const view of ['chase','portrait']){
    e.clearPhotoCamera();
    e.startSkiing(e.selectedTrail,.06,true);
    const next=()=>{
      if(view==='portrait')e.setPhotoCameraRelative(3.55,1.37,1.32,.98,36);
      e.animate();
      cancelAnimationFrame(e.rafId);
    };
    for(let i=0;i<40;i++)next();
    const batches=[];
    for(let batch=0;batch<14;batch++){
      const t=performance.now();
      for(let j=0;j<15;j++)next();
      gl.readPixels(500,320,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      batches.push((performance.now()-t)/15);
    }
    if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('WebGL error');
    views[view]=batches;
  }
  return {
    views, gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),
    mobile:e.mobilePerf, width:gl.drawingBufferWidth, height:gl.drawingBufferHeight
  };
}

async function run(port,mobile){
  const page=await browser.newPage();
  try{
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    await page.setViewport(mobile?
      {width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true}:
      {width:1280,height:800,deviceScaleFactor:1});
    await page.setRequestInterception(true);
    page.on('request',r=>{
      const url=new URL(r.url());
      if(url.protocol==='data:'||url.protocol==='blob:'||url.origin==='http://127.0.0.1:'+port)return r.continue();
      return r.respond({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{}'});
    });
    await page.evaluateOnNewDocument(()=>{
      let seed=42634;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    });
    await page.goto('http://127.0.0.1:'+port+
      '/?debug=1&weather=clear&autostart=1&progress=0.06&cruise=1&tod=noon&trail=金光大道&resort=jiangjunshan',
      {waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__openski?.mode==='ski'&&window.__skiPerf?.triangles>0,{timeout:65000});
    await page.evaluate(()=>new Promise(done=>{
      let n=15;
      function tick(){if(--n<=0)done();else requestAnimationFrame(tick)}
      requestAnimationFrame(tick);
    }));
    const stats=await page.evaluate(measure);
    if(errors.length)throw Error(errors.join('\n'));
    if(stats.mobile!==mobile)throw Error('Unexpected rendering path');
    return {port,...stats};
  }finally{await page.close()}
}

try{
  const samples=[];
  for(const ports of [[base,candidate],[candidate,base]]){
    for(const mobile of [false,true])for(const port of ports)samples.push(await run(port,mobile));
  }
  for(const mobile of [false,true]){
    const rows=samples.filter(s=>s.mobile===mobile);
    if(new Set(rows.map(r=>[r.gpu,r.width,r.height].join('/'))).size!==1)
      throw Error('GPU or framebuffer size changed between builds');
    for(const view of ['chase','portrait']){
      const [a,b]=[base,candidate].map(port=>{
        const ms=rows.filter(r=>r.port===port).flatMap(r=>r.views[view].slice(1)).sort((a,b)=>a-b);
        return (ms[12]+ms[13])/2;
      });
      console.error(mobile?'mobile emulation':'desktop',view,a.toFixed(2),'→',b.toFixed(2),'ms');
    }
  }
  console.log(JSON.stringify(samples,null,2));
}finally{await browser.close()}
