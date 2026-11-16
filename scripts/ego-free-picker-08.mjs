const task=await taskSpace(2),page=task.page('p1');
await page.click('button[aria-label="移除白底商品图"]');
await page.click('button[aria-label="移除极光流光色彩美学"]');
await page.waitForFunction(()=>document.querySelector('#save-state')?.textContent==='已保存到本机',undefined,{timeout:10000});
console.log(await page.evaluate(()=>({rows:document.querySelectorAll('.free-type-row').length,summary:document.querySelector('.planning-hint')?.textContent,saved:document.querySelector('#save-state')?.textContent})));
await task.finish({keep:[]});
