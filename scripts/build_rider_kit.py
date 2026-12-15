"""Blender -b --factory-startup -P scripts/build_rider_kit.py

OpenSki original shell, toric lens, goggles, thermal hood, gloves and touring
pack. Author in metres in the existing glTF rest space (+Y up, front -Z).
Only the pack and hands live in their respective attachment spaces.
"""
from math import sin, cos, pi, exp, sqrt, copysign, atan2
from pathlib import Path
import bpy
from mathutils import Vector as V

bpy.ops.wm.read_factory_settings(use_empty=True)
OUT = Path(__file__).resolve().parents[1] / 'public/models/rider_kit.glb'
WHITE, GREY, LINER, TAPE, SLATE, ICE = 0xffffff, 0x93a3ae, 0x111621, 0x252f39, 0x465261, 0xdbe5ec
TAU = 2*pi


def power(x, p):
    return copysign(abs(x)**p,x)


class Surface:
    def __init__(self):
        self.v, self.f, self.tint, self.smooth = [], [], [], []

    def face(self, ids, color, smooth=True):
        self.f.append(list(ids))
        self.tint.append(color)
        self.smooth.append(smooth)

    def grid(self, points, color, loop=False, flip=False, smooth=True, seal=False):
        base, n = len(self.v), len(points[0])
        for j, row in enumerate(points):
            self.v.extend((x,-z,y) for x,y,z in row)
            if not j:
                continue
            for i in range(n if loop else n-1):
                a = base+(j-1)*n+i
                b = base+(j-1)*n+(i+1)%n
                ids = [a,a+n,b+n,b]
                self.face(ids[::-1] if flip else ids, color(i,j) if callable(color) else color, smooth)
        if seal:
            cap=list(range(base,base+n))
            end=list(range(len(self.v)-1,len(self.v)-1-n,-1))
            self.face(cap[::-1] if flip else cap,color(0,0) if callable(color) else color,False)
            self.face(end[::-1] if flip else end,color(0,len(points)-1) if callable(color) else color,False)

    def body(self, rings, color, n=16, shape=.58):
        rows = []
        for x,y,z,w,d in rings:
            rows.append([(x+w*power(cos(TAU*i/n),shape), y, z+d*power(sin(TAU*i/n),shape)) for i in range(n)])
        self.grid(rows,color,True,seal=True)

    def block(self, x,y,z,w,h,d, color, bevel=.002):
        a = min(bevel,h*.24,w*.19,d*.22)
        self.body([(x,y+u,z,w*.5-b,d*.5-b) for u,b in
                   [(-h*.5,a),(-h*.5+a,0),(h*.5-a,0),(h*.5,a)]],color,8,.28)

    def tube(self, path, r, color, n=5):
        rows = []
        path = list(map(V,path))
        lateral = V((1,0,0))
        for i,p in enumerate(path):
            up = (path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
            if abs(lateral.dot(up))>.995:
                lateral = V((0,0,1)) if abs(up.z)<.95 else V((0,1,0))
            depth = lateral.cross(up).normalized()
            lateral = up.cross(depth).normalized()
            radius = r[i] if isinstance(r, list) else r
            rows.append([p+(lateral*cos(TAU*k/n)+depth*sin(TAU*k/n))*radius for k in range(n)])
        self.grid(rows,color,True,seal=True)

    def finish(self, name, material=None, parent=None, tint=None):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.v,[],self.f)
        colors = mesh.color_attributes.new(name='Albedo',type='BYTE_COLOR',domain='CORNER')
        for p,c,s in zip(mesh.polygons,self.tint,self.smooth):
            p.use_smooth = s
            for i in p.loop_indices:
                rgb=c if tint is None else tint(mesh.loops[i].vertex_index)
                colors.data[i].color_srgb = tuple(((rgb>>k)&255)/255 for k in (16,8,0))+(1,)
        if material:
            m = bpy.data.materials.new(material)
            m.use_nodes = True
            b = m.node_tree.nodes.get('Principled BSDF')
            b.inputs['Roughness'].default_value = .78
            mesh.materials.append(m)
        mesh.update()
        obj = bpy.data.objects.new(name,mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = parent
        print(name, sum(len(f)-2 for f in self.f),'triangles')
        return obj


def shell(a,v,lift=0):
    return ((.133+lift)*sin(a)*cos(v),1.702+(.134+lift)*sin(v),.009-(.149+lift)*cos(a)*cos(v))


def edge(a):
    return .282-.58*min(1,((1-cos(a))*.70)**1.35)


helmet = Surface()
angles = [TAU*i/64 for i in range(64)]
def mould_shell():
    # Remove whole patches of the visor shell, then turn the cut edges in
    # towards the liner. A dark plug above the shell gave raised specular
    # rectangles in grazing light, even when the vent faced away.
    columns=88
    step=TAU/columns
    lat=[.298+j*.05 for j in range(13)]+[.972,1.052,1.138,1.224,1.31,1.395,1.472,1.537,1.569]
    cut=[]
    for side in (-1,1):
        for centre,lo,hi in [(4,3,10),(10,4,11),(16,1,5),(21,0,4),(33,2,8),(40,2,8)]:
            ix=columns//2+centre*side
            cut.append((ix-2,ix+2,lo,hi))
    ids={}
    def put(p):
        x,y,z=p
        helmet.v.append((x,-z,y))
        return len(helmet.v)-1
    def vertex(i,j):
        i%=columns
        if (i,j) not in ids:
            a=i*step-pi
            v=lat[j] if j>=0 else edge(a)+(lat[0]-edge(a))*(j+5)/5
            ids[i,j]=put(shell(a,v))
        return ids[i,j]
    for i in range(columns):
        for j in range(-5,len(lat)-1):
            if any(l<=i<r and b<=j<t for l,r,b,t in cut):
                continue
            helmet.face([vertex(i,j),vertex(i,j+1),vertex(i+1,j+1),vertex(i+1,j)],WHITE)
    # The winding of each ring matches the surrounding mould. Preserve
    # the shared normals at the entrance and taper only the interior.
    for l,r,b,t in cut:
        path=([(i,b) for i in range(l,r)]+[(r,j) for j in range(b,t)]+
              [(i,t) for i in range(r,l,-1)]+[(l,j) for j in range(t,b,-1)])
        outline=[vertex(*ij) for ij in path]
        a0=(l+r)*step*.5-pi
        v0=.5*(lat[b]+lat[t])
        taper=.62 if t-b<5 else .51
        for radius,offset,material in [(1.,0,WHITE),(.88,.00075,WHITE),(.77,-.0005,0x89919a),
                                       (.69,-.0047,0x222936),(.57,-.0079,0x090c12)]:
            loop=[]
            for i,j in path:
                dx=(2*i-l-r)/(r-l)
                dy=(2*j-b-t)/(t-b)
                scale=radius*(abs(dx)**4+abs(dy)**4)**(-.25)
                a=a0+.5*(r-l)*step*taper*dx*scale
                v=v0+.42*(lat[t]-lat[b])*dy*scale
                loop.append(put(shell(a,v,offset)))
            for i in range(len(loop)):
                helmet.face([outline[i-1],loop[i-1],loop[i],outline[i]],material)
            outline=loop
        core=put(shell(a0,v0,-.009))
        for i in range(len(loop)):
            helmet.face([loop[i-1],core,loop[i]],0x080a0e)

mould_shell()
helmet.grid([[shell(a,edge(a)+v,d) for a in angles] for v,d in
             [(-.038,-.009),(-.028,.001),(.001,.002),(.024,0)]],GREY,True)
for s in (-1,1):
    helmet.tube([shell(s*(.96+.07*sin(t*pi/12)),.20+t*.088,.0004) for t in range(13)],.0013,0x7c8794,4)
    helmet.tube([shell(s*(1.10+t*.085),.055+sin(t*pi/18)*.07,.0008) for t in range(20)],.0017,GREY,4)
# Ear flap. The upper lip tucks behind the elastic. Pull the lower half
# forwards, leaving room for the neck behind the jaw. A stitched welt
# closes the foam around a recessed, perforated audio panel.
for side in (-1,1):
    def flap(a,r,d):
        u,v=cos(a)*r,sin(a)*r
        crush=.0014*sin(13*a+5*r)*r*r+.0009*sin(a*7-4*r)*r
        return (side*(.115+d+.006*u-.009*v*v+crush),
                1.644+.061*u+.007*v*side,
                .002+.015*u+side*(.051+.009*u)*v)
    profile=[(.012,.002),(.26,.0035),(.36,.0035),(.39,.005),
             (.42,.003),(.48,.005),(.68,.009),(.82,.0095),(.87,.007),
             (.91,.009),(.96,.007),(1.,.001),(.98,-.009),(.85,-.026)]
    cover=[0x3b4147,0x464e57,0x171e27,0x14181e,0x262b31,0x434b50,
           0x545962,0x42484d,0x1b2025,0x494d54,0x353942,0x23292e,LINER]
    helmet.grid([[flap(a,r,d) for a in angles[::2]] for r,d in profile],
                lambda i,j:cover[j-1],True,seal=True)
    # Embossed ventilation slots and twin rows of piping.
    for k in range(-2,3):
        half=.29-.021*k*k
        path=[]
        for j in range(5):
            u=half*(j-2)*.5
            v=.096*k+.27*u
            path.append(flap(atan2(v,u),sqrt(u*u+v*v),.0038))
        helmet.tube(path,.00147,0x151a20,5)
    for r,d,c in [(.816,.0096,0x757d86),(.938,.0089,0x272c31)]:
        helmet.tube([flap(a,r,d) for a in angles[::2]+[0]],.0012,c,4)
helmet.finish('ProSkiHelmet')

# Convex cylindrical visor. Round outer corners, a cutout for the nose and a
# fully wrapped gasket follow the same perimeter, including the bridge.
def lens(u,v,d=0):
    a = u*1.026
    t = max(0,(abs(u)-.79)/.21)
    # The edge rolls back more at the corners than at the brow.
    lo = 1.635+.019*exp(-u*u*29)+.004*u*u+.016*t*t
    hi = 1.736-.006*u*u-.015*t*t
    return ((.124+d+.004*v)*sin(a),lo+v*(hi-lo),-.001-(.15+d-.012*(v-.54)**2)*cos(a))

us = [i/29 for i in range(-29,30)]
vs = [i/11 for i in range(12)]
visor = Surface()
visor.grid([[lens(u,v) for u in us] for v in vs],WHITE)
visor.finish('GoggleLens')
rim = Surface()
outline = [(u,0) for u in us]+[(1,v) for v in vs[1:]]+[(u,1) for u in us[-2::-1]]+[(-1,v) for v in vs[-2:0:-1]]
rim.grid([[lens(u*size,.5+(v-.5)*size,d) for u,v in outline] for size,d in
          [(.985,-.006),(.999,.0015),(1.04,.0008),(1.088,-.005),(1.11,-.011),(1.16,-.033)]],
         lambda i,j:[LINER,SLATE,TAPE,LINER,0x222633][j-1],True,flip=True)
rim.tube([lens(u,1.034,.0009) for u in us],.00085,GREY,4)
for s in (-1,1):
    # Curved, padded outrigger. Follow the temple instead of ending
    # the elastic against the square face of a separate block.
    def latch(v,t):
        a=v*TAU
        y=power(cos(a),.46)
        x=power(sin(a),.48)
        w=.011-.005*t
        return (s*(.102+.025*t+w*x+.004*sin(pi*t)-.0025*y*y),
                1.685+.002*t+(.032-.008*t)*y,
                -.086+.041*t-.01*x+.002*y+.003*sin(t*pi))
    rim.grid([[latch(i/20,t) for i in range(20)] for t in (0,.07,.17,.24,.3,.52,.82,.93,1.)],
             lambda i,j:[LINER,LINER,SLATE,LINER,TAPE,0x343b42,TAPE,LINER,LINER][j],
             True,s<0,seal=True)
    rim.tube([latch(v,.61) for v in (.12,.17,.22,.27,.32,.37)],.0014,0x898f91,5)
rim.finish('GoggleFoam')

strap = Surface()
def band(a,t,d=0):
    return ((.136+d)*sin(a),1.689+t+.005*cos(a),.007-(.158+d)*cos(a))
strap.grid([[band(1.036+i*(TAU-2.072)/44,t,d) for i in range(45)] for t,d in
            [(-.023,-.006),(-.023,.001),(-.018,.002),(-.014,.002),(.014,.002),(.018,.002),(.023,.001),(.023,-.006)]],
           lambda i,j:[LINER,TAPE,SLATE,TAPE,SLATE,TAPE,LINER][j-1])
for s in (-1,1):
    for i in range(3):
        a = s*(1.43+i*.085)
        strap.grid([[band(a+t*s*.06+q*u,t*.010,.003) for q in (-1,1)] for t,u in [(-1,.028),(1,.028)]],ICE)
    for t in (-1,1):
        strap.tube([band(s*(2.40+.065*t),v,.004) for v in (-.023,.023)],.0037,LINER)
strap.block(0,1.686,.166,.026,.073,.010,LINER)
strap.block(0,1.70,.172,.017,.021,.003,SLATE)
strap.finish('GoggleStrap')

def gaiter_edge(a):
    # Stretch over the zygoma and dip under the nostrils, above the lip.
    f=max(0,cos(a))
    opening=1.-min(1.,(abs(sin(a))/.94)**2.8)
    return 1.658-f*opening*.057+.0015*sin(a*5)-.0046*f**24+.00063*sin(11*a)


hood = Surface()
rows = []
# Tension runs from the bridge of the nose toward the cheek and ear.
# Two softer folds run below the jaw. The lower edge is tucked into the collar.
for j,(y,w,d) in enumerate([(1.457,.104,.119),(1.485,.098,.11),(1.498,.101,.125),
                            (1.505,.108,.13),(1.51,.092,.115),(1.519,.087,.107),
                            (1.524,.094,.113),(1.529,.099,.118),(1.536,.088,.105),
                            (1.545,.085,.111),(1.553,.085,.113),(1.563,.09,.115),
                            (1.571,.094,.114),(1.58,.095,.112),(1.59,.098,.114),
                            (1.601,.10,.117),(1.606,.099,.118),(1.61,.10,.117),
                            (1.618,.101,.119),(1.629,.101,.119),(1.638,.103,.121),
                            (1.645,.106,.125),(1.671,.095,.116)]):
    row=[]
    for a in angles:
        f=max(0,cos(a))
        bridge=exp(-((y-1.623)/.022)**2)*f**22
        lips=exp(-((y-1.589)/.012)**2)*f**10
        chin=exp(-((y-1.563)/.019)**2)*f**7
        cheek=exp(-((y-1.618)/.032)**2)*exp(-((abs(sin(a))-.62)/.29)**2)*f
        bias=min(1,max(0,(1.608-y)*17))
        pleat=bias*(.0051*sin(4*a+j*.88)+.0037*sin(a*7-j*1.29)+.0022*sin(a*12+j*.62))
        tuck=exp(-((y-1.579)/.041)**2)*sin(y*326+abs(sin(a))**1.3*13)*.0038
        inset=pleat+tuck*(1-f**7)+.0048*cheek
        row.append(((w+inset)*sin(a),y+.0041*sin(a*2+j*.21)+.003*cos(a*3+j*.35)-.009*chin,
                    .008-(d+inset)*cos(a)-.033*bridge-.012*chin-.009*lips-.002*sin(3*a)))
    # Fit the upper third of the mask to the same parametric cheek.
    for i,(x,yy,z) in enumerate(row):
        a=angles[i]
        f=max(0,cos(a))
        cut=gaiter_edge(a)
        gap=min(1,max(0,(y-1.535)/.136))
        front=min(1,f*4)
        ty=1.535+gap*(cut-1.535)
        seam=.0035*sin(a*3+gap*16)+.0014*cos(a*7-gap*21)
        lip=.004*exp(-((gap-.97)/.06)**2)
        toward=front*min(1,2.3*gap)
        # Raise the fleece over the base of the nose. The bridge lifts the
        # top seam and puts the side panels under diagonal tension.
        gathered=.008*gap**6*(1-f**12)
        # Draw the fleece in behind the jaw rather than extruding a
        # tube. A diagonal tension line runs back towards the ear.
        jaw=exp(-((ty-1.552)/.034)**2)
        return_fold=exp(-((gap-.45-.27*abs(sin(a)))/.083)**2)
        seam-=.0058*return_fold*(1-f**8)
        rimx=(.105+seam+lip*.7-.002*gap**6-.015*jaw)*sin(a)
        rimz=.005-(.124+seam+lip-gathered-.008*jaw)*cos(a)-.004*f**9-(.003*gap**3+.0009*sin(7*a+gap*21))*f**26
        row[i]=(x+(rimx-x)*toward,yy+(ty-yy)*front if y>1.535 else yy,z+(rimz-z)*toward)
    rows.append(row)
hood.grid(rows,lambda i,j: (0x4a5053 if j in (4,8) else 0x383e44) if i<58 and i>5 else 0x393f46,True)
for s in (-1,1):
    for r in [5,6]:
        hood.tube([V(row[s*r]) + V((s*.001,0,-.0008)) for row in rows[5:]],.00094,0x5c6264 if r==5 else LINER,5)
# Double-layer hem against the cheeks, gathered around the nose.
hood.tube(rows[-1]+[rows[-1][0]],.0031,0x343940,7)
# Lining rolls beneath the cheek and closes the narrow vent seen from below.
hood.grid([[(x*(1-.21*t),y-.008*t,z*(1-.31*t)) for x,y,z in rows[-1]]
           for t in (0,.26,.59,1)],LINER,True)
hood.grid([[(x*(1-.21*t),y-.008*t,z*(1-.31*t)) for x,y,z in rows[-1]]
           for t in (0,.26,.59,1)],LINER,True,flip=True)
# Sculpt the short exposed span between the lower goggle gasket and the
# fleece. The vertex pigment includes the nostrils and a cold flush.
skin=[]
n=80
# The centre of the cheek patch needs closer spacing where the columella
# turns under the nasal tip. Keep the same vertex and index budget.
for j in range(32):
    ring=[]
    for i in range(n+1):
        u=2*i/n-1
        t=1.12*u*(.456+.544*u*u)
        edge=gaiter_edge(t)
        v=j/31
        y=edge-.013+(1.696-edge)*v
        cy=1.5834+.099*v-.0085*sin(pi*v)
        y+=(cy-y)*exp(-(t/.41)**4)
        tuck=min(1.,max(0.,(edge+.002-y)/.013))
        x=(.1035-.024*tuck)*sin(t)
        depth=.1195-.010*exp(-((y-1.565)/.025)**2)
        cheek=.009*exp(-((abs(x)-.054)/.032)**2-((y-1.629)/.024)**2)
        # Widen the base of the nose before the tip rolls into the
        # bridge. Twin lobules merge at a shallow central depression.
        q=x+.00065*sin((y-1.609)*92)
        a=abs(q)
        bridge=.0208*exp(-(q/.0152)**2-((y-1.650)/.035)**2)
        tip=.0153*exp(-(q/.0165)**2-((y-1.6205)/.0126)**2)
        lobes=.0034*exp(-((a-.006)/.0068)**2-((y-1.619)/.010)**2)
        pillar=.0084*exp(-(q/.0053)**2-((y-1.611)/.0083)**2)
        wing=.0127*exp(-((a-.0158)/.0079)**2-((y-1.615)/.0076)**2)
        groove=.0025*exp(-((a-.0236+.34*(y-1.614))/.0045)**2-((y-1.615)/.0098)**2)
        opening=.0063*exp(-((a-.0109)/.0046)**2-((y-1.609-.29*(a-.011))/.0039)**2)
        philtrum=.0019*exp(-(q/.0048)**2-((y-1.600)/.0064)**2)
        asym=.0008*sin(t*8.3+y*8)
        roll=.0018*exp(-((y-1.613)/.0048)**2-(q/.018)**2)
        ring.append((x,y+.001*sin(3*t)-roll,.005-depth*cos(t)-cheek-bridge-tip-lobes-pillar-wing
                     +opening+groove+philtrum+asym+.029*tuck))
    skin.append(ring)

def face_color(k):
    x,y,z=skin[k//(n+1)][k%(n+1)]
    x=abs(x)
    flush=.9*exp(-((x-.054)/.026)**2-((y-1.625)/.026)**2)+.75*exp(-(x/.021)**2-((y-1.623)/.014)**2)
    nose=exp(-((x-.0109)/.0048)**2-((y-1.608-(x-.011)*.34)/.0031)**2)
    crease=exp(-((x-.0236+.34*(y-1.614))/.0039)**2-((y-1.615)/.0085)**2)
    underside=exp(-((y-1.608)/.0078)**2-(x/.019)**2)
    occlusion=1-.69*nose-.45*max(0,min(1,(y-1.628)/.019))-.18*exp(-((y-1.598)/.008)**2)
    occlusion=max(.093,occlusion-.18*crease-.175*underside)
    freckle=.024*sin(k*33.9)*sin(k*.781)
    r,g,b=[int(v*(occlusion+freckle)) for v in (204+flush*14,152-18*flush,125-15*flush)]
    return (r<<16)+(g<<8)+b
# Sew the webbing to the hood's actual surface. A rigid line between
# the ear and chin otherwise disappears into the fleece as the head turns.
for side in (-1,1):
    path=[]
    for level,theta in [(19,1.69),(17,1.63),(14,1.56),(12,1.49),(11,1.39),
                        (10,1.25),(9,1.04),(8,.86),(7,.67),(6,.51),(5,.34),(4,.18),(3,0)]:
        u=theta*len(angles)/TAU
        a=V(rows[level][side*int(u)])
        b=V(rows[level][side*(int(u)+1)])
        path.append(a.lerp(b,u-int(u))+V((side*sin(theta),0,-cos(theta)))*.0047)
    # A flat woven strap with a darker bound edge and stitch line.
    bands=[]
    for j,p in enumerate(path):
        tangent=(path[min(len(path)-1,j+1)]-path[max(0,j-1)]).normalized()
        normal=V((p.x,0,p.z-.008)).normalized()
        cross=tangent.cross(normal).normalized()
        bands.append([p+cross*x+normal*lift for x,lift in
                      [(-.009,-.005),(-.009,.001),(-.007,.002),(.007,.002),(.009,.001),(.009,-.005)]])
    hood.grid(bands,lambda i,j:[TAPE,SLATE,0x21252a,SLATE,TAPE][i])
    hood.grid(bands,TAPE,flip=True)
    hood.tube([r[2] for r in bands[1:]],.00067,0x4c4f53,4)
hood.finish('WinterNeckGaiter')
face=Surface()
face.grid(skin,WHITE)
face.finish('AlpineCheek',tint=face_color)

# Pack is worn on Spine2. Its back pad sits against the parka at z=0.
parent = bpy.data.objects.new('pack_main',None)
bpy.context.scene.collection.objects.link(parent)
pack, web, accent = Surface(),Surface(),Surface()
straps = Surface()
tails={}
# A loose ripstop outer panel bows between the two compression bands.
# Keep the central patch flat and the back padding in its harness frame.
def pod(profile,color):
    ctrl = [profile[0]]+profile+[profile[-1]]
    rows = []
    for i in range(1,len(ctrl)-2):
        for t in (0,.333,.667):
            x,y,z,w,d = [.5*(2*b+(c-a)*t+(2*a-5*b+4*c-e)*t*t+(-a+3*b-3*c+e)*t**3)
                         for a,b,c,e in zip(*ctrl[i-1:i+3])]
            row = []
            for j in range(28):
                a = TAU*j/28
                u,v = power(cos(a),.69),power(sin(a),.62)
                dent = .008*exp(-((y+.119+.013*v)/.019)**2)+.007*exp(-((y-.051-.015*v)/.016)**2)
                puff = (.0023*sin(7*a+41*y)+.0018*sin(17*a-76*y))*(.5+.5*abs(u))-dent*abs(u)
                row.append((x+u*(w+puff),y+.002*sin(5*a+36*y),z+v*(d+puff)))
            rows.append(row)
    x,y,z,w,d = profile[-1]
    rows.append([(x+w*power(cos(TAU*i/28),.69),y,z+d*power(sin(TAU*i/28),.62)) for i in range(28)])
    pack.grid(rows,color,True,seal=True)

pod([(0,y,z,w,d) for y,z,w,d in [(-.247,.061,.096,.032),(-.229,.062,.139,.066),
              (-.185,.067,.160,.082),(-.119,.072,.168,.084),(.074,.069,.157,.085),
              (.169,.067,.153,.078),(.214,.059,.134,.068),(.234,.058,.081,.048)]],WHITE)
pod([(0,y,z,w,d) for y,z,w,d in [(-.189,.139,.065,.014),(-.166,.137,.116,.033),
              (-.093,.137,.126,.044),(.021,.138,.112,.042),(.095,.131,.094,.035),
              (.122,.128,.071,.021)]],0xd0d8e1)
pod([(0,y,z,w,d) for y,z,w,d in [(.13,.105,.099,.039),(.149,.104,.136,.056),
                                    (.19,.095,.134,.051),(.225,.079,.097,.043)]],0xe6eff4)
web.tube([(-.048,.202,.046),(-.054,.25,.038),(-.035,.27,.034),(.035,.27,.034),(.054,.25,.038),(.048,.202,.046)],.008,TAPE)
for s in [-1,1]:
    # A gusseted stretch pocket on each side, with a bound lip and a
    # slightly sagging compression rope. Vary the fill of the pockets.
    height = .009*s
    pocket = []
    for i in range(7):
        t = i/6
        row = []
        for j in range(11):
            v = j/10
            swell = sin(pi*v)
            h = -.194+.168*t+.018*(1-t)*swell+.016*t*(1-swell)+height*t
            side = .134+(.023+(.024+.006*s)*sin(t*2.7))*swell+.009*t
            row.append((s*(side+.003*sin(27*v+4*t)),h,.011+.122*v))
        pocket.append(row)
    web.grid(pocket,0x424c53,flip=s<0)
    web.tube(pocket[-1],.0048,LINER,6)
    web.tube([(s*.163,-.025,.047),(s*.187,-.065+height,.075),(s*.179,-.117,.093),
              (s*.165,-.129,.081)],.0026,0x9fa4a3,5)
    web.block(s*.188,-.065+height,.077,.009,.022,.014,LINER)
    # Shoulder pads reaching over both shoulders into the front harness.
    route = [(s*.088,.11,.037),(s*.124,.243,-.022),(s*.148,.279,-.093),(s*.156,.270,-.188),
             (s*.154,.222,-.265),(s*.145,.141,-.312),(s*.141,.053,-.332),(s*.140,-.03,-.336),
             (s*.160,-.106,-.327),(s*.238,-.130,-.262),(s*.246,-.149,-.118),
             (s*.168,-.158,-.008),(s*.108,-.164,.036),(s*.054,-.161,.058),(0,-.159,.065)]
    # Preserve all fastener stations while rounding the shoulders.
    control = [V(route[0])] + list(map(V,route)) + [V(route[-1])]
    route = []
    for i in range(1,len(control)-2):
        a,b,c,d = control[i-1:i+3]
        for t in (0,1/3,2/3):
            route.append((2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3)*.5)
    route.append(control[-1])
    # The webbing twists onto its side at the underarm buckle.
    strip = []
    for i,(x,y,z) in enumerate(route):
        t = min(1,max(0,(i-22)/4))
        arc = t*pi/2
        w = .032-.013*t
        strip.append([(x+u*w*cos(arc),y+u*w*sin(arc)*s,z) for u in (-1,0,1)])
    straps.grid(strip,TAPE)
    straps.grid(strip,TAPE,flip=True)
    for u in (0,2):
        # Continuous webbing runs beneath the lumbar pad. Bind each
        # half to the identical centreline on the rear jacket panel.
        straps.tube([row[u] for row in strip],.0027,SLATE,5)
    # Padded keeper at the turn under each arm. Low-contrast stitch rows.
    for k in (26,29,32):
        straps.tube(strip[k],.0033,LINER,5)
    for v in (-.012,.012):
        straps.tube([(x+s*.003,y+v,z) for x,y,z in route[26:35]],.0012,0x66717b,4)
    straps.tube([(x,y,z-.004) for x,y,z in route[12:25]],.009,LINER,5)
    straps.block(s*.143,.044,-.34,.052,.038,.019,LINER)
    straps.block(s*.143,.044,-.351,.025,.017,.005,SLATE)
    straps.block(s*.144,.144,-.318,.056,.021,.012,SLATE)
    straps.block(s*.144,.144,-.329,.033,.012,.005,ICE)
    straps.block(s*.142,-.044,-.343,.047,.032,.014,SLATE)
    straps.block(s*.142,-.044,-.352,.027,.012,.006,WHITE)
    # Curved sternum band, with a stitched face and a buried return.
    sternum=[]
    for j in range(14):
        t=j/13
        x=s*(.144-.13*t)
        y=.045-.013*t-.003*sin(pi*t)
        z=-.344-.041*sin(t*pi*.5)
        sternum.append([(x,y+a*.012,z+b*.0034) for a,b in [(1,1),(1,-1),(-1,-1),(-1,1)]])
    straps.grid(sternum,TAPE,True,flip=s>0,seal=True)
    straps.tube([p[2] for p in sternum],.0015,SLATE,5)
    # Adjustable tails anchored at the two lower ladder locks. Each
    # vertex stores its distance along the released part of the webbing.
    start=len(straps.v)
    end=[]
    length=.089+.014*s
    for j in range(12):
        t=j/11
        x=s*(.142-.019*t+.007*sin(t*pi))
        y=-.044-length*t
        z=-.355-.018*t-.004*sin(4*t)
        end.append([(x+a*.011,y,z+b*.0026+a*.005*t) for a,b in [(1,1),(1,-1),(-1,-1),(-1,1)]])
    straps.grid(end,lambda i,j:SLATE if j in (3,10) else TAPE,True,seal=True)
    for i in range(start,len(straps.v)):
        tails[i]=((i-start)//4)/11
    # Oversized diagonal pulls, snow-shedding lid, shovel pocket seams.
    web.tube([(s*x,y,z) for x,y,z in [(0,.122,.153),(.070,.115,.156),(.10,.075,.159),(.121,.013,.157),
                      (.136,-.089,.151),(.12,-.161,.146),(.075,-.192,.143),(0,-.195,.144)]],.004,TAPE)
    web.tube([(s*x,y,z) for x,y,z in [(0,.129,.16),(.11,.131,.144),(.136,.123,.093),
              (.149,.10,.067),(.164,-.06,.065),(.159,-.161,.062),(.116,-.215,.063)]],.005,LINER)
    web.tube([(s*.048,.127,.163),(s*.054,.113,.178),(s*.072,.079,.18)],.0037,GREY)
    accent.block(s*.073,.074,.181,.011,.028,.008,WHITE)
    for y in (-.119,.051):
        for dy in (-.012,.012):
            web.tube([(s*x,y+dy,z) for x,z in [(.14,.025),(.171,.061),(.167,.122),(.124,.149),(.09,.163)]],.005,LINER,4)
        web.block(s*.124,y,.157,.051,.033,.013,LINER)
        web.block(s*.124,y,.165,.028,.021,.006,SLATE)
        accent.block(s*.124,y,.169,.019,.009,.003,WHITE)
    for y in (-.149,-.117,-.085):
        web.block(s*.058,y,.179,.024,.008,.006,SLATE)
    # Crossed cords for external gear storage.
    web.tube([(s*.056,-.145,.18),(-s*.056,-.116,.185),(s*.056,-.085,.184)],.0024,GREY)
straps.block(0,.032,-.381,.056,.038,.018,LINER)
straps.block(.007,.032,-.391,.025,.020,.006,SLATE)
# Woven patch with a broken ridge line and a small embroidered number.
web.block(.008,-.012,.181,.109,.064,.009,0x465465)
web.block(.008,-.012,.186,.103,.058,.003,0x273748,.0006)
web.tube([(x,y,.189) for x,y in [(-.038,-.021),(-.021,.006),(-.016,.002),(-.012,.009),
                                   (.005,-.016),(.011,-.021)]],.0019,0xd1c8b2,5)
web.tube([(-.028,-.021,.189),(-.019,-.009,.189),(-.013,-.016,.189),(-.008,-.009,.189),
          (.001,-.021,.189)],.0014,0x718491,5)
web.block(.008,-.032,.189,.085,.0026,.002,0xb87943,.0004)
for x,y,w,h in [(-.023,-.007,.012,.073),(-.041,-.018,.049,.011),(-.059,.002,.012,.046),
                  (.024,.022,.044,.012),(.041,.007,.012,.034),(.025,-.007,.044,.011),
                  (.008,-.025,.012,.039),(.024,-.039,.045,.011)]:
    web.block(.035+x*.327,y*.346-.007,.189,w*.309,h*.346,.0025,0xbdb9ac,.0004)
web.block(0,.168,.161,.095,.009,.006,ICE)
harness=straps.finish('ShoulderHarness','ShoulderWebbing')
tail=harness.data.attributes.new('_TAIL','FLOAT','POINT')
for i,value in tails.items():
    tail.data[i].value=value
pack.finish('Pod','PackPrimary',parent)
web.finish('Harness','Webbing',parent)
accent.finish('Enamel','PackAccent',parent)

# A tapered composite pole with a floating crown and six open basket slots.
# Its tip is 1.18 m below the palm, matching the terrain contact constraint.
pole, paint = Surface(), Surface()
pivot = bpy.data.objects.new('TourPole',None)
bpy.context.scene.collection.objects.link(pivot)
def shaft(mesh, profile, tint, sides=16):
    mesh.body([(0,y,0,r,r) for y,r in profile],tint,sides,1)
shaft(pole,[(-1.18,.0034),(-1.171,.0047),(-1.154,.0054),(-1.124,.0064)],0xc0cccf)
shaft(pole,[(-1.142,.006),(-1.138,.007),(-1.067,.009),(-1.047,.012),(-1.024,.007)],0x24272c)
shaft(paint,[(-1.123,.0078),(-1.112,.008),(-1.109,.0083)],WHITE)
shaft(pole,[(-1.044,.0057),(-.282,.008),(-.083,.009)],0x343941)
shaft(pole,[(-.115,.011),(-.106,.014),(-.089,.015),(-.079,.02),(-.074,.021),(-.068,.017),
            (.036,.016),(.061,.021),(.068,.021),(.072,.017),(.073,.008)],0x292b30,24)
for h,r in [(-.174,.0088),(-.186,.0088),(-.294,.0082),(.062,.0215)]:
    shaft(paint,[(h-.002,r-.0003),(h,r),(h+.005,r),(h+.006,r-.0003)],WHITE)
# Crescent-shaped cutouts, bevel on both lips. Weld the radial web into
# the tapered collar so the holes still read under foreshortening.
def crown(a, r, h):
    return (.86*r*cos(a),-1.042+h-4.7*r*r+.0025*cos(3*a),r*sin(a)*(1+.15*sin(a)))
angles = [TAU*i/60 for i in range(60)]
profile=[(.021,.002),(.021,-.002),(.022,-.0035),(.032,-.0035),(.034,-.002),
         (.034,.002),(.031,.0035),(.023,.0035),(.021,.002)]
pole.grid([[crown(a,r,h) for a in angles] for r,h in profile],
          lambda i,j: 0x424850 if j==6 else TAPE,True)
for i in range(3):
    a=i*TAU/3
    rows=[]
    for r,w in [(.007,.0056),(.014,.0056),(.018,.004),(.021,.0062),(.028,.009)]:
        rows.append([crown(a+w/r*power(cos(b),.57),r,.0035*power(sin(b),.59)) for b in (TAU*j/8 for j in range(8))])
    pole.grid(rows,TAPE,True,seal=True)
pole.finish('Shaft','CarbonFibre',pivot)
paint.finish('Collars','PoleAccent',pivot)

# Grip coordinates are centred at the pole pivot. The wrist remains connected
# to the articulated sleeve, even during independent pole plants.
for s,name in [(-1,'GripLeft'),(1,'GripRight')]:
    glove = Surface()
    # Cross sections over a closed fist. The front of the palm is
    # compressed by the grip. Pad the heel of the hand near the wrist.
    def palm_pad(t,a):
        q=2*t-1
        bulge=sqrt(max(.018,1-abs(q)**3.15))
        pleat=.0019*sin(3*a+11*t)*sin(pi*t)**2-.003*exp(-((t-.26-.08*sin(a))/.058)**2)
        w=.047*bulge+pleat
        d=.024*bulge+pleat
        x=.007+.005*sin(pi*t)+w*power(cos(a),.83)
        y=-.047+.1*t+.0023*sin(3*a)*bulge
        # Wrap the palm around the back of the handle, with a concave
        # bearing surface instead of burying the grip inside the hand.
        z=.037+.007*bulge+d*power(sin(a),.82)-.015*(x/.056)**2
        return (s*x,y,z)
    glove.grid([[palm_pad(t/16,k*TAU/22) for k in range(22)] for t in range(17)],
               lambda i,j:0x694a34 if 10<=i<16 and 3<j<14 else TAPE,True,s<0,seal=True)
    # Each finger wraps the grip on a slightly different arc. The tip tucks
    # against the palm while the rubberised seam follows the outer knuckle.
    relaxation = {}
    hide = {}
    for j in range(4):
        first = len(glove.v)
        y=[.038,.011,-.012,-.033][j]
        r=[.014,.014,.0135,.012][j]
        length=[2.71,2.95,2.72,2.29][j]
        def finger(t,a):
            # Proximal and intermediate phalanges form short straight
            # runs. Compress the leather over the web and both creases.
            theta=-.41+length*(t+.022*sin(4*pi*t-.64)+.012*sin(2*pi*t+j))
            roundness=sqrt(max(.012,1.-max(0,(t-.77)/.232)**2))
            joint=exp(-((t-.355)/.081)**2)+.86*exp(-((t-.643)/.092)**2)
            pad=r*roundness*(1-.22*t+.135*joint+.032*sin(a*3+32*t+j))
            radius=.036+.009*exp(-((t-.23)/.18)**2)+.0028*cos(t*13+j*.36)+.0012*sin(a*3+9*t)
            fold=exp(-((t-.49-.014*sin(3*a))/.051)**2)+.82*exp(-((t-.239)/.044)**2)
            pad*=1.-.168*fold
            d=radius+pad*power(cos(a),.69)*1.02-.006*t-.0014*j
            # The index finger bears on the top of the grip. The little
            # finger folds under its neighbour at the second joint.
            bend=[.0048,-.003,-.004,.003][j]*sin(t*pi)
            return (s*d*cos(theta),y-.006*t+bend+.0016*sin(6*t+j)-pad*power(sin(a),.82),-d*sin(theta))
        for k in range(23):
            t=k/22
            for i in range(14):
                a=TAU*i/14
                wear=(.48+.52*max(0,cos(a))**.62)*(.85+.15*cos(3.9*t+j*.41))
                grain=.034*sin(i*1.27+31*t)+.039*cos(28*t-j*8-a*3)
                shade=.25*exp(-((t-.49)/.047)**2)+.22*exp(-((t-.245)/.05)**2)
                u=max(.22,min(1.05,wear-shade+grain))
                hide[first+k*14+i]=(int(150*u)<<16)+(int(109*u)<<8)+int(77*u)
        glove.grid([[finger(k/22,i*TAU/14) for i in range(14)] for k in range(23)],
                   0x78503a,True,s>0,seal=True)
        glove.tube([finger(k/18,1.12) for k in range(3,17)],.00106,0xae8161,5)
        for k in [4.3,8.84]:
            glove.tube([finger(k/18,a) for a in [-1,-.55,.12,.62,1.08]],.0011,0x4b3829,5)
        # Ease at the middle and distal joints, retaining contact at the
        # palm. The sewing and the leather share this deformation.
        for index in range(first,len(glove.v)):
            x,depth,h = glove.v[index]
            heading = atan2(depth,s*x)
            t = min(1,max(0,(heading+.41)/length))
            relief = t*t*(1.33-.33*t)
            a = heading-relief*(.33+.125*j)
            d = sqrt(x*x+depth*depth)+relief*(.018+.004*j)
            relaxation[index] = (s*d*cos(a),d*sin(a),h+relief*(.005-.004*j))
    # Sweep the opposed thumb at constant angular intervals. Flatten
    # the contact patch against the index finger and round the distal
    # end. The coloured welt is sewn to the same section of leather.
    def thumb(t,a):
        theta=-.87+2.121*t
        y=-.02+.057*(1-(1-t)**2.18)
        fold=exp(-((t-.51-.016*sin(2*a))/.068)**2)
        cap=sqrt(max(.01,1-max(0,(t-.794)/.207)**2))
        w=(.022-.006*t-.0027*fold+.00078*sin(4*a+19*t))*cap
        rr=.042+.0037*sin(t*pi)-.012*(1-t)**5
        d=rr+w*power(cos(a),.83)
        # The thumb rises from the heel of the palm, then curls inward.
        tilt=.89*(1.-t)**1.18
        h=w*power(sin(a),.81)
        return (-s*(d*cos(theta)-sin(tilt)*sin(theta)*h),y+cos(tilt)*h,
                -d*sin(theta)-sin(tilt)*cos(theta)*h)
    offset=len(glove.v)
    for k in range(22):
        t=k/21
        for i in range(16):
            a=TAU*i/16
            grain=.063*sin(5*a+19*t)+.048*sin(5*t+2*a)
            crease=.39*exp(-((t-.51)/.055)**2)
            u=max(.31,.78+.23*cos(a)-crease+grain)
            hide[offset+k*16+i]=sum(int(c*u)<<shift for c,shift in zip((150,108,77),(16,8,0)))
    glove.grid([[thumb(k/21,i*TAU/16) for i in range(16)] for k in range(22)],
               0x875e43,True,s>0,seal=True)
    glove.tube([thumb(k/21,.84) for k in range(4,21)],.00114,0xab8665,5)
    glove.tube([thumb(.515,i*.24) for i in range(-5,4)],.00094,0x483023,4)
    for a in (.44,2.55):
        glove.tube([palm_pad(j/16,a-.11*sin(j*.31)) for j in range(2,16)],.00117,SLATE,5)
    glove.tube([(s*.032,-.018,.052),(s*.006,-.033,.072),(-s*.036,-.051,.046),
                (-s*.048,-.034,.015),(-s*.03,-.029,-.007)],.005,LINER,7)
    # Knuckle guard with padding over each metacarpal. Keep its
    # outer lip close to the palm as it curves around the index.
    def guard(t,a):
        pad=sqrt(max(.02,1-abs(2*t-1)**3))
        crest=cos((t-.09)*TAU*3.53+.41*sin(a))
        w=.012*pad*(1+.139*crest)
        x=.043+.007*sin(t*pi)+w*power(cos(a),.67)
        return (s*x,-.037+.076*t,.01+.021*pad*power(sin(a),.75)-.005*t)
    glove.grid([[guard(t/19,i*TAU/12) for i in range(12)] for t in range(20)],
               lambda i,j:0x282e36 if j%5!=3 else 0x171d25,True,s<0,seal=True)
    glove.tube([guard(k/19,.76) for k in range(2,19)],.00122,0x777778,5)
    glove.tube([(s*.043,.022,.047),(s*.024,.026,.067),(-s*.008,.026,.069),
                (-s*.038,.014,.04)],.0065,0x181c22,8)
    glove.block(s*.033,.025,.06,.026,.011,.015,0x72706a,.003)
    # The pole loop lies over the side of the wrist and returns under
    # the palm. It moves with the pole rather than sliding up the sleeve.
    loop=[(s*x,y,z) for x,y,z in [(.009,.05,.022),(.037,.044,.049),(.05,.024,.065),
      (.054,-.009,.076),(.042,-.047,.079),(.009,-.056,.074),(-.03,-.054,.061),
      (-.043,-.032,.041),(-.033,-.006,.012)]]
    glove.tube(loop,[.006,.006,.007,.007,.008,.007,.006,.006,.005],0x252629,7)
    glove.tube([(x+s*.005,y+.001,z+.002) for x,y,z in loop[1:5]],.0017,0xb2a796)
    # Squeeze the lining against the tapered grip. Include the welt and
    # the bases of the fingers. Move both shape keys by the same offset
    # so the release arc remains continuous from the contact patch.
    for index,(x,z,h) in enumerate(glove.v):
        r=sqrt(x*x+z*z)
        minimum=.0177+.0046*min(1,max(0,(h-.033)/.025))
        if r>=minimum:
            continue
        dx,dz=x*(minimum/r-1),z*(minimum/r-1)
        glove.v[index]=(x+dx,z+dz,h)
        if index in relaxation:
            u,v,y=relaxation[index]
            relaxation[index]=(u+dx,v+dz,y)
    # Bake the worn edges into existing vertex colours. Keep the cuff,
    # thumb and stitching finishes authored above.
    pigment={v:c for face,c in zip(glove.f,glove.tint) for v in face}
    pigment.update(hide)
    grip = glove.finish(name,'Glove'+name,tint=pigment.__getitem__)
    grip.shape_key_add(name="Basis")
    soft = grip.shape_key_add(name="Release")
    for index,location in relaxation.items():
        soft.data[index].co = location

# Separate the lug, wing, rail and heelpiece by material and shape. Everything
# shares one attachment space and one draw call per foot. The ski is at .018 m.
boot = Surface()
CUFF,PEARL,STEEL,SOLE,ORANGE = 0x445364,0xb5bdc0,0x77828b,0x151c22,0xf16126
def case(rows,color,n=24,p=.65):
    boot.body([(0,y,z,w,d) for y,z,w,d in rows],color,n,p)
case([(.016,0,.05,.243),(.021,0,.052,.249),(.03,0,.051,.249),
      (.032,0,.05,.236)],SOLE,24,.48)
case([(.028,.002,.061,.164),(.04,.002,.064,.166),(.048,.002,.064,.162)],STEEL,22,.6)
case([(.043,.004,.061,.166),(.052,.004,.065,.164),(.057,.006,.065,.155),
      (.064,.006,.063,.154)],SOLE,24,.58)
# Lower overlap shell. Break the toe line into a low rounded nose, instep,
# instep hinge and a forward-leaning cuff.
case([(.059,.006,.064,.155),(.073,.004,.066,.156),(.083,.003,.066,.152),
      (.092,.002,.065,.145),(.104,.004,.064,.129),(.109,.021,.063,.112),
      (.127,.038,.063,.092),(.15,.046,.062,.082),(.176,.047,.067,.075),
      (.214,.039,.065,.074)],CUFF,32,.76)
case([(.14,.052,.068,.083),(.155,.055,.073,.084),(.191,.048,.072,.082),
      (.224,.041,.076,.085),(.26,.029,.078,.085),(.279,.024,.078,.088)],TAPE)
case([(.218,.039,.078,.087),(.221,.039,.079,.089),
      (.25,.031,.081,.09),(.253,.03,.078,.087)],0x35404c,24)
case([(.253,.021,.071,.083),(.285,.012,.078,.084),(.297,.01,.073,.08)],LINER)
# Hard toe piece with two pivot barrels and a recessed adjustment track.
case([(.025,-.209,.045,.056),(.032,-.207,.051,.064),(.044,-.207,.051,.064),
      (.048,-.206,.047,.062)],0x21272f,20,.54)
case([(.046,-.217,.044,.056),(.05,-.214,.045,.058),(.061,-.209,.042,.052),
      (.083,-.204,.033,.044),(.091,-.206,.025,.028)],0x222a34,22,.63)
case([(.084,-.206,.027,.035),(.09,-.205,.027,.033),
      (.095,-.207,.021,.03),(.097,-.208,.017,.024)],LINER,16,.5)
boot.block(0,.097,-.212,.019,.002,.029,0x8a9d9f)
for i in range(3):
    boot.block(0,.099,-.219+i*.008,.014,.0015,.002,SOLE)
for s in [-1,1]:
    boot.body([(s*x,y,z,w,d) for x,y,z,w,d in [
        (.041,.033,-.18,.022,.047),(.05,.043,-.166,.022,.047),(.054,.067,-.149,.021,.042),
        (.054,.076,-.145,.02,.036),(.051,.085,-.149,.014,.027)]],0x252d36,18,.72)
    boot.tube([(s*.034,.059,-.187),(s*.047,.069,-.168),(s*.059,.077,-.146),
               (s*.063,.074,-.13),(s*.064,.07,-.122)],[.013,.016,.016,.014,.007],PEARL,10)
    boot.tube([(s*.041,.046,-.249),(s*.033,.06,-.243),(s*.029,.072,-.231),
               (s*.024,.087,-.212),(s*.036,.083,-.178),(s*.05,.082,-.149)],.005,ORANGE,8)
    boot.body([(s*.056,y,-.149,r,r) for y,r in
              [(.08,.011),(.091,.012),(.094,.009)]],STEEL,12,1)
    boot.block(s*.056,.094,-.149,.012,.001,.002,SOLE)
    boot.tube([(s*.051,.039,-.113),(s*.066,.044,-.06),
               (s*.07,.049,.027),(s*.069,.048,.092)],.005,STEEL,8)
    # Cuff hinge, outer spine and boot board.
    boot.tube([(s*.067,.155,.037),(s*.074,.155,.037),(s*.077,.155,.037)],
              [.017,.017,.015],STEEL,16)
    boot.tube([(s*.076,.155,.037),(s*.078,.155,.037)],.007,TAPE,10)
    boot.tube([(s*.066,.096,.077),(s*.061,.123,.086),(s*.065,.149,.082),
               (s*.06,.202,.09),(s*.062,.247,.074)],.007,CUFF,7)
    boot.block(s*.054,.052,.129,.018,.035,.077,TAPE)
    boot.tube([(s*.051,.048,.11),(s*.065,.05,.135),(s*.068,.065,.188),
               (s*.065,.062,.203)],.006,PEARL,7)
# Steel wire bails, ladder and cam levers running along the outside of the
# boot, shaped as flat forged tabs with a raised thumb catch.
for y,z,w in [(.098,-.104,.065),(.129,-.052,.064),(.184,-.035,.071),(.225,-.047,.075)]:
    boot.tube([(-w,y-.012,z+.06),(-w,y-.007,z+.031),(-w*.91,y-.004,z+.016),
               (-w*.72,y-.001,z+.005),(-w*.51,y,z),(.012,y,z-.004),(.037,y,z),
               (w*.8,y+.001,z+.009),(w*.93,y+.002,z+.022),(w,y+.003,z+.038)],.0105,0x212932,10)
    for j in [-1,1]:
        boot.tube([(-w,y-.007+j*.006,z+.024),(-w*.81,y-.003+j*.006,z+.001),
                   (-.03,y+j*.006,z-.011),(.007,y+j*.006,z-.014),
                   (.037,y+j*.006,z-.01),(w*.79,y+j*.006,z+.003)],.0025,PEARL,6)
    for i in range(3):
        boot.tube([(.026+i*.01,y-.011,z-.012+i*.003),
                   (.026+i*.01,y+.011,z-.012+i*.003)],.004,STEEL,6)
    boot.block(-w-.002,y-.004,z+.032,.017,.021,.05,0x303740,.004)
    boot.block(-w-.01,y-.005,z+.041,.009,.016,.055,ORANGE,.003)
    boot.block(-w-.015,y-.005,z+.044,.002,.007,.031,0xac411b,.001)
    boot.tube([(-w-.012,y-.005,z+.022),(-w-.018,y-.005,z+.022)],.005,PEARL,10)
# A defined toe stop sits ahead of the tapered front housing. Its plinth,
# release screw and top bridge read separately from the front of the boot.
case([(.015,-.284,.041,.049),(.024,-.283,.044,.055),
      (.033,-.282,.041,.053),(.038,-.28,.039,.043)],SOLE,20,.59)
case([(.032,-.267,.037,.058),(.04,-.265,.041,.058),(.063,-.259,.037,.053),
      (.076,-.254,.033,.045),(.083,-.248,.031,.039)],PEARL,18,.68)
boot.block(0,.071,-.292,.038,.029,.023,SOLE,.004)
boot.tube([(0,.07,-.299),(0,.07,-.305)],.007,STEEL,12)
boot.block(0,.087,-.253,.036,.009,.038,0xd84918)
# Exposed bridge and spring pivots above the front lug. Dark anti-friction
# pad underneath separates the aluminium cheeks from the PU toe box.
boot.block(0,.085,-.174,.102,.012,.026,LINER)
boot.block(0,.097,-.187,.084,.016,.028,0xc95723,.004)
boot.block(0,.108,-.186,.037,.007,.019,0x3d4041)
for s in (-1,1):
    boot.body([(s*x,y,z,w,d) for x,y,z,w,d in [
        (.055,.071,-.159,.021,.036),(.059,.082,-.151,.021,.035),(.057,.101,-.154,.018,.028),
        (.047,.109,-.164,.015,.022),(.042,.112,-.171,.012,.018)]],0xd5deda,16,.7)
    boot.tube([(s*.053,.106,-.162),(s*.052,.115,-.164)],.009,0x303436,10)
    boot.tube([(s*.051,.113,-.164),(s*.051,.117,-.164)],.005,STEEL,8)
    boot.tube([(s*.066,.087,-.134),(s*.07,.095,-.152),(s*.048,.108,-.177),
               (s*.034,.103,-.192)],.0057,ORANGE,9)
for s in (-1,1):
    boot.tube([(s*.044,.044,-.284),(s*.037,.069,-.278),
               (s*.033,.083,-.26),(s*.032,.084,-.243),(s*.041,.069,-.199)],
               [.005,.007,.007,.006,.004],LINER,9)
# Heel lever and the end of its slotted rail.
case([(.031,.198,.046,.069),(.046,.2,.052,.067),(.062,.193,.05,.06),
      (.098,.179,.043,.048),(.121,.169,.041,.032),(.128,.174,.035,.027)],SOLE,20,.63)
for s in (-1,1):
    boot.tube([(s*.05,.048,.217),(s*.046,.066,.209),(s*.042,.081,.194),
               (s*.038,.105,.179),(s*.036,.115,.161)],.012,STEEL,9)
    boot.tube([(s*.036,.114,.163),(s*.038,.135,.193),(s*.034,.142,.214)],.009,TAPE,8)
boot.block(0,.144,.217,.085,.024,.035,CUFF,.005)
boot.block(0,.151,.216,.068,.014,.018,ORANGE)
boot.finish('HardShell','BootShell')

# The wrist strap, palm and thumb are rigid in hand space. The four padded
# fingers have distinct arcs and carry a joint ID all the way to the seam.
for side,name in [(-1,'GloveL'),(1,'GloveR')]:
    mitt = Surface()
    pigment, digit = {}, {}
    def palm(t,a):
        x=.628+.151*t
        edge=max(0,(t-.73)/.285)
        roundness=sqrt(max(.048,1-edge*edge))
        w=(.051-.018*t+.004*cos(7*t))*roundness
        d=(.056-.003*t+.008*exp(-((t-.13)/.22)**2))*roundness
        wrinkle=.0027*cos(31*t+1.2*sin(3*a))+.0015*sin(12*t-6*a)
        y=1.477-.006*t-.009*t*t+(w+wrinkle)*power(cos(a),.74)
        z=.055-.005*t-(d+wrinkle)*side*power(sin(a),.85)
        return (side*x,y,z)
    for j in range(18):
        for k in range(20):
            a=TAU*k/20
            # Suede wraps onto the thumb side. A soft stripe of nylon
            # runs along the back of the hand.
            pigment[j*20+k]=(0x775139 if j>7 and cos(a)<-.2 else
                0x20252c if j<7 else 0x343940 if cos(a)>.31 else 0x282b30)
    mitt.grid([[palm(j/17,k*TAU/20) for k in range(20)] for j in range(18)],TAPE,True,seal=True)
    # Flexible leather bellows under the knuckle ridge and the fingertip
    # return. Keep the sewing attached as the glove opens and closes.
    for i in range(4):
        first=len(mitt.v)
        reach=[.072,.081,.076,.061][i]
        radius=[.0143,.0146,.0138,.0126][i]
        root=.746-.001*i
        def finger(t,a):
            bend=[1.21,1.37,1.49,1.61][i]
            # Integral of an arc, with extra bending after each joint.
            arch=bend*(.76*t+.24*t*t)
            x=root+reach*(.86*sin(arch)/bend+.14*t)
            y=1.475-.0017*i-reach*(.94*(1-cos(arch))/bend+.06*t)
            z=.013+.0251*i+.0032*sin(t*pi)+(.0028*i-.0025)*t
            pad=radius*sqrt(max(.007,1-max(0,(t-.79)/.211)**2))
            pleat=exp(-((t-.395)/.052)**2)+.91*exp(-((t-.68)/.056)**2)
            pad*=1.08-.14*t-.14*pleat+.035*cos(23*t+i+.72*sin(a*3))
            h=pad*power(cos(a),.73)
            return (side*(x+sin(arch)*h),y+cos(arch)*h,z-side*pad*power(sin(a),.82)*.91)
        for j in range(17):
            t=j/16
            for k in range(12):
                a=TAU*k/12
                wear=.87+.08*sin(9*t+i*1.7)+.05*cos(3*a+17*t)
                wear-=.28*exp(-((t-.395)/.061)**2)+.24*exp(-((t-.68)/.065)**2)
                tone=(145,104,72) if cos(a)<-.2 or t>.81 else (58,63,72)
                pigment[first+j*12+k]=sum(int(c*wear)<<shift for c,shift in zip(tone,[16,8,0]))
        mitt.grid([[finger(j/16,k*TAU/12) for k in range(12)] for j in range(17)],TAPE,True,seal=True)
        mitt.tube([finger(j/16,side*1.11) for j in range(1,15)],.00114,0x94816a,5)
        for t in [.386,.68]:
            mitt.tube([finger(t,a) for a in [-1.02,-.55,-.09,.53,1.05]],.00117,0x191c23,5)
        for v in range(first,len(mitt.v)):
            digit[v]=i+1
    mitt.tube([(side*x,y,z) for x,y,z in [
        (.688,1.466,.039),(.702,1.462,.019),(.714,1.45,.002),(.724,1.435,-.008),
        (.736,1.42,-.011),(.746,1.411,-.008),(.754,1.404,-.001),
        (.758,1.401,.007),(.759,1.4,.011)]],
        [.024,.024,.022,.02,.019,.0174,.016,.011,.004],0x614434,14)
    mitt.tube([(side*x,y,z) for x,y,z in [(.702,1.466,.001),(.719,1.449,-.015),
               (.733,1.427,-.027),(.747,1.411,-.024),(.76,1.403,-.012)]],.00165,0x9b8065,6)
    # Continuous bound wrist strap with a recessed buckle and keeper.
    def wrist(t,a,extra):
        x,y,z=palm(t,a)
        return x,y+cos(a)*extra,z-side*sin(a)*extra
    mitt.grid([[wrist(t,k*TAU/24,d) for k in range(24)]
        for t,d in [(.264,-.003),(.27,.004),(.31,.005),(.411,.006),(.445,.003),(.45,-.002)]],
        lambda k,j:0x333940 if j==3 else 0x10151a,True)
    mitt.block(side*.681,1.526,.061,.028,.01,.039,LINER,.0028)
    mitt.block(side*.681,1.531,.061,.021,.003,.029,0x4b535b)
    mitt.block(side*.681,1.533,.058,.015,.002,.012,0x22272b)
    mitt.tube([wrist(.453+.026*cos(3*a),a,.0011) for a in [j*.14-1.54 for j in range(23)]],.0014,0x8f8678,5)
    # Three individual padded ridges share the hand transform. Keep them
    # behind the line where the bases of the fingers begin to move.
    for j in range(3):
        mitt.tube([wrist(.515+j*.062+.046*cos(a),a,.001) for a in [k*.21-1.05 for k in range(11)]],
                   [.0018,.0032,.004,.0046,.0048,.005,.0048,.0046,.004,.0032,.0018],0x27292c,7)
    ink={v:c for face,c in zip(mitt.f,mitt.tint) for v in face}
    obj=mitt.finish(name,tint=lambda v:pigment.get(v,ink[v]))
    group=obj.data.attributes.new('_DIGIT','FLOAT','POINT')
    for v,value in digit.items():
        group.data[v].value=value

bpy.ops.export_scene.gltf(filepath=str(OUT),export_format='GLB',export_yup=True,
                         export_vertex_color='ACTIVE',export_attributes=True,export_animations=False)
