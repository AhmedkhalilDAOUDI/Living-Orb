export const builtin=[
 {name:'Blue Hour',bpm:72,hue:28,color:'#7ea6ff',notes:[45,48,52,55]},
 {name:'Afterglow',bpm:104,hue:77,color:'#c29bff',notes:[41,45,48,53]},
 {name:'Night Transit',bpm:132,hue:-36,color:'#66e1cb',notes:[43,46,50,53]},
];
export function bands(data,sampleRate,fftSize){
 const hz=sampleRate/fftSize;
 const mean=(a,b)=>{let v=0,n=0;for(let i=Math.max(1,Math.ceil(a/hz));i<=Math.min(data.length-1,Math.floor(b/hz));i++){v+=data[i];n++}return n?v/(255*n):0};
 return [mean(35,185),mean(185,1800),mean(1800,8200)];
}
export function pulseAt(seconds,bpm){
 if(!bpm||seconds<0)return 0;
 return Math.exp(-9*((seconds*bpm/60)%1));
}
export function estimateBpm(intervals){
 if(intervals.length<3)return 0;
 const p=intervals.slice(-8).slice().sort((a,b)=>a-b);
 const v=60/p[Math.floor(p.length/2)];
 return v<55||v>190?0:Math.round(v);
}
export function makeLoop(ctx,t){
 const beat=60/t.bpm,rate=ctx.sampleRate,n=Math.round(beat*16*rate), b=ctx.createBuffer(1,n,rate),y=b.getChannelData(0); let rng=9137;
 for(let i=0;i<n;i++){
   const s=i/rate,k=Math.floor(s/beat),u=s-k*beat,root=t.notes[(k>>2)%4],f=440*2**((root-69)/12);
   rng=(Math.imul(rng,1664525)+1013904223)>>>0;const noise=rng/4294967296-.5;
   const kick=.33*Math.exp(-u*14)*Math.sin(2*Math.PI*(52*u+2*(1-Math.exp(-u*34))));
   const sub=.12*Math.sin(2*Math.PI*f*.5*u)*Math.exp(-u*4)*Math.min(1,u*150);
   const hat=(k%2?.22:.10)*noise*Math.exp(-u*36);
   const bright=.07*Math.sin(2*Math.PI*f*(k%2?4:3)*u)*Math.exp(-u*7)*Math.min(1,u*200);
   const chord=.055*(Math.sin(2*Math.PI*f*s)+Math.sin(2*Math.PI*f*1.5*s))*Math.sin(Math.PI*Math.min(1,u/beat))**2;
   y[i]=(kick+sub+hat+bright+chord)*Math.min(1,i/100,(n-1-i)/100);
 }
 return b;
}
