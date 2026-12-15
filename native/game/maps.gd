extends Control
const FONT=preload("res://fonts/NotoSansSC.ttf")
const INK=Color("0c1a29")
const HOT=Color("fa5741")
const ICE=Color("adede9")
var sites:Array=[]
var trails:Array=[]
var lifts:Array=[]
var chosen:Dictionary
var atlas:Texture2D
var marker:=Vector2.INF
var origin:=Vector2.ZERO
var scale_m:=1.
var bounds:Dictionary
var targets:=[]
var pick:Callable
var show_site:bool
var place_name:=""

func national(store,id:String,callback:Callable):
	sites=store.current.resorts
	for s in sites:
		if s.id==id:
			chosen=s
	bounds=store.data("atlas/china_relief_meta.json")
	var land:=Image.new()
	var mask:=Image.new()
	land.load_webp_from_buffer(store.bytes("atlas/china_relief_albedo.webp"))
	mask.load_png_from_buffer(store.bytes("atlas/china_relief_mask_2k.png"))
	mask.convert(Image.FORMAT_L8)
	land.convert(Image.FORMAT_RGBA8)
	land.resize(1024,768,Image.INTERPOLATE_BILINEAR)
	mask.resize(1024,768,Image.INTERPOLATE_BILINEAR)
	var rgba:=land.get_data()
	var alpha:=mask.get_data()
	for i in alpha.size():
		rgba[i*4+3]=alpha[i]
	var out:=Image.create_from_data(1024,768,false,Image.FORMAT_RGBA8,rgba)
	out.generate_mipmaps()
	atlas=ImageTexture.create_from_image(out)
	pick=callback

func resort(site:Dictionary,all:Array,lines:Array,id:String,callback:Callable):
	show_site=true
	trails=all
	lifts=lines
	chosen=trails[0]
	place_name=site.shortName
	for t in trails:
		if str(t.id)==id:
			chosen=t
	pick=callback

func point(p:Array) -> Vector2:
	return origin+Vector2(p[0],p[2])*scale_m

func pin(p:Vector2,caption:String):
	draw_circle(p,9.,Color.WHITE,true,-1,true)
	draw_circle(p,6.,HOT,true,-1,true)
	var w:=FONT.get_string_size(caption,HORIZONTAL_ALIGNMENT_LEFT,-1,21).x+26
	var pos:=Vector2(clampf(p.x-w*.5,3.,size.x-w-3.),p.y-62 if p.y>69 else p.y+16)
	draw_rect(Rect2(pos,Vector2(w,38)),INK)
	draw_string(FONT,pos+Vector2(13,27),caption,HORIZONTAL_ALIGNMENT_LEFT,-1,21,Color.WHITE)

func _draw():
	targets.clear()
	draw_rect(Rect2(Vector2.ZERO,size),Color("101f30"))
	if not show_site:
		var extent:=Vector2(size.x,size.x*.75)
		if extent.y>size.y:
			extent=Vector2(size.y/.75,size.y)
		var corner:=(size-extent)*.5
		draw_texture_rect(atlas,Rect2(corner,extent),false,Color(.83,.92,1.))
		var highlighted:=Vector2.ZERO
		for site in sites:
			var p:=corner+extent*Vector2((site.lon-bounds.lonMin)/(bounds.lonMax-bounds.lonMin),(bounds.latMax-site.lat)/(bounds.latMax-bounds.latMin))
			targets.append([p,p,site])
			draw_circle(p,7.,INK,true,-1,true)
			draw_circle(p,4.7,Color.WHITE,true,-1,true)
			if site.id==chosen.id:
				highlighted=p
		pin(highlighted,chosen.shortName)
		return
	var lo:=Vector2.INF
	var hi:=-Vector2.INF
	for trail in trails:
		for p in trail.points:
			lo=lo.min(Vector2(p[0],p[2]))
			hi=hi.max(Vector2(p[0],p[2]))
	scale_m=minf((size.x-85)/maxf(1,hi.x-lo.x),(size.y-96)/maxf(1,hi.y-lo.y))
	origin=size*.5-(lo+hi)*scale_m*.5
	for line in lifts:
		for i in range(1,line.pylons.size()):
			draw_dashed_line(point(line.pylons[i-1]),point(line.pylons[i]),Color("dce2e67a"),1.7,5.)
	for trail in trails+[chosen]:
		var path:=PackedVector2Array()
		for p in trail.points:
			var xy:=point(p)
			if not path.is_empty():
				targets.append([path[-1],xy,trail])
			path.append(xy)
		var col:Color={"beginner":Color("5ad3b1"),"intermediate":Color("578fda")}.get(trail.difficulty,Color("879bad"))
		if path.size()>1:
			draw_polyline(path,HOT if trail==chosen else col,5. if trail==chosen else 2.2,true)
	pin(point(chosen.points[0]),chosen.name)
	draw_circle(point(chosen.points[-1]),6.,ICE)
	if marker.is_finite():
		var p:=origin+marker*scale_m
		draw_circle(p,11.,Color.WHITE)
		draw_circle(p,8.,Color("1584fc"))
	draw_string(FONT,Vector2(14,29),place_name+"   /   北 ↑",HORIZONTAL_ALIGNMENT_LEFT,-1,19,ICE)

func _gui_input(e):
	if not e is InputEventMouseButton or not e.pressed or e.button_index!=MOUSE_BUTTON_LEFT:
		return
	var best:=27.
	var hit:Dictionary={}
	var location:=Vector2.ZERO
	for t in targets:
		var p:Vector2=t[0] if t[0]==t[1] else Geometry2D.get_closest_point_to_segment(e.position,t[0],t[1])
		var d:=p.distance_to(e.position)
		if d<best:
			best=d
			hit=t[2]
			location=p
	if not hit.is_empty():
		pick.call(hit,(location-origin)/scale_m)
		accept_event()
