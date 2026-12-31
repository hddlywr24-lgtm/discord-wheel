import {DiscordSDK} from '@discord/embedded-app-sdk';
const canvas=document.querySelector('#arena'),ctx=canvas.getContext('2d'),status=document.querySelector('#status'),
 start=document.querySelector('#start'),stop=document.querySelector('#stop'),round=document.querySelector('#round'),rank=document.querySelector('#rank');
const base='/.proxy',W=800,H=480;
let token,guild,pointer=null,state=null,received=0,chain=Promise.resolve(),ready=false;
async function api(path,options={}){
 const r=await fetch(base+path,options),data=await r.json();
 if(!r.ok)throw Error(data.error||'החיבור נכשל');return data;
}
function sync(action,click){
 if(!ready)return Promise.resolve();
 const job=async()=>{
  const data=await api('/api/sync',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
   body:JSON.stringify({guildId:guild,pointer,action,click})});
  state=data;received=performance.now();update();
 };
 const result=chain.then(job);chain=result.catch(e=>{status.textContent=e.message;});return result;
}
function update(){
 if(!state)return;
 start.hidden=!state.isOwner||state.running;stop.hidden=!state.isOwner||!state.running;
 round.textContent=state.running?'סבב '+state.round:'ממתין למשחק';
 status.textContent=!state.running?'ממתינים שבעל הבוט יתחיל.':state.waiting?'🎉 '+state.winner+' תפס וקיבל 5 נקודות! סבב חדש בדרך…':'הכוכב בורח! לחצו עליו כדי לקבל 5 נקודות.';
 rank.replaceChildren();
 if(state.scores.length){
  const heading=document.createElement('b');heading.textContent='ניקוד במשחק';rank.append(heading);
  for(const s of state.scores){const line=document.createElement('div');line.textContent=s.name+' · '+s.points+' נקודות';rank.append(line);}
 }
}
function pos(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};}
canvas.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')pointer=pos(e);});
canvas.addEventListener('pointerleave',()=>{pointer=null;});
canvas.addEventListener('pointerdown',e=>{e.preventDefault();if(state?.running&&!state.waiting)sync(null,pos(e)).catch(()=>{});});
start.onclick=()=>sync('start').catch(()=>{});
stop.onclick=()=>sync('stop').catch(()=>{});
function shape(x,y,r){
 ctx.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rr=i%2?r*.45:r;
 const xx=x+Math.cos(a)*rr,yy=y+Math.sin(a)*rr;i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);}ctx.closePath();
}
function draw(t){
 ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
 if(state?.running){
  const s=state.star,dt=state.waiting?0:Math.min(.10,Math.max(0,(t-received)/1000));
  const x=Math.max(25,Math.min(W-25,s.x+s.vx*dt)),y=Math.max(25,Math.min(H-25,s.y+s.vy*dt));
  ctx.save();ctx.shadowColor='#ffc947';ctx.shadowBlur=24;shape(x,y,25);ctx.fillStyle='#ffcf59';ctx.fill();
  ctx.shadowBlur=0;ctx.strokeStyle='#fff0a5';ctx.lineWidth=2;ctx.stroke();ctx.restore();
 }
 requestAnimationFrame(draw);
}
async function init(){
 const {appId}=await api('/api/config');if(!appId)throw Error('הבוט עדיין עולה. נסו לפתוח שוב.');
 const sdk=new DiscordSDK(appId);await sdk.ready();guild=sdk.guildId;
 if(!guild)throw Error('פתחו את המשחק מתוך שרת דיסקורד.');
 const {code}=await sdk.commands.authorize({client_id:appId,response_type:'code',state:'',prompt:'none',scope:['identify']});
 const auth=await api('/api/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})});
 await sdk.commands.authenticate({access_token:auth.access_token});token=auth.access_token;ready=true;
 await sync();
 async function poll(){try{await sync();}catch{}setTimeout(poll,120);}
 setTimeout(poll,120);
}
requestAnimationFrame(draw);
init().catch(e=>{status.textContent='לא ניתן לפתוח את המשחק: '+e.message;});
