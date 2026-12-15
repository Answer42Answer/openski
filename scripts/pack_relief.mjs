// node scripts/pack_relief.mjs /path/to/PolyHaven-1k-jpg
// Repack CC0 OpenGL normals XY + displacement as RGB (no gamma conversion
// at runtime). A fourth channel and a second sample per layer are unnecessary.
import { readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const assets = [
  ['snow_01','8f703c74553d494f9e0bb4543431dba5','2f7f69d7f0738b1971adbb284b8351a6',768],
  ['snow_02','f16b5701f9ad521cdd6af10c1d6d2b48','d2133b5c5a7fb3515ae538ceb4e25308',512],
  ['aerial_rocks_02','66fcad0f6a7c2ac99bc978685195420b','15879b7681e87fbab663b28ae6a1a934',1024],
];
const root = 'public/textures';
mkdirSync(root,{recursive:true});
for (const [name,normMD5,dispMD5,width] of assets) {
  const decode = (suffix,expected) => {
    const file = join(process.argv[2],name+'_'+suffix+'.jpg');
    if (createHash('md5').update(readFileSync(file)).digest('hex') !== expected)
      throw new Error('Unexpected source '+file);
    return execFileSync('ffmpeg',['-loglevel','error','-i',file,'-vf','scale='+width+':'+width+':flags=area',
      '-pix_fmt','rgb24','-f','rawvideo','-'],{ maxBuffer:4*1024*1024 });
  };
  const rgb = decode('nor_gl',normMD5);
  const h = decode('disp',dispMD5);
  for (let i=0; i<rgb.length; i+=3) rgb[i+2]=h[i];
  execFileSync('ffmpeg',['-loglevel','error','-y','-f','rawvideo','-s',width+'x'+width,'-pix_fmt','rgb24',
    '-i','-','-frames:v','1','-pix_fmt','yuvj444p','-q:v','4',join(root,name+'.jpg')], {input:rgb});
}
const sky = join(process.argv[2],'snowy_field.jpg');
if (createHash('md5').update(readFileSync(sky)).digest('hex') !== '73948685d81654b076fae53b7a0c8429')
  throw new Error('Unexpected panorama source');
execFileSync('ffmpeg',['-loglevel','error','-y','-i',sky,'-vf','scale=2048:1024:flags=area',
  '-frames:v','1','-q:v','3',join(root,'winter_light.jpg')]);
