const task=await taskSpace('Shelfie existing project picker 20261108'),page=task.page('p1');console.log({spaceId:task.spaceId});
await page.goto('http://127.0.0.1:4318/#aplus/812a2913-7b46-46ed-86da-0e5c55c380f6');await page.waitForSelector('[data-gallery-group="project"]');
console.log((await page.snapshot()).slice(0,300));await page.click('[data-gallery-group="project"]');
console.log(await page.evaluate(()=>({dialog:document.querySelector('#dialog').open,menu:!!document.querySelector('.gallery-space-menu'),projects:[...document.querySelectorAll('[data-space-select]')].map(e=>e.innerText),newButton:!!document.querySelector('.gallery-space-menu [data-space-new]')})));
const first=await page.evaluate(()=>document.querySelector('[data-space-select]')?.dataset.spaceSelect);if(!first)throw Error('No existing project in picker');
await page.click('[data-space-select="'+first+'"]');await page.click('[data-space-toggle]');
console.log(await page.evaluate(()=>({menuReopened:!!document.querySelector('.gallery-space-menu'),selected:document.querySelector('[data-space-select][aria-pressed="true"]')?.innerText})));
await task.finish({keep:[]});
