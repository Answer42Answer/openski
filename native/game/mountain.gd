extends Node3D

const SNOW = preload("res://game/snow.gdshader")
var store
var folder: String
var meta: Dictionary
var terrain: PackedByteArray
var cover := Image.new()
var route := Curve3D.new()
var width: float
var length: float
var trail: Dictionary
var models := {}
var seed_source := RandomNumberGenerator.new()
var active_cables := []
var guests := []
var elapsed := 0.0
var materials := {}
var district: Node3D
var views := []
var bed := preload("res://game/bed.gd").new()
var buildings := []
var obstacles := {}
var blocks := {}
var lifts_data: Array
var loaded_site := ""
var track_samples := PackedVector3Array()
var track_index := {}

func select(source, site: String, run: Dictionary):
	store = source
	folder = site + "/"
	meta = store.data(folder+"terrain_meta.json")
	terrain = store.bytes(folder+"heightmap.bin")
	cover.load_png_from_buffer(store.bytes(folder+"terrain_splat.png"))
	trail = run
	width = clampf(run.width,8,120)
	seed_source.seed = hash(site + str(run.id))
	route.bake_interval = 1.4
	if not bed.load_grid(store.bytes(folder+"surface.bin"),meta.worldSize):
		push_error("Invalid terrain "+folder)
		return
	buildings=store.data(folder+"footprints.json").buildings
	lifts_data=store.data(folder+"resort_data.json").lifts
	for point in run.points:
		var pos := Vector3(point[0],point[1],point[2])
		if route.point_count == 0 or route.get_point_position(route.point_count-1).distance_to(pos) > .01:
			route.add_point(pos)
	# Smooth steering through the sampled survey vertices without moving them.
	for i in range(1,route.point_count-1):
		var p := route.get_point_position(i)
		var a := route.get_point_position(i-1)
		var b := route.get_point_position(i+1)
		var axis := (b-a).normalized()
		route.set_point_in(i,-axis*p.distance_to(a)*.295)
		route.set_point_out(i,axis*p.distance_to(b)*.295)
	length = route.get_baked_length()
	if store.current.files.has(folder+"views.json"):
		views = store.data(folder+"views.json").views
	load_snow(site)
	bed.build(self)
	route_mesh()
	var ridge = preload("res://game/ridge.gd").new()
	if not ridge.build(self,store.bytes(folder+"ridge_mesh.bin"),store.data(folder+"outer_vista_meta.json")):
		land(true)
	forest()
	visitors()
	lifts(lifts_data)
	village()
	loaded_site = site

func point(d: float) -> Vector3:
	var p:=route.sample_baked(clampf(d,0,length),true)
	p.y=ground(p.x,p.z)
	return p

func tangent(d:float,radius:=4.) -> Vector3:
	return (point(d+radius)-point(d-radius)).normalized()

func snow_point(d:float,side:float) -> Vector3:
	var p:=point(d)+tangent(d).cross(Vector3.UP).normalized()*side
	p.y=ground(p.x,p.z)
	return p

func ground(x:float,z:float) -> float:
	return bed.sample(x,z)

func floor_normal(p:Vector3) -> Vector3:
	var sx:=ground(p.x-.65,p.z)-ground(p.x+.65,p.z)
	var sz:=ground(p.x,p.z-.65)-ground(p.x,p.z+.65)
	return Vector3(sx,1.3,sz).normalized()

func cover_at(p:Vector3) -> float:
	var u:=clampi(roundi((p.x/bed.span+.5)*bed.n),0,bed.n)
	var v:=clampi(roundi((p.z/bed.span+.5)*bed.n),0,bed.n)
	return bed.masks[2*(v*(bed.n+1)+u)]/255.

func register_post(p:Vector3,r:float):
	var c:=Vector2i(floori(p.x/16),floori(p.z/16))
	if not obstacles.has(c):
		obstacles[c]=[]
	obstacles[c].append(Vector3(p.x,p.z,r))

func blocked(p:Vector3) -> bool:
	var cell:=Vector2i(floori(p.x/16),floori(p.z/16))
	for i in range(-1,2):
		for j in range(-1,2):
			for v in obstacles.get(cell+Vector2i(i,j),[]):
				if Vector2(p.x-v.x,p.z-v.y).length_squared()<v.z*v.z:
					return true
	return false

func in_building(p:Vector3,pad:=.7) -> bool:
	for b in buildings+blocks.get(Vector2i(floori(p.x/64),floori(p.z/64)),[]):
		var x:float=p.x-b[0]
		var z:float=p.z-b[1]
		if absf(x)>b[4]+b[5]+pad or absf(z)>b[4]+b[5]+pad:
			continue
		if absf(x*b[2]-z*b[3])<b[4]+pad and absf(x*b[3]+z*b[2])<b[5]+pad and p.y<b[6]+1:
			return true
	return false

func tree_cover(x: float,z: float) -> float:
	var u := clampi(int((x/meta.worldSize+.5)*cover.get_width()),0,cover.get_width()-1)
	var v := clampi(int((z/meta.worldSize+.5)*cover.get_height()),0,cover.get_height()-1)
	return cover.get_pixel(u,v).b

func load_snow(site: String):
	var n := 2048 if site=="jiangjunshan" else 1360
	var raw: PackedByteArray = store.bytes(folder+"winter_cover.bin")
	if raw.size()!=n*n:
		raw = raw.decompress(n*n,FileAccess.COMPRESSION_GZIP)
	assert(raw.size()==n*n)
	var survey := Image.create_from_data(n,n,false,Image.FORMAT_R8,raw)
	survey.generate_mipmaps()
	var textures := {"winter":ImageTexture.create_from_image(survey),"snow":store.texture("snow_01"),
		"powder":store.texture("snow_02"),"rock":store.texture("aerial_rocks_02")}
	for piste in [true,false]:
		var mat := ShaderMaterial.new()
		mat.shader = SNOW
		mat.set_shader_parameter("groomed",piste)
		for id in textures:
			mat.set_shader_parameter(id,textures[id])
		materials[piste] = mat

func surface(vertices: PackedVector3Array, uv: PackedVector2Array, colors: PackedColorArray, indices: PackedInt32Array, piste: bool):
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = vertices
	arrays[Mesh.ARRAY_COLOR] = colors
	arrays[Mesh.ARRAY_TEX_UV] = uv
	arrays[Mesh.ARRAY_INDEX] = indices
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
	var st := SurfaceTool.new()
	st.create_from(mesh,0)
	st.generate_normals()
	var inst := MeshInstance3D.new()
	inst.mesh = st.commit()
	inst.material_override = materials[piste]
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(inst)
	return inst

func route_mesh():
	var count := ceili(length/3)
	for i in range(count+1):
		var d := length*i/count
		var p := point(d)
		track_samples.append(p)
		var cell := Vector2i(floori(p.x/64),floori(p.z/64))
		if not track_index.has(cell):
			track_index[cell] = []
		track_index[cell].append(p)
	if length>140 and trail.get("grooming","")!="backcountry":
		equipment(count)

func equipment(count: int):
	var poles := []
	var markers := []
	var masts := []
	var pads := []
	var lamps := []
	var reflectors := []
	var net := SurfaceTool.new()
	net.begin(Mesh.PRIMITIVE_TRIANGLES)
	var steep: bool = trail.get("startElevation",0)>965 if folder=="jiangjunshan/" else trail.difficulty in ["advanced","expert"]
	var dye := Color("f3511e") if steep else Color("196cc8")
	var spacing := 18 if trail.get("featured",false) else 26
	for s in [-1,1]:
		var prev:=Vector3.ZERO
		var open:=true
		for i in range(count+1):
			var d := length*i/count
			var cross_axis := tangent(d).cross(Vector3.UP).normalized()
			var p:Vector3 = track_samples[i]+cross_axis*(width*.473*s)
			p.y=ground(p.x,p.z)
			var blocked:=in_building(p,1.) or clearance(p.x,p.z,width*.42).x<width*.4
			if i%3==0 and not blocked:
				(markers if i%9==0 else poles).append(Transform3D(Basis.IDENTITY,p+Vector3.UP*.72))
			if not blocked and i>0 and i<count and i%spacing==0 and (i%(spacing*2)==0)==(s==1):
				var inward: Vector3 = -cross_axis*s
				var head := Basis.looking_at(inward).rotated(Vector3.UP.cross(inward),.59)
				masts.append(Transform3D(Basis.IDENTITY,p+Vector3.UP*4.6))
				register_post(p,.76)
				pads.append(Transform3D(Basis.IDENTITY,p+Vector3.UP*.85))
				var top := p+Vector3.UP*9.45
				lamps.append(Transform3D(head,top))
				for u in [-.52,.52]:
					reflectors.append(Transform3D(head,top+head.x*u-head.z*.226))
			var sag := .055 if i%3 else 0.
			for h in [.08,1.4]:
				net.set_uv(Vector2(d,h))
				net.add_vertex(p+Vector3.UP*(h-sag))
			if not open and not blocked and p.distance_to(prev)<7.:
				var k: int = 2*(i-1)+(2*count+2 if s>0 else 0)
				for ix in [0,1,2,2,1,3]:
					net.add_index(k+ix)
				var pieces:=ceili(p.distance_to(prev)/.8)
				for j in pieces:
					register_post(prev.lerp(p,float(j)/pieces),.75)
			prev=p
			open=blocked
	if poles.is_empty() and markers.is_empty():
		return
	var fence := MeshInstance3D.new()
	fence.mesh = net.commit()
	var mat := ShaderMaterial.new()
	mat.shader = preload("res://game/net.gdshader")
	mat.set_shader_parameter("dye",dye)
	fence.material_override = mat
	fence.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(fence)
	var steel := Color("222735")
	batch(box(Vector3(.069,1.74,.069),steel),poles)
	batch(box(Vector3(.076,1.78,.076),dye),markers)
	batch(box(Vector3(.163,9.45,.163),steel),masts)
	batch(box(Vector3(.61,1.81,.61),Color("ff641f")),pads)
	batch(box(Vector3(2.18,.68,.41),steel),lamps)
	batch(box(Vector3(.86,.49,.05),Color("d6e1e7")),reflectors)

func clearance(x: float,z: float,radius: float) -> Vector2:
	var cell := Vector2i(floori(x/64),floori(z/64))
	var best := radius*radius
	var h := INF
	var r := ceili(radius/64)
	for u in range(-r,r+1):
		for v in range(-r,r+1):
			var key := cell + Vector2i(u,v)
			if not track_index.has(key):
				continue
			for p: Vector3 in track_index[key]:
				var d := (p.x-x)*(p.x-x)+(p.z-z)*(p.z-z)
				if d < best:
					best = d
					h = p.y
	return Vector2(sqrt(best),h)

func land(outer: bool):
	var m: Dictionary = store.data(folder+"outer_vista_meta.json") if outer else meta
	var buf: PackedByteArray = store.bytes(folder+"outer_vista_dem.bin") if outer else terrain
	var span: float = m.outerWorldSize if outer else m.worldSize
	var n := int(m.gridSize)
	var samples := 128 if outer else 256
	var step := span / samples
	var vertices := PackedVector3Array()
	var uv := PackedVector2Array()
	var colors := PackedColorArray()
	var indices := PackedInt32Array()
	var edge := float(meta.worldSize)*.5
	var minx := 1e9
	var maxx := -1e9
	var minz := 1e9
	var maxz := -1e9
	for p in track_samples:
		minx=minf(minx,p.x); maxx=maxf(maxx,p.x)
		minz=minf(minz,p.z); maxz=maxf(maxz,p.z)
	var margin := width*.5 + step*1.7
	for j in range(samples+1):
		var z := step*j-span/2
		for i in range(samples+1):
			var x := step*i-span/2
			var index := (roundi(i*(n-1.)/samples)+n*roundi(j*(n-1.)/samples))*2
			var h: float = m.minElev-meta.baseElev+buf.decode_u16(index)*(m.maxElev-m.minElev)/65535.
			var density := 0.
			if not outer:
				density = tree_cover(x,z)
				if x>minx-margin and x<maxx+margin and z>minz-margin and z<maxz+margin:
					var near := clearance(x,z,margin)
					if is_finite(near.y):
						h = minf(h,near.y-step*.32-1)
			else:
				var dist := maxf(absf(x),absf(z))
				if dist < edge + step*1.5:
					var base_h := ground(x,z)
					h = lerpf(base_h-6,h,smoothstep(edge,edge+step*1.5,dist))
			vertices.append(Vector3(x,h,z))
			colors.append(Color(1,density,1))
			uv.append(Vector2(x,z))
			if i<samples and j<samples and (not outer or maxf(absf(x+step*.5),absf(z+step*.5))>edge-step):
				var k := j*(samples+1)+i
				var l := k+samples+1
				indices.append_array(PackedInt32Array([k,k+1,l,k+1,l+1,l]))
	surface(vertices,uv,colors,indices,false)

func box(size: Vector3,c: Color) -> Mesh:
	var mesh := BoxMesh.new()
	mesh.size = size
	var mat := StandardMaterial3D.new()
	mat.albedo_color = c
	mesh.material = mat
	return mesh

func use_colors(node: MeshInstance3D):
	for i in node.mesh.get_surface_count():
		var mat = node.mesh.surface_get_material(i)
		if mat is StandardMaterial3D and node.mesh.surface_get_format(i)&Mesh.ARRAY_FORMAT_COLOR:
			mat.vertex_color_use_as_albedo = true
			mat.vertex_color_is_srgb = false

func model(id: String) -> Mesh:
	if models.has(id):
		return models[id]
	var gltf := GLTFDocument.new()
	var state := GLTFState.new()
	var raw: PackedByteArray = store.bytes("models/"+id+".glb")
	if gltf.append_from_buffer(raw,"",state) != OK:
		push_error("Invalid model "+id)
		return BoxMesh.new()
	var root := gltf.generate_scene(state)
	var obj: MeshInstance3D = root if root is MeshInstance3D else root.find_children("*","MeshInstance3D",true,false)[0]
	use_colors(obj)
	var mesh := obj.mesh
	root.free()
	models[id] = mesh
	return mesh

func batch(mesh: Mesh, transforms: Array, cutoff:=0.):
	if transforms.is_empty():
		return
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = transforms.size()
	for i in transforms.size():
		mm.set_instance_transform(i,transforms[i])
	var group := MultiMeshInstance3D.new()
	if cutoff>0.:
		var origin: Vector3 = transforms[0].origin
		group.position = origin
		for i in transforms.size():
			var tr: Transform3D = transforms[i]
			tr.origin -= origin
			mm.set_instance_transform(i,tr)
		group.visibility_range_end = cutoff
		group.visibility_range_end_margin = 40.
	group.multimesh = mm
	add_child(group)

func forest():
	var transforms := []
	var rng := seed_source
	for i in mini(4500,ceili(length*1.6)):
		var d := rng.randf_range(0,length)
		var p := point(d)
		var side := tangent(d).cross(Vector3.UP).normalized()
		var offset := rng.randf_range(8,29) if i%5 else rng.randf_range(30,105)
		p += side * (width*.5 + offset) * (-1 if i%2 else 1)
		if near_district(p.x,p.z,54.) or tree_cover(p.x,p.z) < .27 or clearance(p.x,p.z,width*.5+6).x<width*.5+5:
			continue
		p.y = ground(p.x,p.z)
		if p.y+meta.baseElev > meta.treelineMaxElev:
			continue
		var scale := rng.randf_range(.67,1.42)
		var basis := Basis(Vector3.UP,rng.randf()*TAU).scaled(Vector3.ONE*scale)
		register_post(p,.65*scale)
		transforms.append(Transform3D(basis,p + Vector3.UP*scale*3.8))
		if transforms.size()>=340:
			break
	print("Forest count ",transforms.size())
	# Cull trees in local groups. One distant visible tree shouldn't draw the entire course.
	var cells := {}
	for tr in transforms:
		var cell := Vector2i(floori(tr.origin.x/160.),floori(tr.origin.z/160.))
		if not cells.has(cell):
			cells[cell] = []
		cells[cell].append(tr)
	for cell in cells:
		batch(model("pine_larch"),cells[cell],780.)

func visitors():
	if length<240 or width<16:
		return
	for i in clampi(roundi(length/125.),3,20):
		var guest := MeshInstance3D.new()
		guest.mesh = model("npc_ski" if i%3 else "npc_snowboard")
		guest.visibility_range_end = 155.
		guest.visibility_range_end_margin = 10.
		add_child(guest)
		var d := length*(i+.42)/clampi(roundi(length/125.),3,20)
		guests.append([guest,d,seed_source.randf_range(6.,13.),-1. if i%2 else 1.])

func lifts(lines: Array):
	var towers := []
	var stations := []
	var ropes := []
	var cars := []
	for lift in lines:
		if lift.type == "magic_carpet" or lift.pylons.size()<2:
			continue
		var path := Curve3D.new()
		path.bake_interval = 3
		var prev := Vector3.ZERO
		for i in lift.pylons.size():
			var p = lift.pylons[i]
			var at := Vector3(p[0],ground(p[0],p[2]),p[2])
			var end: bool = i==0 or i==lift.pylons.size()-1
			var other = lift.pylons[i-1 if i else 1]
			var yaw := atan2(other[0]-at.x,other[2]-at.z)
			if clearance(at.x,at.z,width*.5+12).x>width*.5+5:
				register_post(at,1.4)
				(stations if end else towers).append(Transform3D(Basis(Vector3.UP,yaw),at))
			at.y += 6.2 if end else 14.
			path.add_point(at)
			if i:
				var axis := at-prev
				if axis.length()>.1:
					ropes.append(Transform3D(Basis.looking_at(axis).scaled_local(Vector3(.07,.07,axis.length())),(prev+at)*.5))
			prev = at
		var length_m := path.get_baked_length()
		if length_m>5:
			var car := MeshInstance3D.new()
			car.mesh = model("gondola_pro" if lift.type=="gondola" else "chairlift_pro")
			add_child(car)
			active_cables.append([car,path,length_m,seed_source.randf()*length_m,float(lift.get("ratedSpeed",4))])
	batch(model("lift_terminal"),stations)
	batch(model("lift_pylon"),towers)
	batch(box(Vector3.ONE,Color("33465a")),ropes)

func _process(dt):
	elapsed += dt
	for guest in guests:
		var d := fposmod(guest[1]+elapsed*guest[2],length)
		var forward := tangent(d)
		var right := forward.cross(Vector3.UP).normalized()
		var up := right.cross(forward)
		var wave := d*.064
		var lane: float = guest[3]*minf(width*.21,6.)+sin(wave)*minf(width*.07,2.)
		var pose := Basis(right,up,-forward).rotated(up,-.117*cos(wave))
		guest[0].transform = Transform3D(pose,snow_point(d,lane)+up*.011)
	for c in active_cables:
		var d := fposmod(c[3]+elapsed*c[4],c[2])
		c[0].transform = c[1].sample_baked_with_rotation(d)

func near_district(x:float,z:float,radius:float) -> bool:
	for v in views:
		if Vector2(x-v[2],z-v[3]).length_squared()<radius*radius:
			return true
	return false

func plaza_view(index:int) -> Vector3:
	var view:Array=views[index]
	return Vector3(view[2],ground(view[2],view[3])+view[4],view[3])

func village():
	var data: PackedByteArray = store.bytes(folder+"landmarks.glb")
	if not data.is_empty():
		var gltf := GLTFDocument.new()
		var state := GLTFState.new()
		if gltf.append_from_buffer(data,"",state)==OK:
			district = gltf.generate_scene(state)
			add_child(district)
			for mesh in district.find_children("*","MeshInstance3D",true,false):
				use_colors(mesh)
				var mat = mesh.mesh.surface_get_material(0)
				if folder=="jiangjunshan/" and mat is StandardMaterial3D and absf(mat.roughness-.234)<.001 and not mat.vertex_color_use_as_albedo:
					var glass := ShaderMaterial.new()
					glass.shader = preload("res://game/glazing.gdshader")
					mesh.material_override = glass
				mesh.visibility_range_end = 2800.
				mesh.visibility_range_end_margin = 60.
	var boxes := []
	var buildings_for_city:=[]
	for b in store.data(folder+"city_data.json").buildings:
		if near_district(b[0],b[2],85.+maxf(b[3],b[5])*.5) or clearance(b[0],b[2],width*.5+24).x<width*.5+20:
			continue
		buildings_for_city.append([b[0],b[2],cos(-b[6]),sin(-b[6]),b[3]*.5,b[5]*.5,ground(b[0],b[2])+b[4],"city"])
		var at := Vector3(b[0],ground(b[0],b[2])+b[4]*.5-1,b[2])
		var basis := Basis(Vector3.UP,-b[6]).scaled_local(Vector3(b[3],b[4]+2,b[5]))
		boxes.append(Transform3D(basis,at))
	for box_data in buildings_for_city:
		var w:float=box_data[4]+box_data[5]
		for x in range(floori((box_data[0]-w)/64),floori((box_data[0]+w)/64)+1):
			for z in range(floori((box_data[1]-w)/64),floori((box_data[1]+w)/64)+1):
				var key:=Vector2i(x,z)
				if not blocks.has(key): blocks[key]=[]
				blocks[key].append(box_data)
	var block := BoxMesh.new()
	var walls := ShaderMaterial.new()
	walls.shader = preload("res://game/village.gdshader")
	block.material = walls
	batch(block,boxes)
