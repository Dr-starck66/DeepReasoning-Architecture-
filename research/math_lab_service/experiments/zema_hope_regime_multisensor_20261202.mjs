// Exploratory causal regime change detection; no TS4 or fault labels in features.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const expected={
  "profile": "2e6d48cf40bf129168f9e5fca316279be8d00c47",
  "TS1": "f535430295d7b2e9614da967ff9a0adfcd47dd7b",
  "TS2": "6b88316415e31dfd60d51b2d57795b1645b10e66",
  "TS3": "0637af7ad24a46794fd682ea1181d983f6e86255",
  "VS1": "5ed2c7ae635b16c247fff8af09b558aa02dfacee",
  "FS1": "529599dc94f38943dbf96e2404941a91d8516c3b"
};
const data={};for(const [n,sha] of Object.entries(expected)){const b=readFileSync(process.argv[2]+'/'+n+'.txt');if(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')!==sha)throw Error('Git blob mismatch '+n);const lines=b.toString('utf8').trim().split(/\r?\n/).map(x=>x.trim().split(/\s+/).map(Number));if(lines.length!==2205||lines.some(r=>r.length!==(n==='profile'?5:n==='FS1'?600:60)||r.some(v=>!Number.isFinite(v))))throw Error('bad shape '+n);data[n]=lines;}
function experiment(data){
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
 const quant=(a,q)=>a.slice().sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(q*a.length))];
 const stats=a=>{const m=mean(a);return [m,Math.sqrt(mean(a.map(v=>(v-m)**2))),mean(a.slice(-Math.floor(a.length/4)))-mean(a.slice(0,Math.floor(a.length/4)))];};
 const p=data.profile, g=[0];for(let i=1;i<p.length;i++)g.push(g[i-1]+Number(p[i].slice(0,4).some((v,j)=>v!==p[i-1][j])));
 const groups=g.at(-1)+1;const first=g.findIndex(v=>v>=Math.floor(groups*.6)),start=g.findIndex(v=>v>=Math.floor(groups*.8));const n=p.length;
 // Only chronological training prefix calibrates normalizers; calibration labels not consulted.
 const signals=p.map((_,i)=>{const a=["TS1","TS2","TS3"].map(s=>mean(data[s][i]));return [mean(a),a[0]-a[1],a[1]-a[2],...stats(data.VS1[i]),...stats(data.FS1[i])];});
 const dims=signals[0].length;
 const changes=signals.map((_,i)=>i<5?null:signals[i].map((v,j)=>v-quant(signals.slice(i-5,i).map(a=>a[j]),.5)));
 const scale=Array.from({length:dims},(_,j)=>Math.max(1e-8,quant(changes.slice(5,first).map(a=>Math.abs(a[j])),.75)));
 const scores=(indices)=>changes.map(a=>a?Math.max(...indices.map(j=>Math.abs(a[j])/scale[j])):0);
 const methods=[["level",[0]],["thermal_relations",[1,2]],["multisensor",[1,2,3,4,5,6,7,8]],["vibration_flow_only",[3,4,5,6,7,8]]];
 const events=[];for(let i=start;i<n;i++)if(g[i]!==g[i-1])events.push(i);
 const positive=i=>i>=5&&g[i]!==g[i-5];
 const results={};
 for(const [name,indices] of methods){
  const s=scores(indices),fixed=quant(s.slice(5,first),.95);
  for(const adaptive of [false,true]){
   const alerts=[];for(let i=start;i<n;i++){
    // strictly preceding 100 input scores; no labels or TS4 used.
    const threshold=adaptive?Math.max(1e-8,quant(s.slice(i-100,i),.95)):fixed;
    if(s[i]>threshold)alerts.push(i);
   }
   const a=new Set(alerts);let tp=0,fp=0,fn=0,tn=0;
   for(let i=start;i<n;i++){if(a.has(i)&&positive(i))tp++;else if(a.has(i))fp++;else if(positive(i))fn++;else tn++;}
   const detected=events.filter(i=>alerts.some(j=>j>=i&&j<Math.min(n,i+5))).length;
   results[name+(adaptive?"_rolling":"_fixed")]={tp,fp,fn,tn,precision:tp/Math.max(1,tp+fp),recall:tp/Math.max(1,tp+fn),f1:2*tp/Math.max(1,2*tp+fp+fn),fpr:fp/Math.max(1,fp+tn),detectedEvents:detected,totalEvents:events.length,eventRecall:detected/Math.max(1,events.length),alerts:alerts.length};
  }
 }
 return {n,groups,train:first,calibration:start-first,test:n-start,channels:["TS1","TS2","TS3","VS1","FS1"],scale,results};
}
console.log(JSON.stringify(experiment(data),null,2));
