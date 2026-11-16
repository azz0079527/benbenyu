const task=await taskSpace(2),page=task.page('p1');
await page.evaluate(()=>document.querySelector('[data-action="open-type-picker"]').scrollIntoView({block:'center'}));
await page.click('[data-action="open-type-picker"]');
console.log(await page.snapshot());
