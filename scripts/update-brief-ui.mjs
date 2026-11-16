import {readFile,writeFile} from 'node:fs/promises';
const f=new URL('../public/app.js',import.meta.url);let s=await readFile(f,'utf8');
function replace(a,b){if(!s.includes(a))throw Error('未找到待修改内容 '+a);s=s.replace(a,b);}
replace("usesTextAI(p)?(p.analysisSource==='ai'?'重新 AI 识图':'AI 理解商品'):'保留手动资料'","'AI帮写'");
replace('商品图片已变化，请重新 AI 识图','商品图片已变化，请点击 AI帮写更新');
replace('点击 AI 理解商品，将使用文本识图 API；图片生成模式独立设置。','AI帮写会结合商品图和已填资料，整理名称、卖点、人群、场景和参数。');
replace('rows="5" placeholder="描述商品外形、颜色、已确认的材质、核心卖点和使用人群。"','rows="9" placeholder="建议包含以下信息，生成更精准：&#10;1. 产品名称&#10;2. 核心卖点&#10;3. 适用人群&#10;4. 期望场景&#10;5. 具体参数"');
replace("else if(a==='analyze')await withBusy(async()=>{await save();","else if(a==='analyze')await withBusy(async()=>{if(!state.settings.textReady)throw new Error('请先在模型设置中配置并启用文本识图 API');if(!draft.assetIds.some(k=>asset(k)?.source==='upload'))throw new Error('请先上传真实商品图片，再使用 AI帮写');draft.textMode='live';markDirty();await save();");
replace('真实 AI 识图完成，分析已保存','AI帮写完成，五项商品资料已保存');
await writeFile(f,s);
