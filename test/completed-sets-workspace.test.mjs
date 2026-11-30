import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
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
 const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const navigate=source.slice(source.indexOf('async function refreshCompletedSetsProject('),source.indexOf('\nasync function withBusy'));
 const results=source.slice(source.indexOf('function resultsForProject(){'),source.indexOf('\n',source.indexOf('function resultsForProject(){')));
 const c=vm.createContext({structuredClone});
 vm.runInContext(`let state={projects:[{id:'old',kind:'sets',cards:[{}]}],jobs:[],batches:[]},draft=null,route='home',busy=false,pickerItems=null,names={sets:'电商套图'},analysisRuns=new Map(),planningProjects=new Set();let briefTab,planDrawerOpen,customMaterialOpen,filter,dirty,planningPending;const location={hash:'#sets/old'};let calls=0;async function save(){}async function refresh(){}function render(){}function historyReplace(){}async function api(){calls++;return {id:'blank',kind:'sets',product:'',cards:[],completedSetsSourceId:'old'};}function batchPanels(id){return id;}function analysisReturnProject(){return null;}function recentGeneratedProject(){return null;}`,c);
 vm.runInContext(source.slice(source.indexOf('function setsRestoredBatch(){'),source.indexOf('function resultsForProject(){'))+'\n'+navigate+'\n'+results,c);
 await vm.runInContext('navigate({refreshCompleted:true})',c);
 assert.equal(vm.runInContext('draft.id',c),'blank');assert.equal(vm.runInContext('resultsForProject()',c),'old');
 vm.runInContext("draft=null;state.jobs.push({projectId:'blank'});",c);
 await vm.runInContext('navigate()',c);
 assert.equal(vm.runInContext('draft.id',c),'old');assert.equal(vm.runInContext('calls',c),1);
 assert.ok(source.includes('await navigate({refreshCompleted:true})'));
});
