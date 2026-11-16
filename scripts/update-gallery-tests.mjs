import {readFile,writeFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const f=new URL('test/text-flow.test.mjs',root);let s=await readFile(f,'utf8');s=s.replaceAll("prompt.includes('输出 {\"cards\"')","prompt.includes('globalVisualDirection')");
s=s.replace("{cards:[{title:'AI 主图',description:'AI 构图',prompt:'AI 生图提示词'}]}","{globalVisualDirection:'统一紫色与柔和侧光',items:[{name:'AI 主图',role:'AI 构图',prompt:'AI 生图提示词',imgRatio:'1:1',referenceImageNumbers:[1]}]}");
s=s.replace('await new Promise(r=>mock.close(r));','mock.closeAllConnections();await new Promise(r=>mock.close(r));');await writeFile(f,s);
const wf=new URL('test/workflow.test.mjs',root);s=await readFile(wf,'utf8');s=s.replace('archive.length-12),3','archive.length-12),4');await writeFile(wf,s);
