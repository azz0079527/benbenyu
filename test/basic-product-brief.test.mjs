import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {basicBriefPrompt} from '../lib/basic-product-brief.mjs';
import {formatProductBrief,analyzedProductName} from '../lib/product-brief.mjs';
import {basicBriefFixture} from './helpers/basic-product-brief.mjs';
const p={kind:'sets',assetIds:['a','spec'],assetPurposes:{spec:'spec'},brief:'已确认防滑底座，材质：硅胶',material:'硅胶'};
const format=(out,project=p)=>formatProductBrief(out,project.material||'',project.temperatureRange||'',project);
test('reanalysis replaces prior AI naming while preserving manually supplied product names',()=>{
 const previous={...p,analysisSource:'ai',product:'透明凹凸纹直筒带柄杯',productUnderstanding:{recognition:{product_name:'透明凹凸纹直筒带柄杯'}}};
 const result={product:'透明树皮状肌理带柄杯'};
 assert.equal(analyzedProductName(previous,result),result.product);
 assert.equal(analyzedProductName({...previous,product:'用户确认的商品名'},result),'用户确认的商品名');
 assert.equal(analyzedProductName({...previous,analysisSource:'manual'},result),previous.product);
 assert.equal(analyzedProductName({...p,product:''},result),result.product);
 const prompt=basicBriefPrompt(previous);assert.match(prompt,/旧AI命名，仅供参考/);assert.match(prompt,/图像不足才用“凹凸纹”/);assert.match(prompt,/不强行套例子/);assert.match(prompt,/最有辨识度的特色优先/);
});
test('default analysis only requests compact brief and retains supplied functional selling points',()=>{
 const out=basicBriefFixture();out.core_selling_points.push({text:'已确认防滑底座，便于稳放',source:'user_provided',source_ref:'已确认防滑底座',evidence:'防滑底座'});
 out.materialRecommendations=[{name:'伪推荐',reason:'不应默认采用'}];
 const r=format(out);assert.equal(r.productUnderstanding.version,2);assert.match(r.brief,/已确认防滑底座/);assert.deepEqual(r.materialRecommendations,[]);
 const prompt=basicBriefPrompt(p);assert.ok(prompt.length<2000);assert.doesNotMatch(prompt,/category_extra|surface_process|style_tag|tableware_capacity_est/);
 assert.match(prompt,/1–2个具体典型使用建议/);assert.match(prompt,/不输出完整报告/);
 const repeat=format(out,{...p,brief:r.brief,analysisSource:'ai',productUnderstanding:r.productUnderstanding});assert.match(repeat.brief,/已确认防滑底座/);
});
test('visual, user and image references are validated without estimating parameters',()=>{
 for(const mutate of [
  o=>o.core_selling_points[0].source_ref='不存在的字段',
  o=>o.core_selling_points[0].source='invented',
  o=>Object.assign(o.core_selling_points[0],{source:'user_provided',source_ref:'护眼',evidence:'护眼'}),
  o=>o.params.容量.source='visual_estimated',
  o=>o.params.容量.source_ref='image-3',
  o=>o.params.容量={value:'900ml',source:'user_provided',source_ref:'容量900ml'},
  o=>o.params.容量.sku_id='unknown',
  o=>o.visual_basis=null
 ]){const o=basicBriefFixture();mutate(o);assert.throws(()=>format(o),/基础商品资料/);}
 const o=basicBriefFixture();o.core_selling_points=[{text:'标签注明320 mL',source:'image_text',source_ref:'image-1',evidence:'320 mL'}];assert.match(format(o).brief,/标签注明/);
});
test('visual paraphrases use the actual referenced feature instead of literal substring matching',()=>{
 for(const ref of ['color','visual_basis.color','颜色']){
  const o=basicBriefFixture();o.core_selling_points[0].source_ref=ref;o.core_selling_points[0].evidence='杯脚以紫调衬托无色杯身';
  const original=structuredClone(o);const result=format(o);const point=result.productUnderstanding.sellingPointAnalysis[0];
  assert.equal(point.source_ref,'color');assert.equal(point.evidence,o.visual_basis.color);assert.deepEqual(o,original);
 }
 const bad=basicBriefFixture();bad.core_selling_points[0].source_ref='toString';assert.throws(()=>format(bad),/字段不存在/);
});
test('no evidence is allowed, warnings tolerate null, and SKU facts cannot become common specs',()=>{
 const o=basicBriefFixture();o.params={};o.core_selling_points=[];o.reviewNotes=null;const r=format(o);assert.match(r.brief,/暂未提炼可靠卖点/);assert.equal(r.reviewNotes,'');
 const sku=basicBriefFixture();sku.params.容量={value:'320 mL',source:'user_provided',source_ref:'容量：320 mL',sku_id:'one'};
 const project={...p,material:'',multiSku:true,skus:[{id:'one',name:'小杯',specs:'容量：320 mL'},{id:'two',name:'大杯',specs:'容量：600 mL'}]};
 assert.equal(format(sku,project).specs,'未提供');sku.params.容量.sku_id='two';assert.throws(()=>format(sku,project),/不属于该SKU/);
});
test('basic details UI exposes sourced facts without invented legacy report fields',async()=>{
 const code=(await readFile(new URL('../public/app.js',import.meta.url),'utf8')).replace('await refresh();await navigate();','');
 const context=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},performance,crypto:globalThis.crypto});vm.runInContext(code,context);
 const result=format(basicBriefFixture());result.productUnderstanding.sellingPointAnalysis[0].evidence='<img onerror=bad>';
 context.project={...p,productUnderstanding:result.productUnderstanding};const html=vm.runInContext('productUnderstandingDetails(project)',context);
 assert.match(html,/&lt;img/);assert.match(html,/基础识别记录/);assert.match(html,/图片文字识别/);assert.doesNotMatch(html,/商品视觉风格|表面效果|<img onerror/);
});
