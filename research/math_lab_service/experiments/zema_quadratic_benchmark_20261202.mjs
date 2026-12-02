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
function benchmark(data){
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const p=data.profile, groups=[];let g=0;for(let i=0;i<p.length;i++){if(i&&p[i].slice(0,4).some((v,j)=>v!==p[i-1][j]))g++;groups.push(g)}
 const fold=groups.map(g=>{let h=Math.imul(g+1,0x9e3779b1)>>>0;h=Math.imul(h^(h>>>16),0x85ebca6b)>>>0;return ((h^(h>>>13))>>>0)%5;});
 const x=p.map((_,i)=>["TS1","TS2","TS3"].map(s=>mean(data[s][i]))),y=data.TS4.map(mean);
 const out={groups:g+1,cycles:p.length,target:"TS4 cycle mean",inputs:["TS1","TS2","TS3"],folds:[],methods:{}};
 function solve(M,v){let a=M.map((r,i)=>[...r,v[i]]),n=v.length;for(let j=0;j<n;j++){let k=j;for(let i=j+1;i<n;i++)if(Math.abs(a[i][j])>Math.abs(a[k][j]))k=i;[a[k],a[j]]=[a[j],a[k]];let d=a[j][j];if(Math.abs(d)<1e-12)throw Error("singular");a[j]=a[j].map(z=>z/d);for(let i=0;i<n;i++)if(i!==j){let d=a[i][j];a[i]=a[i].map((z,l)=>z-d*a[j][l]);}}return a.map(r=>r[n]);}
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 for(let f=0;f<5;f++){
  const tr=[],va=[],te=[];fold.forEach((v,i)=>(v===f?te:v===(f+1)%5?va:tr).push(i));
  const mu=[0,1,2].map(j=>mean(tr.map(i=>x[i][j]))),sd=mu.map((m,j)=>Math.sqrt(mean(tr.map(i=>(x[i][j]-m)**2)))||1);
  const design=(i,degree)=>{const a=x[i].map((v,j)=>(v-mu[j])/sd[j]);const z=[1,...a];if(degree===2)for(let j=0;j<3;j++)for(let k=j;k<3;k++)z.push(a[j]*a[k]);return z;};
  const fit=(deg,lambda)=>{const z=tr.map(i=>design(i,deg)),n=z[0].length;const M=Array.from({length:n},(_,j)=>Array.from({length:n},(_,k)=>z.reduce((s,r)=>s+r[j]*r[k],0)+(j===k&&j>0?lambda:0)));const v=Array.from({length:n},(_,j)=>z.reduce((s,r,k)=>s+r[j]*y[tr[k]],0));const w=solve(M,v);return i=>dot(w,design(i,deg));};
  const metric=(ids,pred)=>({n:ids.length,mae:mean(ids.map(i=>Math.abs(y[i]-pred(i)))),rmse:Math.sqrt(mean(ids.map(i=>(y[i]-pred(i))**2)))});
  let row={fold:f,train:tr.length,validation:va.length,test:te.length,methods:{}};
  const baseline=mean(tr.map(i=>y[i]));row.methods.mean=metric(te,()=>baseline);
  for(const [method,deg] of [["linear",1],["quadratic",2]]){
    const c=[0.0001,0.01,1,10,100].map(lambda=>{const pred=fit(deg,lambda);return {lambda,pred,val:metric(va,pred).rmse}}).sort((a,b)=>a.val-b.val)[0];row.methods[method]={...metric(te,c.pred),lambda:c.lambda,val_rmse:c.val};
  }
  out.folds.push(row);
 }
 for(const m of ["mean","linear","quadratic"]){out.methods[m]={mae:out.folds.reduce((s,r)=>s+r.methods[m].mae*r.test,0)/p.length,rmse:Math.sqrt(out.folds.reduce((s,r)=>s+r.methods[m].rmse**2*r.test,0)/p.length)};}
 out.quadraticRelativeRmseImprovement=100*(1-out.methods.quadratic.rmse/out.methods.linear.rmse);
 out.quadraticFoldWins=out.folds.filter(r=>r.methods.quadratic.rmse<r.methods.linear.rmse).length;
 return out;
}
console.log(JSON.stringify(benchmark(data),null,2));
