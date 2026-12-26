function predict(pose, info, buf){
 const raw=new Float32Array(buf), w={};let pos=0;
 for(const [k,dims] of Object.entries(info.shapes)){const len=dims.reduce((a,b)=>a*b,1);w[k]=raw.subarray(pos,pos+len);pos+=len}
 const phase=new Float64Array(480);
 for(let t=0;t<24;t++)for(let j=0;j<12;j++)for(let d=0;d<5;d++){
  const f=pose[t];phase[Math.floor(t/3)*60+j*5+d]+=(f[info.joints[j]][d]-(f[13][d]+f[14][d])/2)/3;
 }
 const vec=new Float64Array(900);vec.set(phase);
 for(let i=0;i<420;i++)vec[480+i]=phase[i+60]-phase[i];
 const projected=new Float64Array(80);
 for(let i=0;i<vec.length;i++){const v=(vec[i]-w.mean[i])/w.scale[i];for(let j=0;j<80;j++)projected[j]+=v*w.projection[i*80+j];}
 const scores=new Float64Array(12);
 for(let r=0;r<info.shapes.refs[0];r++){let dist=0;for(let j=0;j<80;j++)dist+=(projected[j]-w.refs[r*80+j])**2;const k=Math.exp(-info.gamma*dist/info.den);for(let j=0;j<12;j++)scores[j]+=k*w.coef[r*12+j];}
 return info.labels[scores.indexOf(Math.max(...scores))];
}
