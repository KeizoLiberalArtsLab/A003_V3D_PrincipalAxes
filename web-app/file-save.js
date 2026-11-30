// Folder contents, rather than HDF5 analysis history, determine the output version.
export function nextOutputName(sourceName, entries){
 const stem=sourceName.replace(/\.(h5|hdf5)$/i,''),versioned=/^(.*)_v(\d+)$/i.exec(stem);
 let base=versioned?versioned[1]:stem.replace(/_principal_axes_web$/i,'_principal_axes');
 if(!versioned&&!/_principal_axes$/i.test(base))base+='_principal_axes';
 let maximum=versioned?BigInt(versioned[2]):0n,width=Math.max(3,versioned?.[2].length||0);
 for(const name of entries){const m=/^(.*)_v(\d+)\.(h5|hdf5)$/i.exec(name);if(m&&m[1].toLowerCase()===base.toLowerCase()){const n=BigInt(m[2]);if(n>maximum)maximum=n;width=Math.max(width,m[2].length);}}
 return `${base}_v${String(maximum+1n).padStart(width,'0')}.h5`;
}
export async function sourceInDirectory(directory,source){
 let handle;try{handle=await directory.getFileHandle(source.name);}catch(e){if(e.name==='NotFoundError'||e.name==='TypeMismatchError')throw Error('元のHDF5があるフォルダを選択してください。');throw e;}
 const actual=await handle.getFile();if(actual.size!==source.size)throw Error('同名ですが元のHDF5と内容が異なります。元ファイルのフォルダを選択してください。');
 // Compare in bounded chunks: same name/size alone cannot identify the source file.
 for(let offset=0;offset<source.size;offset+=1048576){const [a,b]=await Promise.all([source.slice(offset,offset+1048576).arrayBuffer(),actual.slice(offset,offset+1048576).arrayBuffer()]);const x=new Uint8Array(a),y=new Uint8Array(b);if(x.length!==y.length||!x.every((v,i)=>v===y[i]))throw Error('元のHDF5と内容が異なります。元ファイルが変更されていないか確認してください。');}
}
export async function saveVersioned(directory,source,bytes){
 await sourceInDirectory(directory,source);
 for(let attempt=0;attempt<10;attempt++){
  const entries=[];for await(const name of directory.keys())entries.push(name);
  const name=nextOutputName(source.name,entries);
  try{await directory.getFileHandle(name);continue;}catch(e){if(e.name!=='NotFoundError')throw e;}
  const handle=await directory.getFileHandle(name,{create:true});let writer;
  try{writer=await handle.createWritable();await writer.write(bytes);await writer.close();}
  catch(error){if(writer)try{await writer.abort();}catch{}throw error;}
  const saved=await handle.getFile();if(saved.size!==bytes.byteLength)throw Error('保存後のファイルサイズが一致しません。再度保存してください。');
  return{name,size:saved.size};
 }
 throw Error('保存中にフォルダの内容が変更されました。もう一度保存してください。');
}
