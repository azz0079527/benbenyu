import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

test('电商套图恢复作品来源和项目筛选，保留其他企划及历史快照', async () => {
  const source = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
  const context = vm.createContext({
    document: {addEventListener() {}},
    esc: value => String(value ?? ''),
    batchPanels: (_projectId, jobs) => jobs.filter(job => job.batchId).map(job => job.title).join(' '),
    jobCard: job => job.title,
  });
  const run = expression => vm.runInContext(expression, context);
  run(source.slice(source.indexOf("let gallerySource='results'"), source.indexOf('const $=s=>')));
  run(`let draft={id:'a',kind:'sets'},gallerySpaceId='',gallerySpaceMenu=false;
  const state={
    projects:[
      {id:'a',kind:'sets',product:'玻璃杯',projectSpaceId:'space'},
      {id:'b',kind:'sets',product:'餐盘'},
      {id:'c',kind:'clothing',product:'衬衫'},
    ],
    projectSpaces:[{id:'space',name:'自定义项目'}],
    batches:[{id:'snapshot',snapshot:{kind:'sets'}}],
    jobs:[
      {id:'1',projectId:'a',title:'杯子作品',mode:'live'},
      {id:'2',projectId:'b',title:'餐盘作品',mode:'live'},
      {id:'3',projectId:'a',title:'杯子演示',mode:'demo'},
      {id:'4',projectId:'c',title:'服装作品',mode:'live'},
      {id:'5',projectId:'removed',batchId:'snapshot',title:'历史套图',mode:'live'},
    ],
  };`);
  const toolbar = run('galleryToolbar()');
  assert.match(toolbar, /data-gallery-source="examples"[^>]*>▧ 功能示例/);
  assert.match(toolbar, /data-gallery-source="results" aria-pressed="true"[^>]*>✦ 创作结果/);
  assert.match(toolbar, /data-gallery-group="function" aria-pressed="true"[^>]*>按当前功能/);
  assert.match(toolbar, /data-gallery-group="project"[^>]*>按项目/);
  assert.doesNotMatch(toolbar, /免费|提示词/);

  const results = run('galleryContent()');
  assert.match(results, /杯子作品/);
  assert.match(results, /餐盘作品/);
  assert.match(results, /历史套图/);
  assert.doesNotMatch(results, /杯子演示|服装作品/);

  run('gallerySource="examples";');
  const examples = run('galleryContent()');
  assert.match(examples, /杯子演示/);
  assert.doesNotMatch(examples, /杯子作品|餐盘作品|历史套图|服装作品/);

  run('gallerySource="results";galleryGrouping="project";');
  assert.match(run('galleryToolbar()'), /data-space-toggle/);
  const project = run('galleryContent()');
  assert.match(project, /<h3>自定义项目<\/h3>/);
  assert.match(project, /杯子作品/);
  assert.doesNotMatch(project, /杯子演示|餐盘作品|历史套图|服装作品/);

  run('draft={id:"c",kind:"clothing"};galleryGrouping="function";galleryQuery="不存在";');
  assert.match(run('galleryContent()'), /暂无匹配作品/);
  run('galleryQuery="衬衫";');
  assert.match(run('galleryContent()'), /服装作品/);
  assert.equal(run("defaultProjectSpaceName('玻璃杯',new Date('2026-11-08T11:35:00Z'))"),'玻璃杯_20261108_1935');
  assert.equal(run("defaultProjectSpaceName('',new Date('2026-11-08T11:35:00Z'))"),'Shelfie_20261108_1935');
  assert.equal(run("defaultProjectSpaceName('长'.repeat(100)).length"),50);
});

test('创作结果每页 15 个完整任务，翻页回顶、刷新保留页码，按项目重新计数',async()=>{
 const {workspaceContext}=await import('./helpers/workspace-context.mjs');
 const clicks=[],panel={scrollTop:400},content={};
 const context=await workspaceContext({document:{
  addEventListener(type,fn){if(type==='click')clicks.push(fn);},
  querySelector(q){return q==='#project-results'?panel:q==='[data-gallery-content]'?content:null;}
 }});
 const run=code=>vm.runInContext(code,context);
 run(`
  draft={kind:'sets',id:'a'};
  state={projects:[{...draft,projectSpaceId:'space'},{kind:'sets',id:'b'}],projectSpaces:[{id:'space',name:'杯子'}],batches:[],jobs:[]};
  for(let i=0;i<16;i++){
    const batchId='b'+i,projectId=i===15?'b':'a',createdAt=new Date(1700000000000-i*1000).toISOString();
    state.batches.push({id:batchId,projectId,createdAt,counts:{failed:0}});
    for(let n=0;n<2;n++)state.jobs.push({id:i+'-'+n,batchId,projectId,createdAt});
  }
  compactBatchImage=j=>'<i>'+j.id+'</i>';
 `);
 const first=run('galleryContent()');
 assert.match(first,/共 16 个任务 · 第 1 \/ 2 页/);
 assert.equal(first.match(/<i>/g).length,30);
 assert.doesNotMatch(first,/<i>15-/);
 const target={dataset:{setsPage:'2'},closest(q){return q==='[data-sets-page]'||q==='#project-results'?this:null;}};
 for(const click of clicks)await click({target});
 assert.equal(panel.scrollTop,0);
 assert.match(content.innerHTML,/<i>15-0<\/i><i>15-1<\/i>/);
 assert.equal(run('galleryContent()'),content.innerHTML);
 assert.match(run("galleryGrouping='project';galleryContent()"),/共 15 个任务 · 第 1 \/ 1 页/);
 run("galleryGrouping='function';galleryContent();setsPage=2;state.jobs.splice(-2)");
 assert.match(run('galleryContent()'),/第 1 \/ 1 页/);
});
