import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { activityRoute } from './activity-server.js';

export function startSite(applicationId,ownerId,client){
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    try{
      if(await activityRoute(req,res,url,applicationId,ownerId,client)) return;
      if(url.pathname==='/'){
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
        res.end(readFileSync(new URL('./activity.html',import.meta.url)));return;
      }
      res.writeHead(404);res.end();
    }catch{if(!res.headersSent) res.writeHead(500);res.end();}
  });
  server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Website listening on',process.env.PORT||3000));
  return server;
}
