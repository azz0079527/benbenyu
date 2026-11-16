import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { settings, textPlan } from '../lib/provider.mjs';

// Explicit, one-time text vision test requested by the workspace owner.
// This does not enable the background queue or image model requests.
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const db=new DatabaseSync(path.join(root,'data','studio.sqlite'),{readOnly:true});
const get=(kind,id)=>{const row=db.prepare('SELECT body FROM records WHERE kind=? AND id=?').get(kind,id);return row?JSON.parse(row.body):null;};
const project=get('projects',process.argv[2]);
if(!project)throw new Error('请提供有效的企划 ID。');
const assets=project.assetIds.map(id=>get('assets',id)).filter(a=>a&&a.source==='upload');
if(!assets.length)throw new Error('当前企划没有真实上传的商品图片。');
const config=settings(get('settings','provider')||{});
db.close();
const started=Date.now();
const result=await textPlan({...config,allowed:true},'这是用户授权的一次文本识图连接测试。请只根据图片中可见信息，识别主要商品。输出JSON：{"product":"简短商品名","brief":"150字以内的外形、颜色、可见结构与待确认项，不推断材质、尺寸、性能或认证","style":"一句适合该商品的电商视觉风格建议"}。',assets.slice(0,1));
if(typeof result.product!=='string'||typeof result.brief!=='string'||typeof result.style!=='string')throw new Error('接口返回成功，但分析结构不完整。');
const report={testedAt:new Date().toISOString(),projectId:project.id,model:config.textModel,durationMs:Date.now()-started,source:'ai',...result};
await writeFile(path.join(root,'data','text-api-test.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
