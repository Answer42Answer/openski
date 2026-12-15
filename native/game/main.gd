extends Node3D

const Catalog = preload("res://game/catalog.gd")
const Mountain = preload("res://game/mountain.gd")
const INK = Color("112b40ed")
const CYAN = Color("91e6e1")
const MILK = Color("f2f8ff")
const RED = Color("ec512c")
const LEVEL = {"beginner":"初级","intermediate":"中级","advanced":"高级","expert":"专家"}
var store := Catalog.new()
var camera := Camera3D.new()
var mountain: Mountain
var rider := MeshInstance3D.new()
var ui := CanvasLayer.new()
var hud := Control.new()
var font:Font=preload("res://fonts/NotoSansSC.ttf")
var info: Label
var speed_label: Label
var remaining: Label
var gauge: ProgressBar
var site_id := "jiangjunshan"
var trail_id := ""
var resort: Dictionary
var run: Dictionary
var runs: Array
var board := false
var mode := "loading"
var distance := 0.
var speed := 0.
var side := 0.
var edge := 0.
var time := 0.
var jump_height := 0.
var jump_speed := 0.
const Pad=preload("res://game/pad.gd")
var pad:Pad
var skier:=preload("res://game/skier.gd").new()
var charge:=0.
var keyboard_jump:=false
var mobile:=OS.has_feature("ios") or DisplayServer.is_touchscreen_available() or "--visual-test" in OS.get_cmdline_user_args()
var tilt := 0.
var auto := false
var angle := 0
var music := AudioStreamPlayer.new()
var sound_on := false
var powder := CPUParticles3D.new()
var tracks := MultiMesh.new()
var last_pair := PackedVector3Array()
var cursor := 0
var last_step := 0.
var updating_view := false
const Maps=preload("res://game/maps.gd")
var from_ride:=false
var drop_at:=Vector2.INF

func _ready():
	add_child(store)
	add_child(ui)
	ui.add_child(hud)
	hud.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if not store.boot():
		label(hud,"资源签名检查失败",26)
		return
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--site="):
			site_id = a.trim_prefix("--site=")
		if a == "--auto":
			auto = true
		if a == "--board":
			board = true
	sky()
	add_child(camera)
	camera.fov = 63
	camera.near = .13
	camera.far = 36000.
	add_child(rider)
	init_effects()
	await load_run()
	if store.origin != "":
		store.check()
	if auto:
		start()
	if OS.get_environment("OPENSKI_VERIFY")=="ui-v2":
		await verify_device()
	elif OS.is_debug_build() and "--visual-test" in OS.get_cmdline_user_args():
		await visual_test()

# Opt-in Xcode developer launch only. Export this game's own framebuffer,
# never the device screen or other apps. Return to the lobby after the check.
func capture_view(stage:String):
	await get_tree().process_frame
	await get_tree().process_frame
	await RenderingServer.frame_post_draw
	var folder:=OS.get_environment("HOME")+"/Documents/OpenSkiQA" if OS.has_feature("ios") else "user://OpenSkiQA"
	DirAccess.make_dir_recursive_absolute(folder)
	var frame:=get_viewport().get_texture().get_image()
	if frame.get_width()>1700:
		frame.resize(1700,roundi(1700.*frame.get_height()/frame.get_width()),Image.INTERPOLATE_BILINEAR)
	frame.save_jpg(folder+"/"+stage+".jpg",.94)

func verify_device():
	await capture_view("lobby")
	picker()
	await capture_view("atlas")
	browse(site_id)
	await capture_view("routes")
	start()
	distance=mountain.length*.28
	skier.reset(mountain,distance)
	position_camera(0.,true)
	await get_tree().process_frame
	for action in ["stick","jump"]:
		var e:=InputEventScreenTouch.new()
		e.index=0 if action=="stick" else 1
		e.pressed=true
		e.position=pad.center(action)+(Vector2(-42,-58) if action=="stick" else Vector2.ZERO)
		_input(e)
	await get_tree().create_timer(.42).timeout
	await capture_view("touch")
	for i in 2:
		var e:=InputEventScreenTouch.new()
		e.index=i
		e.pressed=false
		_input(e)
	await get_tree().create_timer(.26).timeout
	await capture_view("jump")
	await get_tree().create_timer(.56).timeout
	lobby()

func visual_test():
	var stages := ["home","carve","profile","front","select","map"]
	for v in mountain.views:
		stages.append(v[0])
	for stage in stages:
		if stages.find(stage)>=6:
			show_landmark(stages.find(stage)-6)
			await get_tree().process_frame
		if stage=="carve":
			auto = true
			start()
			distance = mountain.length*.28
			skier.reset(mountain,distance)
			position_camera(0.,true)
			await get_tree().create_timer(1.5).timeout
		if stage in ["profile","front"]:
			mode = "photo"
			powder.emitting = false
			reset_ui()
			edge = -.71 if stage=="profile" else 0.
			tilt = .4 if stage=="profile" else 1.
			position_camera(0.,true)
			var target := rider.position+Vector3.UP*.83
			camera.position = target+rider.basis*(Vector3(2.7,.1,-1.4) if stage=="profile" else Vector3(.15,.35,-2.7))
			camera.look_at(target)
			camera.fov = 42.
		if stage=="select":
			picker()
		if stage=="map":
			browse(site_id)
		await get_tree().process_frame
		await RenderingServer.frame_post_draw
		var file := ProjectSettings.globalize_path("res://../native-build/"+site_id+"-"+stage+".jpg")
		get_viewport().get_texture().get_image().save_jpg(file,.94)
	get_tree().quit()

func sky():
	var env := Environment.new()
	var mat := ShaderMaterial.new()
	mat.shader = preload("res://game/sky.gdshader")
	mat.set_shader_parameter("winter",store.texture("winter_light"))
	env.background_mode = Environment.BG_SKY
	env.sky = Sky.new()
	env.sky.sky_material = mat
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("a5c4f9")
	env.ambient_light_energy = .48
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_white = 3.9
	env.fog_enabled = true
	env.fog_light_color = Color("bad4f0")
	env.fog_density = .000073
	env.fog_sky_affect = .02
	env.fog_aerial_perspective = .32
	var world := WorldEnvironment.new()
	world.environment = env
	add_child(world)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-31,-48,0)
	sun.light_color = Color("fff2db")
	sun.light_energy = 1.89
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 122.
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.shadow_bias = .028
	sun.shadow_normal_bias = .64
	add_child(sun)

func site_by_id(id: String) -> Dictionary:
	for r in store.current.resorts:
		if r.id == id:
			return r
	return store.current.resorts[0]

func site_runs(id: String) -> Array:
	var all: Array = store.data(id+"/resort_data.json").trails
	all.sort_custom(func(a,b): return rank(a)>rank(b))
	return all

func rank(t) -> float:
	if t.name == "金光大道":
		return 1000000.
	return t.length + (100000 if t.get("featured",false) else 0)

func load_run():
	mode = "loading"
	reset_ui()
	resort = site_by_id(site_id)
	site_id = resort.id
	runs = site_runs(site_id)
	run = runs[0]
	for r in runs:
		if str(r.id)==trail_id:
			run = r
	trail_id = str(run.id)
	var wait := panel(.5,.5,Vector2(-180,-48),Vector2(360,96))
	label(wait,"正在铺设雪道  ·  "+resort.shortName,24)
	await get_tree().process_frame
	await get_tree().process_frame
	if mountain:
		mountain.free()
	mountain = Mountain.new()
	add_child(mountain)
	mountain.select(store,site_id,run)
	gear()
	if sound_on:
		play_music()
	lobby()
	if drop_at.is_finite():
		start()
		distance=mountain.route.get_closest_offset(Vector3(drop_at.x,mountain.ground(drop_at.x,drop_at.y),drop_at.y))
		skier.reset(mountain,distance)
		drop_at=Vector2.INF
		position_camera(0.,true)
	print("OpenSki ready: ",site_id," / ",run.name," ",roundi(mountain.length),"m R",int(store.current.revision))

func gear():
	rider.mesh = mountain.model("athlete_snowboard" if board else "athlete_ski")
	assert(rider.get_blend_shape_count()==5)
	var coat := ShaderMaterial.new()
	coat.shader = preload("res://game/rider.gdshader")
	coat.set_shader_parameter("cloth",store.texture("shell_folds"))
	rider.material_override = coat

func reset_ride():
	distance = minf(mountain.length*.08,12)
	side = 0
	speed = 0
	time = 0
	edge = 0
	tilt = 0
	jump_height = 0
	jump_speed = 0
	skier.reset(mountain,distance)
	position_camera(1.,true)
	tracks.visible_instance_count = 0
	last_pair.clear()
	cursor = 0
	last_step = distance
	powder.emitting = false

func start():
	reset_ride()
	speed = 5.2
	ride_ui()
	position_camera(0.,true)

func hop():
	if mode=="ride" and jump_height<=0 and charge>.02:
		jump_speed=2.75+charge*1.45
	charge=0.

func _physics_process(dt):
	if mode!="ride":
		return
	time += dt
	var steer := float(Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT)) - float(Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT))
	var gas := float(Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP)) - float(Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN))
	var stick:=pad.axis()
	steer=clampf(steer+stick.x,-1,1)
	gas=clampf(gas+stick.y,-1,1)
	var trick:=pad.held("trick") or Input.is_key_pressed(KEY_Q)
	var flip:=float(pad.held("back") or Input.is_key_pressed(KEY_X))-float(pad.held("front") or Input.is_key_pressed(KEY_Z))
	if keyboard_jump or pad.held("jump"):
		if jump_height<=0:
			charge=minf(1.,charge+dt*1.95)
	if absf(steer)>.05 or gas<-.25 or trick or charge>0:
		auto=false
	if auto:
		steer=cos(time*1.6)*.6
		gas=.6
	skier.move_player(self,dt,steer,gas,trick,flip)
	pad.update_state(charge,jump_height>0.)
	position_camera(dt,false)
	leave_tracks()
	speed_label.text = "%02d" % roundi(speed*3.6)
	remaining.text = "%d m   /   海拔 %d m" % [ceili(mountain.length-distance),roundi(rider.position.y+mountain.meta.baseElev)]
	gauge.value = distance/mountain.length
	if distance>=mountain.length-.5 and (auto or absf(side)<mountain.width):
		result()

func position_camera(dt: float,snap: bool):
	var facing:=skier.pose()
	var t:=-facing.z
	var right:=facing.x
	var up:=facing.y
	var feet:=skier.feet
	var lift:=0.
	for dz in [-.74,0.,.74]:
		for dx in [-.2,.2]:
			var v:Vector3=feet+t*dz+right*dx
			lift=maxf(lift,mountain.ground(v.x,v.z)-v.y)
	var rotate:=skier.trick_rotation()
	var pivot:=Vector3.UP*.83
	rider.position=feet+up*(.005+lift+jump_height)+facing*(pivot-rotate*pivot)
	rider.basis=facing*rotate
	var air := smoothstep(0.,.35,jump_height)
	var ground := 1.-air
	var turn := edge*ground
	var fold := tilt*(1.-absf(edge))*ground
	var weights := [maxf(turn,0.),maxf(-turn,0.),maxf(fold,0.)+air*skier.grab*.63,maxf(-fold,0.),air*(1.-skier.grab*.63)]
	for i in 5:
		rider.set_blend_shape_value(i,weights[i])
	var heading := t
	var offset := right*(-1.7 if mode in ["loading","lobby"] else 0.)
	var eye := feet - heading*(3.55+speed*.054) + Vector3.UP*(1.62+jump_height*.23) + offset
	var aim := feet + heading*4.2 + Vector3.UP*(.9+jump_height*.36)
	if angle and mode=="ride":
		aim = rider.position+up*.84
		if angle==1:
			var sign_x := -1. if side>0. else 1.
			if not snap:
				sign_x = signf((camera.position-aim).dot(right))
			var reach := 3.38
			eye = aim+right*(reach*sign_x)-t*sqrt(maxf(1.,12.5-reach*reach))+up*.12
		else:
			eye = aim+t*3.65+up*.4
	eye.y=maxf(eye.y,mountain.ground(eye.x,eye.z)+.64)
	for i in range(1,11):
		var sample:=rider.position.lerp(eye,i*.1)
		if mountain.in_building(sample,.32) or mountain.blocked(sample):
			eye=(rider.position+up*1.32).lerp(eye,maxf(.12,(i-1)*.1))
			break
	var next := Transform3D(Basis.looking_at(aim-eye),eye)
	if snap:
		camera.transform = next
	else:
		camera.position = camera.position.lerp(eye,1-exp(-dt*13.))
		camera.basis = camera.basis.slerp(next.basis,1-exp(-dt*8.))
	camera.position.y=maxf(camera.position.y,mountain.ground(camera.position.x,camera.position.z)+.54)
	camera.fov = 43. if angle and mode=="ride" else 56.+minf(speed*.51,13.)
	if mode=="ride":
		# Keep the body in the safe part of the frame on steep terrain,
		# especially if a wall forces the chase camera closer.
		var torso:=rider.position+rider.basis.y*.84
		var rel:=camera.to_local(torso)
		var extent:float=-rel.z*tan(deg_to_rad(camera.fov*.5))
		if rel.z>=-.35 or absf(rel.x)>extent*.68 or absf(rel.y)>extent*.46:
			if camera.position.distance_to(torso)<1.2:
				camera.position=torso+up*1.75-t*.35
			camera.look_at(torso)

func cycle_camera():
	angle = (angle+1)%3
	position_camera(0.,true)

func _process(_dt):
	if is_instance_valid(info) and info.is_inside_tree():
		info.text = store.status
	if store.pending and mode=="lobby" and not updating_view:
		updating_view = true
		store.activate()
		await load_run()
		updating_view = false

func _unhandled_key_input(e):
	if not e is InputEventKey or e.echo:
		return
	if not e.pressed:
		if e.keycode==KEY_SPACE and keyboard_jump:
			keyboard_jump=false
			hop()
		return
	if e.keycode==KEY_C and mode=="ride":
		cycle_camera()
	if e.keycode==KEY_SPACE:
		if mode=="ride":
			keyboard_jump=true
		elif mode=="lobby" or mode=="result":
			start()
	elif e.keycode==KEY_ESCAPE or e.keycode==KEY_P:
		if mode=="ride":
			pause_ride()
		elif mode=="paused":
			ride_ui()
		elif mode=="map":
			if from_ride: ride_ui()
			else: picker()
		elif mode in ["select","result","landmark"]:
			lobby()

func _notification(what):
	if what==NOTIFICATION_APPLICATION_PAUSED and mode=="ride":
		pause_ride()

func _input(event):
	if mode!="ride":
		return
	if event is InputEventScreenTouch or event is InputEventScreenDrag:
		var action:=pad.handle(event)
		if action=="jump":
			hop()
		elif action=="cancel" and not pad.held("jump"):
			charge=0.

func reset_ui():
	charge=0.
	keyboard_jump=false
	for c in hud.get_children():
		hud.remove_child(c)
		c.queue_free()

func skin(fill: Color, radius:=17) -> StyleBoxFlat:
	var style := StyleBoxFlat.new()
	style.bg_color = fill
	style.set_corner_radius_all(radius)
	style.content_margin_left = 17
	style.content_margin_right = 17
	style.content_margin_top = 10
	style.content_margin_bottom = 10
	return style

func place(c: Control, ax: float, ay: float, delta: Vector2, size: Vector2):
	hud.add_child(c)
	c.set_anchor(SIDE_LEFT,ax)
	c.set_anchor(SIDE_RIGHT,ax)
	c.set_anchor(SIDE_TOP,ay)
	c.set_anchor(SIDE_BOTTOM,ay)
	c.offset_left = delta.x
	c.offset_right = delta.x + size.x
	c.offset_top = delta.y
	c.offset_bottom = delta.y + size.y

func panel(ax: float,ay: float,delta: Vector2,size: Vector2,fill:=INK) -> VBoxContainer:
	var shell := PanelContainer.new()
	shell.add_theme_stylebox_override("panel",skin(fill,22))
	place(shell,ax,ay,delta,size)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation",10)
	shell.add_child(col)
	return col

func label(parent: Control,txt: String,sz: int,color:=MILK) -> Label:
	var l := Label.new()
	l.text = txt
	l.add_theme_font_override("font",font)
	l.add_theme_font_size_override("font_size",sz)
	l.add_theme_color_override("font_color",color)
	parent.add_child(l)
	return l

func button(parent: Control,txt: String,action: Callable,primary:=false,sz:=22) -> Button:
	var b := Button.new()
	b.text = txt
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size.y = 59
	b.add_theme_font_override("font",font)
	b.add_theme_font_size_override("font_size",sz)
	b.add_theme_stylebox_override("normal",skin(RED if primary else Color("244762"),13))
	b.add_theme_stylebox_override("hover",skin(Color("ef6d47") if primary else Color("325976"),13))
	b.add_theme_stylebox_override("pressed",skin(Color("008f91"),13))
	b.add_theme_color_override("font_color",Color.WHITE)
	b.pressed.connect(action)
	parent.add_child(b)
	return b

func show_landmark(index:int):
	mode = "landmark"
	reset_ui()
	rider.visible = false
	tracks.visible_instance_count = 0
	powder.emitting = false
	index = wrapi(index,0,mountain.views.size())
	var view: Array = mountain.views[index]
	var target := mountain.plaza_view(index)
	var offset := Vector3(view[5],view[6],view[7])
	camera.position = target+offset
	camera.look_at(target)
	camera.fov = 49.
	var nav := panel(.5,1,Vector2(-322,-115),Vector2(644,87))
	var row := HBoxContainer.new()
	nav.add_child(row)
	row.add_theme_constant_override("separation",10)
	button(row," ‹ ",show_landmark.bind(index-1))
	var title := label(row,view[1],22)
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	button(row," › ",show_landmark.bind(index+1))
	button(row,"返回雪道",lobby,true,20)

func lobby():
	rider.visible = true
	mode = "lobby"
	reset_ui()
	reset_ride()
	var col := panel(0,.5,Vector2(89,-202),Vector2(388,404))
	var brand := HBoxContainer.new()
	col.add_child(brand)
	label(brand,"▲   OPEN SKI",20,CYAN).size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var audio := button(brand,"♪   开" if sound_on else "♪   关",toggle_music,false,18)
	audio.custom_minimum_size.y = 42
	label(col,resort.shortName,44)
	var route_name := label(col,run.name,28)
	route_name.clip_text = true
	label(col,"%s   ·   %d m   /   落差 %d m" % [LEVEL.get(run.difficulty,"雪道"),int(run.length),int(run.verticalDrop)],20)
	button(col,"开始滑降    →",start,true,25)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation",9)
	col.add_child(row)
	var choose := button(row,"雪场与雪道",picker,false,21)
	choose.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var toggle := button(row,"单板  ⇄" if board else "双板  ⇄",toggle_board,false,21)
	toggle.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	if store.origin != "":
		button(col,"检查资源更新",store.check,false,18)
	info = label(col,store.status,17,CYAN)
	var metrics := panel(1,0,Vector2(-345,34),Vector2(254,56))
	label(metrics,"%d 座雪场   /   %d 条本场雪道" % [store.current.resorts.size(),runs.size()],17)
	if not mountain.views.is_empty():
		var tour := panel(1,0,Vector2(-345,102),Vector2(254,82))
		button(tour,"雪场地标    →",show_landmark.bind(0),false,20)
	if not mobile:
		var keys := panel(.5,1,Vector2(-274,-83),Vector2(548,50))
		label(keys,"A D 转向      W 加速      S 制动      空格 起跳      P 暂停",18)

func toggle_music():
	sound_on = not sound_on
	if sound_on:
		play_music()
	else:
		music.stop()
	lobby()

func play_music():
	var clip := AudioStreamMP3.new()
	clip.data = store.bytes("audio/alpine_groove.mp3")
	if not clip.data.is_empty():
		clip.loop = true
		music.stream = clip
		music.volume_db = -16
		music.play()

func toggle_board():
	board = not board
	gear()
	lobby()

func picker():
	from_ride=false
	mode="select"
	reset_ui()
	var col:=panel(.5,.5,Vector2(-548,-298),Vector2(666,596))
	var header:=HBoxContainer.new()
	col.add_child(header)
	button(header,"返回",lobby,false,20)
	label(header,"   全国雪场 · %d 座"%store.current.resorts.size(),24,CYAN)
	var map:=Maps.new()
	map.size_flags_vertical=Control.SIZE_EXPAND_FILL
	col.add_child(map)
	map.national(store,site_id,func(s,_p): browse(s.id))
	var right:=panel(.5,.5,Vector2(134,-298),Vector2(414,596))
	label(right,"选择雪场",26,CYAN)
	var list:=scroll_column(right)
	for s in store.current.resorts:
		var title:String=s.shortName+"   /   "+s.province.trim_suffix("省").replace("维吾尔自治区","")
		var b:=button(list,title,browse.bind(s.id),s.id==site_id,21)
		b.clip_text=true
		b.alignment=HORIZONTAL_ALIGNMENT_LEFT

func ride_map():
	from_ride=true
	auto=false
	powder.emitting=false
	browse(site_id)

func browse(id:String):
	mode="map"
	reset_ui()
	var col:=panel(.5,.5,Vector2(-548,-298),Vector2(666,596))
	var head:=HBoxContainer.new()
	col.add_child(head)
	if from_ride:
		button(head,"继续滑行",ride_ui,false,20)
	else:
		button(head,"全国雪场",picker,false,20)
	label(head,"   点雪道空降 · 虚线为索道",20,CYAN)
	var site:=site_by_id(id)
	var list:=site_runs(id)
	var map:=Maps.new()
	map.size_flags_vertical=Control.SIZE_EXPAND_FILL
	col.add_child(map)
	if from_ride:
		map.marker=Vector2(skier.feet.x,skier.feet.z)
	map.resort(site,list,store.data(id+"/resort_data.json").lifts,trail_id if id==site_id else "",func(t,p):
		drop_at=p
		choose_run(id,str(t.id)))
	var right:=panel(.5,.5,Vector2(134,-298),Vector2(414,596))
	label(right,site.shortName+"  /  %d 条雪道"%list.size(),25,CYAN)
	var stack:=scroll_column(right)
	for r in list:
		var text:="%s    %s   ·   %d m"%[LEVEL.get(r.difficulty,"雪道"),r.name,int(r.length)]
		var item:=button(stack,text,choose_run.bind(id,str(r.id)),str(r.id)==str(map.chosen.id),19)
		item.alignment=HORIZONTAL_ALIGNMENT_LEFT
		item.clip_text=true

func scroll_column(parent: Control) -> VBoxContainer:
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	parent.add_child(scroll)
	var stack := VBoxContainer.new()
	stack.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	stack.add_theme_constant_override("separation",5)
	scroll.add_child(stack)
	return stack

func choose_run(id: String, tid: String):
	from_ride=false
	auto=false
	site_id = id
	trail_id = tid
	load_run()

func ride_ui():
	mode = "ride"
	reset_ui()
	var col := panel(0,0,Vector2(91,34),Vector2(236,140))
	var stat := HBoxContainer.new()
	col.add_child(stat)
	speed_label = label(stat,"%02d"%roundi(speed*3.6),52)
	label(stat,"   km/h",20,CYAN)
	remaining = label(col,"",18,MILK)
	gauge = ProgressBar.new()
	gauge.max_value = 1
	gauge.step = .0001
	gauge.show_percentage = false
	gauge.custom_minimum_size.y = 6
	for part in ["fill","background"]:
		var style := StyleBoxFlat.new()
		style.bg_color = RED if part=="fill" else Color("334d65")
		style.set_corner_radius_all(3)
		gauge.add_theme_stylebox_override(part,style)
	col.add_child(gauge)
	var actions := panel(1,0,Vector2(-435,32),Vector2(346,78))
	var buttons := HBoxContainer.new()
	actions.add_child(buttons)
	button(buttons,"地图",ride_map,false,20)
	button(buttons,"视角",cycle_camera,false,20)
	button(buttons,"Ⅱ  暂停",pause_ride).size_flags_horizontal = Control.SIZE_EXPAND_FILL
	pad=Pad.new()
	hud.add_child(pad)
	pad.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	pad.mouse_filter=Control.MOUSE_FILTER_IGNORE
	pad.font=font
	pad.visible=mobile

func pause_ride():
	powder.emitting = false
	mode = "paused"
	reset_ui()
	var col := panel(.5,.5,Vector2(-184,-165),Vector2(368,330))
	label(col,"滑行暂停",30,CYAN)
	button(col,"继续滑行",ride_ui,true)
	button(col,"重新出发",start)
	button(col,"返回雪场",lobby)

func result():
	powder.emitting = false
	mode = "result"
	reset_ui()
	var end := panel(.5,.5,Vector2(-198,-165),Vector2(396,330))
	label(end,"FINISH   /   已抵达终点",25,CYAN)
	label(end,"%d m   ·   %.1f s"%[int(distance),time],36)
	button(end,"再滑一次",start,true)
	button(end,"返回雪场",lobby)

func init_effects():
	add_child(music)
	var line := BoxMesh.new()
	var ink := StandardMaterial3D.new()
	ink.albedo_color = Color("c0d2e7")
	line.material = ink
	tracks.transform_format = MultiMesh.TRANSFORM_3D
	tracks.mesh = line
	tracks.instance_count = 160
	tracks.visible_instance_count = 0
	var marks := MultiMeshInstance3D.new()
	marks.multimesh = tracks
	marks.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(marks)
	powder.emitting = false
	powder.amount = 155
	powder.lifetime = .48
	powder.spread = 36.
	powder.gravity = Vector3.DOWN*5.
	powder.scale_amount_min = .012
	powder.scale_amount_max = .061
	powder.initial_velocity_min = 1.
	powder.initial_velocity_max = 3.6
	powder.local_coords = false
	var flake := QuadMesh.new()
	flake.size = Vector2(4.3,4.3)
	var mat := ShaderMaterial.new()
	mat.shader = preload("res://game/mist.gdshader")
	flake.material = mat
	powder.mesh = flake
	powder.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(powder)

func leave_tracks():
	var facing:=skier.pose()
	var t:=-facing.z
	var right:=facing.x
	var up:=facing.y
	var p:=skier.feet+up*.012
	powder.position = p-t*.47
	powder.direction = (up - right*edge*.75-t*.34).normalized()
	powder.emitting = jump_height<.05 and speed>2 and (absf(edge)>.24 or tilt<-.3)
	if jump_height>.08:
		last_pair.clear()
		return
	if last_pair.size() and p.distance_to(last_pair[0])<.52:
		return
	last_step = distance
	var pair := PackedVector3Array([p]) if board else PackedVector3Array([p-right*.18,p+right*.18])
	if last_pair.size()==pair.size():
		for i in pair.size():
			var delta := pair[i]-last_pair[i]
			if delta.length_squared()<.001:
				continue
			var basis := Basis.looking_at(delta,up).scaled_local(Vector3(.21 if board else .08,.014,delta.length()+.05))
			tracks.set_instance_transform(cursor,Transform3D(basis,(pair[i]+last_pair[i])*.5))
			cursor = (cursor+1)%tracks.instance_count
			tracks.visible_instance_count = mini(tracks.visible_instance_count+1,tracks.instance_count)
	last_pair = pair
