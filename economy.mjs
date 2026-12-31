import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {resolve} from 'node:path';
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

export {store,account,save};
