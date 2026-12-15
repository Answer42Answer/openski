// node scripts/pack_fabric.mjs /path/to/fabric_0032_1k_m7U2WD.zip
// TextureCan Fabric 0032, CC0. Pack tangent X/Y and occlusion into one sample.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const file=process.argv[2];
if(createHash('md5').update(readFileSync(file)).digest('hex')!=='b7ae973f132efbb1b7243fc80dac22df')
  throw Error('Unexpected Fabric 0032 archive');
const decode=entry=>{
  const input=execFileSync('unzip',['-p',file,'fabric_0032_'+entry],{maxBuffer:8000000});
  return execFileSync('ffmpeg',['-loglevel','error','-i','pipe:0','-vf','scale=768:768:flags=area',
    '-pix_fmt','rgb24','-f','rawvideo','-'],{input,maxBuffer:3000000});
};
const pixels=decode('normal_opengl_1k.png'),ao=decode('ao_1k.jpg');
for(let i=2;i<pixels.length;i+=3) pixels[i]=ao[i];
execFileSync('ffmpeg',['-loglevel','error','-y','-f','rawvideo','-s','768x768','-pix_fmt','rgb24',
  '-i','-','-frames:v','1','-pix_fmt','yuvj444p','-q:v','3','public/textures/shell_folds.jpg'],{input:pixels});
