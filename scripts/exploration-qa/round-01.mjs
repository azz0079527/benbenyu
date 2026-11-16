const {readFile}=await import('node:fs/promises');
const setup=JSON.parse(await readFile('D:/电商/APP/chatGPT/shiguang-studio/output/exploration-qa.json','utf8'));
const task=await taskSpace('exploration-button-20261111');console.log({spaceId:task.spaceId});
const page=task.page('p1');await page.goto(setup.base+'/#sets/'+setup.id);
await page.waitForSelector('[data-action="explore-direction"]',{state:'visible'});
console.log(await page.snapshot());
