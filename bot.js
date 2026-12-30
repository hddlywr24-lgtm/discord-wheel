import { Client, GatewayIntentBits, Events, REST, Routes, SlashCommandBuilder,
  EmbedBuilder, AttachmentBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  PermissionFlagsBits, MessageFlags } from 'discord.js';
import { createServer } from 'node:http';
import { randomInt } from 'node:crypto';
import { stillWheel, spinVideo } from './video-wheel.js';

if(!process.env.DISCORD_TOKEN) throw new Error('Missing DISCORD_TOKEN');
const client=new Client({intents:[GatewayIntentBits.Guilds]});
let owner=process.env.WHEEL_OWNER_ID;
const busy=new Set(), panels=new Map();
let renderQueue=Promise.resolve();
const prizes=['VIP','הגרלה','1500 נקודות','תפקיד מיוחד','יהלומים','נסה שוב','נסה שוב','פרס הפתעה'];
const privateReply=(i,content)=>i.reply({content,flags:MessageFlags.Ephemeral});
const button=(id,label,style)=>new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const controls=(mode,loading=false)=>[new ActionRowBuilder().addComponents(
  button('chatwheel:'+mode+':spin',loading?'⏳ הסיבוב בדרך…':'🎡 סובב עכשיו',ButtonStyle.Primary).setDisabled(loading),
  button('chatwheel:'+mode+':refresh','🔄 עדכן',ButtonStyle.Secondary).setDisabled(loading)),
  new ActionRowBuilder().addComponents(
    button('chatwheel:members:mode','👥 חברי השרת',ButtonStyle.Secondary).setDisabled(loading),
    button('chatwheel:prizes:mode','🎁 פרסים',ButtonStyle.Secondary).setDisabled(loading))];
async function members(guildId){
  const names=[];let after='0';
  while(true){
    const page=await client.rest.get(Routes.guildMembers(guildId),{query:new URLSearchParams({limit:'1000',after})});
    for(const m of page) if(m.user&&!m.user.bot) names.push(m.nick||m.user.global_name||m.user.username);
    if(page.length<1000) break;
    const next=page.at(-1)?.user?.id;if(!next||next===after) break;after=next;
  }
  if(names.length<2) throw new Error('צריך לפחות שני חברים שאינם בוטים.');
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
// Render one random result ahead of time. Serialize renders to avoid overloading the host.
function warm(names,mode){
  const state={names,mode,video:null,job:null};
  const index=randomInt(names.length);
  state.job=renderQueue.then(()=>spinVideo(names,index)).then(video=>{
    if(video.length>8*1024*1024) throw new Error('Video too large');
    state.video=video;return video;
  });
  renderQueue=state.job.catch(e=>{console.error('Video preparation failed:',e.message);});
  return state;
}
function remember(id,state){
  panels.delete(id);panels.set(id,state);
  while(panels.size>30) panels.delete(panels.keys().next().value);
}
client.once(Events.ClientReady,async c=>{
  try{const app=await c.application.fetch();owner ||= app.owner?.ownerId||app.owner?.id;}
  catch(e){console.error('Owner lookup failed:',e.message);}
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
  const key=command?'command:'+i.id:i.message.id;
  if(busy.has(key)){await privateReply(i,'הסיבוב כבר בתהליך.');return;}
  busy.add(key);
  try{
    if(command) await i.deferReply();else await i.deferUpdate();
    if(action!=='spin'){
      const names=await entries(mode,i.guildId);
      const p=panel(names,mode);if(click) p.attachments=[];
      const message=await i.editReply(p);
      remember(message.id,warm(names,mode));return;
    }
    await i.editReply({components:controls(mode,true)});
    let state=panels.get(key);
    if(!state||state.mode!==mode){
      state=warm(await entries(mode,i.guildId),mode);remember(key,state);
    }
    const video=state.video||await state.job;
    const files=[new AttachmentBuilder(video,{name:'wheel-spin.mp4'})];
    if(state.names.length>48) files.push(new AttachmentBuilder(Buffer.from(state.names.join('\n'),'utf8'),{name:'participants.txt'}));
    await i.editReply({content:'🎡 סרטון הסיבוב',embeds:[],attachments:[],files,
      components:controls(mode),allowedMentions:{parse:[]}});
    remember(key,warm(state.names,mode));
  }catch(e){
    console.error('Wheel failed:',e.message);
    const message='לא ניתן להכין את הגלגל כרגע. נסה לעדכן או לבחור פרסים.';
    if(i.deferred||i.replied) await i.editReply({content:message,embeds:[],attachments:[],components:controls('prizes')}).catch(()=>{});
    else await privateReply(i,message).catch(()=>{});
    panels.delete(key);
  }finally{busy.delete(key);}
});
createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/plain'});res.end('NovaZone Wheel is running');})
  .listen(Number(process.env.PORT||3000),'0.0.0.0');
client.login(process.env.DISCORD_TOKEN);
