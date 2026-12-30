import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

const preview = readFileSync(new URL('./wheel-preview.gif', import.meta.url));
export function startSite(applicationId) {
  if (!/^\d+$/.test(applicationId)) throw new Error('Invalid application ID');
  const invite = 'https://discord.com/oauth2/authorize?client_id=' + applicationId +
    '&scope=bot%20applications.commands&integration_type=0';
  const page = `<!doctype html>
<html lang="he" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>גלגל מזל לדיסקורד</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#10182c;color:#f5f7ff;font-family:Arial,sans-serif;min-height:100vh}
main{max-width:1050px;margin:auto;padding:54px 24px}header{display:flex;align-items:center;gap:12px;color:#a9b9d8;font-weight:bold}
.logo{display:grid;place-items:center;width:42px;height:42px;border-radius:12px;background:#263652;font-size:24px}
.hero{display:grid;grid-template-columns:1fr 1fr;gap:48px;align-items:center;margin:64px 0}
.tag{display:inline-block;border:1px solid #425678;color:#73e0ca;padding:7px 12px;border-radius:30px;font-size:14px}
h1{font-size:clamp(36px,6vw,68px);line-height:1.08;margin:18px 0}p{line-height:1.7;color:#b9c7e0;font-size:18px}
.cta{display:inline-block;background:#73e0ca;color:#10232d;text-decoration:none;font-weight:bold;padding:16px 25px;border-radius:12px;margin-top:12px}
.wheel{background:#0d1424;border:1px solid #344566;border-radius:28px;padding:14px;box-shadow:0 16px 55px #060b18aa}
.wheel img{width:100%;display:block;border-radius:18px}
.steps{border:1px solid #344566;background:#19243b;border-radius:18px;padding:20px 24px}
li{margin:12px 0;color:#cfdaef;line-height:1.5}code{direction:ltr;display:inline-block;color:#73e0ca}
@media(max-width:700px){.hero{grid-template-columns:1fr;gap:25px;margin:35px 0}.wheel{max-width:400px;margin:auto}}
</style></head><body><main><header><span class="logo">🎡</span> Discord Wheel</header>
<section class="hero"><div><span class="tag">גלגל מונפש לדיסקורד</span>
<h1>גלגל המזל של השרת</h1><p>בחרו אפשרויות, סובבו את הגלגל והציגו את הזוכה ישירות בצ׳אט בדיסקורד.</p>
<a class="cta" href="${invite}" target="_blank" rel="noopener noreferrer">הוסף את הבוט לדיסקורד</a></div>
<div class="wheel"><img src="/wheel-preview.gif" alt="דוגמה לגלגל מזל מונפש"></div></section>
<section class="steps"><h2>איך משתמשים?</h2><ol><li>לחצו על כפתור ההוספה ובחרו את השרת.</li>
<li>בדיסקורד כתבו <code>/wheel</code>.</li><li>הקלידו אפשרויות בשדה <code>options</code> והפרידו ביניהן בפסיקים.</li>
<li>לחצו על ״סובב שוב״ כדי לבצע הגרלה נוספת.</li></ol></section></main></body></html>`;
  const server=createServer((req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    if(req.method!=='GET' && req.method!=='HEAD'){res.writeHead(405);res.end();return;}
    if(path==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(req.method==='HEAD'?undefined:page);}
    else if(path==='/wheel-preview.gif'){res.writeHead(200,{'Content-Type':'image/gif'});res.end(req.method==='HEAD'?undefined:preview);}
    else{res.writeHead(404);res.end();}
  });
  server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Website listening on port',process.env.PORT||3000));
  return server;
}
