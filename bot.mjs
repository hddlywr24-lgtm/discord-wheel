import {Client,GatewayIntentBits,Events,REST,Routes,SlashCommandBuilder,PermissionFlagsBits,
  ActionRowBuilder,ButtonBuilder,ButtonStyle,AttachmentBuilder,MessageFlags,escapeMarkdown} from 'discord.js';
import {createServer} from 'node:http';
import {randomInt} from 'node:crypto';
import {poster} from './wheel.mjs';
import {makeVideo} from './video.mjs';

if(!process.env.DISCORD_TOKEN)throw new Error('Missing DISCORD_TOKEN');
const client=new Client({intents:[GatewayIntentBits.Guilds]});
const boards=new Map();let queue=Promise.resolve();
const privateReply=(i,content)=>i.reply({content,flags:MessageFlags.Ephemeral});
const controls=(id,waiting=false)=>[new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('lucknew:spin:'+id).setStyle(ButtonStyle.Primary)
    .setLabel(waiting?'⏳ מסתובב…':'🎡 סובב').setDisabled(waiting))];
const list=names=>new AttachmentBuilder(Buffer.from(names.map((n,i)=>(i+1)+'. '+n).join('\n'),'utf8'),{name:'participants.txt'});
async function members(guild){
  const names=[];let after='0';
  while(true){
    const page=await client.rest.get(Routes.guildMembers(guild),{query:new URLSearchParams({limit:'1000',after})});
    for(const m of page)if(m.user&&!m.user.bot)names.push(m.nick||m.user.global_name||m.user.username);
    if(page.length<1000)break;
    const next=page.at(-1)?.user?.id;if(!next||next===after)break;after=next;
  }
  if(names.length<2||names.length>2000)throw new Error('נדרשים 2–2000 חברים שאינם בוטים.');
  return names;
}
function prepare(names){
  const index=randomInt(names.length);
  const job=queue.then(()=>makeVideo(names.length,index));
  queue=job.then(()=>{},e=>console.error('Video:',e.message));
  return {names,index,job,busy:false};
}
function save(id,state){
  boards.delete(id);boards.set(id,state);
  while(boards.size>20)boards.delete(boards.keys().next().value);
}
const command=new SlashCommandBuilder().setName('luck-wheel').setDescription('פרסום גלגל מזל חדש')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).toJSON();
async function register(guild){
  await new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN)
    .post(Routes.applicationGuildCommands(client.user.id,guild),{body:command});
}
client.once(Events.ClientReady,async c=>{
  for(const g of c.guilds.cache.values())try{await register(g.id);}catch(e){console.error('Command:',e.message);}
  console.log('Luck Wheel ready');
});
client.on(Events.GuildCreate,g=>register(g.id).catch(e=>console.error('Command:',e.message)));
client.on(Events.InteractionCreate,async i=>{
  if(!i.inGuild())return;
  const cmd=i.isChatInputCommand()&&i.commandName==='luck-wheel';
  const click=i.isButton()&&i.customId.startsWith('lucknew:spin:');
  if(!cmd&&!click)return;
  try{
    if(cmd){
      if(!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)){await privateReply(i,'רק מנהלי שרת יכולים לפרסם גלגל.');return;}
      await i.deferReply();
      const names=await members(i.guildId);
      const msg=await i.editReply({content:'🎡 גלגל מזל · '+names.length+' משתתפים\nהמספרים תואמים לרשימה המצורפת.',
        files:[new AttachmentBuilder(poster(names.length),{name:'wheel.png'}),list(names)],
        components:controls(i.user.id),allowedMentions:{parse:[]}});
      save(msg.id,prepare(names));return;
    }
    const owner=i.customId.split(':')[2];
    if(i.user.id!==owner){await privateReply(i,'רק מי שפרסם את הגלגל יכול לסובב.');return;}
    const state=boards.get(i.message.id);
    if(!state){await privateReply(i,'הלוח פג תוקף. פרסם לוח חדש עם /luck-wheel.');return;}
    if(state.busy){await privateReply(i,'הסיבוב כבר בדרך.');return;}
    state.busy=true;
    await i.deferUpdate();
    try{
      await i.editReply({components:controls(owner,true)});
      let video;
      try{video=await state.job;}catch{}
      const name=state.names[state.index];
      const files=[video?new AttachmentBuilder(video,{name:'spin.mp4'}):
        new AttachmentBuilder(poster(state.names.length,state.index),{name:'result.png'}),list(state.names)];
      await i.editReply({content:'🏆 התוצאה בסיבוב · ||'+escapeMarkdown(name.slice(0,80)).replace(/\|/g,'')+'||',
        attachments:[],files,components:controls(owner),allowedMentions:{parse:[]}});
      save(i.message.id,prepare(state.names));
    }catch(e){
      state.busy=false;
      await i.editReply({components:controls(owner)}).catch(()=>{});
      console.error('Spin:',e.message);
    }
  }catch(e){
    console.error('Wheel:',e.message);
    const text='לא ניתן להכין את הגלגל. בדוק את רשימת חברי השרת ונסה שוב.';
    if(i.deferred||i.replied)await i.editReply({content:text,components:[]}).catch(()=>{});
    else await privateReply(i,text).catch(()=>{});
  }
});
createServer((req,res)=>{res.writeHead(200);res.end('Luck Wheel is running');})
  .listen(Number(process.env.PORT||3000),'0.0.0.0');
client.login(process.env.DISCORD_TOKEN);
