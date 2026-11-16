const task=await taskSpace('Shelfie project dialog content height 20261108'),page=task.page('p1');console.log({spaceId:task.spaceId});
await page.goto('http://127.0.0.1:4318/#sets/1a3f4964-3f21-4f23-91ae-3978467a8001');
await page.waitForSelector('[data-gallery-group="project"]');
console.log((await page.snapshot()).slice(0,700));
await page.click('[data-gallery-group="project"]');
const dimensions=await page.evaluate(()=>{const d=document.querySelector('#dialog'),f=document.querySelector('.project-space-form'),a=document.querySelector('.project-space-actions');return {height:d.getBoundingClientRect().height,formHeight:f.getBoundingClientRect().height,bottomSpace:d.getBoundingClientRect().bottom-a.getBoundingClientRect().bottom,width:d.getBoundingClientRect().width};});console.log(dimensions);
if(dimensions.bottomSpace>45)throw Error('Unexpected space below buttons');
await page.click('#project-space-form [data-action="close-dialog"]');await task.finish({keep:[]});
