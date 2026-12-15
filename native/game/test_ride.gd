extends SceneTree

func _initialize():
	call_deferred("run")

func touch(game, id: int, x: float, y: float, on: bool):
	var e := InputEventScreenTouch.new()
	e.position = Vector2(x,y)
	e.index = id
	e.pressed = on
	game._input(e)

func run():
	var game = preload("res://game/Main.tscn").instantiate()
	root.add_child(game)
	while game.mode=="loading":
		await process_frame
	assert(game.mode=="lobby" and game.run.name=="金光大道")
	assert(game.rider.get_blend_shape_count()==5)
	assert(game.mountain.views.size()==3 and game.mountain.district!=null)
	game.show_landmark(0)
	assert(game.mode=="landmark" and game.camera.position.is_finite())
	game.lobby()
	assert(game.rider.visible and game.font.has_char("雪".unicode_at(0)))
	game.toggle_board()
	assert(game.board)
	game.toggle_music()
	assert(game.music.stream != null)
	game.toggle_music()
	game.start()
	var size := root.get_visible_rect().size
	game.set_physics_process(false)
	assert(game.rider.get_blend_shape_count()==5)
	for i in 3:
		game.cycle_camera()
		assert(game.camera.position.is_finite())
	assert(game.angle==0)
	var stick:=Vector2(205,size.y-154)
	var jump:=Vector2(size.x-163,size.y-124)
	var initial:Vector3=game.skier.direction
	touch(game,0,stick.x-52,stick.y-52,true)
	touch(game,1,jump.x,jump.y,true)
	for i in 38:
		game._physics_process(1./60)
		# The Web turn rate is in radians per second, not per tick.
		assert(initial.angle_to(game.skier.direction)<=1.28*1.08*(i+1)/60.+.0001)
		var torso:Vector3=game.rider.position+game.rider.basis.y*.84
		assert(not game.camera.is_position_behind(torso))
		assert(root.get_visible_rect().has_point(game.camera.unproject_position(torso)))
	assert(initial.angle_to(game.skier.direction)>.05)
	assert(game.pad.axis().x<-.58 and game.pad.axis().y>.58 and game.edge<0 and game.tilt>.9)
	assert(game.jump_height==0. and game.charge==1.)
	assert(game.rider.get_blend_shape_value(1)>.49)
	assert(absf(game.skier.feet.y-game.mountain.ground(game.skier.feet.x,game.skier.feet.z))<.001)
	touch(game,1,jump.x,jump.y,false)
	game._physics_process(.04)
	assert(game.jump_height>0 and game.pad.held("stick"))
	touch(game,0,stick.x,stick.y,false)
	assert(game.pad.axis()==Vector2.ZERO)
	game.pause_ride()
	assert(game.mode=="paused" and game.charge==0.)
	game.ride_ui()
	touch(game,1,stick.x,stick.y+78,true)
	for i in 160:
		game._physics_process(1./60)
	assert(game.speed<1 and game.jump_height==0)
	game.ride_map()
	assert(game.mode=="map")
	game.ride_ui()
	game.pause_ride()
	game.start()
	game.auto = true
	for i in 30000:
		game._physics_process(1./60)
		if game.mode=="result":
			break
	assert(game.mode=="result")
	print("PASS steering, throttle, brake, hop, pause, finish, audio ",game.time)
	game.lobby()
	game.picker()
	game.site_id = "jl_songhuahu"
	await game.load_run()
	assert(game.mode=="lobby" and game.run.name=="A1")
	print("PASS change resort ",game.site_id)
	quit()
