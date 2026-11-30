import * as h5 from './vendor/hdf5_hl.js';
import {analyze,VERSION,MATLAB_VERSION,qualityNames} from './core.js';
export const ready=h5.ready;
const scalar=v=>ArrayBuffer.isView(v)||Array.isArray(v)?v[0]:v;
const attr=(d,n)=>{if(!Object.hasOwn(d.attrs,n))throw Error(`必要な属性がありません：${n} (${d.path})`);return scalar(d.get_attribute(n));};
const text=(d,n)=>String(attr(d,n));
const get=(f,p)=>f.get(p);
function group(f,path){let g=f;for(const name of path.split('/').filter(Boolean))g=g.get(name)||g.create_group(name);return g;}
function setAttr(obj,name,value,dtype){if(Object.hasOwn(obj.attrs,name))obj.delete_attribute(name);obj.create_attribute(name,value,dtype?[1]:[],dtype);}
function array(f,path,data,shape,dtype='<d'){
 const parent=path.slice(0,path.lastIndexOf('/')),name=path.slice(path.lastIndexOf('/')+1),g=group(f,parent);let d=g.get(name);
 if(d){if(d.shape.join(',')!==shape.join(',')||d.dtype!==dtype)throw Error(`既存の生成信号の形式が一致しません：${name}。生成前のHDF5を選んでください。`);d.write_slice(shape.map(n=>[0,n]),data);for(const k of Object.keys(d.attrs))d.delete_attribute(k);}
 else d=g.create_dataset({name,data,shape,dtype});
 const out=d.value;if(out.length!==data.length||!data.every((v,i)=>v===out[i]||(Number.isNaN(v)&&Number.isNaN(out[i]))))throw Error(`書き戻し確認に失敗：${name}`);return d;
}
function signal(f,path,rows,owner,rate,start,type,n,folder){const data=Float32Array.from(rows),d=array(f,path,data,[data.length],'<f');for(const[name,value,dtype]of [['Owner',owner],['Folder',folder],['Signal_Type',type,'<h'],['Num_Elements',n,'<i'],['Step_Size',type===1?5:n,'<i'],['Data_Rate',rate,'<d'],['Point_Rate',rate,'<d'],['Start_Time',start,'<d'],['Processed',+(type===10),'|b'],['StringData',0,'|b']])setAttr(d,name,value,dtype);return d;}
function readSignal(f,path,n){const d=get(f,path);if(!d)throw Error(`信号がありません：${path}`);if(Number(attr(d,'Num_Elements'))!==n||Number(attr(d,'Step_Size'))!==n)throw Error(`未対応の信号レイアウト：${path}`);if(Number(attr(d,'Normalization'))!==0)throw Error('正規化された入力は未対応です。');const a=Float64Array.from(d.value);if(a.length%n)throw Error('信号の長さが不正です。');return a;}
function validateMeta(f,paths){for(const field of ['Data_Rate','Point_Rate','Start_Time']){const value=Number(attr(get(f,paths[0]),field));for(const p of paths)if(Number(attr(get(f,p),field))!==value)throw Error(`信号の${field}が一致しません。`);}}
export function listTrials(f){const root=get(f,'/MOVEMENT_FILES');if(!root)throw Error('Visual3DのMOVEMENT_FILESがありません。');return root.keys().map(name=>{const base='/MOVEMENT_FILES/'+name,b=base+'/DATA_TREE/LINK_MODEL_BASED/ORIGINAL/';return{name:name.split(/[\\/]/).at(-1),path:base,eligible:!!(get(f,b+'Inertia_Tensor')&&get(f,b+'COG'))};});}
function prepare(f,t){const tree=t.path+'/DATA_TREE',b=tree+'/LINK_MODEL_BASED/ORIGINAL/',paths=[b+'Inertia_Tensor',b+'COG',tree+'/FRAME_NUMBERS/ORIGINAL/FRAMES',tree+'/FRAME_NUMBERS/ORIGINAL/TIME'],tensor=readSignal(f,paths[0],9),cog=readSignal(f,paths[1],3),frames=Float64Array.from(get(f,paths[2]).value),time=Float64Array.from(get(f,paths[3]).value),td=get(f,paths[0]),cd=get(f,paths[1]),owner=text(td,'Owner');
 if(text(cd,'Owner')!==owner||t.path!=='/MOVEMENT_FILES/'+owner)throw Error('信号のOwnerが試行と一致しません。');
 const rate=Number(attr(td,'Data_Rate')),start=Number(attr(td,'Start_Time')),cogCoord=text(cd,'Res_Coord_System'),tensorCoord=text(td,'Res_Coord_System'),warnings=[];let momentum,angularCog,angularCogPath,momentumCoord;
 const md=get(f,b+'Model_Angular_Momentum');if(md){if(text(md,'Owner')!==owner)throw Error('角運動量のOwnerが不一致です。');paths.push(md.path);momentumCoord=text(md,'Res_Coord_System').trim();angularCogPath=momentumCoord.toLowerCase()===cogCoord.trim().toLowerCase()?cd.path:b+'COG_Lab';const ac=get(f,angularCogPath);if(momentumCoord&&ac&&text(ac,'Res_Coord_System').trim().toLowerCase()===momentumCoord.toLowerCase()){if(text(ac,'Owner')!==owner)throw Error('角運動量用COGのOwnerが不一致です。');validateMeta(f,[td.path,cd.path,ac.path]);momentum=readSignal(f,md.path,3);angularCog=ac.path===cd.path?cog:readSignal(f,ac.path,3);}else warnings.push('角運動量と同じ座標系のCOGがないため、ANGMとCOGターゲットを省略します。');}
 validateMeta(f,paths);if(!(rate>0)||time.some((v,i)=>!Number.isFinite(v)||Math.abs(v-(start+(frames[i]-1)/rate))>=1e-5))throw Error('TIMEとサンプリング周波数が不一致です。');
 const tg=get(f,tree+'/TARGET/ORIGINAL');const prototype=tg?.keys().map(k=>tg.get(k)).find(d=>d instanceof h5.Dataset);if(!prototype||Number(attr(prototype,'Step_Size'))!==5||Number(attr(prototype,'Num_Elements'))!==3)throw Error('元TARGETのレイアウト（5値/点）を確認できません。');
 return{tensor,cog,frames,time,momentum,angularCog,tree,owner,rate,start,cogCoord,tensorCoord,angularCogPath,momentumCoord,warnings,tensorPath:td.path,cogPath:cd.path};}
const transpose=(a,N,C)=>Float64Array.from({length:N*C},(_,i)=>a[(i%N)*C+Math.floor(i/N)]);
function saveTrial(f,p,r,archive,version,sourceName){
 const names=['PA_COG','PA1_P','PA1_M','PA2_P','PA2_M','PA3_P','PA3_M'];
 function target(name,values,mask){const packed=new Float32Array(r.N*5);for(let k=0;k<r.N;k++){if(mask[k])packed.set(values.subarray(k*3,k*3+3),k*5);else packed[k*5+3]=-1;}const d=signal(f,p.tree+'/TARGET/ORIGINAL/'+name,packed,p.owner,p.rate,p.start,1,3,'');setAttr(d,'Step_Size',5,'<i');}
 for(let j=0;j<7;j++){const xyz=Float64Array.from({length:r.N*3},(_,i)=>r.endpoints[Math.floor(i/3)*21+j*3+i%3]);target(names[j],xyz,r.quality[j===0?'COGValid':'DisplayValid']);}
 if(r.angular){target('ANGM',r.angular.points,r.angular.valid);target('COG',r.angular.cog,r.angular.cogValid);}
 const moments=Float32Array.from(r.J,x=>Number.isFinite(x)?x:-999999),d=signal(f,p.tree+'/DERIVED/INERTIA_PRINCIPAL/PrincipalMoments',moments,p.owner,p.rate,p.start,10,3,'INERTIA_PRINCIPAL');setAttr(d,'Step_Size',3,'<i');
 array(f,archive+'/Frames',p.frames,[1,r.N]);array(f,archive+'/Time',p.time,[1,r.N]);array(f,archive+'/COG',transpose(r.C,r.N,3),[3,r.N]);array(f,archive+'/PrincipalMoments',transpose(r.J,r.N,3),[3,r.N]);array(f,archive+'/Endpoints',transpose(r.endpoints,r.N,21),[21,r.N]);
 const axes=Float64Array.from(r.axes,(_,i)=>r.axes[Math.floor(i/9)*9+(i%3)*3+Math.floor((i%9)/3)]);array(f,archive+'/PrincipalAxes',axes,[r.N,3,3]);
 for(const key of qualityNames)array(f,archive+'/Quality/'+key,r.quality[key],[1,r.N]);setAttr(get(f,archive+'/Quality/StatusCode'),'Legend','0=not_processed;1=ok;2=missing_input;3=asymmetric_input;4=invalid_inertia');
 const g=get(f,archive);for(const[k,v,dtype]of [['ProgramVersion',MATLAB_VERSION],['WebProgramVersion',VERSION],['SaveVersion',version,'<i'],['SavedAtUTC',new Date().toISOString().replace(/\.\d+Z$/,'Z')],['SourceFile',sourceName],['Owner',p.owner],['TensorPath',p.tensorPath],['COGPath',p.cogPath],['COGCoordinates',p.cogCoord],['TensorCoordinatesRecorded',`value="${p.tensorCoord}"`],['UnitsBasis','Visual3D MKS; unnormalized input assumed. COG=m; inertia=kg*m^2'],['AxisHalfLength_m',.5,'<d'],['GapThreshold',.01,'<d'],['AngleThreshold_deg',30,'<d'],['AxesLayout','MATLAB 3x3xN; columns v1,v2,v3 correspond to ascending J1,J2,J3'],['EndpointsLayout','MATLAB Nx21: COG,PA1_P,PA1_M,PA2_P,PA2_M,PA3_P,PA3_M; XYZ each'],['Compatibility','Native signal layout matched; Visual3D import requires manual validation']])setAttr(g,k,v,dtype);
 if(r.angular){setAttr(g,'AngularCOGPath',p.angularCogPath);setAttr(g,'AngularMomentumPeakMagnitude',r.angular.peak,'<d');}
 for(const[path,before]of [[p.tensorPath,p.tensor],[p.cogPath,p.cog]]){const after=get(f,path).value;if(after.length!==before.length||!before.every((v,i)=>v===after[i]||(Number.isNaN(v)&&Number.isNaN(after[i]))))throw Error('元の入力信号が変更されました。');}
}
export async function openBytes(bytes){await ready;h5.FS.writeFile('/input.h5',new Uint8Array(bytes));return new h5.File('/input.h5','r');}
export function closeInput(f){if(f)f.close();if(h5.FS.analyzePath('/input.h5').exists)h5.FS.unlink('/input.h5');}
export async function processBytes(bytes,names,sourceName='input.h5',progress=()=>{}){
 await ready;h5.FS.writeFile('/work.h5',new Uint8Array(bytes));let f;
 try{f=new h5.File('/work.h5','a');const all=listTrials(f);if(!names.length||new Set(names).size!==names.length)throw Error('解析する試行を選んでください。');const selected=names.map(n=>{const t=all.find(t=>t.path===n);if(!t?.eligible)throw Error('選択試行に必要な信号がありません。');return t;});let version=1;const existing=get(f,'/PRINCIPAL_INERTIA_ANALYSIS');if(existing)for(const n of existing.keys()){const m=/^v(\d+)$/.exec(n);if(m)version=Math.max(version,+m[1]+1);}const root='/PRINCIPAL_INERTIA_ANALYSIS/v'+String(version).padStart(3,'0'),results=[];
  for(let i=0;i<selected.length;i++){progress(i,selected.length);const t=selected[i],p=prepare(f,t),r=analyze(p),archive=root+'/Trials/trial_'+String(i+1).padStart(3,'0');saveTrial(f,p,r,archive,version,sourceName);results.push({name:t.name,counts:r.counts,warnings:p.warnings,cogCoord:p.cogCoord,tensorCoord:p.tensorCoord,momentumCoord:r.angular?p.momentumCoord:null,time:Array.from(p.time),J:Array.from(r.J),quality:Object.fromEntries(['Valid','NearDegenerate','LargeAxisStep'].map(k=>[k,Array.from(r.quality[k])]))});await new Promise(resolve=>setTimeout(resolve,0));}
  const batch=get(f,root);for(const[k,v,dtype]of [['ProgramVersion',MATLAB_VERSION],['WebProgramVersion',VERSION],['SaveVersion',version,'<i'],['SelectedTrials',selected.map(t=>t.path).join('\n')],['SkippedMissingSignals',all.filter(t=>!t.eligible).map(t=>t.path).join('\n')],['TrialCount',selected.length,'<i'],['SourceFile',sourceName]])setAttr(batch,k,v,dtype);f.flush();f.close();f=null;const output=h5.FS.readFile('/work.h5');const stem=sourceName.replace(/\.(h5|hdf5)$/i,'').replace(/_principal_axes_v\d+$/,'');return{bytes:output,filename:stem+'_principal_axes_v'+String(version).padStart(3,'0')+'.h5',results,version};
 }finally{if(f)f.close();if(h5.FS.analyzePath('/work.h5').exists)h5.FS.unlink('/work.h5');}
}
