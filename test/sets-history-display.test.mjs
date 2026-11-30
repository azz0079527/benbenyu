import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

test('sets result list includes earlier batches and projects without mixing other modules or mutating data',async()=>{
 const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const state={projects:[{id:'a',kind:'sets'},{id:'b',kind:'sets'},{id:'lab',kind:'setsLab'},{id:'clothes',kind:'clothing'}],batches:[{id:'removed',snapshot:{kind:'sets'}}],jobs:[{id:'old',projectId:'a',createdAt:'2026-11-01'},{id:'new',projectId:'a',createdAt:'2026-11-24'},{id:'other',projectId:'b',createdAt:'2026-11-20'},{id:'retained',projectId:'gone',batchId:'removed',createdAt:'2026-11-19'},{id:'lab',projectId:'lab'},{id:'clothes',projectId:'clothes'}]};
 const before=structuredClone(state);const context=vm.createContext({state});
 vm.runInContext(source.slice(source.indexOf('function currentSetsJobs(){'),source.indexOf('function currentSetsResults(){')),context);
 const jobs=vm.runInContext('currentSetsJobs()',context);
 assert.deepEqual(Array.from(jobs,j=>j.id),['new','other','retained','old']);
 assert.deepEqual(state,before);
});
