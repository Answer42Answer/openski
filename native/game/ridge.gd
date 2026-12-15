extends RefCounted
# Same two adaptive triangle trees and quantized heights as RidgeMesh.ts.
var raw: PackedByteArray
var cursor := 0
var start: int
var limit: int
var count: int
var half_span: float
var inner: float
var base: float
var seen := PackedInt32Array()
var points := PackedVector3Array()
var faces := PackedInt32Array()
var extent := PackedFloat32Array()

func add_point(key: int):
	if seen[key] or points.size()>=count:
		return
	var x := (key%1025-512)*half_span/512.
	var z := ((key/1025)-512)*half_span/512.
	var d := maxf(absf(x),absf(z))
	var y := raw.decode_u16(start+points.size()*2)*.125-base
	y -= 36.*(1.-smoothstep(inner-380.,inner+260.,d))
	y -= 180.*smoothstep(.88,1.15,Vector2(x,z).length()/half_span)
	points.append(Vector3(x,y,z))
	extent.append(d)
	seen[key] = points.size()

func visit(a:int,b:int,c:int,level:int):
	if level<20:
		var bit := cursor
		cursor += 1
		if bit>=limit:
			return
		if raw[8+(bit>>3)] & (1<<(bit&7)):
			var mid := (a+b)>>1
			add_point(mid)
			visit(c,a,mid,level+1)
			visit(b,c,mid,level+1)
			return
	var i := seen[a]-1
	var j := seen[b]-1
	var k := seen[c]-1
	if mini(i,mini(j,k))>=0 and maxf(extent[i],maxf(extent[j],extent[k]))>=inner-340:
		faces.append(i)
		faces.append(k)
		faces.append(j)

func build(mountain, data:PackedByteArray, bounds:Dictionary) -> bool:
	if data.size()<8:
		return false
	raw = data
	limit = raw.decode_u32(0)
	count = raw.decode_u32(4)
	start = 8+ceili(limit/16.)*2
	if count<4 or count>65535 or start+count*2!=raw.size() or limit>280000:
		return false
	half_span = bounds.outerWorldSize*.5
	inner = bounds.innerWorldSize*.5
	base = bounds.baseElev
	var end := 1025*1025-1
	seen.resize(end+1)
	for k in [0,end,1024,end-1024]:
		add_point(k)
	visit(0,end,1024,0)
	visit(end,0,end-1024,0)
	if cursor!=limit or points.size()!=count or faces.is_empty():
		return false
	var colors := PackedColorArray()
	colors.resize(count)
	colors.fill(Color(1.,0.,1.))
	var uv := PackedVector2Array()
	uv.resize(count)
	mountain.surface(points,uv,colors,faces,false)
	return true
