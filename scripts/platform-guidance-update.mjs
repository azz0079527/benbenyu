import fs from 'node:fs';
for(const name of ['gallery','product-brief']){
 const path=new URL('../lib/'+name+'.mjs',import.meta.url);let s=fs.readFileSync(path,'utf8');
 if(name==='gallery'){
  s=s.replace('整套统一视觉指导：${p.globalVisualDirection||p.style}', '${platformGuidance(p)}\\n整套统一视觉指导：${p.globalVisualDirection||p.style}');
  s=s.replace('const globalVisualDirection=`${p.style}。','const globalVisualDirection=`${platformGuidance(p)}\\n${p.style}。');
  s=s.replace('风格：${p.style}。销售平台：','${platformGuidance(p)}\\n风格：${p.style}。销售平台：');
 }else{
  s="import {platformGuidance} from './platform.mjs';\n"+s;
  s=s.replace('；风格偏好参考：${project.style}。','；风格偏好参考：${project.style}。\n${platformGuidance(project)}');
 }
 fs.writeFileSync(path,s);
}
