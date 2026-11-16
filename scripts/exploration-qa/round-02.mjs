const fs=await import('node:fs/promises');
const file='D:/电商/APP/chatGPT/shiguang-studio/output/exploration-qa.json';const setup=JSON.parse(await fs.readFile(file,'utf8'));
async function api(route,body){const r=await fetch(setup.base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error(await r.text());return r.json();}
const image=await api('/api/assets',{name:'测试商品.png',data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII='});
let p=await api('/api/projects',{kind:'sets',product:'浏览器测试杯',assetIds:[image.id],planningMode:'free',freeTypes:[{id:'poster',typeId:'poster',name:'主图',goal:'展示商品',outputKind:'main',count:1}],mainCount:1,detailCount:0,executionMode:'confirm',textMode:'demo',mode:'demo'});p=await api(`/api/projects/${p.id}/plan`,{});
setup.id=p.id;await fs.writeFile(file,JSON.stringify(setup));
const task=await taskSpace(31),page=task.page('p1');await page.goto(setup.base+'/#sets/'+p.id);
await page.waitForSelector('[data-action="explore-direction"]',{state:'visible'});
console.log(await page.snapshot());
