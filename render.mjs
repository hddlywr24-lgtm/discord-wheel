import {createCanvas,loadImage} from '@napi-rs/canvas';
import {Resvg} from '@resvg/resvg-js';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import ffmpeg from 'ffmpeg-static';
import {layers,winnerLayer} from './art.mjs';
const require=createRequire(import.meta.url);
const font=require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf');
const raster=svg=>new Resvg(svg,{font:{fontFiles:[font],loadSystemFonts:false}}).render().asPng();
export function poster(names){return raster(layers(names).preview);}
export async function movie(names,index){
  const art=layers(names);
  const [bg,face,rim,win]=await Promise.all([art.background,art.face,art.rim,winnerLayer(names[index])]
    .map(svg=>loadImage(raster(svg))));
  const canvas=createCanvas(720,600),c=canvas.getContext('2d');
  const dir=await mkdtemp(join(tmpdir(),'nova-studio-')),file=join(dir,'spin.mp4');
  try{
    const enc=spawn(ffmpeg,['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pixel_format','rgba',
      '-video_size','720x600','-framerate','20','-i','pipe:0','-an','-c:v','libx264',
      '-preset','ultrafast','-crf','27','-pix_fmt','yuv420p','-movflags','+faststart',file],
      {stdio:['pipe','ignore','pipe']});
    let err='';enc.stderr.on('data',b=>{if(err.length<2000) err+=b;});
    const done=new Promise((resolve,reject)=>{
      enc.once('error',reject);enc.once('close',code=>code===0?resolve():reject(new Error(err||'Video failed')));
    });
    const tau=2*Math.PI, step=tau/names.length;
    const angle=5*tau+(((-index*step)%tau+tau)%tau);
    async function* frames(){
      for(let n=0;n<120;n++){
        const t=Math.min(1,n/99),ease=1-Math.pow(1-t,3.2);
        c.drawImage(bg,0,0);c.save();c.translate(360,282);c.rotate(angle*ease);
        c.drawImage(face,-360,-282);c.restore();c.drawImage(rim,0,0);
        if(n>=103)c.drawImage(win,0,0);
        yield Buffer.from(c.getImageData(0,0,720,600).data);
      }
    }
    await Promise.all([pipeline(Readable.from(frames()),enc.stdin),done]);
    return await readFile(file);
  }finally{await rm(dir,{recursive:true,force:true});}
}
