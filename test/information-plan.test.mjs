import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {specificationFacts,buildInformationPlan} from '../lib/information-plan.mjs';
import {galleryFields,presetPlan,structuredPlan,snapshotBatch} from '../lib/gallery.mjs';
import {visualReviewPrompt} from '../lib/visual-review.mjs';
const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url)));
const p={id:'p',kind:'sets',product:'商品',assetIds:['a','s'],assetPurposes:{s:'spec'},brief:'3. 适用人群\n建议喜欢500ml的用户\n\n5. 具体参数\n口径：42±1mm；高度：261±1mm；容量：190±10ml；重量：136±10g\n材质：钠钙玻璃\n温度范围：0℃～80℃',mainCount:0,detailCount:1,ratio:'1:1',mainRatio:'1:1',detailRatio:'3:4',quality:'auto',language:'简体中文',planningMode:'free',freeTypes:[{id:'d',typeId:'specs',count:1}]};
test('normalizes only parameter facts, preserving values, units and measurement tolerance',()=>{
 const facts=specificationFacts(p);
 assert.equal(facts.fields.length,6);assert.equal(facts.fields.find(f=>f.key==='height').value,'261±1mm');
 assert.deepEqual(facts.fields.filter(f=>f.kind==='dimension').map(f=>f.key),['diameter','height']);
 assert.ok(facts.fields.every(f=>f.source==='brief-parameters'));assert.deepEqual(facts.conflicts,[]);
 const plan=buildInformationPlan(p,{typeId:'specs'});assert.equal(plan.layout.mode,'annotated-product');assert.equal(plan.groups.attributes.length,4);
 assert.equal(plan.measurementNote,'尺寸为手工测量，以实物为准');
});
test('chooses layouts from available data across products, and never invents absent dimensions',()=>{
 const chair={...p,product:'椅子',brief:'5. 具体参数\n宽度：45cm；深度：50cm；高度：85cm'};
 const plan=buildInformationPlan(chair,{typeId:'specs',imgRatio:'1:1'});assert.equal(plan.groups.dimensions.length,3);assert.equal(plan.layout.ratio,'1:1');
 assert.ok(!plan.groups.dimensions.some(f=>f.key==='diameter'));
 const attributes=buildInformationPlan({...p,brief:'5. 具体参数\n容量：190ml；重量：136g'},{typeId:'specs'});assert.equal(attributes.layout.mode,'product-and-facts');
 const unknown=specificationFacts({...p,brief:'5. 具体参数\n高度：待确认；容量：建议500ml；口径：未提供'});assert.deepEqual(unknown.fields,[]);
 assert.deepEqual(specificationFacts({...p,brief:'5. 具体参数\n高度：500ml；容量：20cm；重量：30mm'}).fields,[]);
});
test('conflicts remain unresolved and SKU values never leak into another SKU',()=>{
 const multi={...p,multiSku:true,skus:[{id:'one',name:'规格 1',specs:'容量：510ml',assetIds:['a']},{id:'two',name:'规格 2',specs:'高度：18cm',assetIds:['b']}],brief:'5. 具体参数\n规格 1：容量：500ml\n规格 2：容量：470ml\n规格 10：容量：999ml'};
 const one=specificationFacts(multi,{skuIds:['one']});assert.equal(one.conflicts.length,1);assert.deepEqual(one.fields,[]);assert.deepEqual(one.conflicts[0].values,['500ml','510ml']);
 const two=specificationFacts(multi,{skuIds:['two']});assert.ok(two.fields.every(f=>f.skuId==='two'));assert.deepEqual(two.fields.map(f=>f.value),['470ml','18cm']);
 const all=buildInformationPlan({...multi,skus:multi.skus.map(s=>({...s,specs:''}))},{typeId:'specs',skuIds:['one','two']});assert.equal(all.layout.mode,'grouped-products');
});
test('smart, free composition and existing task generation share current information plans and targeted audit',()=>{
 const project={...p,...galleryFields(p,{},config)};
 const free=presetPlan(project,config);assert.equal(free.cards[0].informationPlan.purpose,'specification');
 const smart=structuredPlan({globalVisualDirection:'清楚表达',items:[{name:'商品尺寸',role:'了解大小',cateName:'规格参数图',prompt:'准确呈现参数',referenceImageNumbers:[1]}]},{...project,planningMode:'smart'},config);
 assert.equal(smart.cards[0].informationPlan.groups.dimensions.length,2);
 const old={...free.cards[0]};delete old.informationPlan;
 const job=snapshotBatch({...project,cards:[old]},[old],{}).jobs[0];assert.equal(job.task.informationPlan.version,1);assert.match(job.prompt,/容量、重量、材质、温度属于属性/);assert.match(job.prompt,/尺寸为手工测量，以实物为准/);
 assert.match(visualReviewPrompt(project,job),/尺寸线端点是否对应/);
 assert.equal(buildInformationPlan({...project,language:'无文案'},old).measurementNote,null);
 assert.equal(buildInformationPlan(project,{typeId:'scene',cateName:'场景主图'}).purpose,'usage');
 assert.equal(buildInformationPlan(project,{typeId:'scene',title:'尺寸合适的生活场景'}).purpose,'usage');
});
