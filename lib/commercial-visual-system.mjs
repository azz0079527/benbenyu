import {createHash} from 'node:crypto';
export const visualModules=['整体调性','画面质感','布光逻辑','色彩体系','字体规范','构图规范'];
export const reportFields=['品牌名称识别','产品类型判断','卖点提取','设计风格判断','目标受众推断','产品参数提取','产品细节识别','特殊需求'];
const hash=p=>createHash('sha256').update(JSON.stringify([p.product,p.brief,p.material,p.temperatureRange,p.style,p.platform,p.language,p.assetIds,p.assetPurposes,p.skus,p.freeTypes,p.planningMode,p.mainRatio,p.detailRatio,p.mainCount,p.detailCount])).digest('hex').slice(0,24);
export function lightingRecommendation(p){
 const material=String(p.material||'');const name=String(p.product||'');
 // Material is read from an explicit selection; category-based options remain
 // photography suggestions, not a claim to have identified material from pixels.
 if(/玻璃|水晶|glass|crystal/i.test(material))return {basis:'explicit-material',family:'transparent',recipe:'侧后方宽幅透射主光勾勒边缘，正面弱柔光补暗部，下方中性反光板适度托亮；轮廓光受控，避免尖锐密集反光、无色杯身染色与银白金属化，不默认镜面倒影。'};
 if(/金属|不锈钢|电镀|铝|镜面/.test(material))return {basis:'explicit-material',family:'reflective',recipe:'用大面积柔光箱形成干净连续反射面，侧后方窄轮廓光界定边缘；黑白反光板塑形，控制相机和环境杂反射，不磨掉原有金属纹理。'};
 if(/陶瓷|哑光|布|棉|麻|羊毛|涤纶/.test(material))return {basis:'explicit-material',family:'diffuse',recipe:'上侧大面积柔光主光建立体积，两侧低强度补光保留表面层次与自然接触阴影；布艺需保留织纹、褶皱与版型，陶瓷釉面反光另行控制。'};
 if(/食品|生鲜|饼干|零食|水果|面包|咖啡|蛋糕|肉|蔬菜/.test(name))return {basis:'category-suggestion',family:'food',recipe:'上侧或侧后方大面积柔光，正面弱补光保留食材纹理与柔和阴影；可用轻暖环境，但食材本色不偏移，不生成未经提供的配料、蒸汽或保鲜效果。'};
 if(/护肤|美妆|精华|面霜|口红|洗发|个护/.test(name))return {basis:'category-suggestion',family:'beauty',recipe:'双侧大面积柔光与正面反光板建立干净包装层次，标签可辨；透明、金属或哑光包装分别控反射，不用画面暗示未知成分与功效。'};
 if(/手机|耳机|数码|键盘|电脑|充电|音箱|3C/i.test(name))return {basis:'category-suggestion',family:'electronics',recipe:'受控侧逆轮廓光配渐变柔光表现结构；冷调只作可选环境氛围，产品本色及屏幕内容不改，不为科技感添加未知接口或功能。'};
 if(/服|裙|衬衫|鞋|包|裤|外套/.test(name))return {basis:'category-suggestion',family:'fashion',recipe:'自然方向的大面积柔光主光，低强度辅光补暗部并保留织纹、版型和自然阴影；佩戴或试穿按所选任务决定，不默认模特。'};
 return {basis:'visual-assessment-needed',family:'adaptive',recipe:'根据本次商品原图的透明、漫反射或镜面特征选择光源大小和角度；明确主光、辅光、轮廓光及底部补光的作用，不需要的光注明不用，不凭类别推断实物材质。'};
}
export function commercialVisualPrompt(p){
 if(p.kind!=='sets')return '';
 return `产品专属视觉策划三步结构（分析与策略、逐图任务在同一次调用完成）：
第一步：产品专属视觉风格体系。visualSystem必须按以下固定模块提供可执行细节：${visualModules.join('、')}。整体调性写品类表达、商品价值、受众假设与购买动机；画面质感写原图真实细节和材质表现，不能用8K字样冒充实际输出分辨率；布光逻辑写主光/辅光/轮廓光/底部补光的方向、角度、作用与效果，不需要的光注明不用；色彩体系写主色/辅助色/点缀色/文字色，商品本色不变；字体规范写主副辅三级字重、相对字号、行距、对齐，按品类与实际信息选择，不能一律700粗黑；构图规范写画幅、商品与信息的空间关系、留白和不同任务的布局变化。
程序布光建议：${JSON.stringify(lightingRecommendation(p))}。这是摄影起点，仍按图片可见表面与用户要求适配；品类、材质混合时分别处理各部位，不强加冷暖色或底部倒影。
第二步：产品信息智能提取报告。productReport按固定字段返回：${reportFields.join('、')}。品牌识别不清写无法确认；产品类型写大类与具体品名，规格只写已知；卖点提取按外观设计/材质工艺/功能实用/场景价值四类写明依据，未知项不补性能；设计风格是设计建议，不能无依据称爆款；受众为假设，不猜年龄收入；参数逐字保留数值单位公差与SKU归属，不用常规规格填缺失；细节只来自可辨图片；特殊需求遵守模特、场景、数据可视化、空杯及无文案选择。不把报告与策略本身绘制在图片上。
第三步：逐图完整提示词。沿用items协议和用户选择的类型、数量、主图/详情比例与分辨率，不固定5张或全部1:1。仅智能组图在数量允许且用户未指定分工时，参考首屏吸引、细节证据、使用共情、功能可视化、规格选购这五种互补职责；自由组合与品类模板严格按已选模块，不为凑工艺、促销、赠品或套装而补造资料。每个prompt写成完整连贯的一段中文，包括实际比例、具体商品/场景/使用状态、光源作用与材质、文案准确内容和排版、主体/信息/留白关系，以及必要真实性限制。每项布局只能选一个相容方案，不能同时要求左右分栏双特写与左文右图，不能把1:1称竖屏。移动端按缩略图识别和手机阅读检查，版式不固定上1/3文案下2/3商品。统一色彩关系、字体体系和质感，不统一所有背景、机位和布光；不为变化随机改变商品角度、款数、颜色和已确认方案。
无文案处理：${p.language==='无文案'?'visualSystem字体规范写“本轮无文案，不添加主标题、副标题、辅助字或文字预留框”；色彩体系文字色不适用；所有items的prompt不得添加新字、图标标签、数字或水印。':'文字按所选语言和本图用途决定，层级不是必须凑满三层；简短标题和辅助信息分工，不堆通用口号。'}
真实性检查：不依赖“全平台合规无违规表述”末句作保证；逐条核对品牌、参数、性能、认证、销量、价格权益、赠品和服务来源。无依据宣称直接删除，不把“最有效”机械替换成“显著有效”等仍需证据的说法；已知事实保留原意，例如100%棉成分须有资料，不用词库误删合法参数。未验证平台规则或销量，不承诺全平台合规或爆款转化。
本次JSON除creativeStrategy、globalVisualDirection、items外新增visualSystem和productReport两个对象，其键名必须为上述中文模块名，各值为非空简明中文字符串。报告只描述资料与推断状态；策略继续比较购买动机，最后再形成画面。内部先核对资料，再作策略与视觉设计，展示仍按第一步/第二步/第三步顺序。`;
}
export function normalizeCommercialVisual(out,p,{required=false}={}){
 if(!out.visualSystem&&!out.productReport&&!required)return null;
 const fail=()=>{throw Object.assign(Error('策划未完整返回视觉体系与产品提取报告，原方案保留，请重新策划。'),{status:400});};
 for(const [object,keys] of [[out.visualSystem,visualModules],[out.productReport,reportFields]])if(!object||keys.some(k=>typeof object[k]!=='string'||!object[k].trim()||object[k].length>2400))fail();
 const visualSystem=Object.fromEntries(visualModules.map(k=>[k,out.visualSystem[k].trim()]));
 if(p.language==='无文案')visualSystem['字体规范']='本轮无文案，不添加主标题、副标题、辅助字或文字预留框。';
 return {version:1,inputKey:hash(p),source:'model-analysis',visualSystem,productReport:Object.fromEntries(reportFields.map(k=>[k,out.productReport[k].trim()])),lightingRecommendation:lightingRecommendation(p)};
}
export function commercialVisualGuidance(p,{stage='generation'}={}){
 const profile=p.commercialVisual;if(!profile||profile.inputKey!==hash(p))return '';
 return '本轮产品专属视觉体系（设计参考，用户修改、逐图方案和事实优先）：'+JSON.stringify(profile.visualSystem)+(stage==='generation'?'。仅落实本图的相关设计决策，不把体系或提取报告画进图内，不重新指定整套构图。':'。按当前任务适配，不把报告里的推断升级为商品事实。');
}
