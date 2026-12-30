import { randomInt } from 'node:crypto';

// Seven-row bitmap lettering. The renderer supports Hebrew and Latin text.
const glyphs = {
  A:'0e11111f111111',B:'1e11111e11111e',C:'0e11101010110e',D:'1e11111111111e',
  E:'1f10101e10101f',F:'1f10101e101010',G:'0e11101711110f',H:'1111111f111111',
  I:'1f04040404041f',J:'0702020212120c',K:'11121418141211',L:'1010101010101f',
  M:'111b1515111111',N:'11191513111111',O:'0e11111111110e',P:'1e11111e101010',
  Q:'0e11111115120d',R:'1e11111e141211',S:'0f10100e01011e',T:'1f040404040404',
  U:'1111111111110e',V:'11111111110a04',W:'11111115151b11',X:'11110a040a1111',
  Y:'11110a04040404',Z:'1f01020408101f',
  '0':'0e11131519110e','1':'040c040404040e','2':'0e11010204081f','3':'1e01010e01011e',
  '4':'02060a121f0202','5':'1f10101e01011e','6':'0e10101e11110e','7':'1f010204080808',
  '8':'0e11110e11110e','9':'0e11110f01010e','?':'0e110102040004',
  'א':'110a040a111111','ב':'1c02020202021f','ג':'060202060a1211','ד':'1f020202020202',
  'ה':'1e010111111111','ו':'0c020202020202','ז':'0e040404040404','ח':'1f111111111111',
  'ט':'1115111111110e','י':'0c020200000000','כ':'1c02010101021c','ך':'1e010101010101',
  'ל':'10001e02020408','מ':'1a15111111111d','ם':'1f11111111111f','נ':'0602020202021e',
  'ן':'0c020202020202','ס':'1f111111110a04','ע':'110a0a04040810','פ':'1e110d0501021c',
  'ף':'1e110d01010101','צ':'110a040202041f','ץ':'110a0404040404','ק':'1e010111120810',
  'ר':'1e010101010101','ש':'150b111111110e','ת':'1e12121212121b',
  '-':'0000001f000000',' ':'00000000000000'
};
const tau = Math.PI * 2;
const colors = [[44,187,175],[247,166,65],[111,126,238],[237,99,143],
  [91,181,238],[168,119,228],[132,199,86],[239,122,82]];
const palette = [[13,20,36],[29,41,64],[47,61,86],[255,210,109],[255,246,213],[13,23,40]];
for (const c of colors) for (let s=0;s<8;s++) {
  const f=0.68+s*0.05;
  palette.push(c.map(v=>Math.min(255,Math.round(v*f))));
}
while(palette.length<256) palette.push([0,0,0]);

function label(p, size, value, cx, cy, angle, maxWidth) {
  let chars=Array.from(value.toUpperCase());
  if (/[א-ת]/.test(value)) chars.reverse();
  chars=chars.slice(0,16);
  if(!chars.length) return;
  const scale=Math.min(2.15,maxWidth/(chars.length*6));
  const width=chars.length*6*scale-scale, height=7*scale;
  const co=Math.cos(angle), si=Math.sin(angle);
  const bound=Math.ceil(Math.hypot(width,height)/2+2);
  for(let y=Math.max(0,Math.floor(cy-bound));y<Math.min(size,cy+bound);y++)
    for(let x=Math.max(0,Math.floor(cx-bound));x<Math.min(size,cx+bound);x++) {
      const dx=x-cx,dy=y-cy;
      const u=Math.floor((dx*co+dy*si+width/2)/scale);
      const v=Math.floor((-dx*si+dy*co+height/2)/scale);
      if(u<0||v<0||v>=7||u>=chars.length*6||u%6>=5) continue;
      const hex=glyphs[chars[Math.floor(u/6)]] || glyphs['?'];
      const row=parseInt(hex.slice(v*2,v*2+2),16);
      if(row & (1<<(4-u%6))) p[y*size+x]=5;
    }
}

export function renderFrame(options, rotation) {
  const size=384, cx=192, cy=204, radius=155, step=tau/options.length;
  const p=new Uint8Array(size*size);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const dx=x-cx,dy=y-cy,r=Math.hypot(dx,dy), k=y*size+x;
    if(r>174) { p[k]=0; continue; }
    if(r>169) { p[k]=1; continue; }
    if(r>164) { p[k]=3; continue; }
    if(r>radius) { p[k]=2; continue; }
    if(r<16) { p[k]=r>12?3:1; continue; }
    let a=Math.atan2(dy,dx)+Math.PI/2+step/2-rotation;
    a=((a%tau)+tau)%tau;
    const sector=Math.min(options.length-1,Math.floor(a/step));
    const edge=Math.min(a%step,step-a%step)*r;
    if(edge<1.2) { p[k]=1; continue; }
    const shade=Math.max(0,Math.min(7,Math.floor(7-r/radius*3+(cy-y)/radius*2)));
    p[k]=6+(sector%colors.length)*8+shade;
  }
  // Fixed rim lights and pointer stay still while the wheel rotates.
  for(let i=0;i<48;i++) {
    const a=i*tau/48, xx=cx+166.5*Math.cos(a), yy=cy+166.5*Math.sin(a);
    for(let y=Math.floor(yy-1.6);y<=yy+1.6;y++)
      for(let x=Math.floor(xx-1.6);x<=xx+1.6;x++)
        if(x>=0&&x<size&&y>=0&&y<size&&Math.hypot(x-xx,y-yy)<1.7) p[y*size+x]=4;
  }
  for(let i=0;i<options.length;i++) {
    let a=-Math.PI/2+i*step+rotation;
    let angle=a;
    if(Math.cos(angle)<0) angle+=Math.PI;
    label(p,size,options[i],cx+91*Math.cos(a),cy+91*Math.sin(a),angle,105);
  }
  for(let y=13;y<=45;y++) for(let x=176;x<=208;x++) {
    const half=(45-y)*0.5;
    if(Math.abs(x-cx)<=half) p[y*size+x]=Math.abs(x-cx)>half-2||y<15?1:3;
  }
  return p;
}

function lzw(pixels) {
  const bytes=[]; let bits=0, count=0, width=9, next=258, dict=new Map();
  function emit(n) {
    bits|=n<<count; count+=width;
    while(count>=8) { bytes.push(bits&255); bits>>>=8; count-=8; }
  }
  emit(256);
  let prefix=pixels[0];
  for(let i=1;i<pixels.length;i++) {
    const c=pixels[i], key=prefix*256+c, found=dict.get(key);
    if(found!==undefined) { prefix=found; continue; }
    emit(prefix);
    if(next===4096) {
      emit(256); dict=new Map(); width=9; next=258;
    } else {
      if(next===(1<<width)) width++;
      dict.set(key,next++);
    }
    prefix=c;
  }
  emit(prefix); emit(257);
  if(count) bytes.push(bits&255);
  return Buffer.from(bytes);
}
function word(n) { return [n&255,(n>>8)&255]; }
function blocks(buf) {
  const out=[];
  for(let i=0;i<buf.length;i+=255) {
    const part=buf.subarray(i,i+255); out.push(Buffer.from([part.length]),part);
  }
  out.push(Buffer.from([0])); return Buffer.concat(out);
}
export function createWheel(options, winner=randomInt(options.length)) {
  if(options.length<2||options.length>12) throw new Error('יש לבחור 2–12 אפשרויות');
  const size=384, frames=56, step=tau/options.length;
  const end=5*tau+(((-winner*step)%tau+tau)%tau);
  const chunks=[Buffer.from('GIF89a'),Buffer.from([...word(size),...word(size),0xf7,0,0]),
    Buffer.from(palette.flat()),Buffer.from([0x21,0xff,11]),Buffer.from('NETSCAPE2.0'),
    Buffer.from([3,1,0,0,0])];
  for(let i=0;i<frames;i++) {
    const t=i/(frames-1), rotation=end*(1-Math.pow(1-t,3.5));
    const delay=i===frames-1?160:7;
    chunks.push(Buffer.from([0x21,0xf9,4,4,...word(delay),0,0]),
      Buffer.from([0x2c,0,0,0,0,...word(size),...word(size),0,8]),
      blocks(lzw(renderFrame(options,rotation))));
  }
  chunks.push(Buffer.from([0x3b]));
  return { gif:Buffer.concat(chunks), winner:options[winner] };
}
