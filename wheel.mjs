import {deflateSync} from 'node:zlib';
const table=Uint32Array.from({length:256},(_,n)=>{
  let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;
});
function chunk(type,data){
  const tag=Buffer.from(type),buf=Buffer.concat([tag,data]);
  let crc=0xffffffff;for(const b of buf)crc=table[(crc^b)&255]^(crc>>>8);
  const out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length,0);tag.copy(out,4);data.copy(out,8);
  out.writeUInt32BE((crc^0xffffffff)>>>0,out.length-4);return out;
}
export function png(w,h,pixels){
  const head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=6;
  const rows=Buffer.alloc((w*4+1)*h);
  for(let y=0;y<h;y++)pixels.copy(rows,y*(w*4+1)+1,y*w*4,(y+1)*w*4);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),
    chunk('IDAT',deflateSync(rows,{level:6})),chunk('IEND',Buffer.alloc(0))]);
}
const colors=[[38,216,210],[180,94,255],[255,83,150],[83,130,255],[164,237,70],[255,158,65]];
const digits=['111101101101111','010110010010111','111001111100111','111001111001111',
  '101101111001001','111100111001111','111100111101111','111001001001001',
  '111101111101111','111101111001111'];
const tau=Math.PI*2;
function pixel(buf,w,x,y,col,a=255){
  x=Math.round(x);y=Math.round(y);
  if(x<0||y<0||x>=w||y>=buf.length/(w*4))return;
  const p=(y*w+x)*4;buf[p]=col[0];buf[p+1]=col[1];buf[p+2]=col[2];buf[p+3]=a;
}
function number(buf,w,n,x,y,scale){
  const s=String(n),width=(s.length*4-1)*scale;
  for(let k=0;k<s.length;k++){
    const d=digits[Number(s[k])];
    for(let row=0;row<5;row++)for(let col=0;col<3;col++)if(d[row*3+col]==='1'){
      for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++)
        pixel(buf,w,x-width/2+(k*4+col)*scale+dx,y-5*scale/2+row*scale+dy,[245,250,255]);
    }
  }
}
export function layers(count){
  if(!Number.isInteger(count)||count<2||count>2000)throw new Error('נדרשים 2 עד 2000 משתתפים');
  const face=Buffer.alloc(480*480*4),bg=Buffer.alloc(640*580*4),trim=Buffer.alloc(640*580*4);
  const step=tau/count;
  for(let y=0;y<480;y++)for(let x=0;x<480;x++){
    const dx=x-240,dy=y-240,r=Math.hypot(dx,dy);
    if(r>205)continue;
    const a=((Math.atan2(dy,dx)+Math.PI/2+step/2)%tau+tau)%tau;
    const index=Math.min(count-1,Math.floor(a/step)),f=(a/step)%1;
    const col=colors[index%colors.length], edge=Math.min(f,1-f)*step*r;
    const shade=.55+.40*r/205;
    const rgb=edge<1.1?[190,215,235]:col.map(v=>Math.round(v*shade));
    pixel(face,480,x,y,rgb);
  }
  if(count<=72)for(let i=0;i<count;i++){
    const a=-Math.PI/2+i*step,rad=148,sz=count<=16?3:count<=36?2:1;
    number(face,480,i+1,240+Math.cos(a)*rad,240+Math.sin(a)*rad,sz);
  }
  for(let y=0;y<580;y++)for(let x=0;x<640;x++){
    const r=Math.hypot(x-320,y-278),g=Math.max(0,1-r/390);
    const grid=(x%32===0||y%32===0)?5:0;
    pixel(bg,640,x,y,[Math.round(12+17*g+grid),Math.round(15+12*g+grid),Math.round(35+43*g+grid)]);
    if(r>=204&&r<=216){
      const t=(r-204)/12, glow=Math.sin(t*Math.PI);
      pixel(trim,640,x,y,[Math.round(50+130*glow),Math.round(75+135*glow),255]);
    }
    if(r>=212&&r<=214&&Math.floor((Math.atan2(y-278,x-320)+Math.PI)*48/tau)%2===0)
      pixel(trim,640,x,y,[195,255,110]);
    if(r<28){const t=1-r/28;pixel(trim,640,x,y,[Math.round(42+80*t),Math.round(70+100*t),255]);}
    if(r<13)pixel(trim,640,x,y,[195,255,110]);
    if(y>=45&&y<=81&&Math.abs(x-320)<(81-y)*.48)
      pixel(trim,640,x,y,[195,255,110]);
  }
  return {face,bg,trim};
}
export function poster(count,index=null){
  const {face,bg,trim}=layers(count),out=Buffer.from(bg);
  const angle=index===null?0:-index*tau/count,cs=Math.cos(angle),sn=Math.sin(angle);
  for(let y=38;y<518;y++)for(let x=80;x<560;x++){
    const dx=x-320,dy=y-278,fx=Math.round(240+cs*dx+sn*dy),fy=Math.round(240-sn*dx+cs*dy);
    if(fx<0||fy<0||fx>=480||fy>=480)continue;
    const f=(fy*480+fx)*4;if(face[f+3])face.copy(out,(y*640+x)*4,f,f+4);
  }
  for(let p=0;p<trim.length;p+=4)if(trim[p+3])trim.copy(out,p,p,p+4);
  return png(640,580,out);
}
export function videoLayers(){
  const {face,bg,trim}=layers(2);
  return {background:png(640,580,bg),trim:png(640,580,trim)};
}
export function discImage(count){return png(480,480,layers(count).face);}
