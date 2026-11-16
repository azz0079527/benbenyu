import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {galleryFields,presetPlan,structuredPlan,galleryPrompt} from '../lib/gallery.mjs';
test('主图与详情页按各自数量、比例、分辨率生成任务，保留手动卡片',async()=>{
 const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
 const p={kind:'sets',product:'杯子',brief:'容量190ml',style:'留白',assetIds:['product'],ratio:'1:1',quality:'auto',...galleryFields({mainCount:1,detailCount:5,mainRatio:'1:1',detailRatio:'3:4',resolution:'2K',globalImageModel:'chosen-model'}, {},config)};
 const local=presetPlan(p,config);assert.equal(local.cards.length,6);assert.equal(local.cards[0].outputKind,'main');assert.equal(local.cards[0].size,'2048x2048');assert.equal(local.cards[1].size,'1536x2048');assert.equal(local.cards.filter(c=>c.outputKind==='detail').length,5);assert.ok(local.cards.every(c=>c.model==='chosen-model'&&c.imgNum===1));assert.match(galleryPrompt(p),/其后 5 张/);
 const ai=structuredPlan({globalVisualDirection:'统一方向',items:Array.from({length:6},()=>({name:'图',role:'展示',prompt:'商品构图',imgRatio:'3:2',imgNum:3}))},p,config);assert.equal(ai.cards[0].imgRatio,'1:1');assert.equal(ai.cards[5].imgRatio,'3:4');assert.equal(ai.cards[5].imgNum,1);
 const defaults=galleryFields({mainCount:0,detailCount:0},{},config);assert.equal(defaults.mainCount,1);assert.equal(defaults.detailCount,3);const min=galleryFields({mainCount:0,detailCount:1},{},config);assert.equal(min.mainCount,0);assert.equal(min.detailCount,3);
 assert.throws(()=>presetPlan({...p,planningMode:'free',directionCounts:{poster:1}},config),/方向总数/);
 const category=presetPlan({...p,planningMode:'category',categoryTemplate:'glassware'},config);assert.equal(category.cards.length,6);
});

test('自由组合支持推荐与自定义类型，按选择顺序映射角色、数量和策划要求',async()=>{
 const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
 const b={planningMode:'free',freeTypes:[{id:'custom-1',typeId:'custom',name:'极光流光',goal:'蓝紫极光，保留原商品',outputKind:'detail',count:2},{id:'white-1',typeId:'white',count:1}],mainRatio:'1:1',detailRatio:'3:4',resolution:'4K'};
 const fields=galleryFields(b,{},config);assert.equal(fields.mainCount,1);assert.equal(fields.detailCount,2);assert.deepEqual(galleryFields({},fields,config).freeTypes,fields.freeTypes);
 const p={...fields,assetIds:['product'],ratio:'1:1',quality:'auto',style:'留白',product:'杯子',brief:'190ml',kind:'sets'};
 const plan=presetPlan(p,config);assert.equal(plan.cards.length,3);assert.equal(plan.cards[0].outputKind,'detail');assert.equal(plan.cards[0].size,'3072x4096');assert.equal(plan.cards[2].outputKind,'main');assert.equal(plan.cards[2].size,'4096x4096');assert.match(plan.cards[0].prompt,/蓝紫极光/);assert.match(galleryPrompt(p),/严格跟随所选方向顺序/);
 const ai=structuredPlan({globalVisualDirection:'蓝紫',items:Array.from({length:3},()=>({name:'图',role:'展示',prompt:'商品构图'}))},p,config);assert.equal(ai.cards[0].cateName,'极光流光');assert.equal(ai.cards[2].outputKind,'main');
 const empty=galleryFields({...b,freeTypes:[],mainCount:0,detailCount:0},fields,config);assert.equal(empty.freeTypes.length,0);assert.throws(()=>presetPlan({...p,...empty},config),/1–25/);
 assert.throws(()=>galleryFields({...b,freeTypes:[{typeId:'custom',name:'  '}]},{},config),/标题/);
 assert.throws(()=>galleryFields({...b,freeTypes:[{id:'x',typeId:'white'},{id:'x',typeId:'specs'}]},{},config),/重复/);
 assert.throws(()=>galleryFields({...b,freeTypes:[{typeId:'custom',name:'x',count:10},{typeId:'white',count:10},{typeId:'scene',count:10}]},{},config),/25/);
});
