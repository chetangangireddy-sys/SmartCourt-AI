export function angleForArm(image, world, side) {
  const indexes=side==='left'?[11,13,15]:[12,14,16];
  if(indexes.some(i=>!image?.[i]||image[i].visibility<.7||![image[i].x,image[i].y].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||!world?.[i]||![world[i].x,world[i].y,world[i].z].every(Number.isFinite)))return null;
  const [a,b,c]=indexes.map(i=>world[i]),u=[a.x-b.x,a.y-b.y,a.z-b.z],v=[c.x-b.x,c.y-b.y,c.z-b.z];
  const d=Math.hypot(...u)*Math.hypot(...v);
  return d?Math.acos(Math.max(-1,Math.min(1,u.reduce((s,x,i)=>s+x*v[i],0)/d)))*180/Math.PI:null;
}
function seek(video,time,signal){
 if(signal?.aborted)return Promise.reject(new DOMException('Cancelled','AbortError'));
 if(Math.abs(video.currentTime-time)<.0001&&!video.seeking)return Promise.resolve();
 return new Promise((resolve,reject)=>{
  let timer;const finish=(error)=>{clearTimeout(timer);video.removeEventListener('seeked',done);signal?.removeEventListener('abort',cancel);error?reject(error):resolve();};
  const done=()=>finish(),cancel=()=>finish(new DOMException('Cancelled','AbortError'));
  video.addEventListener('seeked',done,{once:true});signal?.addEventListener('abort',cancel,{once:true});timer=setTimeout(()=>finish(new Error('Video seeking failed. Try a short H.264 MP4.')),6000);video.currentTime=time;
 });
}
export async function analyze(video,side,{signal,onProgress,onFrame}={}){
 let model,timer,timedOut=false;
 try{
  const {FilesetResolver,PoseLandmarker}=await import('/assets/mediapipe/vision_bundle.mjs');
  const vision=await FilesetResolver.forVisionTasks('/assets/mediapipe/wasm');
  const creation=PoseLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'/assets/mediapipe/pose_landmarker_lite.task',delegate:'CPU'},runningMode:'VIDEO',numPoses:1});
  creation.then(m=>{if(timedOut)m.close();});
  model=await Promise.race([creation,new Promise((_,reject)=>{timer=setTimeout(()=>{timedOut=true;reject(new Error('Pose analysis could not start on this device. Try an updated Chrome or Safari browser with graphics acceleration available.'));},35000);})]);
  clearTimeout(timer);const total=Math.ceil(video.duration*10),rows=[];
  for(let i=0;i<total;i++){
   if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
   await seek(video,i/10,signal);
   const start=performance.now(),result=model.detectForVideo(video,i*100),inferenceMs=performance.now()-start;
   const angle=angleForArm(result.landmarks[0],result.worldLandmarks[0],side);
   rows.push({time:i/10,angle,inferenceMs});onFrame?.(result.landmarks[0]);onProgress?.((i+1)/total);
   await new Promise(resolve=>setTimeout(resolve,0));
  }
  const good=rows.filter(r=>r.angle!==null),coverage=good.length/total;
  return{source:'mediapipe-world-v1',duration:video.duration,side,rows,coverage,accepted:good.length,total,min:coverage>=.9?Math.min(...good.map(r=>r.angle)):null,max:coverage>=.9?Math.max(...good.map(r=>r.angle)):null,meanMs:rows.reduce((s,r)=>s+r.inferenceMs,0)/total};
 }finally{clearTimeout(timer);model?.close();}
}
