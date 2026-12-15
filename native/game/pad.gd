extends Control
# Match MobileTouchControls.tsx: one pointer per control, independent of drag location.
const DARK=Color("0a101bba")
const WHITE=Color("ffffffed")
const RED=Color("e63b2eea")
var owners:Dictionary={}
var stick:=Vector2.ZERO
var font:Font
var charge:=0.
var flying:=false

func center(action:String) -> Vector2:
	match action:
		"stick": return Vector2(205,size.y-154)
		"jump": return Vector2(size.x-163,size.y-124)
		"trick": return Vector2(size.x-307,size.y-106)
		"front": return Vector2(size.x-250,size.y-277)
		_: return Vector2(size.x-145,size.y-277)

func radius(action:String) -> float:
	match action:
		"stick": return 108.
		"jump": return 72.
		"trick": return 55.
		_: return 43.

func curve(v:float) -> float:
	return signf(v)*pow(maxf(0.,absf(v)-.1)/.9,1.25)

func axis() -> Vector2:
	return Vector2(curve(stick.x),-curve(stick.y))

func held(action:String) -> bool:
	return owners.values().has(action)

func handle(e) -> String:
	if e is InputEventScreenTouch and not e.pressed:
		var old:String=owners.get(e.index,"")
		owners.erase(e.index)
		if old=="stick":
			stick=Vector2.ZERO
		queue_redraw()
		return "cancel" if e.canceled else old
	if e is InputEventScreenTouch and e.pressed:
		for action in ["stick","jump","trick","front","back"]:
			if e.position.distance_to(center(action))<=radius(action)+6 and not held(action):
				owners[e.index]=action
				break
	if owners.get(e.index)=="stick":
		stick=((e.position-center("stick"))/74.).limit_length()
	queue_redraw()
	return ""

func update_state(power:float,air:bool):
	if power!=charge or air!=flying:
		charge=power
		flying=air
		queue_redraw()

func text_at(p:Vector2,caption:String,sz:int):
	draw_string(font,p+Vector2(-75,sz*.35),caption,HORIZONTAL_ALIGNMENT_CENTER,150,sz,WHITE)

func _draw():
	for action in ["stick","jump","trick","front","back"]:
		var p:=center(action)
		var r:=radius(action)
		draw_circle(p,r,RED if action=="jump" or (held(action) and action!="stick") else DARK,true,-1,true)
		draw_arc(p,r,0,TAU,80,Color(1,1,1,.62),2,true)
		match action:
			"stick":
				text_at(p+Vector2(0,-83),"加速",18)
				text_at(p+Vector2(0,83),"刹车",18)
				text_at(p+Vector2(-85,0),"左",18)
				text_at(p+Vector2(85,0),"右",18)
				draw_circle(p+stick*74.,39.,WHITE,true,-1,true)
				draw_circle(p+stick*74.,8.,RED,true,-1,true)
			"jump":
				if charge>0.:
					draw_arc(p,r-6,-PI*.5,TAU*charge-PI*.5,80,WHITE,6,true)
				text_at(p+Vector2(0,-16),"↑",34)
				text_at(p+Vector2(0,19),"松手跳" if charge>0 else "蓄力跳",21)
			"trick": text_at(p,"抓板" if flying else "平花",22)
			"front": text_at(p,"前翻",20)
			"back": text_at(p,"后翻",20)
