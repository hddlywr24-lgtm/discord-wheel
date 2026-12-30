import {Client,GatewayIntentBits,Events,Routes,REST,SlashCommandBuilder,PermissionFlagsBits,
  ActionRowBuilder,ButtonBuilder,ButtonStyle,AttachmentBuilder,MessageFlags} from 'discord.js';
import {randomInt} from 'node:crypto';
import {createServer} from 'node:http';
import {poster,makeMovie} from './video.mjs';
if(!process.env.DISCORD_TOKEN) throw new Error('Missing DISCORD_TOKEN');
const bot=new Client({intents:[GatewayIntentBits.Guilds]});
let owner=process.env.WHEEL_OWNER_ID,work=Promise.resolve();
const boards=new Map(),busy=new Set();
const reply=(i,content)=>i.reply({content,flags:MessageFlags.Ephemeral});
function controls(wait=false){
  const make=(id,label,style)=>new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setDisabled(wait);
  return [new ActionRowBuilder().addComponents(
    make('fortune:spin',wait?'⏳ רגע…':'🎡 סובב',ButtonStyle.Primary),
    make('fortune:refresh','🔄 עדכון משתתפים',ButtonStyle.Secondary))];
}
async function participants(guild){
  let after='0';const users=[];
  while(true){
    const page=await bot.rest.get(Routes.guildMembers(guild),{query:new URLSearchParams({limit:'1000',after})});
    for(const m of page) if(m.user&&!m.user.bot) users.push(m.nick||m.user.global_name||m.user.username);
    if(page.length<1000) break;
    const next=page.at(-1)?.user?.id;if(!next||next===after) break;after=next;
  }
  if(users.length<2) throw new Error('נדרשים לפחות שני משתתפים שאינם בוטים');
  return users;
}
function prepare(names){
  const index=randomInt(names.length);
  const job=work.then(()=>makeMovie(names,index)).then(buffer=>{
    if(buffer.length>8*1024*1024) throw new Error('הסרטון גדול מדי');
    return buffer;
  });
  work=job.then(()=>{},e=>console.error('Video:',e.message));
  return {names,job};
}
function save(id,board){
  boards.delete(id);boards.set(id,board);
  while(boards.size>15) boards.delete(boards.keys().next().value);
}
const list=names=>new AttachmentBuilder(Buffer.from(names.map((n,i)=>(i+1)+'. '+n).join('\n')),{name:'participants.txt'});
function boardMessage(names){
  return {content:'🎡 גלגל המזל · '+names.length+' משתתפים\nהמספרים בגלגל תואמים לרשימה המצורפת.',
    files:[new AttachmentBuilder(poster(names),{name:'fortune-wheel.png'}),list(names)],
    attachments:[],components:controls(),allowedMentions:{parse:[]}};
}
const command=new SlashCommandBuilder().setName('fortune-wheel').setDescription('פרסום גלגל המזל החדש')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).toJSON();
async function register(id){
  await new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN)
    .post(Routes.applicationGuildCommands(bot.user.id,id),{body:command});
  console.log('fortune-wheel registered',id);
}
bot.once(Events.ClientReady,async c=>{
  if(!owner){
    try{const app=await c.application.fetch();owner=app.owner?.ownerId||app.owner?.id;}
    catch(e){console.error('Owner:',e.message);}
  }
  for(const guild of c.guilds.cache.values()){
    try{await register(guild.id);}catch(e){console.error('Command:',e.message);}
  }
  console.log('Fortune Wheel ready');
});
bot.on(Events.GuildCreate,g=>register(g.id).catch(e=>console.error('Command:',e.message)));
bot.on(Events.InteractionCreate,async i=>{
  if(!i.inGuild()) return;
  const command=i.isChatInputCommand()&&i.commandName==='fortune-wheel';
  const click=i.isButton()&&i.customId.startsWith('fortune:');
  if(!command&&!click) return;
  if(command&&!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)){
    await reply(i,'רק מנהלי שרת יכולים לפרסם לוח.');return;
  }
  if(click&&i.user.id!==owner){await reply(i,'רק בעל הבוט יכול לסובב ולעדכן.');return;}
  const key=command?i.id:i.message.id;
  if(busy.has(key)){await reply(i,'הסיבוב כבר בתהליך.');return;}
  busy.add(key);
  try{
    if(command) await i.deferReply();else await i.deferUpdate();
    if(command||i.customId==='fortune:refresh'){
      const names=await participants(i.guildId);
      const message=await i.editReply(boardMessage(names));
      save(message.id,prepare(names));return;
    }
    if(i.customId!=='fortune:spin') return;
    await i.editReply({components:controls(true)});
    let board=boards.get(key);
    if(!board){board=prepare(await participants(i.guildId));save(key,board);}
    const video=await board.job;
    await i.editReply({content:'🎡 גלגל המזל',attachments:[],embeds:[],
      files:[new AttachmentBuilder(video,{name:'fortune-spin.mp4'}),list(board.names)],
      components:controls(),allowedMentions:{parse:[]}});
    save(key,prepare(board.names));
  }catch(e){
    console.error('Wheel:',e.message);
    const text='לא ניתן להכין את הגלגל כרגע. נסה לפרסם לוח חדש.';
    if(i.deferred||i.replied) await i.editReply({content:text,components:[]}).catch(()=>{});
    else await reply(i,text).catch(()=>{});
  }finally{busy.delete(key);}
});
createServer((req,res)=>{res.writeHead(200);res.end('Fortune Wheel is running');})
  .listen(Number(process.env.PORT||3000),'0.0.0.0');
bot.login(process.env.DISCORD_TOKEN);
