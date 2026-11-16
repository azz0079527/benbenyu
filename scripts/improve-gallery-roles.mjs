import fs from 'node:fs';const path=new URL('../lib/gallery.mjs',import.meta.url);let s=fs.readFileSync(path,'utf8');
s=s.replace('const globalVisualDirection=`${platformGuidance(p)}', 'const globalVisualDirection=`${materialRenderingGuidance(p)}\\n${platformGuidance(p)}');
s=s.replace('已提供资料：${p.brief}\\n${platformGuidance(p)}', '已提供资料：${p.brief}\\n${imageRoleGuidance({...d,title:d.name,description:d.goal})}\\n${materialRenderingGuidance(p)}\\n${platformGuidance(p)}');
s=s.replace('prompt:`${c.prompt}\\n${platformGuidance(p)}', 'prompt:`${c.prompt}\\n${imageRoleGuidance(c)}\\n${materialRenderingGuidance(p)}\\n${platformGuidance(p)}');
fs.writeFileSync(path,s);
