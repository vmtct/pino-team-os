/** PAP-2606: real canonical password-authenticated, read-only BO role checks.
 * Call only inside an admitted protected runner with its designated QA identities
 * and trusted transport. Password/session values and response bodies stay in
 * process memory; never print, persist or return them. Not a qualification
 * receipt, browser acceptance, provider-binding proof or release authority. */
import {ROUTES} from './team-wave-contract.mjs';
const origin='https://bo.pinohouse.art',context='/api/bo/context';
const base='/api/bo/workforce/planning/',cookieName='pino_staff_password_session';
const roles=['founder','manager','staff'],uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
class RoleMatrixHold extends Error {}
const fail=label=>{throw new RoleMatrixHold('ROLE_READ_MATRIX_HOLD: '+label);};
const require=(condition,label)=>{if(!condition)fail(label);};
const get=(p,params)=>{const u=new URL(p,origin);for(const [k,v] of Object.entries(params??{}))u.searchParams.set(k,v);return u.pathname+u.search;};
const isObject=v=>v&&typeof v==='object'&&!Array.isArray(v);
function exactIdentity(data,identity){
 return isObject(data)&&data.email===identity.email&&data.userId===identity.userId&&data.staffMemberId===identity.staffMemberId;
}
function validatePlan(plan){
 require(isObject(plan)&&isObject(plan.identities),'plan');
 require(Object.keys(plan.identities).sort().join(',')==='founder,manager,staff','exact roles');
 const ids=roles.map(r=>plan.identities[r]);
 require(ids.every(x=>isObject(x)&&typeof x.email==='string'&&x.email===x.email.trim().toLowerCase()&&/^[^@\s]+@[^@\s]+$/.test(x.email)&&uuid.test(x.userId)&&(x.staffMemberId===null||uuid.test(x.staffMemberId))),'designated identities');
 require(new Set(ids.map(x=>x.email)).size===3&&new Set(ids.map(x=>x.userId)).size===3,'role identity collision');
 require(uuid.test(plan.centerId)&&uuid.test(plan.foreignCenterId)&&plan.centerId!==plan.foreignCenterId&&uuid.test(plan.termWeekId)&&uuid.test(plan.foreignTermWeekId),'exact Center/week scope');
}
async function boundedText(r,label){
 require(r instanceof Response,label+' response');
 const length=r.headers.get('content-length');
 require(length===null||(Number.isSafeInteger(Number(length))&&Number(length)>=0&&Number(length)<=8*1024*1024),label+' body limit');
 const reader=r.body?.getReader();if(!reader)return '';
 const chunks=[];let size=0;
 try{for(;;){const v=await reader.read();if(v.done)break;size+=v.value.byteLength;if(size>8*1024*1024){await reader.cancel();fail(label+' body limit');}chunks.push(Buffer.from(v.value));}}
 finally{reader.releaseLock();}
 return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
}
async function data(r,label,expected=200){
 require(r instanceof Response&&r.status===expected,label+' status');
 let j;try{j=JSON.parse(await boundedText(r,label));}catch{fail(label+' JSON');}
 require(isObject(j),label+' object');
 if(expected===200){require(isObject(j.data),label+' data');return j.data;}
 require(!Object.hasOwn(j,'data'),label+' denied data leak');
}
async function cancel(r,label,status){
 require(r instanceof Response&&r.status===status,label+' status');
 await r.body?.cancel();
}
function request(path,{method='GET',token,body}={}){
 const u=new URL(path,origin);
 require(u.origin===origin&&!u.hash,'transport origin');
 const readPaths=[context,base+'bootstrap',base+'global-weeks',base+'weekly','/api/staff-auth/status',...ROUTES];
 const authPaths=['/api/staff-auth/login','/api/staff-auth/logout'];
 require(method==='GET'?readPaths.includes(u.pathname):method==='POST'&&authPaths.includes(u.pathname)&&!u.search,'transport method/path');
 const headers=new Headers({host:u.host,'cache-control':'no-store',accept:ROUTES.includes(u.pathname)?'text/html':'application/json'});
 if(token)headers.set('cookie',cookieName+'='+token);
 if(body!==undefined)headers.set('content-type','application/json');
 return new Request(u,{method,redirect:'manual',headers,...(body!==undefined?{body:JSON.stringify(body)}:{})});
}
function cookieFrom(r){
 const cookies=r.headers.getSetCookie?.()??[];
 const found=cookies.filter(x=>x.startsWith(cookieName+'='));
 require(found.length===1,'canonical login cookie');
 const token=found[0].split(';',1)[0].slice(cookieName.length+1);
 require(/^[A-Za-z0-9._~%+=/-]{1,4096}$/.test(token),'session cookie format');
 return token;
}
async function withSession(transport,secretFor,identity,role,fn){
 let token,closed=false,result,failed=false;
 try{
  const password=await secretFor(role);
  require(typeof password==='string'&&password.length>0,'missing designated credential');
  const login=await transport(request('/api/staff-auth/login',{method:'POST',body:{email:identity.email,password}}));
  require(login instanceof Response&&login.status===200,role+' login');
  token=cookieFrom(login);
  const signed=await data(login,role+' login');
  require(exactIdentity(signed,identity)&&signed.passwordChangeRequired===false,role+' identity or password state');
  const fetchRead=path=>transport(request(path,{token}));
  const status=await data(await fetchRead('/api/staff-auth/status'),role+' authenticated status');
  require(status.authenticated===true&&exactIdentity(status,identity),role+' session identity');
  result=await fn(fetchRead,token);
 }catch{failed=true;}
 finally{
  if(token){
   try{
    const logout=await transport(request('/api/staff-auth/logout',{method:'POST',token}));
    const d=await data(logout,role+' logout');
    require(d.revoked===true,role+' logout response');
    const post=await data(await transport(request('/api/staff-auth/status',{token})),role+' revocation');
    require(post.authenticated===false,role+' revocation');
    closed=true;
   }catch{closed=false;}
   token=undefined;
  }
 }
 require(closed,role+' session cleanup not proven');
 require(!failed,role+' authenticated journey failed');
 return result;
}
function activeCenters(d,label){
 require(Array.isArray(d.centers),label+' centers');
 const ids=d.centers.filter(x=>x?.status==='active').map(x=>x.id);
 require(ids.every(x=>uuid.test(x))&&new Set(ids).size===ids.length,label+' center inventory');
 return ids;
}
function checkWeek(d,id,label){
 require(Array.isArray(d.termWeeks)&&d.termWeeks.filter(w=>w?.id===id).length===1,label+' week not found');
}
function checkContext(d,i,label){
 require(exactIdentity(d,i)&&d.surface==='BO'&&d.entitled===true&&Array.isArray(d.permissionKeys)&&d.permissionKeys.includes('workforce.plan.view'),label+' scope');
}
function checkWeekly(d,center,week,label){
 require(d.centerId===center&&d.termWeekId===week&&Array.isArray(d.availability)&&Array.isArray(d.assignments),label+' scope');
 require([...d.availability,...d.assignments].every(x=>x?.centerId===center),label+' record scope');
}
async function checkPages(fetchRead,center,label){
 for(const route of ROUTES){
  const r=await fetchRead(get(route,{centerId:center}));
  require(r.status===200&&/^text\/html\b/i.test(r.headers.get('content-type')??''),label+' SSR status');
  const html=await boundedText(r,label+' SSR');
  require(html.length>1000&&!/NEXT_HTTP_ERROR_FALLBACK;403|NEXT_REDIRECT;[^"]*staff-login/.test(html),label+' SSR denied');
 }
}
export async function runProtectedRoleReadMatrix({plan,transport,secretFor}){
 require(typeof transport==='function'&&typeof secretFor==='function','protected adapters');
 validatePlan(plan);
 const {centerId,foreignCenterId,termWeekId,foreignTermWeekId,identities}=plan;
 const selected={centerId},foreign={centerId:foreignCenterId};
 const weekly=get(base+'weekly',{...selected,termWeekId});
 const foreignWeekly=get(base+'weekly',{...foreign,termWeekId:foreignTermWeekId});
 try{
  await data(await transport(request(context)),'anonymous context',401);
  await data(await transport(request(weekly)),'anonymous weekly',401);
  for(const route of ROUTES){
   const r=await transport(request(get(route,selected)));
   require([origin+'/staff-login','/staff-login'].includes(r.headers.get('location')),'anonymous redirect target');
   await cancel(r,'anonymous route',307);
  }
  await withSession(transport,secretFor,identities.founder,'founder',async read=>{
   checkContext(await data(await read(get(context,selected)),'founder context'),identities.founder,'founder');
   const b=await data(await read(base+'bootstrap'),'founder bootstrap');
   const cs=activeCenters(b,'founder');
   require(cs.includes(centerId)&&cs.includes(foreignCenterId),'real existing foreign Center not proven');
   checkWeek(await data(await read(get(base+'global-weeks',foreign)),'founder foreign weeks'),foreignTermWeekId,'foreign');
   checkWeekly(await data(await read(weekly),'founder weekly'),centerId,termWeekId,'founder');
   await checkPages(read,centerId,'founder');
  });
  await withSession(transport,secretFor,identities.manager,'manager',async read=>{
   checkContext(await data(await read(get(context,selected)),'manager selected context'),identities.manager,'manager');
   const b=await data(await read(base+'bootstrap'),'manager bootstrap');
   const cs=activeCenters(b,'manager');
   require(cs.includes(centerId)&&!cs.includes(foreignCenterId),'manager Center scope');
   checkWeek(await data(await read(get(base+'global-weeks',selected)),'manager weeks'),termWeekId,'manager');
   checkWeekly(await data(await read(weekly),'manager weekly'),centerId,termWeekId,'manager');
   await checkPages(read,centerId,'manager');
   await data(await read(get(context,foreign)),'foreign context',403);
   await data(await read(get(base+'global-weeks',foreign)),'foreign weeks',403);
   await data(await read(foreignWeekly),'foreign weekly',403);
  });
  await withSession(transport,secretFor,identities.staff,'staff',async read=>{
   await data(await read(get(context,selected)),'staff context',403);
   await data(await read(weekly),'staff weekly',403);
  });
 }catch(e){
  // Do not propagate transport exceptions/JSON/PII/credentials to public logs.
  if(e instanceof RoleMatrixHold)throw e;
  fail('protected transport or response failed');
 }
 return {schemaVersion:1,kind:'TEAM_WAVE_AUTHENTICATED_ROLE_READ_OBSERVATION',status:'ROLE_READS_PASS',checks:{founderRead:'PASS',managerSelectedCenterRead:'PASS',anonymousDenied:'PASS',foreignCenterDenied:'PASS',staffDenied:'PASS',sessionLogoutAndOldTokenRejection:'PASS',writeDenied:'NOT_RUN',otherHostDenied:'NOT_RUN',hoDenied:'NOT_RUN',tosBoundaryPreserved:'NOT_RUN',assetsVerified:'NOT_RUN',browserAcceptance:'NOT_RUN'},realExistingForeignCenterVerified:true,productionBusinessWrites:false,authenticationSessionLifecycleOnly:true,durableSessionRevocationVerified:false,qualifiedProviderRehearsal:false,productionAcceptance:false,releaseAuthorized:false};
}

/** Greenfield starts with the single, real Founder, one Center and no Term
 * weeks. The independently read inventory must match immediately before and
 * after the journey. No test accounts, fabricated week IDs, or role substitution.
 * This observation cannot qualify a three-role rehearsal or authorize release. */
export async function runProtectedFounderOnlyReads({plan,transport,secretFor,observeInventory,observeAuthenticatedBrowser}){
 require(observeAuthenticatedBrowser===undefined||typeof observeAuthenticatedBrowser==='function','protected browser adapter');
 require(typeof transport==='function'&&typeof secretFor==='function'&&typeof observeInventory==='function','protected adapters');
 require(isObject(plan)&&Object.keys(plan).sort().join(',')==='centerId,core,databaseId,identity','exact Founder-only plan');
 const {identity,centerId,core,databaseId}=plan;
 require(isObject(identity)&&typeof identity.email==='string'&&identity.email===identity.email.trim().toLowerCase()&&/^[^@\s]+@[^@\s]+$/.test(identity.email)&&uuid.test(identity.userId)&&(identity.staffMemberId===null||uuid.test(identity.staffMemberId)),'designated Founder');
 require(uuid.test(centerId)&&uuid.test(databaseId)&&isObject(core)&&/^[0-9a-f]{40}$/.test(core.source)&&uuid.test(core.version)&&uuid.test(core.deployment),'exact live Core/Center/D1');
 const inventory=async()=>{
  const v=await observeInventory();
  require(isObject(v)&&v.kind==='GREENFIELD_FOUNDER_ONLY_INVENTORY'&&v.readOnly===true,'independent inventory');
  require(v.core?.source===core.source&&v.core?.version===core.version&&v.core?.deployment===core.deployment&&v.databaseId===databaseId,'inventory authority drift');
  require(v.activeUsers===1&&v.activeGlobalFounders===1&&v.activePasswordCredentials===1&&v.founderUserId===identity.userId,'Founder-only inventory changed');
  require(Array.isArray(v.activeCenterIds)&&v.activeCenterIds.length===1&&v.activeCenterIds[0]===centerId&&v.termWeekCount===0,'initial Center/week inventory changed');
 };
 const selected={centerId};let browserObservation;
 try{
  await inventory();
  await data(await transport(request(context)),'anonymous context',401);
  await data(await transport(request(get(base+'global-weeks',selected))),'anonymous weeks',401);
  for(const route of ROUTES){
   const r=await transport(request(get(route,selected)));
   require([origin+'/staff-login','/staff-login'].includes(r.headers.get('location')),'anonymous redirect target');
   await cancel(r,'anonymous route',307);
  }
  await withSession(transport,secretFor,identity,'founder',async (read,token)=>{
   checkContext(await data(await read(get(context,selected)),'founder context'),identity,'founder');
   const cs=activeCenters(await data(await read(base+'bootstrap'),'founder bootstrap'),'founder');
   require(cs.length===1&&cs[0]===centerId,'founder initial Center mismatch');
   const weeks=await data(await read(get(base+'global-weeks',selected)),'founder global weeks');
   require(Array.isArray(weeks.termWeeks)&&weeks.termWeeks.length===0,'expected empty Term-week inventory');
   await checkPages(read,centerId,'founder');
   if(observeAuthenticatedBrowser){browserObservation=await observeAuthenticatedBrowser(token);require(browserObservation?.status==='BROWSER_READ_ACCEPTANCE_PASS'&&browserObservation.ownedPageClosed===true&&browserObservation.founderEmptyStateBrowserAcceptance===true,'Founder browser acceptance');}
  });
  await inventory();
 }catch(e){
  if(e instanceof RoleMatrixHold)throw e;
  fail('protected Founder-only transport or inventory failed');
 }
 return {schemaVersion:1,kind:'TEAM_WAVE_GREENFIELD_FOUNDER_READ_OBSERVATION',status:'FOUNDER_READS_PASS',
  identityPolicy:'GREENFIELD_FOUNDER_ONLY',checks:{founderRead:'PASS',anonymousDenied:'PASS',founderInitialCenterRead:'PASS',founderEmptyTermWeeks:'PASS',sessionLogoutAndOldTokenRejection:'PASS',managerSelectedCenterRead:'DEFERRED_NO_ACTIVE_IDENTITY',foreignCenterDenied:'DEFERRED_NO_ACTIVE_IDENTITY_OR_FOREIGN_CENTER',staffDenied:'DEFERRED_NO_ACTIVE_IDENTITY',weeklyRead:'NOT_APPLICABLE_NO_TERM_WEEK',writeDenied:'NOT_RUN',otherHostDenied:'NOT_RUN',hoDenied:'NOT_RUN',tosBoundaryPreserved:'NOT_RUN',assetsVerified:'NOT_RUN',browserAcceptance:'NOT_RUN'},
  ...(observeAuthenticatedBrowser?{browserObservation}:{}),productionInventoryVerifiedBeforeAfter:true,productionBusinessWrites:false,authenticationSessionLifecycleOnly:true,durableSessionRevocationVerified:false,qualifiedProviderRehearsal:false,productionAcceptance:false,releaseAuthorized:false};
}
