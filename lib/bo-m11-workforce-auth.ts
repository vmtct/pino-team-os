import {authorizeBoShell,BoShellGateError,type BoShellGateEnv} from "./bo-shell-gate";
import {authorizeM11BoShell} from "./team-m11-bo-shell-auth";
import {m11BoNativeBeEnabled,decideM11BoNativeRequest,type BoM11NativeEnv} from "./bo-m11-native-be";
import {m11BoOperationsPermission,m11PayrollReadApi} from "./bo-m11-workforce-contract";
import {m11DirectoryReadApi} from "./bo-m11-directory-contract";
import {m11SchoolReadApi,M11_ENROLLMENTS} from "./bo-m11-school-contract";
import {m11StaffReadApi} from "./bo-m11-staff-contract";
import {M11_MISSION_PAGE,M11_MISSION_ACTOR,m11MissionReadApi,m11MissionReopenRequest,m11MissionId} from "./bo-m11-mission-contract";
import {M11_PASS_PAGE,M11_PASS_ACTOR,M11_PASS_PERMISSION,m11PassReadApi,m11PassAssignRequest} from "./bo-m11-pass-contract";
import {m11DiaryReadApi} from "./bo-m11-diary-contract";
/** Presentation gate and same-session Core reproof. The actual read/command still
 * goes through its existing domain-specific BFF and Core resource authorization. */
export async function authorizeM11BoOperations(headers:Headers,env:BoShellGateEnv&BoM11NativeEnv,path:string,centerId:string|null){
 const permission=m11BoOperationsPermission(path);
 if(!permission||!m11BoNativeBeEnabled(env,headers.get("host")??"")||headers.get("cookie")?.split(";").some(c=>c.trim().startsWith("pino_support_session=")))throw new BoShellGateError(403,"Native BO operation not admitted");
 const actor=await authorizeBoShell(headers,env);
 if(!actor.staffMemberId||!actor.permissionKeys.includes(permission))throw new BoShellGateError(403,"Native BO permission required");
 return authorizeM11BoShell(headers,env,path,centerId);
}
export async function guardM11PayrollRead(request:Request,env:BoShellGateEnv&BoM11NativeEnv):Promise<Response|null>{
 if(new URL(request.url).hostname!=="bo.pinohouse.art")return null;
 const scope=m11PayrollReadApi(new URL(request.url),request.method);
 if(!scope||decideM11BoNativeRequest(request,env)?.kind!=="bo-native-api")return Response.json({error:{code:"PLATFORM_NOT_FOUND"}},{status:404,headers:{"cache-control":"no-store"}});
 try{await authorizeM11BoOperations(request.headers,env,scope.path,scope.centerId);return null;}
 catch(e){return Response.json({error:{code:"ACCESS_PERMISSION_DENIED",message:"Native payroll read not admitted"}},{status:e instanceof BoShellGateError?e.status:503,headers:{"cache-control":"no-store"}});}
}

export async function guardM11DirectoryRead(request:Request,env:BoShellGateEnv&BoM11NativeEnv):Promise<Response|null>{
 if(new URL(request.url).hostname!=="bo.pinohouse.art")return null;
 const scope=m11DirectoryReadApi(new URL(request.url),request.method);
 if(!scope||decideM11BoNativeRequest(request,env)?.kind!=="bo-native-api")return Response.json({error:{code:"PLATFORM_NOT_FOUND"}},{status:404,headers:{"cache-control":"no-store"}});
 try{await authorizeM11BoOperations(request.headers,env,scope.path,scope.centerId);return null;}
 catch(e){return Response.json({error:{code:"ACCESS_PERMISSION_DENIED"}},{status:e instanceof BoShellGateError?e.status:503,headers:{"cache-control":"no-store"}});}
}

export async function guardM11SchoolRead(request:Request,env:BoShellGateEnv&BoM11NativeEnv):Promise<Response|null>{
 if(new URL(request.url).hostname!=="bo.pinohouse.art")return null;
 const scope=m11SchoolReadApi(new URL(request.url),request.method);
 if(!scope||decideM11BoNativeRequest(request,env)?.kind!=="bo-native-api")return Response.json({error:{code:"PLATFORM_NOT_FOUND"}},{status:404,headers:{"cache-control":"no-store"}});
 try{await authorizeM11BoOperations(request.headers,env,scope.path,scope.centerId);
  if(scope.path===M11_ENROLLMENTS){const actor=await authorizeBoShell(request.headers,env);if(!actor.permissionKeys.includes("student.profile.view"))throw new BoShellGateError(403,"Student read required");}return null;}
 catch(e){return Response.json({error:{code:"ACCESS_PERMISSION_DENIED"}},{status:e instanceof BoShellGateError?e.status:503,headers:{"cache-control":"no-store"}});}
}

/** New scoped reads only. Core still enforces the actual Staff target membership and audits compensation. */
export async function authorizeM11StaffRead(request:Request,env:BoShellGateEnv&BoM11NativeEnv){
 const scope=m11StaffReadApi(new URL(request.url),request.method);
 if(!scope||decideM11BoNativeRequest(request,env)?.kind!=="bo-native-api")throw new BoShellGateError(404,"Staff read not admitted");
 await authorizeM11BoOperations(request.headers,env,scope.path,scope.centerId);
 const actor=await authorizeBoShell(request.headers,env);
 if(!actor.staffMemberId||!actor.permissionKeys.includes("staff.record.view")||!actor.permissionKeys.includes(scope.permission))throw new BoShellGateError(403,"Staff read permission required");
 return {scope,actor};
}

export async function authorizeM11DiaryRead(request:Request,env:BoShellGateEnv&BoM11NativeEnv){
 const scope=m11DiaryReadApi(new URL(request.url),request.method);
 if(!scope||decideM11BoNativeRequest(request,env)?.kind!=="bo-native-api")throw new BoShellGateError(404,"Diary read not admitted");
 await authorizeM11BoOperations(request.headers,env,scope.path,scope.centerId);
 const actor=await authorizeBoShell(request.headers,env);
 if(!actor.staffMemberId||!actor.permissionKeys.includes(scope.permission))throw new BoShellGateError(403,"Diary permission required");
 return {scope,actor};
}

export async function authorizeM11MissionRequest(request:Request,env:BoShellGateEnv&BoM11NativeEnv,centerId:string,write=false){
 const url=new URL(request.url),scope=m11MissionReadApi(url,request.method);
 if(!m11MissionId(centerId)||decideM11BoNativeRequest(request,env)?.kind!=="bo-native-api"||(write?!m11MissionReopenRequest(url,request.method,request.headers):!scope||scope.centerId!==centerId))throw new BoShellGateError(404,"Mission operation not admitted");
 await authorizeM11BoOperations(request.headers,env,M11_MISSION_PAGE,centerId);
 const actor=await authorizeBoShell(request.headers,env);
 if(!actor.staffMemberId||actor.userId!==request.headers.get(M11_MISSION_ACTOR)||!actor.permissionKeys.includes("student.mission_assignment.view")||write&&!actor.permissionKeys.includes("student.mission_assignment.manage")||scope?.operation==="learners"&&(!actor.permissionKeys.includes("student.profile.view")||!actor.permissionKeys.includes("membership.subscription.view")))throw new BoShellGateError(403,"Mission actor or permission changed");
 return actor;
}

export async function authorizeM11PassRequest(request:Request,env:BoShellGateEnv&BoM11NativeEnv,centerId:string,write=false){
 const u=new URL(request.url),read=m11PassReadApi(u,request.method);
 if(decideM11BoNativeRequest(request,env)?.kind!=="bo-native-api"||(write?!m11PassAssignRequest(u,request.method,request.headers):!read||read.centerId!==centerId))throw new BoShellGateError(404,"Pass operation not admitted");
 await authorizeM11BoOperations(request.headers,env,M11_PASS_PAGE,centerId);
 const actor=await authorizeBoShell(request.headers,env);
 if(!actor.staffMemberId||actor.userId!==request.headers.get(M11_PASS_ACTOR)||!actor.permissionKeys.includes(M11_PASS_PERMISSION)||read?.operation==="parents"&&!actor.permissionKeys.includes("identity.parent_directory.view"))throw new BoShellGateError(403,"Pass authority changed");
 return actor;
}
