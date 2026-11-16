export const ADMIN_ROLES={
 super:{label:'超级管理员',permissions:['users','points','orders','packages','tasks','prices','activities','ledger','dashboard','roles','reconcile','costs','costSettings','provider']},
 operations:{label:'运营',permissions:['users','packages','tasks','prices','activities','dashboard']},
 finance:{label:'财务',permissions:['orders','points','ledger','dashboard','reconcile','costs','costSettings']},
 support:{label:'客服',permissions:['users','tasks','activities']}
};
export const adminRole=user=>user?.role==='admin'?(user.adminRole||'super'):null;
export const permissions=user=>ADMIN_ROLES[adminRole(user)]?.permissions||[];
export function requirePermission(user,permission){if(!permissions(user).includes(permission))throw Object.assign(new Error('当前角色没有此操作权限。'),{status:403});}
export function guardAdminRequest(req,p){
 const u=req.actor;if(!u)return;
 if(p==='/api/settings'||p.startsWith('/api/settings/'))requirePermission(u,'provider');
 if(p.startsWith('/api/admin/')){
  const permission=p.includes('/ops/')?({dashboard:'dashboard',orders:'orders',packages:'packages',shop:'packages','membership-plans':'packages',memberships:'orders',tasks:'tasks',reconcile:'reconcile',costs:'costs'})[p.split('/')[4]]:p.endsWith('/points')?'points':p.endsWith('/tasks')?'tasks':({overview:null,activities:'activities',ledger:'ledger',prices:'prices'})[p.split('/')[3]];
  if(p==='/api/admin/overview'){if(u.role!=='admin')requirePermission(u,'users');}
  else requirePermission(u,permission||'roles');
 }
 // Staff use the administration APIs; the creative APIs remain with full administrators and members.
 if(u.role==='admin'&&adminRole(u)!=='super'&&(p.startsWith('/files/')||p.startsWith('/api/')&&!p.startsWith('/api/admin/')&&!p.startsWith('/api/auth/')&&!p.startsWith('/api/account/')))requirePermission(u,'roles');
}
