const task=await taskSpace(28),page=task.page('p1');
console.log(await page.snapshot());
console.log(await page.evaluate(()=>({url:location.href,rootClass:document.querySelector('#app')?.className,styles:[...document.styleSheets].map(s=>s.href)})));
