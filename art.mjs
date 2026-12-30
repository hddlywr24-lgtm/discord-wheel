const colors=['#147e92','#7050b7','#b43e66','#bf6029','#2873b4','#25865c'];
const tau=2*Math.PI, cx=360, cy=282, radius=218;
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const point=(a,r)=>[cx+Math.cos(a)*r,cy+Math.sin(a)*r];
const wrap=s=>'<svg xmlns="http://www.w3.org/2000/svg" width="720" height="600" viewBox="0 0 720 600">'+s+'</svg>';
const defs='<defs><linearGradient id="gold" x2="1" y2="1"><stop stop-color="#fff0b2"/><stop offset=".24" stop-color="#a46620"/><stop offset=".49" stop-color="#ffe7a0"/><stop offset=".72" stop-color="#b97725"/><stop offset="1" stop-color="#f5ca72"/></linearGradient><radialGradient id="bg"><stop stop-color="#35284f"/><stop offset="1" stop-color="#101326"/></radialGradient></defs>';
export function layers(names){
  const count=names.length, step=tau/count;
  if(count<2) throw new Error('צריך לפחות שני משתתפים');
  let face='';
  for(let i=0;i<count;i++){
    const a=-Math.PI/2+i*step, p=point(a-step/2,radius), q=point(a+step/2,radius);
    face+='<path d="M '+cx+' '+cy+' L '+p.join(' ')+' A '+radius+' '+radius+' 0 '+(step>Math.PI?1:0)+' 1 '+q.join(' ')+' Z" fill="'+colors[i%colors.length]+'" stroke="#e8bc6a" stroke-width="1.5"/>';
    if(count<=36){
      const at=point(a,radius*.65);
      let deg=a*180/Math.PI+90; while(deg>90) deg-=180; while(deg< -90) deg+=180;
      const label=Array.from(String(names[i])).slice(0,20).join('');
      const size=Math.min(23,Math.max(11,step*radius*.47));
      face+='<text x="'+at[0]+'" y="'+at[1]+'" transform="rotate('+deg+' '+at.join(' ')+')" text-anchor="middle" dominant-baseline="central" font-family="DejaVu Sans, sans-serif" font-weight="bold" font-size="'+size+'" fill="#fff7df" stroke="#25162d" stroke-width="2" paint-order="stroke">'+escape(label)+'</text>';
    }
  }
  let rim='<circle cx="360" cy="282" r="228" fill="none" stroke="url(#gold)" stroke-width="17"/><circle cx="360" cy="282" r="218" fill="none" stroke="#ffe8aa" stroke-width="2"/>';
  for(let i=0;i<60;i++){const p=point(i*tau/60,228);rim+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="3.1" fill="#fff0af"/>';}
  rim+='<circle cx="360" cy="282" r="23" fill="url(#gold)" stroke="#79501e" stroke-width="3"/><path d="M344 30 Q360 22 376 30 L360 60 Z" fill="url(#gold)" stroke="#ffdd8b" stroke-width="2"/>';
  const background='<rect width="720" height="600" rx="18" fill="url(#bg)"/><text x="360" y="562" text-anchor="middle" fill="#e4bd75" font-family="DejaVu Sans, sans-serif" font-size="14" letter-spacing="4">NOVA WHEEL</text>';
  return {face:wrap(defs+face),rim:wrap(defs+rim),background:wrap(defs+background),preview:wrap(defs+background+face+rim)};
}
export function winnerLayer(name){
  return wrap('<rect x="55" y="530" width="610" height="50" rx="12" fill="#17172c" stroke="#e8bc6a" stroke-width="2"/><text x="360" y="561" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="bold" font-size="22" fill="#ffe4a1">'+escape('התוצאה: '+Array.from(String(name)).slice(0,32).join(''))+'</text>');
}
