const task=await taskSpace('shelfie-merged-brief-20261110');
console.log({spaceId:task.spaceId});
const page=task.page('p1');
await page.goto('http://127.0.0.1:4318/#sets/0c850291-0e99-48ed-ad08-6599757007b3');
await page.waitForSelector('.combined-output-settings');
console.log(await page.evaluate(()=>({tabs:document.querySelectorAll('.brief-tabs').length,visualInput:!!document.querySelector('[data-field="style"]'),sections:[...document.querySelectorAll('.brief-panels>.brief-section')].map(el=>({name:el.getAttribute('aria-label'),hidden:el.hidden})),scrollable:getComputedStyle(document.querySelector('.brief-panels')).overflowY})));
await task.finish({keep:[]});
