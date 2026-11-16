import fs from 'node:fs';
const path=new URL('../public/app.js',import.meta.url);
let code=fs.readFileSync(path,'utf8');
const start=code.indexOf('<header class="topbar">'),end=code.indexOf('</header>',start)+9;
if(start<0||end<9)throw Error('Header missing');
code=code.slice(0,start)+'${appHeader()}'+code.slice(end);
const header=`function appHeader(){return \`<header class="topbar app-header"><div class="header-identity"><a class="header-brand" href="#home" aria-label="Shelfie 首页"><img src="/brand-icon.svg" alt=""><strong>Shelfie</strong></a><span class="header-activity" data-service-slot="activity" title="活动功能上线后开放">✧ 活动专区 · 敬请期待</span><div class="breadcrumb"><strong>\${names[route]||'创作'}</strong></div></div><nav class="top-actions" aria-label="账号与服务"><div class="header-services" aria-label="预留服务入口"><button class="header-service" data-service-slot="invite" disabled title="邀请功能上线后开放">♧ 邀请好友</button><button class="header-service" data-service-slot="support" disabled title="客服功能上线后开放">☏ 客服</button><span class="header-points" data-service-slot="points" title="积分功能上线后开放">积分 <b>—</b></span><button class="header-service" data-service-slot="checkin" disabled title="签到功能上线后开放">签到</button><button class="header-membership" data-service-slot="membership" disabled title="会员功能上线后开放">会员中心</button></div><a class="header-settings" href="#settings" title="\${state.settings.textReady?'AI 识图已就绪':'AI 识图待配置'} · \${state.settings.imageReady?'AI 生图已就绪':'AI 生图待配置'}"><span class="tiny-dot"></span>接口配置</a><button class="avatar small header-account" data-service-slot="account" disabled title="账号功能上线后开放" aria-label="账号（上线后开放）">我</button></nav></header>\`;}
`;
code=code.replace('function intro(',header+'function intro(');
const wb=code.indexOf('function workbench()');
const introStart=code.indexOf('${intro(',wb),introEnd=code.indexOf('<div class="workflow">',introStart);
code=code.slice(0,introStart)+'<div class="workbench-toolbar">'+code.slice(introEnd);
const insert=code.indexOf('${imageModelSuggestions()}',introStart);
code=code.slice(0,insert)+'<div class="workspace-actions">${btn(\'new-current\',\'＋ 新建企划\',\'outline\')}${btn(\'save\',\'保存企划\',\'outline\')}<span id="save-state" class="save-state"></span></div></div>'+code.slice(insert);
fs.writeFileSync(path,code);
