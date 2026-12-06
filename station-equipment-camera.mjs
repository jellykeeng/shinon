import {cctvArrivalPose,roomPose,windowApproachPose,windowExitStart,windowExitEnd} from './station-camera.mjs?v=95';

const mix=(a,b,t)=>a.map((value,index)=>value+(b[index]-value)*t);
const clamp=value=>Math.min(1,Math.max(0,value));
const ease=t=>t*t*(3-2*t);

function bezier(start,leave,arrive,end,t){
  const a=mix(start,leave,t),b=mix(leave,arrive,t),c=mix(arrive,end,t);
  return mix(mix(a,b,t),mix(b,c,t),t);
}

// All eyes and handles are in the station's world coordinates. Wide and
// narrow views walk the same aisles, with extra room to frame the whole desk.
const tours=[
  {
    floor:0,
    viewRange:[.42,1.35],
    stops:[
      {at:.88,hold:1.024,monitor:true},
      {
        at:1.054,hold:1.073,
        eye:[1.48,18.89,2.93],aim:[2.42,17.13,1.62],
        narrowEye:[1.07,18.96,3.13],narrowAim:[2.64,17.17,1.88],
        turn:[[1.10,19.75,-2.13],[.69,18.96,1.63]]
      },
      {at:1.097,turn:[[.67,18.94,4.10],[-2.65,19.51,5.85]]}
    ]
  },
  {
    floor:1,
    stops:[
      {at:1.896},
      {
        at:1.978,hold:2.029,
        eye:[-2.22,13.44,1.27],aim:[.04,11.18,-4.46],
        narrowEye:[-.60,13.60,5.78],narrowAim:[.20,10.80,-4.40],
        turn:[[-1.72,12.72,5.55],[-2.84,13.44,2.60]],
        narrowTurn:[[-1.14,12.95,6.10],[-1.23,13.40,6.04]]
      },
      {
        at:2.075,hold:2.095,
        eye:[1.44,12.89,-1.00],aim:[.16,10.82,-3.34],
        narrowEye:[1.26,12.98,.80],narrowAim:[.18,10.62,-3.08],
        turn:[[-1.76,13.18,.40],[.11,12.81,-1.03]],
        narrowTurn:[[-.24,13.12,4.18],[.91,12.86,2.30]]
      },
      {at:2.123,turn:[[2.08,12.65,.09],[1.91,12.31,4.74]]}
    ]
  },
  {
    floor:2,
    viewRange:[2.898,windowExitEnd],
    stops:[
      {at:2.898},
      {
        at:2.981,hold:3.026,
        eye:[1.86,3.74,-.44],aim:[5.43,3.16,-3.13],
        narrowEye:[1.21,3.67,-.05],narrowAim:[5.31,3.40,-2.31],
        turn:[[.39,3.74,4.65],[1.97,3.84,1.48]]
      },
      {
        at:3.079,hold:3.101,
        eye:[2.68,2.41,-3.11],aim:[5.29,1.89,-2.77],
        narrowEye:[1.24,2.60,-2.89],narrowAim:[5.20,2.39,-2.22],
        turn:[[2.22,3.42,-1.96],[2.65,2.64,-3.20]]
      },
      {
        at:3.156,hold:3.184,
        eye:[-1.12,1.44,-.95],aim:[-4.76,.64,-1.76],
        narrowEye:[.25,1.65,-1.37],narrowAim:[-4.78,.64,-1.68],
        turn:[[1.70,2.16,-.29],[-.13,1.73,.70]],
        narrowTurn:[[1.28,2.39,-.92],[.35,1.84,.17]]
      },
      {at:windowExitStart,window:true,turn:[[-1.14,1.62,-1.79],[-1.77,3.32,-2.30]]}
    ]
  }
];

export const equipmentRanges=tours.map(({viewRange,stops})=>viewRange??[stops[0].at,stops.at(-1).at]);
export const equipmentFrameRate=150;

function segmentAt(route){
  const tour=tours.find(({stops})=>route>stops[0].at&&route<stops.at(-1).at);
  if(!tour)return null;
  const {floor,stops}=tour;
  const end=stops.findIndex((stop,index)=>index>0&&route<=(stop.hold??stop.at));
  const from=stops[end-1],to=stops[end];
  const t=clamp((route-(from.hold??from.at))/(to.at-(from.hold??from.at)));
  return {floor,stops,from,to,t};
}

export function equipmentFrameAt(route,reduced=false){
  const floor=equipmentRanges.findIndex(([start,end])=>start<=route&&route<=end);
  if(floor<0)return null;
  const [start,end]=equipmentRanges[floor];
  if(reduced){
    const segment=segmentAt(route);
    const stop=segment&&(segment.t<.5?segment.from:segment.to);
    if(stop?.hold)route=(stop.at+stop.hold)/2;
    else if(floor===0)route=route<.5?start:route<.88?1:1.112;
    else if(floor===2&&route>=3.184)route=route<3.5?windowExitStart:end;
    else return null;
  }
  return Math.min(Math.floor(end*equipmentFrameRate),Math.max(Math.ceil(start*equipmentFrameRate),Math.round(route*equipmentFrameRate)));
}

export function cameraOnEquipment(base,route,aspect,reduced=false){
  const segment=segmentAt(route);
  if(!segment)return base;
  const {floor,stops,from,to,t}=segment;
  const wide=roomPose(floor,aspect);
  const compact=ease(clamp((1.65-aspect)/(aspect<.8?.97:.84)));
  const poseFor=stop=>{
    if(stop.monitor)return cctvArrivalPose(aspect);
    if(stop.window)return windowApproachPose(aspect);
    if(!stop.eye)return wide;
    return {
      position:mix(stop.eye,stop.narrowEye??stop.eye,compact),
      target:mix(stop.aim,stop.narrowAim??stop.aim,compact)
    };
  };
  const start=poseFor(from),end=poseFor(to);
  // In reduced motion the camera rests at the next composition.
  const travel=reduced?Number(t>=.5):ease(t);
  const [leave,arrive]=to.turn.map((point,i)=>mix(point,to.narrowTurn?.[i]??point,compact));
  const onRail={
    ...base,
    position:bezier(start.position,leave,arrive,end.position,travel),
    target:mix(start.target,end.target,travel),
    fov:wide.fov,
    roll:0
  };
  // Keep the existing approach and departure continuous at the ends of the rail.
  const join=ease(clamp(Math.min((route-stops[0].at)/.011,(stops.at(-1).at-route)/.011)));
  return join===1?onRail:{
    ...base,
    position:mix(base.position,onRail.position,join),
    target:mix(base.target,onRail.target,join),
    fov:base.fov+(wide.fov-base.fov)*join,
    roll:(base.roll??0)*(1-join)
  };
}
