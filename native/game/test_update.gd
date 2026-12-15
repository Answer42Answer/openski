extends SceneTree
func _initialize():
	call_deferred("test")

func test():
	var args := OS.get_cmdline_user_args()
	var store = load("res://game/catalog.gd").new()
	root.add_child(store)
	store.cache = args[0]
	assert(store.boot())
	store.origin = args[1]
	var envelope = JSON.parse_string(FileAccess.get_file_as_string("res://content/catalog.ski"))
	envelope.data = Marshalls.utf8_to_base64("{}")
	assert(store.signed(JSON.stringify(envelope).to_utf8_buffer()).is_empty())
	match args[2]:
		"corrupt":
			await store.check()
			assert(not store.pending and store.current.revision==1)
		"update":
			await store.check()
			print(store.status)
			assert(store.pending and store.downloaded==1 and store.current.revision==1)
			store.activate()
			assert(store.current.revision==2)
			assert(store.data("jiangjunshan/resort_data.json").trails[0].name.contains("本地联调"))
		"offline":
			assert(store.current.revision==2)
		"rollback":
			assert(store.current.revision==1)
	print("PASS ",args[2], " active R",int(store.current.revision))
	quit()
