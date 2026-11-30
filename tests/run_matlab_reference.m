function out = run_matlab_reference(inputH5, outputDir)
% Put the unmodified run_principal_inertia_h5_v3.m on the MATLAB path first.
% Run all eligible trials; input is copied, never overwritten.
assert(isfolder(outputDir), 'Create a separate reference-output folder first.');
out = run_principal_inertia_h5_v3(inputH5, 'all', outputDir);
end
