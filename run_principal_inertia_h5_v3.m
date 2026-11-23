function outFile = run_principal_inertia_h5_v3(h5file, trial, outputDir)
% HDF5 input -> unchanged principal-inertia calculation -> versioned HDF5 copy.
% Run without arguments for file/trial dialogs. Optional trial is the exact
% HDF5 trial group name, unique C3D basename, string array/cell array, or 'all'.
% All selected trials are saved in ONE copy. No Visual3D launch required.
% Missing signals are excluded from GUI/all; explicit unavailable names error.
% Any error aborts the batch without publishing a partial output.
% v1.2.2. Visual3D recognition of added signals must be checked manually.
% If Model_Angular_Momentum is present, add ANGM and COG visualization targets.
% COG is deliberately used (not COG_Lab) to reproduce the previous TXT input.
outFile = ''; programVersion = '1.2.2';
if nargin<1 || isempty(h5file)
    [fn,fp]=uigetfile({'*.h5;*.hdf5','Visual3D HDF5'},'Select Visual3D HDF5');
    if isequal(fn,0), return; end
    h5file=fullfile(fp,fn);
end
h5file=char(h5file);
if nargin<2, trial=''; end
if nargin<3 || isempty(outputDir), outputDir=fileparts(h5file); end
if isempty(outputDir), outputDir=pwd; end
assert(isfile(h5file),'Input HDF5 was not found.');
assert(isfolder(outputDir),'Output directory does not exist.');
info=h5info(h5file,'/MOVEMENT_FILES');
groups={info.Groups.Name}; labels=cell(size(groups)); eligible=false(size(groups));
for i=1:numel(groups)
    parts=regexp(groups{i},'[\\/]','split'); labels{i}=parts{end};
    b=[groups{i} '/DATA_TREE/LINK_MODEL_BASED/ORIGINAL/'];
    eligible(i)=has_path(h5file,[b 'Inertia_Tensor']) && has_path(h5file,[b 'COG']);
end
for i=find(~eligible)
    fprintf('Skipped (missing Inertia_Tensor or COG): %s\n',labels{i});
end
choices=find(eligible);
assert(~isempty(choices),'No trial has both Inertia_Tensor and COG.');
if isempty(trial)
    [pick,ok]=listdlg('ListString',labels(choices),'SelectionMode','multiple', ...
        'InitialValue',1:numel(choices), ...
        'PromptString',{'Select trials (all eligible trials selected initially)', ...
        'Use Select all for batch processing; Cmd/Ctrl-click for individual trials.'}, ...
        'ListSize',[600 300]);
    if ~ok, return; end
    selected=choices(pick);
elseif isscalar(string(trial)) && strcmpi(string(trial),'all')
    selected=choices;
else
    requested=cellstr(string(trial)); selected=zeros(1,numel(requested));
    for q=1:numel(requested)
        key=requested{q};
        match=find(strcmp(groups,key) | strcmp(labels,key) | ...
            strcmp(groups,['/MOVEMENT_FILES/' key]));
        assert(isscalar(match),'Trial name is absent or ambiguous: %s',key);
        assert(eligible(match),'Selected trial lacks Inertia_Tensor or COG: %s',key);
        selected(q)=match;
    end
    selected=unique(selected,'stable');
end
assert(~isempty(selected),'No trials selected.');
[~,stem]=fileparts(h5file);
stem=regexprep(stem,'_principal_axes_v\d+$','');
existing=dir(fullfile(outputDir,[stem '_principal_axes_v*.h5']));
version=1;
for i=1:numel(existing)
    token=regexp(existing(i).name,'_principal_axes_v(\d+)\.h5$','tokens','once');
    if ~isempty(token), version=max(version,str2double(token{1})+1); end
end
while has_path(h5file,sprintf('/PRINCIPAL_INERTIA_ANALYSIS/v%03d',version))
    version=version+1;
end
candidate=fullfile(outputDir,sprintf('%s_principal_axes_v%03d.h5',stem,version));
assert(~isfile(candidate),'Output already exists.');
% Write to a temporary copy, verify, then publish the completed version.
workFile=[tempname(outputDir) '.h5'];
cleanup=onCleanup(@() remove_temp(workFile));
[ok,msg]=copyfile(h5file,workFile); assert(ok,'%s',msg);
batchRoot=sprintf('/PRINCIPAL_INERTIA_ANALYSIS/v%03d',version);
summary=cell(numel(selected),6);
for q=1:numel(selected)
    idx=selected(q);
    fprintf('\n[%d/%d] %s\n',q,numel(selected),labels{idx});
    archive=sprintf('%s/Trials/trial_%03d',batchRoot,q);
    try
        counts=process_trial(h5file,workFile,groups{idx},archive,version,programVersion);
    catch err
        error('PrincipalInertia:BatchFailed', ...
            'Batch stopped at %s. No final HDF5 was saved.\n%s',labels{idx},getReport(err,'extended','hyperlinks','off'));
    end
    summary(q,:)=[labels(idx),num2cell(counts)];
end
h5writeatt(workFile,batchRoot,'ProgramVersion',programVersion);
h5writeatt(workFile,batchRoot,'SaveVersion',int32(version));
h5writeatt(workFile,batchRoot,'SelectedTrials',strjoin(groups(selected),char(10)));
h5writeatt(workFile,batchRoot,'SkippedMissingSignals',strjoin(groups(~eligible),char(10)));
h5writeatt(workFile,batchRoot,'TrialCount',int32(numel(selected)));
h5writeatt(workFile,batchRoot,'SourceFile',h5file);
assert(~isfile(candidate),'Output appeared during processing; refusing overwrite.');
[ok,msg]=movefile(workFile,candidate); assert(ok,'%s',msg);
clear cleanup
outFile=candidate;
disp(cell2table(summary,'VariableNames', ...
    {'Trial','Frames','ValidInertia','DisplayValid','NearDegenerate','LargeAxisStep'}));
fprintf('Saved %d trials to: %s\n',numel(selected),outFile);
fprintf('Verify the added TARGET and DERIVED signals manually in Visual3D.\n');
end

function counts=process_trial(h5file,workFile,base,archive,version,programVersion)
% Fresh local state for every trial; eigensolver and endpoint math unchanged.
axisHalfLength=0.5;
tree=[base '/DATA_TREE'];
tensorPath=[tree '/LINK_MODEL_BASED/ORIGINAL/Inertia_Tensor'];
cogPath=[tree '/LINK_MODEL_BASED/ORIGINAL/COG'];
momentumPath=[tree '/LINK_MODEL_BASED/ORIGINAL/Model_Angular_Momentum'];
hasMomentum=has_path(h5file,momentumPath);
framePath=[tree '/FRAME_NUMBERS/ORIGINAL/FRAMES'];
timePath=[tree '/FRAME_NUMBERS/ORIGINAL/TIME'];
A=read_signal(h5file,tensorPath,9); C=read_signal(h5file,cogPath,3);
frames=double(h5read(h5file,framePath)); frames=frames(:); N=size(A,1);
assert(N>0 && isequal(frames,(1:N)'), 'Use a complete trial with Frame 1,2,...,N.');
assert(size(C,1)==N,'Tensor and COG frame counts differ.');
time=double(h5read(h5file,timePath)); time=time(:);
assert(numel(time)==N && all(isfinite(time)) && all(diff(time)>0),'Invalid TIME signal.');
owner=char(h5readatt(h5file,tensorPath,'Owner'));
assert(strcmp(owner,char(h5readatt(h5file,cogPath,'Owner'))),'Signal owners differ.');
assert(strcmp(base,['/MOVEMENT_FILES/' owner]),'Owner does not match trial.');
metaPaths={tensorPath,cogPath,framePath,timePath};
if hasMomentum
    assert(strcmp(owner,char(h5readatt(h5file,momentumPath,'Owner'))), ...
        'Angular momentum owner does not match the trial.');
    metaPaths{end+1}=momentumPath;
end
for field={'Data_Rate','Point_Rate','Start_Time'}
    ref=double(h5readatt(h5file,tensorPath,field{1}));
    for i=1:numel(metaPaths)
        assert(isequal(ref,double(h5readatt(h5file,metaPaths{i},field{1}))), ...
            'Inconsistent %s metadata.',field{1});
    end
end
rate=double(h5readatt(h5file,tensorPath,'Data_Rate'));
startTime=double(h5readatt(h5file,tensorPath,'Start_Time'));
assert(rate>0 && max(abs(time-(startTime+(frames-1)/rate)))<1e-5,'TIME/rate mismatch.');
cogCoord=char(h5readatt(h5file,cogPath,'Res_Coord_System'));
tensorCoord=char(h5readatt(h5file,tensorPath,'Res_Coord_System'));
fprintf('Trial: %s\nCOG coordinates: %s; tensor coordinates: "%s"\n',owner,cogCoord,tensorCoord);
% The original file has blank tensor coordinates and Virtual Lab COG.
% Preserve these facts in provenance; do not silently change coordinate systems.
cogValid=all(isfinite(C),2)&all(C~=-999999,2)&all(C~=-99999,2);
C(~cogValid,:)=NaN;
if hasMomentum
    momentumCoord=strtrim(char(h5readatt(h5file,momentumPath,'Res_Coord_System')));
    angularCogPath=cogPath;
    if ~strcmpi(momentumCoord,strtrim(cogCoord))
        angularCogPath=[tree '/LINK_MODEL_BASED/ORIGINAL/COG_Lab'];
    end
    hasMomentum=~isempty(momentumCoord) && has_path(h5file,angularCogPath) && ...
        strcmpi(momentumCoord,strtrim(char(h5readatt(h5file,angularCogPath,'Res_Coord_System'))));
    if ~hasMomentum
        warning('No COG in the angular momentum coordinate system (%s). Skipping ANGM and COG.',momentumCoord);
    end
end
if hasMomentum
    angularCog=C;
    angularCogValid=cogValid;
    if ~strcmp(angularCogPath,cogPath)
        assert(strcmp(owner,char(h5readatt(h5file,angularCogPath,'Owner'))), ...
            'Angular COG owner does not match the trial.');
        for field={'Data_Rate','Point_Rate','Start_Time'}
            assert(isequal(h5readatt(h5file,angularCogPath,field{1}), ...
                h5readatt(h5file,cogPath,field{1})), ...
                'Angular COG metadata mismatch: %s.',field{1});
        end
        angularCog=read_signal(h5file,angularCogPath,3);
        assert(size(angularCog,1)==N,'Angular COG frame count differs.');
        angularCogValid=all(isfinite(angularCog),2)& ...
            all(angularCog~=-999999,2)&all(angularCog~=-99999,2);
    end
    L=read_signal(h5file,momentumPath,3);
    assert(size(L,1)==N,'Angular momentum and COG frame counts differ.');
    momentumValid=all(isfinite(L),2)&all(L~=-999999,2)&all(L~=-99999,2);
    % Use one scale per trial so the display preserves directions and
    % relative magnitudes across frames. Exclude missing momentum samples.
    validMomentum=L(momentumValid,:);
    magnitudes=hypot(hypot(validMomentum(:,1),validMomentum(:,2)),validMomentum(:,3));
    peakMomentum=max([0;magnitudes]);
    angularEndpoint=angularCog;
    if peakMomentum>0
        angularEndpoint=angularCog+L/peakMomentum;
    end
    angularValid=angularCogValid & momentumValid & all(isfinite(single(angularEndpoint)),2);
    fprintf('ANGM and COG targets: %d valid endpoints using %s COG.\n',sum(angularValid),momentumCoord);
end
% Diagnostic thresholds, not validated uncertainty bounds.
gapThreshold = 0.01;       % Eigenvalue separation / largest eigenvalue.
angleThreshold = 30;      % Degrees per adjacent frame.
J = nan(N,3); axesLAB = nan(3,3,N); angleDeg = nan(N,3);
asymmetry = nan(N,1); reconstructionError = nan(N,1);
orthogonalityError = nan(N,1); determinant = nan(N,1);
relativeGap = nan(N,2); valid = false(N,1);
nearDegenerate = false(N,1); largeAxisStep = false(N,1);
status = repmat({'not_processed'},N,1); previous = [];
for k=1:N
    a=A(k,:);
    if any(~isfinite(a)) || any(a==-999999) || any(a==-99999)
        status{k}='missing_input'; previous=[]; continue;
    end
    raw=[a(1:3);a(4:6);a(7:9)];
    asymmetry(k)=max(max(abs(raw-raw.')));
    if asymmetry(k)>1e-5
        status{k}='asymmetric_input'; previous=[]; continue;
    end
    I=(raw+raw.')/2;
    [V,D]=eig(I); [j,order]=sort(diag(D),'ascend'); V=V(:,order);
    if any(j<=0) || j(3)>j(1)+j(2)+1e-5
        status{k}='invalid_inertia'; previous=[]; continue;
    end
    % Restart after missing data or a frame-number gap. Never bridge silently.
    restart=isempty(previous);
    if k>1, restart=restart || frames(k)~=frames(k-1)+1; end
    if restart
        for c=1:3
            [~,q]=max(abs(V(:,c)));
            if V(q,c)<0, V(:,c)=-V(:,c); end
        end
        if det(V)<0, V(:,3)=-V(:,3); end
    else
        for c=1:3
            if dot(previous(:,c),V(:,c))<0, V(:,c)=-V(:,c); end
        end
        dots=sum(previous.*V,1);
        angleDeg(k,:)=acosd(max(-1,min(1,dots)));
        largeAxisStep(k)=any(angleDeg(k,:)>angleThreshold);
    end
    % Do not force a right-handed basis each frame: this could undo sign
    % continuity during a rank crossing. Record det(V) for later inspection.
    reconstructionError(k)=norm(I-V*diag(j)*V.','fro')/max(norm(I,'fro'),eps);
    orthogonalityError(k)=norm(V.'*V-eye(3),'fro');
    assert(reconstructionError(k)<1e-10 && orthogonalityError(k)<1e-10, ...
        'Eigendecomposition verification failed at row %d.',k);
    relativeGap(k,:)=(diff(j)/max(j)).';
    nearDegenerate(k)=any(relativeGap(k,:)<gapThreshold);
    J(k,:)=j.'; axesLAB(:,:,k)=V; determinant(k)=det(V);
    valid(k)=true; status{k}='ok'; previous=V;
end
% Each vector is stored as X,Y,Z; v1 corresponds to J1, etc.
axesRows=nan(N,9);
for k=1:N, axesRows(k,:)=reshape(axesLAB(:,:,k),1,9); end
momentsTable=array2table([frames,J],'VariableNames',{'Frame','J1','J2','J3'});
axesTable=array2table([frames,axesRows],'VariableNames', ...
    {'Frame','v1_X','v1_Y','v1_Z','v2_X','v2_Y','v2_Z','v3_X','v3_Y','v3_Z'});
qualityTable=table(frames,valid,status,asymmetry,reconstructionError, ...
    orthogonalityError,determinant,relativeGap(:,1),relativeGap(:,2), ...
    nearDegenerate,angleDeg(:,1),angleDeg(:,2),angleDeg(:,3),largeAxisStep, ...
    'VariableNames',{'Frame','Valid','Status','InputAsymmetry', ...
    'RelativeReconstructionError','OrthogonalityError','AxesDeterminant', ...
    'RelativeGap12','RelativeGap23','NearDegenerate', ...
    'StepAngle1_deg','StepAngle2_deg','StepAngle3_deg','LargeAxisStep'});
displayValid=valid & cogValid;
qualityTable.COGValid=cogValid;
qualityTable.DisplayValid=displayValid;
values=[frames,C]; names={'Frame','COG_X','COG_Y','COG_Z'};
for k=1:3
    V=axesTable{:, {sprintf('v%d_X',k),sprintf('v%d_Y',k),sprintf('v%d_Z',k)}};
    if any(valid)
        assert(max(abs(sum(V(valid,:).^2,2)-1))<1e-8,'Axes must be unit vectors.');
    end
    P=C+axisHalfLength*V; M=C-axisHalfLength*V;
    P(~displayValid,:)=NaN; M(~displayValid,:)=NaN;
    values=[values,P,M]; %#ok<AGROW>
    for side={'Plus','Minus'}
        for a={'X','Y','Z'}
            names{end+1}=sprintf('PA%d_%s_%s',k,side{1},a{1}); %#ok<SAGROW>
        end
    end
end
endpointsTable=array2table(values,'VariableNames',names);


% Prepare result locations; replacement occurs only in the output copy.
targetNames={'PA_COG','PA1_P','PA1_M','PA2_P','PA2_M','PA3_P','PA3_M'};
targetXYZ=values(:,2:end);
targetValid=[cogValid,repmat(displayValid,1,6)];
if hasMomentum
    targetNames=[targetNames,{'ANGM','COG'}];
    targetXYZ=[targetXYZ,angularEndpoint,angularCog];
    targetValid=[targetValid,angularValid,angularCogValid];
end
targetPaths=strcat([tree '/TARGET/ORIGINAL/'],targetNames);
momentPath=[tree '/DERIVED/INERTIA_PRINCIPAL/PrincipalMoments'];
paths=[targetPaths,{momentPath}];
% Match the observed native TARGET layout: XYZ, residual, auxiliary (5 floats).
% The auxiliary slot is zero in the inspected source; preserve zero for synthetic targets.
targetInfo=h5info(h5file,[tree '/TARGET/ORIGINAL']);
assert(~isempty(targetInfo.Datasets),'No native TARGET available to validate layout.');
prototype=[targetInfo.Name '/' targetInfo.Datasets(1).Name];
assert(h5readatt(h5file,prototype,'Step_Size')==5 && ...
    h5readatt(h5file,prototype,'Num_Elements')==3,'Unsupported native TARGET layout.');
% Replace generated result signals in the output copy.
for j=1:numel(paths)
    if has_path(workFile,paths{j})
        fid=H5F.open(workFile,'H5F_ACC_RDWR','H5P_DEFAULT');
        closeFile=onCleanup(@() H5F.close(fid));
        H5L.delete(fid,paths{j},'H5P_DEFAULT'); clear closeFile
    end
end
for j=1:numel(targetPaths)
    xyz=targetXYZ(:,(j-1)*3+1:j*3);
    mask=targetValid(:,j);
    packed=zeros(N,5); packed(:,1:3)=xyz;
    packed(~mask,1:3)=0; packed(~mask,4)=-1;
    write_signal(workFile,targetPaths{j},packed,owner,rate,startTime,1,3,'');
end
moments=J; moments(~isfinite(moments))=-999999;
write_signal(workFile,momentPath,moments,owner,rate,startTime,10,3,'INERTIA_PRINCIPAL');
% Independent analysis archive retains double precision, masks, and provenance.
assert(~has_path(workFile,archive),'Analysis archive already exists.');
write_array(workFile,[archive '/Frames'],frames);
write_array(workFile,[archive '/Time'],time);
write_array(workFile,[archive '/COG'],C);
write_array(workFile,[archive '/PrincipalMoments'],J);
write_array(workFile,[archive '/PrincipalAxes'],axesLAB);
write_array(workFile,[archive '/Endpoints'],values(:,2:end));
for j=1:width(qualityTable)
    key=qualityTable.Properties.VariableNames{j}; v=qualityTable.(key);
    if isnumeric(v)||islogical(v), write_array(workFile,[archive '/Quality/' key],double(v)); end
end
codes=zeros(N,1,'uint8');
codes(strcmp(status,'ok'))=1; codes(strcmp(status,'missing_input'))=2;
codes(strcmp(status,'asymmetric_input'))=3; codes(strcmp(status,'invalid_inertia'))=4;
write_array(workFile,[archive '/Quality/StatusCode'],double(codes));
h5writeatt(workFile,[archive '/Quality/StatusCode'],'Legend', ...
    '0=not_processed;1=ok;2=missing_input;3=asymmetric_input;4=invalid_inertia');
h5writeatt(workFile,archive,'ProgramVersion',programVersion);
h5writeatt(workFile,archive,'SaveVersion',int32(version));
h5writeatt(workFile,archive,'SavedAtUTC',char(datetime('now','TimeZone','UTC','Format',"yyyy-MM-dd'T'HH:mm:ss'Z'")));
h5writeatt(workFile,archive,'SourceFile',h5file);
h5writeatt(workFile,archive,'Owner',owner);
h5writeatt(workFile,archive,'TensorPath',tensorPath);
h5writeatt(workFile,archive,'COGPath',cogPath);
h5writeatt(workFile,archive,'COGCoordinates',cogCoord);
if hasMomentum
    h5writeatt(workFile,archive,'AngularCOGPath',angularCogPath);
    h5writeatt(workFile,archive,'AngularMomentumPeakMagnitude',peakMomentum);
end
h5writeatt(workFile,archive,'TensorCoordinatesRecorded',['value="' tensorCoord '"']);
h5writeatt(workFile,archive,'UnitsBasis','Visual3D MKS; unnormalized input assumed. COG=m; inertia=kg*m^2');
h5writeatt(workFile,archive,'AxisHalfLength_m',axisHalfLength);
h5writeatt(workFile,archive,'GapThreshold',gapThreshold);
h5writeatt(workFile,archive,'AngleThreshold_deg',angleThreshold);
h5writeatt(workFile,archive,'AxesLayout','MATLAB 3x3xN; columns v1,v2,v3 correspond to ascending J1,J2,J3');
h5writeatt(workFile,archive,'EndpointsLayout','MATLAB Nx21: COG,PA1_P,PA1_M,PA2_P,PA2_M,PA3_P,PA3_M; XYZ each');
h5writeatt(workFile,archive,'Compatibility','Native signal layout matched to supplied HDF5; Visual3D import requires manual validation');
assert(isequaln(h5read(workFile,tensorPath),h5read(h5file,tensorPath)),'Original tensor changed.');
assert(isequaln(h5read(workFile,cogPath),h5read(h5file,cogPath)),'Original COG changed.');
counts=[N,sum(valid),sum(displayValid),sum(nearDegenerate),sum(largeAxisStep)];
if any(nearDegenerate)||any(largeAxisStep)
    fprintf('Quality flags: near-degenerate=%d; large axis steps=%d (see %s/Quality).\n', ...
        sum(nearDegenerate),sum(largeAxisStep),archive);
end
end

function yes=has_path(file,path)
try, h5info(file,path); yes=true; catch, yes=false; end
end

function A=read_signal(file,path,n)
assert(h5readatt(file,path,'Num_Elements')==n && ...
    h5readatt(file,path,'Step_Size')==n,'Unexpected layout: %s',path);
assert(h5readatt(file,path,'Normalization')==0,'Normalized inputs are not supported.');
x=double(h5read(file,path));
assert(mod(numel(x),n)==0,'Invalid signal length.');
A=reshape(x,n,[]).';
end

function write_signal(file,path,rows,owner,rate,startTime,type,n,folder)
x=single(reshape(rows.',[],1));
% Scalar size creates rank-one HDF5, matching Visual3D's native datasets.
h5create(file,path,numel(x),'Datatype','single'); h5write(file,path,x);
h5writeatt(file,path,'Owner',owner);
h5writeatt(file,path,'Folder',folder);
h5writeatt(file,path,'Signal_Type',int16(type));
h5writeatt(file,path,'Num_Elements',int32(n));
h5writeatt(file,path,'Step_Size',int32(size(rows,2)));
h5writeatt(file,path,'Data_Rate',double(rate));
h5writeatt(file,path,'Point_Rate',double(rate));
h5writeatt(file,path,'Start_Time',double(startTime));
h5writeatt(file,path,'Processed',int8(type==10));
h5writeatt(file,path,'StringData',int8(0));
y=h5read(file,path); assert(isequaln(y(:),x),'Signal readback failed: %s',path);
end

function write_array(file,path,x)
h5create(file,path,size(x),'Datatype','double'); h5write(file,path,double(x));
assert(isequaln(h5read(file,path),double(x)),'Archive readback failed: %s',path);
end

function remove_temp(file)
if isfile(file), delete(file); end
end
