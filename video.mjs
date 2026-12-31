import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {videoLayers,discImage} from './wheel.mjs';
const run=promisify(execFile);
export async function makeVideo(count,index){
  const mod=await import('ffmpeg-static').catch(()=>null),ffmpeg=mod?.default;
  if(!ffmpeg) throw new Error('Video encoder unavailable');
  const dir=await mkdtemp(join(tmpdir(),'luck-wheel-'));
  try{
    const {background,trim}=videoLayers(),paths=['bg.png','disc.png','trim.png'].map(s=>join(dir,s));
    await Promise.all([background,discImage(count),trim].map((data,i)=>writeFile(paths[i],data)));
    const tau=2*Math.PI,angle=5*tau+(((-index*tau/count)%tau+tau)%tau);
    const filter="[1:v]format=rgba,rotate=angle='"+angle+"*(1-pow(1-min(t/5,1),3.2))':ow=iw:oh=ih:fillcolor=none[disc];"+
      "[0:v][disc]overlay=80:38[base];[base][2:v]overlay=0:0,format=yuv420p[out]";
    const args=['-hide_banner','-loglevel','error','-y'];
    for(const path of paths)args.push('-framerate','24','-loop','1','-i',path);
    const out=join(dir,'spin.mp4');
    args.push('-filter_complex_threads','1','-filter_complex',filter,'-map','[out]','-t','6',
      '-c:v','libx264','-preset','ultrafast','-crf','27','-movflags','+faststart',out);
    await run(ffmpeg,args,{timeout:35000,windowsHide:true,maxBuffer:1024*1024});
    const data=await readFile(out);
    if(data.length>8*1024*1024)throw new Error('Video too large');
    return data;
  }finally{await rm(dir,{recursive:true,force:true});}
}
