import { Client, GatewayIntentBits, Events, REST, Routes, SlashCommandBuilder,
  AttachmentBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } from 'discord.js';
import { randomUUID } from 'node:crypto';
import { createWheel } from './wheel.js';
import { startSite } from './site.js';

if(!process.env.DISCORD_TOKEN) throw new Error('Missing DISCORD_TOKEN in .env');
const client=new Client({intents:[GatewayIntentBits.Guilds]});
const saved=new Map();
const command=new SlashCommandBuilder().setName('wheel').setDescription('סובב גלגל מזל')
  .addStringOption(o=>o.setName('options').setDescription('אפשרויות מופרדות בפסיקים')
    .setRequired(true).setMaxLength(220)).toJSON();
client.once(Events.ClientReady,async c=>{
  startSite(c.user.id);
  try {
    const rest=new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN);
    const route=process.env.GUILD_ID
      ? Routes.applicationGuildCommands(c.user.id,process.env.GUILD_ID)
      : Routes.applicationCommands(c.user.id);
    await rest.put(route,{body:[command]});
    console.log('Ready:',c.user.tag);
  } catch(e) { console.error('Command registration failed:',e.message); }
});
function parse(raw) {
  const a=raw.split(/[,،\n]/).map(s=>s.trim()).filter(Boolean);
  if(a.length<2||a.length>12||a.some(s=>Array.from(s).length>16))
    throw new Error('בחר 2–12 אפשרויות, עד 16 תווים לכל אפשרות.');
  return a;
}
client.on(Events.InteractionCreate,async i=>{
  try {
    let options;
    if(i.isChatInputCommand() && i.commandName==='wheel') {
      try { options=parse(i.options.getString('options',true)); }
      catch(e) { await i.reply({content:e.message,flags:MessageFlags.Ephemeral}); return; }
    } else if(i.isButton() && i.customId.startsWith('wheel:')) {
      options=saved.get(i.customId.slice(6))?.options;
      if(!options) { await i.reply({content:'הגלגל פג. הפעל /wheel מחדש.',flags:MessageFlags.Ephemeral}); return; }
    } else return;
    await i.deferReply();
    const id=randomUUID();
    saved.set(id,{options,expires:Date.now()+3600000});
    const {gif,winner}=createWheel(options);
    const button=new ButtonBuilder().setCustomId('wheel:'+id).setLabel('סובב שוב').setStyle(ButtonStyle.Primary);
    await i.editReply({content:'🎡 הזוכה: **'+winner.replace(/[\\*_`~|]/g,'')+'**',
      allowedMentions:{parse:[]},files:[new AttachmentBuilder(gif,{name:'wheel.gif'})],
      components:[new ActionRowBuilder().addComponents(button)]});
  } catch(e) {
    console.error('Wheel failed:',e.message);
    if(i.deferred) await i.editReply({content:'לא הצלחתי ליצור את הגלגל.',components:[]}).catch(()=>{});
    else if(!i.replied && i.isRepliable()) await i.reply({content:'אירעה שגיאה.',flags:MessageFlags.Ephemeral}).catch(()=>{});
  }
});
setInterval(()=>{for(const [id,v] of saved) if(v.expires<Date.now()) saved.delete(id);},60000).unref();
client.login(process.env.DISCORD_TOKEN);
