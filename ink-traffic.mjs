import {createTrafficModel} from './traffic.mjs';

// A drawn road plan. The same model feeds the CRT and the large city view.
// Each approach uses right-hand traffic; crossing traffic stays red.
export function createInkTraffic(canvases,reduced){
  const model=createTrafficModel();let previous=0,state={signal:'red',sent:false,fault:false,clearUntil:0},revision=0;
  const blocks=[];let seed=731;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  for(const sx of [-1,1])for(const sy of [-1,1])for(let x=135;x<650;x+=125)for(let y=135;y<650;y+=125)blocks.push({x:sx<0?-x-95:x,y:sy<0?-y-95:y,w:77+random()*24,h:76+random()*27,shade:random()});
  function paint(canvas,time){
    const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height||rect.bottom<0||rect.top>innerHeight)return;
    const ratio=Math.min(devicePixelRatio||1,1.6),width=Math.round(canvas.clientWidth*ratio),height=Math.round(canvas.clientHeight*ratio);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    const ctx=canvas.getContext('2d'),large=canvas.dataset.traffic==='large';
    const paper=large?'#647d74':'#46615b',ink=large?'#dbd5b7':'#d2d1b5',dim=large?'#3b5551':'#283f39';
    ctx.fillStyle=paper;ctx.fillRect(0,0,width,height);ctx.save();ctx.translate(width*.5,height*.51);ctx.rotate(large?-.23:-.16);
    const scale=Math.max(width/1650,height/1350);ctx.scale(scale,scale);ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=1;
    function line(x1,y1,x2,y2,colour=ink,w=1){ctx.strokeStyle=colour;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
    // Fine hatching, roof outlines and service alleys form a city, rather than an image backdrop.
    for(const b of blocks){
      ctx.fillStyle=large?'#839a82':'#718b75';ctx.fillRect(b.x+9,b.y+10,b.w,b.h);ctx.fillStyle=paper;ctx.fillRect(b.x,b.y,b.w,b.h);ctx.strokeStyle=ink;ctx.lineWidth=.8;ctx.strokeRect(b.x,b.y,b.w,b.h);ctx.strokeStyle=dim;ctx.strokeRect(b.x+5,b.y+5,b.w-10,b.h-10);
      ctx.save();ctx.beginPath();ctx.rect(b.x,b.y,b.w,b.h);ctx.clip();for(let n=-b.h;n<b.w;n+=9)line(b.x+n,b.y+b.h,b.x+n+b.h,b.y,dim,.7);ctx.restore();
      ctx.fillStyle=paper;ctx.fillRect(b.x+b.w*.23,b.y+b.h*.22,b.w*.55,b.h*.54);ctx.strokeStyle=dim;ctx.strokeRect(b.x+b.w*.23,b.y+b.h*.22,b.w*.55,b.h*.54);
      for(let k=0;k<5;k++){line(b.x+10+k*12,b.y+3,b.x+10+k*12,b.y+7,ink,1);line(b.x+b.w-3,b.y+13+k*12,b.x+b.w-7,b.y+13+k*12,ink,1);}
    }
    ctx.fillStyle=large?'#3c5152':'#30484a';ctx.fillRect(-1000,-70,2000,140);ctx.fillRect(-70,-1000,140,2000);
    for(const n of [-72,72]){line(-1000,n,-95,n,ink,1.7);line(95,n,1000,n,ink,1.7);line(n,-1000,n,-95,ink,1.7);line(n,95,n,1000,ink,1.7);}
    ctx.setLineDash([27,24]);line(-1000,0,-120,0,ink,1.1);line(120,0,1000,0,ink,1.1);line(0,-1000,0,-120,ink,1.1);line(0,120,0,1000,ink,1.1);ctx.setLineDash([]);
    for(let n=-51;n<52;n+=14){line(-91,n,-77,n,ink,5);line(77,n,91,n,ink,5);line(n,-91,n,-77,ink,5);line(n,77,n,91,ink,5);}
    line(-104,8,-104,58,ink,2);line(104,-58,104,-8,ink,2);line(8,104,58,104,ink,2);line(-58,-104,-8,-104,ink,2);
    const green=state.sent&&state.signal==='green'&&!state.fault&&time>=state.clearUntil;
    if(green){ctx.strokeStyle='#7f9b78';ctx.lineWidth=2;ctx.setLineDash([6,10]);ctx.beginPath();ctx.moveTo(-1000,59);ctx.lineTo(1000,59);ctx.stroke();ctx.setLineDash([]);}
    for(const lane of model.lanes)for(const car of lane.cars){
      const [dx,dy]=lane.direction,x=dx*car.s-dy*25,y=dy*car.s+dx*25;ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(dy,dx));ctx.fillStyle=paper;ctx.strokeStyle=ink;ctx.lineWidth=1.4;ctx.beginPath();ctx.roundRect(-15,-7,30,14,2);ctx.fill();ctx.stroke();ctx.strokeRect(-5,-5,11,10);line(9,-5,9,5,dim,1);line(-11,-6,-11,6,dim,1);ctx.restore();
    }
    for(const [x,y,group]of [[-108,85,'ew'],[85,-108,'ew'],[-85,-108,'ns'],[108,85,'ns']]){
      const current=state.fault?'red':group==='ew'&&green?'green':group==='ew'&&state.signal==='amber'?'amber':'red';ctx.fillStyle=paper;ctx.strokeStyle=ink;ctx.lineWidth=1;ctx.fillRect(x-5,y-14,10,28);ctx.strokeRect(x-5,y-14,10,28);for(const [i,name]of ['red','amber','green'].entries()){ctx.beginPath();ctx.arc(x,y-8+i*8,2.5,0,Math.PI*2);ctx.fillStyle=current===name?({red:'#b05245',amber:'#b3924f',green:'#7f9b78'}[name]):dim;ctx.fill();}
    }
    ctx.font='11px monospace';ctx.fillStyle=ink;ctx.fillText('3—2',120,111);ctx.font='8px monospace';ctx.fillStyle=dim;ctx.fillText('N',-635,-630);line(-632,-621,-632,-587,ink,1);line(-632,-621,-637,-610,ink,1);
    ctx.restore();
    // The CRT has a very faint moving carrier; the city plate has clean paper.
    if(!large&&!reduced.matches){ctx.fillStyle='#dfdac70c';const sweep=(time*.018)%height;ctx.fillRect(0,sweep,width,Math.max(1,height*.018));}
  }
  return {model,setState(next){state={...state,...next};revision++;},reset(){model.reset();previous=0;},tick(time){const dt=previous?Math.min(.1,(time-previous)/1000):0;previous=time;const go=state.sent&&state.signal==='green'&&!state.fault&&time>=state.clearUntil;model.update(reduced.matches?0:dt,{ew:go?'green':'red',ns:'red'});for(const canvas of canvases)paint(canvas,time);},get passed(){return model.passed;}};
}
