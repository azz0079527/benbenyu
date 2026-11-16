import fs from 'node:fs';
const file=new URL('../public/app.js',import.meta.url);
let source=fs.readFileSync(file,'utf8');
const before='const current=draft;const data=structuredClone(current);';
if(!source.includes(before))throw new Error('Save function missing');
source=source.replace(before,"const current=draft;if(current.product?.trim()&&(!current.name||current.name==='未命名商品企划'))current.name=current.product.trim().slice(0,120);const data=structuredClone(current);");
fs.writeFileSync(file,source);
