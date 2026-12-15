"""Build OpenSki's architectural kit. Run with Blender -b --factory-startup -P scripts/build_alpine_architecture.py.
Coordinates in metres, Y up, public entrance faces +Z. Tiling material UVs are in metres.
"""
from pathlib import Path
from math import atan2, cos, sin, hypot, pi, exp

import bpy
from mathutils import Vector, Euler

OUT = Path(__file__).resolve().parents[1] / "public" / "models"
bpy.ops.wm.read_factory_settings(use_empty=True)

# Use vertex pigment for the paint, weathered steel, fascia, handrails and snow.
# Four material slots per building, independent of the number of components.
SLOTS = [("AlpineFinish", .53, .16), ("AlpineCedar", .79, .0),
         ("AlpineMasonry", .89, .0), ("AlpineGlass", .19, .42)]
MATS = []
for name, roughness, metallic in SLOTS:
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    MATS.append(m)

CEDAR = (1, 0xC7864C)
OAK = (1, 0x74432A)
STONE = (2, 0x8F9090)
GLASS = (3, 0x355363)
STEEL = (0, 0x29333D)
TRIM = (0, 0x58606A)
SNOW = (0, 0xEDF5FA)
RED = (0, 0xCF3626)
GOLD = (0, 0xF3B040)
LIGHT = (0, 0xFFD997)
WHITE = (0, 0xC5CDD0)


class Kit:
    def __init__(self):
        self.vertices, self.faces, self.paint, self.uv = [], [], [], []

    def face(self, points, paint):
        # Per-face metric projection. Keep timber grain running along the long axis.
        v = [Vector(pt) for pt in points]
        a = v[1] - v[0]
        b = v[-1] - v[0]
        if b.length > a.length and paint[0] == 1:
            a, b = b, -a
        u = a.normalized()
        w = (b - u * u.dot(b)).normalized()
        if paint==GLASS:
            # Every window has its own sill and header, independent of the
            # station altitude. A continuous curtain wall has many bays.
            across=Vector((a.x,0,a.z))
            if across.length<.001:
                across=Vector((b.x,0,b.z))
            across.normalize()
            left=min(p.dot(across) for p in v)
            width=max(.01,max(p.dot(across) for p in v)-left)
            floor=min(p.y for p in v)
            h=max(.01,max(p.y for p in v)-floor)
            bays=8 if abs(width-11.94)<.002 else 12 if abs(width-19.9)<.002 else max(1,round(width/2.6))
            floors=max(1,round(h/3.85))
            # Whole-tile offsets name the room; fract(uv) is still the
            # exact pane coordinate. Repeating [0,1] for every separate
            # window previously copied the same blind to an entire facade.
            col=round(left/2.59)
            level=round(floor/3.37)
            self.uv.extend((col+(p.dot(across)-left)*bays/width,level+(p.y-floor)*floors/h) for p in v)
        else:
            self.uv.extend((p.dot(u), p.dot(w)) for p in v)
        idx = len(self.vertices)
        self.vertices.extend((p.x, -p.z, p.y) for p in v)
        self.faces.append(tuple(range(idx, idx + len(v))))
        self.paint.append(paint)

    def box(self, paint, x, y, z, width, height, depth, pitch=0, roll=0):
        rot = Euler((pitch, 0, roll)).to_matrix()
        origin = Vector((x, y, z))
        if paint == SNOW and min(width,depth)>3:
            # Wind-packed roof mantle and a rolled lip. No coplanar snow slab.
            nx,nz = max(5,round(width/.82)),max(5,round(depth/1.35))
            # Wind redistributes snow between rafters. Local thaw
            # under a drift breaks sections off the downwind eave.
            phase=width*.73+origin.z*.28+pitch*1.79
            scours=[]
            for j in range(max(2,round(width*.23))):
                m=sin(13.73*j+phase)
                x=width*((j+.51+m*.37)/max(2,round(width*.23))-.5)
                scours.append((x,.38+.84*(.5+.5*cos(4.4*j+phase)),.71+.29*m))
            def runoff(x):
                return min(1.,sum(k*exp(-((x-u)/w)**2) for u,w,k in scours))
            def sample(i,k):
                u,v = i/nx-.5,k/nz-.5
                a,b = u*width,v*depth
                h = .043*sin(a*1.32+b*.77)+.026*cos(b*2.3+a*.64)+.054*cos(a*.43-b*.4)
                edge = min(i,k,nx-i,nz-k)
                drift=.57+.27*sin(a*1.08-b*.3)+.15*sin(b*3.13+a*2.46)+.12*cos(5.9*a)
                if k==0 or k==nz:
                    melt=runoff(a)
                    bank=.109*sin(phase+.45*a)+.075*cos(2.18*a+phase)
                    b+=(2*v)*(.4*drift+bank-.073-.223*melt)
                    h+=.165*drift+.51*bank-.121*melt
                if i==0 or i==nx:
                    a+=(2*u)*(.23*drift-.09)
                return origin+rot@Vector((a,height*.5+h+.135*min(edge,1),b))
            rows = [[sample(i,k) for i in range(nx+1)] for k in range(nz+1)]
            for k in range(nz):
                for i in range(nx):
                    self.face((rows[k][i],rows[k+1][i],rows[k+1][i+1],rows[k][i+1]),paint)
            for rim in (rows[0], [r[-1] for r in rows], rows[-1][::-1],[r[0] for r in rows[::-1]]):
                normal = (rim[1]-rim[0]).cross(rot@Vector((0,1,0))).normalized()
                edge = [a-normal*.043-rot@Vector((0,.084,0)) for a in rim]
                under=[]
                for i,a in enumerate(edge):
                    run=runoff(a.x)
                    scallop=.42*sin(a.x*3.44+phase)+.26*cos(a.z*5.11+a.x*.58)
                    roll=.151+(.068+.093*scallop)*(1.-run)-.073*run
                    under.append(a+normal*(.066-.022*scallop)-rot@Vector((0,roll,0)))
                for i in range(len(rim)-1):
                    for high,low in ((rim,edge),(edge,under)):
                        self.face((high[i],high[i+1],low[i+1],low[i]),paint)
            return
        v = [origin + rot @ Vector((i*width/2, j*height/2, k*depth/2))
             for k in (-1, 1) for j in (-1, 1) for i in (-1, 1)]
        for ids in ((0,2,3,1), (4,5,7,6), (0,4,6,2), (1,3,7,5), (0,1,5,4), (2,6,7,3)):
            self.face([v[i] for i in ids], paint)

    def railing(self, x, y, z, width, color):
        for dy in (.23, .54, .84, 1.08):
            self.box(color, x, y + dy, z, width, .047 if dy < 1 else .095, .085)
        n = int(width / 1.25) + 1
        for i in range(n + 1):
            self.box(color, x + width*(i/n - .5), y+.55, z, .075, 1.1, .085)

    def export(self, stem):
        mesh = bpy.data.meshes.new(stem)
        mesh.from_pydata(self.vertices, [], self.faces)
        for m in MATS:
            mesh.materials.append(m)
        uv = mesh.uv_layers.new(name='UVMap')
        colors = mesh.color_attributes.new(name='Pigment', type='BYTE_COLOR', domain='CORNER')
        for face, (slot, rgb) in zip(mesh.polygons, self.paint):
            face.material_index = slot
            color = tuple(((rgb >> shift) & 255) / 255 for shift in (16, 8, 0)) + (1.,)
            for i in face.loop_indices:
                colors.data[i].color_srgb = color
                uv.data[i].uv = self.uv[i]
        mesh.update()
        # Smooth adjacent mantle faces without smoothing the underlying metal.
        accum = {}
        for f,paint in zip(mesh.polygons,self.paint):
            if paint == SNOW and f.normal.z>.64:
                f.use_smooth = True
                for k in f.vertices:
                    key = tuple(mesh.vertices[k].co)
                    accum[key] = accum.get(key,Vector((0,0,0))) + f.normal
        normals = [accum.get(tuple(v.co), Vector((0,0,0))).normalized() for v in mesh.vertices]
        mesh.normals_split_custom_set_from_vertices(normals)
        obj = bpy.data.objects.new(stem, mesh)
        bpy.context.scene.collection.objects.link(obj)
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        path = OUT / (stem + '.glb')
        bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, export_format='GLB',
                                  export_vertex_color='ACTIVE', export_normals=True, export_yup=True)
        mesh.calc_loop_triangles()
        print(stem, len(mesh.loop_triangles), 'triangles', path.stat().st_size, 'bytes')
        bpy.data.objects.remove(obj, do_unlink=True)


def lodge(stem, width, depth, bays, floors, rise):
    kit = Kit()
    box = kit.box
    x, z = width/2, depth/2
    eave = floors*3.85 + .7
    bay = width / bays
    box(STONE, 0, -6.45, 0, width+.3, 14.8, depth+.3)
    box(CEDAR, 0, (eave+.9)/2, 0, width, eave-.9, depth)
    # Back and front are fully articulated, including reveal, sill and transom.
    for side in (-1, 1):
        for i in range(bays):
            px = -x + (i+.5)*bay
            for f in range(floors):
                y = 2.57 + f*3.85
                box(OAK, px, y, side*(z+.04), bay-.32, 2.96, .22)
                box(GLASS, px, y, side*(z+.166), bay-.6, 2.62, .08)
                box(STEEL, px, y, side*(z+.24), .085, 2.68, .10)
                box(STEEL, px, y+.78, side*(z+.23), bay-.55, .075, .12)
                box(TRIM, px, y-1.37, side*(z+.16), bay-.26, .09, .34)
            box(OAK, px - bay/2, eave/2, side*(z+.23), .24, eave, .35)
        box(OAK, x, eave/2, side*(z+.23), .24, eave, .35)
        if floors > 1:
            box(OAK, 0, 4.26, side*(z+1.06), width+.8, .32, 2.40)
            kit.railing(0, 4.42, side*(z+2.18), width+.5, STEEL)
            for i in range(bays+1):
                pos = -x + i*bay
                box(OAK, pos, 1.7, side*(z+2.06), .22, 4.92, .24)
                box(STONE, pos, -6.6, side*(z+2.06), .42, 14.76, .42)
        # Deep lateral eaves with exposed rafter tails, snow overhang and fascia.
        half = z+1.85
        span = hypot(half, rise)
        angle = side*atan2(rise, half)
        for paint, dy, overhang, thickness in [(STEEL, 0, .0, .32), (SNOW, .27, .14, .21)]:
            box(paint, 0, eave+rise/2+dy, side*half/2, width+2.1+overhang, thickness, span+.17, pitch=angle)
        box(OAK, 0, eave-.14, side*half, width+2.14, .32, .24)
        for i in range(bays*2+1):
            box(CEDAR, i*bay/2-x, eave+.07, side*(half-.71), .14, .24, 1.65, pitch=angle)
        # Close the triangular end wall and add a screened side elevation.
        tri = [(side*x, eave, -half), (side*x, eave+rise, 0), (side*x, eave, half)]
        kit.face(tri if side>0 else tri[::-1], OAK)
        for floor in range(floors):
            for i in range(3):
                pz = (i-1)*depth*.28
                box(STEEL, side*(x+.045), 2.6+3.85*floor, pz, .22, 2.6, depth*.23)
                box(GLASS, side*(x+.17), 2.6+3.85*floor, pz, .06, 2.35, depth*.21)
                box(OAK, side*(x+.23), 2.6+3.85*floor, pz, .1, 2.4, .11)
    # Projecting entrance gable, glazing and diagonal laminated beams.
    a = min(5.2, width*.20)
    apex = eave+rise+1.5
    front = z+2.67
    box(OAK, 0, eave/2+.35, front-1.6, a*2, eave+.7, 3.2)
    box(GLASS, 0, eave/2+.51, front+.04, a*1.87, eave-.17, .14)
    kit.face([(-a,eave+.6,front), (a,eave+.6,front), (0,apex,front)], GLASS)
    for i in range(-3,4):
        px = i*a/3
        h = apex-abs(i)/3*(apex-eave-.6)
        box(CEDAR, px, h/2, front+.2, .22 if i%3==0 else .12, h, .25)
    for y in (3.25,eave+.58):
        box(OAK, 0, y, front+.23, a*2.05, .24, .3)
    for side in (-1, 1):
        dx, dy = a+.78, apex-eave
        length = hypot(dx,dy)
        tilt = -side*atan2(dy,dx)
        for paint,off,thick in ((STEEL,0,.3),(SNOW,.28,.21)):
            box(paint, side*dx/2, apex-dy/2+off, front/2, length+.2, thick, front+2.5, roll=tilt)
        box(CEDAR, side*dx/2, apex-dy/2-.28, front+1.04, length+.1,.31,.31,roll=tilt)
        box(STEEL, side*.14, 1.65, front+.42, .045, .76, .08)
        box(LIGHT, side*(a-.4), 2.8, front+.24, .14, .72, .16)
    box(STEEL, 0, 3.41, front+.87, a*2.13,.21,2.0)
    box(SNOW, 0, 3.58, front+.86, a*2.15,.14,2.02)
    # A full-depth plinth and a descending flight. Treads below grade are buried.
    box(STONE, 0, -6.8, front-1.3, 2*a+.2, 14.6, 2.93)
    for i in range(22):
        h = .555 - i*.17
        box(STONE, 0, (h-13)/2, front+.33+i*.315, 2*a+.7, h+13, .318)
        box(TRIM, 0, h, front+.47+i*.315, 2*a+.73, .034, .085)
    for side in (-1,1):
        for i in range(3):
            box(STEEL, side*(a+.13), 1.04-i*.34, front+.32+i*.63, .065, 1.02, .065)
        box(STEEL, side*(a+.13), 1.21, front+.95, .085, .085, 1.6, pitch=atan2(.17,.315))
    # Snow retention rails with brackets below the eaves.
    if floors > 1:
        for side in (-1, 1):
            for start in (-1, 1):
                w = x - a - 1.65
                centre = start * (x-w/2)
                for dy in (.0, .18):
                    box(TRIM, centre, eave+.76+dy, side*(half-.37), w, .065, .068)
                for i in range(6):
                    box(STEEL, centre+w*(i/5-.5), eave+.72, side*(half-.37), .07, .52, .09)

    # Steel rooflights sit on raised curbs with wind lips along two sides.
    # Offset the uphill and downhill rows to clear the chimney flues.
    for side in (-1,1):
        angle=side*atan2(rise,half)
        for k in range(2 if floors>1 else 1):
            px=(k-.5)*width*.36+side*1.45
            pz=side*half*(.5+.058*sin(width+k))
            py=eave+rise-abs(pz)*rise/half
            for finish,extra,w,d in [(TRIM,.57,1.63,2.12),(STEEL,.69,1.66,2.18),(GLASS,.81,1.41,1.93)]:
                box(finish,px,py+extra,pz,w,.184,d,pitch=angle)
            # Loose snow is pinned on the upwind edge, running off onto the
            # sloped roof. Vary the exposed glass and curl the ends of each bank.
            centre = Vector((px,py+.81,pz))
            basis = Euler((angle,0,0)).to_matrix()
            for horizontal in (False, True):
                outward = Vector((0,0,-side) if horizontal else (1,0,0))
                along = Vector((outward.z,0,-outward.x))
                reach = .976 if horizontal else .714
                span_along = .99 if horizontal else 1.22
                profile = [(-.33,.005),(-.17,.141),(-.073,.223),(.053,.254),(.16,.192),(.32,-.072),(.57,-.483)]
                prev = None
                for i in range(10):
                    t = i/9*2-1
                    r = t*span_along
                    drift = .68+.16*sin(5*r+px)+.11*cos(13*r-pz)+.074*sin(7*r+py)
                    row = []
                    for s,h in profile:
                        w = reach+s*(.38+drift)+.037*sin(r*8+px)
                        cap = h+(.19*drift-.069)*(1-abs(s))-.38*t**8
                        q = outward*w+along*r+Vector((0,cap,0))
                        row.append(centre+basis@q)
                    if prev:
                        for a in range(len(row)-1):
                            kit.face((prev[a],prev[a+1],row[a+1],row[a]),SNOW)
                    prev = row
    # Chimneys and ventilated metal caps.
    for side in ((-1,1) if width>24 else (-1,)):
        px = side*x*.76
        box(STONE, px, apex-2, -z*.33, 1.12, 4, 1.34)
        box(TRIM, px, apex+.16, -z*.33, .86, .36, 1.08)
        box(STEEL, px, apex+.38, -z*.33, 1.44,.14,1.65)
        box(SNOW, px, apex+.5, -z*.33, 1.39,.13,1.56)
    kit.export(stem)


def terminal():
    kit = Kit()
    box = kit.box
    # Rope at y=6.2, cabin lanes centred at +/-3.3m, clearance for the ski baskets.
    box(STONE, 0,-6.21,0, 13.4,13.0,20.4)
    box(TRIM, 0,.32,0, 13.45,.12,20.5)
    box(STEEL, 0,6.66,0, 12.5,1.06,20.5)
    box(RED, 0,6.34,0, 12.84,.46,20.7)
    box(TRIM, 0,7.88,0, 12.53,2.5,20.3)
    box(STEEL, 0,9.19,0, 12.94,.28,20.78)
    # One snow surface per site. StationSetting provides the entire cap,
    # including the lip against this metal roof, for both roof shapes.
    # Vent housings and hatches vary per site in StationSetting.ts.
    for k in (-1,1):
        box(TRIM,k*5.86,10.38,0,.069,.074,18.62)
        for i in range(-4,5):
            box(STEEL,k*5.86,9.94,i*2.31,.066,.91,.076)
        for j in (-1,1):
            box(STEEL,j*5.86,8.03,k*10.29,.68,2.16,.24)
            box(WHITE,j*5.86,7.42,k*10.44,.47,.12,.1)

    for s in (-1,1):
        box(GLASS, s*6.29,7.92,0,.10,1.97,19.9)
        box(GLASS, 0,7.92,s*10.19,11.94,1.98,.13)
        box(LIGHT, s*5.67,6.11,0,.21,.11,19)
        box(GOLD, s*5.05,.39,0,.16,.02,20.35)
        for i in range(-6,7):
            box(STEEL, s*6.41,7.92,i*1.64,.16,2.38,.096)
            box(WHITE, s*6.42,8.96,i*1.64,.14,.09,1.58)
        for i in range(-4,5):
            box(STEEL, i*1.49,7.92,s*10.31,.12,2.36,.15)
        # Braced Y supports, safety rails, snow guards and boarding turnstiles.
        for z in (-7.4,0,7.4):
            box(STONE,s*5.91,.94,z,.78,1.16,.91)
            box(STEEL,s*5.91,3.62,z,.48,5.05,.56)
            for k in (-1,1):
                box(TRIM,s*5.91,5.08,z+k*.84,.28,.26,2.57,pitch=-k*.78)
            box(RED,s*5.91,1.64,z,.55,.36,.66)
        for i in range(-8,9):
            box(TRIM,s*6.51,1.0,i*1.12,.065,1.22,.065)
        for y in (.7,1.05,1.57):
            box(RED if y>1.5 else TRIM,s*6.51,y,0,.085,.08,18.1)
        for i in range(12):
            box(WHITE,s*5.05,.395,-9.3+i*1.65,.32,.018,.12)
        for z in (-5.45, 6.9):
            box(STEEL,s*1.02,1.0,z,.22,1.21,.54)
            box(GOLD,s*1.02,1.63,z,.24,.1,.56)
    # Centre operator booth with projecting sill, cedar cladding and narrow mullions.
    # Leave the entire cabin swept envelope clear on the 3.3 m return arc.
    box(CEDAR,0,1.86,-8.0,2.52,3,3.15)
    box(GLASS,0,2.19,-8.0,2.61,1.48,3.27)
    box(STEEL,0,3.43,-8.0,2.89,.23,3.57)
    box(TRIM,0,1.42,-9.65,2.76,.08,.13)
    box(TRIM,0,2.2,-9.67,.075,1.52,.076)
    box(WHITE,.46,2.14,-9.69,.54,.41,.015)
    box(RED,.46,2.26,-9.70,.54,.072,.015)
    for s in (-1,1):
        for i in range(5):
            box(STEEL,1.31*s,2.2,-9.61+i*.805,.09,1.6,.11)
    for z in range(-9,10,2):
        box(TRIM,0,5.96,z,11.6,.14,.14)
    kit.export('lift_terminal')


if __name__ == '__main__':
    lodge('base_lodge', 43, 18, 12, 2, 4.7)
    lodge('summit_lodge', 30, 12, 8, 2, 3.85)
    lodge('resort_chalet', 12, 8, 4, 1, 2.65)
    terminal()
