import fs from 'node:fs';
const path=new URL('../public/app.js',import.meta.url);let s=fs.readFileSync(path,'utf8');
const old="['function','当前功能：'+(names[draft?.kind||route]||'创作')]";
if(!s.includes(old))throw Error('Grouping label missing');
s=s.replace(old,"['function','按当前功能']");fs.writeFileSync(path,s);
