import {activeTypography} from './sets-typography.mjs';
import {confirmedSpecs,cleanCardPrompt,lockedExecutionKey,setsCopy,setsNoCopy} from './sets-copy.mjs';
import {compileLabExecution} from './sets-lab-authority.mjs';
import {specificationKey,imagePurpose,specificationFacts} from './information-plan.mjs';
import {dimensionEndpointGuidance,measurementNote} from './dimension-copy.mjs';
import {propPlatformGuidance} from './prop-platform-guidance.mjs';
import {setsRenderingGuidance} from './glass-rendering.mjs';
import {photographyExecutionFor,photographyExecutionGuidance} from './sets-photography.mjs';
import {selectedSetsScene} from '../public/visual-directions.js';

function executionLayout(value,noCopy,white,product,copy){
 let prompt=cleanCardPrompt(value);
 // Strip explicit old measurement captions, leaving camera angles and product descriptions intact.
 const original=prompt;
 prompt=prompt.replace(/(^|[，,。；;\n])[ \t]*(左侧|右侧|顶部|底部|上方|下方)?(?:标注|标出|写明|显示|排入)[ \t]*(总高度|高度|容量|重量|口径|直径|宽度|长度|净重)[：: \t]*\d+(?:\.\d+)?[ \t]*(?:毫米|厘米|毫升|千克|公斤|克|升|mm|cm|ml|kg|g|l)(?=[ \t]*(?:[，,。；;\n]|$))/gi,(_,separator,position,label)=>{
  if(noCopy||!position||!copy.paramText)return separator;
  const hasLabel=copy.paramText.split('\n').some(line=>line.startsWith(label+'：')||line.startsWith(label+': '));
  return separator+(hasLabel?position+'标注'+label:position+'参数区');
 });
 if(!white&&!noCopy&&original===prompt)return prompt;

 if(noCopy){
  prompt=prompt.replace(/(^|[，,。；;\n])[ \t]*(?:左侧|右侧|顶部|底部|上方|下方)?(?:绘制|添加|画出|画|加)(?:竖直|水平)?(?:高度线|尺寸线|参数表|参数标签|水印)(?=[ \t]*(?:[，,。；;\n]|$))/g,'$1');
  prompt=prompt.replace(/(?:左上|左下|右上|右下|左侧|右侧|顶部|底部|上方|下方|居中)?(?:角|区域)?[ \t]*(?:预留|保留|留出|留|设置|安排)?[ \t]*(?:主副标题|主标题|副标题|标题|文字|文案)(?:区域|区|预留框|框|位置)/g,'');
 }
 if(white){
  const color='(?:浅|深|暖|冷|米|银|淡)?(?:灰|蓝|绿|黄|粉|红|黑|紫|棕|橙|咖啡|米白|米)(?:色)?(?:渐变)?';
  prompt=prompt.replace(new RegExp(color+'(?:背景墙|背景|底色|底布)|背景(?:为|采用|使用|是|[:：])?'+color,'g'),'纯白背景');
  if(!/桌|台面/.test(product||'')){
   prompt=prompt.replace(/(?:摆放在|放置在|摆在|放在|置于|位于|在)?(?:浅色|深色|原木色)?(?:木质桌面|木桌面?|原木桌面?|大理石台面|木纹桌面)(?:上方|上)?/g,'');
  }
 }
 return prompt.replace(/^[，,。；; \t]+/gm,'').replace(/([，,。；;])[ \t]*[，,。；;]+/g,'$1').trim();
}

function lockedSpecGuidance(p,card,copy){
 const lines=copy.paramText.split('\n').map(line=>line.trim()).filter(Boolean);
 const specs=confirmedSpecs(p,card);
 const keys=new Set();
 for(const line of lines){
  // A bare value shared by several dimensions does not identify an endpoint.
  const matches=specs.filter(({label,value})=>[value,label+'：'+value,label+': '+value]
   .some(text=>text.toUpperCase()===line.toUpperCase()));
  const types=new Set(matches.map(s=>s.key||specificationKey(s.label)));
  if(types.size===1)keys.add([...types][0]);
 }
 return '只标锁定文案已有的规格，数值、单位、公差和款式归属逐字对应。容量、重量和温度不作长度。'+
  (keys.has('height')?'仅核对方案已有且对应锁定参数的尺寸线，不新增标注：'+dimensionEndpointGuidance:
   keys.has('diameter')?'已有口径线按已确认的开口测量范围标注，部位不清时只列数值。':'不新增尺寸线。');
}

function visualParts(p,card,photography,locked,white){
 const specification=imagePurpose(card)==='specification';
 const noCopy=p.language==='无文案';
 const facts=!locked&&specification&&!noCopy?specificationFacts(p,card):null;
 const selected=p.multiSku?(p.skus||[]).filter(s=>card.skuIds?.includes(s.id)):[];
 const references=selected.length?selected.map(s=>({
  referenceImages:s.assetIds.map(id=>card.referenceAssetIds.indexOf(id)+1).filter(n=>n>0),
  material:s.material||p.material||undefined,
  ...(facts?{parameters:facts.fields.filter(f=>f.skuId===s.id).map(f=>({name:f.label,value:f.value}))}:{})
 })):[{referenceImages:card.referenceAssetIds.map((_,i)=>i+1),material:p.material||undefined,
 ...(facts?{parameters:facts.fields.map(f=>({name:f.label,value:f.value}))}:{})}];
 const rendering=p.kind==='sets'?setsRenderingGuidance(p,card):'';
 const scene=p.kind==='sets'&&!white&&(p.setsPhotography?.sharedScene||(!photography&&selectedSetsScene(p)));
 const parts=[`生成一张${card.imgRatio||p.ratio||'1:1'}的${card.cateName||card.title||'电商图'}。执行以下已确认单图方案，${locked?'按本图要求还原商品状态与构图，文字只遵循末尾规则':'保留其场景、商品状态、光线、文案与构图'}，不重新策划或随机改动：`,card.prompt.trim(),
 `对应商品参考（以下为资料，不是画面文字）：${JSON.stringify(references)}。同款多角度不是多个商品；以对应原图还原本色、透明度、轮廓、高宽比例、连接结构、纹理和原有标识，以轮廓转折、开口和连接点为定位依据；仅保留原物可见结构，不镜像标识，不因裁切、持握或文字避让压扁拉长。`,
 ...(rendering?[rendering]:[]),
 ...(photography?[photographyExecutionGuidance(photography,{locked})]:[]),
 ...(scene?['整套共用拍摄场景：'+scene+'。从这个现场取本图已定的机位、光线与布景。用本镜头可见的环境线索延续场景，避免替换成无关布景或通用渐变。用户明确指定的固定画面要求优先。']:[]),
 '结构关系呈现约束（仅适用于本卡已有的物体和动作，不新增道具或使用动作）：接触点可辨，承托稳定受力，结构分界清楚，不与玻璃或其他承托面融成一块。不得为了构图、透视或装饰扭曲刚性物体。写进提示词不等于成图已经合格。',
 '不添加未提供的参数、品牌、认证、工艺、功效或价格权益'+(locked?'。':'；方案中已明确的参数保留原值、单位、公差与归属，不补猜测值。仅绘制本张方案明确要求的文字，原商品标识保持原样。')];
 if(selected.length)parts.push('只展示对应参考的已选款式，不融合款式或借用其他款参数；内部SKU名称、编号不作为画面文字，多款同框不表示套装销售。');
 return {parts,specification,noCopy,facts};
}

// Compile only at submission time. The saved card remains the complete,
// editable plan; reports and other cards never become generation instructions.
export function compileImageExecution(p,card,{photography=photographyExecutionFor(p,card)}={}){
 if(p.kind==='setsLab')return compileLabExecution(p,card);
 const white=card.typeId==='white'||(card.typeId==='amazon'&&!p.amazonCopyGuideline)||(card.typeId==='custom'&&/白底/.test([card.cateName,card.title,card.goal,card.description].join(' ')));
 if(p.kind==='sets'&&p.setsCopyWorkflow){
  if(!card.copyLocked)throw Object.assign(new Error('请先核对并锁定本图文案。'),{status:409});
  const copy=setsCopy(p,card);
  const noCopy=setsNoCopy(p,card);
  const layout=executionLayout(activeTypography(card.prompt,p,copy),noCopy,white,p.product,copy);
  const shot=white&&photography?{...photography,task:{...photography.task,purpose:'白底展示商品',scene:'纯白背景',props:[]}}:photography;
  const product={...p,brief:''};
  const task={...card,prompt:layout};
  const {parts,specification}=visualParts(product,task,shot,true,white);
  parts.push(propPlatformGuidance(product,task,shot));
  if(p.platform)parts.push('目标平台：'+p.platform+'。');
  if(white)parts.push('背景采用纯白，忽略方案中冲突的布景和装饰道具。');
  if(!noCopy&&specification)parts.push(lockedSpecGuidance(p,card,copy));
  parts.push(noCopy?'仅保留商品原有标识和包装文字，禁止新增上图文字、文字区或预留框，不画尺寸线、水印或参数标签。':
   '标题使用纯文字，文字所在区域保留足够对比，避免背景纹理影响阅读。按本图排版要求执行，样式说明和比例不上图。按指定方式断行，文字变长时在原区域内按语义换行，空项不占位。文字与底色有明暗对比，避开轮廓和关键细节。仅逐字排版以下文案，只绘制非空字段的内容，不绘制 JSON 语法和字段名，不改写、扩写或另加文字：'+JSON.stringify(copy));
  const prompt=parts.join('\n');
  return {prompt,execution:{version:3,scope:'sets-locked-copy',lockKey:lockedExecutionKey(p,card),...(photography?{photographyKey:photography.key}:{}),promptChars:prompt.length}};
 }
 const {parts,specification,noCopy,facts}=visualParts(p,card,photography,false,white);
 if(!specification&&!noCopy)parts.push('不在角落自动补容量；仅在本图明确要求且提供准确数值时展示容量，缺失数值不补写。');
 if(specification&&!noCopy){
  parts.push('尺寸线对应真实部位；容量、重量、材质、温度属于属性，不画成长度；多款逐款对应，不擅自增删方案中的准确参数。');
  parts.push(`尺寸线端点的准确性优先于方案里的线条布局。${dimensionEndpointGuidance}`);
  if(facts.conflicts.length)parts.push('下列冲突参数不展示，不擅自选值：'+JSON.stringify(facts.conflicts.map(f=>({name:f.key,values:f.values,sku:f.skuId}))));
  parts.push(`在底部或参数区清楚排入“${measurementNote}”，只出现一次，不遮挡商品或尺寸线。`);
 }
 parts.push(noCopy?'无文案：不添加标题、卖点文案、参数文字、标签、水印或文字预留框，覆盖方案中残留的加字要求；保留参考商品本身真实存在的品牌标识和包装文字。':`新增文案使用${p.language||'所选语言'}，准确执行本图原文与排版，按实际信息分层，不凑辅助小字，手机端清晰可读。`);
 parts.push(propPlatformGuidance(p,card,photography));
 if(p.platform)parts.push('目标平台：'+p.platform+'。');
 const prompt=parts.join('\n');
 return {prompt,execution:{version:1,scope:'confirmed-card-and-product-references',cardPromptChars:card.prompt.length,promptChars:prompt.length,includesSharedPlan:false,...(photography?{photographyKey:photography.key}:{})}};
}
