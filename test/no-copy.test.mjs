import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {copyGuidance,galleryPrompt,presetPlan,snapshotBatch} from '../lib/gallery.mjs';
test('无文案选项贯穿策划、预设和最终生图，并覆盖原有标题要求',async()=>{
 const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
 assert.ok(config.languages.includes('无文案'));
 assert.equal(config.languages[0],'简体中文');
 const p={id:'p',name:'杯子',product:'杯子',brief:'容量190ml',style:'自然',platform:'1688',market:'中国大陆',language:'无文案',assetIds:['a'],planningMode:'smart',count:1,ratio:'1:1',quality:'auto',executionMode:'quick',mode:'demo'};
 const plan=presetPlan(p,config);
 for(const prompt of [galleryPrompt(p),plan.globalVisualDirection,plan.cards[0].prompt,snapshotBatch(p,[{...plan.cards[0],prompt:'添加大标题和参数表格'}],{imageModel:'mock'}).jobs[0].prompt]){
  assert.ok(prompt.includes(copyGuidance(p)));
  assert.match(prompt,/仅生成纯图片，不添加标题、卖点文案、参数文字、尺寸标注、表格、装饰字母或水印/);
  assert.match(prompt,/保留参考商品本身真实存在的品牌标识和包装文字/);
 }
 assert.equal(copyGuidance({...p,language:'English'}),'');
 assert.doesNotMatch(galleryPrompt({...p,language:'简体中文'}),/无文案要求/);
});
