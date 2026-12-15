import {workspaceContext} from './helpers/workspace-context.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {completedSetsWorkspace,nextSetsWorkspaceInput} from '../lib/completed-sets-workspace.mjs';
const project={id:'p',kind:'sets',product:'旧商品',brief:'旧卖点',style:'旧视觉',material:'玻璃',assetIds:['a'],cards:[{id:'c',prompt:'旧提示词',selected:true,imgNum:2}],language:'无文案',mainRatio:'1:1',detailRatio:'3:4',freeTypes:[{typeId:'poster',count:2},{typeId:'custom',name:'旧商品专用设计'}],creativeStrategy:{theme:'旧主题'}};
const jobs=[0,1].map(i=>({id:String(i),projectId:'p',cardId:'c',status:'succeeded'}));
const batches=[{id:'b',projectId:'p',createdAt:'2026-11-23',snapshot:structuredClone(project)}];
test('完成刷新只复制通用设置，旧资料和结果保持完整',()=>{
 assert.equal(completedSetsWorkspace(project,jobs,batches),true);
 const next=nextSetsWorkspaceInput(project);
 assert.equal(next.product,'');assert.equal(next.style,'');assert.deepEqual(next.cards,[]);assert.deepEqual(next.assetIds,[]);
 assert.equal(next.language,'无文案');assert.equal(next.detailRatio,'3:4');assert.equal(next.creativeStrategy,undefined);
 assert.deepEqual(next.freeTypes,[{typeId:'poster',count:2}]);
 assert.equal(project.product,'旧商品');assert.equal(batches[0].snapshot.style,'旧视觉');assert.equal(jobs.length,2);
});
test('进行中、失败、未生成、未生成全部选中图和生成后编辑均保留资料',()=>{
 for(const status of ['queued','running','failed'])assert.equal(completedSetsWorkspace(project,[jobs[0],{...jobs[1],status}],batches),false);
 for(const p of [{...project,planningStatus:'running'},{...project,analysisTiming:{status:'running'}},{...project,kind:'aplus'},{...project,brief:'新卖点'},{...project,cards:[...project.cards,{id:'new',prompt:'新方案',selected:true}]}])assert.equal(completedSetsWorkspace(p,jobs,batches),false);
 assert.equal(completedSetsWorkspace(project,[],batches),false);
 assert.equal(completedSetsWorkspace(project,jobs.slice(0,1),batches),false);
});
test('页面刷新换入空白企划并继续显示上一轮结果，普通切换不清空',async()=>{
 const c=await workspaceContext({location:{hash:'#sets/old'},calls:[]});
 vm.runInContext(`
  state={projects:[{id:'old',kind:'sets',cards:[{}]}],jobs:[],batches:[]};
  save=async()=>{};refresh=async()=>{};render=()=>{};historyReplace=()=>{};
  api=async(url,method)=>{calls.push([url,method]);return {id:'blank',kind:'sets',product:'',cards:[],completedSetsSourceId:'old'};};
  batchPanels=id=>id;
 `,c);
 await vm.runInContext('startWorkspace()',c);
 assert.equal(vm.runInContext('draft.id',c),'blank');
 assert.equal(vm.runInContext('resultsForProject()',c),'old');
 vm.runInContext("draft=null;state.jobs.push({projectId:'blank'});",c);
 await vm.runInContext('navigate()',c);
 assert.equal(vm.runInContext('draft.id',c),'old');
 assert.deepEqual(structuredClone(c.calls),[['/api/projects/old/refresh-completed-sets','POST']]);
});
