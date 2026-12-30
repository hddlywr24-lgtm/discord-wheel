import * as THREE from 'three';
import { DiscordSDK } from '@discord/embedded-app-sdk';

const stage=document.querySelector('#stage'), spin=document.querySelector('#spin');
const status=document.querySelector('#status'), sound=document.querySelector('#sound');
const mode=document.querySelector('#mode');
const embedded=new URLSearchParams(location.search).has('frame_id');
const base=embedded?'/.proxy':'';
let token, prizes, wheel, renderer, scene, camera, audio, observer, guildId, snapshot,
  entries, soundOn=false, busy=false, preview=false;
const tau=Math.PI*2, mod=(v,n)=>((v%n)+n)%n;
sound.onclick=()=>{
  soundOn=!soundOn; sound.textContent=soundOn?'צליל דולק':'צליל כבוי';
  if(soundOn){audio ||= new AudioContext(); audio.resume();}
};
function tick(final=false){
  if(!soundOn||!audio) return;
  const osc=audio.createOscillator(), gain=audio.createGain(), t=audio.currentTime;
  osc.type=final?'sine':'triangle';osc.frequency.value=final?660:1050;
  gain.gain.setValueAtTime(final ? .075 : .025,t);gain.gain.exponentialRampToValueAtTime(.001,t+.07);
  osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+.08);
}
function faceTexture(names){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d'), r=512, step=tau/names.length;
  const colors=['#b52d41','#2568ad','#128875','#7347aa','#bd6d19','#215d98','#a23665','#466d28'];
  c.translate(r,r);
  for(let i=0;i<names.length;i++){
    const a=-Math.PI/2-i*step, start=a-step/2, end=a+step/2;
    c.beginPath();c.moveTo(0,0);c.arc(0,0,r,start,end);c.closePath();
    c.fillStyle=colors[i%colors.length];c.fill();
    c.strokeStyle='#e3ae58';c.lineWidth=4;c.stroke();
    c.save();c.rotate(a+Math.PI/2);
    const g=c.createLinearGradient(-110,-480,90,-170);
    g.addColorStop(0,'#ffffff40');g.addColorStop(.45,'#ffffff00');g.addColorStop(1,'#00000030');
    c.fillStyle=g;c.fillRect(-65,-455,130,250);
    c.textAlign='center';c.textBaseline='middle';c.direction='rtl';
    c.fillStyle='#fff6df';c.shadowColor='#210c16';c.shadowBlur=5;c.shadowOffsetY=3;
    const size=Math.min(39,Math.max(18,350/names.length*1.1));
    c.font='bold '+size+'px Arial';
    if(names.length<=48) c.fillText(names[i],0,-346,Math.min(195,1900/names.length));
    c.restore();
  }
  const shine=c.createRadialGradient(-160,-270,20,0,0,510);
  shine.addColorStop(0,'#ffffff24');shine.addColorStop(.6,'#ffffff00');shine.addColorStop(1,'#00000033');
  c.fillStyle=shine;c.beginPath();c.arc(0,0,r,0,tau);c.fill();
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=renderer.capabilities.getMaxAnisotropy();return tex;
}
function build(names){
  if(renderer){
    renderer.setAnimationLoop(null);observer?.disconnect();
    scene.traverse(o=>{o.geometry?.dispose();if(o.material){
      o.material.map?.dispose();o.material.dispose();}});
    renderer.domElement.remove();renderer.dispose();
  }
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.35;stage.appendChild(renderer.domElement);
  scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(38,1,.1,50);
  camera.position.set(0,-.65,8.3);camera.lookAt(0,0,0);
  scene.add(new THREE.AmbientLight(0xffe4bd,1.7));
  for(const [color,intensity,x,y,z] of [[0xffe1a0,4,-3,5,6],[0x8eacff,3,4,1,4],[0xffa65a,2,-4,-3,2]]){
    const l=new THREE.DirectionalLight(color,intensity);l.position.set(x,y,z);scene.add(l);
  }
  const gold=new THREE.MeshStandardMaterial({color:0xe8ae49,metalness:.72,roughness:.23});
  const dark=new THREE.MeshStandardMaterial({color:0x70421c,metalness:.65,roughness:.32});
  const add=(geo,mat,x,y,z,parent=scene)=>{
    const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);parent.add(m);return m;
  };
  const base=add(new THREE.CylinderGeometry(2.18,2.18,.28,128),dark,0,0,0);
  base.rotation.x=Math.PI/2;
  wheel=new THREE.Group();scene.add(wheel);
  add(new THREE.CircleGeometry(2.02,128),
    new THREE.MeshStandardMaterial({map:faceTexture(names),roughness:.36,metalness:.12}),0,0,.155,wheel);
  add(new THREE.TorusGeometry(2.10,.095,16,160),gold,0,0,.16);
  add(new THREE.TorusGeometry(1.995,.027,12,160),gold,0,0,.18);
  add(new THREE.TorusGeometry(2.19,.025,10,160),gold,0,0,.10);
  const bulb=new THREE.MeshStandardMaterial({color:0xffe9a8,emissive:0xffb943,emissiveIntensity:1.6,roughness:.24});
  const sphere=new THREE.SphereGeometry(.045,12,10);
  for(let i=0;i<56;i++){
    const a=i*tau/56;add(sphere,bulb,2.105*Math.cos(a),2.105*Math.sin(a),.245);
  }
  add(new THREE.SphereGeometry(.25,32,20),gold,0,0,.22).scale.z=.65;
  add(new THREE.TorusGeometry(.245,.027,12,48),dark,0,0,.22);
  const pointer=add(new THREE.ConeGeometry(.17,.39,32),gold,0,2.14,.39);
  pointer.rotation.z=Math.PI;
  function resize(){
    const w=stage.clientWidth,h=stage.clientHeight;
    renderer.setSize(w,h,false);camera.aspect=w/h;
    camera.position.z=Math.max(8.3,8.3*h/w);camera.updateProjectionMatrix();
  }
  observer=new ResizeObserver(resize);observer.observe(stage);resize();
  renderer.setAnimationLoop(()=>renderer.render(scene,camera));
}
async function api(path,options){
  const r=await fetch(base+'/api/activity/'+path,options);
  const data=await r.json();if(!r.ok) throw new Error(data.error||'הפעולה נכשלה');return data;
}
async function init(){
  const config=await api('config');prizes=config.prizes;entries=prizes;build(entries);
  if(!embedded){
    preview=true;status.textContent='תצוגה מקדימה בדפדפן';spin.disabled=false;return;
  }
  const sdk=new DiscordSDK(config.applicationId);await sdk.ready();guildId=sdk.guildId;
  const {code}=await sdk.commands.authorize({client_id:config.applicationId,response_type:'code',
    state:'',prompt:'none',scope:['identify']});
  const auth=await api('token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})});
  await sdk.commands.authenticate({access_token:auth.access_token});
  token=auth.access_token;status.textContent='מוכן לסיבוב';spin.disabled=false;mode.disabled=false;
}
mode.onchange=async()=>{
  mode.disabled=true;spin.disabled=true;
  try{
    if(mode.value==='members'){
      status.textContent='טוענים את חברי השרת…';
      const data=await api('members',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
        body:JSON.stringify({guildId})});
      entries=data.names;snapshot=data.snapshot;
    }else{entries=prizes;snapshot=undefined;}
    build(entries);wheel.rotation.z=0;status.textContent='מוכן לסיבוב';
  }catch(e){mode.value='prizes';entries=prizes;snapshot=undefined;build(entries);status.textContent=e.message;}
  finally{mode.disabled=false;spin.disabled=false;}
};
spin.onclick=async()=>{
  if(busy||!wheel) return;
  busy=true;spin.disabled=true;mode.disabled=true;
  try{
    let index;
    if(preview){const a=new Uint32Array(1);crypto.getRandomValues(a);index=a[0]%entries.length;}
    else ({index}=await api('spin',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({snapshot})}));
    status.textContent='הגלגל מסתובב…';
    const step=tau/entries.length, start=wheel.rotation.z;
    const target=start+5*tau+mod(-index*step-start,tau);
    const duration=6000, begin=performance.now();let last=-1;
    await new Promise(resolve=>{
      function frame(now){
        const t=Math.min(1,(now-begin)/duration);
        const ease=1-Math.pow(1-t,3.4);
        wheel.rotation.z=start+(target-start)*ease;
        const sector=Math.floor(wheel.rotation.z/step);
        if(sector!==last){tick();last=sector;}
        if(t<1) requestAnimationFrame(frame);else resolve();
      }
      requestAnimationFrame(frame);
    });
    tick(true);status.textContent='🎉 התוצאה היא '+entries[index]+'!';
  }catch(e){status.textContent=e.message;}
  finally{busy=false;spin.disabled=false;if(!preview) mode.disabled=false;}
};
init().catch(e=>{status.textContent='לא ניתן לפתוח את הגלגל: '+e.message;});
