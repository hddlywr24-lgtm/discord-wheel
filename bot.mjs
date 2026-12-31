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
const privateReply=(i,content,extra={})=>i.reply({content,flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]},...extra});
function shuffled(items){
  const a=[...items];for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;
}
function board(g,finished=false){
  const leaders=[...g.scores].sort((a,b)=>b[1]-a[1]).slice(0,10);
  const rank=leaders.length?leaders.map(([id,n],i)=>{
    const equipped=account(g.guild,id).equipped;
    return (i+1)+'. <@'+id+'> · '+n+' נק׳'+(equipped?' · '+store[equipped-1].name:'');
  }).join('\n'):'עדיין אין נקודות';
  return new EmbedBuilder().setColor(finished?0xf5b942:0x42b9e9)
    .setTitle(finished?'🏆 תפוס את הכוכב · סיכום':'⭐ תפוס את הכוכב')
    .setDescription((finished?'המשחק הסתיים!':('סיבוב '+g.round+' מתוך '+g.total+'\n'+g.status))+'\n\n**טבלת ניקוד**\n'+rank)
    .setFooter({text:'כל תפיסה מזכה בנקודה לחנות'});
}
function buttons(g,disabled=false){
  return [new ActionRowBuilder().addComponents(g.choices.map((emoji,i)=>
    new ButtonBuilder().setCustomId('rush:'+g.id+':'+g.round+':'+i)
      .setEmoji(emoji).setStyle(ButtonStyle.Secondary).setDisabled(disabled)))];
}
function later(g,fn,ms){
  clearTimeout(g.timer);g.timer=setTimeout(()=>fn().catch(e=>{console.error('Timer:',e.message);games.delete(g.id);}),ms);
}
async function next(g){
  clearTimeout(g.timer);
  if(g.round>=g.total){
    g.closed=true;games.delete(g.id);
    await g.message.edit({embeds:[board(g,true)],components:[],allowedMentions:{parse:[]}});return;
  }
  g.round++;g.locked=false;g.attempted=new Set();
  g.choices=shuffled(['⭐',...shuffled(decoys).slice(0,4)]);
  g.status='מי יתפוס את הכוכב ראשון? יש לכם 12 שניות.';
  await g.message.edit({embeds:[board(g)],components:buttons(g),allowedMentions:{parse:[]}});
  if(g.locked||g.closed)return;
  later(g,async()=>{
    if(g.locked||g.closed)return;
    g.locked=true;g.status='⌛ הזמן נגמר בסיבוב הזה.';
    await g.message.edit({embeds:[board(g)],components:buttons(g,true),allowedMentions:{parse:[]}});
    later(g,()=>next(g),1600);
  },12000);
}
function shopMenu(){
  return [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId('stars:buy').setPlaceholder('בחר תואר לקנייה')
    .addOptions(store.map(p=>({label:p.name.slice(0,100),description:p.price+' נקודות',value:String(p.id)}))))];
}
function profile(a){
  return '⭐ יתרה לקנייה · **'+a.balance+'**\n📈 נקודות שנצברו · **'+a.total+'**\n🏷️ תואר פעיל · '+(a.equipped?store[a.equipped-1].name:'ללא תואר')+
    '\n🎒 תארים בבעלותך · '+(a.owned.length?a.owned.map(id=>store[id-1].name).join(' · '):'אין עדיין');
}
const commands=[
  new SlashCommandBuilder().setName('star-rush').setDescription('פתיחת משחק תפוס את הכוכב')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addIntegerOption(o=>o.setName('rounds').setDescription('מספר סיבובים').setMinValue(5).setMaxValue(100)),
  new SlashCommandBuilder().setName('stars-shop').setDescription('חנות התארים בנקודות כוכב'),
  new SlashCommandBuilder().setName('stars-profile').setDescription('הנקודות והתארים שלך'),
  new SlashCommandBuilder().setName('stars-equip').setDescription('בחירת תואר שכבר קנית')
].map(c=>c.toJSON());
async function register(id){
  const rest=new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN);
  for(const command of commands)await rest.post(Routes.applicationGuildCommands(client.user.id,id),{body:command});
}
client.once(Events.ClientReady,async c=>{
  for(const guild of c.guilds.cache.values())try{await register(guild.id);}catch(e){console.error('Command:',e.message);}
  console.log('Star Rush ready');
});
client.on(Events.GuildCreate,g=>register(g.id).catch(e=>console.error('Command:',e.message)));
client.on(Events.InteractionCreate,async i=>{
  if(!i.inGuild())return;
  try{
    if(i.isChatInputCommand()){
      if(i.commandName==='star-rush'){
        if(!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)){await privateReply(i,'רק מנהלים פותחים משחק.');return;}
        await i.deferReply();
        const g={id:randomUUID(),guild:i.guildId,round:0,total:i.options.getInteger('rounds')||20,scores:new Map(),locked:true,closed:false};
        g.message=await i.editReply({content:'⭐ משחק חדש',embeds:[],components:[]});
        games.set(g.id,g);await next(g);return;
      }
      if(i.commandName==='stars-shop'){
        const a=account(i.guildId,i.user.id);
        const embed=new EmbedBuilder().setColor(0xf5b942).setTitle('🛒 חנות הכוכבים')
          .setDescription('יתרה · **'+a.balance+'** נקודות\n\n'+store.map(p=>p.price+' ⭐ · '+p.name).join('\n'));
        await i.reply({embeds:[embed],components:shopMenu(),flags:MessageFlags.Ephemeral});return;
      }
      if(i.commandName==='stars-profile'){
        await privateReply(i,profile(account(i.guildId,i.user.id)));return;
      }
      if(i.commandName==='stars-equip'){
        const a=account(i.guildId,i.user.id);
        if(!a.owned.length){await privateReply(i,'קנה קודם תואר עם /stars-shop.');return;}
        const menu=new StringSelectMenuBuilder().setCustomId('stars:equip').setPlaceholder('בחר תואר להצגה')
          .addOptions([{label:'ללא תואר',value:'0'},...a.owned.map(id=>({label:store[id-1].name,value:String(id)}))]);
        await i.reply({content:'בחר תואר לפרופיל שלך',components:[new ActionRowBuilder().addComponents(menu)],flags:MessageFlags.Ephemeral});return;
      }
      return;
    }
    if(i.isStringSelectMenu()&&['stars:buy','stars:equip'].includes(i.customId)){
      const a=account(i.guildId,i.user.id),id=Number(i.values[0]),item=store[id-1];
      if(i.customId==='stars:equip'){
        if(id!==0&&!a.owned.includes(id)){await privateReply(i,'התואר לא נמצא אצלך.');return;}
        a.equipped=id;save();await i.update({content:'✅ התואר עודכן.',components:[]});return;
      }
      if(!item){await privateReply(i,'פריט לא קיים.');return;}
      if(a.owned.includes(id)){await privateReply(i,'התואר כבר בבעלותך.');return;}
      if(a.balance<item.price){await privateReply(i,'אין מספיק נקודות. חסרות לך '+(item.price-a.balance)+'.');return;}
      const previous=a.equipped;
      a.balance-=item.price;a.owned.push(id);a.equipped=id;
      try{save();}catch(e){a.balance+=item.price;a.owned.pop();a.equipped=previous;throw e;}
      await i.update({content:'✅ קנית והפעלת '+item.name+' · יתרה '+a.balance,embeds:[],components:[]});return;
    }
    if(!i.isButton()||!i.customId.startsWith('rush:'))return;
    const [,id,round,pos]=i.customId.split(':'),g=games.get(id);
    if(!g||g.closed||g.locked||Number(round)!==g.round){await privateReply(i,'הסיבוב הזה הסתיים.');return;}
    if(g.attempted.has(i.user.id)){await privateReply(i,'כבר ניסית בסיבוב הזה.');return;}
    const choice=g.choices[Number(pos)];if(!choice)return;
    g.attempted.add(i.user.id);
    if(choice!=='⭐'){await privateReply(i,'לא הכוכב! נסה בסיבוב הבא.');return;}
    g.locked=true;clearTimeout(g.timer);
    g.scores.set(i.user.id,(g.scores.get(i.user.id)||0)+1);
    const a=account(i.guildId,i.user.id);a.balance++;a.total++;
    try{save();}catch(e){
      a.balance--;a.total--;g.scores.set(i.user.id,g.scores.get(i.user.id)-1);
      g.closed=true;games.delete(g.id);
      await privateReply(i,'לא ניתן לשמור נקודות כרגע. המשחק נעצר.');
      await g.message.edit({embeds:[board(g,true)],components:[]}).catch(()=>{});
      throw e;
    }
    g.status='⚡ <@'+i.user.id+'> תפס את הכוכב!';
    try{
      await i.deferUpdate();
      await g.message.edit({embeds:[board(g)],components:buttons(g,true),allowedMentions:{parse:[]}});
    }finally{later(g,()=>next(g),1600);}
  }catch(e){console.error('Game:',e.message);
    if(!i.replied&&!i.deferred)await privateReply(i,'אירעה שגיאה במשחק.').catch(()=>{});
  }
});
createServer((req,res)=>{res.writeHead(200);res.end('Star Rush is running');})
  .listen(Number(process.env.PORT||3000),'0.0.0.0');
client.login(process.env.DISCORD_TOKEN);
