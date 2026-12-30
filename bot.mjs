import {Client,GatewayIntentBits,Events,REST,Routes,SlashCommandBuilder,PermissionFlagsBits,
  ActionRowBuilder,ButtonBuilder,ButtonStyle,AttachmentBuilder,MessageFlags} from 'discord.js';
import {randomInt} from 'node:crypto';
import {createServer} from 'node:http';
import {poster,movie} from './render.mjs';

if(!process.env.DISCORD_TOKEN) throw new Error('Missing DISCORD_TOKEN');
const client=new Client({intents:[GatewayIntentBits.Guilds]});
let owner=process.env.WHEEL_OWNER_ID, queue=Promise.resolve();
const panels=new Map(),busy=new Set();
const privateReply=(i,content)=>i.reply({content,flags:MessageFlags.Ephemeral});
function buttons(wait=false){
  const b=(id,label,style)=>new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setDisabled(wait);
  return [new ActionRowBuilder().addComponents(
    b('nova:spin',wait?'⏳ הסיבוב בדרך…':'🎡 סובב עכשיו',ButtonStyle.Primary),
    b('nova:refresh','🔄 עדכן משתתפים',ButtonStyle.Secondary))];
}
async function members(guild){
  const result=[];let after='0';
  while(true){
    const page=await client.rest.get(Routes.guildMembers(guild),{query:new URLSearchParams({limit:'1000',after})});
    for(const m of page) if(m.user&&!m.user.bot) result.push(m.nick||m.user.global_name||m.user.username);
    if(page.length<1000) break;
    const next=page.at(-1)?.user?.id;if(!next||next===after) break;after=next;
  }
  if(result.length<2) throw new Error('נדרשים לפחות שני חברים שאינם בוטים.');
  return result;
}
function prepare(names){
  const index=randomInt(names.length);
  const job=queue.then(()=>movie(names,index)).then(buf=>{
    if(buf.length>8*1024*1024) throw new Error('הסרטון גדול מדי');
    return buf;
  });
  queue=job.then(()=>{},e=>console.error('Render:',e.message));
  return {names,job};
}
function save(id,state){
  panels.delete(id);panels.set(id,state);
  while(panels.size>20)panels.delete(panels.keys().next().value);
}
function panel(names){
  const files=[new AttachmentBuilder(poster(names),{name:'nova-wheel.png'})];
  if(names.length>36) files.push(new AttachmentBuilder(Buffer.from(names.join('\n')),{name:'participants.txt'}));
  return {content:'✦ גלגל NovaZone · '+names.length+' משתתפים\nרק בעל הבוט יכול לסובב.',
    files,attachments:[],components:buttons(),allowedMentions:{parse:[]}};
}
client.once(Events.ClientReady,async c=>{
  try{
    if(!owner){const app=await c.application.fetch();owner=app.owner?.ownerId||app.owner?.id;}
    const command=new SlashCommandBuilder().setName('nova-wheel').setDescription('פרסום גלגל NovaZone')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).toJSON();
    const route=process.env.GUILD_ID?Routes.applicationGuildCommands(c.user.id,process.env.GUILD_ID):Routes.applicationCommands(c.user.id);
    await new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN).post(route,{body:command});
    console.log('Nova Wheel ready');
  }catch(e){console.error('Startup:',e.message);}
});
client.on(Events.InteractionCreate,async i=>{
  if(!i.inGuild()) return;
  const command=i.isChatInputCommand()&&i.commandName==='nova-wheel';
  const click=i.isButton()&&i.customId.startsWith('nova:');
  if(!command&&!click)return;
  if(command&&!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)){
    await privateReply(i,'רק מנהלי שרת יכולים לפרסם לוח.');return;
  }
  if(click&&i.user.id!==owner){await privateReply(i,'רק בעל הבוט יכול להפעיל את הגלגל.');return;}
  const key=command?i.id:i.message.id;
  if(busy.has(key)){await privateReply(i,'הסיבוב כבר בתהליך.');return;}
  busy.add(key);
  try{
    if(command) await i.deferReply();else await i.deferUpdate();
    if(command||i.customId==='nova:refresh'){
      const names=await members(i.guildId);
      const message=await i.editReply(panel(names));
      save(message.id,prepare(names));return;
    }
    if(i.customId!=='nova:spin') return;
    await i.editReply({components:buttons(true)});
    let state=panels.get(key);
    if(!state){state=prepare(await members(i.guildId));save(key,state);}
    const video=await state.job;
    const files=[new AttachmentBuilder(video,{name:'nova-spin.mp4'})];
    if(state.names.length>36) files.push(new AttachmentBuilder(Buffer.from(state.names.join('\n')),{name:'participants.txt'}));
    await i.editReply({content:'✦ סרטון הסיבוב של NovaZone',embeds:[],attachments:[],files,
      components:buttons(),allowedMentions:{parse:[]}});
    save(key,prepare(state.names));
  }catch(e){
    console.error('Wheel:',e.message);
    const message='לא ניתן להכין את הגלגל כרגע. נסה לפרסם לוח חדש.';
    if(i.deferred||i.replied) await i.editReply({content:message,attachments:[],embeds:[],components:[]}).catch(()=>{});
    else await privateReply(i,message).catch(()=>{});
  }finally{busy.delete(key);}
});
createServer((req,res)=>{res.writeHead(200);res.end('Nova Wheel is running');})
  .listen(Number(process.env.PORT||3000),'0.0.0.0');
client.login(process.env.DISCORD_TOKEN);
