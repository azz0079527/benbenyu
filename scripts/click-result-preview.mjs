import fs from 'node:fs';
const path=new URL('../public/app.js',import.meta.url);let s=fs.readFileSync(path,'utf8');
const start=s.indexOf('function jobCard('),end=s.indexOf('\n',start);
let card=s.slice(start,end);
card=card.replace('<img src="${a.url}" alt="${esc(j.title)}" loading="lazy" decoding="async" width="1024" height="1024">','<button class="result-preview" data-action="preview" data-id="${a.id}" aria-label="查看图片：${esc(j.title)}"><img src="${a.url}" alt="${esc(j.title)}" loading="lazy" decoding="async" width="1024" height="1024"></button>');
card=card.replace("${btn('preview','放大','text-button',`data-id=\"${a.id}\"`)}",'');
if(card===s.slice(start,end)||card.includes("'放大'"))throw Error('Result template did not update');
s=s.slice(0,start)+card+s.slice(end);fs.writeFileSync(path,s);
