// Additional road centre lines from the local OSM audit, in resort metres.
import { readFileSync,writeFileSync } from 'node:fs';
const base='public/data/resorts/jiangjunshan/';
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const {originLat,originLon,worldSize}=read(base+'terrain_meta.json');
const {elements}=read('raw_data/osm_audit/jiangjunshan.json');
const nodes=new Map(),roads=[];
const km=111320,latScale=Math.cos(originLat*Math.PI/180);
for(const {type,id,lon,lat} of elements)if(type==='node'){
  const x=Math.round((lon-originLon)*km*latScale*10)/10,z=Math.round((originLat-lat)*km*10)/10;
  nodes.set(id,[x,0,z]);
}
for(const {type,id,tags,nodes:refs} of elements){
  const kind=tags?.highway;
  if(type!=='way'||!['service','unclassified','residential'].includes(kind)
     || tags.tunnel==='yes'||tags.bridge==='yes')continue;
  const pts=refs.map(ref=>nodes.get(ref));
  if(pts.length<2||pts.some(p=>!p)||!pts.some(([x,,z])=>Math.max(Math.abs(x),Math.abs(z))<worldSize/2))continue;
  roads.push({id,kind,pts});
}
const file={source:'OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright',roads};
writeFileSync(base+'valley_streets.json',JSON.stringify(file)+'\n');
console.log(roads.length,'road sections,',roads.reduce((n,r)=>n+r.pts.length,0),'points');
