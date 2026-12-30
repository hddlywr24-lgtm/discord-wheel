import { Client, GatewayIntentBits, Events, REST, Routes, SlashCommandBuilder,
  EmbedBuilder, AttachmentBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  PermissionFlagsBits, MessageFlags, escapeMarkdown } from 'discord.js';
import { createServer } from 'node:http';
import { randomInt } from 'node:crypto';
import { stillWheel, spinVideo } from './video-wheel.js';

if(!process.env.DISCORD_TOKEN) throw new Error('Missing DISCORD_TOKEN');
const client=new Client({intents:[GatewayIntentBits.Guilds]});
let owner=process.env.WHEEL_OWNER_ID;
const busy=new Set();
const prizes=['VIP','הגרלה','1500 נקודות','תפקיד מיוחד','יהלומים','נסה שוב','נסה שוב','פרס הפתעה'];
const privateReply=(i,content)=>i.reply({content,flags:MessageFlags.Ephemeral});
const button=(id,label,style)=>new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const controls=mode=>[new ActionRowBuilder().addComponents(
  button('chatwheel:'+mode+':spin','🎡 סובב עכשיו',ButtonStyle.Primary),
  button('chatwheel:'+mode+':refresh','🔄 עדכן',ButtonStyle.Secondary)),
  new ActionRowBuilder().addComponents(
    button('chatwheel:members:mode','👥 חברי השרת',ButtonStyle.Secondary),
    button('chatwheel:prizes:mode','🎁 פרסים',ButtonStyle.Secondary))];

async function members(guildId){
  const names=[];let after='0';
  while(true){
    const page=await client.rest.get(Routes.guildMembers(guildId),{
      query:new URLSearchParams({limit:'1000',after})});
    for(const m of page) if(m.user&&!m.user.bot) names.push(m.nick||m.user.global_name||m.user.username);
    if(page.length<1000) break;
    const next=page.at(-1)?.user?.id;if(!next||next===after) break;after=next;
  }
  if(names.length<2) throw new Error('צריך לפחות שני חברים בגלגל.');
  return names;
}
async function entries(mode,guildId){return mode==='members'?await members(guildId):prizes;}
function panel(names,mode){
  const embed=new EmbedBuilder().setColor(0xe2b557).setTitle('🎡 גלגל המזל של NovaZone')
    .setDescription((mode==='members'?'חברי השרת':'פרסים')+' בגלגל · '+names.length+' משתתפים\nרק בעל הבוט יכול להתחיל סיבוב.')
    .setImage('attachment://wheel.png').setFooter({text:'NovaZone Wheel'});
  const files=[new AttachmentBuilder(stillWheel(names),{name:'wheel.png'})];
  if(names.length>48) files.push(new AttachmentBuilder(Buffer.from(names.join('\n'),'utf8'),{name:'participants.txt'}));
  return {content:'',embeds:[embed],files,components:controls(mode),allowedMentions:{parse:[]}};
}
client.once(Events.ClientReady,async c=>{
  try{
    const app=await c.application.fetch();owner ||= app.owner?.ownerId||app.owner?.id;
  }catch(e){console.error('Owner lookup failed:',e.message);}
  try{
    const command=new SlashCommandBuilder().setName('wheel-panel')
      .setDescription('פרסום גלגל מזל בצ׳אט').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).toJSON();
    const route=process.env.GUILD_ID
      ?Routes.applicationGuildCommands(c.user.id,process.env.GUILD_ID):Routes.applicationCommands(c.user.id);
    await new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN).post(route,{body:command});
    console.log('Ready:',c.user.tag);
  }catch(e){console.error('Command registration failed:',e.message);}
});
client.on(Events.InteractionCreate,async i=>{
  if(!i.inGuild()) return;
  const command=i.isChatInputCommand()&&i.commandName==='wheel-panel';
  const click=i.isButton()&&i.customId.startsWith('chatwheel:');
  if(!command&&!click) return;
  if(command&&!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)){
    await privateReply(i,'רק מנהלי שרת יכולים לפרסם לוח.');return;
  }
  if(click&&(!owner||i.user.id!==owner)){
    await privateReply(i,'רק בעל הבוט יכול להפעיל את הגלגל.');return;
  }
  const mode=command?'members':i.customId.split(':')[1];
  const action=command?'panel':i.customId.split(':')[2];
  if(!['members','prizes'].includes(mode)) return;
  const key=i.guildId;
  if(busy.has(key)){await privateReply(i,'הגלגל כבר בהכנה או בסיבוב.');return;}
  busy.add(key);
  try{
    if(command) await i.deferReply();else await i.deferUpdate();
    const names=await entries(mode,i.guildId);
    if(action!=='spin'){
      const p=panel(names,mode);if(click) p.attachments=[];
      await i.editReply(p);return;
    }
    await i.editReply({content:'🎡 מכינים את הסיבוב…',embeds:[],attachments:[],components:[]});
    const index=randomInt(names.length), video=await spinVideo(names,index);
    if(video.length>8*1024*1024) throw new Error('הסרטון גדול מדי לשליחה.');
    const files=[new AttachmentBuilder(video,{name:'wheel-spin.mp4'})];
    if(names.length>48) files.push(new AttachmentBuilder(Buffer.from(names.join('\n'),'utf8'),{name:'participants.txt'}));
    await i.editReply({content:'🎡 הגלגל מסתובב…',embeds:[],attachments:[],
      files,components:controls(mode),allowedMentions:{parse:[]}});
    await new Promise(r=>setTimeout(r,7000));
    await i.editReply({content:'🏆 התוצאה: **'+escapeMarkdown(names[index].slice(0,80))+'**',
      allowedMentions:{parse:[]}});
  }catch(e){
    console.error('Wheel failed:',e.message);
    const message='לא ניתן להכין את הגלגל. למצב חברים יש להפעיל Server Members Intent. נסה שוב או בחר פרסים.';
    if(i.deferred||i.replied) await i.editReply({content:message,embeds:[],attachments:[],components:controls('prizes')}).catch(()=>{});
    else await privateReply(i,message).catch(()=>{});
  }finally{busy.delete(key);}
});
createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/plain'});res.end('NovaZone Wheel is running');})
  .listen(Number(process.env.PORT||3000),'0.0.0.0');
client.login(process.env.DISCORD_TOKEN);
