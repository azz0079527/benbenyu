import fs from 'node:fs';
const file='D:/电商/APP/chatGPT/shiguang-studio/public/app.js';
let s=fs.readFileSync(file,'utf8');
s=s.replace("planningMode:kind==='aplus'?'free':'smart'","planningMode:['sets','aplus'].includes(kind)?'free':'smart'");
s=s.replace("kind==='sets'?{mainCount:1,detailCount:3}","kind==='sets'?{mainCount:1,detailCount:3,freeTypes:[]}");
s=s.replace("const mode=p.planningMode||'smart'","const mode=p.planningMode||(p.kind==='sets'?'free':'smart')");
fs.writeFileSync(file,s);
