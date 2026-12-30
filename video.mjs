import {Resvg} from '@resvg/resvg-js';
import {createRequire} from 'node:module';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import ffmpeg from 'ffmpeg-static';
import {wheelArt,resultArt} from './design.mjs';
const require=createRequire(import.meta.url), run=promisify(execFile);
const font=require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf');
const png=svg=>new Resvg(svg,{font:{fontFiles:[font],loadSystemFonts:false}}).render().asPng();
export function poster(names){return png(wheelArt(names).preview);}
export async function makeMovie(names,index){
  const art=wheelArt(names),dir=await mkdtemp(join(tmpdir(),'fortune-wheel-'));
  try{
    const images=[art.background,art.disc,art.rim,resultArt(index,names[index])];
    const paths=images.map((_,i)=>join(dir,i+'.png'));
    await Promise.all(images.map((s,i)=>writeFile(paths[i],png(s))));
    const out=join(dir,'spin.mp4'),tau=2*Math.PI;
    const angle=5*tau+(((-index*tau/names.length)%tau+tau)%tau);
    const filter="[1:v]format=rgba,rotate=angle='"+angle+"*(1-pow(1-min(t/5,1),3.2))':ow=iw:oh=ih:fillcolor=none[disc];"+
      "[0:v][disc]overlay=90:30[base];[base][2:v]overlay=0:0[trim];[trim][3:v]overlay=0:0:enable='gte(t,5.2)',format=yuv420p[out]";
    const args=['-hide_banner','-loglevel','error','-y'];
    for(const p of paths) args.push('-framerate','24','-loop','1','-i',p);
    args.push('-filter_complex_threads','1','-filter_complex',filter,'-map','[out]','-t','6.5',
      '-c:v','libx264','-preset','ultrafast','-crf','26','-movflags','+faststart',out);
    await run(ffmpeg,args,{windowsHide:true,maxBuffer:4*1024*1024});
    return await readFile(out);
  }finally{await rm(dir,{recursive:true,force:true});}
}
