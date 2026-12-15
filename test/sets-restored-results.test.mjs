import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
test('再次创作显示指定历史批次，不误用原企划较新的批次；生图后显示新结果',async()=>{
 const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const helpers=source.slice(source.indexOf('function setsRestoredBatch(){'),source.indexOf('function resultsForProject(){'));
 const jobs=source.slice(source.indexOf('function currentSetsJobs(){'),source.indexOf('function currentSetsResults(){'));
 const c=vm.createContext({});
 vm.runInContext(`let draft={id:'copy',kind:'sets',name:'商品 · 历史副本',restoredBatchId:'old',cards:[{id:'card'}]},state={projects:[{id:'copy',kind:'sets'},{id:'original',kind:'sets'}],batches:[{id:'old',projectId:'original',createdAt:'2026-11-22',snapshot:{kind:'sets',cards:[{id:'card'}]}},{id:'newer',projectId:'original',createdAt:'2026-11-23'}],jobs:[{id:'image-old',projectId:'original',batchId:'old'},{id:'image-newer',projectId:'original',batchId:'newer'}]};`,c);
 vm.runInContext(helpers+jobs,c);
 assert.equal(vm.runInContext('setsRestoredBatch().id',c),'old');
 assert.equal(vm.runInContext('currentSetsJobs()[0].id',c),'image-old');
 vm.runInContext('delete draft.restoredBatchId',c);
 assert.equal(vm.runInContext('currentSetsJobs()[0].id',c),'image-old');
 vm.runInContext("state.jobs.push({id:'own',projectId:'copy',batchId:'own-batch',createdAt:'2026-11-24'});state.batches.push({id:'own-batch',projectId:'copy',createdAt:'2026-11-24'});",c);
 assert.equal(vm.runInContext('currentSetsJobs()[0].id',c),'own');
});
