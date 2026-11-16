const task=await taskSpace(5),page=task.page('p1');
const fs=await import('node:fs/promises');
const fixture=JSON.parse(await fs.readFile('D:/电商/APP/chatGPT/shiguang-studio/output/planning-preview/upload-fixture.json','utf8'));
console.log(await page.evaluate(()=>({columns:getComputedStyle(document.querySelector('.upload-preview-grid')).gridTemplateColumns,items:[...document.querySelectorAll('.upload-preview-item')].map(e=>({top:e.getBoundingClientRect().top,width:e.getBoundingClientRect().width})),inputs:[...document.querySelectorAll('input[type=file]')].map(e=>({id:e.id,label:e.getAttribute('aria-label')}))})));
await page.setInputFiles('input[aria-label="继续上传商品图片"]',['D:/电商/APP/chatGPT/shiguang-studio/data/files/'+fixture.filename]);
await page.waitForFunction(()=>document.body.innerText.includes('重复'));
console.log(await page.evaluate(()=>({count:document.querySelectorAll('.upload-preview-item').length,toasts:[...document.querySelectorAll('.toast')].map(e=>e.innerText)})));
await task.finish({keep:[]});
