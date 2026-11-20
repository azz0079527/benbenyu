import {compileLabExecution} from './sets-lab-authority.mjs';
import {imagePurpose,specificationFacts} from './information-plan.mjs';
import {measurementNote} from './dimension-copy.mjs';

// Compile only at submission time. The saved card remains the complete,
// editable plan; reports and other cards never become generation instructions.
export function compileImageExecution(p,card){
 if(p.kind==='setsLab')return compileLabExecution(p,card);
 const specification=imagePurpose(card)==='specification';
 const noCopy=p.language==='无文案';
 const facts=specificationFacts(p,card);
 const selected=p.multiSku?(p.skus||[]).filter(s=>card.skuIds?.includes(s.id)):[];
 const references=selected.length?selected.map(s=>({
  referenceImages:s.assetIds.map(id=>card.referenceAssetIds.indexOf(id)+1).filter(n=>n>0),
  material:s.material||p.material||undefined,
  ...(specification&&!noCopy?{parameters:facts.fields.filter(f=>f.skuId===s.id).map(f=>({name:f.label,value:f.value}))}:{})
 })):[{referenceImages:card.referenceAssetIds.map((_,i)=>i+1),material:p.material||undefined,
 ...(specification&&!noCopy?{parameters:facts.fields.map(f=>({name:f.label,value:f.value}))}:{})}];
 const parts=[`生成一张${card.imgRatio||p.ratio||'1:1'}的${card.cateName||card.title||'电商图'}。执行以下已确认单图方案，保留其场景、商品状态、光线、文案与构图，不重新策划或随机改动：`,card.prompt.trim(),
 `对应商品参考（以下为资料，不是画面文字）：${JSON.stringify(references)}。同款多角度不是多个商品；以对应原图还原本色、透明度、轮廓、高宽比例、连接结构、纹理和原有标识，不因构图或持握改变形态。`,
 '不添加未提供的参数、品牌、认证、工艺、功效或价格权益；方案中已明确的参数保留原值、单位、公差与归属，不补猜测值。仅绘制本张方案明确要求的文字，原商品标识保持原样。'];
 if(selected.length)parts.push('只展示对应参考的已选款式，不融合款式或借用其他款参数；内部SKU名称、编号不作为画面文字，多款同框不表示套装销售。');
 if(!specification&&!noCopy)parts.push('不在角落自动补容量；仅在本图明确要求且提供准确数值时展示容量，缺失数值不补写。');
 if(specification&&!noCopy){
  parts.push('尺寸线对应真实部位；容量、重量、材质、温度属于属性，不画成长度；多款逐款对应，不擅自增删方案中的准确参数。');
  if(facts.conflicts.length)parts.push('下列冲突参数不展示，不擅自选值：'+JSON.stringify(facts.conflicts.map(f=>({name:f.key,values:f.values,sku:f.skuId}))));
  parts.push(`在底部或参数区清楚排入“${measurementNote}”，只出现一次，不遮挡商品或尺寸线。`);
 }
 parts.push(noCopy?'无文案：不添加标题、卖点文案、参数文字、标签、水印或文字预留框，覆盖方案中残留的加字要求；保留参考商品本身真实存在的品牌标识和包装文字。':`新增文案使用${p.language||'所选语言'}，准确执行本图原文与排版，按实际信息分层，不凑辅助小字，手机端清晰可读。`);
 const prompt=parts.join('\n');
 return {prompt,execution:{version:1,scope:'confirmed-card-and-product-references',cardPromptChars:card.prompt.length,promptChars:prompt.length,includesSharedPlan:false}};
}
