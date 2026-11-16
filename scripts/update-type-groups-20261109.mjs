import fs from 'node:fs';
const file = new URL('../public/app.js', import.meta.url);
let source = fs.readFileSync(file, 'utf8');
const before = "[['main','商品主图'],['detail','核心转化详情页']]";
const after = "[['main','商品主图'],['conversion','核心转化详情页'],['trust','信任背书详情页'],['marketing','营销素材']]";
if (!source.includes(before)) throw new Error('Expected picker groups missing');
source = source.replace(before, after).replace(".filter(t=>t.outputKind===kind).map(t=>{const selected=pickerItems", ".filter(t=>(t.group||(t.outputKind==='detail'?'conversion':'main'))===kind).map(t=>{const selected=pickerItems");
fs.writeFileSync(file, source);
