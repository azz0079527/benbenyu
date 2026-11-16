import fs from 'node:fs';
const path=new URL('../public/style.css',import.meta.url);let s=fs.readFileSync(path,'utf8');
const rule='.gallery-control-group:nth-child(2) .selected{background:#dff6fc;color:#087994;box-shadow:none}';
if(!s.includes(rule))throw Error('Selection override missing');
s=s.replace(rule,'');fs.writeFileSync(path,s);
