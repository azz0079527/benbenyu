const privateAssets=new Set(['/admin.html','/admin.js','/admin.css','/provider-admin.js','/costs.js','/memberships-admin.js']);
const adminAssets=new Set([...privateAssets,'/shop.js','/management.js','/management.css','/auth.js','/auth.css','/auth-product.svg','/style.css','/brand-icon.svg','/page-update.js','/page-update.css']);
const sessionPaths=new Set(['/api/auth/session','/api/auth/login','/api/auth/logout']);
export const isManagementPath=p=>p==='/api/admin'||p.startsWith('/api/admin/')||p==='/api/settings'||p.startsWith('/api/settings/')||p==='/api/auth/users'||p.startsWith('/api/auth/users/');
export function guardAdminBoundary(req,p,{security,adminEntry}){
 req.adminSite=security.isAdminHost(req);
 req.userSite=security.production&&!req.adminSite&&!security.isDirectLocal(req);
 if(req.userSite&&(isManagementPath(p)||privateAssets.has(p)||p===adminEntry||p===adminEntry+'/'))throw Object.assign(new Error('页面或接口不存在。'),{status:404});
 if(req.adminSite){
  const page=['/',adminEntry,adminEntry+'/'].includes(p);
  if(!(req.method==='GET'&&(page||adminAssets.has(p)))&&!sessionPaths.has(p)&&!isManagementPath(p))throw Object.assign(new Error('页面或接口不存在。'),{status:404});
  if(isManagementPath(p)&&req.actor?.role!=='admin')throw Object.assign(new Error('请使用管理员账号登录。'),{status:req.actor?403:401});
 }
}
