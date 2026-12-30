import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { randomInt, randomUUID } from 'node:crypto';
import { Routes } from 'discord.js';

const prizes=['VIP','הגרלה','1500 נקודות','תפקיד מיוחד','יהלומים','נסה שוב','נסה שוב','פרס הפתעה'];
export const getPrizes=()=>prizes;
const stateFile=new URL('./activity-spins.json',import.meta.url);
const snapshots=new Map();
let spins={};
try { spins=JSON.parse(readFileSync(stateFile,'utf8')); }
catch(e){if(e.code!=='ENOENT') throw e;}
export const spinCount=()=>Object.keys(spins).length;
function save(){
  const temp=new URL('./activity-spins.json.tmp',import.meta.url);
  writeFileSync(temp,JSON.stringify(spins)); renameSync(temp,stateFile);
}
function json(res,status,data){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
async function body(req){
  let s='';for await(const chunk of req){s+=chunk;if(s.length>8192) throw new Error('Request too large');}
  return JSON.parse(s);
}
async function isOwner(req,ownerId){
  const token=req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if(!token||!ownerId) return false;
  const r=await fetch('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bearer '+token}});
  return r.ok&&(await r.json()).id===ownerId;
}
export async function activityRoute(req,res,url,applicationId,ownerId,client){
  const path=url.pathname;
  if(path==='/activity'||(path==='/'&&url.searchParams.has('frame_id'))){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
    res.end(readFileSync(new URL('./activity.html',import.meta.url)));return true;
  }
  if(path==='/activity.js'){
    try{
      const js=readFileSync(new URL('./public/activity.js',import.meta.url));
      res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(js);
    }catch{res.writeHead(503);res.end('Build unavailable');}
    return true;
  }
  if(path==='/api/activity/config'&&req.method==='GET'){
    json(res,200,{applicationId,prizes});return true;
  }
  if(path==='/api/activity/token'&&req.method==='POST'){
    try{
      if(!process.env.DISCORD_CLIENT_SECRET) throw new Error('Missing configuration');
      const {code}=await body(req);
      const response=await fetch('https://discord.com/api/v10/oauth2/token',{
        method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
        body:new URLSearchParams({client_id:applicationId,client_secret:process.env.DISCORD_CLIENT_SECRET,
          grant_type:'authorization_code',code})
      });
      if(!response.ok) throw new Error('Authorization failed');
      const result=await response.json();json(res,200,{access_token:result.access_token});
    }catch{json(res,400,{error:'לא ניתן להתחבר לדיסקורד.'});}
    return true;
  }
  if(path==='/api/activity/members'&&req.method==='POST'){
    try{
      if(!await isOwner(req,ownerId)){json(res,403,{error:'אין הרשאה.'});return true;}
      const {guildId}=await body(req);
      if(!/^\d+$/.test(guildId)||!client?.guilds.cache.has(guildId)){
        json(res,400,{error:'האפשרות זמינה מתוך שרת שהבוט נמצא בו.'});return true;
      }
      const names=[];let after='0';
      while(true){
        const page=await client.rest.get(Routes.guildMembers(guildId),{
          query:new URLSearchParams({limit:'1000',after})});
        for(const m of page) if(m.user) names.push(m.nick||m.user.global_name||m.user.username);
        if(page.length<1000) break;
        const next=page.at(-1)?.user?.id;if(!next||next===after) break;after=next;
      }
      if(names.length<2){json(res,400,{error:'נדרשים לפחות שני משתתפים.'});return true;}
      for(const [id,s] of snapshots) if(s.expires<Date.now()) snapshots.delete(id);
      const id=randomUUID();snapshots.set(id,{names,expires:Date.now()+600000});
      json(res,200,{names,snapshot:id});
    }catch{json(res,400,{error:'לא ניתן לטעון חברים. בדוק Server Members Intent.'});}
    return true;
  }
  if(path==='/api/activity/spin'&&req.method==='POST'){
    try{
      if(!await isOwner(req,ownerId)){json(res,403,{error:'רק בעל הבוט יכול לסובב.'});return true;}
      const data=await body(req);
      const snapshot=data.snapshot?snapshots.get(data.snapshot):null;
      if(data.snapshot&&(!snapshot||snapshot.expires<Date.now())){
        json(res,400,{error:'רשימת החברים פגה. טען אותה שוב.'});return true;
      }
      const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',dateStyle:'short'}).format(new Date());
      if(Object.hasOwn(spins,day)){json(res,429,{error:'כבר סובבת היום. אפשר שוב מחר.'});return true;}
      const index=randomInt(snapshot?snapshot.names.length:prizes.length);
      spins[day]=index;try{save();}catch(e){delete spins[day];throw e;}
      json(res,200,{index});
    }catch{json(res,500,{error:'הסיבוב נכשל. נסה שוב.'});}
    return true;
  }
  return false;
}
