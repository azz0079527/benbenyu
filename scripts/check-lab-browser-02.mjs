const task=await taskSpace(50);const page=task.page('p1');
await page.waitForFunction(()=>!document.body.innerText.includes('正在打开Shelfie'),undefined,{timeout:12000});
console.log(await page.snapshot());
