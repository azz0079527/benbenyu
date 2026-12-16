import {workspaceContext} from './helpers/workspace-context.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {skuFields,requireSkuCoverage,requireSkuImages,skuPlanning,skuRecommendationPrompt,applySkuRecommendation,skuRewritePrompt,applySkuRewrite} from '../lib/sku.mjs';
import {galleryFields,presetPlan,structuredPlan,snapshotBatch,normalizeTask} from '../lib/gallery.mjs';
const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
const raw={id:'p',kind:'sets',name:'多规格杯',product:'杯',brief:'共用树皮纹',assetIds:['a','b','spec'],assetPurposes:{spec:'spec'},multiSku:true,skus:[{id:'clear',name:'透明500ml',assetIds:['a'],specs:'容量500ml',material:'纳钙玻璃'},{id:'grey',name:'烟灰350ml',assetIds:['b'],specs:'容量350ml'}],mainCount:1,detailCount:3,ratio:'1:1',quality:'auto',style:'自然风',market:'中国大陆',platform:'淘宝',language:'简体中文',mode:'demo'};
const project=()=>({...raw,...galleryFields(raw,{},config)});
test('SKU绑定清理参数图，缺图和重复ID被阻止',()=>{
 const p=project();assert.equal(p.skus.length,2);
 const fields=skuFields({...p,skus:[{id:'x',name:'x',assetIds:['spec','unknown']}]});assert.deepEqual(fields.skus[0].assetIds,[]);
 assert.throws(()=>requireSkuImages({...p,skus:fields.skus}),/绑定/);
 assert.throws(()=>skuFields({...p,skus:[p.skus[0],p.skus[0]]}),/重复/);
 assert.match(skuPlanning(p),/整套覆盖全部SKU/);
});
test('默认方案覆盖整套，逐图改选只传对应原图与参数，历史快照保留绑定',()=>{
 const p=project();Object.assign(p,presetPlan(p,config));
 assert.deepEqual(p.cards[0].skuIds,['clear','grey']);
 assert.deepEqual(p.cards[1].skuIds,['clear']);
 const c=normalizeTask({...p.cards[1],skuIds:['grey'],referenceAssetIds:['a']},1,p,config);
 assert.deepEqual(c.referenceAssetIds,['b']);p.cards[1]=c;
 c.skuNeedsRewrite=false;c.planSkuIds=[...c.skuIds];const {jobs,batch}=snapshotBatch(p,[c],{});
 assert.deepEqual(jobs[0].assetIds,['b']);assert.doesNotMatch(jobs[0].prompt,/烟灰350ml/);assert.match(jobs[0].prompt,/只展示对应参考的已选款式/);assert.doesNotMatch(jobs[0].prompt,/容量350ml/);assert.ok(!jobs[0].prompt.includes('容量500ml'));
 assert.deepEqual(batch.snapshot.skus,p.skus);assert.deepEqual(jobs[0].task.skuIds,['grey']);
 p.skus[1].specs='后续修改';assert.equal(batch.snapshot.skus[1].specs,'容量350ml');
 assert.throws(()=>requireSkuCoverage(p,[{title:'细节',skuIds:['clear']}]),/烟灰350ml/);
 assert.throws(()=>requireSkuCoverage(p,[{title:'细节',skuIds:[]}]),/至少/);
});
test('AI逐图SKU分配保持，遗漏和未知SKU被阻止',()=>{
 const p=project(),items=[['clear','grey'],['clear'],['grey'],['clear']].map((skuIds,i)=>({name:'图'+i,role:'目的',prompt:'本图内容',skuIds}));
 const result=structuredPlan({globalVisualDirection:'统一视觉',items},p,config);
 assert.deepEqual(result.cards[2].referenceAssetIds,['b']);
 assert.throws(()=>structuredPlan({globalVisualDirection:'统一视觉',items:items.map(c=>({...c,skuIds:['clear']}))},p,config),/尚未覆盖/);
 assert.throws(()=>normalizeTask({...items[0],skuIds:['bad']},0,p,config),/不存在/);
});
async function skuWorkspace(){
 const handlers={};
 const context=await workspaceContext({document:{addEventListener(type,fn){(handlers[type]??=[]).push(fn)}}});
 return {context,handlers};
}
function changeControl(handlers,attrs){
 const target={matches:()=>false,closest:()=>null,dataset:{},id:'',hasAttribute:()=>false,...attrs};
 for(const fn of handlers.change)fn({target});
}
function toggle(handlers,checked){
 changeControl(handlers,{checked,hasAttribute:key=>key==='data-multi-sku'});
}
test('多SKU编辑与逐图选择真实渲染，单款商品不展示多SKU卡片',async()=>{
 const {context,handlers}=await skuWorkspace();
 const p=project();Object.assign(p,presetPlan(p,config));context.project=p;context.fixture={config,assets:[{id:'a',url:'/a',name:'透明',source:'upload'},{id:'b',url:'/b',name:'烟灰',source:'upload'}],settings:{},jobs:[],batches:[],projects:[p]};
 vm.runInContext('state=fixture;draft=project;route="sets"',context);
 const compact=vm.runInContext('setsWorkbench()',context);assert.ok(compact.includes('管理 SKU'));assert.ok(!compact.includes('data-sku-field="specs"'));
 vm.runInContext('skuDrawerProjectId=draft.id',context);
 const html=vm.runInContext('setsWorkbench()+planDrawer()',context);for(const text of ['data-multi-sku','data-sku-field="specs"','data-sku-image="clear"','data-task-sku=','所选任务已覆盖全部','aria-modal="false"'])assert.ok(html.includes(text),text);
 const picker=vm.runInContext('skuTaskPicker(draft.cards[0])',context);assert.ok(picker.includes('烟灰350ml'));
 vm.runInContext('draft.multiSku=false',context);assert.equal(vm.runInContext('skuTaskPicker(draft.cards[0])',context),'');
});
test('反复切换多 SKU 保留确认模式，保存回填与抽屉状态一致',async()=>{
 const {context,handlers}=await skuWorkspace();
 context.project={...project(),cards:[],multiSku:false,executionMode:'confirm'};context.fixture={config,settings:{imageModel:''}};
 vm.runInContext('state=fixture;draft=project;route="sets";render=()=>{};markDirty=()=>{dirty=true}',context);
 for(const enabled of [true,false,true,false]){
  toggle(handlers,enabled);
  assert.equal(context.project.multiSku,enabled);assert.equal(context.project.executionMode,'confirm');
  const html=vm.runInContext('planningControls(draft)',context);
  assert.doesNotMatch(html,/data-field="executionMode"/);
  const panel=vm.runInContext('skuPanel(draft)',context);assert.equal(panel.includes('管理 SKU'),enabled);
  assert.equal(/data-multi-sku[^>]*\schecked/.test(panel),enabled);
  const fields=galleryFields(context.project,{},config);assert.equal(fields.executionMode,'confirm');
  context.project={...context.project,...JSON.parse(JSON.stringify(fields))};context.project.cards=[];vm.runInContext('draft=project',context);
 }
 assert.equal(vm.runInContext('skuDrawer(draft)',context),'');
});
test('智能推荐同步完整任务与参考图，保留任务设置，拒绝遗漏和错误标识',()=>{
 const p=project();Object.assign(p,presetPlan(p,config));
 assert.match(skuRecommendationPrompt(p),/同步更新/);
 const out={items:p.cards.map((c,i)=>({id:c.id,skuIds:i%2?['clear']:['grey'],description:'新构图',prompt:'新的画面描述'}))};
 const cards=applySkuRecommendation(p,out);
 assert.deepEqual(cards[0].referenceAssetIds,['b']);assert.equal(cards[0].prompt,'新的画面描述');
 assert.equal(cards[0].id,p.cards[0].id);assert.equal(cards[0].imgRatio,p.cards[0].imgRatio);assert.equal(cards[0].selected,p.cards[0].selected);
 assert.throws(()=>applySkuRecommendation(p,{items:out.items.map(c=>({...c,skuIds:['clear']}))}),/尚未覆盖/);
 assert.throws(()=>applySkuRecommendation(p,{items:out.items.map(c=>({...c,id:'wrong'}))}),/标识/);
});
test('手动改SKU标记待更新，保留原文直到重写完成，不再追加冲突规则',async()=>{
 const {context,handlers}=await skuWorkspace();
 const p=project();Object.assign(p,presetPlan(p,config));p.cards[0].skuIds=['clear'];p.cards[0].prompt='生成淘宝海报。仅展示3A款一只，外观依据商品参考图1。本图唯一重点是树皮纹。';
 context.project=p;vm.runInContext('draft=project;render=()=>{};markDirty=()=>{dirty=true}',context);
 const change=checked=>changeControl(handlers,{checked,dataset:{taskSku:p.cards[0].id,id:'grey'}});
 p.cards[0].planSkuIds=['clear'];
 const old=p.cards[0].prompt;change(true);assert.deepEqual([...p.cards[0].referenceAssetIds],['a','b']);assert.equal(p.cards[0].skuNeedsRewrite,true);assert.equal(p.cards[0].prompt,old);assert.match(vm.runInContext('skuTaskPicker(draft.cards[0])',context),/更新该图方案/);
 assert.throws(()=>snapshotBatch(p,[p.cards[0]],{}),/先更新/);
 change(false);assert.deepEqual([...p.cards[0].referenceAssetIds],['a']);assert.equal(p.cards[0].prompt,old);assert.ok(!old.includes('【当前展示 SKU】'));
 assert.equal(p.cards[0].skuNeedsRewrite,false);assert.doesNotMatch(vm.runInContext('skuTaskPicker(draft.cards[0])',context),/更新该图方案/);
 assert.equal(normalizeTask(p.cards[0],0,p,config).skuNeedsRewrite,false);
 change(true);assert.equal(p.cards[0].skuNeedsRewrite,true);change(false);assert.equal(p.cards[0].skuNeedsRewrite,false);
 // Reference changes still invalidate the plan, even after reverting the checkbox list.
 vm.runInContext('syncTaskSkuText(draft.cards[0],draft,true)',context);
 change(true);change(false);assert.equal(p.cards[0].skuNeedsRewrite,true);
 assert.equal(normalizeTask(p.cards[0],0,p,config).skuBindingChanged,true);
});
test('按指定SKU重写整张方案，替换原文不影响其他卡片，旧补丁方案不能直接生成',()=>{
 const p=project();Object.assign(p,presetPlan(p,config));const c=p.cards[0];c.skuNeedsRewrite=true;c.prompt='仅展示规格1一只，500ml。';
 assert.match(skuRewritePrompt(p,c),/完整重写/);assert.match(skuRewritePrompt(p,c),/未知参数不标注/);
 const updated=applySkuRewrite(c,{description:'两款杯在桌面错落展示',prompt:'按参考图1和2分别展示两款杯，保留餐食氛围。'});
 assert.equal(updated.skuNeedsRewrite,false);assert.deepEqual(updated.planSkuIds,c.skuIds);assert.ok(!updated.prompt.includes('仅展示规格1'));assert.equal(c.prompt,'仅展示规格1一只，500ml。');
 assert.throws(()=>applySkuRewrite(c,{description:'新构图',prompt:'旧描述【当前展示 SKU】'}),/完整重写/);
 const legacy=normalizeTask({...c,skuNeedsRewrite:false,prompt:'原文【当前展示 SKU】新款式'},0,p,config);assert.equal(legacy.skuNeedsRewrite,true);
});

async function boundCards(){
 const {context,handlers}=await skuWorkspace();
 const p=project();Object.assign(p,presetPlan(p,config));
 p.cards[1].prompt='仅展示透明500ml款';
 context.project=p;
 vm.runInContext('draft=project;render=()=>{};markDirty=()=>{dirty=true}',context);
 function save(){
  const saved=JSON.parse(JSON.stringify(context.project));
  Object.assign(saved,galleryFields(saved,{},config));
  saved.cards=saved.cards.map((c,i)=>normalizeTask(c,i,saved,config));
  context.project=saved;
  vm.runInContext('draft=project',context);
  return saved;
 }
 return {p,handlers,save};
}
test('关闭、保存、重开均保留逐图绑定，单款不会扩充为全部参考图',async()=>{
 const {p,handlers,save}=await boundCards();
 const original=structuredClone(p.cards);
 for(let i=0;i<2;i++){
  toggle(handlers,false);
  const off=save();
  assert.deepEqual(off.cards.map(c=>c.referenceAssetIds),original.map(c=>c.referenceAssetIds));
  assert.ok(off.cards.every(c=>!c.skuIds.length));
  assert.deepEqual(snapshotBatch(off,[off.cards[1]],{}).jobs[0].assetIds,['a']);
  toggle(handlers,true);
  const on=save();
  for(const [index,c] of on.cards.entries()){
   assert.deepEqual(c.skuIds,original[index].skuIds);
   assert.deepEqual(c.referenceAssetIds,original[index].referenceAssetIds);
   assert.equal(c.prompt,original[index].prompt);
   assert.equal(c.skuNeedsRewrite,false);
  }
 }
});
test('关闭开关不能绕过未完成的换款，重新选择时保留待更新状态',async()=>{
 const {p,handlers,save}=await boundCards();
 changeControl(handlers,{checked:true,dataset:{taskSku:p.cards[1].id,id:'grey'}});
 toggle(handlers,false);
 const off=save();
 assert.throws(()=>snapshotBatch(off,[off.cards[1]],{}),/更新|重新策划/);
 toggle(handlers,true);
 const on=save();
 assert.deepEqual(on.cards[1].skuIds,['clear','grey']);
 assert.equal(on.cards[1].skuNeedsRewrite,true);
 assert.equal(on.cards[2].skuNeedsRewrite,false);
});
test('关闭期间更换参考图须复核，不能将旧提示词发给不同商品',async()=>{
 const {handlers,save}=await boundCards();
 toggle(handlers,false);
 const off=save();
 off.cards[1].referenceAssetIds=['b'];
 const edited=save();
 assert.throws(()=>snapshotBatch(edited,[edited.cards[1]],{}),/更新|重新策划/);
 toggle(handlers,true);
 const on=save();
 assert.equal(on.cards[1].skuNeedsRewrite,true);
 assert.deepEqual(on.cards[1].referenceAssetIds,['a']);
});
test('停用期间移除款式，重新开启后不自动替换成另一款',async()=>{
 const {handlers,save}=await boundCards();
 toggle(handlers,false);
 const off=save();
 off.skus=off.skus.filter(s=>s.id!=='clear');
 toggle(handlers,true);
 const restored=save();
 assert.deepEqual(restored.cards[1].skuIds,[]);
 assert.deepEqual(restored.cards[1].referenceAssetIds,[]);
 assert.equal(restored.cards[1].skuNeedsRewrite,true);
 assert.deepEqual(restored.cards[2].skuIds,['grey']);
 assert.equal(restored.cards[2].skuNeedsRewrite,false);
});
test('手动清空的选择不会因反复开关变为全选',async()=>{
 const {p,handlers,save}=await boundCards();
 changeControl(handlers,{checked:false,dataset:{taskSku:p.cards[1].id,id:'clear'}});
 toggle(handlers,false);
 const off=save();
 assert.deepEqual(off.cards[1].pausedSkuIds,[]);
 assert.throws(()=>snapshotBatch(off,[off.cards[1]],{}),/更新|重新策划/);
 toggle(handlers,true);
 assert.deepEqual(save().cards[1].skuIds,[]);
});
