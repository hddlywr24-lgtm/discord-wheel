import {Client,GatewayIntentBits,Events,Routes,REST,SlashCommandBuilder,PermissionFlagsBits,
  ActionRowBuilder,ButtonBuilder,ButtonStyle,AttachmentBuilder,EmbedBuilder,MessageFlags} from 'discord.js';
import {randomInt} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';

if(!process.env.DISCORD_TOKEN)throw new Error('Missing DISCORD_TOKEN');
const client=new Client({intents:[GatewayIntentBits.Guilds]});
const clips=Array.from({length:4},(_,i)=>readFileSync(new URL('./assets/box-'+i+'.mp4',import.meta.url)));
const board=readFileSync(new URL('./assets/board.png',import.meta.url));
const rewards=[
  ['🧦 גרב זוהרת','🥔 תפוח אדמה מלכותי','🐸 חבר צפרדע קטן','🍪 עוגיית מזל'],
  ['🛹 סקייטבורד חלל','🎧 אוזניות ניאון','🦊 שועל רובוטי','🪁 עפיפון ירח'],
  ['🐉 דרקון פיקסלים','💎 גביש קוסמי','🪐 כוכב פרטי','🦄 חד־קרן סגול'],
  ['👑 כתר הכוכבים','🚀 חללית זהב','🌟 כוכב אגדי','🏆 גביע הגלקסיה']
];
const rounds=new Map();
const privateReply=(i,content)=>i.reply({content,flags:MessageFlags.Ephemeral});
function prize(){
  const roll=randomInt(100),tier=roll<55?0:roll<83?1:roll<97?2:3;
  return {tier,name:rewards[tier][randomInt(rewards[tier].length)]};
}
function buttons(){
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('boxgame:0').setLabel('📦 תיבה 1').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('boxgame:1').setLabel('🎁 תיבה 2').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('boxgame:2').setLabel('✨ תיבה 3').setStyle(ButtonStyle.Success))];
}
const command=new SlashCommandBuilder().setName('mystery-box').setDescription('פתיחת סבב תיבות הפתעה')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).toJSON();
async function register(guild){
  await new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN)
    .post(Routes.applicationGuildCommands(client.user.id,guild),{body:command});
}
client.once(Events.ClientReady,async c=>{
  for(const g of c.guilds.cache.values())try{await register(g.id);}catch(e){console.error('Command:',e.message);}
  console.log('Mystery Box ready');
});
client.on(Events.GuildCreate,g=>register(g.id).catch(e=>console.error('Command:',e.message)));
client.on(Events.InteractionCreate,async i=>{
  if(!i.inGuild())return;
  try{
    if(i.isChatInputCommand()&&i.commandName==='mystery-box'){
      if(!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)){
        await privateReply(i,'רק מנהלי שרת יכולים לפתוח סבב.');return;
      }
      const boxes=Array.from({length:3},prize);
      const embed=new EmbedBuilder().setColor(0x8b5cf6).setTitle('🎁 תיבות הפתעה')
        .setDescription('בחר תיבה אחת וגלו מה מסתתר בה! לכל משתתף בחירה אחת בסבב.')
        .setImage('attachment://board.png');
      const msg=await i.reply({embeds:[embed],files:[new AttachmentBuilder(board,{name:'board.png'})],
        components:buttons(),fetchReply:true});
      rounds.set(msg.id,{boxes,players:new Set()});
      while(rounds.size>50)rounds.delete(rounds.keys().next().value);
      return;
    }
    if(!i.isButton()||!i.customId.startsWith('boxgame:'))return;
    const round=rounds.get(i.message.id),index=Number(i.customId.split(':')[1]);
    if(!round||!round.boxes[index]){await privateReply(i,'הסבב הסתיים. פתחו סבב חדש עם /mystery-box.');return;}
    if(round.players.has(i.user.id)){await privateReply(i,'כבר פתחת תיבה בסבב הזה.');return;}
    round.players.add(i.user.id);
    const win=round.boxes[index];
    const tier=['רגיל','נדיר','אפי','אגדי'][win.tier];
    try{
      await i.reply({content:'🎉 תיבה '+(index+1)+' · דרגה '+tier+'\nהפרס שלך · ||'+win.name+'||',
        files:[new AttachmentBuilder(clips[win.tier],{name:'box-opening.mp4'})],
        flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}});
    }catch(e){round.players.delete(i.user.id);throw e;}
  }catch(e){
    console.error('Game:',e.message);
    if(!i.replied&&!i.deferred)await privateReply(i,'לא ניתן לפתוח את התיבה כרגע. נסו שוב.').catch(()=>{});
  }
});
createServer((req,res)=>{res.writeHead(200);res.end('Mystery Box is running');})
  .listen(Number(process.env.PORT||3000),'0.0.0.0');
client.login(process.env.DISCORD_TOKEN);
