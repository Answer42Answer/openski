"""Original mountain coffee shop. Blender 5, Cycles CPU. Requires FFmpeg and cwebp on PATH.
blender -b --factory-startup -P scripts/build_coffee_shop.py -- /tmp/coffee
Orthographic camera layers share real lights, shadows and occlusion. The
runtime samples them in the local metric frame of each glazed elevation.
"""
from pathlib import Path
import bpy
from mathutils import Vector
from math import sin, cos, pi
from random import Random
from subprocess import run
import sys

bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
temp=Path(sys.argv[sys.argv.index('--')+1])
temp.mkdir(parents=True, exist_ok=True)
out=Path(__file__).resolve().parents[1]/'public/textures/coffee.webp'
scene.render.engine='CYCLES'
scene.cycles.samples=12
scene.cycles.max_bounces=4
scene.cycles.use_denoising=True
scene.render.threads_mode='FIXED'
scene.render.threads=3
scene.render.film_transparent=True
scene.render.image_settings.color_mode='RGBA'
scene.render.resolution_x,scene.render.resolution_y=2048,512
scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Skylight')
scene.world.color=(.105,.128,.155)
random=Random(2380)
rand=random.random
pick=random.choice
objects=[[],[],[]]
layer=0


def mat(name,tone,metal=0.,glow=0.,rough=.54):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    shader=m.node_tree.nodes['Principled BSDF']
    c=tuple(((tone>>k&255)/255)**2.2 for k in (16,8,0))+(1.,)
    shader.inputs['Base Color'].default_value=c
    shader.inputs['Metallic'].default_value=metal
    shader.inputs['Roughness'].default_value=rough
    if glow:
        shader.inputs['Emission Color'].default_value=c
        shader.inputs['Emission Strength'].default_value=glow
    return m


def place(item,m,x,y,z):
    obj=bpy.data.objects.new(m.name,item)
    scene.collection.objects.link(obj)
    item.materials.append(m)
    obj.location=(x,y,z)
    objects[layer].append(obj)
    return obj


def block(m,x,y,z,w,d,h,edge=0):
    geo=bpy.data.meshes.new(m.name)
    geo.from_pydata([(i*w*.5,j*d*.5,k*h*.5) for k in (-1,1) for j in (-1,1)
                     for i in (-1,1)],[],[(0,2,3,1),(4,5,7,6),(0,1,5,4),
                     (2,6,7,3),(0,4,6,2),(1,3,7,5)])
    obj=place(geo,m,x,y,z)
    if edge:
        rounded=obj.modifiers.new('Radius','BEVEL')
        rounded.width=edge
        rounded.segments=3
    return obj


def turned(m,x,y,z,r,h,top=None):
    n=20
    if top is None:
        top=r
    geo=bpy.data.meshes.new(m.name)
    a=[k*2*pi/n for k in range(n)]
    geo.from_pydata([(u*cos(t),u*sin(t),v) for v,u in [(-h/2,r),(h/2,top)] for t in a],
                    [],[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]+
                    [tuple(reversed(range(n))),tuple(range(n,2*n))])
    return place(geo,m,x,y,z)


def sign(x,y,z,text,m,size):
    geo=bpy.data.curves.new('Lettering','FONT')
    geo.body=text
    geo.size=size
    geo.align_x='CENTER'
    geo.align_y='CENTER'
    geo.extrude=.004
    obj=place(geo,m,x,y,z)
    obj.rotation_euler.x=pi/2


def area(x,y,z,power,color,w,target):
    light=bpy.data.lights.new('Luminaire','AREA')
    light.energy=power
    light.color=color
    light.shape='RECTANGLE'
    light.size=w
    light.size_y=min(w,1.25)
    obj=bpy.data.objects.new('Luminaire',light)
    obj.location=(x,y,z)
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
    scene.collection.objects.link(obj)


warm=(1.,.56,.27)
pine=[mat('Slats',c) for c in (0x97613c,0xad7249,0x845136,0x996142,0xa57351)]
white=mat('Porcelain',0xfff2de,rough=.23)
oak=mat('Oiled oak',0x653721)
aluminium=mat('Brushed steel',0xb6bfc1,.82,rough=.27)
copper=mat('Copper',0xdb8250,.74,rough=.31)
ink=mat('Slate',0x1c2829)
steel=mat('Blackened steel',0x252728,.45,rough=.33)
glow=mat('Milk glass',0xffd895,glow=5.3)
strip=mat('LED strip',0xffc376,glow=2.8)
tile=mat('Tile',0x3d6e63,rough=.22)
mugs=[white,white,ink,tile,copper]
glass=[mat('Glass',c,.32,rough=.16) for c in (0x524438,0x375343,0x31433d,0x936232)]
labels=[white,oak,pine[2],tile]

# Centre at 2.65 m, down to 0.4 m at the floor. Recesses are backed
# by a dark wall. All views share the cold light from the window side.
block(ink,0,5,2.65,19,.4,5)
block(oak,0,2.5,.28,19,5,.22)
block(ink,0,2.5,4.95,19,5,.19)
for j in range(113):
    block(pick(pine),.16*(j-56),4.72,2.65,.155,.08,4.49,.005)
for i in range(-5,6):
    block(oak,1.78*i,4.56,2.65,.096,.23,4.68,.008)
    block(pine[2],1.78*i,2.25,4.63,.17,5,.27,.013)
for x in [-7.13,-3.55,0.,3.55,7.13]:
    block(ink,x,4.51,1.51,3.36,.32,2.12,.03)
    for z in [1.26,1.65,2.06,2.48]:
        block(oak,x,4.28,z,3.37,.51,.063,.008)
        block(strip,x,4.13,z-.043,3.26,.026,.017)
        area(x,4.07,z-.067,14,warm,1.85,(x,4.38,z-.3))
        if z>2.3:
            continue
        for k in range(19):
            if rand()<.27:
                continue
            u=x-1.52+k*.165
            h=.12+.09*rand()
            c=pick(glass)
            turned(c,u,4.24,z+.031+h*.5,.048,h,.045)
            turned(c,u,4.24,z+h+.055,.046,.048,.018)
            turned(c,u,4.24,z+h+.094,.018,.061)
            turned(pick(labels),u,4.24,z+.117,.049,.066)
    if x==0.:
        sign(x,4.36,3.36,'SUMMIT    /    1307',glow,.32)
        sign(x,4.36,2.98,'A   L   T   A   Y',ink,.18)
    elif abs(x)<6:
        for j,title in enumerate(('COFFEE','BAKERY','TEA')):
            u=x+(j-1)*1.07
            block(ink,u,4.41,3.29,1.01,.06,1.17,.01)
            sign(u,4.34,3.64,title,white,.148)
            for r in range(7):
                z=3.43-r*.092
                block(white,u-.17+rand()*.074,4.352,z,.24+.29*rand(),.012,.013)
                block(white,u+.32,4.352,z,.112,.012,.013)
    else:
        for j in [-1,0,1]:
            block(oak,x+j*1.03,4.42,3.31,.76,.084,1.)
            block(pick(labels),x+j*1.03,4.35,3.31,.69,.05,.93)
            sign(x+j*1.03,4.29,3.34,['SKI','+','RIDE'][j+1],strip,.22)
    area(x,3.22,4.21,76,warm,1.92,(x,4.4,2.23))
    area(x,-.56,3.5,124,(.6,.74,1.),2.82,(x,2.53,1.67))

layer=1
# Serving counter, coffee machines and overlapping pendant shades
block(oak,0,2.91,1,11.48,.78,1.14)
block(steel,0,2.89,1.59,11.61,.86,.096,.018)
block(strip,0,2.516,1.51,11.30,.018,.022)
for j in range(-48,49):
    block(pick(pine),j*.117,2.517,.982,.103,.054,.97,.005)
for x in [-3.67,1.62]:
    block(copper,x,2.88,1.905,1.07,.43,.531,.045)
    block(aluminium,x,2.642,1.932,1.,.069,.14,.01)
    block(steel,x,2.811,2.197,1.041,.352,.08,.017)
    for j in range(6):
        turned(white,x-.37+j*.145,2.82,2.30,.054,.147,.07)
        block(ink,x-.367+j*.145,2.599,1.924,.066,.014,.068,.006)
    for j in [-1,1]:
        block(steel,x+.719*j,2.8,1.859,.19,.324,.43,.016)
        turned(ink,x+.719*j,2.8,2.194,.06,.247,.137)
        turned(copper,x+.719*j,2.8,2.317,.145,.023)
for x in [-4.96,-2.23,-1.89,.05,3.11,4.34]:
    for j in range(3):
        turned(pick(mugs),x+.12*j,2.77,1.765,.046,.239,.062)
for j,x in enumerate([-6.72,-5.21,-3.77,-2.36,-.79,.72,2.37,3.91,5.34,6.84]):
    h=3.15+.27*rand()
    turned(steel,x,2.184,(h+4.94)/2,.012,4.94-h)
    turned(copper,x,2.184,h+.167,.053,.156)
    turned(steel if j%3 else copper,x,2.184,h,.231,.246,.074)
    turned(glow,x,2.184,h-.112,.214,.054)
    area(x,2.183,h-.163,44,warm,.4,(x,2.73,1.41))
# Steel posts at the ends of the bar frame a warm counter.
for u in [-8.81,-5.88,5.88,8.81]:
    block(oak,u,2.755,2.65,.206,.254,4.58,.018)
    block(steel,u,2.755,1.01,.221,.28,1.21,.014)

layer=2
for u in [-7.89,-6.44,-4.73,-2.93,2.7,4.52,6.04,7.94]:
    turned(steel,u,1.23,.46,.24,.07)
    turned(steel,u,1.23,.913,.054,.98)
    turned(pick(pine),u,1.23,1.424,.517,.09)
    for j in range(int(rand()*3)+1):
        turned(pick(mugs),u-.219+j*.182,1.14,1.56,.058,.185,.078)
    for s in [-1,1]:
        x=u+s*(.59+.061*rand())
        y=.84+.08*rand()
        for k in [-1,1]:
            block(steel,x+k*.146,y,.72,.032,.036,.645).rotation_euler.y=-k*.083
            block(steel,x+k*.169,y,1.37,.032,.043,.76)
        block(oak,x,y,1.51,.39,.079,.258,.041)
        block(pick(pine),x,y,1.032,.42,.418,.072,.026)
# One closer pair of ceiling fixtures at the entrance
for x in [-1.517,1.517]:
    turned(steel,x,.71,3.88,.012,1.9)
    turned(copper,x,.71,2.906,.097,.15,.074)
    turned(glow,x,.71,2.777,.118,.15,.117)

cam=bpy.data.cameras.new('Facade')
cam.type='ORTHO'
cam.ortho_scale=18.
eye=bpy.data.objects.new('Facade',cam)
scene.collection.objects.link(eye)
eye.location=(0,-8,2.65)
eye.rotation_euler.x=pi/2
scene.camera=eye
for target in range(3):
    for i,group in enumerate(objects):
        for part in group:
            part.visible_camera=(target==i)
    scene.render.filepath=str(temp/f'layer{target}.png')
    bpy.ops.render.render(write_still=True)
run(['ffmpeg','-loglevel','error','-y','-i',str(temp/'layer0.png'),'-i',str(temp/'layer1.png'),
     '-i',str(temp/'layer2.png'),'-filter_complex','vstack=inputs=3,format=rgba',
     '-frames:v','1',str(temp/'shop.png')],check=True)
run(['cwebp','-q','91','-m','6',str(temp/'shop.png'),'-o',str(out)],check=True)
