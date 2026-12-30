import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { createRequire } from 'node:module';
import ffmpeg from 'ffmpeg-static';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
const require=createRequire(import.meta.url);
GlobalFonts.registerFromPath(require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf'),'WheelSans');

const SIZE=640, TAU=Math.PI*2, CX=320, CY=342, R=232;
const colors=['#d73748','#286bc1','#15957b','#8149c2','#dc831d','#b92e73','#187e9d','#5b9638'];
const mod=(x,n)=>((x%n)+n)%n;
function circle(c,x,y,r,fill){
  c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=fill;c.fill();
}
function metal(c,x,y,r){
  const g=c.createLinearGradient(x-r,y-r,x+r,y+r);
  for(const [p,col] of [[0,'#69400f'],[.14,'#fce6a1'],[.28,'#b87722'],[.43,'#fff1b4'],
    [.58,'#aa651c'],[.74,'#f8ce66'],[.9,'#87501a'],[1,'#e9b651']]) g.addColorStop(p,col);
  return g;
}
function fittedLabel(c,value,maxWidth,startSize){
  let text=String(value).replace(/[\r\n]/g,' ').trim()||'?';
  let size=startSize;
  const font=()=>size+'px WheelSans';
  c.font=font();
  while(size>14&&c.measureText(text).width>maxWidth){size--;c.font=font();}
  if(c.measureText(text).width>maxWidth){
    const chars=Array.from(text);
    while(chars.length&&c.measureText(chars.join('')+'…').width>maxWidth) chars.pop();
    text=chars.join('')+'…';
  }
  return text;
}
function makeFace(names){
  const canvas=createCanvas(SIZE,SIZE),c=canvas.getContext('2d');
  const step=TAU/names.length;
  for(let i=0;i<names.length;i++){
    const a=-Math.PI/2+i*step;
    c.beginPath();c.moveTo(CX,CY);c.arc(CX,CY,R,a-step/2,a+step/2);c.closePath();
    const g=c.createLinearGradient(CX-180,CY-R,CX+150,CY+R);
    g.addColorStop(0,'#ffffff77');g.addColorStop(.26,colors[i%colors.length]);
    g.addColorStop(.72,colors[i%colors.length]);g.addColorStop(1,'#171024aa');
    c.fillStyle=g;c.fill();
    c.strokeStyle='#f3ce78';c.lineWidth=Math.min(2,step*R/4);c.stroke();
    if(names.length<=48){
      // Radial text uses the length of each slice instead of squeezing the name
      // into its narrow outer edge. Flip the left side for comfortable reading.
      c.save();c.translate(CX+Math.cos(a)*R*.66,CY+Math.sin(a)*R*.66);
      c.rotate(a+(Math.cos(a)<0?Math.PI:0));
      const font=Math.min(28,Math.max(12,Math.floor(step*R*.66*.70)));
      const label=fittedLabel(c,names[i],R*.54,font);
      c.direction=/[א-ת]/.test(label)?'rtl':'ltr';
      c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
      c.strokeStyle='#27152c';c.lineWidth=Math.max(2,font*.15);
      c.strokeText(label,0,0);c.fillStyle='#fff9e7';c.fillText(label,0,0);c.restore();
    }
  }
  return canvas;
}
function winnerBanner(c,name){
  c.save();
  c.fillStyle='#101426';c.beginPath();c.roundRect(26,596,588,40,12);c.fill();
  c.strokeStyle='#e7b95f';c.lineWidth=2;c.stroke();
  c.textAlign='center';c.textBaseline='middle';c.direction='rtl';c.fillStyle='#ffe6a0';
  const label=fittedLabel(c,'התוצאה: '+name,550,25);
  c.fillText(label,320,617);c.restore();
}
function draw(c,face,rotation){
  const bg=c.createRadialGradient(CX,245,20,CX,315,420);
  bg.addColorStop(0,'#49305f');bg.addColorStop(.52,'#211a34');bg.addColorStop(1,'#0d1223');
  c.fillStyle=bg;c.fillRect(0,0,SIZE,SIZE);
  c.save();c.shadowColor='#070510';c.shadowBlur=27;c.shadowOffsetY=15;
  circle(c,CX,CY+6,R+17,'#39220e');c.restore();
  circle(c,CX,CY,R+17,metal(c,CX,CY,R+17));
  circle(c,CX,CY,R+11,'#704113');
  circle(c,CX,CY,R+8,metal(c,CX,CY,R+8));
  circle(c,CX,CY,R+3,'#3c2514');
  c.save();c.translate(CX,CY);c.rotate(rotation);c.translate(-CX,-CY);
  c.drawImage(face,0,0);c.restore();
  for(let i=0;i<56;i++){
    const a=i*TAU/56,x=CX+(R+11)*Math.cos(a),y=CY+(R+11)*Math.sin(a);
    circle(c,x,y,4.4,'#8c5518');
    const g=c.createRadialGradient(x-1.2,y-1.5,0,x,y,3.6);
    g.addColorStop(0,'#ffffff');g.addColorStop(.45,'#fff4bb');g.addColorStop(1,'#da8e25');
    circle(c,x,y,3.4,g);
  }
  circle(c,CX,CY,27,'#664015');circle(c,CX,CY,24,metal(c,CX,CY,24));
  const hub=c.createRadialGradient(CX-8,CY-9,1,CX,CY,22);
  hub.addColorStop(0,'#fff9cf');hub.addColorStop(.23,'#ffe38b');hub.addColorStop(.7,'#d4942f');hub.addColorStop(1,'#815019');
  circle(c,CX,CY,20,hub);
  c.save();c.shadowColor='#140e0c';c.shadowBlur=8;c.shadowOffsetY=5;
  c.beginPath();c.moveTo(CX-16,CY-R-31);c.quadraticCurveTo(CX,CY-R-40,CX+16,CY-R-31);
  c.lineTo(CX,CY-R+10);c.closePath();c.fillStyle=metal(c,CX,CY-R-13,19);c.fill();c.restore();
}
export function stillWheel(names){
  const canvas=createCanvas(SIZE,SIZE);draw(canvas.getContext('2d'),makeFace(names),0);
  return canvas.toBuffer('image/png');
}
export async function spinVideo(names,index){
  if(!ffmpeg) throw new Error('Video encoder unavailable');
  const dir=await mkdtemp(join(tmpdir(),'novazone-wheel-')), output=join(dir,'wheel.mp4');
  try{
    const canvas=createCanvas(SIZE,SIZE), c=canvas.getContext('2d'), face=makeFace(names);
    const fps=24, spinFrames=132, total=162;
    const target=5*TAU+mod(-index*TAU/names.length,TAU);
    const process=spawn(ffmpeg,['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pixel_format','rgba',
      '-video_size',SIZE+'x'+SIZE,'-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264',
      '-preset','ultrafast','-crf','27','-pix_fmt','yuv420p','-movflags','+faststart',output],
      {stdio:['pipe','ignore','pipe']});
    let errors='';process.stderr.on('data',b=>{if(errors.length<4000) errors+=b.toString();});
    const closed=new Promise((resolve,reject)=>{
      process.once('error',reject);
      process.once('close',code=>code===0?resolve():reject(new Error('Video encoding failed: '+errors)));
    });
    async function* frames(){
      for(let n=0;n<total;n++){
        const t=Math.min(1,n/(spinFrames-1)), ease=1-Math.pow(1-t,3.4);
        draw(c,face,target*ease);
        if(n>=spinFrames+4) winnerBanner(c,names[index]);
        yield Buffer.from(c.getImageData(0,0,SIZE,SIZE).data);
        await new Promise(resolve=>setImmediate(resolve));
      }
    }
    await Promise.all([pipeline(Readable.from(frames()),process.stdin),closed]);
    return await readFile(output);
  }finally{await rm(dir,{recursive:true,force:true});}
}
