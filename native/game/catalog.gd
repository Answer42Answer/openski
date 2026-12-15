extends Node
# A catalog is the commit point. Only signed, complete snapshots are eligible.
const BASE = "res://content/"
const CACHE = "user://updates/"
const API = 1
const REQUIRED = ["heightmap.bin", "terrain_meta.json", "resort_data.json", "city_data.json",
	"terrain_splat.png", "outer_vista_dem.bin", "outer_vista_meta.json", "winter_cover.bin",
	"slopes.jpg", "ridge_mesh.bin", "surface.bin", "footprints.json"]
const OPTIONAL = ["valley_streets.json", "sources.json", "landmarks.glb", "views.json", "aprons.bin"]
const MODELS = ["athlete_ski", "athlete_snowboard", "npc_ski", "npc_snowboard", "pine_larch", "gondola_pro", "lift_pylon",
	"lift_terminal", "resort_chalet", "base_lodge", "summit_lodge", "chairlift_pro"]
var current: Dictionary
var bundled: Dictionary
var origin := ""
var status := ""
var busy := false
var pending := false
var downloaded := 0
var cache := CACHE
var key := CryptoKey.new()

func path_for(digest: String) -> String:
	var relative := "objects/" + digest + ".ski"
	if FileAccess.file_exists(BASE + relative):
		return BASE + relative
	return cache + relative

func bytes(name: String) -> PackedByteArray:
	if not current.files.has(name):
		return PackedByteArray()
	return FileAccess.get_file_as_bytes(path_for(current.files[name][0]))

func texture(id: String) -> ImageTexture:
	var im := Image.new()
	if im.load_jpg_from_buffer(bytes("textures/"+id+".jpg")) != OK:
		return null
	im.generate_mipmaps()
	return ImageTexture.create_from_image(im)

func data(name: String) -> Dictionary:
	return JSON.parse_string(bytes(name).get_string_from_utf8())

func signed(raw: PackedByteArray) -> Dictionary:
	if raw.is_empty() or raw.size() > 4194304:
		return {}
	var wrapper = JSON.parse_string(raw.get_string_from_utf8())
	if not wrapper is Dictionary or not wrapper.has_all(["data", "signature"]):
		return {}
	if not wrapper.data is String or not wrapper.signature is String:
		return {}
	var plain := Marshalls.base64_to_raw(wrapper.data)
	var hash := HashingContext.new()
	hash.start(HashingContext.HASH_SHA256)
	hash.update(plain)
	if not Crypto.new().verify(HashingContext.HASH_SHA256, hash.finish(), Marshalls.base64_to_raw(wrapper.signature), key):
		return {}
	var snapshot = JSON.parse_string(plain.get_string_from_utf8())
	if not snapshot is Dictionary or not snapshot.has_all(["schema","revision","minimum","files","resorts"]):
		return {}
	if snapshot.schema != 1 or snapshot.minimum > API or snapshot.revision < 1:
		return {}
	if snapshot.resorts.is_empty() or snapshot.resorts.size() > 1000:
		return {}
	var allowed := {"audio/alpine_groove.mp3":true}
	for part in ["china_relief_albedo.webp","china_relief_mask_2k.png","china_relief_meta.json"]:
		if not snapshot.files.has("atlas/"+part):
			return {}
		allowed["atlas/"+part] = true
	var valid_id := RegEx.create_from_string("^[a-z0-9_]{1,64}$")
	for site in snapshot.resorts:
		if not site.has_all(["id","shortName","province"]) or not valid_id.search(site.id):
			return {}
		for file in REQUIRED + OPTIONAL:
			var id: String = site.id + "/" + file
			if file in REQUIRED and not snapshot.files.has(id):
				return {}
			allowed[id] = true
	for texture in ["snow_01","snow_02","aerial_rocks_02","winter_light","shell_folds"]:
		var key_name: String = "textures/" + texture + ".jpg"
		if not snapshot.files.has(key_name):
			return {}
		allowed[key_name] = true
	for model in MODELS:
		var id: String = "models/" + model + ".glb"
		if not snapshot.files.has(id):
			return {}
		allowed[id] = true
	var hex := RegEx.create_from_string("^[0-9a-f]{64}$")
	for file in snapshot.files:
		var f = snapshot.files[file]
		if not allowed.has(file) or not f is Array or f.size() != 2 or not hex.search(f[0]):
			return {}
		if f[1] < 1 or f[1] > 33554432:
			return {}
	return snapshot

func has_object(f: Array) -> bool:
	var path := path_for(f[0])
	if path.begins_with(BASE):
		return true # read-only resources in the app bundle
	return FileAccess.file_exists(path) and FileAccess.get_sha256(path) == f[0]

func boot() -> bool:
	DirAccess.make_dir_recursive_absolute(cache+"objects")
	if key.load_from_string(FileAccess.get_file_as_string(BASE+"trust.ski"), true) != OK:
		return false
	bundled = signed(FileAccess.get_file_as_bytes(BASE+"catalog.ski"))
	if bundled.is_empty():
		return false
	origin = FileAccess.get_file_as_string(BASE+"origin.ski").strip_edges()
	activate()
	return true

func activate():
	current = bundled
	for file in DirAccess.get_files_at(cache):
		if not file.ends_with(".snapshot"):
			continue
		var candidate := signed(FileAccess.get_file_as_bytes(cache + file))
		if candidate.is_empty() or candidate.revision <= current.revision:
			continue
		if candidate.files.values().all(has_object):
			current = candidate
	status = "离线可用   /   R%d" % int(current.revision)
	pending = false

func download(url: String, max_size: int, dest: String = "") -> PackedByteArray:
	var http := HTTPRequest.new()
	add_child(http)
	http.timeout = 45
	http.accept_gzip = false
	http.max_redirects = 0
	http.body_size_limit = max_size
	http.download_file = dest
	if http.request(url) != OK:
		http.queue_free()
		return PackedByteArray()
	var result = await http.request_completed
	http.queue_free()
	if result[0] != HTTPRequest.RESULT_SUCCESS or result[1] != 200:
		return PackedByteArray()
	if dest != "":
		return PackedByteArray([1])
	return result[3]

func check():
	if busy or pending:
		return
	if not origin.begins_with("https://") and not (OS.is_debug_build() and origin.begins_with("http://127.0.0.1:")):
		status = "本地版本   /   R%d" % int(current.revision)
		return
	busy = true
	downloaded = 0
	status = "正在检查雪场更新"
	status = await fetch_revision()
	busy = false

func fetch_revision() -> String:
	var raw := await download(origin + "/catalog.ski", 4194304)
	if raw.is_empty():
		return "离线模式   /   继续使用当前版本"
	var next := signed(raw)
	if next.is_empty():
		return "签名或版本不匹配   /   已保留原版"
	if next.revision <= current.revision:
		return "雪场已是最新   /   R%d" % int(current.revision)
	var missing := {}
	var total := 0
	for f in next.files.values():
		if not has_object(f) and not missing.has(f[0]):
			missing[f[0]] = int(f[1])
			total += int(f[1])
	if total > 128*1024*1024:
		return "更新过大   /   暂缓下载"
	for digest in missing:
		status = "更新雪场   %d / %d" % [downloaded+1, missing.size()]
		var target := path_for(digest)
		var temp := target + ".part"
		var got := await download(origin + "/objects/" + digest + ".ski", missing[digest], temp)
		if got.is_empty() or FileAccess.get_sha256(temp) != digest:
			if FileAccess.file_exists(temp):
				DirAccess.remove_absolute(temp)
			return "更新未完成   /   保留当前雪场"
		if DirAccess.rename_absolute(temp, target) != OK:
			return "无法保存更新"
		downloaded += 1
	var path := cache + str(int(next.revision)) + ".snapshot"
	var out := FileAccess.open(path + ".part", FileAccess.WRITE)
	if out == null:
		return "无法保存更新"
	out.store_buffer(raw)
	out.close()
	if DirAccess.rename_absolute(path+".part", path) != OK:
		return "更新未完成"
	pending = true
	return "更新已就绪   /   返回选场后生效"
