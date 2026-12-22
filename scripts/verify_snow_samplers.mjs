import assert from 'node:assert/strict';
import * as THREE from 'three';

// Offline check of the actual Lambert hooks, including Three's shadow arrays.
// Resolve the integer conditionals used by r172 before looking for references.
// A declaration alone (notably directionalShadowMap on powder) costs no unit.
function expand(source) {
  return source.replace(/#include <(\w+)>/g, (_,name)=>expand(THREE.ShaderChunk[name]));
}

function activeSource(source, material) {
  const flags = new Map(Object.entries({
    USE_SHADOWMAP:1, SHADOWMAP_TYPE_PCF_SOFT:1, NUM_DIR_LIGHT_SHADOWS:1,
    NUM_DIR_LIGHTS:1, NUM_HEMI_LIGHTS:1, NUM_POINT_LIGHTS:2, ...material.defines,
  }));
  for (const [name,texture] of Object.entries(material)) {
    if (texture?.isTexture && /map$/i.test(name)) flags.set('USE_'+name.toUpperCase(),1);
  }
  if (material.vertexColors) flags.set('USE_COLOR',1);
  function condition(expression) {
    const numeric = expression
      .replace(/defined\s*\(\s*(\w+)\s*\)/g, (_,k)=>flags.has(k)?'1':'0')
      .replace(/\b[A-Za-z_]\w*/g, k=>flags.get(k)??0);
    assert.match(numeric, /^[\s0-9()!<>=&|+*-]+$/,expression);
    return Boolean(Function('return ('+numeric+')')());
  }
  const stack=[], lines=[];
  let active=true;
  for (const line of expand(source).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,'').split('\n')) {
    const [,op,arg] = line.trim().match(/^#(\w+)\s*(.*)$/)??[];
    if (op==='if'||op==='ifdef'||op==='ifndef') {
      const take=active && (op==='if'?condition(arg):flags.has(arg)===(op==='ifdef'));
      stack.push({outer:active,taken:take});
      active=take;
    } else if (op==='else'||op==='elif') {
      const top=stack.at(-1);
      active=top.outer && !top.taken && (op==='else'||condition(arg));
      top.taken ||= active;
    } else if (op==='endif') {
      active=stack.pop().outer;
    } else if (active && op==='define') {
      const [name,value]=arg.split(/\s+/);
      flags.set(name, Number.isFinite(Number(value))?Number(value):1);
    } else if (active && op==='undef') {
      flags.delete(arg);
    } else if (active && !op) {
      lines.push(line.replace(/\bNUM_\w+/g,k=>flags.get(k)??0));
    }
  }
  assert.equal(stack.length,0);
  return lines.join('\n');
}

function samplers(source) {
  const declarations=new Map();
  const body=source.replace(/\buniform\s+(?:(?:highp|mediump|lowp)\s+)?[iu]?sampler\w+\s+([^;]+);/g,(_,list)=>{
    for(const decl of list.split(',')) {
      const [,name,size]=decl.trim().match(/^(\w+)(?:\s*\[\s*(\d+)\s*\])?$/);
      declarations.set(name,Number(size??1));
    }
    return '';
  });
  return [...declarations].filter(([name])=>new RegExp('\\b'+name+'\\b').test(body));
}

export async function verifySnowSamplers(load) {
  const {terrainMaterial}=await load('TerrainMaterial');
  const {PowderLayer}=await load('PowderLayer');
  const {RiderShadow}=await load('RiderShadow');
  const counts={};
  for (const mobile of [false,true]) {
    const t={winterCover:{},imprint:{},doors:{},cover:{contact:{}},shaderUniforms:{},
      snowDepth:new THREE.DepthTexture(1024,1024),
      riderShadow:mobile?undefined:new RiderShadow(null,new THREE.Vector3(),{initRenderTarget(){}},null,null)};
    for(const kind of ['ground','park','powder']) {
      const m=kind==='powder'?new PowderLayer(t,mobile).mesh.material:terrainMaterial(t,mobile,kind);
      const shader={...THREE.ShaderLib.lambert,uniforms:{}};
      m.onBeforeCompile(shader,{});
      // Three assigns units to the linked program. A shared vertex/fragment
      // sampler (uCutMap) is one binding, and an array consumes its full size.
      const units=new Map([shader.vertexShader,shader.fragmentShader].flatMap(s=>samplers(activeSource(s,m))));
      const label=(mobile?'mobile':'desktop')+'-'+kind;
      const total=counts[label]=[...units.values()].reduce((a,b)=>a+b,0);
      assert.ok(total<=15, label+' uses '+total+' units: '+[...units.keys()].join(', '));
      for(const name of ['uSnowLight','uSnowDepth','uCutMap','uTrailFlowMap'])assert.ok(units.has(name),label+' missing '+name);
      assert.equal(units.has('uNearSun'),!mobile);
      assert.equal(units.has('uPackGrid'),kind==='powder');
      assert.equal(units.has('directionalShadowMap'),!mobile && kind!=='powder');
    }
  }
  console.log('Snow sampler units',counts);
}
