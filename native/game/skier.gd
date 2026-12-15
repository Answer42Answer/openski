extends RefCounted
# Port of SkiPhysics.ts downhill controls. X/Z are absolute metres, not lane offsets.
const G=13.6
var feet:=Vector3.ZERO
var velocity:=Vector3.ZERO
var direction:=Vector3.FORWARD
var up:=Vector3.UP
var spin:=0.
var pitch:=0.
var butter:=0.
var grab:=0.

func reset(m,d:float):
	feet=m.point(d)
	up=m.floor_normal(feet)
	direction=m.tangent(d)
	direction.y=0
	direction=direction.normalized()
	velocity=direction*5.2
	spin=0.
	pitch=0.
	butter=0.
	grab=0.

func move_player(g,dt:float,steer:float,gas:float,trick:bool,flip:float):
	var m=g.mountain
	var is_board:bool=g.board
	var air:bool=g.jump_height>0 or g.jump_speed>0
	var tuck:bool=gas>.28 and not air
	var brake:=1. if gas<-.3 else clampf((-gas-.25)/.75,0.,1.)
	var speed:=velocity.length()
	var release:=4.8 if is_board else 5.6
	var response:=4. if is_board else 4.6
	g.edge=lerpf(g.edge,steer,minf(1.,dt*(response if steer!=0 else release)))
	g.tilt=move_toward(g.tilt,1. if tuck else -brake,dt*6.)
	if not air:
		var turn:float=-g.edge*(1.28 if is_board else 1.42)*(.52+minf(.56,speed/20.))*dt
		direction=direction.rotated(Vector3.UP,turn).normalized()
		var slope:=Vector3.DOWN.slide(up)*G
		velocity+=Vector3(slope.x,0,slope.z)*dt
		if tuck and speed<(11.5 if is_board else 14.5):
			velocity+=direction*(3.8 if is_board else 5.8)*dt
		var right:=direction.cross(Vector3.UP)
		var fwd:=velocity.dot(direction)
		var lat:=velocity.dot(right)
		var grip:=2. if brake>.1 else (6. if is_board else 7.6)
		var lateral:=lat*exp(-grip*dt)
		if brake<=.1:
			fwd+=absf(lat-lateral)*.30
		var friction:=.026 if is_board else .022
		if m.cover_at(feet)<.33:
			friction=.030 if is_board else .048
		var drag:float=(friction+.024*absf(g.edge))*G+(.00055 if tuck else .00112)*speed*speed
		drag+=brake*(16.5 if is_board else 14.)
		if not is_board and tuck and speed<16.5:
			fwd+=(2.2+2.4*maxf(0,sin(g.time*9.6)))*(1-speed/18.)*dt
		fwd=move_toward(fwd,0.,drag*dt)
		var limit:float=(29. if is_board else 32.) if tuck else (24.5 if is_board else 26.5)
		if fwd>limit:
			fwd=lerpf(fwd,limit,dt*2.5)
		velocity=direction*fwd+right*lateral
		if trick and speed>5. and butter==0.:
			butter=.001
		if butter>0.:
			butter+=dt
			if butter>=1.:
				butter=0.
	else:
		butter=0.
		spin-=steer*6.4*dt
		pitch+=flip*6.8*dt
		grab=move_toward(grab,float(trick),dt*8.)
		g.jump_speed-=G*dt
		g.jump_height=maxf(0,g.jump_height+g.jump_speed*dt)
		if g.jump_height<=0:
			g.jump_speed=0
			pitch=0
			spin=0
			grab=0
	if g.auto:
		g.speed=clampf(velocity.length(),5.,32.)
		g.distance=minf(m.length,g.distance+g.speed*dt)
		g.side=sin(g.time*1.3)*minf(m.width*.12,3.)
		feet=m.snow_point(g.distance,g.side)
		direction=m.tangent(g.distance)
		direction.y=0
		direction=direction.normalized().rotated(Vector3.UP,-g.edge*.43)
		velocity=direction*g.speed
	else:
		var next:=feet+velocity*dt
		next.y=m.ground(next.x,next.z)
		if maxf(absf(next.x),absf(next.z))>m.meta.worldSize*.5-3. or m.in_building(next) or m.blocked(next):
			velocity*=.05
		else:
			feet=next
		g.speed=velocity.length()
		g.distance=m.route.get_closest_offset(feet)
		g.side=(feet-m.point(g.distance)).dot(m.tangent(g.distance).cross(Vector3.UP).normalized())
	up=m.floor_normal(feet)

func pose() -> Basis:
	var right:=direction.cross(up).normalized()
	return Basis(right,up,right.cross(up))

func trick_rotation() -> Basis:
	return Basis(Vector3.UP,spin+TAU*smoothstep(0.,1.,butter))*Basis(Vector3.RIGHT,pitch+.17*sin(butter*PI))
