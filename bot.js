import { Client, GatewayIntentBits, Events, REST, Routes, SlashCommandBuilder,
  EmbedBuilder, AttachmentBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  PermissionFlagsBits, MessageFlags } from 'discord.js';
import { startSite } from './site.js';
import { fileURLToPath } from 'node:url';
import { getPrizes, spinCount } from './activity-server.js';

if(!process.env.DISCORD_TOKEN) throw new Error('Missing DISCORD_TOKEN');
const client=new Client({intents:[GatewayIntentBits.Guilds]});
let ownerId=process.env.WHEEL_OWNER_ID;
const commands=[
  new SlashCommandBuilder().setName('wheel-live').setDescription('פתיחת גלגל תלת־ממדי חי'),
  new SlashCommandBuilder().setName('wheel-panel').setDescription('פרסום לוח גלגל המזל')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
].map(c=>c.toJSON());
const privateReply=(i,content)=>i.reply({content,flags:MessageFlags.Ephemeral});
const button=(id,label,style)=>new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
client.once(Events.ClientReady,async c=>{
  try {
    const app=await c.application.fetch();
    ownerId ||= app.owner?.ownerId || app.owner?.id;
  }catch(e){console.error('Application lookup failed:',e.message);}
  startSite(c.user.id,ownerId,c);
  try{
    const rest=new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN);
    const route=process.env.GUILD_ID
      ?Routes.applicationGuildCommands(c.user.id,process.env.GUILD_ID)
      :Routes.applicationCommands(c.user.id);
    for(const command of commands) await rest.post(route,{body:command});
    console.log('Ready:',c.user.tag);
  }catch(e){console.error('Command registration failed:',e.message);}
});
client.on(Events.InteractionCreate,async i=>{
  if(!i.inGuild()) return;
  try{
    if(i.isChatInputCommand()&&i.commandName==='wheel-panel'){
      if(!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)){
        await privateReply(i,'רק מנהלי שרת יכולים לפרסם לוח.');return;
      }
      const embed=new EmbedBuilder().setColor(0xe2b557).setTitle('🎡 גלגל המזל של NovaZone')
        .setDescription('פתחו את הגלגל החי בתלת־ממד. רק בעל הבוט יכול לסובב.')
        .setImage('attachment://wheel-panel.png').setFooter({text:'NovaZone Wheel'});
      await i.reply({embeds:[embed],files:[new AttachmentBuilder(fileURLToPath(new URL('./wheel-panel.png',import.meta.url)),{name:'wheel-panel.png'})],
        components:[new ActionRowBuilder().addComponents(button('live:open','🎡 פתח גלגל חי',ButtonStyle.Primary)),
          new ActionRowBuilder().addComponents(button('live:prizes','🎁 פרסים',ButtonStyle.Secondary),
            button('live:stats','🏆 שיאים',ButtonStyle.Secondary))]});return;
    }
    const launch=(i.isChatInputCommand()&&i.commandName==='wheel-live')||
      (i.isButton()&&i.customId==='live:open');
    if(launch){
      if(!ownerId||i.user.id!==ownerId){await privateReply(i,'רק בעל הבוט יכול לפתוח את הגלגל.');return;}
      await client.rest.post(Routes.interactionCallback(i.id,i.token),{auth:false,body:{type:12}});return;
    }
    if(i.isButton()&&i.customId==='live:prizes'){
      await privateReply(i,'🎁 הפרסים בגלגל\n'+getPrizes().map(p=>'• '+p).join('\n'));return;
    }
    if(i.isButton()&&i.customId==='live:stats'){
      await privateReply(i,'🏆 סיבובים שנשמרו לבעל הבוט\n'+spinCount());return;
    }
  }catch(e){
    console.error('Interaction failed:',e.message);
    if(!i.replied&&!i.deferred) await privateReply(i,'לא ניתן לפתוח כרגע. בדוק שהפעילות הופעלה בהגדרות הבוט.').catch(()=>{});
  }
});
client.login(process.env.DISCORD_TOKEN);
