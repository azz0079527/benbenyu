const task=await taskSpace('sku-set-workbench-20261111');
const page=task.page('p1');
const fs=await import('node:fs/promises');
const target=JSON.parse(await fs.readFile('D:/电商/APP/chatGPT/shiguang-studio/output/sku-qa-project.json','utf8'));
await page.goto(target.url);
console.log({spaceId:task.spaceId});
console.log(await page.snapshot());
