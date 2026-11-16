const task=await taskSpace(32),page=task.page('p1');
console.log(await page.evaluate(async()=>{const s=await(await fetch('/api/state')).json(),p=s.projects.find(p=>p.id==='bd11e564-bf8c-4af8-ab44-1875d994830b');return {brief:p.brief,explorationNote:p.explorationNote,referenceConflict:s.jobs.filter(j=>j.projectId===p.id).slice(0,5).map(j=>({title:j.title,referenceCount:j.assetIds.length,referencesInText:[...j.prompt.matchAll(/参考图\s*([1-9])/g)].map(x=>x[1])}))};}));
await page.click('button[aria-label="关闭弹窗"]');
await task.finish({keep:[]});
