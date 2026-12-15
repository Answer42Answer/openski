"""Blender -b --factory-startup -P scripts/build_crowd.py
Original OpenSki crowd meshes. Articulate at the boot, knee, hip, shoulder,
elbow and wrist. Bake the five base poses and two arm motions as shape keys for GPU instancing.
"""
from pathlib import Path
from math import sin, cos, pi
import sys
import bpy
from mathutils import Vector as V, Quaternion
import numpy as np

OUT = Path(__file__).resolve().parents[1] / 'public/models'
if '--' in sys.argv:
    OUT=Path(sys.argv[sys.argv.index('--')+1])
bpy.ops.wm.read_factory_settings(use_empty=True)
DARK, PANTS, BLACK, TRIM = 0x27313B, 0x39414D, 0x12191E, 0x61717B
ELASTIC, MIRROR, ORANGE = 0x636f91, 0xFEAE44, 0xEE4E24
CROWN = 0x9aafbc
SHELL, SHADE = 0xffffff, 0xc6d0d3
materials = []
for name, rough in [('NPC_JacketTintable', .77), ('NPC_DarkGear', .78)]:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = rough
    materials.append(mat)


class Rider:
    def __init__(self):
        self.v, self.f, self.paint = [], [], []
        self.sample=[]
        self.thighs=[]
        self.cuts=[]

    def face(self, color, ids):
        self.f.append(tuple(ids))
        self.paint.append(color)

    def loft(self, color, rings, n=8, yaw=0, axis=(0, 1, 0), lateral=None):
        # Ring width and depth are radii. Axis is local up.
        up = V(axis).normalized()
        along = V((sin(yaw), 0, cos(yaw)))
        if abs(along.dot(up)) > .96:
            along = V((0, 1, 0))
        across = up.cross(along).normalized()
        # Fix the angular origin to the outer seam of a sleeve. Selecting
        # a fallback world axis on every pose used to rotate the same ring
        # by 180 degrees at near-horizontal reach and collapse the morph.
        if lateral is not None:
            across = (lateral-up*up.dot(lateral)).normalized()
        back = across.cross(up).normalized()
        start = len(self.v)
        leg = color==PANTS
        if leg:
            self.thighs.append(start)
            joint=9
            points=[V(row[0]) for row in rings]
            shank=(points[joint]-points[0]).normalized()
            thigh=(points[-1]-points[joint]).normalized()
            lateral=across
            hinge=(1-shank.dot(thigh))*.5
        for j, (centre, rx, rz) in enumerate(rings):
            if leg:
                # The knees need rings normal to the centreline, especially
                # in the seated fall pose. Interpolate the leg axes across
                # the joint instead of stretching one horizontal ring.
                t=min(1,max(0,(j-joint+3)/6))
                up=shank.lerp(thigh,t*t*(3-2*t)).normalized()
                across=(lateral-up*lateral.dot(up)).normalized()
                back=across.cross(up).normalized()
                knee_weight=max(0,1-abs(j-joint)/3)
                centre=V(centre)+(thigh-shank)*(.018*knee_weight*knee_weight)
                rx=.105*knee_weight+rx*(1-knee_weight)
                rz=.116*knee_weight+rz*(1-knee_weight)
                # The seat panel narrows by bringing the whole ring in.
                # A radial squeeze on just the upper front vertices makes
                # a pinched section over the knee when the thigh inclines.
                fit=min(1.,max(0.,(j-7.1)/6.05))
                fit=fit*fit*(3-2*fit)
                rel=centre-self.belt
                ax,az=rel.dot(self.side),rel.dot(self.ahead)-.023
                span=((ax/.176)**2+(az/.065)**2)**.5
                centre-=self.ahead*az*fit*max(0.,1-1/max(.01,span))
                centre-=self.side*(ax-(.102 if len(self.thighs)>1 else -.102))*fit*.8
                rx-=fit*.005
                rz+=fit*.001

            for i in range(n):
                a = (i+.5)*2*pi/n
                tuck=1-.48*hinge*knee_weight*max(0,sin(a)) if leg else 1
                p = V(centre) + across*(rx*cos(a)) + back*(rz*sin(a)*tuck)
                if 0<j<len(rings)-1 and color in (SHELL,PANTS):
                    fold = sin(j*2.37+a*3+.71*p.x)+.54*sin(a*5-j*1.53-p.z*4.)
                    tight=1-knee_weight*.76 if leg else 1.
                    ripple=.0064*fold*tight
                    # Keep the folds travelling along the cut when the
                    # rider changes from the standing to a loaded pose.
                    # The shin stack and outer side of the thigh can
                    # expand, while the hollow behind the knee closes.
                    if leg:
                        flank=cos(a)
                        skew=1.04*flank+.61*sin(a*2+.7*p.z)
                        roll=sin(1.77*j+skew+hinge*4.7+.71*p.x)
                        crease=sin(2.42*j-1.23*skew-2.6*hinge)
                        ripple+=tight*(.005*roll+.004*crease)*(.41+.74*abs(flank))
                    else:
                        weight=.83*sin(3*a-.62*j)+.46*sin(5*a+1.39*j)
                        ripple+=.0074*weight
                        p+=up*(.014*cos(a+.53*j)+.006*sin(2*a-1.37*j))
                    p += (across*cos(a)+back*sin(a))*ripple+up*(.007*tight*sin(j*.72+2*a))
                if leg and j>=9:
                    # A horizontal belt must still contain the top of a
                    # strongly inclined thigh. Taper along each generator
                    # at its actual height, independently of the knee axis.
                    rel=p-self.belt
                    h=rel.y
                    g=min(1.,max(0.,(h+.224)/.073))
                    g=g*g*(3-2*g)
                    x,z=rel.dot(self.side),rel.dot(self.ahead)
                    r=((x/.201)**2+((z-.023)/.148)**2)**.5
                    move=g*max(0.,1-1/max(.001,r))
                    p-=(self.side*x+self.ahead*(z-.023))*move
                    if j>=11:
                        # Ease the inside seam into the crotch along the
                        # local hip axis, leaving the outer pleats free.
                        sign=1 if len(self.thighs)>1 else -1
                        gap=sign*(p-self.belt).dot(self.side)
                        opening=.007+max(0.,13-j)*.001
                        if gap<opening:p+=self.side*((opening-gap)*sign)
                self.v.append((p.x, -p.z, p.y))
                if j:
                    ring = start+(j-1)*n
                    a, b = ring+i, ring+(i+1)%n
                    if not (color==SHELL and n==14 and start==self.skirt and j>=5
                            and i in (12,13,0,5,6,7)):
                        self.face(color, [a, a+n, b+n, b])
        top = start+(len(rings)-1)*n
        self.face(color, range(start,start+n))
        self.face(color, reversed(range(top,top+n)))

    def band(self, color, c, w, h, d, yaw=0, n=4):
        self.loft(color, [(V(c)+V((0,s*h*.5,0)),w*.7071,d*.7071) for s in [-1,1]], n, yaw)

    def limb(self, color, a, b, ra, rb, n=6, lateral=None):
        self.loft(color, [(a,ra,ra), (b,rb,rb)],n,axis=V(b)-V(a),lateral=lateral)

    def equipment(self, board):
        for i in ([0] if board else [-1,1]):
            x = i*.165
            w = .278 if board else .113
            # Curved, twin-tip silhouette. Steel edge, contrasting top and tip.
            start = len(self.v)
            for z,y,r in [(-.84,.092,.54),(-.785,.046,.98),(-.62,.021,1),(.0,.015,.90),(.68,.021,1),(.79,.052,.96),(.83,.08,.56)]:
                for u,h in [(-1,0),(1,0),(1,.021),(-1,.021)]:
                    self.v.append((x+u*w*r*.5,-z,y+h-.015))
            for j in range(6):
                for corner in range(4):
                    k = start+j*4
                    a, b = k+corner, k+(corner+1)%4
                    self.face((ORANGE if j in (0,5) else TRIM if j in (1,4) else 0x225262) if corner==2 else BLACK, [a,a+4,b+4,b])
            self.face(BLACK, range(start+3,start-1,-1))
            self.face(BLACK, range(start+24,start+28))

    def snowboard_binding(self, ankle, aft, up, toe, side):
        # Two curved rails flow from the heelcup into a thin padded
        # crown. Leave the centre open and wrap around the actual boot.
        lateral=up.cross(aft)
        def at(x,y,z):
            return ankle+lateral*x+up*y+aft*z

        for sign in (-1,1):
            s=lateral*sign
            profile=[(-.109,.077,.094,.029,.043),(-.073,.077,.114,.018,.037),
                     (-.042,.071,.134,.016,.028),(-.009,.063,.137,.014,.018),
                     (.026,.058,.131,.013,.014),(.074,.065,.121,.012,.013),
                     (.099,.056,.113,.011,.014),(.118,.044,.109,.011,.014)]
            rails=[(at(x*sign,y,z),w,d) for y,x,z,w,d in profile]
            self.loft(BLACK,rails,8,toe)
            self.limb(0x957251,at(.081*sign,-.062,.107),at(.103*sign,-.062,.107),.015,.013,8,up)
            self.limb(0x46505d,at(.084*sign,-.085,.102),at(.084*sign,-.103,-.098),
                      .015,.011,6,up)
            self.limb(0xc44f2e,at(.066*sign,-.048,.128),at(.043*sign,.062,.129),
                      .009,.008,6,s)
        for height,depth,thick,radius,color in [
               (-.053,.135,.017,.018,0x303844),
               (.055,.122,.014,.017,0xc44f2e),
               (.098,.114,.028,.022,0x20252c),
               (.121,.11,.009,.022,0x687078)]:
            profile=[]
            for k in range(-3,4):
                t=k/3
                profile.append((at(.069*t,height-.009*t*t,depth+.026*(1-t*t)),
                                radius*(1-.29*t*t),thick))
            self.loft(color,profile,7,axis=lateral,lateral=up)
        # Two padded ratchet straps follow the boot rather than intersect
        # it as rectangular bars. Add a cam and a tail on the outer side.
        for z,rise,w,drop in [(-.059,.008,.032,.089),(-.146,-.052,.021,.041)]:
            points=[]
            for k in range(-5,6):
                a=k*.285
                points.append((at(.091*sin(a),rise-drop*(1-cos(a)),z+.012*cos(a)),w,.011))
            self.loft(0x555d65,points,6,axis=lateral,lateral=aft)
            buckle=points[5+3*side][0]
            self.band(0xa7abaf,buckle+up*.009,.029,.022,w*1.79,toe)
            self.band(ORANGE,buckle+up*.022,.029,.008,w*1.36,toe)
            self.limb(0x1c2329,points[5-3*side][0],points[5][0]+up*.015,.009,.009,6,aft)

    def armhole(self,side,chest):
        # Join each sleeve to a 3 x 5 panel opening cut in the body.
        # Follow the boundary in opposite directions on the two sides
        # so the arm and body edges cancel exactly in the closed shell.
        ring=lambda j,k:self.skirt+14*j+k%14
        contour=[ring(9,0),ring(9,1)]+[ring(j,1) for j in range(8,3,-1)]
        contour+=[ring(4,k) for k in (0,-1,-2)]
        contour+=[ring(j,-2) for j in range(5,10)]+[ring(9,-1)]
        if side<0:
            contour=[ring(4,6),ring(4,5)]+[ring(j,5) for j in range(5,10)]
            contour+=[ring(9,k) for k in (6,7,8)]
            contour+=[ring(j,8) for j in range(8,3,-1)]+[ring(4,7)]
        self.cuts.append(contour)
        for k,index in enumerate(contour):
            a=(k+.5)*pi/8
            t=side*cos(a)
            lateral=.181-.022*t-.044*sin(a)**2
            point=chest+self.side*(side*lateral)-self.ahead*(.146*sin(a)-.012*t-.008)
            point.y+=.128*t-.048
            self.v[index]=(point.x,-point.z,point.y)
        return contour

    def sleeve(self,grip,elbow,shoulder,across,side,reach,chest):
        # One continuous tube across the elbow. Transport the outer seam
        # through the bend so no two end caps can cross during the reach.
        wrist=(elbow-grip).normalized()
        arm=(shoulder-elbow).normalized()
        n=16
        at=len(self.v)
        self.sample.append((at+4*n,n))
        inward=(arm-wrist).normalized()
        # arc length from wrist, blend across the elbow, two radii
        profile=[(.12,0,.073,.074),(.19,0,.084,.085),(.27,0,.09,.091),
                 (.35,0,.089,.085),(.48,0,.092,.096),(.56,.04,.087,.086),
                 (.67,.13,.098,.099),(.8,.28,.101,.099),(.93,.42,.101,.104),
                 (1.,.5,.104,.107),(1.11,.64,.105,.107),(1.23,.77,.101,.1),
                 (1.34,.9,.109,.109),(1.43,.97,.101,.105)]
        # Keep the inner seam in order. A bisected tube folds back on
        # itself when the bend radius drops below the pad thickness.
        # Transport one frame around the joint at constant angular speed.
        bend=wrist.rotation_difference(arm)
        x0=(across-wrist*across.dot(wrist)).normalized()
        start,end=.355,1.645
        for j,(d,b,rx,rz) in enumerate(profile):
            b=max(0,min(1,(d-start)/(end-start)))
            q=Quaternion().slerp(bend,b)
            axis=q@wrist
            x=q@x0
            back=x.cross(axis)
            centre=grip.lerp(elbow,d) if d<1 else elbow.lerp(shoulder,d-1)
            if 0<b<1:
                e0=grip.lerp(elbow,start)
                e1=elbow.lerp(shoulder,end-1)
                centre=e0.lerp(elbow,b).lerp(elbow.lerp(e1,b),b)
            flex=4*b*(1-b)
            for k in range(n):
                a=(k+.5)*2*pi/n
                radial=x*cos(a)+back*sin(a)
                compress=max(0,radial.dot(inward))
                fold=sin(d*19+1.97*sin(a+reach)+.41*reach)+.74*cos(4*a-d*5+side)
                dart=sin(d*29+sin(2*a)+reach*2.74+side)
                slack=(.0046*fold+.004*dart*(.33+compress))
                pinch=1-.37*flex*compress
                p=centre+(x*((rx+slack)*cos(a))+back*((rz+slack)*sin(a)))*pinch
                p+=axis*(.006*sin(2*a+side+d*4+reach*.6))
                self.v.append((p.x,-p.z,p.y))
                if j:
                    prev=at+n*(j-1)
                    l=prev+k
                    r=prev+(k+1)%n
                    self.face(SHADE if 7<=j<=11 and 3<=k<=7 else SHELL,[l,l+n,r+n,r])
        # Bridge the cap to the chest with a rolling raglan panel.
        # The outer shell turns up at the shoulder. At the axilla it
        # travels a much shorter way and folds in towards the ribs.
        seam=self.armhole(side,chest)
        join=at+13*n
        for j in range(1,7):
            f=j/7
            for k,idx in enumerate(seam):
                a=(k+.5)*pi/8
                t=side*cos(a)
                ease=.5+.5*t
                p0=V(self.v[join+k])
                p3=V(self.v[idx])
                lift=V((0,0,1))
                out=V((across.x,-across.z,0))*side
                depth=V((-self.ahead.x,self.ahead.z,0))
                r=p3-p0
                # Blend common ease into the upper sleeve with a wider
                # crown and a gently spiralling underarm seam.
                p1=p0+r*.3+lift*(.025+.050*ease)+out*(.034*ease-.008)
                p2=p3+r*(-.22)+out*(.018+.066*ease)+lift*(.011*ease)
                roll=sin(f*13+1.74*sin(a)+reach*1.7+side*.8)
                bulge=sin(pi*f)*(.016+.022*ease+.006*roll)
                p=p0*(1-f)**3+p1*(3*f*(1-f)**2)+p2*(3*f*f*(1-f))+p3*f**3
                p+=depth*sin(a)*bulge
                p+=lift*(sin(pi*f)*(.004*roll*(.35+.65*ease)))
                self.v.append(tuple(p))
        for j in range(7):
            prev=join+j*n
            for k,idx in enumerate(seam):
                m=(k+1)%n
                top=seam if j==6 else range(prev+n,prev+2*n)
                self.face(SHELL,[prev+k,top[k],top[m],prev+m])
        self.face(SHELL,range(at,at+n))


    def harness(self,side,across,front,up,chest,hips,pack):
        # Follow the jacket at the same stations as the shell loft. The
        # wide padded part rolls over the shoulder and ends in a slider.
        n=across*side
        a=hips.lerp(chest,.68)
        b=hips.lerp(chest,.39)
        c=hips.lerp(chest,.24)
        path=[
            (pack+n*.103,.029),
            (chest+n*.154-front*.138,.033),
            (chest+n*.154-front*.081+up*.065,.036),
            (chest+n*.145+up*.089,.038),
            (chest+n*.14+up*.083+front*.068,.039),
            (chest+n*.135+up*.06+front*.119,.038),
            (chest+n*.131+up*.031+front*.151,.036),
            (chest+n*.127+front*.169,.034),
            (chest.lerp(a,.41)+n*.123+front*.169,.032),
            (a+n*.124+front*.171,.03),
            (a.lerp(b,.25)+n*.129+front*.168,.024),
            (a.lerp(b,.38)+n*.133+front*.164,.015),
            (b+n*.166+front*.129,.015),
            (c+n*.208+front*.105,.015),
            (c+n*.247+front*.041,.015),
            (c+n*.24-front*.053,.015),
            (c+n*.179-front*.124,.015),
            (pack+n*.097-up*.134,.015)]
        start=len(self.v)
        for j,(centre,width) in enumerate(path):
            d=(path[min(j+1,len(path)-1)][0]-path[max(0,j-1)][0]).normalized()
            t=min(1,max(0,(j-10)*.3))
            u=across.lerp(-side*up,t)
            u=(u-d*u.dot(d)).normalized()
            normal=u.cross(d)
            for i,(x,y) in enumerate([(-.84,-1),(.84,-1),(1,-.53),(1,.51),(.82,1),(-.82,1),(-1,.51),(-1,-.53)]):
                p=centre+u*(x*width)+normal*y*(.012 if j<11 else .006)
                self.v.append((p.x,-p.z,p.y))
                if j:
                    base=start+(j-1)*8
                    l,r=base+i,base+(i+1)%8
                    self.face((0x415058 if i in (1,5) else DARK) if j<11 else BLACK,[l,l+8,r+8,r])
        self.face(DARK,range(start,start+8))
        self.face(BLACK,reversed(range(len(self.v)-8,len(self.v))))
        clasp=path[10][0]+front*.01
        self.loft(BLACK,[(clasp-up*.021,.025,.011),(clasp-up*.012,.031,.015),
                          (clasp+up*.019,.032,.016)],8,axis=up,lateral=across)
        self.limb(TRIM,clasp-n*.022+front*.014,clasp+n*.022+front*.014,.005,.005,6,up)

    def pose(self, board, turn, rest, brace=0, sit=0, stroke=0):
        self.equipment(board)
        twist = (.96 if board else 0) - turn*.21 + .094*stroke
        across = V((cos(twist),0,-sin(twist)))
        front = V((-sin(twist),0,-cos(twist)))
        up = V((0,1,0))
        hips = V((turn*.205, .795+.147*rest-.105*abs(turn), .084-.092*rest))
        chest = hips + up*(.41+.052*rest) + front*(.15-.115*rest) + V((turn*.062,0,0))
        hips -= up*(.11*brace+.263*sit)+front*(.029*brace+.197*sit)
        chest += front*(.12*brace+.056*sit)-up*(.18*brace+.366*sit)
        chest += up*.009*abs(stroke) + across*(.022*stroke)
        neck = chest+up*(.123-.02*sit)+front*(.048+.04*brace)
        self.belt,self.side,self.ahead=hips,across,front
        for side in (-1,1):
            ankle = V((0 if board else side*.165,.14,-side*.25 if board else 0))
            toe = pi/2-side*.24 if board else 0
            leg = hips + across*(.110*side)
            lead=side*(.032*turn+.022*stroke) if board else side*(.018*turn+.012*stroke)
            knee = (leg+ankle)*.5 + front*(.186-.156*rest+.046*abs(turn)+.057*brace+.164*sit+lead) + across*(.052*side)
            # Binding plate bridges the camber under the sole. The rear
            # bail carries a heel lever on skis, a highback on a snowboard.
            aft = V((sin(toe),0,cos(toe)))
            self.band(DARK,ankle-up*.116,.148 if board else .106,.026,.351,toe)
            if board:
                self.snowboard_binding(ankle,aft,up,toe,side)
            else:
                for end in [-1,1]:
                    c=ankle+aft*(end*.192)-up*.125
                    self.loft(TRIM,[(c,.061,.074),(c+up*.032,.062,.075),
                                     (c+up*.065,.049,.043)],6,toe)
                    self.band(BLACK,c+up*.061,.087,.032,.094,toe)
                heel=ankle+aft*.241-up*.074
                self.limb(BLACK,heel,heel+aft*.071+up*.052,.027,.024)
                self.band(ORANGE,heel+aft*.071+up*.052,.079,.017,.045,toe)
            self.loft(BLACK,[(ankle-up*.117,.085,.184),(ankle-up*.088,.094,.195),
                              (ankle-up*.026,.083,.154),(ankle+up*.082,.078,.097)],10,toe)
            self.band(TRIM,ankle-up*.064,.13,.024,.24,toe,n=8)
            self.band(ORANGE,ankle+up*.008,.125,.017,.191,toe,n=8)
            self.loft(PANTS,[(ankle,.096,.1),(ankle.lerp(knee,.19),.108,.117),
                              (ankle.lerp(knee,.29),.109,.117),(ankle.lerp(knee,.38),.104,.11),
                              (ankle.lerp(knee,.46),.109,.122),(ankle.lerp(knee,.55),.104,.11),
                              (ankle.lerp(knee,.77),.099,.107),(ankle.lerp(knee,.84),.104,.111),
                              (ankle.lerp(knee,.91),.094,.103),(knee,.111,.127),
                              (knee.lerp(leg,.117),.101,.11),(knee.lerp(leg,.226),.115,.126),
                              (knee.lerp(leg,.32),.101,.115),(knee.lerp(leg,.42),.124,.129),
                              (knee.lerp(leg,.71),.117,.136),(leg+up*.041,.103,.122)],16,twist)
            self.limb(DARK,ankle,ankle.lerp(knee,.16),.108,.115)
        self.skirt=len(self.v)
        hem=hips+front*.023
        self.loft(SHELL,[(hem-up*.10,.249,.204),(hem-up*.074,.264,.212),(hips+front*.011,.257,.209),
                         (hips.lerp(chest,.19),.246,.192),(hips.lerp(chest,.24),.249,.196),
                         (hips.lerp(chest,.39),.223,.18),(hips.lerp(chest,.68),.249,.189),
                         (chest,.268,.186),(chest+up*.052,.248,.17),
                         (chest+up*.088,.182,.129)],14,twist)
        self.loft(SHADE,[(hem-up*.102,.253,.209),(hem-up*.075,.269,.219)],14,twist)
        # The drawstring has two separate returns. Lift the front over
        # the bent thigh and carry a smaller pull from the reaching hand
        # around its side. Move both faces of the binding together.
        for j,falloff in enumerate((1,1,.78,.53,.4,.18,0,0,0,0,1,1)):
            if not falloff: continue
            for k in range(14):
                i=self.skirt+j*14+k
                a=(k+.5)*2*pi/14
                side=cos(a)
                face=-sin(a)
                pull=turn*side
                front_panel=max(0,face)
                draw=(.026 if board else .034)*pull-(.015 if board else .021)*stroke*side
                drape=(.013+.024*abs(turn)+.026*sit-.008*rest)*front_panel
                wave=.008*sin(3*a+turn*1.72)+.006*sin(5*a-1.57*stroke)
                lift=.007+draw+drape+wave+.005*face
                # The pressed side buckles at the hip. The opening on
                # the other side stretches towards the lower seam.
                radial=.0055*sin(3*a+.76*turn)+.0045*cos(5*a+stroke)
                if 2<=j<=5:
                    radial+=.013*sin(1.8*j+2.4*side+turn*2.1+stroke)
                x,z,y=self.v[i]
                move=falloff*(up*lift+(front*face+across*side)*radial)
                self.v[i]=(x+move.x,z-move.z,y+move.y)
        # Strapped hydration reservoir with contrasting storm flap and pull tab.
        self.bag_start=len(self.v)
        pack = chest-front*.215-up*.106
        # The reservoir is cinched in below the storm flap. Nest the
        # outer pocket under the angled zipper, with reinforced ends.
        pack+=across*(.014*turn-.012*stroke)+up*(.009*rest-.007*abs(turn))
        self.loft(DARK,[(pack+up*h-front*d,w,t) for h,w,t,d in [
            (-.227,.079,.041,0),(-.212,.121,.07,0),(-.172,.137,.084,.005),
            (-.115,.143,.094,.008),(-.069,.142,.093,.008),
            (-.048,.132,.081,.009),(-.036,.139,.086,.009),(.032,.151,.106,.005),
            (.111,.148,.098,0),(.145,.129,.081,0),(.159,.095,.055,0)]],12,twist)
        pocket=pack-front*.089
        self.loft(0x354754,[(pocket+up*h-front*d,w,t) for h,w,t,d in [
            (-.19,.067,.014,-.016),(-.171,.104,.026,-.006),
            (-.128,.122,.037,.002),(-.094,.114,.032,.005),
            (-.071,.105,.021,.003),(-.067,.102,.017,.001)]],10,twist)
        self.loft(BLACK,[(pack+up*h-front*.082,.131,.027) for h in (-.066,-.055)],10,twist)
        start=pack-front*.112-up*.046-across*.079
        self.limb(ORANGE,start,start-up*.058+across*.013-front*.021,.006,.008,6)
        self.limb(0x96a4a5,pocket-up*.14-front*.04-across*.029,
                  pocket-up*.14-front*.04+across*.028,.005,.005,5)
        for s in [-1,1]:
            tab=pack-front*.088+across*s*.102+up*.054
            self.limb(TRIM,tab,pack-front*.098+across*s*.093-up*.128,.006,.006,5)
            self.limb(BLACK,tab,pack-front*.048+across*s*.141+up*.104,.009,.008,5)
            self.limb(0x485563,tab+up*.004,tab-up*.019,.012,.013,6)
            self.limb(BLACK,pack-front*.021+across*s*.076-up*.149,
                      hips.lerp(chest,.22)+across*s*.223,.017,.018,6)
        for side in (-1,1):
            self.harness(side,across,front,up,chest,hips,pack)
        self.bag_end=len(self.v)
        self.limb(DARK,hips+front*.213, chest+front*.185,.012,.011,4)
        # Shell hood, rolled collar, insulated face covering, helmet, band, toric visor.
        self.loft(SHADE, [(chest-front*.08,.144,.144),(neck-up*.061-front*.088,.152,.151),
                         (neck-up*.027-front*.093,.17,.152),(neck-front*.096,.173,.148),
                         (neck+up*.029-front*.092,.152,.138),(neck+up*.043-front*.092,.116,.126),
                         (neck+up*.035-front*.091,.094,.104)],16,twist)
        mask_start=len(self.v)
        head = neck+up*.117+front*.029+across*(turn*.037)
        self.loft(DARK,[(neck-up*.066,.112,.11),(neck-up*.015,.102,.105),
             (neck+front*.012,.11,.117),(head-up*.101+front*.02,.098,.108),
             (head-up*.087+front*.027,.099,.116),(head-up*.072+front*.027,.101,.118),
             (head-up*.062+front*.02,.106,.122),(head-up*.058+front*.018,.107,.121),
             (head-up*.052+front*.016,.105,.111),(head,.108,.117),(head+up*.033,.09,.11)],18,twist)
        # Cold-reddened cheek and nose above the face covering.
        self.loft(0xc6896d,[(head-up*.062+front*.108,.045,.024),
           (head-up*.054+front*.109,.067,.029),(head-up*.015+front*.11,.101,.035)],12,twist)
        self.loft(0xb27354,[(head-up*.059+front*.127,.012,.016),
           (head-up*.05+front*.139,.021,.021),(head-up*.029+front*.136,.013,.015)],8,twist)
        # Independent crown, rubber lower bezel and woven goggle strap.
        # A unique slate pigment allows recolouring just the shell in GLSL.
        self.loft(BLACK,[(head-up*.013,.121,.134),(head+up*.008,.128,.141),
                         (head+up*.053,.128,.146)],16,twist)
        # Moulded helmet with six recessed intake slots. The returns
        # share vertices with the crown, so the lip catches the sun even
        # when the wearer bows their head. No separate vent cylinders.
        angles=[(0.,False),(.15,False)]
        for f in (.36,.96,1.62):
            for offset in (-.17,-.058,-.037,.037,.058,.17):
                angles.append((f+offset,abs(offset)<.04))
        angles += [(2.04,False),(2.3,False),(2.56,False),(2.84,False)]
        angles += [(pi,False)]+[(-a,v) for a,v in reversed(angles[1:])]
        n=len(angles)
        crown=len(self.v)
        profile=[(.025,.127,.146),(.032,.132,.151),(.043,.133,.154),
                 (.057,.132,.153),(.073,.128,.148),(.077,.127,.147),
                 (.093,.12,.138),(.106,.112,.127),(.11,.109,.124),
                 (.123,.098,.112),(.137,.081,.094),(.148,.061,.072),
                 (.155,.037,.044),(.158,.014,.017)]
        for j,(h,w,d) in enumerate(profile):
            for i,(a,intake) in enumerate(angles):
                # Narrow grooves continue over the injection-moulded rim.
                slot=intake and 5<=j<=7
                inset=.0068 if slot else 0.
                f=cos(a+.053*(h/.16)**2*sin(2*a))
                u=sin(a+.053*(h/.16)**2*sin(2*a))
                rise=.019*f*max(0,1-h/.12)+.004*max(f,0)**4*max(0,1-h/.07)
                p=head+up*(h+rise-.54*inset)+across*(u*(w-inset))+front*(f*(d-inset))
                self.v.append((p.x,-p.z,p.y))
                if j:
                    l=crown+n*(j-1)+i
                    r=crown+n*(j-1)+(i+1)%n
                    dark=intake and angles[(i+1)%n][1] and 5<=j<=8
                    self.face(0x12181d if dark else CROWN,[l,l+n,r+n,r])
        self.face(BLACK,range(crown,crown+n))
        self.face(CROWN,reversed(range(len(self.v)-n,len(self.v))))
        self.loft(ELASTIC,[(head+up*y,w,d) for y,w,d in
              [(-.008,.13,.144),(-.004,.135,.151),(.026,.136,.155),(.03,.132,.15)]],18,twist)
        self.loft(TRIM,[(head+up*y,.137,.154) for y in (-.003,.001)],18,twist)
        # Peak with a turned-down graphite edge just over the gasket.
        self.loft(BLACK,[(head+front*.116+up*y,w,d) for y,w,d in
                [(.045,.081,.045),(.05,.095,.052),(.055,.082,.044)]],12,twist)
        # A single curved optical surface, with the foam and outer TPU
        # rim underneath it. The mirror has no fan-triangulated end cap.
        # Wrap past the temples; raise the lower edge over the nose.
        for material in (BLACK,MIRROR):
            glass=material==MIRROR
            start=len(self.v)
            columns=22
            rows=[-1.,-.91,-.68,-.31,.12,.53,.84,1.]
            for j,v in enumerate(rows):
                for i in range(columns+1):
                    t=i*2/columns-1
                    theta=t*((1.128 if board else 1.195) if glass else (1.196 if board else 1.253))*(1-(.131 if board else .098)*abs(v)**4)
                    bridge=max(0,1-abs(t)*3.7)**2
                    taper=1-(.172*t**2 if board else .39*t**4)
                    height=.004+.009*t*t+v*taper*(.043 if glass else .049)
                    height+=.028*bridge*max(0,-v)**2
                    wrap=cos(theta)
                    roll=(.008 if glass else .015)*v*v
                    if not glass:
                        roll+=.012*(abs(v)**8+abs(t)**12)
                    radius=(.143 if glass else .137)-roll
                    p=head+up*height+front*(.031+wrap*radius)+across*(sin(theta)*radius*.965)
                    self.v.append((p.x,-p.z,p.y))
                    if j and i:
                        k=start+j*(columns+1)+i
                        self.face(material,[k-columns-2,k-1,k,k-columns-1])
        # Join the perimeters with a separate rubber sidewall. Splitting
        # the normal here keeps the reflected horizon continuous to the lip.
        r=columns+1
        end=(len(rows)-1)*r
        outline=[*range(columns),*range(columns,end+columns,r),
                 *range(end+columns,end,-1),*range(end,0,-r)]
        rim=len(self.v)
        for i in outline:
            self.v.extend((self.v[start+i],self.v[start+i-len(rows)*r]))
        for i in range(len(outline)):
            a=rim+2*i
            b=rim+2*((i+1)%len(outline))
            self.face(0x2b3136,[a,b,b+1,a+1])
        for sign in [-1,1]:
            side=across*sign
            ear=head+side*.111
            self.loft(BLACK,[(ear+up*y,w,d) for y,w,d in
                            [(-.085,.009,.031),(-.069,.021,.043),(-.023,.023,.057),(.014,.014,.039)]],10,twist)
            self.loft(0x3f4b57,[(ear+side*.019+up*y,w,d) for y,w,d in
                            [(-.068,.005,.019),(-.035,.009,.042),(-.013,.005,.034)]],8,twist)
            # A split chin strap pulls the pad forward against the jaw.
            self.limb(0x454d53,ear-up*.042+front*.025,
                      head+side*.069-up*.103+front*.112,.008,.009,6)
            self.limb(0x11161a,ear-up*.037-front*.012,
                      head+side*.084-up*.101+front*.078,.006,.008,6)
            # A split elastic adjuster and stitched label. Use a distinct
            # pigment for the band so knit, label and return can be dyed
            # independently of the visor and helmet by the instancer.
            for offset in (-.043,-.023):
                c=head+side*.131+up*.01+front*offset
                self.limb(0x484f58,c-up*.018,c+up*.019,.0048,.0048,6,front)
            a=head+side*.137+up*.012+front*.027
            self.loft(0x85915c,[(a+up*y,w,d) for y,w,d in [
                (-.011,.002,.016),(-.008,.003,.019),(.008,.003,.019),(.011,.002,.016)
            ]],8,twist)
            self.limb(0x273340,a+side*.003+front*.011,a+side*.003-front*.009,
                      .003,.0028,5,up)
            self.limb(BLACK,ear+up*.012+front*.034,ear+up*.009+front*.089,.015,.012,8)
        # Look ahead over the downhill shoulder. Reach gestures lead the
        # neck slightly, independently of the rotation of the shoulders.
        yaw=(.68-.24*rest if board else 0)+.18*turn-.235*stroke
        pitch=.116+.127*brace+.24*sit-.061*rest+.044*stroke
        pivot=neck+up*.043
        for i in range(mask_start,len(self.v)):
            x,z,y=self.v[i]
            d=V((x,y,-z))-pivot
            blend=min(1,max(0,(y-neck.y+.013)/.076))
            a,b=yaw*blend,pitch*blend
            dx,dy,dz=d.dot(across),d.y,d.dot(front)
            dy,dz=dy*cos(b)-dz*sin(b),dz*cos(b)+dy*sin(b)
            p=pivot+across*(dx*cos(a)+dz*sin(a))+up*dy+front*(dz*cos(a)-dx*sin(a))
            self.v[i]=(p.x,-p.z,p.y)
        for s in [-1,1]:
            entering = float(stroke==s)
            trailing = float(stroke==-s)
            shoulder = chest + across*(s*.227) + up*(.021*entering-.011*trailing)
            elbow = shoulder + across*(s*(.157+.062*abs(turn))) - up*(.24+.04*rest) - front*.042
            grip = elbow+front*(.267-.135*rest)-up*(.096+.143*rest) + V((.04*turn,-s*.132*turn,0))
            elbow += across*s*(.138*brace+.034*sit)+up*(.162*brace+.079*sit)+front*(.064*brace+.147*sit)
            grip += across*s*(.282*brace-.037*sit)+up*(.331*brace+.197*sit)+front*(.032*brace+.178*sit)
            # Six to eight inches of asymmetric reach at the glove. Let the
            # opposite forearm travel back, then let the elbow follow.
            elbow+=front*(.121*entering-.062*trailing)+across*s*(.064*entering+.025*trailing)
            grip+=front*(.165*entering-.131*trailing)+up*(.099*entering-.019*trailing)
            grip+=across*s*(.086*entering+.025*trailing)
            self.sleeve(grip,elbow,shoulder,across,s,entering-trailing,chest)
            self.limb(SHADE,grip.lerp(elbow,.14),grip.lerp(elbow,.208),.084,.085,14,across)
            # Alpine gloves curl around a pole. A rider without poles
            # relaxes the fingers at different angles. The leather wraps
            # continuously over each knuckle, with a separate thumb.
            hand=(grip-elbow).normalized()
            palm=(across-hand*across.dot(hand)).normalized()*s
            pad=hand.cross(palm)*s
            self.sample.append((len(self.v)+3*12,12))
            def point(x,y,z):
                return grip+hand*x+palm*y+pad*z
            brow=0x353b45 if board else BLACK
            self.loft(brow,[(point(-.087,0,0),.071,.073),
                             (point(-.068,0,0),.073,.075),
                             (point(-.045,0,0),.054,.062),
                             (point(-.018,0,0),.052,.058),
                             (point(.002,0,0),.042,.057),
                             (point(.027,0,0),.039,.055),
                             (point(.043,.002,0),.034,.049),
                             (point(.051,.005,0),.026,.038)],12,axis=hand,lateral=palm)
            self.loft(0x171b24,[(point(-.059,0,0),.064,.07),
                    (point(-.052,0,0),.064,.07),(point(-.042,0,0),.055,.068)],12,axis=hand,lateral=palm)
            self.limb(0x74767e,point(-.058,.055,-.017),point(-.052,.055,.021),
                      .011,.009,6,hand)
            # Contrast gusset on the thumb, set away from the palm.
            self.loft(0x806448,[(point(-.044,-.012,.021),.021,.022),
                (point(-.026,-.024,.039),.026,.025),
                (point(-.013,-.031,.055),.022,.021),
                (point(.009,-.043,.065),.021,.02),
                (point(.027,-.048,.069),.019,.018),
                (point(.043,-.046,.065),.014,.016),
                (point(.05,-.042,.06),.007,.01)],9,axis=hand,lateral=palm)
            for j in range(4):
                offset=(j-1.5)*.0254
                pad_size=[.012,.014,.0145,.013][j]
                length=[.069,.086,.091,.082][j]
                sweep=[1.38,1.25,1.03,.73] if board else [1.47,1.55,1.69,1.61]
                angle=sweep[j]+.047*(entering-trailing)
                # Transport the width vector around the curved finger.
                start=len(self.v)
                for k,(t,w) in enumerate(((0,.92),(.23,1.12),(.37,1.01),(.55,1.03),
                                           (.74,.89),(.9,.86),(1.,.52),(1.035,.13))):
                    a=.24+(1.55*t-.11)*angle
                    rise=length*(sin(a)-sin(.24-.11*angle))/(1.55*angle)
                    curl=length*(cos(.24-.11*angle)-cos(a))/(1.55*angle)
                    side_spread=1+t*(.176 if board else .084)
                    centre=point(.032+rise,.016-curl+.003*(j-1.5)*t,offset*side_spread)
                    outer=palm*cos(a)+hand*sin(a)
                    for u in range(7):
                        b=u*2*pi/7
                        p=centre+pad_size*w*(outer*cos(b)*1.09+pad*sin(b))
                        self.v.append((p.x,-p.z,p.y))
                        if k:
                            i=start+(k-1)*7+u
                            m=start+(k-1)*7+(u+1)%7
                            color=0x846c51 if 1<u<5 or k>=6 else 0x45484e
                            ring=[i,m,m+7,i+7]
                            self.face(color,ring if s>0 else reversed(ring))
                cap=range(start+49,start+56)
                self.face(0x846c51,cap if s>0 else reversed(cap))
            if not board:
                tip = V((grip.x+s*(.129+.071*entering),.022+.082*entering+.096*trailing,
                         grip.z+.54-.41*rest-.363*entering+.161*trailing))
                self.limb(TRIM,tip,grip,.007,.01,7)
                self.limb(BLACK,grip.lerp(tip,.12),grip+up*.069,.017,.019,8)
                self.limb(ORANGE,grip.lerp(tip,.159),grip.lerp(tip,.174),.009,.01,7)
                basket=tip.lerp(grip,.097)
                self.limb(DARK,basket-up*.004,basket+up*.004,.032,.029,10)
        # Let the upper trunk counterbalance the loading hip. A reach
        # also brings the clavicle forward on that side. Use one smooth
        # displacement for shell, zipper, hood, and shoulder straps, with
        # the belt, wrist, chin and pole tip kept outside the moving zone.
        roll=.169*turn-.103*stroke
        pull=.116*stroke-.058*turn
        def ramp(t):
            t=min(1,max(0,t))
            return t*t*(3-2*t)
        for i in range(self.skirt,len(self.v)):
            x,z,y=self.v[i]
            p=V((x,y,-z))
            delta=p-chest
            u=delta.dot(across)
            v=delta.dot(front)
            h=delta.y
            f=ramp((h+.298)/.203)*(1-ramp((h-.06)/.147))
            f*=1-ramp((abs(u)-.311)/.16)
            if not f:continue
            # Keep the sternum between the clavicles as they tilt.
            pitch=roll*f
            reach=pull*f
            lateral=u*cos(pitch)-h*sin(pitch)
            toward=v*cos(reach)+lateral*sin(reach)
            p+=up*(h*(cos(pitch)-1)+u*sin(pitch))
            p+=front*(toward-v)+across*(lateral*cos(reach)-v*sin(reach)-u)
            self.v[i]=(p.x,-p.z,p.y)
        assert all(abs(x)<1.02 and abs(z)<1.02 and -.03<y<1.98 for x,z,y in self.v)
        return self


def check_shell(board,cases,blends):
    # Check the closed parka separately from collar, straps and zipper.
    # Signed section areas alone overlook overlap between distant rings
    # when the rider sits. Intersect the whole welded shell in that pose.
    from collections import Counter
    from mathutils.bvhtree import BVHTree
    rider=cases[0]
    verts=set(range(rider.skirt,rider.skirt+140))
    for m,n in rider.sample[::2]:
        verts.update(range(m-4*n,m+16*n))
    polygons=[f for f in rider.f if all(i in verts for i in f)]
    edges=Counter((a,b) for f in polygons for a,b in zip(f,(*f[1:],f[0])))
    assert all(edges[a,b]==edges[b,a]==1 for a,b in edges), 'Open or non-manifold armhole'
    ids=sorted({a for a,b in edges})
    remap={a:i for i,a in enumerate(ids)}
    triangles=[(remap[f[0]],remap[f[i]],remap[f[i+1]]) for f in polygons for i in range(1,len(f)-1)]
    assert len(ids)-len(edges)//2+len(polygons)==2
    poses=cases+[Rider().pose(board,0,0,1),Rider().pose(board,0,0,0,1)]
    source=np.array([[r.v[i] for i in ids] for r in poses])
    def smooth(a,b,t):
        q=min(1,max(0,(t-a)/(b-a)))
        return q*q*(3-2*q)
    weights=[w+[0,0] for w in blends]
    weights+=list(np.eye(8))
    for down in np.linspace(0,1,33):
        brace=smooth(0,.25,down)*(1-smooth(.25,.89,down))
        fold=smooth(.25,1,down)
        bias=down*.146
        for sign in (1,2):
            for entry in (0,1,2,3):
                w=np.zeros(8)
                w[sign]+=bias
                w[entry]+=(1-bias)*(1-brace)*(1-fold)
                w[6]=(1-bias)*brace
                w[7]=(1-bias)*(1-brace)*fold
                weights.append(w)
    for k,w in enumerate(weights):
        points=np.tensordot(w,source,axes=1)
        tree=BVHTree.FromPolygons(points.tolist(),triangles,all_triangles=True)
        for i,j in tree.overlap(tree):
            if i<j and set(triangles[i]).isdisjoint(triangles[j]):
                raise ValueError(('Self-intersecting shell',k,w,i,j))
    print('Closed parka, no non-adjacent triangle hits in',len(weights),'poses')


def measure_sleeves(board):
    # Find the smallest projected caliper across the blended sleeve
    # and glove, perpendicular to the wrist. Test both hands independently.
    cases=[Rider().pose(board,*p) for p in [(0,0),(-1,0),(1,0),(0,1),(0,0,0,0,-1),(0,0,0,0,1)]]
    minimum=[1,1]
    test_count=0
    blends=[]
    for side in range(2):
        for key in (1,2):
            for reach in (4,5):
                for i in range(6):
                    for j in range(6-i):
                        for k in range(6):
                            # The wave in CrowdSystem decreases in a turn.
                            a,b,c=i/5,j/5,k/5*(1-.36*i/5)
                            weights=[1-a-b-c,0,0,b,0,0]
                            weights[key]=a
                            weights[reach]=c
                            if not side: blends.append(weights)
                            def ring(label):
                                m,n=cases[0].sample[side*2+label]
                                return [sum((V(r.v[idx])*w for r,w in zip(cases,weights)),V()) for idx in range(m,m+n)]
                            fore,hand=ring(0),ring(1)
                            axis=(sum(fore,V())/len(fore)-sum(hand,V())/len(hand)).normalized()
                            for label,points in enumerate((fore,hand)):
                                for idx,p in enumerate(points):
                                    normal=axis.cross(points[(idx+1)%len(points)]-p).normalized()
                                    heights=[v.dot(normal) for v in points]
                                    minimum[label]=min(minimum[label],max(heights)-min(heights))
                            test_count+=1
    check_shell(board,cases,blends)
    # A pressed knee can push the trouser top out through the front of
    # the parka. Test the projected waist against every edge of the
    # turned hem after adding the independent reach morph, in metres.
    def sample(indices):
        a=np.array([np.asarray(r.v)[indices] for r in cases])
        return (np.asarray(blends)@a.reshape(6,-1)).reshape((-1,len(indices),3))
    bottom=sample(np.arange(14)+cases[0].skirt)
    brim=bottom[:,:,:2]
    runs=np.roll(brim,-1,axis=1)-brim
    inward=np.stack([runs[:,:,1],-runs[:,:,0]],axis=2)
    inward/=np.linalg.norm(inward,axis=2,keepdims=True)
    margin=1.
    for first in cases[0].thighs:
        # Estimate both diameters from the principal axes of the 16
        # samples. A flat ring cannot pass on the larger diameter alone.
        legs=sample(first+np.arange(5*16,15*16)).reshape(-1,10,16,3)
        shape=legs-legs.mean(axis=2,keepdims=True)
        diam=np.linalg.svd(shape,compute_uv=False)[:,:,1]/np.sqrt(2)
        print('Leg section, min across blends (mm)', np.round(1000*diam.min(axis=0),1))
        assert diam.min()>.145, 'Thigh flattened at knee'
        print('Leg section, median (mm)', np.round(1000*np.median(diam,axis=0),1))
        # Width and separation above the knees in the blended pose.
        if first==cases[0].thighs[0]:
            left=legs
        else:
            across=legs[:,:,:,0:2].mean(axis=2)-left[:,:,:,0:2].mean(axis=2)
            across/=np.linalg.norm(across,axis=2,keepdims=True)
            cross=(legs[:,:,:,:2]*across[:,:,None]).sum(axis=3).min(axis=2)-(left[:,:,:,:2]*across[:,:,None]).sum(axis=3).max(axis=2)
            assert cross.min()>.001, 'Trouser sections overlap'
            print("Leg spans at closest (mm)",np.round(cross.min(axis=0)*1000,1))
        upper=sample(first+np.arange(9*16,16*16))
        delta=upper[:,:,None,:2]-brim[:,None,:,:]
        distances=(delta*inward[:,None,:,:]).sum(axis=3).min(axis=2)
        # On the non-planar hem, test from the lowest return upwards.
        # The convex projected enclosure must hold through that range.
        low=bottom[:,:,2].min(axis=1,keepdims=True)
        high=upper[:,:,2]>=low
        margin=min(margin,float(distances[high].min()))
        # Include the contact loop at the actual hem height. Two
        # otherwise safe rings need not cross the hem inside its rim.
        stacks=upper.reshape(-1,7,16,3)
        lo=stacks[:,:-1].reshape(-1,96,3)
        for step in (-1,0,1):
            hi=np.roll(stacks[:,1:],step,axis=2).reshape(-1,96,3)
            h=low
            mask=(lo[:,:,2]<h)&(hi[:,:,2]>h)
            f=np.clip((h-lo[:,:,2])/np.maximum(.0001,hi[:,:,2]-lo[:,:,2]),0,1)
            cut=lo+(hi-lo)*f[:,:,None]
            delta=cut[:,:,None,:2]-brim[:,None,:,:]
            contact=(delta*inward[:,None,:,:]).sum(axis=3).min(axis=2)
            if mask.any(): margin=min(margin,float(contact[mask].min()))
    print('Blended trouser top to hem (mm)',round(margin*1000,2))
    assert margin>.018, 'Thigh crosses jacket hem'
    # Caliper width alone cannot see inside-out patches around the bend.
    # Measure signed areas of both triangles against the moving ring axis.
    for hand in range(2):
        m,n=cases[0].sample[hand*2]
        pos=np.array([r.v[m-4*n:m+16*n]+[r.v[i] for i in r.cuts[hand]] for r in cases])
        pos=(np.asarray(blends)@pos.reshape(6,-1)).reshape((-1,21,n,3))
        radial=pos-pos.mean(axis=2,keepdims=True)
        up=np.diff(pos,axis=1)
        edge=np.roll(pos,-1,axis=2)-pos
        def dot(x,y): return (x*y).sum(axis=-1)
        a=dot(np.cross(up,edge[:,:-1]),radial[:,:-1])
        b=dot(np.cross(np.roll(up,-1,axis=2),edge[:,1:]),np.roll(radial[:,1:],-1,axis=2))
        assert min(a.min(),b.min())>0, 'Inverted sleeve'
    print('snowboard' if board else 'ski',test_count,'blend checks, forearm/glove min (mm)',[round(w*1000,2) for w in minimum])
    return minimum


def cloth_ambient(mesh,rider):
    # Short-range cosine-weighted visibility baked into the cloth only.
    # Exclude the optional rucksack and straps: they can be hidden per
    # instance. Avoid painting shadows on the glove and helmet ID colours.
    from mathutils.bvhtree import BVHTree
    mesh.update()
    vertices=mesh.vertices
    surfaces=[face for face in rider.f if not rider.bag_start<=face[0]<rider.bag_end]
    bvh=BVHTree.FromPolygons(rider.v,surfaces)
    angles=[]
    for i in range(64):
        a=i*2.399963229728653
        r=((i+.5)/64)**.5
        angles.append(V((r*cos(a),r*sin(a),(1-r*r)**.5)))
    mask={i for f,c in zip(rider.f,rider.paint) if c in (SHELL,SHADE,PANTS) for i in f}
    visibility={}
    for i in mask:
        v=vertices[i]
        q=V((0,0,1)).rotation_difference(v.normal)
        origin=v.co+v.normal*.003
        shade=0.
        for ray in angles:
            hit=bvh.ray_cast(origin,q@ray,.15)[3]
            if hit is not None:
                shade+=(1-hit/.15)**2
        visibility[i]=(1-.79*shade/len(angles))**.46
    print('Fabric accessibility',len(mask),'vertices',round(min(visibility.values()),3))
    return visibility


def build(board):
    forearm,glove=measure_sleeves(board)
    assert forearm>.115 and glove>.075, 'Collapsed forearm or glove'
    name = 'npc_snowboard' if board else 'npc_ski'
    base = Rider().pose(board,0,0)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(base.v, [], base.f)
    for mat in materials:
        mesh.materials.append(mat)
    paint = mesh.color_attributes.new(name='Fabric',type='BYTE_COLOR',domain='CORNER')
    for face in mesh.polygons:
        face.use_smooth=True
    ambient=cloth_ambient(mesh,base)
    for face, color in zip(mesh.polygons,base.paint):
        face.material_index = 0 if color in (SHELL,SHADE) else 1
        for i in face.loop_indices:
            value=ambient.get(mesh.loops[i].vertex_index,1.)
            paint.data[i].color_srgb = tuple(value*((color>>k)&255)/255 for k in [16,8,0])+(1,)
    # Hydration pack, flap, zipper pull and both harnesses form one
    # accessory. Shared triangle edges may not cross its boundary.
    tour=mesh.attributes.new('_TOURING','FLOAT','POINT')
    for i in range(base.bag_start,base.bag_end):
        tour.data[i].value=1
    assert all(len({base.bag_start<=i<base.bag_end for i in ids})==1 for ids in base.f)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    obj.shape_key_add(name='Neutral')
    for pose,turn,rest,brace,sit in [('Left',-1,0,0,0),('Right',1,0,0,0),('Stand',0,1,0,0),
                                     ('Brace',0,0,1,0),('Fold',0,0,0,1)]:
        frame = Rider().pose(board,turn,rest,brace,sit)
        assert frame.f == base.f
        target = obj.shape_key_add(name=pose,from_mix=False)
        for i,p in enumerate(frame.v):
            target.data[i].co=p
    for stage,s in [('ReachLeft',-1),('ReachRight',1)]:
        frame=Rider().pose(board,0,0,stroke=s)
        assert frame.f==base.f
        target=obj.shape_key_add(name=stage,from_mix=False)
        for i,p in enumerate(frame.v):
            target.data[i].co=p
    mesh.calc_loop_triangles()
    print(name,len(mesh.loop_triangles),'triangles')
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')), use_selection=True,
        export_format='GLB', export_morph=True, export_morph_normal=True,
        export_vertex_color='ACTIVE', export_normals=True, export_yup=True, export_attributes=True)
    bpy.data.objects.remove(obj,do_unlink=True)


build(False)
build(True)
