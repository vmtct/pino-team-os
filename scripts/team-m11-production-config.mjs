/** M11 source-only draft. Never mutates the existing pilot config, uploads or authorizes a release. */
export const M11_ADDITIONAL_CORE_BINDINGS=Object.freeze([
 Object.freeze({binding:"PINO_HO_EDITORIAL_CORE",service:"pino-core",entrypoint:"HoEditorialControlPlane"}),
 Object.freeze({binding:"PINO_HO_ITEM_CORE",service:"pino-core",entrypoint:"HoPinoriaItemControlPlane"}),
 Object.freeze({binding:"PINO_HO_WORLD_CORE",service:"pino-core",entrypoint:"HoWorldControlPlane"}),
 Object.freeze({binding:"PINO_WORKFORCE_NETWORK_CORE",service:"pino-core",entrypoint:"WorkforceNetworkPresenceControlPlane"}),
]);
const existingBindings={
 PINO_CORE:["pino-core","FounderControlPlane"],
 PINO_WORKFORCE_CORE:["pino-core","WorkforceControlPlane"],
 PINO_BO_CORE:["pino-core","BoAccessControlPlane"],
 PINO_STAFF_REGISTRATION_CORE:["pino-core","StaffRegistrationControlPlane"],
 PINO_TOS_LEARNING_CORE:["pino-core","TosLearningControlPlane"],
 PINO_STAFF_PASSWORD_CORE:["pino-core","StaffPasswordControlPlane"],
 PINO_PINORIA_TV_CORE:["pino-core","PinoriaTvControlPlane"],
 PINO_TV_RUNTIME_CORE:["pino-core","DisplayRuntimeControlPlane"],
 PINO_ACCESS_SYNC:["pino-access-evaluator","AccessSyncControlPlane"],
};
export function prepareM11ProductionConfig(base){
 if(base?.name!=="pino-team-os"||base.main!=="worker.ho-production.mjs"||base.compatibility_date!=="2026-08-11"||
    !Array.isArray(base.services)||base.services.length!==Object.keys(existingBindings).length||
    new Set(base.services.map(b=>b.binding)).size!==base.services.length||
    !base.services.every(b=>Object.hasOwn(existingBindings,b.binding)&&b.service===existingBindings[b.binding][0]&&b.entrypoint===existingBindings[b.binding][1])||
    base.vars?.HO_PRODUCTION_ADMISSION!=="disabled"||base.vars?.HO_PRODUCTION_FOUNDER_USER_IDS!==""||
    (base.vars?.APP_ENV!==undefined&&base.vars.APP_ENV!=="production")||
    Object.keys(base.vars??{}).some(k=>/(?:STAGING|BYPASS|FIXTURE|REVIEW)/i.test(k))||
    Object.hasOwn(base,"routes")||Object.hasOwn(base,"env"))
  throw Error("M11_BASE_PRODUCTION_CONFIG_MISMATCH");
 const config=structuredClone(base);
 config.vars={...config.vars,APP_ENV:"production",HO_PRODUCTION_ACCESS_READS:"disabled",HO_PRODUCTION_NATIVE_BE:"disabled",BO_PRODUCTION_NATIVE_BE:"disabled",TEAM_M11_SHELL_ONLY:"disabled",TOS_PRODUCTION_ADMISSION:"disabled",TOS_PRODUCTION_NATIVE_BE:"disabled",TOS_PRODUCTION_RECEPTION_BE:"disabled",TOS_PRODUCTION_PASS_WRITE:"disabled",TOS_PRODUCTION_CONTEXT_READS:"disabled",TOS_PRODUCTION_STATION_READS:"disabled",TOS_PRODUCTION_CLASSROOM_READS:"disabled"};
 config.workers_dev=false;
 config.preview_urls=false;
 config.services.push(...M11_ADDITIONAL_CORE_BINDINGS.map(b=>({...b})));
 // Flags remain off: all three surfaces and independent release authority are still required.
 return {kind:"M11_PRODUCTION_CONFIG_DRAFT",scope:"ho-bo-tos-mvp-v1",config,draftOnly:true,hostedAuthorized:false,sendable:false,productionAuthorized:false};
}
