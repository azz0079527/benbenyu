import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
test('返回模块恢复策划中和未出图方案，旧关闭方案可找回且不写入其他模块',async()=>{
 const source=(await readFile(new URL('../public/app.js',import.meta.url),'utf8')).replace('await refresh();await navigate();','');const c=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},performance,crypto:globalThis.crypto,structuredClone});vm.runInContext(source,c);
 vm.runInContext(`state={projects:[{id:'planned',kind:'clothing',workspaceClosed:true,cards:[{id:'c'}],updatedAt:'2026-11-10T00:00:00Z'},{id:'running',kind:'clothing',cards:[],planningStatus:'running',planningStartedAt:'2026-11-10T01:00:00Z'},{id:'other',kind:'sets',cards:[]}],jobs:[],batches:[]};`,c);
 assert.equal(vm.runInContext('recentGeneratedProject("clothing").id',c),'running');vm.runInContext('state.projects.splice(1,1)',c);assert.equal(vm.runInContext('recentGeneratedProject("clothing").id',c),'planned');
 await vm.runInContext(`(async()=>{location={hash:'#clothing'};draft=state.projects[1];route='sets';save=async()=>{};api=async()=>({});refresh=async()=>{};render=()=>{};historyReplace=()=>{};await navigate();})()`,c);
 assert.equal(vm.runInContext('draft.id',c),'planned');assert.equal(vm.runInContext('draft.cards.length',c),1);assert.equal(vm.runInContext('planDrawerOpen',c),false);
});

test('服装策划切换模块后完成，不覆盖当前模块草稿',async()=>{
 const c=vm.createContext({document:{addEventListener(k,fn){if(k==='click')this.click=fn;}},crypto:globalThis.crypto,structuredClone});vm.runInContext(await readFile(new URL('../public/clothing.js',import.meta.url),'utf8'),c);
 let resolvePlan,requested;const gate=new Promise(r=>resolvePlan=r),started=new Promise(r=>requested=r);const original={id:'clothing',kind:'clothing',assetIds:['garment'],modelAssetId:'model',cards:[]};
 const ctx={draft:original,state:{projects:[]},save:async()=>{},render(){},toast(){},refresh:async()=>{},setDraft(p){ctx.draft=p},api:async()=>{requested();return gate},setPlanning(){}};
 c.ctx=ctx;vm.runInContext('bindClothing(ctx)',c);
 const pending=c.document.click({target:{closest(){return {dataset:{clothAction:'plan'}}}}});await started;
 ctx.draft={id:'other',kind:'sets',cards:[],product:'其他模块资料'};resolvePlan({...original,cards:[{id:'new'}],planningStatus:'ready'});await pending;assert.equal(ctx.draft.id,'other');assert.equal(ctx.draft.product,'其他模块资料');
});

