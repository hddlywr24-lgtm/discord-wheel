import {Client,GatewayIntentBits,Events,REST,Routes,SlashCommandBuilder,ActionRowBuilder,StringSelectMenuBuilder,MessageFlags} from 'discord.js';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {newRoom,start,advance,move,canCatch,caught} from './game.mjs';
import {account,store,save} from './economy.mjs';
if(!process.env.DISCORD_TOKEN)throw Error('Missing DISCORD_TOKEN');
const client=new Client({intents:[GatewayIntentBits.Guilds]});
let owner=process.env.WHEEL_OWNER_ID,appId=process.env.DISCORD_APPLICATION_ID;
const rooms=new Map(),identities=new Map();
const privateReply=(i,content,components=[])=>i.reply({content,components,flags:MessageFlags.Ephemeral});
const cmds=[
 new SlashCommandBuilder().setName('star-chase').setDescription('פתח תפוס את הכוכב בתוך דיסקורד'),
 new SlashCommandBuilder().setName('star-rush').setDescription('פתח תפוס את הכוכב בתוך דיסקורד'),
 new SlashCommandBuilder().setName('stars-shop').setDescription('חנות תארים'),
 new SlashCommandBuilder().setName('stars-profile').setDescription('הנקודות והתארים שלך'),
 new SlashCommandBuilder().setName('stars-equip').setDescription('בחר תואר')
].map(x=>x.toJSON());
async function register(guild){
 const rest=new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN);
 for(const cmd of cmds)await rest.post(Routes.applicationGuildCommands(client.user.id,guild),{body:cmd});
}
client.once(Events.ClientReady,async c=>{
 appId ||= c.user.id;
 try{const app=await c.application.fetch();owner ||= app.owner?.ownerId||app.owner?.id;}catch(e){console.error(e.message);}
 for(const guild of c.guilds.cache.values())try{await register(guild.id);}catch(e){console.error('Commands:',e.message);}
 console.log('Star Chase ready:',c.user.tag);
});
client.on(Events.GuildCreate,g=>register(g.id).catch(e=>console.error(e.message)));
client.on(Events.InteractionCreate,async i=>{
 if(!i.inGuild())return;
 try{
  if(i.isChatInputCommand()){
   if(['star-chase','star-rush'].includes(i.commandName)){
    await client.rest.post(Routes.interactionCallback(i.id,i.token),{auth:false,body:{type:12}});return;
   }
   const a=account(i.guildId,i.user.id);
   if(i.commandName==='stars-profile'){
    await privateReply(i,'⭐ יתרה: '+a.balance+'\nסה״כ: '+a.total+'\nתואר: '+(a.equipped?store[a.equipped-1].name:'ללא')+'\nבבעלותך: '+(a.owned.map(n=>store[n-1].name).join(' · ')||'אין'));return;
   }
   if(i.commandName==='stars-shop'){
    const menu=new StringSelectMenuBuilder().setCustomId('chase:buy').setPlaceholder('בחר תואר לקנייה')
      .addOptions(store.map(p=>({label:p.name,description:p.price+' נקודות',value:String(p.id)})));
    await privateReply(i,'🛒 יתרה: '+a.balance+'\n'+store.map(p=>p.price+' ⭐ · '+p.name).join('\n'),[new ActionRowBuilder().addComponents(menu)]);return;
   }
   if(i.commandName==='stars-equip'){
    if(!a.owned.length){await privateReply(i,'קנה קודם תואר בחנות.');return;}
    const menu=new StringSelectMenuBuilder().setCustomId('chase:equip').setPlaceholder('בחר תואר')
      .addOptions([{label:'ללא תואר',value:'0'},...a.owned.map(n=>({label:store[n-1].name,value:String(n)}))]);
    await privateReply(i,'בחר תואר',[new ActionRowBuilder().addComponents(menu)]);return;
   }
  }
  if(i.isStringSelectMenu()&&['chase:buy','chase:equip'].includes(i.customId)){
   const a=account(i.guildId,i.user.id),n=Number(i.values[0]),p=store[n-1];
   if(i.customId==='chase:equip'){
    if(n!==0&&!a.owned.includes(n)){await privateReply(i,'התואר לא בבעלותך.');return;}
    a.equipped=n;save();await i.update({content:'התואר עודכן.',components:[]});return;
   }
   if(!p||a.owned.includes(n)||a.balance<p.price){await privateReply(i,'לא ניתן לקנות את התואר הזה.');return;}
   a.balance-=p.price;a.owned.push(n);a.equipped=n;save();
   await i.update({content:'✅ קנית '+p.name+' · יתרה '+a.balance,components:[]});return;
  }
 }catch(e){console.error('Interaction:',e.message);if(!i.replied&&!i.deferred)await privateReply(i,'לא ניתן לבצע את הפעולה כרגע.').catch(()=>{});}
});
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
async function body(req){let s='';for await(const c of req){s+=c;if(s.length>4096)throw Error('Request too large');}return JSON.parse(s||'{}');}
async function identity(req,guild){
 const token=req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
 if(!token||!/^\d+$/.test(guild||'')||!client.guilds.cache.has(guild))return null;
 const key=token+':'+guild,old=identities.get(key);
 if(old&&old.until>Date.now())return old.user;
 const r=await fetch('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bearer '+token}});
 if(!r.ok)return null;
 const user=await r.json();
 try{await client.rest.get(Routes.guildMember(guild,user.id));}catch{return null;}
 if(identities.size>2000)for(const [k,v] of identities)if(v.until<Date.now())identities.delete(k);
 identities.set(key,{user,until:Date.now()+60000});return user;
}
function room(guild){if(!rooms.has(guild))rooms.set(guild,newRoom());return rooms.get(guild);}
function view(r,user){return {running:r.running,round:r.round,star:r.star,winner:r.winner?.name||null,
 waiting:!!r.nextAt,isOwner:user.id===owner,scores:[...r.scores].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([id,points])=>({id,points,name:r.names?.get(id)||id}))};}
const html=readFileSync(new URL('./activity.html',import.meta.url));
createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'),p=url.pathname;
  if(req.method==='GET'&&(p==='/'||p==='/activity')){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);return;
  }
  if(req.method==='GET'&&p==='/client.js'){
   const js=readFileSync(new URL('./public/client.js',import.meta.url));
   res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(js);return;
  }
  if(p==='/api/config'&&req.method==='GET')return json(res,200,{appId});
  if(p==='/api/token'&&req.method==='POST'){
   const {code}=await body(req);
   const r=await fetch('https://discord.com/api/v10/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({client_id:appId,client_secret:process.env.DISCORD_CLIENT_SECRET||'',grant_type:'authorization_code',code})});
   if(!r.ok)return json(res,400,{error:'ההתחברות לדיסקורד נכשלה'});
   const t=await r.json();return json(res,200,{access_token:t.access_token});
  }
  if(p==='/api/sync'&&req.method==='POST'){
   const d=await body(req),user=await identity(req,d.guildId);
   if(!user)return json(res,403,{error:'פתח את המשחק מתוך שרת שהבוט נמצא בו'});
   const r=room(d.guildId),now=Date.now();advance(r,now);
   if(d.action==='start'||d.action==='stop'){
    if(user.id!==owner)return json(res,403,{error:'רק בעל הבוט יכול להתחיל או לעצור'});
    if(d.action==='start'){if(!r.running){start(r,now);r.names=new Map();}}
    else {r.running=false;r.pointers.clear();}
   }
   if(r.running&&!r.nextAt){
    move(r,user.id,d.pointer,now);
    if(d.click&&canCatch(r,d.click)){
     const a=account(d.guildId,user.id);a.balance+=5;a.total+=5;
     try{save();}catch(e){a.balance-=5;a.total-=5;throw e;}
     r.names ||= new Map();const name=user.global_name||user.username;
     r.names.set(user.id,name);caught(r,user.id,name,now);
    }
   }
   return json(res,200,view(r,user));
  }
  return json(res,404,{error:'Not found'});
 }catch(e){console.error('Request:',e.message);if(!res.headersSent)json(res,500,{error:'הפעולה נכשלה. נסו שוב.'});else res.end();}
}).listen(Number(process.env.PORT||3000),'0.0.0.0');
client.login(process.env.DISCORD_TOKEN);
