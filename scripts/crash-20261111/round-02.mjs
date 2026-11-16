const task = await taskSpace(27); const page=task.page('p1');
console.log(await page.snapshot());
console.log(await page.evaluate(()=>({nodes:document.querySelectorAll('*').length,images:document.images.length,resources:performance.getEntriesByType('resource').map(e=>({name:e.name.split('/').pop(),ms:Math.round(e.duration),bytes:e.transferSize})).slice(-12)})));
