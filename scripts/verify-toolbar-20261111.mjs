const task=await taskSpace('shelfie-toolbar-20261111'),page=task.page('p1');console.log({spaceId:task.spaceId});
await page.goto('http://127.0.0.1:4318/#sets');
await page.waitForSelector('.gallery-display-controls');
console.log(await page.evaluate(()=>{const toolbar=document.querySelector('.gallery-toolbar'),controls=document.querySelector('.gallery-display-controls');return {toolbarRight:toolbar.getBoundingClientRect().right,controlsRight:controls.getBoundingClientRect().right,marginLeft:getComputedStyle(controls).marginLeft,temperatureField:!!document.querySelector('[data-field="temperatureRange"]')};}));
await task.finish({keep:[]});
