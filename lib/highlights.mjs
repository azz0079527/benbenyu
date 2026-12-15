import {highlightOptions} from '../public/highlights.js';
import {productFields,productBatch} from './closeup.mjs';

export function highlightsFields(body,previous={},findAsset){
 const result=productFields(body,previous,findAsset,'highlights');
 if(!result.highlights)return result;
 const input=body.highlights??previous.highlights??{};
 for(const [key,label] of highlightOptions){
  const value=input[key]??'';
  const limit=key==='sellingPoints'?500:80;
  if(typeof value!=='string'||value.length>limit)
   throw Object.assign(new Error(label+'限 '+limit+' 字。'),{status:400});
  result.highlights[key]=value;
 }
 return result;
}

function highlightPrompt(s,index){
 const layout=['突出主卖点，细线指向对应部位','用分区色块组织信息','以局部放大图辅助说明','以使用场景衬托商品优势'][index];
 const noCopy=s.language==='无文案';
 return [
  '根据第一张商品图生成一张电商卖点图。保持主体完整，忠实还原外观、比例、颜色、品牌和包装文字。',
  s.referenceId&&'第二张仅参考排版、光线与色调，不复制其商品、商标或文案。',
  ...highlightOptions.filter(([k])=>s[k]&&(!noCopy||!['headline','subtitle','font'].includes(k))).map(([k,label])=>label+'：'+s[k]),
  s.prompt&&'细节补充：'+s.prompt,
  '遵循以上要求，在允许范围内'+layout+'。留足安全边距，标注不得遮挡主体。',
  '从当前商品可见特征及用户提供的真实信息中提炼优势。不得虚构参数、功效、认证或对比数据。',
  noCopy?'只用构图和视觉元素展示卖点，禁止新增任何文字、数字和标题。':
   '用指定语种（默认简体中文）写简短准确的卖点标注。标题层级清晰，逐字核对用户指定文案，不印出排版指令。'
 ].filter(Boolean).join('\n');
}

export function highlightsBatch(project,settings,requestId){
 return productBatch(project,settings,requestId,'highlights','一键卖点图',highlightPrompt);
}

export function highlightAssist(s,fill){
 const fields=highlightOptions.map(([key,label])=>[key,label]);
 const context=JSON.stringify(Object.fromEntries(fields.map(([key])=>[key,s[key]])));
 return fill
  ?'识别图中商品，基于可见特征策划卖点图，不虚构参数和功效。尊重已有设置，默认简体中文。只输出 JSON，每项为80字以内非空字符串，键及含义为'+JSON.stringify(Object.fromEntries(fields))+'。已有设置：'+context+'。用户补充：'+s.prompt
  :'润色为2000字以内的商品卖点图设计指令，保留用户原意和指定文案，明确商品、标注位置和视觉层级，不虚构参数或功效。只输出 JSON {"prompt":"润色内容"}。设置：'+context+'。原文：'+s.prompt;
}
export const highlightKeys=highlightOptions.map(([key])=>key);
