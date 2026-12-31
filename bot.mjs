import {Client,GatewayIntentBits,Events,REST,Routes,SlashCommandBuilder,PermissionFlagsBits,
  ActionRowBuilder,ButtonBuilder,ButtonStyle,EmbedBuilder,MessageFlags,StringSelectMenuBuilder} from 'discord.js';
import {randomInt,randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {resolve} from 'node:path';
import {createServer} from 'node:http';
if(!process.env.DISCORD_TOKEN)throw new Error('Missing DISCORD_TOKEN');
const client=new Client({intents:[GatewayIntentBits.Guilds]});
const sessions=new Map();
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
    .setFooter({text:'כל תפיסה מזכה ב־5 נקודות לחנות'});
}
function buttons(g,disabled=false){
  return [new ActionRowBuilder().addComponents(g.choices.map((emoji,i)=>
    new ButtonBuilder().setCustomId('rush:'+g.id+':'+g.round+':'+i)
      .setEmoji(emoji).setStyle(ButtonStyle.Secondary).setDisabled(disabled)))];
}
function gamePayload(g,disabled=false,finished=false){
  const embed=board(g,finished);
  if(g.plain){
    const d=embed.toJSON();
    return {content:d.title+'\n'+d.description,embeds:[],components:finished?[]:buttons(g,disabled),allowedMentions:{parse:[]}};
  }
  return {content:'',embeds:[embed],components:finished?[]:buttons(g,disabled),allowedMentions:{parse:[]}};
}
function later(g,fn,ms){
  clearTimeout(g.timer);g.timer=setTimeout(()=>fn().catch(e=>{console.error('Timer:',e.message);games.delete(g.id);}),ms);
}
async function next(g,initialInteraction=null){
  clearTimeout(g.timer);
  if(g.round>=g.total){
    g.closed=true;games.delete(g.id);
    await g.edit(gamePayload(g,true,true));return;
  }
  g.round++;g.locked=false;g.attempted=new Set();
  g.choices=shuffled(['⭐',...shuffled(decoys).slice(0,4)]);
  g.status='מי יתפוס את הכוכב ראשון? יש לכם 12 שניות.';
  const payload=gamePayload(g);
  if(initialInteraction)g.message=await initialInteraction.editReply(payload);
  else await g.edit(payload);
  if(g.locked||g.closed)return;
  later(g,async()=>{
    if(g.locked||g.closed)return;
    g.locked=true;g.status='⌛ הזמן נגמר בסיבוב הזה.';
    await g.edit(gamePayload(g,true));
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
  new SlashCommandBuilder().setName('star-chase').setDescription('משחק חי: תפוס את הכוכב וזכה ב־5 נקודות'),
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
      if(i.commandName==='star-chase'){
        const key=randomUUID();
        sessions.set(key,{guild:i.guildId,user:i.user.id,expires:Date.now()+300000,started:0,claimed:false});
        const base=(process.env.RENDER_EXTERNAL_URL||process.env.PUBLIC_URL||'http://localhost:'+(process.env.PORT||3000)).replace(/\/$/,'');
        const link=new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('פתח את המשחק').setURL(base+'/chase?key='+key);
        await i.reply({content:'⭐ המשחק האישי שלך מוכן. פתח אותו ותפוס את הכוכב בשביל 5 נקודות.',components:[new ActionRowBuilder().addComponents(link)],flags:MessageFlags.Ephemeral});
        return;
      }
      if(i.commandName==='star-rush'){
        if(!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)){await privateReply(i,'רק מנהלים פותחים משחק.');return;}
        await i.deferReply();
        const g={id:randomUUID(),guild:i.guildId,plain:!i.appPermissions?.has(PermissionFlagsBits.EmbedLinks),
          round:0,total:i.options.getInteger('rounds')||20,scores:new Map(),locked:true,closed:false};
        g.edit=async payload=>{
          try{return await i.editReply(payload);}catch(e){if(g.message)return g.message.edit(payload);throw e;}
        };
        games.set(g.id,g);
        try{await next(g,i);}catch(e){games.delete(g.id);throw e;}
        return;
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
    g.scores.set(i.user.id,(g.scores.get(i.user.id)||0)+5);
    const a=account(i.guildId,i.user.id);a.balance+=5;a.total+=5;
    try{save();}catch(e){
      a.balance-=5;a.total-=5;g.scores.set(i.user.id,g.scores.get(i.user.id)-5);
      g.closed=true;games.delete(g.id);
      await privateReply(i,'לא ניתן לשמור נקודות כרגע. המשחק נעצר.');
      await g.edit(gamePayload(g,true,true)).catch(()=>{});
      throw e;
    }
    g.status='⚡ <@'+i.user.id+'> תפס את הכוכב!';
    try{
      await i.deferUpdate();
      await g.edit(gamePayload(g,true));
    }finally{later(g,()=>next(g),1600);}
  }catch(e){console.error('Game:',e.message);
    if(i.isChatInputCommand()&&i.deferred&&!i.replied)
      await i.editReply({content:'לא ניתן לפתוח את המשחק כרגע. נסו שוב.',embeds:[],components:[]}).catch(()=>{});
    else if(!i.replied&&!i.deferred)await privateReply(i,'אירעה שגיאה במשחק.').catch(()=>{});
  }
});
const chaseHtml=Buffer.from('PCFkb2N0eXBlIGh0bWw+CjxodG1sIGxhbmc9ImhlIiBkaXI9InJ0bCI+PGhlYWQ+PG1ldGEgY2hhcnNldD0idXRmLTgiPjxtZXRhIG5hbWU9InZpZXdwb3J0IiBjb250ZW50PSJ3aWR0aD1kZXZpY2Utd2lkdGgsaW5pdGlhbC1zY2FsZT0xIj4KPHRpdGxlPlN0YXIgQ2hhc2U8L3RpdGxlPgo8c3R5bGU+Cip7Ym94LXNpemluZzpib3JkZXItYm94fWJvZHl7bWFyZ2luOjA7YmFja2dyb3VuZDojMDAwO2NvbG9yOiNmM2Y1ZmY7Zm9udDoxNnB4IHN5c3RlbS11aSxBcmlhbCxzYW5zLXNlcmlmO21pbi1oZWlnaHQ6MTAwdmg7ZGlzcGxheTpncmlkO3BsYWNlLWl0ZW1zOmNlbnRlcjtwYWRkaW5nOjE4cHh9Cm1haW57d2lkdGg6bWluKDg2MHB4LDEwMCUpfWhlYWRlcntkaXNwbGF5OmZsZXg7YWxpZ24taXRlbXM6Y2VudGVyO2p1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuO2dhcDoxMnB4O21hcmdpbi1ib3R0b206MTJweH1oMXttYXJnaW46MDtmb250LXNpemU6Y2xhbXAoMjRweCw1dncsNDBweCl9c21hbGx7Y29sb3I6I2E4YjdkYztsZXR0ZXItc3BhY2luZzouMWVtfSAuYmFkZ2V7YmFja2dyb3VuZDojMjkyMzQ0O2NvbG9yOiNmZmUyOWE7Ym9yZGVyOjFweCBzb2xpZCAjNjk1Yjg1O3BhZGRpbmc6OHB4IDE0cHg7Ym9yZGVyLXJhZGl1czozMHB4O3doaXRlLXNwYWNlOm5vd3JhcH0KY2FudmFze2Rpc3BsYXk6YmxvY2s7d2lkdGg6MTAwJTthc3BlY3QtcmF0aW86ODAwLzQ4MDtib3JkZXI6MXB4IHNvbGlkICM0MTUxN2Q7Ym9yZGVyLXJhZGl1czoyMnB4O2JhY2tncm91bmQ6IzAwMDt0b3VjaC1hY3Rpb246bm9uZTtjdXJzb3I6Y3Jvc3NoYWlyO291dGxpbmUtb2Zmc2V0OjRweH0KZm9vdGVye2Rpc3BsYXk6ZmxleDtqdXN0aWZ5LWNvbnRlbnQ6c3BhY2UtYmV0d2VlbjthbGlnbi1pdGVtczpjZW50ZXI7Z2FwOjEycHg7ZmxleC13cmFwOndyYXA7bWFyZ2luLXRvcDoxNHB4fWJ1dHRvbntib3JkZXI6MDtib3JkZXItcmFkaXVzOjEycHg7YmFja2dyb3VuZDojZmZjZjY4O2NvbG9yOiMyNDE3MDA7cGFkZGluZzoxMnB4IDI2cHg7Zm9udC1zaXplOjE3cHg7Zm9udC13ZWlnaHQ6NzUwO2N1cnNvcjpwb2ludGVyfWJ1dHRvbjpkaXNhYmxlZHtvcGFjaXR5Oi41NTtjdXJzb3I6ZGVmYXVsdH0jc3RhdHVze2NvbG9yOiNjM2NmZWU7bGluZS1oZWlnaHQ6MS41fXB7bWFyZ2luOjhweCAwIDE0cHg7Y29sb3I6I2MzY2ZlZX0KPC9zdHlsZT48L2hlYWQ+PGJvZHk+PG1haW4+PGhlYWRlcj48ZGl2PjxzbWFsbD4gTk9WQSDigKIgU1RBUiBDSEFTRSA8L3NtYWxsPjxoMT7irZAg16rXpNeV16Eg15DXqiDXlNeb15XXm9eRPC9oMT48L2Rpdj48ZGl2IGNsYXNzPSJiYWRnZSI+KzUg16DXp9eV15PXldeqPC9kaXY+PC9oZWFkZXI+CjxwPten16jXkdeVINeQ16og15TXodee158g15zXm9eV15vXkSDXldec15fXpteVINei15zXmdeVINec16TXoNeZINep15TXldeQINeR15XXqNeXITwvcD4KPGNhbnZhcyBpZD0iYXJlbmEiIHdpZHRoPSI4MDAiIGhlaWdodD0iNDgwIiB0YWJpbmRleD0iMCIgYXJpYS1sYWJlbD0i15bXmdeo16og15TXntep15fXpy4g15DXpNep16gg15LXnSDXnNeU15bXmdeWINeh157XnyDXotedINeU15fXpteZ150g15XXnNec15fXldelINeo15XXldeXINec16rXpNeZ16HXlC4iPjwvY2FudmFzPgo8Zm9vdGVyPjxzcGFuIGlkPSJzdGF0dXMiIHJvbGU9InN0YXR1cyIgYXJpYS1saXZlPSJwb2xpdGUiPtec15fXpteVINei15wg15TXqteX15zXlCDXm9eT15kg15zXqdeX16cuPC9zcGFuPjxidXR0b24gaWQ9InN0YXJ0Ij7XlNeq15fXnNeUPC9idXR0b24+PC9mb290ZXI+PC9tYWluPgo8c2NyaXB0Pgpjb25zdCBjYW52YXM9ZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2FyZW5hJyksY3R4PWNhbnZhcy5nZXRDb250ZXh0KCcyZCcpLGJ1dHRvbj1kb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnc3RhcnQnKSxzdGF0dXNFbD1kb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnc3RhdHVzJyk7CmNvbnN0IGtleT1uZXcgVVJMU2VhcmNoUGFyYW1zKGxvY2F0aW9uLnNlYXJjaCkuZ2V0KCdrZXknKSxXPTgwMCxIPTQ4MDsKbGV0IG1vZGU9J2lkbGUnLHN0YXI9e3g6NDAwLHk6MjQwLHZ4OjAsdnk6MH0sY3Vyc29yPXt4OjEwMCx5OjEwMCxhY3RpdmU6ZmFsc2V9LGxhc3Q9MCxzdGFydGVkPTAscGFydGljbGVzPVtdLGtleXM9bmV3IFNldCgpLGRlbW89MDsKY29uc3Qgc3RhcnM9QXJyYXkuZnJvbSh7bGVuZ3RoOjEwNX0sKF8saSk9Pih7eDooaSoxMzcuNTEpJVcseTooaSppKjMxLjcrMjkpJUgscjoxKyhpJTQpKi4zNX0pKTsKZnVuY3Rpb24gcG9pbnQoZSl7Y29uc3Qgcj1jYW52YXMuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7cmV0dXJuIHt4OihlLmNsaWVudFgtci5sZWZ0KSpXL3Iud2lkdGgseTooZS5jbGllbnRZLXIudG9wKSpIL3IuaGVpZ2h0fTt9CmZ1bmN0aW9uIHN0YXJTaGFwZSh4LHkscixhbmdsZSl7Y3R4LmJlZ2luUGF0aCgpO2ZvcihsZXQgaT0wO2k8MTA7aSsrKXtsZXQgYT1hbmdsZStpKk1hdGguUEkvNSxycj1pJTI/ciouNDU6cjtsZXQgcHg9eCtNYXRoLmNvcyhhKSpycixweT15K01hdGguc2luKGEpKnJyO2k/Y3R4LmxpbmVUbyhweCxweSk6Y3R4Lm1vdmVUbyhweCxweSk7fWN0eC5jbG9zZVBhdGgoKTt9CmZ1bmN0aW9uIGRyYXcodCl7CiBjb25zdCBiZz1jdHguY3JlYXRlUmFkaWFsR3JhZGllbnQoNDAwLDIyMCwzMCw0MDAsMjQwLDQ5MCk7YmcuYWRkQ29sb3JTdG9wKDAsJyMwMDAwMDAnKTtiZy5hZGRDb2xvclN0b3AoMSwnIzAwMDAwMCcpO2N0eC5maWxsU3R5bGU9Ymc7Y3R4LmZpbGxSZWN0KDAsMCxXLEgpOwogZm9yKGNvbnN0IHAgb2YgcGFydGljbGVzKXtjdHguZ2xvYmFsQWxwaGE9TWF0aC5tYXgoMCxwLmxpZmUpO2N0eC5maWxsU3R5bGU9cC5jb2xvcjtjdHguYmVnaW5QYXRoKCk7Y3R4LmFyYyhwLngscC55LDMsMCxNYXRoLlBJKjIpO2N0eC5maWxsKCk7fWN0eC5nbG9iYWxBbHBoYT0xOwogY29uc3QgcHVsc2U9MStNYXRoLnNpbih0LzIxMCkqLjA0OwogY3R4LnNhdmUoKTtjdHguc2hhZG93Q29sb3I9JyNmZmNmNTcnO2N0eC5zaGFkb3dCbHVyPTI0O3N0YXJTaGFwZShzdGFyLngsc3Rhci55LDI0KnB1bHNlLC1NYXRoLlBJLzIpO2N0eC5maWxsU3R5bGU9JyNmZmQ0NWMnO2N0eC5maWxsKCk7Y3R4LnNoYWRvd0JsdXI9MDtjdHguc3Ryb2tlU3R5bGU9JyNmZmYwYWYnO2N0eC5saW5lV2lkdGg9MjtjdHguc3Ryb2tlKCk7Y3R4LnJlc3RvcmUoKTsKIGlmKG1vZGU9PT0nZGVtbycpe2xldCBmPU1hdGgubWluKDEsKHQtZGVtbykvMTEwMCk7bGV0IHg9OTArKDQwMC05MCkqZix5PTM4NSsoMjQwLTM4NSkqZjtjdHguZmlsbFN0eWxlPScjZmZmJztjdHguc3Ryb2tlU3R5bGU9JyMxNzIwMzknO2N0eC5saW5lV2lkdGg9MjtjdHguYmVnaW5QYXRoKCk7Y3R4Lm1vdmVUbyh4LHkpO2N0eC5saW5lVG8oeCs0LHkrMjUpO2N0eC5saW5lVG8oeCsxMSx5KzE2KTtjdHgubGluZVRvKHgrMjAseSsxNSk7Y3R4LmNsb3NlUGF0aCgpO2N0eC5maWxsKCk7Y3R4LnN0cm9rZSgpO30KIGlmKGN1cnNvci5hY3RpdmUmJm1vZGU9PT0ncGxheScpe2N0eC5zdHJva2VTdHlsZT0nIzljZThmZic7Y3R4LmxpbmVXaWR0aD0yO2N0eC5iZWdpblBhdGgoKTtjdHguYXJjKGN1cnNvci54LGN1cnNvci55LDEyLDAsTWF0aC5QSSoyKTtjdHguc3Ryb2tlKCk7fQp9CmZ1bmN0aW9uIGZyYW1lKHQpewogY29uc3QgZHQ9TWF0aC5taW4oLjAzNSwodC0obGFzdHx8dCkpLzEwMDApO2xhc3Q9dDsKIGlmKG1vZGU9PT0nZGVtbycmJnQtZGVtbz4xMjAwKXttb2RlPSdwbGF5JztzdGF0dXNFbC50ZXh0Q29udGVudD0n15TXm9eV15vXkSDXkdeV16jXlyEg15zXl9em15Ug16LXnNeZ15Ug15vXk9eZINec16rXpNeV16EuJztjdXJzb3IuYWN0aXZlPWZhbHNlO30KIGlmKG1vZGU9PT0ncGxheScpewogIGxldCBkeD0oa2V5cy5oYXMoJ0Fycm93UmlnaHQnKT8xOjApLShrZXlzLmhhcygnQXJyb3dMZWZ0Jyk/MTowKSxkeT0oa2V5cy5oYXMoJ0Fycm93RG93bicpPzE6MCktKGtleXMuaGFzKCdBcnJvd1VwJyk/MTowKTsKICBpZihkeHx8ZHkpe2N1cnNvci5hY3RpdmU9dHJ1ZTtjdXJzb3IueD1NYXRoLm1heCgwLE1hdGgubWluKFcsY3Vyc29yLngrZHgqMzAwKmR0KSk7Y3Vyc29yLnk9TWF0aC5tYXgoMCxNYXRoLm1pbihILGN1cnNvci55K2R5KjMwMCpkdCkpO30KICBpZihjdXJzb3IuYWN0aXZlKXsKICAgbGV0IHg9c3Rhci54LWN1cnNvci54LHk9c3Rhci55LWN1cnNvci55LGQ9TWF0aC5oeXBvdCh4LHkpfHwuMDE7CiAgIGlmKGQ8MTQ1KXtzdGFyLnZ4Kz14L2QqMTA1MCpkdDtzdGFyLnZ5Kz15L2QqMTA1MCpkdDt9CiAgfQogIGNvbnN0IHNwZWVkPU1hdGguaHlwb3Qoc3Rhci52eCxzdGFyLnZ5KTtpZihzcGVlZD4yNjUpe3N0YXIudngqPTI2NS9zcGVlZDtzdGFyLnZ5Kj0yNjUvc3BlZWQ7fQogIHN0YXIudngqPU1hdGgucG93KC44OCxkdCo2MCk7c3Rhci52eSo9TWF0aC5wb3coLjg4LGR0KjYwKTsKICBzdGFyLngrPXN0YXIudngqZHQ7c3Rhci55Kz1zdGFyLnZ5KmR0OwogIGlmKHN0YXIueDwyOHx8c3Rhci54PlctMjgpe3N0YXIueD1NYXRoLm1heCgyOCxNYXRoLm1pbihXLTI4LHN0YXIueCkpO3N0YXIudngqPS0uODU7fQogIGlmKHN0YXIueTwyOHx8c3Rhci55PkgtMjgpe3N0YXIueT1NYXRoLm1heCgyOCxNYXRoLm1pbihILTI4LHN0YXIueSkpO3N0YXIudnkqPS0uODU7fQogfQogcGFydGljbGVzPXBhcnRpY2xlcy5maWx0ZXIocD0+cC5saWZlPjApO2Zvcihjb25zdCBwIG9mIHBhcnRpY2xlcyl7cC54Kz1wLnZ4KmR0O3AueSs9cC52eSpkdDtwLmxpZmUtPWR0O30KIGRyYXcodCk7cmVxdWVzdEFuaW1hdGlvbkZyYW1lKGZyYW1lKTsKfQphc3luYyBmdW5jdGlvbiBwb3N0KHBhdGgpe2NvbnN0IHI9YXdhaXQgZmV0Y2gocGF0aCx7bWV0aG9kOidQT1NUJyxoZWFkZXJzOnsnQ29udGVudC1UeXBlJzonYXBwbGljYXRpb24vanNvbid9LGJvZHk6SlNPTi5zdHJpbmdpZnkoe2tleX0pfSk7Y29uc3Qgaj1hd2FpdCByLmpzb24oKTtpZighci5vayl0aHJvdyBuZXcgRXJyb3Ioai5lcnJvcnx8J9eU16TXoteV15zXlCDXoNeb16nXnNeUJyk7cmV0dXJuIGo7fQphc3luYyBmdW5jdGlvbiBjYXRjaFN0YXIoeCx5KXsKIGlmKG1vZGUhPT0ncGxheSd8fE1hdGguaHlwb3QoeC1zdGFyLngseS1zdGFyLnkpPjI5KXJldHVybjsKIG1vZGU9J3NhdmluZyc7c3RhdHVzRWwudGV4dENvbnRlbnQ9J9ep15XXnteoINeQ16og15TXoNen15XXk9eV16rigKYnOwogdHJ5e2NvbnN0IHJlc3VsdD1hd2FpdCBwb3N0KCcvY2hhc2UvY2xhaW0nKTttb2RlPSd3b24nO3N0YXR1c0VsLnRleHRDb250ZW50PSfwn46JINeq16TXodeqISDXoNeV16HXpNeVIDUg16DXp9eV15PXldeqLiDXmdeq16jXlDogJytyZXN1bHQuYmFsYW5jZTsKIGZvcihsZXQgaT0wO2k8NTU7aSsrKXtsZXQgYT1NYXRoLnJhbmRvbSgpKk1hdGguUEkqMix2PTUwK01hdGgucmFuZG9tKCkqMTgwO3BhcnRpY2xlcy5wdXNoKHt4OnN0YXIueCx5OnN0YXIueSx2eDpNYXRoLmNvcyhhKSp2LHZ5Ok1hdGguc2luKGEpKnYsbGlmZToxLGNvbG9yOlsnI2ZmZDQ1YycsJyM4MGU5ZmYnLCcjZTM5OWZmJ11baSUzXX0pO30KIGJ1dHRvbi50ZXh0Q29udGVudD0n16HXmdeZ157XoNeVJztidXR0b24uZGlzYWJsZWQ9dHJ1ZTsKIH1jYXRjaChlKXttb2RlPSdwbGF5JztzdGF0dXNFbC50ZXh0Q29udGVudD1lLm1lc3NhZ2UrJyDigJQg15DXpNep16gg15zXoNeh15XXqiDXqdeV15EuJzt9Cn0KY2FudmFzLmFkZEV2ZW50TGlzdGVuZXIoJ3BvaW50ZXJtb3ZlJyxlPT57aWYoZS5wb2ludGVyVHlwZT09PSd0b3VjaCcpcmV0dXJuO2N1cnNvcj17Li4ucG9pbnQoZSksYWN0aXZlOnRydWV9O30pOwpjYW52YXMuYWRkRXZlbnRMaXN0ZW5lcigncG9pbnRlcmxlYXZlJywoKT0+e2N1cnNvci5hY3RpdmU9ZmFsc2U7fSk7CmNhbnZhcy5hZGRFdmVudExpc3RlbmVyKCdwb2ludGVyZG93bicsZT0+e2NvbnN0IHA9cG9pbnQoZSk7Y2F0Y2hTdGFyKHAueCxwLnkpO30pOwpjYW52YXMuYWRkRXZlbnRMaXN0ZW5lcigna2V5ZG93bicsZT0+e2lmKGUua2V5LnN0YXJ0c1dpdGgoJ0Fycm93Jykpe2UucHJldmVudERlZmF1bHQoKTtrZXlzLmFkZChlLmtleSk7fWlmKGUua2V5PT09JyAnfHxlLmtleT09PSdFbnRlcicpe2UucHJldmVudERlZmF1bHQoKTtjYXRjaFN0YXIoY3Vyc29yLngsY3Vyc29yLnkpO319KTsKY2FudmFzLmFkZEV2ZW50TGlzdGVuZXIoJ2tleXVwJyxlPT5rZXlzLmRlbGV0ZShlLmtleSkpO2NhbnZhcy5hZGRFdmVudExpc3RlbmVyKCdibHVyJywoKT0+a2V5cy5jbGVhcigpKTsKYnV0dG9uLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJyxhc3luYygpPT57YnV0dG9uLmRpc2FibGVkPXRydWU7dHJ5e2F3YWl0IHBvc3QoJy9jaGFzZS9zdGFydCcpO3N0YXI9e3g6NDAwLHk6MjQwLHZ4OjAsdnk6MH07bW9kZT0ncGxheSc7c3RhdHVzRWwudGV4dENvbnRlbnQ9J9en16jXkdeVINeQ16og15TXoteb15HXqCDXnNeb15XXm9eRINeV15zXl9em15Ug16LXnNeZ15UhJztidXR0b24uaGlkZGVuPXRydWU7fWNhdGNoKGUpe3N0YXR1c0VsLnRleHRDb250ZW50PWUubWVzc2FnZTtidXR0b24uZGlzYWJsZWQ9ZmFsc2U7fX0pOwpyZXF1ZXN0QW5pbWF0aW9uRnJhbWUoZnJhbWUpOwpidXR0b24uY2xpY2soKTsKPC9zY3JpcHQ+PC9ib2R5PjwvaHRtbD4K','base64');
function respond(res,status,body,type='application/json; charset=utf-8'){
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store'});
  res.end(type.startsWith('application/json')?JSON.stringify(body):body);
}
setInterval(()=>{for(const [key,v] of sessions)if(v.expires<Date.now())sessions.delete(key);},60000).unref();
createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    if(req.method==='GET'&&url.pathname==='/chase'){
      const session=sessions.get(url.searchParams.get('key'));
      if(!session||session.expires<Date.now())return respond(res,410,'הקישור פג. פתחו משחק חדש בדיסקורד.','text/plain; charset=utf-8');
      return respond(res,200,chaseHtml,'text/html; charset=utf-8');
    }
    if(req.method==='POST'&&['/chase/start','/chase/claim'].includes(url.pathname)){
      let body='';
      for await(const chunk of req){body+=chunk;if(body.length>1024)return respond(res,413,{error:'בקשה גדולה מדי'});}
      let input;try{input=JSON.parse(body);}catch{return respond(res,400,{error:'בקשה לא תקינה'});}
      const session=sessions.get(input?.key);
      if(!session||session.expires<Date.now())return respond(res,410,{error:'הקישור פג. פתחו משחק חדש בדיסקורד'});
      if(url.pathname==='/chase/start'){
        if(session.claimed)return respond(res,409,{error:'המשחק כבר הסתיים'});
        session.started ||= Date.now();return respond(res,200,{ok:true});
      }
      if(!session.started)return respond(res,400,{error:'המשחק עדיין לא התחיל'});
      const a=account(session.guild,session.user);
      if(!session.claimed){
        a.balance+=5;a.total+=5;
        try{save();}catch(e){a.balance-=5;a.total-=5;throw e;}
        session.claimed=true;
      }
      return respond(res,200,{balance:a.balance});
    }
    if(req.method==='GET'&&url.pathname==='/')return respond(res,200,'Star Chase is running','text/plain; charset=utf-8');
    return respond(res,404,{error:'Not found'});
  }catch(e){console.error('Game page:',e.message);if(!res.headersSent)respond(res,500,{error:'לא ניתן לשמור כרגע'});else res.end();}
}).listen(Number(process.env.PORT||3000),'0.0.0.0');

client.login(process.env.DISCORD_TOKEN);
