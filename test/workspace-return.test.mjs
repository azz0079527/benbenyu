import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
async function fixture(){const source=(await readFile(new URL('../public/app.js',import.meta.url),'utf8')).replace('await refresh();await navigate();','');const c=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},performance,crypto:globalThis.crypto,structuredClone});vm.runInContext(source,c);vm.runInContext(`location={hash:'#aplus'};historyReplace=()=>{};refresh=async()=>{};save=async()=>{};render=()=>{};state={projects:[{id:'blank',kind:'aplus'},{id:'old',kind:'aplus'},{id:'current',kind:'aplus'},{id:'sets',kind:'sets'}],jobs:[{projectId:'old',status:'succeeded',createdAt:'2026-11-08'},{projectId:'current',status:'running',createdAt:'2026-11-09'},{projectId:'sets',status:'running',createdAt:'2026-11-10'}],batches:[]};`,c);return c;}
test('返回模块恢复已提交企划并显示结果，切换不重建或重提任务',async()=>{const c=await fixture();await vm.runInContext('navigate()',c);assert.equal(vm.runInContext('draft.id',c),'current');assert.equal(vm.runInContext('aplusResultTab',c),'results');vm.runInContext("api=async()=>({generated:true});location.hash='#sets';",c);await vm.runInContext('navigate()',c);assert.equal(vm.runInContext('draft.id',c),'sets');vm.runInContext("location.hash='#aplus'",c);await vm.runInContext('navigate()',c);assert.equal(vm.runInContext('draft.id',c),'current');assert.equal(vm.runInContext('state.jobs.length',c),3);});
test('完成和失败记录仍可恢复；明确打开历史企划不被最近记录覆盖',async()=>{const c=await fixture();vm.runInContext("state.jobs[1].status='failed'",c);await vm.runInContext('navigate()',c);assert.equal(vm.runInContext('draft.id',c),'current');vm.runInContext("api=async()=>({generated:true});location.hash='#aplus/old'",c);await vm.runInContext('navigate()',c);assert.equal(vm.runInContext('draft.id',c),'old');});

test('重置后返回空白企划，不恢复旧生图资料；后续新生图仍可恢复',async()=>{
 const c=await fixture();
 vm.runInContext(`state.projects.push({id:'reset',kind:'aplus',workspaceReset:true,createdAt:'2026-11-10',product:'',brief:'',style:'',assetIds:[],cards:[]});api=async()=>({generated:false});`,c);
 await vm.runInContext('navigate()',c);
 assert.equal(vm.runInContext('draft.id',c),'reset');
 vm.runInContext("location.hash='#sets'",c);await vm.runInContext('navigate()',c);
 vm.runInContext("location.hash='#aplus'",c);await vm.runInContext('navigate()',c);
 assert.equal(vm.runInContext('draft.id',c),'reset');
 assert.equal(vm.runInContext('draft.product',c),'');
 assert.equal(vm.runInContext('state.jobs.length',c),3);
 vm.runInContext("state.projects.push({id:'newer',kind:'aplus'});state.jobs.push({projectId:'newer',status:'succeeded',createdAt:'2026-11-11'});draft=null",c);
 await vm.runInContext('navigate()',c);assert.equal(vm.runInContext('draft.id',c),'newer');
});
