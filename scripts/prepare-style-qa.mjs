import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
const r=await fetch('http://127.0.0.1:4318/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'简短视觉方向验证（测试）',kind:'sets',assetIds:['sample-product'],executionMode:'confirm',mode:'demo'})});
const p=await r.json();if(!r.ok)throw Error(p.error);
p.styleDirections=Array.from({length:3},(_,i)=>({id:'style-'+i,title:['奶油餐桌 · 暖光','冷静科技 · 冰川蓝','自然留白 · 鼠尾草'][i],reason:'测试方向说明'.repeat(15),palette:'奶油白与暖杏色',lighting:'柔和自然光',scene:'简洁餐桌',composition:'主体居中，留出标题空间'}));
const db=new DatabaseSync('data/studio.sqlite');db.prepare("UPDATE records SET body=? WHERE kind='projects' AND id=?").run(JSON.stringify(p),p.id);db.close();
fs.writeFileSync('output/planning-preview/style-fixture.json',JSON.stringify({id:p.id}));console.log(p.id);
