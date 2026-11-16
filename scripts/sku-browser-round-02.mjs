const task=await taskSpace(16);const page=task.page('p1');
console.log(await page.evaluate(()=>({skuPanel:!!document.querySelector('.sku-panel'),pickers:document.querySelectorAll('[data-task-sku]').length,coverage:document.querySelector('.sku-coverage')?.textContent})));
await page.click('button[data-action="open-plan-drawer"]');
console.log(await page.snapshot());
console.log(await page.screenshot({path:'D:/电商/APP/chatGPT/shiguang-studio/output/sku-plan-desktop.png'}));
