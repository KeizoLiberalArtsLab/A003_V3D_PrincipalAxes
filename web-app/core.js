export const VERSION='1.1.2', MATLAB_VERSION='1.2.2';
export const qualityNames=['Valid','StatusCode','InputAsymmetry','RelativeReconstructionError','OrthogonalityError','AxesDeterminant','RelativeGap12','RelativeGap23','NearDegenerate','StepAngle1_deg','StepAngle2_deg','StepAngle3_deg','LargeAxisStep','COGValid','DisplayValid'];
const fail=m=>{throw Error(m);};
export const validVector=v=>v.every(x=>Number.isFinite(x)&&x!==-999999&&x!==-99999);
export const det=v=>v[0]*(v[4]*v[8]-v[5]*v[7])-v[1]*(v[3]*v[8]-v[5]*v[6])+v[2]*(v[3]*v[7]-v[4]*v[6]);
export function eigenSymmetric(input){
 const a=input.slice(),v=[1,0,0,0,1,0,0,0,1],scale=Math.hypot(...a);
 for(let k=0;k<80;k++){let p=0,q=1;for(const [i,j]of [[0,2],[1,2]])if(Math.abs(a[i*3+j])>Math.abs(a[p*3+q])){p=i;q=j;}
  if(Math.abs(a[p*3+q])<=Number.EPSILON*scale*.25)break;
  const app=a[p*3+p],aqq=a[q*3+q],apq=a[p*3+q],tau=(aqq-app)/(2*apq),t=(tau>=0?1:-1)/(Math.abs(tau)+Math.hypot(1,tau)),c=1/Math.hypot(1,t),s=t*c;
  for(let i=0;i<3;i++)if(i!==p&&i!==q){const x=a[i*3+p],y=a[i*3+q];a[i*3+p]=a[p*3+i]=c*x-s*y;a[i*3+q]=a[q*3+i]=s*x+c*y;}
  a[p*3+p]=app-t*apq;a[q*3+q]=aqq+t*apq;a[p*3+q]=a[q*3+p]=0;
  for(let i=0;i<3;i++){const x=v[i*3+p],y=v[i*3+q];v[i*3+p]=c*x-s*y;v[i*3+q]=s*x+c*y;}
 }
 const order=[0,1,2].sort((i,j)=>a[i*3+i]-a[j*3+j]);return{j:order.map(i=>a[i*3+i]),v:v.map((_,i)=>v[Math.floor(i/3)*3+order[i%3]])};
}
export function analyze({tensor,cog,frames,time,momentum,angularCog},axisHalfLength=.5){
 const N=frames.length;if(!N||tensor.length!==9*N||cog.length!==3*N||time.length!==N)fail('信号のフレーム数が一致しません。');
 const J=new Float64Array(N*3).fill(NaN),axes=new Float64Array(N*9).fill(NaN),C=new Float64Array(cog),endpoints=new Float64Array(N*21).fill(NaN),quality=Object.fromEntries(qualityNames.map(n=>[n,new Float64Array(N).fill(['Valid','StatusCode','NearDegenerate','LargeAxisStep','COGValid','DisplayValid'].includes(n)?0:NaN)]));
 let previous=null;
 for(let k=0;k<N;k++){
  if(frames[k]!==k+1||!Number.isFinite(time[k])||(k&&time[k]<=time[k-1]))fail('Frameは1から連続、TIMEは有限で単調増加である必要があります。');
  const cv=validVector(Array.from(C.subarray(k*3,k*3+3)));quality.COGValid[k]=+cv;if(!cv)C.fill(NaN,k*3,k*3+3);
  const raw=Array.from(tensor.subarray(k*9,k*9+9));if(!validVector(raw)){quality.StatusCode[k]=2;previous=null;continue;}
  const asym=Math.max(...raw.map((x,i)=>Math.abs(x-raw[(i%3)*3+Math.floor(i/3)])));quality.InputAsymmetry[k]=asym;
  if(asym>1e-5){quality.StatusCode[k]=3;previous=null;continue;}
  const I=raw.map((x,i)=>(x+raw[(i%3)*3+Math.floor(i/3)])/2),{j,v}=eigenSymmetric(I);
  if(j.some(x=>x<=0)||j[2]>j[0]+j[1]+1e-5){quality.StatusCode[k]=4;previous=null;continue;}
  for(let c=0;c<3;c++){let sign=1;if(!previous){let q=0;for(let r=1;r<3;r++)if(Math.abs(v[r*3+c])>Math.abs(v[q*3+c]))q=r;sign=v[q*3+c]<0?-1:1;}else{const dot=[0,1,2].reduce((sum,r)=>sum+previous[r*3+c]*v[r*3+c],0);sign=dot<0?-1:1;}for(let r=0;r<3;r++)v[r*3+c]*=sign;}
  if(!previous&&det(v)<0)for(let r=0;r<3;r++)v[r*3+2]*=-1;
  if(previous){for(let c=0;c<3;c++){const dot=[0,1,2].reduce((sum,r)=>sum+previous[r*3+c]*v[r*3+c],0);quality[`StepAngle${c+1}_deg`][k]=Math.acos(Math.max(-1,Math.min(1,dot)))*180/Math.PI;}quality.LargeAxisStep[k]=+[1,2,3].some(c=>quality[`StepAngle${c}_deg`][k]>30);}
  const error=I.map((x,i)=>x-[0,1,2].reduce((sum,c)=>sum+v[Math.floor(i/3)*3+c]*j[c]*v[(i%3)*3+c],0)),orth=v.map((_,i)=>[0,1,2].reduce((sum,r)=>sum+v[r*3+Math.floor(i/3)]*v[r*3+i%3],0)-(Math.floor(i/3)===i%3?1:0));
  quality.RelativeReconstructionError[k]=Math.hypot(...error)/Math.max(Math.hypot(...I),Number.EPSILON);quality.OrthogonalityError[k]=Math.hypot(...orth);
  if(!Number.isFinite(quality.RelativeReconstructionError[k])||!Number.isFinite(quality.OrthogonalityError[k])||quality.RelativeReconstructionError[k]>=1e-10||quality.OrthogonalityError[k]>=1e-10)fail(`固有値分解の検証に失敗：Frame ${k+1}`);
  quality.AxesDeterminant[k]=det(v);quality.RelativeGap12[k]=(j[1]-j[0])/j[2];quality.RelativeGap23[k]=(j[2]-j[1])/j[2];quality.NearDegenerate[k]=+(Math.min(quality.RelativeGap12[k],quality.RelativeGap23[k])<.01);quality.Valid[k]=1;quality.StatusCode[k]=1;quality.DisplayValid[k]=+cv;J.set(j,k*3);axes.set(v,k*9);previous=v;
 }
 for(let k=0;k<N;k++){endpoints.set(C.subarray(k*3,k*3+3),k*21);if(quality.DisplayValid[k])for(let c=0;c<3;c++)for(let side=0;side<2;side++)for(let r=0;r<3;r++)endpoints[k*21+3+(c*2+side)*3+r]=C[k*3+r]+(side?-1:1)*axisHalfLength*axes[k*9+r*3+c];}
 let angular=null;
 if(momentum){const ac=angularCog||cog;if(momentum.length!==N*3||ac.length!==N*3)fail('角運動量・COGのフレーム数が不一致です。');const valid=new Uint8Array(N),cogValid=new Uint8Array(N),points=new Float64Array(N*3);let peak=0;for(let k=0;k<N;k++){const L=Array.from(momentum.subarray(k*3,k*3+3));if(validVector(L))peak=Math.max(peak,Math.hypot(...L));}for(let k=0;k<N;k++){const L=Array.from(momentum.subarray(k*3,k*3+3)),C=Array.from(ac.subarray(k*3,k*3+3));cogValid[k]=+validVector(C);for(let r=0;r<3;r++)points[k*3+r]=C[r]+(peak>0?L[r]/peak:0);valid[k]=+(cogValid[k]&&validVector(L)&&Array.from(points.subarray(k*3,k*3+3)).every(x=>Number.isFinite(Math.fround(x))));}angular={points,cog:new Float64Array(ac),valid,cogValid,peak};}
 const count=n=>quality[n].reduce((a,b)=>a+b,0);return{N,J,axes,C,endpoints,quality,angular,counts:[N,count('Valid'),count('DisplayValid'),count('NearDegenerate'),count('LargeAxisStep')]};
}

// Visual3D Compute_Planar_Angle: ANGM + COG + PA1_P, PROJECTION_PLANE=3D.
// Work from the float32 XYZ actually stored in TARGET, including zero XYZ for
// invalid targets. Keep a separate validity mask so those rows are not plotted
// as measured angles. Degenerate vectors produce native-compatible zero.
export function computePrecession(angm,cog,pa1){
 if(angm.length!==cog.length||angm.length!==pa1.length||angm.length%5)throw Error('歳差角のターゲット長が不一致です。');
 const N=angm.length/5,values=new Float64Array(N),valid=new Uint8Array(N);
 for(let i=0;i<N;i++){const k=i*5,a=[0,1,2].map(j=>angm[k+j]-cog[k+j]),b=[0,1,2].map(j=>pa1[k+j]-cog[k+j]),na=Math.sqrt(a.reduce((s,x)=>s+x*x,0)),nb=Math.sqrt(b.reduce((s,x)=>s+x*x,0)),den=na*nb;
  if(den>0&&Number.isFinite(den)){const dot=a.reduce((s,x,j)=>s+x*b[j],0);values[i]=Math.acos(Math.max(-1,Math.min(1,dot/den)))*180/Math.PI;valid[i]=+(angm[k+3]>=0&&cog[k+3]>=0&&pa1[k+3]>=0&&Number.isFinite(values[i]));}
 }
 return{values,valid};
}
