extends RefCounted
# The mobile Web terrain is one indexed surface. Refined cells REPLACE the
# coarse triangles. Physics uses the very same vertices and diagonal.
var n: int
var sub: int
var span: float
var heights: PackedFloat32Array
var patches := PackedInt32Array()
var masks: PackedByteArray

func load_grid(raw:PackedByteArray, size_m:float) -> bool:
	if raw.size()<16:
		return false
	n=raw.decode_u32(0)
	sub=raw.decode_u32(4)
	var count:=raw.decode_u32(8)
	var total:=raw.decode_u32(12)
	span=size_m
	if n<128 or n>640 or sub<1 or sub>5 or count>n*n or total!=(n+1)*(n+1)+count*(sub+1)*(sub+1) or raw.size()!=16+4*count+6*total:
		return false
	var offset:=16+count*4
	heights=raw.slice(offset,offset+total*4).to_float32_array()
	masks=raw.slice(offset+total*4)
	patches.resize((n+1)*(n+1))
	patches.fill(-1)
	for i in count:
		var cell:=raw.decode_u32(16+i*4)
		if cell>=n*(n+1) or cell%(n+1)==n or patches[cell]!=-1:
			return false
		patches[cell]=patches.size()+i*(sub+1)*(sub+1)
	# Web aprons and terrain-park height overrides can move midpoints after
	# refinement. Pin the perimeter to the adjacent coarse triangle only where
	# no refined neighbour exists. Both the mesh and sampler read heights.
	for k in patches.size():
		var start:=patches[k]
		if start<0:
			continue
		var row:=int(k/(n+1))
		var col:=k%(n+1)
		if col==0 or patches[k-1]<0:
			stitch(start,sub+1,k,k+n+1)
		if col==n-1 or patches[k+1]<0:
			stitch(start+sub,sub+1,k+1,k+n+2)
		if row==0 or patches[k-n-1]<0:
			stitch(start,1,k,k+1)
		if row==n-1 or patches[k+n+1]<0:
			stitch(start+sub*(sub+1),1,k+n+1,k+n+2)
	return true

func stitch(offset:int,stride:int,a:int,b:int):
	for j in range(1,sub):
		heights[offset+j*stride]=lerpf(heights[a],heights[b],float(j)/sub)

func sample(x:float,z:float) -> float:
	var u:=clampf((x/span+.5)*n,0,n-.00001)
	var v:=clampf((z/span+.5)*n,0,n-.00001)
	var stride:=n+1
	var k:=int(v)*stride+int(u)
	u-=int(u)
	v-=int(v)
	if patches[k]>=0:
		stride=sub+1
		u*=sub
		v*=sub
		k=patches[k]+int(v)*stride+int(u)
		u-=int(u)
		v-=int(v)
	if u+v<=1:
		return heights[k]*(1-u-v)+heights[k+1]*u+heights[k+stride]*v
	return heights[k+stride+1]*(u+v-1)+heights[k+1]*(1-v)+heights[k+stride]*(1-u)

func build(mountain):
	var pos:=PackedVector3Array()
	var uv:=PackedVector2Array()
	var colors:=PackedColorArray()
	var ids:=PackedInt32Array()
	pos.resize(heights.size())
	uv.resize(heights.size())
	colors.resize(heights.size())
	var unit:=span/n
	for key in patches.size():
		var row:=int(key/(n+1))
		var col:=key%(n+1)
		var x:=col*unit-span*.5
		var z:=row*unit-span*.5
		pos[key]=Vector3(x,heights[key],z)
		if row==n or col==n:
			continue
		var start:=patches[key]
		if start<0:
			var next:=key+n+1
			ids.append_array(PackedInt32Array([key,key+1,next,key+1,next+1,next]))
		else:
			for j in sub+1:
				for i in sub+1:
					var k:=start+j*(sub+1)+i
					pos[k]=Vector3(x+i*unit/sub,heights[k],z+j*unit/sub)
					if i<sub and j<sub:
						var next:=k+sub+1
						ids.append_array(PackedInt32Array([k,k+1,next,k+1,next+1,next]))
	for i in pos.size():
		colors[i]=Color(masks[2*i]/255.,masks[2*i+1]/255.,0.)
		uv[i]=Vector2(pos[i].x,pos[i].z)
	mountain.surface(pos,uv,colors,ids,true)
