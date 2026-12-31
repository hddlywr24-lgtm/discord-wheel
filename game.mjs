import {randomInt} from 'node:crypto';
export const W=800,H=480;
export function newRoom(){return {running:false,round:0,star:{x:400,y:240,vx:0,vy:0},pointers:new Map(),scores:new Map(),last:Date.now(),nextAt:0,winner:null};}
function resetStar(r){r.star={x:100+randomInt(W-200),y:80+randomInt(H-160),vx:0,vy:0};r.pointers.clear();r.winner=null;r.nextAt=0;}
export function start(r,now){r.running=true;r.round=1;r.scores.clear();r.last=now;resetStar(r);}
export function advance(r,now){
 const dt=Math.max(0,Math.min(.25,(now-r.last)/1000));r.last=now;
 if(!r.running)return;
 if(r.nextAt){if(now>=r.nextAt){r.round++;resetStar(r);}return;}
 for(const [id,p] of r.pointers){if(now-p.at>500)r.pointers.delete(id);}
 const s=r.star;
 for(const p of r.pointers.values()){
  const dx=s.x-p.x,dy=s.y-p.y,d=Math.hypot(dx,dy);
  if(d<145){const a=d>.1?Math.atan2(dy,dx):Math.random()*Math.PI*2;
   s.vx+=Math.cos(a)*1100*dt;s.vy+=Math.sin(a)*1100*dt;}
 }
 const speed=Math.hypot(s.vx,s.vy);if(speed>250){s.vx*=250/speed;s.vy*=250/speed;}
 s.vx*=Math.pow(.93,dt*60);s.vy*=Math.pow(.93,dt*60);
 s.x+=s.vx*dt;s.y+=s.vy*dt;
 if(s.x<25||s.x>W-25){s.x=Math.max(25,Math.min(W-25,s.x));s.vx*=-.85;}
 if(s.y<25||s.y>H-25){s.y=Math.max(25,Math.min(H-25,s.y));s.vy*=-.85;}
}
export function move(r,id,p,now){
 if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=W&&p.y>=0&&p.y<=H)
  r.pointers.set(id,{x:p.x,y:p.y,at:now});
 else r.pointers.delete(id);
}
export function canCatch(r,p){
 return r.running&&!r.nextAt&&p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.hypot(p.x-r.star.x,p.y-r.star.y)<=42;
}
export function caught(r,id,name,now){
 r.winner={id,name};r.scores.set(id,(r.scores.get(id)||0)+5);r.nextAt=now+2000;r.pointers.clear();
}
