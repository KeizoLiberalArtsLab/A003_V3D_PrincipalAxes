"""Generate fabricated tensors only. No measured data or participant information."""
from pathlib import Path
import h5py,numpy as np
out=Path(__file__).resolve().parents[1]/'web-app/sample/demo.h5';out.parent.mkdir(exist_ok=True)
with h5py.File(out,'w') as f:
 for n in range(3):
  owner=f'Demo_{n+1:02d}.c3d';tree=f.create_group('MOVEMENT_FILES/'+owner+'/DATA_TREE');N=180;rate=100.;time=np.arange(N)/rate;model=tree.create_group('LINK_MODEL_BASED/ORIGINAL');frame=tree.create_group('FRAME_NUMBERS/ORIGINAL');target=tree.create_group('TARGET/ORIGINAL');
  def put(group,name,data,components,step=None,coord='LAB'):
   ds=group.create_dataset(name,data=np.asarray(data,dtype=np.float32).ravel());ds.attrs.update(Num_Elements=np.int32(components),Step_Size=np.int32(step or components),Normalization=np.int8(0),Owner=owner,Data_Rate=rate,Point_Rate=rate,Start_Time=0.,Res_Coord_System=coord);return ds
  put(frame,'FRAMES',np.arange(1,N+1),1);put(frame,'TIME',time,1)
  C=np.column_stack([.15*np.sin(time),np.zeros(N),np.ones(N)]);put(model,'COG',C,3,coord='Virtual Lab' if n==1 else 'LAB')
  if n==1:put(model,'COG_Lab',C+np.array([.1,0,0]),3)
  if n==2:continue
  tensors=[]
  for t in time:
   a=t*(.4+n*.2);v=np.array([[np.cos(a),-np.sin(a),0],[np.sin(a),np.cos(a),0],[0,0,1]]);j=[2+.2*np.sin(t),3+.3*np.sin(t),4+.2*np.cos(t)];tensors.append(v@np.diag(j)@v.T)
  tensors=np.asarray(tensors);tensors[50:55]=-999999;put(model,'Inertia_Tensor',tensors,9,coord='');put(model,'Model_Angular_Momentum',np.column_stack([np.sin(time),np.cos(time),time*.5]),3)
  packed=np.zeros((N,5));packed[:,:3]=C;put(target,'DemoMarker',packed,3,step=5)
print('Fabricated demo HDF5 created.')
