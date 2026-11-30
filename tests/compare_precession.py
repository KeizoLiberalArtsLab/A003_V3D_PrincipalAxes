"""Usage: python compare_precession.py MATLAB.h5 WEB.h5 [tolerance_deg]"""
import sys,json,h5py,numpy as np
reference,web=sys.argv[1:3]
tolerance=float(sys.argv[3]) if len(sys.argv)>3 else 2e-5
frames=exact=trials=0
maximum=0.
with h5py.File(reference) as a,h5py.File(web) as b:
 for owner in a['MOVEMENT_FILES']:
  root=f'MOVEMENT_FILES/{owner}/DATA_TREE/'
  path=root+'DERIVED/PRECESSION/Precession_Angle'
  if path not in a: continue
  assert path in b,'Missing Precession_Angle'
  x,y=a[path][...],b[path][...]
  assert x.shape==y.shape and x.dtype==y.dtype
  error=float(np.max(np.abs(x.astype(float)-y.astype(float))))
  assert error<=tolerance,f'Angle difference {error} exceeds {tolerance}'
  maximum=max(maximum,error);frames+=x.size;exact+=int(np.sum(x==y));trials+=1
  for name in ['PA_COG','PA1_P','PA1_M','PA2_P','PA2_M','PA3_P','PA3_M','ANGM','COG']:
   q=root+'TARGET/ORIGINAL/'+name
   assert np.array_equal(a[q][...],b[q][...],equal_nan=True),name+' changed'
  q=root+'DERIVED/INERTIA_PRINCIPAL/PrincipalMoments'
  assert np.array_equal(a[q][...],b[q][...],equal_nan=True),'PrincipalMoments changed'
assert trials>0
print(json.dumps(dict(trials=trials,frames=frames,exact_frames=exact,max_abs_deg=maximum,tolerance_deg=tolerance,other_generated_signals_exact=True),indent=2))
