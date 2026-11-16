const task=await taskSpace(2),page=task.page('p1');
console.log(await page.snapshot({scope:'full_page'}));
console.log(await page.evaluate(()=>{const e=document.querySelector('[data-action="open-type-picker"]');return {rect:e?.getBoundingClientRect().toJSON(),scrollY:scrollY,height:innerHeight,documentHeight:document.documentElement.scrollHeight};}));
