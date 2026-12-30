import { readFileSync } from 'node:fs';
import { randomInt, randomUUID } from 'node:crypto';
import { Routes } from 'discord.js';

export const prizes=['VIP','הגרלה','1500 נקודות','תפקיד מיוחד','יהלומים','נסה שוב','נסה שוב','פרס הפתעה'];
const rooms=new Map(), loading=new Map(), sessions=new Map();
const duration=6500;
function json(res,status,data){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
async function body(req){
  let s='';for await(const chunk of req){s+=chunk;if(s.length>8192) throw new Error('Request too large');}
  return JSON.parse(s||'{}');
}
export async function listMembers(client,guildId){
  const names=[];let after='0';
  while(true){
    const page=await client.rest.get(Routes.guildMembers(guildId),{query:new URLSearchParams({limit:'1000',after})});
    for(const m of page) if(m.user) names.push(m.nick||m.user.global_name||m.user.username);
    if(page.length<1000) break;
    const next=page.at(-1)?.user?.id;if(!next||next===after) break;after=next;
  }
  if(names.length<2) throw new Error('נדרשים לפחות שני חברים.');
  return names;
}
async function identity(req,guildId,client){
  const token=req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if(!token||!/^\d+$/.test(guildId||'')||!client?.guilds.cache.has(guildId)) return null;
  const key=token+':'+guildId, cached=sessions.get(key);
  if(cached&&cached.until>Date.now()) return cached.id;
  const r=await fetch('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bearer '+token}});
  if(!r.ok) return null;
  const user=await r.json();
  try{await client.rest.get(Routes.guildMember(guildId,user.id));}catch{return null;}
  if(sessions.size>2000) for(const [k,v] of sessions) if(v.until<Date.now()) sessions.delete(k);
  sessions.set(key,{id:user.id,until:Date.now()+60000});return user.id;
}
async function roomFor(guildId,client){
  if(rooms.has(guildId)) return rooms.get(guildId);
  if(!loading.has(guildId)){
    const task=(async()=>{
      let entries,mode='members',warning='';
      try{entries=await listMembers(client,guildId);}
      catch{entries=prizes;mode='prizes';warning='לא ניתן לטעון חברים. בדוק Server Members Intent.';}
      const room={entries,mode,warning,version:randomUUID(),spin:null};
      rooms.set(guildId,room);return room;
    })();
    loading.set(guildId,task);
    task.finally(()=>loading.delete(guildId)).catch(()=>{});
  }
  return loading.get(guildId);
}
function view(room,user,ownerId,version){
  return {serverNow:Date.now(),version:room.version,mode:room.mode,warning:room.warning,
    entries:version===room.version?undefined:room.entries,spin:room.spin,isOwner:user===ownerId};
}
export async function activityRoute(req,res,url,applicationId,ownerId,client){
  const path=url.pathname;
  if(path==='/activity'||(path==='/'&&url.searchParams.has('frame_id'))){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
    res.end(readFileSync(new URL('./activity.html',import.meta.url)));return true;
  }
  if(path==='/activity.js'){
    try{res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});
      res.end(readFileSync(new URL('./public/activity.js',import.meta.url)));}
    catch{res.writeHead(503);res.end('Build unavailable');}return true;
  }
  if(path==='/api/activity/config'&&req.method==='GET'){
    json(res,200,{applicationId});return true;
  }
  if(path==='/api/activity/token'&&req.method==='POST'){
    try{
      const {code}=await body(req);
      const r=await fetch('https://discord.com/api/v10/oauth2/token',{
        method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
        body:new URLSearchParams({client_id:applicationId,client_secret:process.env.DISCORD_CLIENT_SECRET||'',
          grant_type:'authorization_code',code})});
      if(!r.ok) throw new Error('Authorization failed');
      const data=await r.json();json(res,200,{access_token:data.access_token});
    }catch{json(res,400,{error:'לא ניתן להתחבר לדיסקורד.'});}
    return true;
  }
  if(!path.startsWith('/api/activity/')) return false;
  try{
    const data=req.method==='POST'?await body(req):Object.fromEntries(url.searchParams);
    const guildId=data.guildId;
    const user=await identity(req,guildId,client);
    if(!user){json(res,403,{error:'פתח את הפעילות מתוך שרת שהבוט נמצא בו.'});return true;}
    const room=await roomFor(guildId,client);
    if(path==='/api/activity/state'&&req.method==='GET'){
      json(res,200,view(room,user,ownerId,data.version));return true;
    }
    if(user!==ownerId){json(res,403,{error:'רק בעל הבוט יכול להתחיל או לשנות את הגלגל.'});return true;}
    if(room.spin&&Date.now()<room.spin.startAt+duration){
      json(res,409,{error:'הגלגל כבר מסתובב.'});return true;
    }
    if(path==='/api/activity/spin'&&req.method==='POST'){
      room.spin={id:randomUUID(),startAt:Date.now()+1000,duration,index:randomInt(room.entries.length)};
      json(res,200,view(room,user,ownerId,data.version));return true;
    }
    if(path==='/api/activity/mode'&&req.method==='POST'){
      if(!['members','prizes'].includes(data.mode)){json(res,400,{error:'מצב לא מוכר.'});return true;}
      const entries=data.mode==='members'?await listMembers(client,guildId):prizes;
      room.entries=entries;room.mode=data.mode;room.warning='';room.spin=null;room.version=randomUUID();
      json(res,200,view(room,user,ownerId,null));return true;
    }
    json(res,404,{error:'פעולה לא מוכרת.'});
  }catch{json(res,400,{error:'הפעולה נכשלה. בדוק את Server Members Intent ונסה שוב.'});}
  return true;
}
