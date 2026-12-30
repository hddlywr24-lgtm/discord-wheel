const palette=['#f27059','#24a69a','#f3c94f','#5479db','#ef9672','#72c8b2'];
const ink='#162c3b', cream='#fff0d1', cx=250, cy=250, r=211;
const tau=2*Math.PI;
const xy=(a,d)=>[cx+Math.cos(a)*d,cy+Math.sin(a)*d];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const svg=(w,h,s)=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+s+'</svg>';
export function wheelArt(names){
  if(names.length<2) throw new Error('נדרשים לפחות שני משתתפים');
  const step=tau/names.length;let disc='<circle cx="250" cy="250" r="211" fill="'+ink+'"/>';
  for(let i=0;i<names.length;i++){
    const a=-Math.PI/2+i*step,p=xy(a-step/2,r),q=xy(a+step/2,r);
    disc+='<path d="M 250 250 L '+p.join(' ')+' A '+r+' '+r+' 0 '+(step>Math.PI?1:0)+' 1 '+q.join(' ')+' Z" fill="'+palette[i%palette.length]+'" stroke="'+cream+'" stroke-width="1.5"/>';
    if(names.length<=72){
      const pos=xy(a,154),size=Math.min(27,Math.max(9,step*115*.72));
      disc+='<circle cx="'+pos[0]+'" cy="'+pos[1]+'" r="'+Math.min(21,step*115*.40)+'" fill="'+cream+'"/>';
      disc+='<text x="'+pos[0]+'" y="'+(pos[1]+size*.35)+'" text-anchor="middle" font-family="DejaVu Sans" font-weight="bold" font-size="'+size+'" fill="'+ink+'">'+(i+1)+'</text>';
    }
  }
  const bg='<rect width="680" height="610" rx="24" fill="'+cream+'"/>'+
    '<path d="M0 80 H680 M0 532 H680" stroke="'+ink+'" stroke-width="2" opacity=".25"/>'+
    '<text x="340" y="32" text-anchor="middle" font-family="DejaVu Sans" font-weight="bold" font-size="17" letter-spacing="5" fill="'+ink+'">FORTUNE CLUB</text>'+
    '<circle cx="346" cy="288" r="236" fill="'+ink+'"/>';
  let rim='<circle cx="340" cy="280" r="227" fill="none" stroke="'+ink+'" stroke-width="14"/>'+
    '<circle cx="340" cy="280" r="220" fill="none" stroke="#f3c94f" stroke-width="3"/>';
  for(let i=0;i<40;i++){
    const a=i*tau/40;rim+='<circle cx="'+(340+Math.cos(a)*227)+'" cy="'+(280+Math.sin(a)*227)+'" r="2.6" fill="'+cream+'"/>';
  }
  rim+='<circle cx="340" cy="280" r="30" fill="'+ink+'"/><circle cx="340" cy="280" r="24" fill="#f3c94f"/>'+
    '<path d="M340 261 L345 274 L359 275 L348 284 L351 298 L340 290 L329 298 L332 284 L321 275 L335 274 Z" fill="'+ink+'"/>'+
    '<path d="M322 43 L358 43 L340 76 Z" fill="#f27059" stroke="'+ink+'" stroke-width="4" stroke-linejoin="round"/>'+
    '<text x="340" y="574" text-anchor="middle" font-family="DejaVu Sans" font-weight="bold" font-size="15" letter-spacing="3" fill="'+ink+'">SPIN • WIN • REPEAT</text>';
  return {background:svg(680,610,bg),disc:svg(500,500,disc),rim:svg(680,610,rim),
    preview:svg(680,610,bg+'<g transform="translate(90 30)">'+disc+'</g>'+rim)};
}
export function resultArt(index,name){
  const safe=Array.from(String(name).normalize('NFKC').replace(/[^\p{Script=Hebrew}\p{Script=Latin}\p{N} ._-]/gu,' ')).slice(0,25).join('');
  return svg(680,610,'<rect x="50" y="540" width="580" height="56" rx="14" fill="'+ink+'"/>'+
    '<text x="340" y="576" text-anchor="middle" font-family="DejaVu Sans" font-weight="bold" font-size="21" fill="'+cream+'">'+esc('#'+(index+1)+' · '+safe)+'</text>');
}
