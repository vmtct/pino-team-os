/** PAP-2439/PAP-2441: build immutable local artifacts only, no listener or publication. */
import {build} from "esbuild";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {resolve,join} from "node:path";
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const root=process.cwd(),git=(...args)=>execFileSync("git",args,{cwd:root});
const revision=git("rev-parse","HEAD").toString().trim();
if(git("status","--porcelain").toString().trim())throw Error("Clean committed source required");
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const tosOnly=process.env.PAP2450_TOS_ONLY==="1";
const helper=process.env.PAP2441_PROVENANCE,helperSha=process.env.PAP2441_PROVENANCE_SHA;
if(!tosOnly&&(!helper||!helperSha||hash(readFileSync(helper))!==helperSha))throw Error("Exact validated PAP-2441 helper required");
const {createRegistration,readAssets,TOS_CANONICAL_PREVIEW_PATHS}=await import(tosOnly?new URL("./m1-preview-provenance.mjs",import.meta.url).href:pathToFileURL(resolve(helper)).href);
const canonical=process.env.PINO_CANONICAL_ARTIFACTS;
if(!canonical)throw Error("Canonical asset root required");
const hoLogo={path:"pino-logo.png",root:join(canonical,"a88a83884cd61eb13f2397ebb7ea41b5dfcc27ed864d57a5e0f1d2227bc11820"),sha:"76da9a2d6beae0d75134979ac0b622d4ab798c28d9d727c3c165819aacd59a4d"};
const boLogo={path:"pino-logo-white.png",root:join(canonical,"4d21778fffd018e44f6ce5afdbe117412ba677987d931145460413526b070897"),sha:"ed3e525cd6c51fdd4a4a8f9e984c13eec14e0b37245e8c2a8fc9ca8b23cf594b"};
const tosAssets=Object.entries({
 "AppIcon/shift.png":"E6D97746BE857ACE603D44DD4F442DE8C7F6CE8FAE5EBFC590B13CBF61266F12",
 "AppIcon/frontdesk.png":"E296F0A03760CF0435826070C4CA0DC6FAE99F640759C330064E7069D12D9484",
 "AppIcon/tosStation.png":"175E89453A4B2193F09B54ECA52098E7EB1652C52936E26B0624995E7B1ED48C",
 "AppIcon/shiftlead.png":"E2EB31088712DBB8181018A6A2A2C1841B5011241EC492003CD5C8B62E56A889",
 "AppIcon/class.png":"EAC8EF527ED7DCCAB0D97DF6C0E716FB4219156BED5D296F4D011FAFA9422987",
 "AppIcon/training.png":"29FD48E1DE95077E4E0AC342CA728F25A39E387E8003891AED8F4477257B6A67",
 "Background.jpg":"D6FC62A79BA92E39E47843F131CAAEBD73D9CC22691D693FB9952C84CC7C6675"
}).map(([path,sha])=>({path,sha:sha.toLowerCase(),root:tosOnly?resolve(process.env.PAP2450_TOS_ASSET_ROOT??""):resolve("node_modules/.cache/pap2439-tos-assets")}));
const evidence="/bo/opening-evidence",detail=evidence+"/class/00000000-0000-7000-8000-000000000001",bypass=evidence+"/class/00000000-0000-7000-8000-000000000006";
const plans=[
 {name:"ho",surface:"ho",route:"/ho/checklist",entry:"checklist-entry",fixtureId:"CHECKLIST-MOCK-001",sourceFiles:{route:"app/ho/checklist/page.tsx",renderer:"app/ho/checklist/ChecklistContent.tsx",schema:"app/ho/checklist/schema.ts",fixture:"lib/pap2439-checklist-fixture.ts"},required:["app/ho/checklist/ChecklistContent.tsx","app/components/workspace-renderer/Renderer.tsx","app/components/workspace-renderer/Record.tsx","app/bo/components/registration/BoRegistrationWorkspace.tsx"],assets:[hoLogo]},
 {name:"running-class",surface:"bo",route:"/bo/running-classes",entry:"running-class-entry",fixtureId:"RUNNING-CLASS-MOCK-001",sourceFiles:{route:"app/bo/running-classes/page.tsx",renderer:"app/bo/components/registration/BoFullDetail.tsx",schema:"app/bo/running-classes/running-class-presentation.ts",fixture:"app/bo/running-classes/running-class-review.ts"},required:["app/bo/components/registration/BoFullDetail.tsx","app/bo/components/registration/BoRegistrationWorkspace.tsx","app/bo/running-classes/RunningClassChecklistTab.tsx","app/bo/running-classes/RunningClassDraftControls.tsx"],assets:[boLogo]},
 ...[evidence,detail,bypass].map((route,index)=>({name:index===2?"evidence-bypass-detail":index?"evidence-detail":"evidence-list",surface:"bo",route,entry:"checklist-evidence-entry",fixtureId:"OPENING-EVIDENCE-MOCK-001",sourceFiles:{route:index?"app/bo/opening-evidence/[subjectType]/[receiptId]/page.tsx":"app/bo/opening-evidence/page.tsx",renderer:index===2?"app/bo/opening-evidence/OpeningEvidenceBypassDetail.tsx":index?"app/bo/opening-evidence/[subjectType]/[receiptId]/OpeningEvidenceDetail.tsx":"app/bo/opening-evidence/OpeningEvidenceStageGate.tsx",schema:index===2?"lib/pap2439-opening-bypass-presentation.ts":"lib/bo-opening-evidence-api.ts",fixture:index===2?"lib/pap2439-opening-bypass-fixture.ts":"app/bo/opening-evidence/checklist-local-review.ts"},required:["app/bo/opening-evidence/OpeningEvidenceStageGate.tsx","app/bo/opening-evidence/[subjectType]/[receiptId]/OpeningEvidenceDetail.tsx","app/bo/opening-evidence/OpeningEvidenceChecklistTab.tsx","app/bo/opening-evidence/OpeningEvidenceGallery.tsx","app/bo/opening-evidence/OpeningEvidenceBypassDetail.tsx"],assets:[boLogo]})),
 {name:"tos",surface:"tos",route:"/tos",entry:"checklist-tos-entry",fixtureId:"PAYROLL-CAMERA-MOCK-001",sourceFiles:{route:"app/tos-v4/page.tsx",renderer:"app/components/tos-vnext/ClassroomV4Presentation.tsx",schema:"lib/tos-classroom-v4-view-model.ts",fixture:"lib/pap2439-checklist-fixture.ts"},required:["app/components/tos-vnext/ClassroomV4Presentation.tsx","app/components/tos-vnext/ClassOpeningChecklistPanel.tsx","app/components/tos-vnext/TosVNextShift.tsx","app/check-in/FrontCameraEvidence.tsx","app/components/tos-ds/TosDesignSystem.tsx","app/components/tos-vnext/TosVNextHome.tsx"],assets:tosAssets},
];
if(tosOnly&&(!process.env.PAP2450_TOS_OUTPUT_ROOT||!process.env.PAP2450_TOS_ASSET_ROOT))throw Error("Explicit TOS-only artifact roots required");
const outputRoot=tosOnly?resolve(process.env.PAP2450_TOS_OUTPUT_ROOT,revision):resolve("node_modules/.cache/pap2439-native/"+revision);
if(existsSync(outputRoot))throw Error("Preserve previous immutable output");
mkdirSync(outputRoot,{recursive:true});
const manifest=[];
for(const plan of (tosOnly?plans.filter(p=>p.surface==="tos"):plans)){
 const output=join(outputRoot,plan.name),prefix=plan.route+"/__m1_assets/";
 mkdirSync(output,{recursive:true});
 for(const a of plan.assets){const bytes=readFileSync(join(a.root,a.path));if(hash(bytes)!==a.sha)throw Error("Asset digest mismatch "+a.path);mkdirSync(resolve(join(output,a.path),".."),{recursive:true});writeFileSync(join(output,a.path),bytes);}
 const paths=tosOnly?TOS_CANONICAL_PREVIEW_PATHS:plan.entry==="checklist-evidence-entry"?[evidence,detail,bypass]:[plan.route];
 const navigation='const paths='+JSON.stringify(paths)+';export function admitted(href){if(typeof href!=="string"||!href.startsWith("/")||href.startsWith("//"))return false;const u=new URL(href,location.href);return u.origin===location.origin&&paths.includes(u.pathname)&&!u.hash;}export function navigate(href,replace=false){if(!admitted(href))throw Error("Local navigation only");history[replace?"replaceState":"pushState"](null,"",href);window.dispatchEvent(new PopStateEvent("popstate"));}';
 const shim={
 "local-nav":navigation,
 "next/link":'import {admitted,navigate} from "local-nav";export default function Link({href,children,prefetch,...props}){return <a {...props} href={admitted(href)?href:"#unavailable-local-module"} onClick={event=>{props.onClick?.(event);event.preventDefault();if(admitted(href))navigate(href);}}>{children}</a>}',
 "next/navigation":'import {navigate} from "local-nav";export const usePathname=()=>location.pathname;export const useSearchParams=()=>new URLSearchParams(location.search);export const useRouter=()=>({push:href=>navigate(href),replace:href=>navigate(href,true),refresh:()=>location.reload(),back:()=>history.back()});export const redirect=()=>{throw Error("Local navigation only")};export const notFound=()=>{throw Error("Local route unavailable")};',
 "next/image":'export default function Image({alt,width,height,className}){return <img className={className} alt={alt} width={width} height={height} src='+JSON.stringify(prefix+(plan.surface==="ho"?hoLogo.path:boLogo.path))+'/>}',
 "next/dynamic":'export default function dynamic(){return function UnavailableLocalModule(){return null;}}',
 "local-logout":'export function LogoutButton(){return <button type="button" disabled aria-label="Đăng xuất không khả dụng trong M1">↪</button>}',
 "local-support":'export function SupportSessionBanner(){return null;}'
 };
 const result=await build({entryPoints:["scripts/native-m1-local/"+plan.entry+".tsx"],outfile:join(output,"app.js"),bundle:true,platform:"browser",format:"iife",jsx:"automatic",minify:true,metafile:true,define:{"process.env.NODE_ENV":JSON.stringify("production"),"process.env.NEXT_PUBLIC_TOS_ASSET_BASE":JSON.stringify(prefix.slice(0,-1)),"process.env.NEXT_PUBLIC_PINO_DIARY_STAGING_WRITE":JSON.stringify("false")},plugins:[{name:"local-presentation-boundary",setup(b){
  b.onLoad({filter:/[\\/]BoCenterSwitcher\.tsx$/},a=>{const source=readFileSync(a.path,"utf8"),url="https://assets.pinohouse.art/core/Pino%20Logo%20White.png";if(!source.includes(url))throw Error("Native BO logo changed");return {contents:source.replace(url,prefix+boLogo.path),loader:"tsx",resolveDir:resolve(a.path,"..")};});
  b.onResolve({filter:/^(?:next\/(?:link|image|navigation|dynamic)|local-nav)$/},args=>({path:args.path,namespace:"local-only"}));
  b.onResolve({filter:/^@\/app\/components\/tos-shell\/LogoutButton$/},()=>({path:"local-logout",namespace:"local-only"}));
  b.onResolve({filter:/^@\/app\/components\/tos-shell\/SupportSessionBanner$/},()=>({path:"local-support",namespace:"local-only"}));
  b.onLoad({filter:/.*/,namespace:"local-only"},args=>({contents:shim[args.path],loader:"jsx",resolveDir:root}));
 }}]});
 const inputs=Object.keys(result.metafile.inputs).map(p=>p.replaceAll("\\","/"));
 for(const required of plan.required)if(!inputs.includes(required))throw Error("Missing native input "+required);
 if(!existsSync(join(output,"app.css")))throw Error("Native CSS missing");
 const js=readFileSync(join(output,"app.js"),"utf8");if(/\bprocess\.env\./.test(js))throw Error("Unresolved browser environment reference");
 const attrs=plan.surface==="ho"?'data-surface="ho"':plan.surface==="bo"?'data-bo-ui-authority="v25" data-bo-design-system="v25"':"";
 writeFileSync(join(output,"index.html"),'<!doctype html><html lang="vi" '+attrs+'><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Checklist · M1</title><link rel="stylesheet" href="'+prefix+'app.css"></head><body><div id="root"></div><script src="'+prefix+'app.js"></script></body></html>');
 const spec={jiraTask:"PAP-2439",epicCode:"SCH-OPENING-EVIDENCE",surface:plan.surface,reviewUrl:"http://desktop-isrdren:8800"+plan.route,sourceRevision:revision,fixtureId:plan.fixtureId,sourceFiles:plan.sourceFiles};
 for(const route of (tosOnly?TOS_CANONICAL_PREVIEW_PATHS:[plan.route])){
  const localSpec=tosOnly?{...spec,jiraTask:"PAP-2450",epicCode:"PLT-TOS",reviewUrl:"http://desktop-isrdren:8800"+route,sourceFiles:{route:"app/tos/[[...segments]]/page.tsx",renderer:route==="/tos"?"app/components/tos-vnext/TosVNextHome.tsx":route==="/tos/classroom"?"app/components/tos-vnext/ClassroomV4Presentation.tsx":"app/components/tos-vnext/TosVNextShift.tsx",schema:"lib/tos-vnext-pathnames.ts",fixture:route==="/tos/classroom"?"lib/pap2439-checklist-fixture.ts":"lib/pap1612-tos-camera-fixture.ts"}}:spec;
  const registration=createRegistration(localSpec,revision,path=>git("show",revision+":"+path),readAssets(output));
  const receipt=output+(tosOnly?"-"+route.split("/").filter(Boolean).join("-"):"")+"-registration.json";writeFileSync(receipt,JSON.stringify(registration,null,2));
  manifest.push({route,output,receipt,revision,artifact:registration.artifact.sha256,servingVerified:false});
  console.log(JSON.stringify(manifest.at(-1)));
 }
}
writeFileSync(join(outputRoot,"build-receipt.json"),JSON.stringify(manifest,null,2));
