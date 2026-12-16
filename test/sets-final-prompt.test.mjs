import test from 'node:test';
import assert from 'node:assert/strict';
import {compileImageExecution} from '../lib/image-execution.mjs';
import {snapshotBatch} from '../lib/gallery.mjs';
import {newPlanSource} from '../lib/copy-provenance.mjs';

const project={id:'p',kind:'sets',setsCopyWorkflow:true,language:'简体中文',product:'收纳盒',assetIds:['a'],
 confirmedSpecs:[{label:'高度',value:'20cm'},{label:'容量',value:'350ml'}]};
function task(prompt,paramText=''){
 return {id:'card',typeId:paramText?'specs':'poster',cateName:paramText?'规格图':'海报',prompt,
  copySource:newPlanSource('plan',prompt),referenceAssetIds:['a'],copyLocked:true,imgNum:2,
  lockedCopy:{headline:'整齐收纳',subheadline:'',paramText}};
}

test('旧标注不进入锁定文案，容量图不要求绘制高度线',()=>{
 const c=task('俯拍15°，标注容量500ml，侧光。','容量：350ml');
 const out=compileImageExecution(project,c).prompt;
 assert.match(out,/俯拍15°，侧光/);
 assert.doesNotMatch(out,/500ml|最高实体顶缘|20cm|仅绘制本张方案明确要求的文字|保留其场景、商品状态、光线、文案/);
 assert.equal(out.match(/350ML/g).length,1);
 assert.equal(out.match(/整齐收纳/g).length,1);
});
test('高度按锁定值核对，多个尺寸共用裸值时不推定高度',()=>{
 const c=task('商品居中。','20cm');
 assert.match(compileImageExecution(project,c).prompt,/最高实体顶缘/);
 const p={...project,confirmedSpecs:[...project.confirmedSpecs,{label:'宽度',value:'20cm'}]};
 assert.doesNotMatch(compileImageExecution(p,c).prompt,/最高实体顶缘/);
});
test('无文案删除明确的旧尺寸标注，保留商品描述、角度和自然留白',()=>{
 const c=task('完整盒身，左侧标注高度20cm，画尺寸线，俯拍30°，右侧自然留白。','高度：20cm');
 const out=compileImageExecution({...project,language:'无文案'},c).prompt;
 assert.match(out,/完整盒身，俯拍30°，右侧自然留白/);
 assert.doesNotMatch(out,/20cm|整齐收纳|headline|最高实体顶缘|仅绘制本张方案/);
 assert.equal(out.match(/禁止新增上图文字/g).length,1);
});
test('固定拍摄只传本卡可见信息，不携带任务编号和道具来源',()=>{
 const c=task('展示收纳关系。');
 const photography={key:'key',task:{id:'private-id',scene:'室内',camera:'平视',props:[{name:'笔',basis:['private-source']}],visibleParts:'盒身'}};
 const before=structuredClone({c,photography});
 const {prompt,execution}=compileImageExecution(project,c,{photography});
 assert.match(prompt,/必要道具":\["笔"\]/);
 assert.doesNotMatch(prompt,/private-|basis|taskId/);
 assert.equal(execution.photographyKey,'key');
 assert.deepEqual({c,photography},before);
});
test('同卡两份任务使用相同提示词，执行记录独立且长度准确',()=>{
 const c=task('正面拍摄。');
 const {jobs}=snapshotBatch({...project,cards:[c]},[c],{imageModel:'mock'});
 assert.equal(jobs.length,2);
 assert.equal(jobs[0].prompt,jobs[1].prompt);
 assert.notEqual(jobs[0].execution,jobs[1].execution);
 for(const job of jobs)assert.equal(job.execution.promptChars,job.prompt.length);
});
test('清除旧规格值时保留锁定参数的标注位置',()=>{
 const c=task('正面拍摄，左侧标注高度15cm，顶部留白。','高度：20cm');
 const out=compileImageExecution(project,c).prompt;
 assert.match(out,/左侧标注高度，顶部留白/);
 assert.doesNotMatch(out,/15cm/i);
 assert.equal(out.match(/20CM/g).length,1);
});

test('智能组图的规格任务按逐图名称执行尺寸标注约束',()=>{
 const c={...task('完整盒身，左侧标注高度20cm。','高度：20cm'),typeId:'',cateName:'独立详情页图',title:'盒体高度与规格参数'};
 assert.match(compileImageExecution(project,c).prompt,/最高实体顶缘/);
 const display={...c,typeId:'scene',title:'餐桌场景中的商品规格感'};
 assert.doesNotMatch(compileImageExecution(project,display).prompt,/最高实体顶缘/);
});
