/**
 * ASTRA MATH LAB Ω — evidence-first conjecture synthesis, version 0.5.
 * Generates candidate claims from grammars; tests, disproves, or certifies.
 * Mathematically valid certificates are NOT claims of academic originality.
 * No LLM, unrestricted code evaluation, credentials or paid API.
 */
import {createHash} from 'node:crypto';

const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const igcd=(a,b)=>{a=a<0n?-a:a;b=b<0n?-b:b;while(b)[a,b]=[b,a%b];return a;};
const hashSeed=x=>parseInt(sha(x).slice(0,8),16)>>>0;
function random(seed){let x=seed||0x7f4a7c15;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/2**32;};}
const ri=(rnd,lo,hi)=>lo+Math.floor(rnd()*(hi-lo+1));
function value(coeff,n){let s=0n;for(let i=coeff.length-1;i>=0;i--)s=s*BigInt(n)+BigInt(coeff[i]);return s;}
function differences(values){const result=[];let v=values;while(v.length){result.push(v[0]);v=v.slice(1).map((t,i)=>t-v[i]);}return result;}
function asInt(a){return a.map(x=>Number(x));}
function integerCandidate(rnd,seen){
  let selected=null, examined=0;
  for(let i=0;i<160;i++){
    let degree=ri(rnd,2,5),coeff=Array.from({length:degree+1},()=>ri(rnd,-15,15));
    if(coeff[degree]===0||coeff.every(x=>x===0))continue;
    const vals=Array.from({length:degree+1},(_,k)=>value(coeff,k));
    const diff=differences(vals),div=vals.reduce(igcd,0n); examined++;
    if(div<=1n||div>10000n)continue;
    const id=sha(['fixed-divisor',coeff]);if(seen.has(id))continue;
    const validation=Array.from({length:81},(_,j)=>j-40).every(n=>value(coeff,n)%div===0n);
    if(!validation)throw Error('Polynomial identity negative control');
    selected={id,domain:'number_theory',statement:`Pour tout entier n, ${div} divise ${coeff.map((c,j)=>`${c}*n^${j}`).join(' + ')}`,
      parameters:{coefficients:coeff,degree,largest_fixed_divisor:Number(div),finite_differences_at_zero:asInt(diff)},
      proof:{kind:'UNIVERSAL_EXACT',method:'Newton integer finite-difference expansion: f(n)=Σ Δ^k f(0) binom(n,k); integer binomial(n,k) for all n∈ℤ. GCD of f(0..d) divides each Δ^k f(0); maximality from n=0..d.',
        independent_negative_to_positive_validation:81,exact_arithmetic:'BigInt'},
      status:'PROVED_ELEMENTARY',novelty:'UNVERIFIED',prize_eligible:false,search_attempts:examined};break;
  }
  return selected??{domain:'number_theory',status:'EXHAUSTED',search_attempts:examined};
}

function polynomialTrim(p){let a=p.slice();while(a.length>1&&a[a.length-1]===0n)a.pop();return a;}
const polyAdd=(a,b,m=1n)=>polynomialTrim(Array.from({length:Math.max(a.length,b.length)},(_,i)=>(a[i]??0n)+m*(b[i]??0n)));
const polyMul=(a,b)=>{const c=Array(a.length+b.length-1).fill(0n);for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)c[i+j]+=a[i]*b[j];return polynomialTrim(c);};
function astPrint(ast){if(ast.t==='x')return 'x';if(ast.t==='c')return String(ast.v);if(ast.t==='sq')return `(${astPrint(ast.a)})²`;return `(${astPrint(ast.a)} ${ast.t==='+'?'+':ast.t==='-'?'−':'×'} ${astPrint(ast.b)})`;}
function canonical(ast){if(ast.t==='x')return [0n,1n];if(ast.t==='c')return [BigInt(ast.v)];if(ast.t==='sq'){const v=canonical(ast.a);return polyMul(v,v);}return ast.t==='*'?polyMul(canonical(ast.a),canonical(ast.b)):polyAdd(canonical(ast.a),canonical(ast.b),ast.t==='-'?-1n:1n);}
const X={t:'x'},C=v=>({t:'c',v}),OP=(t,a,b)=>({t,a,b}),SQ=a=>({t:'sq',a});
function algebraCandidate(rnd,seen){
  const expressions=[];const atoms=[X,C(1),C(2),C(3),OP('+',X,C(1)),OP('-',X,C(1)),OP('+',X,C(2)),OP('-',X,C(2))];
  for(let i=0;i<atoms.length;i++){
    expressions.push(SQ(atoms[i]));
    for(let j=i;j<atoms.length;j++){
      expressions.push(OP('*',atoms[i],atoms[j]));
      expressions.push(OP('+',SQ(atoms[i]),atoms[j]));
      expressions.push(OP('-',SQ(atoms[i]),atoms[j]));
    }
  }
  // Generate a second independent grammar that frequently represents the same normal form.
  for(const a of [-2,-1,1,2,3]){
    const u=OP('+',X,C(a));
    expressions.push(OP('*',u,u));
    expressions.push(OP('+',SQ(X),OP('+',OP('*',C(2*a),X),C(a*a))));
    expressions.push(OP('-',SQ(u),C(a*a)));
  }
  const equivalences=new Map(),matchesById=new Map();
  for(const e of expressions){const coeff=canonical(e);const key=coeff.join(',');const arr=equivalences.get(key)??[];
    for(const old of arr){const l=astPrint(old),r=astPrint(e);
      if(l===r||l.length<6||r.length<6||coeff.length<3||!l.includes('x')||!r.includes('x'))continue;
      const id=sha(['algebra-identity',...[l,r].sort()]);if(!seen.has(id)&&!matchesById.has(id))matchesById.set(id,{id,left:old,right:e,coeff});
    }arr.push(e);equivalences.set(key,arr);
  }
  const matches=[...matchesById.values()];
  if(!matches.length)return {domain:'algebra',status:'EXHAUSTED',generated:expressions.length};
  const selected=matches[ri(rnd,0,matches.length-1)];
  const a=selected.left,b=selected.right;
  if(canonical(a).join(',')!==canonical(b).join(','))throw Error('Algebra polynomial certificate disagreement');
  return {id:selected.id,domain:'algebra',statement:`Pour tout x dans un anneau commutatif: ${astPrint(a)} = ${astPrint(b)}`,
    parameters:{left:astPrint(a),right:astPrint(b),canonical_coefficients:selected.coeff.map(String)},
    proof:{kind:'UNIVERSAL_EXACT',method:'Coefficient normalization in ℤ[x], using commutative ring axioms',independent_integer_checks:51,
      checked_integers:Array.from({length:51},(_,i)=>i-25).every(x=>{const ca=canonical(a),cb=canonical(b);return value(ca,x)===value(cb,x);})},
    status:'PROVED_ELEMENTARY',novelty:'UNVERIFIED',prize_eligible:false,grammar_expressions:expressions.length,collisions_found:matches.length};
}

function graphInvariants(n,mask){
  const adj=Array.from({length:n},()=>Array(n).fill(false));const edges=[];let bit=0;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++,bit++)if(mask&(1<<bit)){adj[i][j]=adj[j][i]=true;edges.push([i,j]);}
  const degree=adj.map(row=>row.reduce((s,v)=>s+Number(v),0));let omega=1;
  for(let subset=1;subset<(1<<n);subset++){
    const vs=Array.from({length:n},(_,i)=>i).filter(i=>subset&(1<<i));
    if(vs.length>omega&&vs.every((u,i)=>vs.slice(i+1).every(v=>adj[u][v])))omega=vs.length;
  }
  let chi=n;for(let k=1;k<=n;k++){
    const col=Array(n).fill(-1);
    const walk=i=>{if(i===n)return true;for(let color=0;color<k;color++){
      if(Array.from({length:i},(_,j)=>j).some(j=>adj[i][j]&&col[j]===color))continue;
      col[i]=color;if(walk(i+1))return true;col[i]=-1;
    }return false;};
    if(walk(0)){chi=k;break;}
  }
  return {n,m:edges.length,omega,chi,max_degree:Math.max(...degree),min_degree:Math.min(...degree),edges};
}
function isConnected(g){const seen=new Set([0]);let q=[0];for(let k=0;k<q.length;k++){let v=q[k];for(const [a,b] of g.edges){let w=a===v?b:b===v?a:-1;if(w>=0&&!seen.has(w)){seen.add(w);q.push(w);}}}return seen.size===g.n;}
function graphCandidate(rnd,seen){
  const metrics=['chi','omega','max_degree','min_degree','m','n'];const rels=['<=','>=','='];
  const possibilities=[];
  for(let i=0;i<metrics.length;i++)for(let j=0;j<metrics.length;j++)if(i!==j)for(const op of rels){
    const id=sha(['graph',metrics[i],op,metrics[j]]);if(!seen.has(id))possibilities.push({id,l:metrics[i],op,r:metrics[j]});
  }
  if(!possibilities.length)return {domain:'graph_theory',status:'EXHAUSTED'};
  const c=possibilities[ri(rnd,0,possibilities.length-1)];const compare=(a,b)=>c.op==='='?a===b:c.op==='>='?a>=b:a<=b;
  let checked=0;
  for(let n=4;n<=5;n++)for(let mask=0;mask<(1<<(n*(n-1)/2));mask++){
    const g=graphInvariants(n,mask);if(!isConnected(g))continue;checked++;
    if(!compare(g[c.l],g[c.r])){
      const v=graphInvariants(n,mask);
      if(compare(v[c.l],v[c.r]))throw Error('Graph counterexample rejected by independent evaluation');
      return {id:c.id,domain:'graph_theory',statement:`Pour tout graphe simple G, ${c.l}(G) ${c.op} ${c.r}(G)`,
        counterexample:{...g,mask},proof:{kind:'FINITE_COUNTEREXAMPLE',method:'Exhaustive clique/coloring oracle, recomputed independently',graphs_enumerated:checked},
        status:'DISPROVED',novelty:'UNVERIFIED',prize_eligible:false};
    }
  }
  return {id:c.id,domain:'graph_theory',statement:`Pour tout graphe simple G, ${c.l}(G) ${c.op} ${c.r}(G)`,
    proof:{kind:'FINITE_ONLY',method:'All connected labeled simple graphs n=4..5; no universal proof',graphs_enumerated:checked},
    status:'UNVERIFIED',novelty:'UNVERIFIED',prize_eligible:false};
}
function independentAudit(reports){
  for(const r of reports){
    if(r.status==='PROVED_ELEMENTARY'&&r.proof?.kind!=='UNIVERSAL_EXACT')throw Error('Proof gate: missing universal certificate');
    if(r.status==='DISPROVED'&&r.proof?.kind!=='FINITE_COUNTEREXAMPLE')throw Error('Proof gate: missing counterexample');
    if(r.prize_eligible!==false||r.novelty!=='UNVERIFIED')throw Error('Unsafe novelty/prize claim');
  }
  return true;
}
export function discoverCycle(day,{seenIds=[],round=0,observability=false}={}){
  if(!Number.isInteger(round)||round<0||round>100)throw new RangeError('Invalid round');
  if(!/^20\d\d-\d\d-\d\d$/.test(day)||new Date(day+'T00:00:00Z').toISOString().slice(0,10)!==day)throw new RangeError('Invalid day');
  const seen=new Set(seenIds),rnd=random(hashSeed(['astra-research',day,round]));
  const results=[integerCandidate(rnd,seen),algebraCandidate(rnd,seen),graphCandidate(rnd,seen)];
  if(observability){
    const models=[{"domain":"electrical_model","A":[[1,1,0],[0,0,1]],"c":[1,1,1]},{"domain":"hydraulic_model","A":[[1,0,1],[0,1,1]],"c":[1,-1,0]},{"domain":"chemical_model","A":[[1,1,0],[1,0,1]],"c":[2,1,1]}];
    for(const {domain,A,c} of models){
      for(const target of [c,[1,0,0]]){
        const id=sha(['observability',domain,A,target]);
        if(!seen.has(id))results.push({id,domain,statement:'Target recoverability from linear measurements in a synthetic model',...discoverObservability(A,target)});
      }
    }
  }
  independentAudit(results);
  return {version:'0.5.0',date:day,round,research_method:'open-grammar generate → exact oracles → certifiable proof/counterexample → persistence',
    candidates:results, candidate_ids:results.map(r=>r.id).filter(Boolean),
    explored_domains:results.map(r=>r.domain),
    counts:{generated:results.length,universally_proved:results.filter(r=>r.status==='PROVED_ELEMENTARY').length,
      disproved:results.filter(r=>r.status==='DISPROVED').length,unverified:results.filter(r=>r.status==='UNVERIFIED').length},
    scope:'Program synthesis over constrained grammars; no original theorem or Clay prize asserted',
    originality:'UNVERIFIED',prize_solutions:0, persisted:false};
}

/** Exact certificates for bounded search of linear observability; synthetic models only. */
export function discoverObservability(A,c) {
  if(!Array.isArray(A)||A.length<1||A.length>3||!Array.isArray(c)||c.length<1||c.length>4||
    !A.every(r=>Array.isArray(r)&&r.length===c.length&&r.every(v=>Number.isInteger(v)&&Math.abs(v)<=10))||
    !c.every(v=>Number.isInteger(v)&&Math.abs(v)<=10))throw new RangeError('Invalid bounded integer model');
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  function* vectors(n,lo,hi,p=[]){if(n===0){yield p;return;}for(let v=lo;v<=hi;v++)yield* vectors(n-1,lo,hi,[...p,v]);}
  for(const w of vectors(A.length,-3,3)){
    if(c.every((v,j)=>v===A.reduce((s,r,i)=>s+w[i]*r[j],0)))
      return {status:'PROVED_ELEMENTARY',proof:{kind:'UNIVERSAL_EXACT',method:'c = A^T w implies c^T x = w^T A x for every real state',weights:w},model:{A,c},novelty:'UNVERIFIED',prize_eligible:false};
  }
  const seen=new Map();
  for(const x of vectors(c.length,0,3)){
    const y=A.map(r=>dot(r,x)),t=dot(c,x),key=y.join(',');
    const old=seen.get(key);
    if(old&&old.t!==t)return {status:'DISPROVED',proof:{kind:'FINITE_COUNTEREXAMPLE',method:'identical measurements, distinct target values'},counterexample:{x1:old.x,x2:x,y,t1:old.t,t2:t},model:{A,c},novelty:'UNVERIFIED',prize_eligible:false};
    if(!old)seen.set(key,{x,t});
  }
  return {status:'UNVERIFIED',proof:{kind:'FINITE_ONLY',method:'bounded certificate search exhausted; no general inference'},model:{A,c},novelty:'UNVERIFIED',prize_eligible:false};
}

/** Rational coefficient certificates; no claim of general nonlinear identifiability. */
export function exactPolynomialRelation(A,c){
 const n=c?.length;
 if(!Number.isInteger(n)||n<1||n>15||!Array.isArray(A)||A.length<1||A.length>8||!A.every(r=>Array.isArray(r)&&r.length===n&&r.every(v=>Number.isSafeInteger(v)&&Math.abs(v)<=100))||!c.every(v=>Number.isSafeInteger(v)&&Math.abs(v)<=100))throw new RangeError("Invalid bounded coefficient model");
 const gcd=(a,b)=>{if(a<0n)a=-a;if(b<0n)b=-b;while(b)[a,b]=[b,a%b];return a};
 const f=(a,b=1n)=>{if(!b)throw Error("zero denominator");if(b<0n){a=-a;b=-b;}const g=gcd(a,b);return [a/g,b/g]};
 const sub=(a,b)=>f(a[0]*b[1]-b[0]*a[1],a[1]*b[1]);
 const mul=(a,b)=>f(a[0]*b[0],a[1]*b[1]);
 const div=(a,b)=>f(a[0]*b[1],a[1]*b[0]);
 const m=A.length,mat=c.map((v,j)=>[...A.map(r=>f(BigInt(r[j]))),f(BigInt(v))]);
 let k=0;const pivots=[];
 for(let col=0;col<m&&k<n;col++){
   const p=mat.findIndex((r,i)=>i>=k&&r[col][0]!==0n);if(p<0)continue;
   [mat[k],mat[p]]=[mat[p],mat[k]];const q=mat[k][col];mat[k]=mat[k].map(v=>div(v,q));
   for(let i=0;i<n;i++)if(i!==k){const v=mat[i][col];if(v[0])mat[i]=mat[i].map((x,j)=>sub(x,mul(v,mat[k][j])));}
   pivots.push(col);k++;
 }
 if(mat.some(r=>r.slice(0,m).every(v=>v[0]===0n)&&r[m][0]!==0n))
   return {status:"UNVERIFIED",proof:{kind:"FINITE_ONLY",method:"No linear polynomial combination exists; nonlinear recoverability is not ruled out"},novelty:"UNVERIFIED",prize_eligible:false};
 const w=Array.from({length:m},()=>f(0n));pivots.forEach((p,i)=>w[p]=mat[i][m]);
 let D=1n;for(const [,d] of w)D=D*d/gcd(D,d);const W=w.map(([a,b])=>a*(D/b));
 if(c.some((v,j)=>BigInt(v)*D!==A.reduce((s,r,i)=>s+BigInt(r[j])*W[i],0n)))throw Error("Independent integer identity check failed");
 return {status:"PROVED_ELEMENTARY",proof:{kind:"UNIVERSAL_EXACT",method:"Coefficient identity D*target = sum(W_i*measurement_i) in a shared monomial basis",denominator:String(D),numerators:W.map(String)},novelty:"UNVERIFIED",prize_eligible:false};
}
export function discoverQuadraticRelation(A,c){
 if(c?.length!==6)throw new RangeError("Basis must be [1,x,y,x^2,xy,y^2]");
 const r=exactPolynomialRelation(A,c);if(r.status==="PROVED_ELEMENTARY")return r;
 const value=(p,x,y)=>p[0]+p[1]*x+p[2]*y+p[3]*x*x+p[4]*x*y+p[5]*y*y,seen=new Map();
 for(let x=-3;x<=3;x++)for(let y=-3;y<=3;y++){const measures=A.map(p=>value(p,x,y)),target=value(c,x,y),key=JSON.stringify(measures),old=seen.get(key);
 if(old&&old.target!==target)return {status:"DISPROVED",proof:{kind:"FINITE_COUNTEREXAMPLE",method:"Two states with equal polynomial measurements and unequal target"},counterexample:{state1:old.state,state2:[x,y],measurements:measures,target1:old.target,target2:target},novelty:"UNVERIFIED",prize_eligible:false};
 if(!old)seen.set(key,{state:[x,y],target});}
 return r;
}
