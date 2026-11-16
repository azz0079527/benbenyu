import fs from 'node:fs';
const serverPath=new URL('../server.mjs',import.meta.url);let server=fs.readFileSync(serverPath,'utf8');server=server.replace("style:text(b.style,1500)||config.styles[0]","style:text(b.style,1500)");fs.writeFileSync(serverPath,server);
const path=new URL('../public/app.js',import.meta.url);let s=fs.readFileSync(path,'utf8');
s=s.replace("style:template?.style||state.config.styles[0]","style:template?.style||''");
s=s.replace("if(k==='style'&&draft.styleDirections?.length)draft.selectedStyleDirectionId=null;","if(k==='style')draft.selectedStyleDirectionId=el.value.trim()?'custom':null;");
s=s.replaceAll('<textarea data-field="style" rows="6">','<textarea data-field="style" rows="6" placeholder="选择上方方向，或直接输入你想要的配色、光线、场景与构图">');
s=s.replaceAll('<textarea data-field="style" rows="2">','<textarea data-field="style" rows="2" placeholder="选择上方方向，或手动输入自定义风格">');
fs.writeFileSync(path,s);
