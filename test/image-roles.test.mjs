import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {galleryPrompt,presetPlan,snapshotBatch,materialRenderingGuidance,imageRoleGuidance} from '../lib/gallery.mjs';
test('组图强调互补信息，玻璃渲染约束传入最终生图且不影响其他材质',async()=>{
 const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
 const p={id:'p',product:'透明纹理带柄高杯',material:'钠钙玻璃',brief:'容量500ml',style:'奶油餐桌，空杯',assetIds:['a'],platform:'抖音电商',market:'中国大陆',language:'简体中文',planningMode:'smart',count:4,ratio:'1:1',quality:'auto',mode:'demo'};
 assert.match(galleryPrompt(p),/至少有两项实质差异/);assert.match(galleryPrompt(p),/不增删替换/);
 assert.match(imageRoleGuidance({title:'纹理细节'}),/完整商品成为视觉主体/);assert.match(imageRoleGuidance({title:'餐桌场景'}),/保持空杯/);assert.match(imageRoleGuidance({title:'尺寸参数'}),/数值、单位/);
 const plan=presetPlan(p,config),jobs=snapshotBatch({...p,...plan},plan.cards,{imageModel:'mock'}).jobs;
 assert.ok(jobs.every(j=>j.prompt.includes('金属镀铬感')));
 assert.equal(materialRenderingGuidance({product:'棉布袋',brief:'纯棉'}),'');
});

test('常规细节与明确特写在策划、快捷方案及实际提交中保持不同层级',async()=>{
 const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
 const p={id:'detail-p',kind:'sets',product:'透明纹理杯',brief:'杯壁纹理与把手',style:'',assetIds:['a'],platform:'抖音电商',market:'中国大陆',language:'无文案',planningMode:'free',freeTypes:[{id:'d',typeId:'detail',count:1},{id:'m',typeId:'detail-main',count:1}],mainCount:1,detailCount:1,mainRatio:'1:1',detailRatio:'1:1',resolution:'1K',ratio:'1:1',quality:'auto',mode:'demo'};
 const prompt=galleryPrompt(p),plan=presetPlan(p,config);
 assert.doesNotMatch(prompt,/细节图负责局部特写|不要重复主图的完整商品居中摆拍/);
 assert.match(prompt,/不默认采用“大面积纹理墙/);
 assert.deepEqual(plan.cards.map(c=>c.cateName),['细节工艺图','细节特写']);
 assert.deepEqual(plan.cards.map(c=>c.outputKind),['detail','main']);
 for(const c of plan.cards){assert.match(c.prompt,/完整商品成为视觉主体/);assert.match(c.prompt,/用户指定纯微距/);}
 const jobs=snapshotBatch({...p,...plan},plan.cards,{}).jobs;
 for(const j of jobs){assert.ok(j.prompt.includes(j.task.prompt));assert.match(j.prompt,/连接结构、纹理/);assert.match(j.prompt,/不重新策划或随机改动/);assert.match(j.prompt,/不添加标题/);}
 assert.match(imageRoleGuidance({title:'纹理细节卖点主图',outputKind:'main'}),/不把卖点图等同于局部特写/);
 assert.match(imageRoleGuidance({title:'规格参数与材质'}),/仅展示用户明确提供的数值/);
});
