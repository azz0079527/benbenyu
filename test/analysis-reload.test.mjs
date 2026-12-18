import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {workspaceContext} from './helpers/workspace-context.mjs';

for(const [kind,timingKey] of [['analyze','analysisTiming'],['visual','visualTiming'],['strategy','strategyTiming']]){
 test(kind+' restores after reload and receives the saved result',async()=>{
  const c=await workspaceContext({testKind:kind,testTimingKey:timingKey});
  vm.runInContext(`
   state={projects:[],settings:{},assets:[],jobs:[],batches:[]};
   draft={id:'p',kind:'sets',cards:[],brief:'old'};
   dirty=false;globalThis.renders=0;render=()=>renders++;
   state.projects=[{...draft,[testTimingKey]:{status:'running',startedAt:new Date(Date.now()-5000).toISOString()}}];
   restoreProductAnalyses();
  `,c);
  assert.equal(vm.runInContext("projectAnalysisRunning('p')",c),true);
  assert.ok(vm.runInContext("performance.now()-analysisRuns.get('p:'+testKind).clockStart",c)>=4900);
  vm.runInContext(`
   state.projects[0]={...state.projects[0],brief:'saved',[testTimingKey]:{...state.projects[0][testTimingKey],status:'succeeded',durationMs:6000}};
   restoreProductAnalyses();
  `,c);
  assert.equal(vm.runInContext("projectAnalysisRunning('p')",c),false);
  assert.equal(vm.runInContext('draft.brief',c),'saved');
  assert.equal(vm.runInContext('renders',c),1);
 });
}
test('recovered failure preserves unsaved edits and releases busy state',async()=>{
 const c=await workspaceContext();
 vm.runInContext(`
  state={projects:[{id:'p',kind:'sets',analysisTiming:{status:'running',startedAt:new Date().toISOString()}}]};
  draft={id:'p',brief:'local'};dirty=true;render=()=>{throw Error('unexpected render')};
  restoreProductAnalyses();
  state.projects[0]={...state.projects[0],brief:'server',analysisTiming:{...state.projects[0].analysisTiming,status:'failed',error:'failed'}};
  restoreProductAnalyses();
 `,c);
 assert.equal(vm.runInContext("projectAnalysisRunning('p')",c),false);
 assert.equal(vm.runInContext('draft.brief',c),'local');
});
