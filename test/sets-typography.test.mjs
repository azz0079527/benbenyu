import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {galleryPrompt,structuredPlan,snapshotBatch} from '../lib/gallery.mjs';
import {visualStylePromptV2} from '../lib/visual-directions.mjs';
import {skuRewritePrompt,skuRecommendationPrompt} from '../lib/sku.mjs';
import {marketingReviewPrompt} from '../lib/marketing-review.mjs';
import {compileImageExecution} from '../lib/image-execution.mjs';

const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url)));
const p={kind:'sets',id:'p',setsCopyWorkflow:true,product:'收纳盒',assetIds:['a'],style:'',brief:'',language:'简体中文',planningMode:'smart',count:1,ratio:'1:1',quality:'auto'};
const main='主标题排版：中粗宋体，深蓝，字高约占画布宽度7%，右上右对齐，距右8%，单行。';
const sub='副标题排版：常规宋体，灰蓝，字高约占画布宽度4%，主标题下方右对齐，间隔半字。';
const copy={headline:'手边小物各归其位',subheadline:'分格收纳更清楚',paramText:''};
function plan(project=p,lockedCopy=copy){
 const item={name:'桌面收纳',role:'查看分格',typeId:'poster',cateName:'营销主图',referenceImageNumbers:[1],
  prompt:['商品偏左，右侧自然留白。',main,sub].join('\n'),lockedCopy};
 return structuredPlan({globalVisualDirection:'宋体，深蓝色',items:[item]},project,config).cards[0];
}
test('视觉方向只定整体风格，逐图策划要求独立可编辑的两行相对排版',()=>{
 assert.match(visualStylePromptV2(p),/整体文字气质，具体颜色、字体、字重、位置、大小和版式交逐图策划/);
 const prompt=galleryPrompt(p);
 for(const text of ['主标题排版：','副标题排版：','字高约占画布宽度的具体百分比','距边缘的比例','可用行宽和换行方式','主副标题间距','手机可读'])assert.ok(prompt.includes(text));
 for(const other of [{...p,language:'无文案'},{...p,kind:'aplus',setsCopyWorkflow:false},{...p,setsCopyWorkflow:false}])assert.doesNotMatch(galleryPrompt(other),/主标题排版：|副标题排版：/);
});
test('排版从独立提示词进入快照，文案只在末尾出现一次',()=>{
 const c={...plan(),copyLocked:true};
 const {jobs:[job]}=snapshotBatch({...p,cards:[c]},[c],{imageModel:'mock'});
 for(const text of [main,sub,copy.headline,copy.subheadline])assert.equal(job.prompt.split(text).length,2);
 assert.ok(job.prompt.endsWith(JSON.stringify(copy)));
 assert.match(job.prompt,/样式说明和比例不上图/);
 assert.ok(!c.prompt.includes(copy.headline));
});
test('副标题从未填写或提交前被清空时，跳过副标题排版',()=>{
 const single={...copy,subheadline:''};
 assert.doesNotMatch(plan(p,single).prompt,/副标题排版/);
 const c={...plan(),copyLocked:true,lockedCopy:single};
 const out=compileImageExecution(p,c).prompt;
 assert.ok(out.includes(main));
 assert.doesNotMatch(out,/副标题排版|灰蓝|间隔半字/);
 assert.ok(c.prompt.includes(sub));
});
test('无文案去除旧排版行但保留自然留白',()=>{
 const silent={...p,language:'无文案'};
 assert.equal(plan(silent,{headline:'',subheadline:'',paramText:''}).prompt,'商品偏左，右侧自然留白。');
 const out=compileImageExecution(silent,{...plan(),copyLocked:true}).prompt;
 assert.match(out,/右侧自然留白/);
 assert.doesNotMatch(out,/宋体|样式说明|标题排版|7%|4%/);
});
test('换款及营销审核保留排版约束',()=>{
 const c={...plan(),typeId:'poster',skuIds:['one']};
 const multi={...p,multiSku:true,cards:[c],assetIds:['a','b'],skus:[{id:'one',name:'蓝',assetIds:['a']},{id:'two',name:'绿',assetIds:['b']}]};
 for(const prompt of [skuRecommendationPrompt(multi),skuRewritePrompt(multi,c)])assert.match(prompt,/按新款构图重定位/);
 assert.match(marketingReviewPrompt(p,{cards:[c]}),/不改已锁定版式/);
});
