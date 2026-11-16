import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {galleryPrompt,presetPlan,snapshotBatch} from '../lib/gallery.mjs';
test('1688用于策划、直出及最终生图，并保留采购信息的事实约束',async()=>{
 const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
 assert.ok(config.markets['中国大陆'].includes('1688'));
 const p={id:'p',name:'杯子',product:'杯子',brief:'容量190ml',style:'自然',platform:'1688',market:'中国大陆',language:'简体中文',assetIds:['a'],planningMode:'smart',count:1,ratio:'1:1',quality:'auto',executionMode:'quick',mode:'demo'};
 for(const prompt of [galleryPrompt(p),presetPlan(p,config).cards[0].prompt,snapshotBatch(p,presetPlan(p,config).cards,{imageModel:'mock'}).jobs[0].prompt]){
  assert.match(prompt,/批发、企业采购/);assert.match(prompt,/起订量、价格/);assert.match(prompt,/仅在用户明确提供时展示/);assert.match(prompt,/用户明确的需求、选定风格和出图类型优先/);
 }
 assert.doesNotMatch(galleryPrompt({...p,platform:'小红书'}),/面向批发、企业采购/);
});
