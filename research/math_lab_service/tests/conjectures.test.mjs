import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverCycle,discoverObservability,discoverQuadraticRelation} from '../src/conjecture-engine.mjs';
test('synthesizes exact research in number theory, algebra, graphs',()=>{
 const r=discoverCycle('2026-11-23');assert.deepEqual(r.explored_domains,['number_theory','algebra','graph_theory']);
 assert.equal(r.counts.generated,3);assert.ok(r.candidates.some(x=>x.status==='PROVED_ELEMENTARY'));
 assert.equal(r.prize_solutions,0);assert.equal(r.originality,'UNVERIFIED');
});
test('two dates synthesize different conjectures',()=>{
 const a=discoverCycle('2026-11-23'),b=discoverCycle('2026-11-24');
 assert.notDeepEqual(a.candidate_ids,b.candidate_ids);
});
test('seen hypotheses are not silently reintroduced on same day',()=>{
 const a=discoverCycle('2026-11-23'),b=discoverCycle('2026-11-23',{seenIds:a.candidate_ids});
 assert.ok(b.candidate_ids.every(id=>!a.candidate_ids.includes(id)));
});
test('deterministic and self-audited',()=>{
 assert.deepEqual(discoverCycle('2026-11-23'),discoverCycle('2026-11-23'));
});
test('reject malformed date',()=>{
 for(const v of ['2026-02-30','2026-00-02','2025-13-07'])assert.throws(()=>discoverCycle(v));
});
test('exact polynomial certificate and finite-only graph gate',()=>{
 for(let d=23;d<29;d++){
  const r=discoverCycle(`2026-11-${d}`);
  for(const c of r.candidates){
   if(c.status==='PROVED_ELEMENTARY')assert.equal(c.proof.kind,'UNIVERSAL_EXACT');
   if(c.domain==='graph_theory')assert.ok(['FINITE_COUNTEREXAMPLE','FINITE_ONLY'].includes(c.proof.kind));
  }
 }
});

test('observability certificates agree with an independent exact rank oracle on 512 binary cases',()=>{
 function rank(rows){
  const a=rows.map(r=>r.map(BigInt));let k=0;
  for(let j=0;j<a[0].length&&k<a.length;j++){
   const p=a.findIndex((r,i)=>i>=k&&r[j]!==0n);if(p<0)continue;
   [a[k],a[p]]=[a[p],a[k]];
   for(let i=k+1;i<a.length;i++){const u=a[i][j],v=a[k][j];a[i]=a[i].map((x,l)=>v*x-u*a[k][l]);}k++;
  }return k;
 }
 const counts={PROVED_ELEMENTARY:0,DISPROVED:0,UNVERIFIED:0};
 for(let m=0;m<64;m++)for(let n=0;n<8;n++){
  const A=[0,1].map(i=>[0,1,2].map(j=>(m>>(i*3+j))&1)),c=[0,1,2].map(j=>(n>>j)&1);
  const r=discoverObservability(A,c),expected=rank(A)===rank([...A,c]);
  counts[r.status]++;
  assert.equal(r.status,expected?'PROVED_ELEMENTARY':'DISPROVED');
  if(expected){const w=r.proof.weights;assert.deepEqual(c,A[0].map((v,j)=>w[0]*v+w[1]*A[1][j]));}
  else {const {x1,x2}=r.counterexample,d=x1.map((v,i)=>v-x2[i]);const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);assert.ok(A.every(row=>dot(row,d)===0));assert.notEqual(dot(c,d),0);}
 }
 assert.deepEqual(counts,{PROVED_ELEMENTARY:205,DISPROVED:307,UNVERIFIED:0});
});
test('bounded search does not certify unresolved cases; invalid inputs rejected',()=>{
 assert.equal(discoverObservability([[5]],[1]).status,'UNVERIFIED');
 for(const [A,c] of [[[],[1]],[[[1,2]],[1]],[[[1.2]],[1]],[[[1]],[11]]])assert.throws(()=>discoverObservability(A,c),RangeError);
});
test('opt-in cycle preserves default results and respects deduplication',()=>{
 const day='2026-12-02',a=discoverCycle(day),b=discoverCycle(day,{observability:true});
 assert.deepEqual(b.candidates.slice(0,3),a.candidates);
 assert.equal(b.candidates.length,9);
 assert.equal(b.candidates.slice(3).filter(c=>c.status==='PROVED_ELEMENTARY').length,3);
 assert.equal(b.candidates.slice(3).filter(c=>c.status==='DISPROVED').length,3);
 const c=discoverCycle(day,{observability:true,seenIds:b.candidate_ids});
 assert.ok(c.candidate_ids.every(id=>!b.candidate_ids.includes(id)));
});

test('quadratic coefficient solver finds rational identities and respects ambiguity',()=>{
 const half=discoverQuadraticRelation([[0,0,0,2,0,0]],[0,0,0,1,0,0]);
 assert.equal(half.status,'PROVED_ELEMENTARY');
 assert.equal(half.proof.denominator,'2');assert.deepEqual(half.proof.numerators,['1']);
 const cross=discoverQuadraticRelation([[0,0,0,1,2,1],[0,0,0,1,-2,1]],[0,0,0,0,1,0]);
 assert.equal(cross.status,'PROVED_ELEMENTARY');
 assert.equal(cross.proof.denominator,'4');assert.deepEqual(cross.proof.numerators,['1','-1']);
 const sign=discoverQuadraticRelation([[0,0,0,1,0,0]],[0,1,0,0,0,0]);
 assert.equal(sign.status,'DISPROVED');
 assert.notEqual(sign.counterexample.target1,sign.counterexample.target2);
 assert.equal(discoverQuadraticRelation([[0,1,0,0,0,0]],[0,0,0,1,0,0]).status,'UNVERIFIED');
});
test('200 generated polynomial identities independently verified at 25 states each',()=>{
 let state=12345;const rnd=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%7-3;};
 for(let i=0;i<200;i++){
  const A=Array.from({length:3},()=>Array.from({length:6},rnd)),w=[rnd(),rnd(),rnd()],c=A[0].map((_,j)=>A.reduce((s,a,k)=>s+a[j]*w[k],0));
  const r=discoverQuadraticRelation(A,c);assert.equal(r.status,'PROVED_ELEMENTARY');
  const {denominator:D,numerators:W}=r.proof;
  for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++){
   const b=[1,x,y,x*x,x*y,y*y];const evalP=p=>p.reduce((s,v,j)=>s+BigInt(v)*BigInt(b[j]),0n);
   assert.equal(BigInt(D)*evalP(c),A.reduce((s,p,j)=>s+BigInt(W[j])*evalP(p),0n));
  }
 }
});
