import * as THREE from 'three';

/** Sweep the measured haul rope centre line in the vertex shader. The
 * two samples at a joint share a tangent, even across visibility cells.
 * Use an actual cross-section normal for the sun glint on a nearby rope. */
export function haulRope(path:THREE.Curve<THREE.Vector3>, segments:number, fitKnots=false){
  // Sample every guide and roller centre exactly. In particular, a long span must
  // not pull a straight chord through the first few metres of the station roof.
  const samples:number[]=[];
  if(fitKnots && path instanceof THREE.CatmullRomCurve3){
    const knots=path.points.length-1;
    for(let j=0;j<knots;j++){
      const chord=path.points[j].distanceTo(path.points[j+1]);
      const count=Math.max(4,Math.ceil(chord*segments/path.getLength()));
      for(let i=0;i<count;i++)samples.push((j+i/count)/knots);
    }
    segments=samples.length;
    samples.push(1);
  }
  const count=2*(segments+1);
  const geometry=new THREE.BufferGeometry();
  const centre=new THREE.BufferAttribute(new Float32Array(3*count),3);
  const tangent=new THREE.BufferAttribute(new Float32Array(3*count),3);
  const side=new THREE.BufferAttribute(new Int8Array(count),1);
  const index:number[]=[];
  const p=new THREE.Vector3(),d=new THREE.Vector3();
  for(let i=0;i<=segments;i++){
    if(samples.length){
      path.getPoint(samples[i],p);
      path.getTangent(samples[i],d);
    }else{
      path.getPointAt(i/segments,p);
      path.getTangentAt(i/segments,d);
    }
    const a=i*2;
    for(let j=a;j<=a+1;j++){
      centre.setXYZ(j,p.x,p.y,p.z);
      tangent.setXYZ(j,d.x,d.y,d.z);
      side.setX(j,j===a?-1:1);
    }
    if(i<segments)index.push(a,a+1,a+2,a+2,a+1,a+3);
  }
  geometry.setAttribute('position',centre);
  geometry.setAttribute('normal',tangent);
  geometry.setAttribute('ropeSide',side);
  geometry.setAttribute('railRadius',new THREE.Float32BufferAttribute(new Float32Array(count),1));
  geometry.setIndex(index);
  return geometry;
}

/** Keep the terminal's solid rail sections for the sun. The same sections
 * in the colour pass are projected cylinders in the existing cable batch.
 * A stale terminal with different rails stays wholly on its authored mesh. */
export function terminalRails(parts:{geo:THREE.BufferGeometry}[],sites:THREE.Matrix4[],styles:number[]){
  const g=parts.find(({geo})=>geo.attributes.position.count===5472)?.geo;
  if(!g||!sites.length)return;
  const {position:p,color:c}=g.attributes;
  if(!c)return;
  const tagged:number[]=[];
  for(let i=0;i<p.count;i++){
    if(p.getY(i)<=9.44)continue;
    if(Math.abs(Math.abs(p.getX(i))-5.86)>.036||Math.abs(p.getZ(i))>9.32||p.getY(i)>10.42)return;
    tagged.push(i);
  }
  if(tagged.length!==480)return;
  const pigment=new THREE.Float32BufferAttribute(new Float32Array(c.count*c.itemSize),c.itemSize);
  for(let i=0;i<c.count;i++){
    pigment.setXYZ(i,c.getX(i),c.getY(i),c.getZ(i));
    if(c.itemSize===4)pigment.setW(i,c.getW(i));
  }
  for(const i of tagged)pigment.setX(i,-1);
  g.setAttribute('color',pigment);
  const centres:number[]=[],axes:number[]=[],sides:number[]=[],radii:number[]=[],idx:number[]=[];
  const a=new THREE.Vector3(),b=a.clone(),t=a.clone();
  const member=(m:THREE.Matrix4,x:number,y:number,z:number,dy:number,dz:number,radius:number)=>{
    a.set(x,y,z).applyMatrix4(m);
    b.set(x,y+dy,z+dz).applyMatrix4(m);
    t.subVectors(b,a).normalize();
    const r=radius*Math.hypot(m.elements[0],m.elements[2]);
    const i=sides.length;
    for(const v of [a,b]){
      centres.push(v.x,v.y,v.z,v.x,v.y,v.z);
      axes.push(t.x,t.y,t.z,t.x,t.y,t.z);
      sides.push(-1,1);
      radii.push(r,r);
    }
    idx.push(i,i+1,i+2,i+2,i+1,i+3);
  };
  for(const [i,m] of sites.entries())for(const x of [-5.86,5.86]){
    const top=styles[i]===3?11.13:10.886;
    member(m,x,top,-9.34,0,18.68,.056);
    member(m,x,10.38,-9.31,0,18.62,.039);
    for(let j=-4;j<=4;j++)member(m,x,9.485,2.31*j,top-9.485,0,.04);
  }
  const rails=new THREE.BufferGeometry();
  rails.setAttribute('position',new THREE.Float32BufferAttribute(centres,3));
  rails.setAttribute('normal',new THREE.Float32BufferAttribute(axes,3));
  rails.setAttribute('ropeSide',new THREE.Int8BufferAttribute(sides,1));
  rails.setAttribute('railRadius',new THREE.Float32BufferAttribute(radii,1));
  rails.setIndex(idx);
  return rails;
}

// Inferred 54 mm haul rope diameter. Preserve the authored rail radii.
const cableRadius = .027;

export function haulSteel(height:THREE.IUniform<number>){
  const m=new THREE.MeshStandardMaterial({
    color:0x232b34,roughness:.43,metalness:.72,transparent:true,
    depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true
  });
  m.onBeforeCompile=shader=>{
    shader.uniforms.uBufferHeight=height;
    const decl='varying vec3 vWire;\n';
    shader.vertexShader=decl+'uniform float uBufferHeight; attribute float ropeSide,railRadius;\n'+
      shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        vec3 lateral=cross(-mvPosition.xyz,transformedNormal);
        lateral*=inversesqrt(max(dot(lateral,lateral),.0000001));
        float focal=.5*uBufferHeight*projectionMatrix[1][1];
        // Expand the raster envelope by one pixel on either side.
        // Pass metres so perspective correction preserves the span.
        float radius=railRadius>0.?railRadius:${cableRadius};
        vWire=vec3(ropeSide*(radius+abs(mvPosition.z)/focal),focal,railRadius);
        mvPosition.xyz+=lateral*vWire.x;
        gl_Position=projectionMatrix*mvPosition;`);
    shader.fragmentShader=decl+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        // Exact overlap of the projected diameter with a one-pixel box.
        // An unresolved rope fades continuously between sample centres.
        float density=vWire.y*gl_FragCoord.w;
        float radius=vWire.z>0.?vWire.z:${cableRadius};
        vec2 edge=(vWire.x+vec2(-radius,radius))*density;
        if(vWire.z>0.) {
          diffuseColor.rgb=vec3(.066,.089,.102);
          diffuseColor.a*=smoothstep(.0027,.0048,gl_FragCoord.w);
        }
        float coverage=min(.5,edge.y)-max(-.5,edge.x);
        if(coverage<.002)discard;
        diffuseColor.a*=coverage;`)
      .replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        vec3 axis=normalize(vNormal);
        vec3 right=cross(vViewPosition,axis);
        right*=inversesqrt(max(.000001,dot(right,right)));
        float x=clamp(vWire.x/(radius+.38/density),-.985,.985);
        normal=right*x+cross(axis,right)*sqrt(1.-x*x);`);
  };
  return m;
}
