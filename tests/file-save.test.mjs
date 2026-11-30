import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,readdir,open,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {nextOutputName,saveVersioned} from '../web-app/file-save.js';
assert.equal(nextOutputName('Jump.h5',[]),'Jump_principal_axes_v001.h5');
assert.equal(nextOutputName('Jump.h5',['Jump_principal_axes_v001.h5','Jump_principal_axes_v009.hdf5','Other_v999.h5']),'Jump_principal_axes_v010.h5');
assert.equal(nextOutputName('Jump_principal_axes_v002.h5',['Jump_principal_axes_v015.h5']),'Jump_principal_axes_v016.h5');
assert.equal(nextOutputName('Jump_v005.hdf5',[]),'Jump_v006.h5');
assert.equal(nextOutputName('Jump.h5',['Jump_principal_axes_v999.h5']),'Jump_principal_axes_v1000.h5');
assert.equal(nextOutputName('Jump.h5',['JUMP_principal_axes_v0007.H5']),'Jump_principal_axes_v0008.h5');
assert.equal(nextOutputName('Jump_principal_axes_web.h5',[]),'Jump_principal_axes_v001.h5');
// Exercise the same saving algorithm on a real temporary directory through a Node adapter.
const dir=await mkdtemp(join(tmpdir(),'a003-save-'));
function fileHandle(name){return {getFile:async()=>new File([await readFile(join(dir,name))],name),createWritable:async()=>{const h=await open(join(dir,name),'w');return {write:data=>h.writeFile(data),close:()=>h.close(),abort:()=>h.close()};}};}
const directory={async *keys(){yield* await readdir(dir);},async getFileHandle(name,{create=false}={}){try{await stat(join(dir,name));}catch(e){if(e.code!=='ENOENT')throw e;if(!create)throw new DOMException('Not found','NotFoundError');await writeFile(join(dir,name),'');}return fileHandle(name);}};
try{
 const input=new File([new Uint8Array([1,2,3])],'Jump.h5');await writeFile(join(dir,input.name),new Uint8Array([1,2,3]));
 await writeFile(join(dir,'Jump_principal_axes_v002.h5'),'existing');await writeFile(join(dir,'Jump_principal_axes_v007.hdf5'),'existing7');
 const bytes=new Uint8Array([8,9,10,11]);const first=await saveVersioned(directory,input,bytes);assert.equal(first.name,'Jump_principal_axes_v008.h5');assert.deepEqual(await readFile(join(dir,first.name)),Buffer.from(bytes));
 assert.equal((await saveVersioned(directory,input,bytes)).name,'Jump_principal_axes_v009.h5');assert.equal(await readFile(join(dir,'Jump_principal_axes_v002.h5'),'utf8'),'existing');assert.deepEqual(await readFile(join(dir,input.name)),Buffer.from([1,2,3]));
 await writeFile(join(dir,input.name),new Uint8Array([4,5,6]));await assert.rejects(saveVersioned(directory,input,bytes),/内容が異なります/);assert.ok(!(await readdir(dir)).includes('Jump_principal_axes_v010.h5'));
 await assert.rejects(saveVersioned(directory,new File(['x'],'Missing.h5'),bytes),/元のHDF5があるフォルダ/);
 console.log('Folder numbering, overflow, repeat saves, real disk output, existing-file preservation and wrong-source rejection passed.');
}finally{await rm(dir,{recursive:true,force:true});}
