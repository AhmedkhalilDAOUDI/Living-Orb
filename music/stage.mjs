import {createAura} from './aura.mjs';
import {createFilaments} from './filaments.mjs';
import {builtin,bands,pulseAt,estimateBpm,makeLoop} from './sound.mjs';
const $=s=>document.querySelector(s), planet=$('.planet'), canvas=$('.hero-orb');
const aura=createAura($('.hero-aura'),canvas), orb=createFilaments(canvas,aura);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const tracks=builtin.slice(), buffers=new Map(), buttons=[];
let ctx,analyser,bin,element,source,selected=0,playing=false,offset=0,clock=0,epoch=0;
let low=0,mid=0,high=0,energy=0,last=-100,intervals=[],bpm=0;
function init(){
 if(ctx) return;
 ctx=new AudioContext();analyser=ctx.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.7;
 bin=new Uint8Array(analyser.frequencyBinCount);
 const volume=ctx.createGain();volume.gain.value=.7;analyser.connect(volume);volume.connect(ctx.destination);
 element=new Audio();element.loop=true;ctx.createMediaElementSource(element).connect(analyser);
}
function renderButtons(){
 buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));
 for(const b of [planet,$('#play')]) b.setAttribute('aria-label',playing?'Pause music':'Play music');
 $('#symbol').setAttribute('d',playing?'M9 5v14M15 5v14':'M8 5l12 7-12 7z');
}
function stop(keep=false){
 epoch++;
 if(source){if(keep)offset=(ctx.currentTime-clock+offset)%source.buffer.duration;source.stop();source.disconnect();source=null;}
 element?.pause();playing=false;renderButtons();
}
async function play(){
 const id=++epoch,t=tracks[selected];init();
 try{
   await ctx.resume(); if(id!==epoch)return;
   if(t.url){
     if(element.src!==t.url)element.src=t.url;
     await element.play(); if(id!==epoch)return;
   }else{
     if(!buffers.has(t))buffers.set(t,makeLoop(ctx,t));
     source=ctx.createBufferSource();source.buffer=buffers.get(t);source.loop=true;source.connect(analyser);clock=ctx.currentTime;source.start(0,offset);
   }
   playing=true;$('#status').textContent=t.name+' playing';renderButtons();
 }catch(e){if(id===epoch){stop();$('#status').textContent='Audio could not play. Try another file.';}}
}
function choose(i){
 stop();selected=(i+tracks.length)%tracks.length;offset=0;if(element && element.readyState)element.currentTime=0;
 last=-100;intervals=[];bpm=0;energy=0;renderButtons();play();
}
function toggle(){if(playing)stop(true);else play();}
function makeButton(t,i){
 const b=document.createElement('button'), dot=document.createElement('span');
 b.setAttribute('aria-label',t.name);b.title=t.name;dot.className='disc';dot.style.color=t.color;b.append(dot);
 b.addEventListener('click',()=>choose(i));$('#tracks').append(b);buttons.push(b);
}
builtin.forEach(makeButton);
planet.addEventListener('click',toggle);$('#play').addEventListener('click',toggle);
$('#prev').addEventListener('click',()=>choose(selected-1));$('#next').addEventListener('click',()=>choose(selected+1));
$('#add').addEventListener('click',()=>$('#files').click());
function add(files){
 const start=tracks.length;
 for(const f of files){if(!f.type.startsWith('audio/')&&!/\.(mp3|wav|m4a|ogg|flac|aac)$/i.test(f.name))continue;
   tracks.push({name:f.name,url:URL.createObjectURL(f),hue:4});}
 if(tracks.length>start)choose(start);
}
$('#files').addEventListener('change',e=>{add(e.target.files);e.target.value='';});
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',e=>{e.preventDefault();add(e.dataTransfer.files);});
window.addEventListener('keydown',e=>{if(e.code==='Space'&&e.target===document.body){e.preventDefault();toggle();}});
let x=0,y=0,tx=0,ty=0,vx=0,vy=0,time=0,next=0,sleep=0,pointer=null,tilt=0;
addEventListener('pointermove',e=>{pointer={x:e.clientX-innerWidth/2,y:e.clientY-innerHeight/2,at:time};},{passive:true});
orb.setFrameListener(dt=>{
 time+=dt;const t=tracks[selected];let pulse=0;
 if(playing && analyser){analyser.getByteFrequencyData(bin);const [l,m,h]=bands(bin,ctx.sampleRate,analyser.fftSize);
   low+=(l-low)*.21;mid+=(m-mid)*.16;high+=(h-high)*.18;
   const a=t.url?element.currentTime:ctx.currentTime-clock+offset;
   if(t.bpm){bpm=t.bpm;pulse=pulseAt(a,t.bpm);}
   else{
     if(l>Math.max(.12,energy*1.32)&&a-last>.28){const gap=a-last;if(gap<1.15)intervals.push(gap);else intervals=[];last=a;bpm=estimateBpm(intervals);}
     energy+=(l-energy)*.075;pulse=Math.exp(-12*Math.max(0,a-last));
   }
 }else{low*=.92;mid*=.92;high*=.92;}
 const limX=Math.max(0,innerWidth/2-canvas.offsetWidth*.40), limY=Math.max(0,innerHeight/2-canvas.offsetHeight*.40);
 const clamp=(z,max)=>Math.min(max,Math.max(-max,z));
 if(time>=next){next=time+3+Math.random()*5;const follow=pointer&&time-pointer.at<1.2&&Math.random()<.52;
   tx=clamp(follow?pointer.x*.66:(Math.random()*2-1)*limX,limX);
   ty=clamp(follow?pointer.y*.66:(Math.random()*2-1)*limY,limY);
   if(!playing&&Math.random()<.14)sleep=time+4+Math.random()*4;}
 const doze=!playing&&sleep>time?.65:0, pace=playing?1+Math.min(140,bpm)/260:.9;
 vx+=(.48*(tx-x)-1.21*vx)*dt*pace;vy+=(.48*(ty-y)-1.21*vy)*dt*pace;
 x=clamp(x+vx*dt,limX);y=clamp(y+vy*dt,limY);tilt+=(t.hue+high*38-tilt)*.045;
 planet.style.setProperty('--x',x.toFixed(2)+'px');planet.style.setProperty('--y',y.toFixed(2)+'px');
 planet.style.setProperty('--pulse',(1+.023*Math.sin(time*1.8)*(1-doze)+pulse*.077+low*.081).toFixed(4));
 planet.style.setProperty('--hue',tilt.toFixed(1)+'deg');planet.style.setProperty('--glow',String(1-doze*.23));
 aura.followCenter(innerWidth/2+x,innerHeight/2+y,1+pulse*.06);
 orb.setLife({doze,warmth:mid*.32,danger:0,visibleBulk:1,tx,ty,x,y,mood:'wander'});
});
renderButtons();
