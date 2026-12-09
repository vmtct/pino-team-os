/** PAP-2606. Read-only browser observation using an independently admitted,
 * already authenticated protected context with service workers disabled.
 * Creates/closes only its own page; never logs in, exports credentials or
 * writes business data. Not a provider-version or release receipt. */
import {ROUTES} from './team-wave-contract.mjs';
const origin='https://bo.pinohouse.art';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const staticHosts=new Set(['assets.pinohouse.art','fonts.googleapis.com','fonts.gstatic.com']);
const hold=label=>{throw Error('BROWSER_ACCEPTANCE_HOLD: '+label);};
const require=(condition,label)=>{if(!condition)hold(label);};
export function browserReadPolicy(url,method,resourceType){
 const u=new URL(url);
 if(u.protocol==='data:'||u.protocol==='blob:')return method==='GET'?'allow':'deny';
 if(!['GET','HEAD','OPTIONS'].includes(method))return 'deny';
 if(u.origin===origin)return 'allow';
 return u.protocol==='https:'&&staticHosts.has(u.hostname)&&['image','font','stylesheet'].includes(resourceType)&&method==='GET'?'allow':'deny';
}
const exactIdentity=(d,i)=>d?.email===i.email&&d?.userId===i.userId&&d?.staffMemberId===i.staffMemberId;
function scopedPath(route,center){const u=new URL(route,origin);u.searchParams.set('centerId',center);return u.toString();}
export async function runGuardedBoBrowserAcceptance({context,identity,centerId,termWeekId,role}){
 require(['founder','manager'].includes(role)&&identity&&typeof identity.email==='string'&&uuid.test(identity.userId)&&(identity.staffMemberId===null||uuid.test(identity.staffMemberId))&&uuid.test(centerId)&&uuid.test(termWeekId),'exact principal/Center/week');
 require(typeof context?.newPage==='function'&&typeof context.serviceWorkers==='function'&&context.serviceWorkers().length===0,'admitted browser context');
 let page,failed=false,closed=false,result;
 try{
  page=await context.newPage();page.setDefaultTimeout(15000);
  const blocked=[];let errors=0;
  page.on('pageerror',()=>errors++);
  await page.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   if(browserReadPolicy(req.url(),req.method(),req.resourceType())==='allow')return r.continue();
   if(!(u.origin===origin&&u.pathname==='/cdn-cgi/rum'&&req.method()==='POST'))blocked.push('UNEXPECTED_REQUEST');
   return r.abort();
  });
  const statusPage=await page.goto(origin+'/api/staff-auth/status',{waitUntil:'domcontentloaded',timeout:20000});
  require(statusPage?.status()===200&&page.url()===origin+'/api/staff-auth/status','authenticated status');
  const status=(await statusPage.json()).data;
  require(status?.authenticated===true&&exactIdentity(status,identity),'principal mismatch');
  const capability=await page.evaluate(async c=>{
   const u=new URL('/api/bo/context',location.origin);u.searchParams.set('centerId',c);
   const r=await fetch(u,{credentials:'same-origin',cache:'no-store',redirect:'manual'});
   if(r.status!==200)return {status:r.status};
   const j=await r.json(),d=j.data;
   return {status:r.status,email:d?.email,userId:d?.userId,staffMemberId:d?.staffMemberId,surface:d?.surface,entitled:d?.entitled,workforceRead:Array.isArray(d?.permissionKeys)&&d.permissionKeys.includes('workforce.plan.view')};
  },centerId);
  require(capability.status===200&&exactIdentity(capability,identity)&&capability.surface==='BO'&&capability.entitled===true&&capability.workforceRead===true,'selected Center authorization');
  const modules=[];
  for(const path of ROUTES){
   const url=scopedPath(path,centerId);
   const weekly=page.waitForResponse(r=>{
    const u=new URL(r.url());
    return u.origin===origin&&u.pathname==='/api/bo/workforce/planning/weekly'&&u.searchParams.get('centerId')===centerId&&u.searchParams.get('termWeekId')===termWeekId&&r.request().method()==='GET';
   },{timeout:25000});
   const [doc,response]=await Promise.all([page.goto(url,{waitUntil:'domcontentloaded',timeout:20000}),weekly]);
   require(doc?.status()===200&&new URL(page.url()).origin===origin&&new URL(page.url()).pathname===path,'document route');
   require(response.status()===200,'weekly read status');
   const payload=(await response.json()).data;
   require(payload?.centerId===centerId&&payload.termWeekId===termWeekId&&Array.isArray(payload.availability)&&Array.isArray(payload.assignments),'actual weekly payload scope');
   require([...payload.availability,...payload.assignments].every(x=>x?.centerId===centerId),'cross-Center record');
   await page.locator('#typed-table').waitFor({state:'visible'});
   const row=page.locator('#typed-table tr[data-open]').first();
   await row.waitFor({state:'visible'});
   require(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'horizontal overflow');
   await row.press('Enter');
   await page.locator('[data-tdd-shell="drawer"]').waitFor({state:'visible'});
   await page.locator('#full-detail').click();
   await page.locator('[data-tdd-shell="detail"]').waitFor({state:'visible'});
   await page.locator('#back-to-list').click();
   await page.locator('#typed-table').waitFor({state:'visible'});
   require(new URL(page.url()).origin===origin&&new URL(page.url()).pathname===path,'back route drift');
   modules.push({route:path,table:'PASS',drawer:'PASS',detail:'PASS',back:'PASS',weeklyRead:200});
  }
  require(blocked.length===0&&errors===0&&context.serviceWorkers().length===0,'unexpected request, browser error or service worker');
  result={schemaVersion:1,kind:'TEAM_WAVE_BROWSER_READ_OBSERVATION',status:'BROWSER_READ_ACCEPTANCE_PASS',role,modules,businessWrites:false,productionAcceptance:false,releaseAuthorized:false};
 }catch{failed=true;}
 finally{if(page){try{await page.close();closed=page.isClosed();}catch{}}}
 require(closed,'owned page cleanup unverified');require(!failed,'authenticated read-only TDD journey failed');
 return {...result,ownedPageClosed:true};
}
