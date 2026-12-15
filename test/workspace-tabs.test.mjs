import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {workspaceContext} from './helpers/workspace-context.mjs';
import vm from 'node:vm';

test('简报页签切换保留草稿，键盘导航与可见面板一致',async()=>{
  const keys=['product','visual','output'],listeners=[],tabs=keys.map(key=>({dataset:{tab:key},classList:{toggle(){}},attrs:{},setAttribute(k,v){this.attrs[k]=v;},focus(){this.focused=true;}}));
  const panels=keys.map(key=>({dataset:{briefPanel:key},hidden:key!=='product'}));
  const document={addEventListener(type,fn){if(type==='keydown')listeners.push(fn);},querySelectorAll(q){return q.includes('role="tab"')?tabs:q==='[data-brief-panel]'?panels:[];},querySelector(q){return tabs.find(t=>q.includes('"'+t.dataset.tab+'"'));}};
  const context=await workspaceContext({document});
  vm.runInContext('draft={id:"p",brief:"未保存的内容",style:"自定义光线",assetIds:["photo"]};dirty=true;setBriefTab("visual")',context);
  assert.deepEqual(panels.map(p=>p.hidden),[true,false,true]);
  assert.deepEqual(tabs.map(t=>t.attrs['aria-selected']),['false','true','false']);
  assert.deepEqual(tabs.map(t=>t.tabIndex),[-1,0,-1]);
  assert.equal(vm.runInContext('draft.brief',context),'未保存的内容');assert.equal(vm.runInContext('dirty',context),true);
  const event={key:'ArrowRight',target:{closest(selector){return selector==='[role="tab"][data-action="brief-tab"]'?tabs[1]:null;}},preventDefault(){this.prevented=true;}};
  for(const fn of listeners)fn(event);
  assert.deepEqual(panels.map(p=>p.hidden),[true,true,false]);assert.equal(tabs[2].focused,true);assert.equal(event.prevented,true);
  vm.runInContext('setBriefTab("invalid")',context);assert.deepEqual(panels.map(p=>p.hidden),[true,true,false]);
});

test('动效脚本的示例结束标签不会提前截断 HTML script 元素',async()=>{
  const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)];
  const inline=scripts.filter(match=>match[1].trim());
  assert.equal(inline.length,1);
  assert.match(inline[0][1],/const ICON_PAUSE/);
  assert.match(inline[0][1],/const ICON_PLAY/);
  assert.equal((html.match(/<\/script>/g)||[]).length,scripts.length);
});


