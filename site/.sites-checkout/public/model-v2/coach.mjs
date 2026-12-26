const $=s=>document.querySelector(s);
let python, model, objectURL, last;
let videoSource="User-selected local video; phone accuracy unvalidated";
const joints=[0,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32];
function loadScript(src){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(new Error('The analysis engine could not download. Check your connection.'));document.head.append(s);});}
async function engine(){
 if(python)return python;
 await loadScript('https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js');
 const p=await loadPyodide({indexURL:'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/'});
 await p.loadPackage(['numpy','scipy']);
 for(const name of ['network.py','strokes.py','shot_cnn.npz','phase_cnn.npz','labels.json']){
  const res=await fetch('/model-v2/'+name);if(!res.ok)throw Error('Missing model asset '+name);
  p.FS.writeFile(name,new Uint8Array(await res.arrayBuffer()));
 }
 await p.runPythonAsync(`import json
import numpy as np
from strokes import body, standard_scores
from network import logits_numpy
old=dict(np.load("shot_cnn.npz"))
new=dict(np.load("phase_cnn.npz"))
labels=json.loads(open("labels.json").read())
def infer(payload):
    pose=np.asarray(json.loads(payload),dtype=np.float32)
    x,seq,_,coverage=body(pose)
    if coverage<.5:return json.dumps(dict(status="withheld",coverage=coverage))
    scores=.5*standard_scores(logits_numpy(old,x))+.5*standard_scores(logits_numpy(new,seq))
    rank=np.argsort(-scores)[:3]
    return json.dumps(dict(status="ok",coverage=coverage,prediction=labels[int(rank[0])],ranked=[dict(stroke=labels[int(i)],relative_score=float(scores[i])) for i in rank]))
`);
 python=p;return p;
}
async function infer(pose){const p=await engine();p.globals.set('pose_json',JSON.stringify(pose));return JSON.parse(await p.runPythonAsync('infer(pose_json)'));}
function seek(v,t){return new Promise((ok,no)=>{if(Math.abs(v.currentTime-t)<.00001&&!v.seeking)return ok();const timer=setTimeout(()=>{v.removeEventListener('seeked',done);no(Error('Video seeking failed. Try a short MP4.'));},7000);function done(){clearTimeout(timer);ok();}v.addEventListener('seeked',done,{once:true});v.currentTime=t;});}
function label(s){return s.replaceAll('_',' ').replace('backhand2hands','two handed backhand').replace('openstands','open stance');}
function plan(result){
 const mode=$('#practice-mode').value;
 const serve=result.prediction.includes('service'), volley=result.prediction.includes('volley');
 const activity=serve?'Serve routine and recovery position':volley?'Compact volley contact and recovery':'Balanced contact and recovery';
 const instructions=mode==='solo'?'Rehearse 3 sets of 8 controlled shadow strokes. Film one set from the same view.':mode==='partner'?'Alternate 8 controlled feeds each, then switch roles. Choose one consistent target before starting.':'Rotate feeder, hitter and observer every 8 balls. Keep the same agreed target and record each round.';
 return {mode,activity,instructions,source:'Rule-based drill suggestion keyed to predicted stroke and available partners. Not a measured technique diagnosis.'};
}
function show(result,source){
 last={...result,source,model:'browser-pose-cnn-v1',recordedAt:new Date().toISOString()};
 if(result.status!=='ok'){$('#output').textContent='Result withheld. A pose was detected in fewer than half the samples. Keep one full player visible.';return;}
 const drill=plan(result);last.practice=drill;
 $('#output').textContent=source+'\n\nPredicted stroke: '+label(result.prediction)+'\nPose found in '+Math.round(result.coverage*100)+'% of samples.\nOther ranked labels: '+result.ranked.slice(1).map(r=>label(r.stroke)).join(', ')+'.\n\n'+drill.activity+'\n'+drill.instructions+'\n\n'+drill.source;
 $('#export').disabled=false;$('#save-session').disabled=false;
}
async function busy(fn){$('#run').disabled=$('#sample').disabled=true;try{await fn();}catch(e){$('#output').textContent=(String(e.message||e).includes('activeTexture')?'Pose graphics could not initialize on this device. Run the recorded THETIS example, or use the full Python model.':e.message||String(e));}finally{$('#sample').disabled=false;$('#run').disabled=!$('#video').src;}}
$('#sample').onclick=()=>busy(async()=>{$('#output').textContent='Loading the analysis engine and recorded sample. First load can take a minute.';const pose=await(await fetch('/model-v2/sample-pose.json')).json();show(await infer(pose),'THETIS p2_foreflat_s1 recorded pose samples; dataset label forehand_flat');});
$('#demo-video').onclick=()=>{videoSource='THETIS p2_foreflat_s1 RGB video; dataset label forehand_flat. Transcoded to browser MP4; independent phone performance unvalidated.';$('#fps').value='25';$('#video').src='/model-v2/thetis-demo.mp4';};
$('#file').onchange=()=>{videoSource='User-selected local video; phone accuracy unvalidated';if(objectURL)URL.revokeObjectURL(objectURL);const file=$('#file').files[0];if(!file)return;objectURL=URL.createObjectURL(file);$('#video').src=objectURL;$('#output').textContent='Loading video…';};
$('#video').onloadeddata=()=>{$('#run').disabled=!($('#video').duration>=.3&&$('#video').duration<=20);$('#output').textContent=$('#run').disabled?'Choose a clip between 0.3 and 20 seconds.':'Ready to analyze. Show one full player and one stroke.';};
$('#video').onerror=()=>{$('#output').textContent='This video format could not be decoded. Try H.264 MP4.';$('#run').disabled=true;};
$('#run').onclick=()=>busy(async()=>{
 const video=$('#video');video.pause();$('#output').textContent='Loading pose and classification models…';
 await engine();
 const probe=document.createElement('canvas');
 if(!probe.getContext('webgl2')) throw Error('Video pose analysis needs WebGL 2 graphics support. Run the recorded THETIS example here, or use the full Python model. Test video on your tablet before the event.');
 const {FilesetResolver,PoseLandmarker}=await import('/assets/mediapipe/vision_bundle.mjs');
 const vision=await FilesetResolver.forVisionTasks('/assets/mediapipe/wasm');
 model=await PoseLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'/assets/mediapipe/pose_landmarker_lite.task',delegate:'CPU'},runningMode:'IMAGE',numPoses:1});
 const pose=[],fps=Number($('#fps').value),n=Math.max(2,Math.round(video.duration*fps));
 try{for(let t=0;t<24;t++){
  await seek(video,Math.min(video.duration-.001,Math.round(t*(n-1)/23)/fps));
  const out=model.detect(video),image=out.landmarks?.[0],world=out.worldLandmarks?.[0];
  pose.push(joints.map(i=>image&&world?[world[i].x,world[i].y,world[i].z,image[i].x,image[i].y,image[i].z,image[i].visibility]:[0,0,0,0,0,0,0]));
  $('#output').textContent='Analyzing sample '+(t+1)+' of 24…';await new Promise(r=>setTimeout(r,0));
 }}finally{model?.close();model=null;}
 show(await infer(pose),videoSource);
});
$('#practice-mode').onchange=()=>{if(last?.status==='ok')show(last,last.source);};
$('#export').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(last,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='smartcourt-session.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
function sessions(){try{return JSON.parse(localStorage.getItem('smartcourt-local-sessions')||'[]');}catch{return [];}}
function history(){const records=sessions();$('#history').textContent=records.length?records.map(s=>new Date(s.recordedAt).toLocaleDateString()+': '+label(s.prediction)+' — '+s.practice.mode).join('\n'):'No sessions saved on this device.';}
$('#save-session').onclick=()=>{const records=sessions();records.unshift(last);localStorage.setItem('smartcourt-local-sessions',JSON.stringify(records.slice(0,100)));history();};
$('#clear').onclick=()=>{localStorage.removeItem('smartcourt-local-sessions');history();};
history();
