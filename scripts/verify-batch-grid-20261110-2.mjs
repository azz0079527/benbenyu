const task=await taskSpace(15),page=task.page('p1');
console.log(await page.evaluate(()=>({drawerHidden:document.querySelector('#plan-drawer')?.hidden,buttons:document.querySelectorAll('[data-action="toggle-batch-images"]').length})));
await page.click('[data-action="toggle-batch-images"] >> nth=0');
console.log(await page.evaluate(()=>({hidden:document.querySelector('.compact-batch-images').hidden,label:document.querySelector('[data-action="toggle-batch-images"]').textContent})));
await page.click('[data-action="toggle-batch-images"] >> nth=0');
console.log(await page.evaluate(()=>({expanded:!document.querySelector('.compact-batch-images').hidden})));
await task.finish({keep:[]});
