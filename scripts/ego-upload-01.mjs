const task=await taskSpace('Shelfie duplicate upload grid 20261107'),page=task.page('p1');
const base='http://127.0.0.1:4318',s=await fetch(base+'/api/state').then(r=>r.json());
const seen=new Set(),assets=s.assets.filter(a=>a.source==='upload'&&a.contentHash&&!seen.has(a.contentHash)&&seen.add(a.contentHash)).slice(0,3);
if(assets.length<3)throw Error('需要三张不同的现有上传图片进行布局检查');
const r=await fetch(base+'/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'重复图片与三列预览验证（测试）',kind:'sets',assetIds:assets.map(a=>a.id),mode:'demo',executionMode:'confirm'})});const project=await r.json();if(!r.ok)throw Error(project.error);
const fs=await import('node:fs/promises');await fs.writeFile('D:/电商/APP/chatGPT/shiguang-studio/output/planning-preview/upload-fixture.json',JSON.stringify({id:project.id,filename:assets[0].filename}));
await page.goto(base+'/#sets/'+project.id);await page.waitForSelector('#upload');
console.log({spaceId:task.spaceId});
console.log((await page.snapshot()).slice(0,5900));
