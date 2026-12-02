// ZeMA UCI DOI 10.24432/C5CW21, mirror Machine-Learning-FGA/Hydraulic-systems/data.
// Real measured temperatures; independent held-out contiguous operating blocks, not independent instruments.
// Polynomial regression benchmark, not a proof of an exact physical identity.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const expected={
  "profile": "2e6d48cf40bf129168f9e5fca316279be8d00c47",
  "TS1": "f535430295d7b2e9614da967ff9a0adfcd47dd7b",
  "TS2": "6b88316415e31dfd60d51b2d57795b1645b10e66",
  "TS3": "0637af7ad24a46794fd682ea1181d983f6e86255",
  "TS4": "ff84977e644e19c96d6dff6f189f9fa7ec146fd5"
};
const data={};
for(const [name,sha] of Object.entries(expected)){const b=readFileSync(process.argv[2]+'/'+name+'.txt');const actual=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');if(actual!==sha)throw Error('Git blob mismatch '+name);const lines=b.toString('utf8').trim().split(/\r?\n/).map(x=>x.trim().split(/\s+/).map(Number));if(lines.length!==2205||lines.some(row=>row.length!==(name==='profile'?5:60)||row.some(v=>!Number.isFinite(v))))throw Error('invalid shape '+name);data[name]=lines;}
function benchmark(data,chronological=false){
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const p=data.profile, groups=[];let g=0;for(let i=0;i<p.length;i++){if(i&&p[i].slice(0,4).some((v,j)=>v!==p[i-1][j]))g++;groups.push(g)}
 const fold=groups.map(g=>{let h=Math.imul(g+1,0x9e3779b1)>>>0;h=Math.imul(h^(h>>>16),0x85ebca6b)>>>0;return ((h^(h>>>13))>>>0)%5;});
 const x=p.map((_,i)=>["TS1","TS2","TS3"].map(s=>mean(data[s][i]))),y=data.TS4.map(mean);
 const out={groups:g+1,cycles:p.length,target:"TS4 cycle mean",inputs:["TS1","TS2","TS3"],folds:[],methods:{}};
 function solve(M,v){let a=M.map((r,i)=>[...r,v[i]]),n=v.length;for(let j=0;j<n;j++){let k=j;for(let i=j+1;i<n;i++)if(Math.abs(a[i][j])>Math.abs(a[k][j]))k=i;[a[k],a[j]]=[a[j],a[k]];let d=a[j][j];if(Math.abs(d)<1e-12)throw Error("singular");a[j]=a[j].map(z=>z/d);for(let i=0;i<n;i++)if(i!==j){let d=a[i][j];a[i]=a[i].map((z,l)=>z-d*a[j][l]);}}return a.map(r=>r[n]);}
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 for(let f=0;f<(chronological?1:5);f++){
  const tr=[],va=[],te=[];fold.forEach((v,i)=>(chronological?(groups[i]<Math.floor((g+1)*0.6)?tr:groups[i]<Math.floor((g+1)*0.8)?va:te):(v===f?te:v===(f+1)%5?va:tr)).push(i));
  const trainSet=new Set(tr);
  const mu=[0,1,2].map(j=>mean(tr.map(i=>x[i][j]))),sd=mu.map((m,j)=>Math.sqrt(mean(tr.map(i=>(x[i][j]-m)**2)))||1);
  const design=(i,degree)=>{const a=x[i].map((v,j)=>(v-mu[j])/sd[j]);const z=[1,...a];if(degree===2)for(let j=0;j<3;j++)for(let k=j;k<3;k++)z.push(a[j]*a[k]);return z;};
  const fit=(deg,lambda)=>{const z=tr.map(i=>design(i,deg)),n=z[0].length;const M=Array.from({length:n},(_,j)=>Array.from({length:n},(_,k)=>z.reduce((s,r)=>s+r[j]*r[k],0)+(j===k&&j>0?lambda:0)));const v=Array.from({length:n},(_,j)=>z.reduce((s,r,k)=>s+r[j]*y[tr[k]],0));const w=solve(M,v);return i=>dot(w,design(i,deg));};
  const metric=(ids,pred)=>({n:ids.length,mae:mean(ids.map(i=>Math.abs(y[i]-pred(i)))),rmse:Math.sqrt(mean(ids.map(i=>(y[i]-pred(i))**2)))});
  let row={fold:f,train:tr.length,validation:va.length,test:te.length,methods:{}};
  const baseline=mean(tr.map(i=>y[i]));row.methods.mean=metric(te,()=>baseline);
  const experts={};
  for(const [method,deg] of [["linear",1],["quadratic",2]]){
    const c=[0.0001,0.01,1,10,100].map(lambda=>{const pred=fit(deg,lambda);return {lambda,pred,val:metric(va,pred).rmse}}).sort((a,b)=>a.val-b.val)[0];experts[method]=c;row.methods[method]={...metric(te,c.pred),lambda:c.lambda,val_rmse:c.val};
  }

  // HOPE-style selector: validation-only local past error. Never read test target before choice.
  // Fixed k and margin chosen before run; no fault labels used as predictor.
  const norm=i=>x[i].map((v,j)=>(v-mu[j])/sd[j]);
  const points=va.map(i=>({x:norm(i),l:(y[i]-experts.linear.pred(i))**2,q:(y[i]-experts.quadratic.pred(i))**2}));
  const lo=mu.map((_,j)=>Math.min(...tr.map(i=>norm(i)[j]))),hi=mu.map((_,j)=>Math.max(...tr.map(i=>norm(i)[j])));
  const choices={linear:0,quadratic:0,ood:0};
  const adaptive=i=>{
    const a=norm(i);
    const outside=a.some((v,j)=>v<lo[j]||v>hi[j]);
    const neighbors=points.map(p=>({p,d:p.x.reduce((s,v,j)=>s+(v-a[j])**2,0)})).sort((a,b)=>a.d-b.d).slice(0,50);
    const l=mean(neighbors.map(z=>z.p.l)),q=mean(neighbors.map(z=>z.p.q));
    return outside||!(q<0.9*l)?'linear':'quadratic';
  };
  const predicted=new Map();
  for(const i of te){const chosen=adaptive(i);choices[chosen]++;if(norm(i).some((v,j)=>v<lo[j]||v>hi[j]))choices.ood++;predicted.set(i,experts[chosen].pred(i));}
  row.methods.adaptive=metric(te,i=>predicted.get(i));row.choices=choices;
  const fixed=experts.quadratic.val<experts.linear.val?'quadratic':'linear';
  row.methods.validation_best=metric(te,experts[fixed].pred);row.validation_best=fixed;
  // Negative control: replacing test outcomes leaves choices unchanged because selector uses validation only.
  const choicesBefore=te.map(adaptive);const saved=te.map(i=>y[i]);te.forEach(i=>y[i]=1e6);
  if(te.some((i,j)=>adaptive(i)!==choicesBefore[j]))throw Error('Target leakage');
  te.forEach((i,j)=>y[i]=saved[j]);row.target_leakage_control='PASS';

  // Causal input-only detector: compare recent 5-cycle averages with preceding 5-cycle averages.
  // Common-mode level and two independent temperature contrasts; thresholds fit on training only.
  const rel=i=>[mean(x[i]),x[i][0]-x[i][1],x[i][1]-x[i][2]];
  const features=x.map((_,i)=>rel(i));
  const delta=i=>i<9?null:[0,1,2].map(j=>mean(features.slice(i-4,i+1).map(a=>a[j]))-mean(features.slice(i-9,i-4).map(a=>a[j])));
  const ds=x.map((_,i)=>delta(i));
  const usable=tr.filter(i=>i>=9&&Array.from({length:10},(_,k)=>i-k).every(j=>trainSet.has(j)));
  const scale=[0,1,2].map(j=>Math.max(1e-6,Math.sqrt(mean(usable.map(i=>ds[i][j]**2)))));
  const score=(i,relational)=>ds[i]===null?0:relational?Math.sqrt(ds[i].slice(1).reduce((s,v,j)=>s+(v/scale[j+1])**2,0)):Math.abs(ds[i][0]/scale[0]);
  const quant=(a,q)=>a.slice().sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(q*a.length))];
  const thresholds={level:quant(usable.map(i=>score(i,false)),.95),relational:quant(usable.map(i=>score(i,true)),.95)};
  const state=i=>score(i,true)>thresholds.relational?'rupture':'stable';
  const global=experts.quadratic.val<experts.linear.val?'quadratic':'linear';
  const conditional={};
  for(const name of ['stable','rupture']){
    const ids=va.filter(i=>i>=9&&state(i)===name);
    const blockCount=new Set(ids.map(i=>groups[i])).size;
    const errs={linear:ids.length?metric(ids,experts.linear.pred).rmse:null,quadratic:ids.length?metric(ids,experts.quadratic.pred).rmse:null};
    const selected=ids.length>=20&&blockCount>=3?(errs.linear<errs.quadratic?'linear':'quadratic'):global;
    conditional[name]={selected,n:ids.length,blocks:blockCount,errors:errs};
  }
  const route=i=>conditional[state(i)].selected;
  const routed=new Map(te.map(i=>[i,experts[route(i)].pred(i)]));
  row.methods.regime=metric(te,i=>routed.get(i));row.regime={conditional,thresholds,scale,choices:{linear:te.filter(i=>route(i)==='linear').length,quadratic:te.filter(i=>route(i)==='quadratic').length}};
  // Profile used only for grouping and retrospective scoring, never as detector input.
  // Label a cycle positive if a physical profile transition occurred within the preceding 5 cycles.
  const positive=i=>i>=5&&groups[i]!==groups[i-5];
  row.detectors={};
  for(const name of ['level','relational']){
    let tp=0,fp=0,fn=0,tn=0;
    for(const i of te.filter(i=>i>=9)){const pred=score(i,name==='relational')>thresholds[name],truth=positive(i);if(pred&&truth)tp++;else if(pred)fp++;else if(truth)fn++;else tn++;}
    row.detectors[name]={tp,fp,fn,tn};
  }
  // Counterfactual: replace held-out target values; selected routes must remain identical.
  const routes=te.map(route),savedY=te.map(i=>y[i]);te.forEach(i=>y[i]=123456);
  if(te.some((i,j)=>route(i)!==routes[j]))throw Error('regime target leakage');
  te.forEach((i,j)=>y[i]=savedY[j]);row.regime_target_control='PASS';
  out.folds.push(row);
 }
 const testN=out.folds.reduce((s,r)=>s+r.test,0);out.testN=testN;
 for(const m of ["mean","linear","quadratic","adaptive","validation_best","regime"]){out.methods[m]={mae:out.folds.reduce((s,r)=>s+r.methods[m].mae*r.test,0)/testN,rmse:Math.sqrt(out.folds.reduce((s,r)=>s+r.methods[m].rmse**2*r.test,0)/testN)};}
 out.quadraticRelativeRmseImprovement=100*(1-out.methods.quadratic.rmse/out.methods.linear.rmse);
 out.quadraticFoldWins=out.folds.filter(r=>r.methods.quadratic.rmse<r.methods.linear.rmse).length;
 out.adaptiveImprovementVsLinear=100*(1-out.methods.adaptive.rmse/out.methods.linear.rmse);out.adaptiveImprovementVsQuadratic=100*(1-out.methods.adaptive.rmse/out.methods.quadratic.rmse);out.adaptiveRegressionsVsLinear=out.folds.filter(r=>r.methods.adaptive.rmse>r.methods.linear.rmse).length;out.detectors={};for(const name of ['level','relational']){const c={tp:0,fp:0,fn:0,tn:0};for(const r of out.folds)for(const k of Object.keys(c))c[k]+=r.detectors[name][k];out.detectors[name]={...c,precision:c.tp/Math.max(1,c.tp+c.fp),recall:c.tp/Math.max(1,c.tp+c.fn),f1:2*c.tp/Math.max(1,2*c.tp+c.fp+c.fn),fpr:c.fp/Math.max(1,c.fp+c.tn)};}return out;
}
console.log(JSON.stringify({grouped:benchmark(data),chronological:benchmark(data,true)},null,2));
