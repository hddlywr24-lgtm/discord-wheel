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
const rooms=new Map(),symbols=['🌙','🪐','☄️','🚀','👾','💎','🌌','🛰️'];
let owner=process.env.WHEEL_OWNER_ID;
const privateReply=(i,content,components=[])=>i.reply({content,components,flags:MessageFlags.Ephemeral});
function shuffle(a){a=[...a];for(let j=a.length-1;j>0;j--){const k=randomInt(j+1);[a[j],a[k]]=[a[k],a[j]];}return a;}
function render(g){
 const count=g.matched.filter(Boolean).length/2;
 const ranking=[...g.scores].sort((a,b)=>b[1]-a[1]).slice(0,5)
  .map(([id,n],j)=>(j+1)+'. <@'+id+'> · '+n+' נק׳').join('\n')||'עדיין אין ניקוד';
 const progress='▰'.repeat(count)+'▱'.repeat(8-count);
 const state=g.closed?(count===8?'🏆 כל הזוגות נמצאו!':'🛑 המשחק נעצר.'):
  g.resolving?'הזוג לא תואם. הקלפים ייסגרו עוד רגע.':
  g.turn?'התור של <@'+g.turn+'> לבחור קלף נוסף.':'בחרו קלף כדי להתחיל תור.';
 const description='גלו שני קלפים זהים כדי לזכות ב־**5 נקודות**.\n\n'+progress+'  **'+count+'/8** זוגות\n'+state+'\n\n**ניקוד במשחק**\n'+ranking;
 const embed=new EmbedBuilder().setColor(g.closed?0x36c98f:0x8b5cf6)
  .setTitle('🌌 קוד הגלקסיה · משחק זיכרון').setDescription(description)
  .setFooter({text:'כל הקלפים משותפים לכל המשתתפים'});
 const rows=[];
 for(let row=0;row<4;row++){
  const buttons=[];
  for(let col=0;col<4;col++){
   const n=row*4+col,shown=g.matched[n]||g.open.includes(n);
   const b=new ButtonBuilder().setCustomId('galaxy:'+g.id+':'+n)
    .setLabel(String(n+1).padStart(2,'0')).setStyle(g.matched[n]?ButtonStyle.Success:shown?ButtonStyle.Primary:ButtonStyle.Secondary)
    .setDisabled(g.closed||g.matched[n]||g.open.includes(n)||g.resolving);
   if(shown)b.setEmoji(g.cards[n]);
   buttons.push(b);
  }
  rows.push(new ActionRowBuilder().addComponents(buttons));
 }
 return g.plain?{content:'🌌 קוד הגלקסיה\n'+description,embeds:[],components:rows,allowedMentions:{parse:[]}}:
  {content:'',embeds:[embed],components:rows,allowedMentions:{parse:[]}};
}
function publish(g){
 const payload=render(g);
 g.pending=g.pending.catch(()=>{}).then(()=>g.message.edit(payload));
 g.pending.catch(e=>console.error('Board:',e.message));return g.pending;
}
function closeTurn(g){clearTimeout(g.timer);g.timer=null;g.turn=null;g.open=[];g.resolving=false;}
function stopGame(g){g.closed=true;clearTimeout(g.timer);rooms.delete(g.channel);return publish(g);}
const cmds=[
 new SlashCommandBuilder().setName('star-rush').setDescription('פתיחת קוד הגלקסיה'),
 new SlashCommandBuilder().setName('star-chase').setDescription('פתיחת קוד הגלקסיה'),
 new SlashCommandBuilder().setName('galaxy-memory').setDescription('פתיחת משחק הזיכרון קוד הגלקסיה'),
 new SlashCommandBuilder().setName('galaxy-stop').setDescription('עצירת משחק הזיכרון'),
 new SlashCommandBuilder().setName('stars-shop').setDescription('חנות התארים'),
 new SlashCommandBuilder().setName('stars-profile').setDescription('הנקודות והתארים שלך'),
 new SlashCommandBuilder().setName('stars-equip').setDescription('בחירת תואר')
].map(c=>c.toJSON());
async function register(id){
 const rest=new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN);
 for(const cmd of cmds)await rest.post(Routes.applicationGuildCommands(client.user.id,id),{body:cmd});
}
client.once(Events.ClientReady,async c=>{
 try{const app=await c.application.fetch();owner ||= app.owner?.ownerId||app.owner?.id;}catch(e){console.error(e.message);}
 for(const guild of c.guilds.cache.values())try{await register(guild.id);}catch(e){console.error(e.message);}
 console.log('Galaxy Memory ready');
});
client.on(Events.GuildCreate,g=>register(g.id).catch(e=>console.error(e.message)));
client.on(Events.InteractionCreate,async i=>{
 if(!i.inGuild())return;
 try{
  if(i.isChatInputCommand()){
   if(['galaxy-memory','galaxy-stop','star-rush','star-chase'].includes(i.commandName)){
    if(!owner||i.user.id!==owner){await privateReply(i,'רק בעל הבוט יכול להתחיל או לעצור משחק.');return;}
    const old=rooms.get(i.channelId);
    if(i.commandName==='galaxy-stop'){
     if(!old){await privateReply(i,'אין משחק פעיל בערוץ.');return;}
     await stopGame(old);await privateReply(i,'המשחק נעצר.');return;
    }
    if(old){await privateReply(i,'כבר יש משחק פעיל בערוץ.');return;}
    const g={id:randomUUID(),channel:i.channelId,cards:shuffle([...symbols,...symbols]),matched:Array(16).fill(false),
     open:[],turn:null,resolving:false,closed:false,scores:new Map(),pending:Promise.resolve(),
     plain:!i.appPermissions?.has(PermissionFlagsBits.EmbedLinks)};
    rooms.set(g.channel,g);
    try{await i.reply(render(g));g.message=await i.fetchReply();}
    catch(e){rooms.delete(g.channel);throw e;}
    return;
   }
   const a=account(i.guildId,i.user.id);
   if(i.commandName==='stars-profile'){
    await privateReply(i,'⭐ יתרה: '+a.balance+'\nסה״כ: '+a.total+'\nתואר: '+(a.equipped?store[a.equipped-1].name:'ללא')+'\nבבעלותך: '+(a.owned.map(n=>store[n-1].name).join(' · ')||'אין'));return;
   }
   if(i.commandName==='stars-shop'){
    const menu=new StringSelectMenuBuilder().setCustomId('stars:buy').setPlaceholder('בחר תואר לקנייה')
     .addOptions(store.map(p=>({label:p.name,description:p.price+' נקודות',value:String(p.id)})));
    await privateReply(i,'🛒 יתרה: '+a.balance+'\n'+store.map(p=>p.price+' ⭐ · '+p.name).join('\n'),[new ActionRowBuilder().addComponents(menu)]);return;
   }
   if(i.commandName==='stars-equip'){
    if(!a.owned.length){await privateReply(i,'קנה קודם תואר בחנות.');return;}
    const menu=new StringSelectMenuBuilder().setCustomId('stars:equip').setPlaceholder('בחר תואר')
     .addOptions([{label:'ללא תואר',value:'0'},...a.owned.map(n=>({label:store[n-1].name,value:String(n)}))]);
    await privateReply(i,'בחר תואר',[new ActionRowBuilder().addComponents(menu)]);return;
   }
  }
  if(i.isStringSelectMenu()&&['stars:buy','stars:equip'].includes(i.customId)){
   const a=account(i.guildId,i.user.id),n=Number(i.values[0]),p=store[n-1];
   if(i.customId==='stars:equip'){
    if(n!==0&&!a.owned.includes(n)){await privateReply(i,'התואר לא בבעלותך.');return;}
    a.equipped=n;save();await i.update({content:'התואר עודכן.',components:[]});return;
   }
   if(!p||a.owned.includes(n)||a.balance<p.price){await privateReply(i,'לא ניתן לקנות את התואר הזה.');return;}
   a.balance-=p.price;a.owned.push(n);a.equipped=n;save();
   await i.update({content:'✅ קנית '+p.name+' · יתרה '+a.balance,components:[]});return;
  }
  if(!i.isButton()||!i.customId.startsWith('galaxy:'))return;
  const [,id,slot]=i.customId.split(':'),n=Number(slot),g=rooms.get(i.channelId);
  if(!g||g.id!==id||g.closed||!Number.isInteger(n)||n<0||n>=16||g.resolving||
     g.matched[n]||g.open.includes(n)||(g.turn&&g.turn!==i.user.id)){
   await i.deferUpdate();return;
  }
  clearTimeout(g.timer);
  if(!g.turn){
   g.turn=i.user.id;g.open=[n];
   g.timer=setTimeout(()=>{if(g.closed)return;closeTurn(g);publish(g);},15000);
   const ack=i.deferUpdate(),update=publish(g);await ack;await update;return;
  }
  g.open.push(n);
  if(g.cards[g.open[0]]===g.cards[n]){
   const a=account(i.guildId,i.user.id);a.balance+=5;a.total+=5;
   try{save();}catch(e){a.balance-=5;a.total-=5;closeTurn(g);await i.deferUpdate();await publish(g);throw e;}
   for(const k of g.open)g.matched[k]=true;
   g.scores.set(i.user.id,(g.scores.get(i.user.id)||0)+5);closeTurn(g);
   if(g.matched.every(Boolean)){g.closed=true;rooms.delete(g.channel);}
   const ack=i.deferUpdate(),update=publish(g);await ack;await update;return;
  }
  g.resolving=true;
  g.timer=setTimeout(()=>{if(g.closed)return;closeTurn(g);publish(g);},1800);
  const ack=i.deferUpdate(),update=publish(g);await ack;await update;
 }catch(e){console.error('Game:',e.message);if(!i.replied&&!i.deferred)await privateReply(i,'אירעה שגיאה. נסו שוב.').catch(()=>{});}
});
createServer((req,res)=>{res.writeHead(200);res.end('Galaxy Memory is running');})
 .listen(Number(process.env.PORT||3000),'0.0.0.0');
client.login(process.env.DISCORD_TOKEN);
