import fs from 'node:fs';
const path=new URL('../public/app.js',import.meta.url);let s=fs.readFileSync(path,'utf8');
const old="const scale=Math.min(...String(c.size||'1024x1024').split('x').map(Number))/1024;c.size=state.config.sizes[el.value+(scale>1?'-'+scale+'K':'')]||state.config.sizes[el.value];";
if(!s.includes(old))throw Error('Ratio handler not found');
s=s.replace(old,'c.size=resizedTaskSize(c.size,el.value);');fs.writeFileSync(path,s);
