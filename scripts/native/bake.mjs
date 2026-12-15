import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
const require=createRequire(import.meta.url);
const local='/opt/homebrew/lib/node_modules/hyperframes/node_modules/puppeteer-core';
const pp=require(process.env.PUPPETEER_CORE || (fs.existsSync(local)?local:'puppeteer-core'));
const out='native-build/bakes';
fs.mkdirSync(out,{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',port:4389,open:false,hmr:false,watch:null},logLevel:'error',optimizeDeps:{include:['three/examples/jsm/exporters/GLTFExporter.js']}});
await server.listen();
const browser=await pp.launch({executablePath:process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
 args:['--no-first-run','--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-gpu','--disable-background-networking']});
try {
 const terrain=process.argv.includes('--terrain');
 const selected=process.argv.slice(2).filter(x=>x!=='--terrain');
 if(terrain && !selected.length)selected.push(...JSON.parse(fs.readFileSync('public/data/china_atlas.json')).activeResorts.map(r=>r.id));
 for(const site of selected.length?selected:['jiangjunshan','jl_beidahu','jl_songhuahu']){
 const p=await browser.newPage();
 p.on('console',m=>{if(['log','error'].includes(m.type()))console.log(m.text().slice(0,600))});
 p.on('pageerror',e=>console.error(e));
 if(terrain)await p.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1');
 await p.setViewport(terrain?{width:956,height:440,isMobile:true,hasTouch:true,deviceScaleFactor:1}:{width:1280,height:720,deviceScaleFactor:1});
 await p.setRequestInterception(true);
 p.on('request',r=>r.url().startsWith('http')&&!r.url().startsWith('http://127.0.0.1')?r.respond({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{}'}):r.continue());
 await p.exposeFunction('savePart',(name,part,reset)=>{
   if(!/^[a-z0-9_]+\.(glb|json|bin)$/.test(name))throw Error(name);
   fs.writeFileSync(path.join(out,name),Buffer.from(part,'base64'),{flag:reset?'w':'a'});
 });
 await p.goto(server.resolvedUrls.local[0]+'?debug=1&weather=clear&autostart=1&style=ski&progress=0.28&cruise=1&tod=noon&trail=金光大道&resort='+site,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>window.__openski?.mode==='ski'&&window.__skiPerf?.triangles>0,{timeout:90000});
 await p.evaluate(async (site,terrain)=>{
  const e=window.__openski;
  cancelAnimationFrame(e.rafId); e.setQuality("high");
  const {bake,bakeTerrain}=await import('/scripts/native/bake-scene.js');
  if(terrain)await bakeTerrain(e,site);else await bake(e,site);
 },site,terrain);
 await p.close();
 }
} finally { await browser.close();await server.close(); }
