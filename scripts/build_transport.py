"""Blender -b --factory-startup --python-exit-code 1 -P scripts/build_transport.py
OpenSki lift kit. The grip is at the origin. The design envelope of a cabin is
3.22 x 3.42 m, from the rope to 5.63 m below it. The tower is scaled in-game.
"""
from pathlib import Path
import sys
from math import sin, cos, pi, copysign
sys.path.insert(0,str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from build_alpine_architecture import Kit, MATS, STEEL, TRIM, SNOW, GOLD, WHITE, LIGHT

MATS[0].name='TransitEnamel'
MATS[3].name='OmegaGlass'
RUBBER=(0,0x11191e)
ZINC=(0,0x899398)
CHERRY=(0,0xa72c22)
RED=(0,0xcd402d)
SHADOW=(0,0x642321)
GLAZING=(3,0x223744)
SLATE=(0,0x414849)

def shell(kit,rings,paint,shape=.56,n=20,x=0,z=0):
    def coord(v):
        return copysign(abs(v)**shape,v)
    def row(y,w,d):
        return [(x+w*coord(cos(2*pi*i/n)),y,z+d*coord(sin(2*pi*i/n))) for i in range(n)]
    rows=[row(*r) for r in rings]
    for i,(low,high) in enumerate(zip(rows,rows[1:])):
        for j in range(n):
            kit.face([low[j-1],high[j-1],high[j],low[j]],paint[i] if isinstance(paint,list) else paint)
    kit.face(rows[0],paint[0] if isinstance(paint,list) else paint)
    kit.face(rows[-1][::-1],paint[-1] if isinstance(paint,list) else paint)

def wheel(kit,x,y,z):
    n=10
    def ring(x,r):
        return [(x,y+cos(i*2*pi/n)*r,z+sin(i*2*pi/n)*r) for i in range(n)]
    inner,outer=ring(x-.088,.24),ring(x+.088,.24)
    for j in range(n):
        kit.face([inner[j-1],inner[j],outer[j],outer[j-1]],RUBBER)
    kit.face(inner[::-1],ZINC)
    kit.face(outer,ZINC)
    kit.box(STEEL,x,y,z,.264,.127,.127)

def gondola():
    kit=Kit()
    box=kit.box
    # Rubber impact rails, belly pan, skirt and sill.
    shell(kit,[(-5.627,1.09,1.41),(-5.56,1.28,1.55),(-5.45,1.364,1.64),
               (-5.35,1.397,1.669),(-4.64,1.383,1.645),(-4.53,1.432,1.677),
               (-4.46,1.431,1.668),(-4.392,1.381,1.603)],
              [RUBBER,SLATE,SHADOW,RED,CHERRY,RUBBER,STEEL],.38,24)
    # Curved smoke glass and a gasket registered to the roof.
    shell(kit,[(-4.398,1.37,1.599),(-3.73,1.39,1.625),(-3.18,1.341,1.555),
               (-2.92,1.233,1.481)],GLAZING,.39,28)
    shell(kit,[(-2.942,1.25,1.5),(-2.905,1.326,1.551),(-2.781,1.384,1.61),
               (-2.67,1.25,1.49),(-2.59,1.08,1.189)],[RUBBER,CHERRY,ZINC,WHITE],.4,24)
    for s in [-1,1]:
        # Opening pair of doors, threshold, rubber jambs and chair-height bumper.
        for j in [-1,0,1]:
            box(RUBBER,s*1.39,-4.505,j*.705,.051,1.995,.041)
            box(STEEL,s*1.349,-3.211,j*.705,.064,.636,.052,roll=s*.205)
        box(TRIM,s*1.426,-5.477,0,.168,.107,1.57)
        box(WHITE,s*1.417,-4.626,0,.036,.044,2.076)
        for z in [-.384,.384]:
            box(SHADOW,s*1.396,-4.996,z,.021,.493,.54)
            box(CHERRY,s*1.409,-4.996,z,.02,.41,.475)
            box(GOLD,s*1.416,-4.295,z*.281,.047,.257,.052)
        # End glass, demister openings and contour stripes.
        for q in [-1,1]:
            box(STEEL,q*.912,-4.025,s*1.551,.069,.86,.095)
            box(STEEL,q*.862,-3.33,s*1.49,.076,.858,.115,pitch=-s*.19,roll=q*.146)
            box(WHITE,q*.711,-4.75,s*1.583,.243,.078,.046)
        box(RUBBER,0,-3.157,s*1.554,1.424,.141,.064,pitch=-s*.236)
        for j in [-1,0,1]:
            box(ZINC,0,-3.157+j*.042,s*(1.595-j*.01),1.372,.014,.019)
        box(WHITE,0,-4.739,s*1.647,1.287,.067,.041)
        box(SHADOW,0,-5.149,s*1.636,1.45,.187,.053)
        box(RUBBER,0,-5.455,s*1.64,1.744,.117,.085)
        box(LIGHT,s*.806,-2.831,s*1.515,.3,.05,.058)
        # External ski rack sockets recessed against the aft corner.
        for j in range(3):
            box(STEEL,s*1.415,-5.202,.883+j*.153,.243,.363,.132)
            box(RUBBER,s*1.44,-5.01,.883+j*.153,.207,.025,.122)
        for j in range(2):
            box((0,0x2e5970) if j else WHITE,s*1.482,-4.151,.892+j*.192,.051,1.699,.104,pitch=.048)
            box(RUBBER,s*1.493,-4.225,.89+j*.191,.065,.22,.13)
        box(STEEL,s*.666,-2.54,0,.114,.119,1.997)
        box(TRIM,s*.359,-2.236,0,.106,1.044,.156,roll=s*.695)
    # Hanger, suspension joint, grip jaws and guide wheels.
    box(RUBBER,0,-2.469,0,1.604,.168,.512)
    box(STEEL,0,-1.934,0,.34,.289,.37)
    box(ZINC,0,-1.951,0,.388,.121,.425)
    box(ZINC,0,-1.23,0,.172,1.47,.21)
    box(STEEL,0,-.342,0,.219,.602,.271)
    box(RUBBER,0,.017,0,.194,.195,1.18)
    for s in [-1,1]:
        box(ZINC,0,.057,s*.421,.29,.244,.174)
        box(TRIM,s*.181,-.11,.321,.168,.14,.489)
        box(RED,s*.266,-.111,.34,.066,.138,.127)
    kit.export('gondola_pro')

def tower():
    kit=Kit()
    box=kit.box
    shell(kit,[(-3.2,1.19,1.19),(.42,1.19,1.19),(.72,1.09,1.09)],(0,0x898987),.25,8)
    shell(kit,[(.68,.63,.63),(13.132,.39,.39)],ZINC,1,12)
    shell(kit,[(.53,.754,.754),(.67,.795,.795),(2.39,.786,.786),
               (2.47,.752,.752),(2.576,.631,.631)],[SHADOW,GOLD,RED,STEEL],.9,12)
    for y,r in [(2.65,.621),(7.39,.55),(12.73,.445)]:
        shell(kit,[(y-.069,r+.051,r+.051),(y+.069,r+.051,r+.051)],SLATE,1,12)
    for s in [-1,1]:
        box(STEEL,s*.185,7.74,.661,.046,10.55,.071)
        for y in [3.8,6.8,9.8,12.4]:
            box(STEEL,s*.179,y,.558,.055,.057,.294)
        # Inclined outriggers. Service walkway and safety rails sit inboard
        # of the swept cable lane with wheel tops exactly at 14.22 metres.
        box(TRIM,s*1.36,12.656,0,3.14,.287,.43,roll=s*.46)
        box(STEEL,s*2.547,13.689,0,.612,.188,3.96)
        for j in [-1,0,1]:
            box(ZINC,s*2.369,14.23,j*1.91,.057,.986,.062)
        for t in [-1,1]:
            box(SLATE,s*2.825,14.21,t*.91,.113,.115,1.98)
            box(TRIM,s*2.617,14.215,t*.911,.519,.122,.13)
            for k in [.341,1.019,1.715]:
                wheel(kit,s*3.25,13.98,t*k)
            box(STEEL,s*2.372,14.761,t*.956,.077,.062,1.98)
        box(GOLD,s*2.234,13.722,0,.06,.141,3.971)
    for j in range(33):
        box(TRIM,0,2.69+j*.318,.691,.398,.034,.037)
    box(STEEL,0,13.36,0,5.942,.61,.57)
    box(WHITE,0,13.733,0,5.961,.169,.74)
    for d in [-1,1]:
        box(RUBBER,0,11.688,d*.502,.711,.53,.087)
        box(GOLD,0,11.688,d*.561,.594,.441,.024)
    kit.export('lift_pylon')

gondola()
tower()
