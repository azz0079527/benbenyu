import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {aplusModules} from '../lib/aplus.mjs';
import {galleryFields,presetPlan,structuredPlan,galleryPrompt,snapshotBatch} from '../lib/gallery.mjs';
const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
async function loadPageScripts(context){
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(html,/<script\b[^>]*src="\/boot\.js"/);
 const boot=await readFile(new URL('../public/boot.js',import.meta.url),'utf8');
 // Load static and awaited optional imports with module-local scope.
 for(const match of boot.matchAll(/\bimport(?:\s*\(\s*["'](\/[^"']+)["']\s*\)|\s+["'](\/[^"']+)["'])/g)){
  const file=match[1]||match[2];
  // This fixture renders the original A+ workspace, not the lab-only branch.
  if(file==='/sets-lab.js')continue;
  if(file==='/app.js')break;
  const script=(await readFile(new URL('../public'+file,import.meta.url),'utf8')).replace(/^export (?=function )/gm,'');
  vm.runInContext(`(()=>{\n${script}\n})();`,context,{filename:file});
 }
 for(const component of ['ShelfieReplica','ShelfieClothing','ShelfieTalents'])assert.ok(context[component],`${component} must load before app.js`);
 assert.match(boot,/await import\(["']\/app\.js["']\)/);
 const source=(await readFile(new URL('../public/app.js',import.meta.url),'utf8')).replace('await refresh();await navigate();','');
 vm.runInContext(source,context,{filename:'/app.js'});
}
test('A+策划经参考图归一化和批次提交后保留真实商品约束及本地出图设置',()=>{
 const assetIds=['spec-sheet','front','detail'];
 const p={id:'aplus-evidence',kind:'aplus',product:'夜灯',brief:'暖黄色发光外观，尺寸未提供',style:'',language:'无文案',ratio:'1:1',quality:'auto',...galleryFields({kind:'aplus',assetIds,assetPurposes:{'spec-sheet':'spec'},detailRatio:'3:2',resolution:'2K'}, {},config),assetIds};
 const requested=presetPlan(p,config).cards;
 const result=structuredPlan({globalVisualDirection:'奶油色系，标题与说明统一层级，各页改变景别',items:requested.map((c,i)=>({name:c.name,role:c.role,prompt:'展示可见外观，不补造未知结构',imgRatio:'61:25',referenceImageNumbers:i===0?[]:[2,3]}))},p,config);
 assert.ok(result.cards.every(c=>c.imgRatio==='3:2'&&c.size===config.sizes['3:2-2K']));
 assert.ok(result.cards.every(c=>JSON.stringify(c.referenceAssetIds)===JSON.stringify(['front','detail'])));
 assert.ok(result.cards.every(c=>JSON.stringify(c.referenceImageNumbers)===JSON.stringify([2,3])));
 const batch=snapshotBatch({...p,globalVisualDirection:result.globalVisualDirection},result.cards,{});
 assert.ok(batch.jobs.every(j=>JSON.stringify(j.assetIds)===JSON.stringify(['front','detail'])));
 assert.ok(batch.jobs.every(j=>j.prompt.includes('A+ 成品检查')&&j.prompt.includes('无文案要求')));
 assert.throws(()=>structuredPlan({globalVisualDirection:'统一视觉',items:requested.map(c=>({name:c.name,role:c.role,prompt:'商品图',referenceImageNumbers:[1]}))},p,config),/参数图不能作为生图参考/);
 assert.ok(galleryPrompt(p).includes('A+ 详情页策划要求'));
 assert.ok(!galleryPrompt({...p,kind:'sets'}).includes('A+ 详情页策划要求'));
});
test('A+ 模块保持独立类型，默认五页、全部十六页且均为详情页',()=>{
 assert.equal(aplusModules.length,16);
 const p={kind:'aplus',product:'收纳袋',brief:'尺寸为30×20cm',style:'简约',assetIds:['photo'],ratio:'1:1',quality:'auto',...galleryFields({kind:'aplus',assetIds:['photo']},{},config)};
 assert.equal(p.planningMode,'free');assert.equal(p.mainCount,0);assert.equal(p.detailCount,5);
 const defaults=presetPlan(p,config);assert.equal(defaults.cards.length,5);assert.ok(defaults.cards.every(c=>c.outputKind==='detail'));
 const full={...p,...galleryFields({kind:'aplus',assetIds:['photo'],freeTypes:aplusModules.map(m=>({id:m.id,typeId:m.id,count:1})),detailRatio:'3:2'},p,config)};
 assert.equal(full.detailCount,16);const plan=presetPlan(full,config);assert.equal(plan.cards.length,16);assert.ok(plan.cards.every(c=>c.outputKind==='detail'&&c.imgRatio==='3:2'));assert.match(galleryPrompt(full),/必须恰好 16 个任务/);
 const ai=structuredPlan({globalVisualDirection:'统一留白',items:aplusModules.map(m=>({name:m.name,role:m.goal,prompt:m.goal}))},full,config);assert.deepEqual(ai.cards.map(c=>c.cateName),aplusModules.map(m=>m.name));
 assert.throws(()=>galleryFields({kind:'aplus',freeTypes:[{typeId:'white',id:'bad',count:1}]},p,config),/专用模块/);
 const cleared=galleryFields({kind:'aplus',freeTypes:[]},p,config);assert.equal(cleared.detailCount,0);assert.throws(()=>presetPlan({...p,...cleared},config),/请选择/);
});
test('导航包含电商一级入口及两个二级入口，A+工作台展示专用模块',async()=>{
 const nodes={'#app':{className:'',innerHTML:''}};const context=vm.createContext({document:{addEventListener(){},querySelector(q){return nodes[q];}},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},console,performance,crypto:globalThis.crypto});await loadPageScripts(context);
 const p={id:'a',name:'A+测试',kind:'aplus',product:'收纳袋',material:'',brief:'30×20cm',style:'简约',assetIds:[],market:'中国大陆',platform:'淘宝 / 天猫',language:'简体中文',ratio:'1:1',quality:'auto',mode:'demo',cards:[],...galleryFields({kind:'aplus'},{},config)};
 context.fixture={config:{...config,aplusModules},settings:{},assets:[],jobs:[],batches:[],projects:[]};context.project=p;
 vm.runInContext('state=fixture;draft=project;route="aplus";shell()',context);
 assert.match(nodes['#app'].className,/page-sets page-aplus ecommerce-open/);assert.match(nodes['#app'].innerHTML,/电商模块二级目录/);assert.match(nodes['#app'].innerHTML,/href="#sets"/);assert.match(nodes['#app'].innerHTML,/href="#aplus"/);
 const html=vm.runInContext('workbench()',context);assert.match(html,/A\+详情页创作流程/);assert.match(html,/data-action="aplus-reset"/);assert.doesNotMatch(html,/studio-page-heading/);assert.equal((html.match(/data-action="aplus-toggle"/g)||[]).length,16);assert.match(html,/已选 5 个模块/);assert.doesNotMatch(html,/data-action="planning-tab"/);assert.doesNotMatch(html,/data-action="brief-tab"/);assert.match(html,/aplus-auto/);assert.match(html,/补充描述/);assert.match(html,/市场配置/);assert.match(html,/出图参数调节/);
});

test('A+补充要求保存并传入策划和最终生成任务',async()=>{const {snapshotBatch}=await import('../lib/gallery.mjs');const fields=galleryFields({kind:'aplus',assetIds:['photo'],aplusSupplement:'禁用红色背景'}, {},config);assert.equal(fields.detailRatio,'1:1');assert.equal(fields.executionMode,'confirm');assert.equal(galleryFields({kind:'aplus'},fields,config).aplusSupplement,'禁用红色背景');assert.equal(galleryFields({kind:'aplus',aplusSupplement:''},fields,config).aplusSupplement,'');const p={...fields,id:'p',product:'袋子',brief:'商品资料',style:'',kind:'aplus',assetIds:['photo'],ratio:'1:1',quality:'auto'};const plan=presetPlan(p,config);assert.match(galleryPrompt(p),/禁用红色背景/);assert.ok(plan.cards.every(c=>c.prompt.includes('禁用红色背景')));assert.ok(snapshotBatch(p,plan.cards,{}).jobs.every(j=>j.prompt.includes('禁用红色背景')));});

test('重置A+出图参数保留商品资料、已有方案与生成记录',async()=>{const source=(await readFile(new URL('../public/app.js',import.meta.url),'utf8')).replace('await refresh();await navigate();','');const c=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},performance,crypto:globalThis.crypto});vm.runInContext(source,c);c.fixture={config:{...config,aplusModules}};const p={id:'p',assetIds:['photo'],product:'杯子',brief:'500ml',cards:[{id:'card'}],globalVisualDirection:'已有统一指导',resolution:'4K',detailRatio:'3:4',executionMode:'auto',aplusSupplement:'旧要求'};c.project=p;vm.runInContext('state=fixture;resetAplusParameters(project)',c);assert.deepEqual(p.assetIds,['photo']);assert.equal(p.brief,'500ml');assert.equal(p.cards[0].id,'card');assert.equal(p.globalVisualDirection,'已有统一指导');assert.equal(p.resolution,'1K');assert.equal(p.detailRatio,'1:1');assert.equal(p.executionMode,'confirm');assert.equal(p.aplusSupplement,'');assert.equal(p.freeTypes.length,5);});
