import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import * as directions from '../../public/visual-directions.js';

// Run the workspace with its real dependencies. Defer the initial navigation
// until the test has supplied its route, project data and HTTP doubles.
export async function workspaceContext(overrides={},beforeApp){
 const source=await readFile(new URL('../../public/app.js',import.meta.url),'utf8');
 const script=source
  .replace(/^import (\{[^}]+\}) from '\.\/visual-directions\.js';/m,'const $1 = directions;')
  .replace(/^export (?=(?:async )?function )/gm,'')
  .replace(/^(if\(location\.hash.*await navigate\(.*)$/m,'async function startWorkspace(){ $1 }');
 const context=vm.createContext({
  matchMedia:()=>({matches:false,addEventListener(){}}),directions,URLSearchParams,console,performance,structuredClone,crypto:globalThis.crypto,
  location:{hash:'#home'},window:{addEventListener(){}},

  setInterval(){},clearTimeout(){},setTimeout(){},...overrides,
  document:{documentElement:{hasAttribute(){return false;}},addEventListener(){},querySelector(){return null;},querySelectorAll(){return [];},...overrides.document}
 });
 if(beforeApp)await beforeApp(context);
 vm.runInContext(script,context,{filename:'public/app.js'});
 return context;
}
