import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
test('服装工作台精简为素材、模特、场景与出图设置，重置创建空白企划并保留历史',async()=>{
 const source=await readFile(new URL('../public/clothing.js',import.meta.url),'utf8');const listeners={};
 const c=vm.createContext({document:{addEventListener(k,fn){(listeners[k]||=[]).push(fn);}},crypto:globalThis.crypto});vm.runInContext(source,c);
 let saves=0,renders=0;const state={assets:[],jobs:[],projects:[],settings:{},config};
 const ctx={galleryToolbar:()=>'',galleryContent:()=>'',draft:{id:'old',kind:'clothing',product:'针织开衫',assetIds:[],modelAssetId:'',cards:[],ratio:'3:4',brief:'针织纹理',style:'自然光',market:Object.keys(config.markets)[0],platform:'',language:config.languages[0]},state,esc:v=>String(v??''),field:(a,b)=>'<label>'+a+b+'</label>',select:(k,o,v)=>'<select data-field="'+k+'">'+o.map(x=>'<option>'+x+'</option>').join('')+'</select>',btn:(a,label)=>'<button data-action="'+a+'">'+label+'</button>',materialField:()=>'<input data-field="material">',styleExploration:()=>'<button data-action="visual-analyze">AI帮写</button>',analysisLabel:()=>'',modelConnectionStatus:()=>'',markDirty(){},render(){renders++},save:async()=>{saves++},newProject:async kind=>{ctx.draft={id:'new',kind,product:'',brief:'',style:'',assetIds:[],modelAssetId:'',cards:[],ratio:'3:4'}},withBusy:async fn=>fn(),toast(){}};
 state.settings.imageModel='gpt-image-2';
 c.ctx=ctx;const html=vm.runInContext('clothingWorkbench(ctx)',c);for(const text of ['重置参数','data-field="resolution"','data-field="globalImageModel"'])assert.ok(html.includes(text),text);
 assert.doesNotMatch(html,/data-field="quality"|生成质量|跟随全局模型/);
 assert.match(html,/<option value="gpt-image-2" selected>/);
 for(const text of ['服装资料','风格描述','data-action="analyze"','data-action="visual-analyze"','data-field="market"','data-field="platform"','data-field="language"'])assert.ok(!html.includes(text),text);vm.runInContext('bindClothing(ctx)',c);ctx.draft.cards=[{id:'scene'}];for(const fn of listeners.input)fn({target:{dataset:{field:'resolution'}}});assert.equal(ctx.draft.clothingStale,true);
 state.jobs.push({id:'historical'});await vm.runInContext('resetClothing()',c);assert.equal(ctx.draft.id,'new');assert.equal(ctx.draft.product,'');assert.equal(ctx.draft.modelAssetId,'');assert.equal(ctx.draft.workspaceReset,true);assert.equal(state.jobs.length,1);assert.equal(saves,1);assert.equal(renders,1);
});

test('服装方案放入独立策划抽屉，主区域保留创作结果',async()=>{
 const c=vm.createContext({document:{addEventListener(){}},crypto:globalThis.crypto});vm.runInContext(await readFile(new URL('../public/clothing.js',import.meta.url),'utf8'),c);
 const ctx={draft:{id:'p',kind:'clothing',cards:[{id:'scene',title:'棚拍',prompt:'自然站姿',selected:true,imgRatio:'3:4',size:'768x1024',imgNum:1}],globalVisualDirection:'自然光',assetIds:[],ratio:'3:4'},state:{config,settings:{},assets:[],projects:[],jobs:[]},esc:v=>String(v??''),field:(a,b)=>a+b,btn:(a,t)=>'<button data-action="'+a+'">'+t+'</button>',select:()=>'',materialField:()=>'',styleExploration:()=>'',analysisLabel:()=>'',modelConnectionStatus:()=>'',galleryToolbar:()=>'',galleryContent:()=>'<div>创作结果区域</div>'};
 c.ctx=ctx;ctx.planDrawer=()=>c.ShelfieClothing.drawer(ctx,true);const html=c.ShelfieClothing.workbench(ctx);assert.match(html,/data-action="open-plan-drawer"/);assert.match(html,/class="plan-drawer cloth-plan-drawer is-open"/);assert.match(html,/data-cloth-action="add-scene"/);assert.match(html,/data-cloth-action="generate"/);assert.match(html,/data-card="scene"/);assert.ok(html.indexOf('创作结果区域')<html.indexOf('id="plan-drawer"'));assert.match(c.ShelfieClothing.drawer(ctx,false),/aria-labelledby="plan-drawer-title" hidden/);
 ctx.draft.planningStatus='running';assert.match(c.ShelfieClothing.drawer(ctx,true),/正在策划服装场景/);
});

