import fs from 'node:fs';
const path=new URL('../public/app.js',import.meta.url);let s=fs.readFileSync(path,'utf8');
const old="[['function','按当前功能'],['project','按项目']]";
if(!s.includes(old))throw Error('Gallery grouping missing');
s=s.replace(old,"[['function','当前功能：'+(names[draft?.kind||route]||'创作')],['project','按项目']]");fs.writeFileSync(path,s);
