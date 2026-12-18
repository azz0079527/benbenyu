import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {normalizeRecognition,recognitionPrompt,categoryFields} from '../lib/product-recognition.mjs';
import {formatProductBrief,productBriefPrompt} from '../lib/product-brief.mjs';
import {basicBriefPrompt} from '../lib/basic-product-brief.mjs';
import {recognitionFixture} from './helpers/product-recognition.mjs';
const p={kind:'sets',assetIds:['a','spec'],assetPurposes:{spec:'spec'},brief:'容量：320 mL'};
const response=()=>({...recognitionFixture(),product:'旧名称',sellingPoints:'无依据的额外好处',audience:'旧人群',scenarios:'建议：餐桌搭配',specs:'编造参数：999ml'});
test('optional review notes tolerate null and string lists without weakening parameter validation',()=>{
 for(const reviewNotes of [undefined,null,[],['']]){
  const out=formatProductBrief({...response(),reviewNotes},'','',p);assert.equal(out.reviewNotes,'');assert.equal(out.specs,'容量：320 mL');
 }
 const out=formatProductBrief({...response(),reviewNotes:['高度文字不清','容量来源需核对']},'','',p);
 assert.equal(out.reviewNotes,'高度文字不清\n容量来源需核对');
 assert.throws(()=>formatProductBrief({...response(),reviewNotes:{value:'unknown'}},'','',p),/资料核对提醒格式/);
 const bad=response();bad.reviewNotes=null;bad.recognition.params.容量.source='visual_estimated';
 assert.throws(()=>formatProductBrief(bad,'','',p),/参数取值或来源/);
});
test('compact recognition output does not require a duplicate prose report',()=>{
 const out={...recognitionFixture(),scenarios:'建议：餐桌搭配',reviewNotes:'',materialRecommendations:[]};
 const result=formatProductBrief(out,'','',p);
 assert.match(result.brief,/紫色杯脚高脚杯/);assert.equal(result.specs,'容量：320 mL');
 const prompt=basicBriefPrompt(p);assert.ok(prompt.length<3500);assert.match(prompt,/不输出完整报告/);
 assert.doesNotMatch(prompt,/只返回 JSON，前四个字段/);
});
test('structured understanding builds the brief from linked visible features and sourced params',()=>{
 const out=formatProductBrief(response(),'','',p);
 assert.match(out.brief,/紫色杯脚高脚杯/);assert.match(out.brief,/为餐桌搭配提供明确的紫色呼应/);
 assert.doesNotMatch(out.brief,/999ml|无依据的额外好处/);assert.equal(out.specs,'容量：320 mL');
 assert.equal(out.productUnderstanding.recognition.params.容量.source_ref,'image-1');
 assert.equal(out.productUnderstanding.briefAtAnalysis,out.brief);
 assert.match(recognitionPrompt(p),/不能用于识别本商品颜色、结构或风格/);
 assert.match(productBriefPrompt({...p,assetPurposes:{}}),/杯脚必须有清楚可见的杯梗和独立底座/);
 assert.match(productBriefPrompt({...p,assetPurposes:{}}),/不得称为高脚杯或高脚酒杯，应按证据称直身高杯或高球杯/);
});
test('missing structures, duplicate links, false references and estimated dimensions are rejected',()=>{
 assert.throws(()=>formatProductBrief({...response(),recognition:undefined},'','',p),/缺少结构化/);
 for(const mutate of [
  r=>delete r.recognition.visual_features.structure,
  r=>r.recognition.category_level1='未知类',
  r=>r.recognition.params.容量.source='visual_estimated',
  r=>r.recognition.params.容量.source_ref='image-9',
  r=>r.recognition.params.容量={value:'800ml',source:'user_provided',source_ref:'容量：800ml'},
  r=>r.sellingPointAnalysis[0].visual_index=4,
  r=>delete r.recognition.category_extra.tableware_shape,
  r=>r.recognition.category_extra.tableware_capacity_est.value='999ml'
 ]){const r=response();mutate(r);assert.throws(()=>normalizeRecognition(r,p,{required:true}));}
});
test('category extensions adapt to all categories without carrying tableware templates',()=>{
 for(const category of Object.keys(categoryFields)){
  const out=response();out.recognition.category_level1=category;
  if(category!=='餐厨器具')out.recognition.category_extra=Object.fromEntries(categoryFields[category].map(k=>[k,'未识别']));
  const result=normalizeRecognition(out,p,{required:true});
  assert.deepEqual(Object.keys(result.recognition.category_extra),categoryFields[category]);
 }
});
test('absent parameters stay absent; selected material is not replaced by visual inference',()=>{
 const out=response();out.recognition.params={};out.recognition.params_source='not_provided';out.recognition.category_extra.tableware_capacity_est={value:'未提供',source:'not_provided'};
 const result=formatProductBrief(out,'高硼硅','',{...p,material:'高硼硅'});
 assert.equal(result.specs,'材质：高硼硅');assert.equal(result.productUnderstanding.recognition.material,'高硼硅');
 assert.doesNotMatch(result.brief,/320|999/);
});
test('known user quotations survive repeat analysis; added user lines are supported but old AI guesses are not promoted',()=>{
 const out=response();out.recognition.params.容量={value:'320 mL',source:'user_provided',source_ref:'容量：320 mL'};out.recognition.params_source='user_provided';out.recognition.category_extra.tableware_capacity_est={...out.recognition.params.容量};
 const first=formatProductBrief(out,'','',p);
 const repeat={...p,analysisSource:'ai',brief:first.brief,productUnderstanding:first.productUnderstanding};
 assert.equal(formatProductBrief(out,'','',repeat).specs,'容量：320 mL');
 const changed=response();changed.recognition.params={高度:{value:'20cm',source:'user_provided',source_ref:'高度：20cm'}};changed.recognition.params_source='user_provided';changed.recognition.category_extra.tableware_capacity_est={value:'未提供',source:'not_provided'};
 assert.equal(normalizeRecognition(changed,{...repeat,brief:first.brief+'\n高度：20cm'}).specs,'高度：20cm');
 assert.throws(()=>normalizeRecognition(changed,{...repeat,brief:first.brief+'\n高度：20cm',productUnderstanding:{...first.productUnderstanding,briefAtAnalysis:first.brief+'\n高度：20cm'}}),/原文不匹配/);
});
test('SKU-specific source cannot become a shared fact or cite another SKU',()=>{
 const out=response();const project={...p,multiSku:true,skus:[{id:'s1',name:'小杯',specs:'容量：320 mL'},{id:'s2',name:'大杯',specs:'容量：600ml'}]};
 out.recognition.params.容量={value:'320 mL',source:'user_provided',source_ref:'容量：320 mL',sku_id:'s1'};out.recognition.params_source='user_provided';out.recognition.category_extra.tableware_capacity_est={...out.recognition.params.容量};
 assert.equal(normalizeRecognition(out,project).specs,'未提供');
 out.recognition.params.容量.sku_id='s2';assert.throws(()=>normalizeRecognition(out,project),/不属于该SKU/);
});
test('understanding UI escapes source text and marks inferred value and prior analysis',async()=>{
 const code=(await readFile(new URL('../public/app.js',import.meta.url),'utf8')).replace('await refresh();await navigate();','');
 const c=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},performance,crypto:globalThis.crypto});vm.runInContext(code,c);
 const out=formatProductBrief(response(),'','',p);out.productUnderstanding.recognition.visual_features.details='<img onerror=bad>';
 c.project={...p,productUnderstanding:out.productUnderstanding};const html=vm.runInContext('productUnderstandingDetails(project)',c);
 assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img onerror/);assert.match(html,/图片文字识别/);assert.match(html,/修改资料或图片后请重新识别/);
});
