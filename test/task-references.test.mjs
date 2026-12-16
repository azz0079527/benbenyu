import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localizeTaskReferences,productFidelityGuidance} from '../lib/task-references.mjs';
import {galleryFields,structuredPlan,normalizeTask,snapshotBatch,galleryPrompt} from '../lib/gallery.mjs';
import {applySkuRecommendation} from '../lib/sku.mjs';
import {explorationReviewPrompt} from '../lib/exploration.mjs';
const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
function project(){const b={id:'p',kind:'sets',product:'杯',brief:'规格1容量500ml；规格2容量470ml；规格3容量323ml',assetIds:['a','speca','b','specb','c'],assetPurposes:{speca:'spec',specb:'spec'},planningMode:'free',freeTypes:[{id:'x',typeId:'custom',name:'主图',outputKind:'main',count:1}],mainCount:1,detailCount:0,multiSku:true,skus:[{id:'one',name:'规格1',assetIds:['a']},{id:'two',name:'规格2',assetIds:['b']},{id:'three',name:'规格3',assetIds:['c']}]};return {...b,...galleryFields(b,{},config)};}
test('总素材1、3、5转换为任务1、2、3，局部编号保存后不重复转换',()=>{
 const p=project(),c={prompt:'参考图1、3、5各一只，严格还原参考图3。',description:'参考图5',role:'参考图1',referenceAssetIds:['a','b','c']};
 const out=localizeTaskReferences(c,p,{fromGlobal:true});assert.equal(out.prompt,'参考图1、2、3各一只，严格还原参考图2。');assert.equal(out.description,'参考图3');assert.equal(c.description,'参考图5');
 const saved=normalizeTask({...out,imgRatio:'1:1',skuIds:['one','two','three']},0,p,config);assert.equal(saved.referenceNumbering,'local');assert.equal(localizeTaskReferences(saved,p).prompt,out.prompt);
 const single=localizeTaskReferences({prompt:'仅参考图5，不替换参考图5的杯型',referenceAssetIds:['c']},p);assert.equal(single.prompt,'仅参考图1，不替换参考图1的杯型');
 assert.throws(()=>localizeTaskReferences({prompt:'参考图2',referenceAssetIds:['c']},p,{fromGlobal:true}),/未绑定/);
});
test('完整策划、SKU重新分配与实际提交使用相同转换规则，旧任务不被改写',()=>{
 const p=project();const plan=structuredPlan({globalVisualDirection:'自然',items:[{name:'三款图',role:'参考图1、3、5',prompt:'参考图1、3、5展示三款',skuIds:['one','two','three']}]},p,config);p.cards=plan.cards;
 assert.equal(plan.cards[0].prompt,'参考图1、2、3展示三款');
 const cards=applySkuRecommendation(p,{items:[{id:p.cards[0].id,skuIds:['one','two','three'],description:'参考图1、3、5',prompt:'参考图1、3、5'}]});assert.equal(cards[0].prompt,'参考图1、2、3');
 const legacy={...p.cards[0],referenceNumbering:undefined,prompt:'参考图1、3、5',description:'旧方案',role:'旧方案'};
 const {jobs}=snapshotBatch(p,[legacy],{});assert.equal(jobs[0].task.prompt,'参考图1、2、3');assert.equal(legacy.prompt,'参考图1、3、5');
 assert.deepEqual(jobs[0].assetIds,['a','b','c']);
 assert.match(jobs[0].prompt,/参考图1、2、3/);
 assert.doesNotMatch(jobs[0].prompt,/参考图1、3、5/);
 assert.match(jobs[0].prompt,/高宽比例/);
 assert.match(jobs[0].prompt,/持握[^。]*压扁拉长/);
 assert.match(galleryPrompt(p),/不要自行重排为逐图编号/);assert.match(galleryPrompt(p),/不把通用矩形框当默认识别/);
 assert.match(explorationReviewPrompt(p,plan),/不能把动作复杂化当作创新/);assert.equal(productFidelityGuidance({kind:'clothing'}),'');
});

test('AI混入参数图时保留参数文字而不绑定到生图；非法来源仍拒绝',()=>{
 const p={...project(),multiSku:false,skus:[],assetIds:['speca','a'],assetPurposes:{speca:'spec'}};
 const build=card=>structuredPlan({globalVisualDirection:'清晰展示',items:[{name:'参数图',role:'核对参考图1的参数',prompt:'参考图2展示杯型，参考图1提供容量500ml；参考图1、2保持资料一致。',...card}]},p,config);
 const plan=build({referenceImageNumbers:[1,2]});
 assert.deepEqual(plan.cards[0].referenceAssetIds,['a']);assert.equal(plan.cards[0].referenceNumbering,'local');
 assert.match(plan.cards[0].prompt,/容量500ml/);assert.match(plan.cards[0].prompt,/已提供的参数资料/);assert.match(plan.cards[0].prompt,/参考图1展示杯型/);assert.doesNotMatch(plan.cards[0].prompt,/参考图2/);
 assert.deepEqual(snapshotBatch({...p,cards:plan.cards},plan.cards,{}).jobs[0].assetIds,['a']);
 assert.deepEqual(build({referenceImageNumbers:[1]}).cards[0].referenceAssetIds,['a']);
 assert.deepEqual(build({referenceAssetIds:['speca','a']}).cards[0].referenceAssetIds,['a']);
 for(const card of [{referenceImageNumbers:[3]},{referenceImageNumbers:[1.5]},{referenceAssetIds:['other']}])assert.throws(()=>build(card));
 assert.throws(()=>normalizeTask({prompt:'保持商品',referenceAssetIds:['speca'],imgRatio:'1:1'},0,p,config),/参数图不能/);
});
