/* Image replication uses the existing local asset and image-generation services. */
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaults=()=>({uploadMode:'single',referenceIds:[],quantity:1,sizeMode:'ratio',ratio:'1:1',resolution:'1K',width:1200,height:1200,model:'',prompt:''});
let ctx,tab='guide',search='',columns=3,view='grid',pending=false,uploading=false,focusedRole='reference',request=null;
let polishing=false,polishResult=null;
const get=()=>ctx.draft.replica??=defaults();
const asset=id=>ctx.state.assets.find(a=>a.id===id);
const count=()=>ctx.draft.assetIds.length*get().referenceIds.length*get().quantity;
const statusLabels={queued:'排队中',running:'正在生成',succeeded:'已完成',failed:'生成失败'};
const option=(value,label,selected)=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`;
function uploadBox(role,title,max,ids){return `<section class="replica-section" data-replica-zone="${role}" tabindex="0" aria-label="${title}上传区"><div class="replica-section-title"><h2 class="workflow-step-title"><b class="workflow-step-number">${role==='reference'?1:2}</b>${title}</h2><span>${ids.length} / ${max}</span>${role==='reference'?`<button type="button" class="parameter-reset" data-replica-reset aria-label="重置参数" title="重置参数" ${pending||uploading?'disabled':''}>↺</button>`:''}</div><div class="replica-thumbs">${ids.map(id=>{const a=asset(id);return a?`<div class="replica-thumb"><button data-action="preview" data-id="${esc(id)}" aria-label="预览 ${esc(a.name)}"><img src="${esc(a.url)}" alt="${esc(a.name)}"></button><button class="replica-remove" data-replica-remove="${esc(id)}" data-role="${role}" aria-label="移除 ${esc(a.name)}">×</button></div>`:'';}).join('')}</div>${ids.length<max?`<label class="replica-upload"><span aria-hidden="true">＋</span><strong>${ids.length?'继续添加图片':'点击上传或拖入图片'}</strong><small>JPG、PNG、WebP · 每张最多 10MB</small><input type="file" data-replica-upload="${role}" accept="image/png,image/jpeg,image/webp" ${max>1?'multiple':''} aria-label="上传${title}" ${uploading?'disabled':''}></label>`:''}<div class="replica-upload-actions"><button data-replica-library="${role}" ${uploading?'disabled':''}>从素材库选择</button><span>${uploading?'图片保存中…':'点击此区域后可粘贴图片'}</span></div></section>`;}
function guide(){return `<div class="replica-guide"><div class="replica-guide-heading"><span class="replica-kicker">图像复刻</span><h2>参考图的风格，<br>用在你的商品上。</h2><p>保留商品外观，参考构图、光线与场景氛围。<br>上传两类图片，即可直接生成。</p></div><div class="replica-flow"><div><span>01</span><strong>选择参考图</strong><p>提供你希望借鉴的构图与氛围。</p></div><div><span>02</span><strong>上传商品图</strong><p>每张商品图分别匹配所有参考图。</p></div><div><span>03</span><strong>核对生成结果</strong><p>逐图检查细节，下载满意的作品。</p></div></div><div class="replica-rule"><strong>组合如何计算</strong><p>2 张商品图 × 3 张参考图 × 每组合 2 张 = <b>12 张作品</b></p><span>当前本地单批最多 80 张，按已连接模型服务的规则计费。</span></div></div>`;}
function results(){
 const ids=new Set(ctx.state.projects.filter(p=>p.kind==='replica').map(p=>p.id));
 const batches=ctx.state.batches.filter(b=>ids.has(b.projectId)&&(!search||[b.projectName,...ctx.state.jobs.filter(j=>j.batchId===b.id).map(j=>j.title)].some(t=>String(t).includes(search))));
 return `<div class="replica-results-toolbar"><label class="replica-search"><input type="search" data-replica-search placeholder="搜索创作记录" value="${esc(search)}" aria-label="搜索创作记录"></label><div class="replica-view"><button data-replica-view="grid" aria-label="网格视图" aria-pressed="${view==='grid'}">▦</button><button data-replica-view="list" aria-label="列表视图" aria-pressed="${view==='list'}">☷</button><label>列数 <input data-replica-columns type="range" min="2" max="5" value="${columns}" aria-label="图片列数"></label></div></div>${batches.length?batches.map(b=>{const jobs=ctx.state.jobs.filter(j=>j.batchId===b.id);return `<article class="replica-batch"><header><div><h3>${esc(b.projectName)}</h3><p>${new Date(b.createdAt).toLocaleString('zh-CN')} · ${jobs.length} 张 · ${jobs.filter(j=>j.status==='succeeded').length} 张完成</p></div><div class="row"><button data-replica-restore="${esc(b.id)}">载入创作参数</button><details class="batch-more"><summary aria-label="更多批次操作">⋯</summary><div class="batch-more-menu"><button class="text-button task-delete-menu" data-action="request-task-delete" data-kind="batches" data-id="${esc(b.id)}">删除任务</button></div></details></div></header><div class="replica-output-grid ${view==='list'?'is-list':''}" style="--replica-cols:${columns}">${jobs.map(j=>{const a=asset(j.resultId);return `<div class="replica-output"><div class="replica-output-image">${a?`<button data-action="preview" data-id="${esc(a.id)}" aria-label="预览${esc(j.title)}"><img src="${esc(a.url)}" alt="${esc(j.title)}" loading="lazy"></button>`:`<div class="replica-job-state ${j.status==='failed'?'is-failed':''}" role="status"><strong>${statusLabels[j.status]}</strong><span>${esc(j.error||'完成后会自动显示在这里')}</span></div>`}</div><div class="replica-output-meta"><strong>${esc(j.title)}</strong><span>${esc(ctx.imageModelLabel(j.model))}</span>${a?`<a href="${esc(a.url)}?download" download>下载图片 ↓</a>`:''}</div></div>`;}).join('')}</div></article>`;}).join(''):`<div class="replica-empty"><span aria-hidden="true">▧</span><h2>${search?'没有匹配的记录':'创作结果将在这里展示'}</h2><p>${search?'换一个关键词再试。':'上传参考图和商品图，选择参数后开始生成。'}</p><button data-replica-tab="guide">查看操作指南</button></div>`}`;
}
function workbench(context){ctx=context;const p=ctx.draft,r=get(),total=count(),active=ctx.state.jobs.some(j=>j.projectId===p.id&&['queued','running'].includes(j.status));const models=[...new Set([ctx.state.settings.imageModel,...ctx.state.config.imageModels||[],r.model].filter(Boolean))];
 return `<div class="replica-workspace"><div class="replica-layout"><section class="replica-form" aria-label="图像复刻参数"><div class="replica-form-scroll">${uploadBox('reference','参考图',20,r.referenceIds)}<section class="replica-mode"><div role="group" aria-label="商品上传模式">${[['single','单产品'],['batch','批量模式']].map(([value,label])=>`<button data-replica-mode="${value}" aria-pressed="${r.uploadMode===value}" ${uploading?'disabled':''}>${label}</button>`).join('')}</div></section>${uploadBox('product','商品图',r.uploadMode==='single'?1:6,p.assetIds)}<section class="replica-section"><div class="replica-section-title"><h2 class="workflow-step-title"><b class="workflow-step-number">3</b>出图设置</h2></div><label class="replica-label"><span>图片模型</span><select data-replica-field="model" aria-label="图片模型">${option('','跟随全局模型',r.model)}${models.map(m=>option(m,ctx.imageModelLabel(m),r.model)).join('')}</select></label><div class="replica-size-tabs" role="group" aria-label="尺寸模式">${[['ratio','智能比例'],['custom','尺寸库'],['source','参考图比例']].map(([v,l])=>`<button data-replica-size-mode="${v}" aria-pressed="${r.sizeMode===v}" ${v==='source'&&!r.referenceIds.length?'disabled':''}>${l}</button>`).join('')}</div>${r.sizeMode==='ratio'?`<div class="replica-two"><label class="replica-label"><span>输出比例</span><select data-replica-field="ratio" aria-label="输出比例">${['1:1','3:4','4:3','2:3','3:2','4:5','9:16','16:9'].map(v=>option(v,v,r.ratio)).join('')}</select></label><label class="replica-label"><span>分辨率</span><select data-replica-field="resolution" aria-label="分辨率">${['1K','2K','4K'].map(v=>option(v,v,r.resolution)).join('')}</select></label></div>`:`${r.sizeMode==='custom'?`<label class="replica-label"><span>常用尺寸</span><select data-replica-preset aria-label="常用尺寸">${option('','选择预设，或填写宽高','')}${[['1200x1200','商品主图 · 1200 × 1200'],['800x800','白底活动图 · 800 × 800'],['750x1000','详情页分屏 · 750 × 1000'],['1200x1600','竖版封面 · 1200 × 1600']].map(([v,l])=>option(v,l,'')).join('')}</select></label>`:'<p class="replica-hint">使用第一张参考图的比例，按所选分辨率输出。</p>'}<div class="replica-two"><label class="replica-label"><span>宽度 / px</span><input type="number" min="256" max="4096" data-replica-field="width" value="${r.width}" aria-label="图片宽度" ${r.sizeMode==='source'?'readonly':''}></label><label class="replica-label"><span>高度 / px</span><input type="number" min="256" max="4096" data-replica-field="height" value="${r.height}" aria-label="图片高度" ${r.sizeMode==='source'?'readonly':''}></label></div>`}<label class="replica-label"><span>每组合出图 <small>${r.uploadMode==='single'?'1–20 张':'1–4 张'}</small></span><input type="number" data-replica-field="quantity" min="1" max="${r.uploadMode==='single'?20:4}" value="${r.quantity}" aria-label="每组合出图数量"></label><label class="replica-label"><span>创作名称 <small>选填</small></span><input data-replica-name value="${esc(p.name==='未命名商品企划'?'':p.name)}" maxlength="120" placeholder="给这次创作起个名字"></label><label class="replica-label"><span>补充说明 <small>选填 · 最多 2000 字</small></span><textarea data-replica-field="prompt" rows="4" maxlength="2000" placeholder="例如：保留参考图的暖色侧光，商品置于画面中心，背景不出现文字。">${esc(r.prompt)}</textarea></label><div class="replica-prompt-actions"><button type="button" data-replica-polish ${polishing?'disabled':''} title="使用已配置的文本模型润色"> <span aria-hidden="true">✎</span> ${polishing?'正在润色…':'AI润色'}</button><button type="button" data-replica-prompt-tools><span aria-hidden="true">▣</span> 提示词工具</button></div></section></div><div class="replica-submit"><div class="replica-total"><span>${p.assetIds.length} 商品 × ${r.referenceIds.length} 参考 × ${r.quantity} 张</span><strong>共 <b data-replica-total>${total}</b> 张</strong></div><p class="replica-limit ${total>80?'is-error':''}">${total>80?'超出本地单批 80 张上限，请减少组合。':!ctx.state.settings.imageReady?'图片接口尚未连接，先完成模型设置。':'使用已连接的图片模型，按服务商规则计费。'}</p>${!ctx.state.settings.imageReady?'<a href="#settings">前往模型设置 ↗</a>':''}<button data-replica-generate class="primary" ${pending||uploading||active||!total||total>80||!ctx.state.settings.imageReady?'disabled':''}>${pending?'正在提交…':active?'正在生成，请稍候':'开始图像复刻'}${!pending&&!active?`<span>↗</span>`:''}</button><p class="replica-error" role="alert"></p></div></section><section class="replica-results">${ctx.resultsHeader?ctx.resultsHeader(ctx.draft,{planning:false,extraClass:"replica-results-heading"}):`<header class="replica-results-heading"><h2>生成作品</h2><p>预览图片、核对方案，下载你的商品作品。</p></header>`}<div class="replica-results-scroll" data-replica-results><div data-gallery-content>${ctx.galleryContent?ctx.galleryContent():results()}</div></div></section></div></div>`;
}
// System template text and form labels captured from SeeAny, 2026-11-10.
const systemTemplates=[
  {
    "id": "seeany-system-01",
    "category": "电商主图",
    "name": "通用白底主图（质感清晰）",
    "fields": [
      {
        "label": "主体/商品",
        "placeholder": "请填写主体/商品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：纯白背景；构图：居中留白，完整展示；镜头：50mm标准定焦，轻微俯视；光影：均匀柔光+高光控制，边缘干净；细节：材质纹理清晰、无脏点无折痕；要求：无文字/无水印/无Logo。"
  },
  {
    "id": "seeany-system-02",
    "category": "电商主图",
    "name": "美妆护肤白底（通透高端）",
    "fields": [
      {
        "label": "主体/美妆产品",
        "placeholder": "请填写主体/美妆产品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：纯白背景+轻微反射台面；构图：三分法，瓶身标签清晰可辨（不含可读文字要求时保持干净）；镜头：70mm轻长焦；光影：柔光箱+边缘轮廓光；风格：通透干净、质感高级；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-03",
    "category": "电商主图",
    "name": "3C数码白底（硬朗锐利）",
    "fields": [
      {
        "label": "主体/3C产品",
        "placeholder": "请填写主体/3C产品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：纯白或浅灰白底；构图：对称居中，展示接口与关键结构；镜头：85mm长焦，几何线条端正；光影：冷白柔光+边缘高光，金属质感清晰；风格：科技感、锐利干净；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-04",
    "category": "电商主图",
    "name": "珠宝配饰白底（微距闪耀）",
    "fields": [
      {
        "label": "主体/珠宝配饰",
        "placeholder": "请填写主体/珠宝配饰"
      }
    ],
    "text": "主体：__FIELD_0__；场景：纯白背景+微反光；构图：微距特写+干净留白；镜头：微距长焦；光影：冷光柔光+点状高光，宝石火彩明显但不过曝；风格：奢华高级、细节极致；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-05",
    "category": "电商场景图",
    "name": "家居生活方式场景（暖窗光）",
    "fields": [
      {
        "label": "主体/商品",
        "placeholder": "请填写主体/商品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：温暖客厅/窗边桌面，木质与织物元素；构图：自然摆放，主体清晰突出；镜头：35mm/45mm生活方式摄影；光影：柔和窗光+轻补光；风格：真实温馨、可购物氛围；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-06",
    "category": "电商场景图",
    "name": "厨房餐桌场景（食品/厨电）",
    "fields": [
      {
        "label": "主体/食品或厨电",
        "placeholder": "请填写主体/食品或厨电"
      }
    ],
    "text": "主体：__FIELD_0__；场景：明亮厨房台面/餐桌，搭配少量食材道具；构图：主体前景突出，道具简洁不抢戏；镜头：35mm；光影：自然日光+柔光；风格：清新通透、生活化；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-07",
    "category": "电商场景图",
    "name": "户外运动场景（动感抓拍）",
    "fields": [
      {
        "label": "主体/运动产品",
        "placeholder": "请填写主体/运动产品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：户外山地/城市跑道；构图：低机位广角，速度感；镜头：广角+轻运动模糊（主体保持清晰）；光影：自然阳光+补光；风格：运动、力量、明快；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-08",
    "category": "电商场景图",
    "name": "办公桌面场景（文具/数码）",
    "fields": [
      {
        "label": "主体/办公用品",
        "placeholder": "请填写主体/办公用品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：极简办公桌面，键盘/笔记本/便签少量点缀；构图：干净俯拍或45°角；镜头：50mm；光影：柔光+轻阴影层次；风格：高效清爽、现代感；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-09",
    "category": "电商卖点图",
    "name": "材质细节卖点（微距纹理）",
    "fields": [
      {
        "label": "主体/商品",
        "placeholder": "请填写主体/商品"
      }
    ],
    "text": "主体：__FIELD_0__；重点：展示材质纹理与做工细节（针脚/金属拉丝/皮纹/织物）；构图：超清微距特写，多点对焦；镜头：微距长焦；光影：侧逆光强调纹理，细节不糊；风格：专业产品摄影；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-10",
    "category": "电商卖点图",
    "name": "功能使用场景卖点（手部演示）",
    "fields": [
      {
        "label": "主体/商品",
        "placeholder": "请填写主体/商品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：真实使用动作，手部自然出镜（不露脸或半身可选）；构图：主体功能点居中突出；镜头：50mm；光影：柔光自然；风格：清晰易懂、可信赖；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-11",
    "category": "电商卖点图",
    "name": "对比卖点（前后效果）",
    "fields": [
      {
        "label": "主体/商品",
        "placeholder": "请填写主体/商品"
      }
    ],
    "text": "主体：__FIELD_0__；构图：左右分屏或前后对比（同角度同光线），差异一眼可见；镜头：标准定焦；光影：一致；风格：直观对比、干净专业；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-12",
    "category": "电商卖点图",
    "name": "套装组合卖点（多件陈列）",
    "fields": [
      {
        "label": "主体/套装商品",
        "placeholder": "请填写主体/套装商品"
      }
    ],
    "text": "主体：__FIELD_0__；构图：套装/配件完整陈列，主次分明；镜头：俯拍或45°；光影：均匀柔光，分层清晰；风格：整齐高级、信息密度高但不杂；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-13",
    "category": "人像与模特",
    "name": "服饰全身模特（棚拍干净）",
    "fields": [
      {
        "label": "服饰/穿搭主题",
        "placeholder": "请填写服饰/穿搭主题"
      }
    ],
    "text": "主体：__FIELD_0__；人物：年轻亚洲模特，气质自然；构图：全身，比例协调；场景：干净影棚浅色背景；镜头：85mm人像镜头；光影：柔光箱+轮廓光；风格：电商服饰展示，面料与版型清晰；要求：无文字/无水印/无Logo。"
  },
  {
    "id": "seeany-system-14",
    "category": "人像与模特",
    "name": "穿搭街拍（城市生活）",
    "fields": [
      {
        "label": "穿搭/产品主题",
        "placeholder": "请填写穿搭/产品主题"
      }
    ],
    "text": "主体：__FIELD_0__；人物：自然微笑，松弛感；场景：城市街景/咖啡店外；构图：三分法，主体突出背景虚化；镜头：50mm；光影：自然日光+轻补光；风格：真实街拍、时髦但不夸张；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-15",
    "category": "人像与模特",
    "name": "美妆人像（干净皮肤质感）",
    "fields": [
      {
        "label": "美妆主题/产品",
        "placeholder": "请填写美妆主题/产品"
      }
    ],
    "text": "主体：__FIELD_0__；人物：半身或近景人像，皮肤质感自然；场景：浅色影棚；镜头：85mm；光影：柔光+眼神光，妆面细节清晰；风格：高级干净、商业美妆；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-16",
    "category": "人像与模特",
    "name": "配饰展示（手部/颈部特写）",
    "fields": [
      {
        "label": "配饰/珠宝",
        "placeholder": "请填写配饰/珠宝"
      }
    ],
    "text": "主体：__FIELD_0__；人物：只展示佩戴部位（手腕/耳朵/颈部），皮肤自然；构图：微距特写；镜头：微距长焦；光影：冷白柔光+点状高光；风格：奢华细节、质感清晰；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-17",
    "category": "高级极简",
    "name": "极简灰背景（高级留白）",
    "fields": [
      {
        "label": "主体/商品",
        "placeholder": "请填写主体/商品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：极简灰/米色纯色背景；构图：留白充足、居中偏三分；镜头：60mm定焦；光影：柔光+阴影渐变，质感高级；风格：极简画册风；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-18",
    "category": "高级极简",
    "name": "高级材质台面（石材/木纹）",
    "fields": [
      {
        "label": "主体/商品",
        "placeholder": "请填写主体/商品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：大理石/浅木纹台面+简洁背景；构图：主体突出，道具极少；镜头：50mm；光影：柔和侧光，层次分明；风格：高端家居杂志感；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-19",
    "category": "高级极简",
    "name": "单品静物（产品像艺术品）",
    "fields": [
      {
        "label": "主体/商品",
        "placeholder": "请填写主体/商品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：纯色背景+轻微投影；构图：对称/几何构图；镜头：85mm；光影：定向柔光形成高级阴影；风格：艺术静物、极简高级；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-20",
    "category": "高级极简",
    "name": "黑白极简（高对比质感）",
    "fields": [
      {
        "label": "主体/商品",
        "placeholder": "请填写主体/商品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：黑/白极简背景（高对比）；构图：强留白，主体轮廓清晰；镜头：70mm；光影：边缘轮廓光+柔光填充；风格：极简高级、硬朗质感；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-21",
    "category": "科技未来",
    "name": "赛博霓虹产品海报感（无字）",
    "fields": [
      {
        "label": "主体/产品",
        "placeholder": "请填写主体/产品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：深色空间+霓虹光带/粒子；构图：中心构图，背景虚化；镜头：35mm；光影：蓝紫霓虹边光+冷光主光；风格：赛博未来、金属质感强；要求：无文字/无水印/无Logo。"
  },
  {
    "id": "seeany-system-22",
    "category": "科技未来",
    "name": "未来实验室台面（玻璃金属）",
    "fields": [
      {
        "label": "主体/产品",
        "placeholder": "请填写主体/产品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：玻璃/金属台面，实验室灯带；构图：对称与几何线条；镜头：50mm；光影：冷白柔光+边缘高光；风格：高级科技、干净硬朗；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-23",
    "category": "科技未来",
    "name": "悬浮展台（未来展会）",
    "fields": [
      {
        "label": "主体/产品",
        "placeholder": "请填写主体/产品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：未来感悬浮展台+体积光；构图：产品悬浮居中，背景简洁；镜头：60mm；光影：体积光+轮廓光，质感突出；风格：未来展厅、视觉冲击；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-24",
    "category": "科技未来",
    "name": "暗黑金属质感（高端硬核）",
    "fields": [
      {
        "label": "主体/产品",
        "placeholder": "请填写主体/产品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：暗黑金属背景+细微烟雾；构图：低调奢华，突出轮廓与材质；镜头：85mm；光影：窄条硬光+柔光填充；风格：硬核高端、电影感；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-25",
    "category": "国风东方",
    "name": "国风古镇人像（柔光光晕）",
    "fields": [
      {
        "label": "主题/人物设定",
        "placeholder": "请填写主题/人物设定"
      }
    ],
    "text": "主体：__FIELD_0__；人物：东方气质，发髻/简约发簪；场景：古镇小巷/石桥/青砖；构图：竖构图，全身或半身；镜头：85mm；光影：暖光逆光+柔焦光晕；风格：唯美国风写实；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-26",
    "category": "国风东方",
    "name": "园林庭院（高级国风电商）",
    "fields": [
      {
        "label": "主体/商品或人物",
        "placeholder": "请填写主体/商品或人物"
      }
    ],
    "text": "主体：__FIELD_0__；场景：中式园林/回廊/竹影；构图：三分法，主体突出；镜头：50mm；光影：斑驳日光+柔光填充；风格：国风高级、商业摄影质感；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-27",
    "category": "国风东方",
    "name": "水墨留白（东方极简）",
    "fields": [
      {
        "label": "主体/商品",
        "placeholder": "请填写主体/商品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：水墨留白背景+淡墨山水意境；构图：大量留白，主体清晰；镜头：60mm；光影：柔和、对比适中；风格：东方极简、雅致；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-28",
    "category": "国风东方",
    "name": "国潮商业海报感（无字）",
    "fields": [
      {
        "label": "主体/商品或人物",
        "placeholder": "请填写主体/商品或人物"
      }
    ],
    "text": "主体：__FIELD_0__；场景：国潮纹样/祥云纹理（低饱和不抢主体）；构图：中心构图，层次丰富；镜头：35mm；光影：暖冷对比+轮廓光；风格：国潮现代融合；要求：无文字/无水印/无Logo。"
  },
  {
    "id": "seeany-system-29",
    "category": "节日与营销活动",
    "name": "双11/大促氛围（无字）",
    "fields": [
      {
        "label": "主体/商品",
        "placeholder": "请填写主体/商品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：电商大促氛围背景（礼盒/彩带/光点），保持干净不过度杂乱；构图：主体居中，预留留白区域（不生成可读文字）；镜头：50mm；光影：高亮氛围光+柔光；风格：热闹、喜庆、强吸引力；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-30",
    "category": "节日与营销活动",
    "name": "圣诞氛围（无字）",
    "fields": [
      {
        "label": "主体/商品",
        "placeholder": "请填写主体/商品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：圣诞树虚化灯串/松枝/雪花点缀；构图：主体清晰突出，道具少而精；镜头：50mm；光影：暖光灯串+柔光主光；风格：温暖节日、礼赠感；要求：无文字/无水印。"
  },
  {
    "id": "seeany-system-31",
    "category": "节日与营销活动",
    "name": "新年春节国潮氛围（无字）",
    "fields": [
      {
        "label": "主体/商品",
        "placeholder": "请填写主体/商品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：红金新年氛围（灯笼/窗花纹理抽象化），不过分拥挤；构图：中心构图+留白；镜头：60mm；光影：暖光+金色高光；风格：喜庆高级、国潮礼赠；要求：无文字/无水印/无Logo。"
  },
  {
    "id": "seeany-system-32",
    "category": "节日与营销活动",
    "name": "情人节礼赠氛围（无字）",
    "fields": [
      {
        "label": "主体/商品",
        "placeholder": "请填写主体/商品"
      }
    ],
    "text": "主体：__FIELD_0__；场景：柔粉/奶油色背景+花瓣/丝带点缀；构图：主体居中，氛围柔和；镜头：85mm；光影：柔光+轻微光晕；风格：浪漫高级、礼赠感强；要求：无文字/无水印。"
  }
];
let systemIndex=0;const systemValues={};
let tool={tab:'generate',projectId:null,busy:false,library:false,modes:{generate:{description:'',ids:[],result:''},image:{description:'',ids:[],result:''},video:{description:'',ids:[],result:''}}};
const toolTabs=[['generate','AI生成'],['image','图片反推'],['video','视频反推'],['mine','我的模板'],['system','系统模板']];
const toolMode=()=>tool.modes[tool.tab];
function myTemplates(){try{return JSON.parse(localStorage.getItem('shelfie.replica.promptTemplates.v1')||'[]').filter(t=>typeof t.name==='string'&&typeof t.text==='string').slice(0,100);}catch{return [];}}
function storeTemplates(items){localStorage.setItem('shelfie.replica.promptTemplates.v1',JSON.stringify(items));}
function promptToolsDialog(){if(tool.projectId!==ctx.draft.id){tool.projectId=ctx.draft.id;for(const mode of Object.values(tool.modes)){mode.description='';mode.ids=[];mode.result='';}}tool.tab='generate';renderTool();}
function systemText(){const t=systemTemplates[systemIndex];return t.text.replace(/__FIELD_(\d+)__/g,(_,i)=>systemValues[t.id]?.[i]||'');}
function systemPanel(){
 const selected=systemTemplates[systemIndex],categories=[...new Set(systemTemplates.map(t=>t.category))];
 return '<div class="replica-system-layout"><div class="replica-system-list">'+categories.map(category=>'<section><h3>'+esc(category)+'</h3><div>'+systemTemplates.map((t,i)=>t.category===category?'<button data-rt-system="'+i+'" aria-pressed="'+(systemIndex===i)+'">'+esc(t.name)+'</button>':'').join('')+'</div></section>').join('')+'</div><section class="replica-system-detail"><h3>'+esc(selected.name)+'</h3>'+selected.fields.map((f,i)=>'<label><span>'+esc(f.label)+'</span><input data-rt-system-field="'+i+'" maxlength="300" placeholder="'+esc(f.placeholder)+'" value="'+esc(systemValues[selected.id]?.[i]||'')+'"></label>').join('')+'<div class="replica-system-preview" data-rt-system-preview>'+esc(systemText())+'</div><button class="primary" data-rt-system-apply>一键套用到补充说明</button></section></div>';
}
function renderTool(){
 const mode=toolMode(),templates=myTemplates();
 const content=mode?`<section class="replica-tool-card"><strong>${tool.tab==='video'?'上传视频':'上传图片'} <small>${tool.tab==='generate'?'（可选，最多 6 张图片）':tool.tab==='image'?'（最多 6 张图片）':'（提取 3 帧分析画面，最多 50MB）'}</small></strong><div class="replica-tool-upload-row">${mode.ids.map(id=>{const a=asset(id);return a?`<div class="replica-tool-thumb"><img src="${esc(a.url)}" alt="${esc(a.name)}"><button data-rt-remove="${esc(id)}" aria-label="移除图片" ${tool.busy?'disabled':''}>×</button></div>`:'';}).join('')}<div class="replica-tool-upload"><label class="outline">↑ 本地上传<input type="file" data-rt-upload accept="${tool.tab==='video'?'video/mp4,video/webm,video/quicktime':'image/png,image/jpeg,image/webp'}" ${tool.tab==='video'?'':'multiple'} ${tool.busy?'disabled':''}></label>${tool.tab!=='video'?`<button class="primary" data-rt-library ${tool.busy?'disabled':''}>▧ 素材库</button><small>支持复制粘贴</small>`:'<small>分析关键帧的视觉风格</small>'}</div></div>${tool.library?`<div class="replica-tool-library">${ctx.state.assets.filter(a=>['image/png','image/jpeg','image/webp'].includes(a.mime)).map(a=>`<button data-rt-asset="${esc(a.id)}" aria-label="选择 ${esc(a.name)}" aria-pressed="${mode.ids.includes(a.id)}"><img src="${esc(a.url)}" alt="${esc(a.name)}"></button>`).join('')||'<p>暂无图片，请先上传。</p>'}</div>`:''}<textarea data-rt-description rows="3" maxlength="2000" aria-label="提示词需求" placeholder="${tool.tab==='generate'?'直接描述需求，我将生成电商风格提示词':tool.tab==='image'?'补充需要重点分析的构图、光线或场景（可选）':'补充需要分析的视频画面要求（可选）'}" ${tool.busy?'disabled':''}>${esc(mode.description)}</textarea><footer><small>${tool.busy?'正在处理，请稍候…':'内容由AI生成，请注意鉴别'}</small><button class="primary" data-rt-generate ${tool.busy?'disabled':''}>${tool.busy?'正在处理…':tool.tab==='generate'?'使用AI生成':'开始反推'}</button></footer></section>${mode.result?`<section class="replica-tool-card replica-tool-result"><strong>生成结果</strong><textarea data-rt-result rows="8" maxlength="2000" aria-label="生成的提示词">${esc(mode.result)}</textarea><div class="replica-tool-template-save"><input data-rt-template-name maxlength="60" placeholder="模板名称（保存时填写）" aria-label="模板名称"><button class="outline" data-rt-save>保存为模板</button></div><footer><small>使用后将替换补充说明</small><button class="primary" data-rt-apply>使用提示词</button></footer></section>`:''}`:`<div class="replica-tool-templates">${templates.length?templates.map((t,i)=>`<article><h3>${esc(t.name)}</h3><p>${esc(t.text)}</p><footer>${tool.tab==='mine'?`<button class="outline" data-rt-delete="${i}">删除</button>`:''}<button class="primary" data-rt-template="${i}">使用模板</button></footer></article>`).join(''):'<div class="replica-tool-empty"><h3>还没有保存的模板</h3><p>生成提示词后，可以保存到这里反复使用。</p></div>'}</div>`;
 ctx.modal(`<section class="replica-tool-drawer"><h2>提示词工具</h2><div class="replica-tool-tabs" role="tablist" aria-label="提示词工具类型">${toolTabs.map(([id,label])=>`<button role="tab" data-rt-tab="${id}" aria-selected="${tool.tab===id}" ${tool.busy?'disabled':''}>${label}</button>`).join('')}</div><div class="replica-tool-body" tabindex="0" aria-label="提示词工具内容">${tool.tab==='system'?systemPanel():content}</div><p class="replica-tool-error" role="alert"></p></section>`);
}
async function uploadToolImages(files){
 if(tool.busy)return;await ctx.withBusy(async()=>{tool.busy=true;renderTool();try{for(const file of files){if(toolMode().ids.length>=6){ctx.toast('最多添加 6 张图片');break;}if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10*1024*1024)throw Error('请选择不超过 10MB 的 JPG、PNG、WebP 图片');const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('图片读取失败'));r.readAsDataURL(file);});const a=await ctx.api('/api/assets','POST',{name:file.name,data});if(!ctx.state.assets.some(v=>v.id===a.id))ctx.state.assets.unshift(a);if(!toolMode().ids.includes(a.id))toolMode().ids.push(a.id);}}finally{tool.busy=false;renderTool();}});
}
async function uploadToolVideo(file){
 if(tool.busy||!file)return;if(file.size>50*1024*1024)throw Error('请选择不超过 50MB 的视频');
 await ctx.withBusy(async()=>{tool.busy=true;renderTool();const url=URL.createObjectURL(file),video=document.createElement('video');video.muted=true;video.preload='auto';try{
  video.src=url;await new Promise((resolve,reject)=>{video.onloadedmetadata=resolve;video.onerror=()=>reject(Error('无法读取该视频，请使用 MP4 或 WebM'));});
  if(!Number.isFinite(video.duration)||video.duration<=0)throw Error('无法读取视频时长');
  const ids=[];for(const fraction of [.15,.5,.85]){await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('视频画面读取超时，请换一个视频')),15000);video.onseeked=()=>{clearTimeout(timer);resolve();};video.currentTime=video.duration*fraction;});const canvas=document.createElement('canvas'),scale=Math.min(1,1280/Math.max(video.videoWidth,video.videoHeight));canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);const a=await ctx.api('/api/assets','POST',{name:file.name+' · '+Math.round(fraction*100)+'% 帧.jpg',data:canvas.toDataURL('image/jpeg',.85)});if(!ctx.state.assets.some(v=>v.id===a.id))ctx.state.assets.unshift(a);ids.push(a.id);}toolMode().ids=ids;
 }finally{video.removeAttribute('src');video.load();URL.revokeObjectURL(url);tool.busy=false;renderTool();}});
}
async function toolClick(b){
 if(tool.busy)return;
 if(b.dataset.rtSystem!==undefined){const i=Number(b.dataset.rtSystem);if(!systemTemplates[i])return;systemIndex=i;const scroll=document.querySelector('.replica-system-list')?.scrollTop||0;renderTool();document.querySelector('.replica-system-list').scrollTop=scroll;}
 else if(b.hasAttribute('data-rt-system-apply')){const text=systemText();if(text.length>2000){ctx.toast('填写后超过 2000 字，请精简填写内容');return;}get().prompt=text;changed();document.querySelector('#dialog').close();paint();ctx.toast('已套用系统模板');}
 else if(b.dataset.rtTab){tool.tab=b.dataset.rtTab;tool.library=false;renderTool();}
 else if(b.hasAttribute('data-rt-library')){tool.library=!tool.library;renderTool();}
 else if(b.dataset.rtAsset){const ids=toolMode().ids;if(ids.includes(b.dataset.rtAsset))ids.splice(ids.indexOf(b.dataset.rtAsset),1);else if(ids.length<6)ids.push(b.dataset.rtAsset);else ctx.toast('最多添加 6 张图片');renderTool();}
 else if(b.dataset.rtRemove){toolMode().ids=toolMode().ids.filter(id=>id!==b.dataset.rtRemove);renderTool();}
 else if(b.hasAttribute('data-rt-generate')){
  const mode=toolMode();if(tool.tab==='generate'&&!mode.description.trim()){ctx.toast('请先描述你的需求');return;}if(tool.tab!=='generate'&&!mode.ids.length){ctx.toast(tool.tab==='video'?'请先上传视频':'请先添加参考图片');return;}if(!ctx.state.settings.textReady){ctx.toast('文本服务暂未就绪，请联系管理员');return;}
  await ctx.withBusy(async()=>{tool.busy=true;renderTool();try{const result=await ctx.api('/api/replica/prompt','POST',{mode:tool.tab,description:mode.description,assetIds:mode.ids});mode.result=result.prompt;}finally{tool.busy=false;renderTool();}});
 }
 else if(b.hasAttribute('data-rt-save')){const name=document.querySelector('[data-rt-template-name]').value.trim(),text=toolMode().result.trim();if(!name||!text){ctx.toast('请填写模板名称和内容');return;}const items=myTemplates();if(items.length>=100){ctx.toast('最多保存 100 个模板，请先删除不需要的模板');return;}storeTemplates([{name,text},...items]);ctx.toast('已保存到我的模板');}
 else if(b.dataset.rtDelete!==undefined){const items=myTemplates();items.splice(Number(b.dataset.rtDelete),1);storeTemplates(items);renderTool();}
 else if(b.hasAttribute('data-rt-apply')||b.dataset.rtTemplate!==undefined){const text=b.hasAttribute('data-rt-apply')?toolMode().result.trim():myTemplates()[Number(b.dataset.rtTemplate)]?.text;if(!text||text.length>2000){ctx.toast('提示词须为 1–2000 字');return;}get().prompt=text;changed();document.querySelector('#dialog').close();paint();ctx.toast('已填入补充说明');}
}

async function polishPrompt(){
 if(polishing)return;
 const original=get().prompt,projectId=ctx.draft.id;
 if(!original.trim()){ctx.toast('请先填写需要润色的补充说明');return;}
 if(!ctx.state.settings.textReady){ctx.toast('文本服务暂未就绪，请联系管理员');return;}
 await ctx.withBusy(async()=>{polishing=true;paint();try{
  const result=await ctx.api('/api/replica/polish','POST',{prompt:original});
  if(ctx.draft.id!==projectId)return;
  polishResult={projectId,original,prompt:result.prompt};
  ctx.modal('<section class="replica-prompt-dialog"><h2>AI润色结果</h2><p>确认后替换补充说明，也可以先修改润色结果。</p><textarea data-replica-polished rows="8" maxlength="2000" aria-label="润色结果">'+esc(result.prompt)+'</textarea><footer><button data-action="close-dialog" class="outline">保留原文</button><button data-replica-apply-polish class="primary">使用润色结果</button></footer></section>');
 }finally{polishing=false;paint();}});
}
function paint(){const scroll=document.querySelector('.replica-form-scroll')?.scrollTop||0;ctx.render();const pane=document.querySelector('.replica-form-scroll');if(pane)pane.scrollTop=scroll;}
function changed(){request=null;ctx.markDirty();}
const addFiles=(files,role)=>ctx.withBusy(()=>uploadFiles(files,role));
async function uploadFiles(files,role){if(uploading||pending)return;const p=ctx.draft,projectId=p.id;uploading=true;paint();try{for(const file of files){if(ctx.draft?.id!==projectId)break;const ids=role==='reference'?get().referenceIds:p.assetIds,max=role==='reference'?20:get().uploadMode==='single'?1:6;if(ids.length>=max){ctx.toast(`最多选择 ${max} 张${role==='reference'?'参考图':'商品图'}`);break;}if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10*1024*1024){ctx.toast('请选择不超过 10MB 的 JPG、PNG、WebP 图片');continue;}const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});const a=await ctx.api('/api/assets','POST',{name:file.name,data});if(!ctx.state.assets.some(x=>x.id===a.id))ctx.state.assets.unshift(a);if(!ids.includes(a.id))ids.push(a.id);changed();}if(get().sizeMode==='source'&&get().referenceIds.length){await sourceSize();changed();}await ctx.save();}catch(e){ctx.toast(e.message);}finally{uploading=false;if(ctx.draft?.id===projectId)paint();}}
function library(role){const ids=role==='reference'?get().referenceIds:ctx.draft.assetIds;const images=ctx.state.assets.filter(a=>['image/png','image/jpeg','image/webp'].includes(a.mime));ctx.modal(`<section class="replica-library"><h2>选择${role==='reference'?'参考图':'商品图'}</h2><p>已选图片会保留，按显示顺序添加到当前创作。</p><div>${images.map(a=>`<label><input type="checkbox" data-replica-pick="${esc(a.id)}" ${ids.includes(a.id)?'checked':''}><img src="${esc(a.url)}" alt="${esc(a.name)}"><span>${esc(a.name)}</span></label>`).join('')||'<p>素材库暂无图片，请先本地上传。</p>'}</div><footer><button data-action="close-dialog" class="outline">取消</button><button data-replica-library-confirm="${role}" class="primary">使用所选图片</button></footer></section>`);}
async function sourceSize(){const id=get().referenceIds[0];if(!id)return;const img=new Image();img.src=asset(id).url;await img.decode();const edge={'1K':1024,'2K':2048,'4K':4096}[get().resolution],scale=edge/Math.max(img.naturalWidth,img.naturalHeight);get().width=Math.max(256,Math.round(img.naturalWidth*scale/8)*8);get().height=Math.max(256,Math.round(img.naturalHeight*scale/8)*8);}
function bind(context){ctx=context;const current=()=>ctx.draft?.kind==='replica';
 document.addEventListener('input',e=>{if(!current())return;const el=e.target;if(el.dataset.rtSystemField!==undefined){const t=systemTemplates[systemIndex];(systemValues[t.id]??={})[el.dataset.rtSystemField]=el.value;document.querySelector('[data-rt-system-preview]').textContent=systemText();return;}if(el.hasAttribute('data-rt-description')){toolMode().description=el.value;return;}if(el.hasAttribute('data-rt-result')){toolMode().result=el.value;return;}if(el.hasAttribute('data-replica-search')){search=el.value;document.querySelector('[data-replica-results]').innerHTML=results();document.querySelector('[data-replica-search]')?.focus();return;}if(el.hasAttribute('data-replica-columns')){columns=Number(el.value);document.querySelectorAll('.replica-output-grid').forEach(el=>el.style.setProperty('--replica-cols',columns));return;}if(el.hasAttribute('data-replica-name')){ctx.draft.name=el.value;changed();}if(el.dataset.replicaField==='prompt'){get().prompt=el.value;changed();}});
 document.addEventListener('change',async e=>{if(!current())return;const el=e.target;try{if(el.hasAttribute('data-rt-upload')){if(tool.tab==='video')await uploadToolVideo(el.files[0]);else await uploadToolImages([...el.files]);return;}if(el.dataset.replicaUpload){await addFiles([...el.files],el.dataset.replicaUpload);return;}if(el.hasAttribute('data-replica-preset')&&el.value){const [w,h]=el.value.split('x').map(Number);get().width=w;get().height=h;changed();paint();return;}const key=el.dataset.replicaField;if(!key||key==='prompt')return;if(['quantity','width','height'].includes(key)){const max=key==='quantity'?(get().uploadMode==='single'?20:4):4096,min=key==='quantity'?1:256;get()[key]=Math.min(max,Math.max(min,Math.round(Number(el.value)||min)));}else get()[key]=el.value;changed();paint();}catch(err){ctx.toast(err.message);}});
 document.addEventListener('click',async e=>{if(!current())return;const b=e.target.closest('[data-replica-reset],[data-replica-reset-confirm],[data-rt-system],[data-rt-system-apply],[data-rt-tab],[data-rt-library],[data-rt-asset],[data-rt-remove],[data-rt-generate],[data-rt-save],[data-rt-delete],[data-rt-template],[data-rt-apply],[data-replica-polish],[data-replica-prompt-tools],[data-replica-apply-polish],[data-replica-tab],[data-replica-mode],[data-replica-remove],[data-replica-size-mode],[data-replica-library],[data-replica-library-confirm],[data-replica-generate],[data-replica-view],[data-replica-restore]');if(!b||b.disabled)return;try{
  if(b.hasAttribute('data-replica-reset')){ctx.modal('<section class="reset-confirm" data-replica-reset-project="'+esc(ctx.draft.id)+'"><h2>重置参数</h2><p>清空本次商品图、参考图和补充说明，恢复默认出图设置。素材库和历史作品保留。</p><div class="reset-confirm-actions"><button class="outline" data-action="close-dialog">取消</button><button class="primary" data-replica-reset-confirm>重置</button></div></section>');}
  else if(b.hasAttribute('data-replica-reset-confirm')){const panel=document.querySelector('[data-replica-reset-project]');if(!panel||panel.dataset.replicaResetProject!==ctx.draft.id)return;await ctx.withBusy(async()=>{document.querySelector('#dialog').close();await ctx.newProject('replica');ctx.toast('已重置图像复刻参数');});}
  else if(Object.keys(b.dataset).some(k=>k.startsWith('rt'))){await toolClick(b);}
  else if(b.hasAttribute('data-replica-polish')){await polishPrompt();}
  else if(b.hasAttribute('data-replica-prompt-tools')){promptToolsDialog();}
  else if(b.hasAttribute('data-replica-apply-polish')){
   if(!polishResult||polishResult.projectId!==ctx.draft.id||polishResult.original!==get().prompt){ctx.toast('补充说明已变化，请重新润色');return;}
   const text=document.querySelector('[data-replica-polished]').value.trim();
   if(!text||text.length>2000){ctx.toast('润色结果须为 1–2000 字');return;}
   get().prompt=text;polishResult=null;changed();document.querySelector('#dialog').close();paint();
  }
  else if(b.dataset.replicaTab){tab=b.dataset.replicaTab;paint();}
  else if(b.dataset.replicaMode){if(b.dataset.replicaMode==='single'&&ctx.draft.assetIds.length>1){ctx.toast('请先移除多余商品图，再切换为单产品');return;}get().uploadMode=b.dataset.replicaMode;get().quantity=Math.min(get().quantity,get().uploadMode==='single'?20:4);changed();paint();}
  else if(b.dataset.replicaRemove){if(uploading)return;const ids=b.dataset.role==='reference'?get().referenceIds:ctx.draft.assetIds;ids.splice(ids.indexOf(b.dataset.replicaRemove),1);if(get().sizeMode==='source'){if(get().referenceIds.length)await sourceSize();else get().sizeMode='ratio';}changed();paint();}
  else if(b.dataset.replicaSizeMode){if(b.dataset.replicaSizeMode==='source')await sourceSize();get().sizeMode=b.dataset.replicaSizeMode;changed();paint();}
  else if(b.dataset.replicaLibrary)library(b.dataset.replicaLibrary);
  else if(b.dataset.replicaLibraryConfirm){const role=b.dataset.replicaLibraryConfirm,ids=[...document.querySelectorAll('[data-replica-pick]:checked')].map(el=>el.dataset.replicaPick),max=role==='reference'?20:get().uploadMode==='single'?1:6;if(ids.length>max){ctx.toast(`最多选择 ${max} 张图片`);return;}if(role==='reference'){get().referenceIds=ids;if(get().sizeMode==='source'){if(ids.length)await sourceSize();else get().sizeMode='ratio';}}else ctx.draft.assetIds=ids;document.querySelector('#dialog').close();changed();paint();}
  else if(b.dataset.replicaView){view=b.dataset.replicaView;paint();}
  else if(b.dataset.replicaRestore){const batch=ctx.state.batches.find(v=>v.id===b.dataset.replicaRestore);if(!batch?.snapshot?.replica)return;const p=ctx.draft,s=batch.snapshot;ctx.draft.assetIds=[...s.assetIds];ctx.draft.replica=structuredClone(s.replica);ctx.draft.name=s.name;changed();await ctx.save();paint();ctx.toast('已载入参数，可调整后再次生成');}
  else if(b.hasAttribute('data-replica-generate')){if(pending||uploading)return;await ctx.withBusy(async()=>{pending=true;request??=crypto.randomUUID();paint();try{await ctx.save();await ctx.api('/api/projects/'+ctx.draft.id+'/replicate','POST',{requestId:request,updatedAt:ctx.draft.updatedAt});request=null;await ctx.refresh();tab='results';ctx.toast('图像复刻任务已提交');}finally{pending=false;paint();}});}
 }catch(err){const alert=document.querySelector('.replica-tool-error')||document.querySelector('.replica-error');if(alert)alert.textContent=err.message;ctx.toast(err.message);}});
 document.addEventListener('focusin',e=>{const zone=e.target.closest('[data-replica-zone]');if(zone)focusedRole=zone.dataset.replicaZone;});
 document.addEventListener('dragover',e=>{if(current()&&e.target.closest('[data-replica-zone]'))e.preventDefault();});
 document.addEventListener('drop',e=>{const zone=e.target.closest('[data-replica-zone]');if(!current()||!zone)return;e.preventDefault();void addFiles([...e.dataTransfer.files],zone.dataset.replicaZone);});
 document.addEventListener('paste',e=>{if(current()&&document.querySelector('.replica-tool-drawer')&&toolMode()&&tool.tab!=='video'&&!e.target.closest('textarea,input')){const files=[...e.clipboardData.files].filter(f=>f.type.startsWith('image/'));if(files.length){e.preventDefault();void uploadToolImages(files).catch(e=>ctx.toast(e.message));return;}}if(!current()||e.target.closest('textarea,input:not([type=file]),[contenteditable]'))return;const files=[...e.clipboardData.files].filter(f=>f.type.startsWith('image/'));if(files.length){e.preventDefault();void addFiles(files,focusedRole);}});
}
globalThis.ShelfieReplica={workbench,bind,refresh(){if(ctx?.draft?.kind!=='replica')return;const pane=document.querySelector('[data-replica-results]');if(pane){const gallery=pane.querySelector('[data-gallery-content]');if(gallery)gallery.innerHTML=ctx.galleryContent?ctx.galleryContent():results();}const b=document.querySelector('[data-replica-generate]');if(b){const active=ctx.state.jobs.some(j=>j.projectId===ctx.draft.id&&['queued','running'].includes(j.status));b.disabled=pending||uploading||active||!count()||count()>80||!ctx.state.settings.imageReady;b.textContent=active?'正在生成，请稍候':'开始图像复刻 ↗';}}};
