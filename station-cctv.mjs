import {CITY_SCALE} from './ai-terminal.mjs?v=27';

const cityUnits=point=>point.map(value=>value*CITY_SCALE);

// Each monitor covers a different road in the city network. The bottom-right
// channel is the signal-controlled intersection used in the story.
export const roadViews=[
  {id:'road-lower-expressway',screen:0,title:'Lower expressway',position:[-19,3.8,15.1],target:[-23,-3.08,13],fov:52},
  {id:'road-lower-ramp',screen:1,title:'Lower on-ramp',position:[-70,14,21],target:[-78,-3.11,12],fov:58},
  {id:'road-middle-expressway',screen:2,title:'Middle expressway',position:[9.4,13.5,-18.6],target:[16.2,6.47,-20.6],fov:56},
  {id:'road-west-corridor',screen:3,title:'West corridor',position:[-11.52,8.46,-27.5],target:[-12,6.43,-46],fov:52},
  {id:'road-north-corridor',screen:5,title:'North corridor',position:[39.98,20.85,-126],target:[39,15.3,-106],fov:52},
  {id:'road-upper-expressway',screen:6,title:'Upper expressway',position:[1.0,25.0,-60.9],target:[1.3,15.3,-66.1],fov:58},
  {id:'road-upper-ramp',screen:7,title:'Upper on-ramp',position:[65.1,10.9,-38],target:[62.0,7.65,-45.2],fov:58},
  {id:'road-intersection',screen:8,title:'Signal intersection',position:[4.9,2.5,6.2],target:[0,.25,-.3],fov:51}
];

export function createStationCctv(THREE,renderer,{city,screens}){
  const width=384,height=256;
  const channels=roadViews.map(view=>{
    const camera=new THREE.PerspectiveCamera(view.fov,width/height,.1,4500);
    camera.name=view.title;
    camera.position.set(...cityUnits(view.position));
    camera.lookAt(...cityUnits(view.target));
    const target=new THREE.WebGLRenderTarget(width,height,{
      minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter
    });
    screens[view.screen].mesh.material.map=target.texture;
    return {camera,target};
  });

  function render(channel){
    renderer.setRenderTarget(channel.target);
    renderer.render(city,channel.camera);
  }

  let prepared=0,nextPass=0,nextChannel=0;
  function prepareNext(){
    if(prepared>=channels.length)return false;
    render(channels[prepared++]);
    return prepared<channels.length;
  }
  return {
    prepareNext,
    update(time,{still=false}={}){
      if(prepared<channels.length){
        while(prepareNext()){}
        nextPass=time+70;
        return;
      }
      if(still||time<nextPass)return;
      // Stagger low-resolution updates across frames.
      render(channels[nextChannel]);
      nextChannel=(nextChannel+1)%channels.length;
      nextPass=time+70;
    }
  };
}
