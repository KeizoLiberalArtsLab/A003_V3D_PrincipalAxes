import assert from 'node:assert/strict';import{analyze,eigenSymmetric}from'../web-app/core.js';
assert.deepEqual(eigenSymmetric([3,0,0,0,1,0,0,0,2]).j,[1,2,3]);
const matrices=[[2,0,0,0,3,0,0,0,4],[2,.2,.1,.2,3,.3,.1,.3,4],[-999999,0,0,0,3,0,0,0,4],[2,.2,0,.1,3,0,0,0,4],[1,0,0,0,2,0,0,0,8],[2,0,0,0,2,0,0,0,3]];
const r=analyze({tensor:Float64Array.from(matrices.flat()),cog:new Float64Array(18),frames:Float64Array.from([1,2,3,4,5,6]),time:Float64Array.from([0,.01,.02,.03,.04,.05])});assert.deepEqual(Array.from(r.quality.StatusCode),[1,1,2,3,4,1]);assert.equal(r.quality.NearDegenerate[5],1);assert.ok(Number.isNaN(r.quality.StepAngle1_deg[5]));assert.equal(r.quality.COGValid[2],1);assert.ok(Number.isNaN(r.endpoints[2*21+3]));assert.equal(r.endpoints[2*21],0);assert.ok(r.quality.RelativeReconstructionError[1]<1e-10);assert.throws(()=>analyze({tensor:new Float64Array(9),cog:new Float64Array(3),frames:new Float64Array([2]),time:new Float64Array([0])}));
console.log('Symmetric eigen decomposition, missing data, physical validity, degeneracy and restart checks passed.');

const {computePrecession}=await import('../web-app/core.js');
const packed=(x,y,z,res=0)=>new Float32Array([x,y,z,res,0]);
for(const [v,want] of [[[1,0,0],0],[[0,1,0],90],[[-1,0,0],180]]){const r=computePrecession(packed(...v),packed(0,0,0),packed(1,0,0));assert.ok(Math.abs(r.values[0]-want)<1e-10);assert.equal(r.valid[0],1);}
assert.equal(computePrecession(packed(0,0,0),packed(0,0,0),packed(1,0,0)).valid[0],0);
assert.equal(computePrecession(packed(0,1,0,-1),packed(0,0,0),packed(1,0,0)).values[0],90);
assert.equal(computePrecession(packed(0,1,0,-1),packed(0,0,0),packed(1,0,0)).valid[0],0);
assert.throws(()=>computePrecession(new Float32Array(1),packed(0,0,0),packed(1,0,0)));
console.log('Precession known angles, missing targets and zero vectors passed.');
