"""Independent, local-only comparison with outputs from the unmodified MATLAB file."""
import sys,json,h5py,numpy as np
source,matlab,web=sys.argv[1:4]
report={'trials':0,'frames':0,'maxMomentError':0.,'maxAxesError':0.,'maxEndpointError':0.,'maxStepAngleError_deg':0.,'generatedSignalMaxError':0.,'flagsEqual':True,'sourceDatasetsPreserved':0}
with h5py.File(source) as src,h5py.File(matlab) as ref,h5py.File(web) as actual:
 def array_equal(a,b):
  if isinstance(a,h5py.Empty) or isinstance(b,h5py.Empty):return (isinstance(a,h5py.Empty) and (isinstance(b,h5py.Empty) or b=='')) or (isinstance(b,h5py.Empty) and a=='')
  try:return np.array_equal(a,b,equal_nan=True)
  except TypeError:return np.array_equal(a,b)
 root='PRINCIPAL_INERTIA_ANALYSIS';version=sorted(actual[root])[-1];base=root+'/'+version
 for key,t in ref[base+'/Trials'].items():
  w=actual[base+'/Trials/'+key];N=t['Frames'].size;report['trials']+=1;report['frames']+=N
  for field,out in [('PrincipalMoments','maxMomentError'),('PrincipalAxes','maxAxesError'),('Endpoints','maxEndpointError')]:
   a=t[field][:];b=w[field][:];assert a.shape==b.shape;assert np.array_equal(np.isnan(a),np.isnan(b));delta=np.abs(a-b);err=float(np.nanmax(delta)) if np.isfinite(delta).any() else 0.;report[out]=max(report[out],err);assert err<1e-8,(key,field,err)
  for q in ['Valid','StatusCode','COGValid','DisplayValid','NearDegenerate','LargeAxisStep']:
   assert array_equal(t['Quality/'+q][:],w['Quality/'+q][:]),(key,q)
  for q in ['StepAngle1_deg','StepAngle2_deg','StepAngle3_deg']:
   a=t['Quality/'+q][:];b=w['Quality/'+q][:];assert np.array_equal(np.isnan(a),np.isnan(b));d=np.abs(a-b);err=float(np.nanmax(d)) if np.isfinite(d).any() else 0.;report['maxStepAngleError_deg']=max(report['maxStepAngleError_deg'],err);assert err<1e-4
  owner=t.attrs['Owner'];owner=owner.decode() if isinstance(owner,bytes) else owner
  tree='MOVEMENT_FILES/'+owner+'/DATA_TREE'
  for name in ['PA_COG','PA1_P','PA1_M','PA2_P','PA2_M','PA3_P','PA3_M','ANGM','COG']:
   path=tree+'/TARGET/ORIGINAL/'+name
   if path not in ref:assert path not in actual;continue
   a=ref[path][:];b=actual[path][:];err=float(np.max(np.abs(a-b)));report['generatedSignalMaxError']=max(report['generatedSignalMaxError'],err);assert err<1e-6
   for attr in ref[path].attrs:
    assert array_equal(ref[path].attrs[attr],actual[path].attrs[attr]),(name,attr)
  path=tree+'/DERIVED/INERTIA_PRINCIPAL/PrincipalMoments';assert np.array_equal(ref[path][:],actual[path][:]);
  for attr in ref[path].attrs:assert array_equal(ref[path].attrs[attr],actual[path].attrs[attr]),attr
 generated={'PA_COG','PA1_P','PA1_M','PA2_P','PA2_M','PA3_P','PA3_M','ANGM','COG'}
 def original(path,obj):
  if not isinstance(obj,h5py.Dataset):return
  if '/TARGET/ORIGINAL/' in path and path.rsplit('/',1)[-1] in generated:return
  if '/DERIVED/INERTIA_PRINCIPAL/PrincipalMoments' in path:return
  assert path in actual and array_equal(obj[()],actual[path][()]),'Original data changed: '+path
  for a in obj.attrs:assert a in actual[path].attrs and array_equal(obj.attrs[a],actual[path].attrs[a]),'Original attribute changed'
  report['sourceDatasetsPreserved']+=1
 src.visititems(original)
print(json.dumps(report,indent=2))
