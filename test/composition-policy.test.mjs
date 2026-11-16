import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {galleryFields,galleryPrompt,structuredPlan,snapshotBatch,imageRoleGuidance} from '../lib/gallery.mjs';
import {skuRewritePrompt} from '../lib/sku.mjs';
import {explorationReviewPrompt} from '../lib/exploration.mjs';
const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
const base={id:'p',kind:'sets',product:'紫脚透明杯',brief:'杯脚紫色；容量未提供',assetIds:['a'],style:'',platform:'小红书',market:'中国大陆',language:'无文案',mainCount:1,detailCount:3,mainRatio:'1:1',detailRatio:'3:4',ratio:'1:1',mode:'demo'};
function project(extra={}){const b={...base,...extra};return {...b,...galleryFields(b,{},config)};}

test('智能组图按资料分工，自由组合保留类型及自定义要求；执行阶段不重新策划',()=>{
 const smart=project({planningMode:'smart'}),smartPrompt=galleryPrompt(smart);
 assert.match(smartPrompt,/商品真实信息与外观 > 用户明确要求/);
 assert.match(smartPrompt,/没有数值参数时不为凑模块强行生成参数页/);
 assert.match(smartPrompt,/保留用户指定的总张数、主图\/详情页数量及比例/);
 const free=project({planningMode:'free',freeTypes:[{id:'p',typeId:'poster',count:1},{id:'c',typeId:'custom',name:'纹理庆祝创意',goal:'纯紫背景，商品居中，不用局部放大',outputKind:'main',count:1}]});
 const prompt=galleryPrompt(free);
 assert.match(prompt,/严格保留选定类型、顺序、数量/);assert.match(prompt,/自定义名称是任务方向/);
 const plan=structuredPlan({globalVisualDirection:'庆祝主题，紫色背景',items:[{name:'纹理营销海报',role:'突出紫脚',prompt:'商品居中，紫色背景',referenceImageNumbers:[1]},{name:'纹理庆祝创意',role:'不放大',prompt:'纯紫背景，商品居中，不用局部放大',referenceImageNumbers:[1]}]},free,config);
 assert.equal(plan.cards[1].typeId,'custom');
 assert.match(imageRoleGuidance(plan.cards[0]),/第一眼视觉主题/);
 assert.match(imageRoleGuidance(plan.cards[1]),/按自定义方向/);
 const original=structuredClone(plan);
 const jobs=snapshotBatch({...free,...plan},plan.cards,{}).jobs;
 assert.deepEqual(plan,original);
 assert.equal(jobs[1].task.prompt,'纯紫背景，商品居中，不用局部放大');
 for(const j of jobs){assert.match(j.prompt,/执行以下已确认单图方案/);assert.match(j.prompt,/不重新策划或随机改动/);assert.match(j.prompt,/不添加标题/);assert.doesNotMatch(j.prompt,/提交前内部检查/);}
});

test('按选定类型而非描述中的附带词分配职责，更新和探索继续遵守共享规则',()=>{
 assert.match(imageRoleGuidance({cateName:'营销主图海报',title:'纹理与餐桌'}),/第一眼视觉主题/);
 assert.match(imageRoleGuidance({cateName:'卖点主图',description:'杯身纹理细节与尺寸'}),/购买理由/);
 assert.match(imageRoleGuidance({cateName:'场景主图',title:'营销用杯'}),/使用关系/);
 assert.match(imageRoleGuidance({cateName:'规格参数图',title:'配色卖点'}),/准确说明参数/);
 const p=project({multiSku:true,skus:[{id:'s',name:'紫脚款',assetIds:['a'],specs:''}]}),card={id:'c',title:'营销图',skuIds:['s'],referenceAssetIds:['a'],prompt:'旧构图'};
 for(const s of [galleryPrompt(p),skuRewritePrompt(p,card),explorationReviewPrompt(p,{cards:[card],globalVisualDirection:'庆祝'})]){
  assert.match(s,/规则优先级/);assert.match(s,/不把主题色限制为少量点缀|色彩面积与深浅由本图目的决定/);
  assert.match(s,/营销主题是否仍可感知/);assert.match(s,/不把营销海报改成生活场景摆拍|选择小红书不等于所有类型必须生活分享封面/);
 }
});
