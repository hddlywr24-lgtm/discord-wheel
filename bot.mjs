import {Client,GatewayIntentBits,Events,REST,Routes,SlashCommandBuilder,PermissionFlagsBits,
  ActionRowBuilder,ButtonBuilder,ButtonStyle,EmbedBuilder,MessageFlags,StringSelectMenuBuilder} from 'discord.js';
import {randomInt,randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {resolve} from 'node:path';
import {createServer} from 'node:http';
if(!process.env.DISCORD_TOKEN)throw new Error('Missing DISCORD_TOKEN');
const client=new Client({intents:[GatewayIntentBits.Guilds]});
const games=new Map(),decoys=['🍕','🐸','🍩','🚀','🦊','🍉','🎈','🐙','🧊','🍪','🎲','🦄'];
const titles=['🐸 חבר הכוכב','🍪 צייד העוגיות','🚀 טייס מתחיל','🦊 שועל מהיר','🌙 שומר הירח',
  '⚡ זריז כברק','🪐 חוקר שבתאי','🌈 אספן הקשת','🦄 חבר החד־קרן','☄️ רוכב השביט',
  '💎 שומר הגביש','🐉 מאלף דרקונים','🌌 נווט הגלקסיה','🔥 להבת הכוכבים','👑 נסיך הכוכבים',
  '🛡️ מגן היקום','🌠 אדון המשאלות','✨ כוכב עליון','🏆 אלוף הכוכבים','🌟 אגדת היקום'];
const store=titles.map((name,i)=>({id:i+1,name,price:(i+1)*5}));
const file=resolve(process.env.STAR_DATA_PATH||'star-data.json');
let data={};
try{data=JSON.parse(readFileSync(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
function save(){writeFileSync(file+'.tmp',JSON.stringify(data));renameSync(file+'.tmp',file);}
function account(guild,user){
  const key=guild+':'+user;
  return data[key]||=( {balance:0,total:0,owned:[],equipped:0} );
}
const gamesByChannel=new Map();
let owner=process.env.WHEEL_OWNER_ID;
const ephemeral=(i,content,components=[])=>i.reply({content,components,flags:MessageFlags.Ephemeral});
function pickPosition(previous){let p;do{p=randomInt(5);}while(p===previous);return p;}
function panel(g,ended=false){
 const text=ended?'🛑 המשחק נעצר.':'⭐ **תפוס את הכוכב** · סבב '+g.round+'\nהכוכב מחליף מקום. לחצו עליו כדי לקבל 5 נקודות!'+(g.lastWinner?'\n🎉 <@'+g.lastWinner+'> תפס בסבב הקודם.':'');
 const components=ended?[]:[new ActionRowBuilder().addComponents(Array.from({length:5},(_,n)=>
  new ButtonBuilder().setCustomId('star:'+g.id+':'+g.version+':'+n)
   .setEmoji(n===g.pos?'⭐':'▫️').setStyle(n===g.pos?ButtonStyle.Primary:ButtonStyle.Secondary)))];
 return {content:text,embeds:[],components,allowedMentions:{parse:[]}};
}
function schedule(g){
 clearTimeout(g.timer);
 if(g.closed)return;
 g.timer=setTimeout(async()=>{
  if(g.closed||g.locked)return;
  g.locked=true;g.pos=pickPosition(g.pos);g.version++;
  try{await g.message.edit(panel(g));}
  catch(e){console.error('Game update:',e.message);g.closed=true;gamesByChannel.delete(g.channel);}
  finally{g.locked=false;if(!g.closed)schedule(g);}
 },3500);
}
const commands=[
 new SlashCommandBuilder().setName('star-rush').setDescription('משחק תפוס את הכוכב בצ׳אט'),
 new SlashCommandBuilder().setName('star-chase').setDescription('משחק תפוס את הכוכב בצ׳אט'),
 new SlashCommandBuilder().setName('star-stop').setDescription('עצירת המשחק בצ׳אט'),
 new SlashCommandBuilder().setName('stars-shop').setDescription('חנות התארים'),
 new SlashCommandBuilder().setName('stars-profile').setDescription('הנקודות והתארים שלך'),
 new SlashCommandBuilder().setName('stars-equip').setDescription('בחירת תואר')
].map(c=>c.toJSON());
async function register(guild){
 const rest=new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN);
 for(const cmd of commands)await rest.post(Routes.applicationGuildCommands(client.user.id,guild),{body:cmd});
}
client.once(Events.ClientReady,async c=>{
 try{const app=await c.application.fetch();owner ||= app.owner?.ownerId||app.owner?.id;}catch(e){console.error(e.message);}
 for(const guild of c.guilds.cache.values())try{await register(guild.id);}catch(e){console.error(e.message);}
 console.log('Star Chat ready');
});
client.on(Events.GuildCreate,g=>register(g.id).catch(e=>console.error(e.message)));
client.on(Events.InteractionCreate,async i=>{
 if(!i.inGuild())return;
 try{
  if(i.isChatInputCommand()){
   if(['star-rush','star-chase','star-stop'].includes(i.commandName)){
    if(!owner||i.user.id!==owner){await ephemeral(i,'רק בעל הבוט יכול להתחיל או לעצור משחק.');return;}
    const old=gamesByChannel.get(i.channelId);
    if(i.commandName==='star-stop'){
     if(!old){await ephemeral(i,'אין משחק פעיל בערוץ.');return;}
     old.closed=true;clearTimeout(old.timer);gamesByChannel.delete(i.channelId);
     await old.message.edit(panel(old,true)).catch(()=>{});await ephemeral(i,'המשחק נעצר.');return;
    }
    if(old){await ephemeral(i,'כבר יש משחק פעיל בערוץ.');return;}
    const g={id:randomUUID(),channel:i.channelId,round:1,version:0,pos:pickPosition(-1),locked:true,closed:false};
    gamesByChannel.set(i.channelId,g);
    try{await i.reply(panel(g));g.message=await i.fetchReply();g.locked=false;schedule(g);}
    catch(e){gamesByChannel.delete(i.channelId);throw e;}
    return;
   }
   const a=account(i.guildId,i.user.id);
   if(i.commandName==='stars-profile'){
    await ephemeral(i,'⭐ יתרה: '+a.balance+'\nסה״כ: '+a.total+'\nתואר: '+(a.equipped?store[a.equipped-1].name:'ללא')+'\nבבעלותך: '+(a.owned.map(n=>store[n-1].name).join(' · ')||'אין'));return;
   }
   if(i.commandName==='stars-shop'){
    const menu=new StringSelectMenuBuilder().setCustomId('stars:buy').setPlaceholder('בחר תואר לקנייה')
     .addOptions(store.map(p=>({label:p.name,description:p.price+' נקודות',value:String(p.id)})));
    await ephemeral(i,'🛒 יתרה: '+a.balance+'\n'+store.map(p=>p.price+' ⭐ · '+p.name).join('\n'),[new ActionRowBuilder().addComponents(menu)]);return;
   }
   if(i.commandName==='stars-equip'){
    if(!a.owned.length){await ephemeral(i,'קנה קודם תואר בחנות.');return;}
    const menu=new StringSelectMenuBuilder().setCustomId('stars:equip').setPlaceholder('בחר תואר')
     .addOptions([{label:'ללא תואר',value:'0'},...a.owned.map(n=>({label:store[n-1].name,value:String(n)}))]);
    await ephemeral(i,'בחר תואר',[new ActionRowBuilder().addComponents(menu)]);return;
   }
   return;
  }
  if(i.isStringSelectMenu()&&['stars:buy','stars:equip'].includes(i.customId)){
   const a=account(i.guildId,i.user.id),n=Number(i.values[0]),p=store[n-1];
   if(i.customId==='stars:equip'){
    if(n!==0&&!a.owned.includes(n)){await ephemeral(i,'התואר לא בבעלותך.');return;}
    a.equipped=n;save();await i.update({content:'התואר עודכן.',components:[]});return;
   }
   if(!p||a.owned.includes(n)||a.balance<p.price){await ephemeral(i,'לא ניתן לקנות את התואר הזה.');return;}
   a.balance-=p.price;a.owned.push(n);a.equipped=n;save();
   await i.update({content:'✅ קנית '+p.name+' · יתרה '+a.balance,components:[]});return;
  }
  if(!i.isButton()||!i.customId.startsWith('star:'))return;
  const [,id,version,pos]=i.customId.split(':'),g=gamesByChannel.get(i.channelId);
  if(!g||g.id!==id||g.closed||g.locked||g.version!==Number(version)){
   await ephemeral(i,'הכוכב כבר זז! נסו שוב.');return;
  }
  if(g.pos!==Number(pos)){await ephemeral(i,'זה לא הכוכב. נסו שוב!');return;}
  g.locked=true;clearTimeout(g.timer);
  const a=account(i.guildId,i.user.id);a.balance+=5;a.total+=5;
  try{save();}catch(e){a.balance-=5;a.total-=5;g.locked=false;schedule(g);throw e;}
  g.lastWinner=i.user.id;g.round++;g.version++;g.pos=pickPosition(g.pos);
  try{await i.deferUpdate();if(!g.closed)await g.message.edit(panel(g));}
  finally{g.locked=false;if(!g.closed)schedule(g);}
 }catch(e){console.error('Game:',e.message);if(!i.replied&&!i.deferred)await ephemeral(i,'אירעה שגיאה. נסו שוב.').catch(()=>{});}
});
createServer((req,res)=>{res.writeHead(200);res.end('Star Chat is running');})
 .listen(Number(process.env.PORT||3000),'0.0.0.0');
client.login(process.env.DISCORD_TOKEN);
