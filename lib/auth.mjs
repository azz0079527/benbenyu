import {randomBytes, randomUUID, scrypt as derive, timingSafeEqual, createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {ADMIN_ROLES,adminRole,permissions,requirePermission} from './admin-permissions.mjs';
import {imageConcurrency,MAX_USER_IMAGE_CONCURRENCY} from './image-queue.mjs';
const scrypt=promisify(derive);
const error=(status,message)=>{throw Object.assign(new Error(message),{status});};
const publicUser=u=>({id:u.id,username:u.username,name:u.name,bio:u.bio||'',avatarUrl:u.avatarUrl||'',avatarFrame:u.avatarFrame||0,role:u.role,adminRole:adminRole(u),permissions:permissions(u),imageConcurrency:imageConcurrency(u),createdAt:u.createdAt,disabled:u.disabled===true});
const hash=token=>createHash('sha256').update(token).digest('hex');
export function createAuth(store,{cookieName='shelfie_session',legacyCookieName,adminEntry,onImageConcurrencyChange=()=>{}}={}){
  const sessionUser=u=>({...publicUser(u),...(u.role==='admin'&&adminEntry?{adminEntry}:{})});
  const attempts=new Map();
  const registrations=new Map();
  let creating=false;
  const cookie=(res,token,remember=false)=>res.setHeader('Set-Cookie',`${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/${remember?'; Max-Age=604800':''}`);
  const tokens=req=>[cookieName,legacyCookieName].filter(Boolean).map(name=>(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)).filter(Boolean);
  function current(req){
    for(const token of tokens(req)){
    const session=store.get('authSessions',hash(token));
    if(!session)continue;
    if(session.expiresAt<Date.now()){store.remove('authSessions',session.id);continue;}
    const user=store.get('users',session.userId);if(user&&!user.disabled)return user;
    }
    return null;
  }
  async function createUser(body,role){
    const username=String(body.username||'').trim().toLowerCase(),name=String(body.name||'').trim().slice(0,40),password=String(body.password||'');
    if(!/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(username))error(400,'账号需为 3–32 位字母、数字、下划线、点或短横线。');
    if(password.length<8||password.length>128)error(400,'密码长度需为 8–128 位。');
    const salt=randomBytes(16).toString('hex'),passwordHash=(await scrypt(password,salt,64)).toString('hex');
    return store.transaction(()=>{
      if(store.list('users').some(u=>u.username===username))error(409,'该账号已存在，请更换账号。');
      return store.put('users',{id:randomUUID(),username,name:name||username,role,salt,passwordHash,createdAt:new Date().toISOString()});
    });
  }
  function session(res,user,remember){
    for(const s of store.list('authSessions'))if(s.expiresAt<Date.now())store.remove('authSessions',s.id);
    const token=randomBytes(32).toString('hex');
    store.put('authSessions',{id:hash(token),userId:user.id,expiresAt:Date.now()+(remember?7*24:12)*3600000});
    cookie(res,token,remember);
  }
  return {current,async handle(req,res,p,body,json){
    if(!p.startsWith('/api/auth/'))return false;
    const user=current(req);
    if(req.method==='GET'&&p==='/api/auth/session'){json(res,200,{user:user?sessionUser(user):null,needsSetup:store.list('users').length===0});return true;}
    if(req.method==='POST'&&p==='/api/auth/setup'){
      if(creating||store.list('users').length)error(409,'管理员已创建，请使用账号登录。');
      creating=true;
      try{const created=await createUser(await body(req),'admin'),u=store.put('users',{...created,lastLoginAt:new Date().toISOString()});req.actor=u;session(res,u,false);json(res,201,{user:sessionUser(u)});}finally{creating=false;}return true;
    }
    if(req.method==='POST'&&p==='/api/auth/register'){
      if(!store.list('users').some(u=>u.role==='admin'))error(409,'系统尚未初始化，请等待管理员完成设置。');
      if(user)error(409,'你已登录，请先退出当前账号。');
      const key=req.socket.remoteAddress||'local',now=Date.now();
      for(const [ip,r] of registrations)if(r.until<=now)registrations.delete(ip);
      const record=registrations.get(key)||{count:0,until:now+15*60000};
      if(record.count>=5)error(429,'注册尝试过多，请在 15 分钟后重试。');
      record.count++;registrations.set(key,record);
      const b=await body(req);if(typeof b.confirm!=='string'||b.password!==b.confirm)error(400,'两次输入的密码不一致。');
      const created=await createUser(b,'user'),u=store.put('users',{...created,lastLoginAt:new Date().toISOString()});
      req.actor=u;session(res,u,b.remember===true);json(res,201,{user:sessionUser(u)});return true;
    }
    if(req.method==='POST'&&p==='/api/auth/login'){
      const b=await body(req),key=req.socket.remoteAddress||'local',old=attempts.get(key),now=Date.now();
      const record=old&&old.until>now?old:{count:0,until:now+15*60000};
      if(record.count>=10)error(429,'登录尝试过多，请在 15 分钟后重试。');
      record.count++;attempts.set(key,record);
      const u=store.list('users').find(u=>u.username===String(b.username||'').trim().toLowerCase());
      const password=String(b.password||'');if(password.length>128)error(401,'账号或密码不正确。');
      const result=await scrypt(password,u?.salt||'shelfie-invalid-user',64);
      if(!u||!timingSafeEqual(result,Buffer.from(u.passwordHash,'hex')))error(401,'账号或密码不正确。');
      if(u.disabled)error(403,'账号已停用，请联系管理员。');
      attempts.delete(key);const loggedIn=store.put('users',{...u,lastLoginAt:new Date().toISOString()});req.actor=loggedIn;session(res,loggedIn,b.remember===true);json(res,200,{user:sessionUser(loggedIn)});return true;
    }
    if(!user)error(401,'请先登录。');
    if(req.method==='POST'&&p==='/api/auth/profile'){
      const b=await body(req);
      if(typeof b.name!=='string'||!b.name.trim()||b.name.trim().length>30||typeof b.bio!=='string'||b.bio.length>300)error(400,'请填写 1–30 字昵称，个人简介最多 300 字。');
      if(!Number.isInteger(b.avatarFrame)||b.avatarFrame<0||b.avatarFrame>9)error(400,'请选择有效头像框。');
      if(typeof b.avatarUrl!=='string'||b.avatarUrl.length>180000||b.avatarUrl&&!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(b.avatarUrl))error(400,'头像图片格式无效，请重新上传。');
      const latest=store.get('users',user.id);if(!latest||latest.disabled)error(403,'账号不可用。');
      const updated=store.put('users',{...latest,name:b.name.trim(),bio:b.bio,avatarUrl:b.avatarUrl,avatarFrame:b.avatarFrame});
      json(res,200,{user:sessionUser(updated)});return true;
    }
    if(req.method==='POST'&&p==='/api/auth/password'){
      const b=await body(req),password=String(b.password||'');
      if(password.length<8||password.length>128||password!==b.confirm)error(400,'请确认两次输入的 8–128 位新密码一致。');
      if(typeof b.currentPassword!=='string'||b.currentPassword.length>128)error(400,'请填写当前密码。');
      const check=await scrypt(b.currentPassword,user.salt,64);
      if(!timingSafeEqual(check,Buffer.from(user.passwordHash,'hex')))error(400,'当前密码不正确。');
      const salt=randomBytes(16).toString('hex'),passwordHash=(await scrypt(password,salt,64)).toString('hex');
      const latest=store.get('users',user.id);if(!latest||latest.disabled||latest.passwordHash!==user.passwordHash)error(409,'账号状态已变更，请重新登录后重试。');
      store.transaction(()=>{store.put('users',{...latest,salt,passwordHash});const own=new Set(tokens(req).map(hash));for(const s of store.list('authSessions'))if(s.userId===user.id&&!own.has(s.id))store.remove('authSessions',s.id);});
      json(res,200,{ok:true});return true;
    }
    const control=p.match(/^\/api\/auth\/users\/([^/]+)\/(status|password|profile|sessions|role|concurrency)$/);
    if(req.method==='POST'&&control){
      requirePermission(user,control[2]==='role'?'roles':'users');
      const target=store.get('users',control[1]);if(!target)error(404,'用户不存在。');
      req.resultSummary={resourceId:target.id,resourceName:target.name||target.username};
      if(target.role==='admin'&&adminRole(user)!=='super')error(403,'只有超级管理员可以管理后台账号。');
      const b=await body(req);
      if(control[2]==='concurrency'){
        if(!Number.isInteger(b.imageConcurrency)||b.imageConcurrency<1||b.imageConcurrency>MAX_USER_IMAGE_CONCURRENCY)error(400,`生图并发数需为 1–${MAX_USER_IMAGE_CONCURRENCY} 的整数。`);
        store.put('users',{...target,imageConcurrency:b.imageConcurrency});onImageConcurrencyChange();json(res,200,{ok:true,imageConcurrency:b.imageConcurrency});return true;
      }
      if(control[2]==='profile'){
        if(typeof b.name!=='string'||!b.name.trim()||b.name.trim().length>40||typeof b.note!=='string'||b.note.length>500)error(400,'请填写 1–40 字名称，备注最多 500 字。');
        store.put('users',{...target,name:b.name.trim(),note:b.note.trim()});json(res,200,{ok:true});return true;
      }
      if(control[2]==='role'){
        if(!['user',...Object.keys(ADMIN_ROLES)].includes(b.adminRole))error(400,'请选择有效角色。');
        if(target.id===user.id)error(400,'不能修改自己的权限。');
        store.transaction(()=>{
          const latest=store.get('users',target.id);
          if(adminRole(latest)==='super'&&b.adminRole!=='super'&&!store.list('users').some(v=>v.id!==latest.id&&!v.disabled&&adminRole(v)==='super'))error(409,'必须保留至少一位可用超级管理员。');
          store.put('users',{...latest,role:b.adminRole==='user'?'user':'admin',adminRole:b.adminRole==='user'?null:b.adminRole});
          for(const s of store.list('authSessions'))if(s.userId===target.id)store.remove('authSessions',s.id);
        });json(res,200,{ok:true});return true;
      }
      if(control[2]==='sessions'){
        if(target.id===user.id)error(400,'请使用退出登录结束自己的会话。');
        for(const s of store.list('authSessions'))if(s.userId===target.id)store.remove('authSessions',s.id);
        json(res,200,{ok:true});return true;
      }
      if(target.id===user.id)error(400,'不能在此停用或重置自己的账号。');
      if(adminRole(target)==='super'&&control[2]==='status'&&b.disabled&&!store.list('users').some(v=>v.id!==target.id&&!v.disabled&&adminRole(v)==='super'))error(409,'必须保留至少一位可用超级管理员。');
      if(control[2]==='status'){if(typeof b.disabled!=='boolean')error(400,'请选择账号状态。');store.put('users',{...target,disabled:b.disabled});}
      else{const password=String(b.password||'');if(password.length<8||password.length>128)error(400,'密码长度需为 8–128 位。');const salt=randomBytes(16).toString('hex'),passwordHash=(await scrypt(password,salt,64)).toString('hex');const latestActor=store.get('users',user.id),latest=store.get('users',target.id);if(latestActor?.disabled)error(403,'账号已停用。');requirePermission(latestActor,'users');if(latest.role==='admin'&&adminRole(latestActor)!=='super')error(403,'只有超级管理员可以管理后台账号。');store.put('users',{...latest,salt,passwordHash});}
      for(const s of store.list('authSessions'))if(s.userId===target.id)store.remove('authSessions',s.id);
      json(res,200,{ok:true});return true;
    }
    if(req.method==='POST'&&p==='/api/auth/logout'){
      for(const token of tokens(req))store.remove('authSessions',hash(token));
      res.setHeader('Set-Cookie',`${cookieName}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);json(res,200,{ok:true});return true;
    }
    if(p==='/api/auth/users'){
      requirePermission(user,'users');
      if(req.method==='GET'){json(res,200,{users:store.list('users').map(publicUser)});return true;}
      if(req.method==='POST'){const u=await createUser(await body(req),'user');json(res,201,{user:sessionUser(u)});return true;}
    }
    error(404,'账号接口不存在。');
  }};
}
