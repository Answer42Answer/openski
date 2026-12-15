extends SceneTree
const Catalog = preload("res://game/catalog.gd")
const Mountain = preload("res://game/mountain.gd")

func _initialize():
	call_deferred("test")

func test():
	var store := Catalog.new()
	root.add_child(store)
	assert(store.boot())
	var runs := 0
	var lifts := 0
	var samples:=0
	for site in store.current.resorts:
		var info := store.data(site.id+"/resort_data.json")
		var m := Mountain.new()
		root.add_child(m)
		for run in info.trails:
			assert(run.points.size()>1)
			runs+=1
		lifts+=info.lifts.size()
		var course = info.trails[0]
		for run in info.trails:
			if run.get("featured",false): course=run
			if run.name=="金光大道":
				course=run
				break
		m.select(store,site.id,course)
		assert(m.length>1)
		# All mapped runs, including forks. Use the rendered control points and
		# look for discontinuities on both sides of the adaptive patches.
		for trail in info.trails:
			for p in trail.points:
				var h:=m.ground(p[0],p[2])
				assert(is_finite(h))
				var normal:=m.floor_normal(Vector3(p[0],h,p[2]))
				assert(normal.is_finite() and normal.y>0)
				samples+=1
		var step:float=m.bed.span/m.bed.n
		var seams:=0
		for k in m.bed.patches.size():
			if m.bed.patches[k]<0 or k%(m.bed.n+1)==0:
				continue
			var x:float=(k%(m.bed.n+1))*step-m.bed.span*.5
			var z:float=int(k/(m.bed.n+1))*step-m.bed.span*.5
			for j in range(1,m.bed.sub):
				var offset:=float(j)/m.bed.sub
				var a:=m.ground(x-.001,z+step*offset)
				var b:=m.ground(x+.001,z+step*offset)
				if absf(a-b)>.1: seams+=1
				a=m.ground(x+step*offset,z-.001)
				b=m.ground(x+step*offset,z+.001)
				if absf(a-b)>.1: seams+=1
				a=m.ground(x+step-.001,z+step*offset)
				b=m.ground(x+step+.001,z+step*offset)
				if absf(a-b)>.1: seams+=1
				a=m.ground(x+step*offset,z+step-.001)
				b=m.ground(x+step*offset,z+step+.001)
				if absf(a-b)>.1: seams+=1
		print("Boundary steps over 10 cm ",site.id," ",seams)
		assert(seams==0)
		for i in range(0,m.bed.heights.size(),71):
			assert(is_finite(m.bed.heights[i]))
		for i in 101:
			var d := m.length*i/100
			assert(m.point(d).is_finite() and m.tangent(d).length()>.9)
		m._process(.016)
		print("PASS ",site.id," ",course.name," ",roundi(m.length),"m")
		m.free()
		await process_frame
	print("ALL ",store.current.resorts.size()," sites ",runs," trails ",lifts," lifts ",samples," elevation samples")
	quit()
