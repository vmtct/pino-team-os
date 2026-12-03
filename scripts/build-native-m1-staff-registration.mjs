/** PAP-2488 / PAP-2490: immutable offline native registration preview. No listener, submission or publication. */
import {build} from "esbuild";
import {mkdirSync,writeFileSync,existsSync,readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve,join} from "node:path";
import {execFileSync} from "node:child_process";
import {createRegistration,readAssets} from "./m1-preview-provenance.mjs";
const root=process.cwd(),git=(...args)=>execFileSync("git",args,{cwd:root});
const revision=git("rev-parse","HEAD").toString().trim();
if(git("status","--porcelain").toString().trim())throw Error("Clean committed source required");
const output=resolve(process.env.PINO_M1_OUTPUT_ROOT??"",revision);
if(!process.env.PINO_M1_OUTPUT_ROOT||existsSync(output))throw Error("Unique offline artifact root required");
const route="/staff/register",assets=route+"/__m1_assets/";
const logo=readFileSync(process.env.PINO_M1_STAFF_SIGIL_PATH??"");
if(createHash("sha256").update(logo).digest("hex")!=="180595a0887293016934ea5b433f628daa3873216dd641be8c67b7b4ca23aa4f")throw Error("Staff sigil digest mismatch");
mkdirSync(output,{recursive:true});writeFileSync(join(output,"pino-sigil.png"),logo);
const result=await build({entryPoints:["scripts/native-m1-local/staff-registration-entry.tsx"],outfile:join(output,"app.js"),bundle:true,platform:"browser",format:"iife",jsx:"automatic",minify:true,metafile:true,define:{"process.env.NODE_ENV":JSON.stringify("production")},plugins:[{name:"offline-presentation-boundary",setup(b){
 b.onLoad({filter:/[\\/]app[\\/]staff[\\/]register[\\/]page\.tsx$/},a=>{const text=readFileSync(a.path,"utf8"),url="https://assets.pinohouse.art/core/Pino%20Sigil.png";if(!text.includes(url))throw Error("Native sigil changed");return {contents:text.replace(url,assets+"pino-sigil.png"),loader:"tsx",resolveDir:resolve(a.path,"..")};});
 b.onResolve({filter:/^@\/lib\/staff-registration-submit$/},()=>({path:"disabled",namespace:"offline-presentation"}));
 b.onLoad({filter:/.*/,namespace:"offline-presentation"},()=>({contents:'export function submitStaffRegistration(){throw Error("Offline visual review only");}',loader:"js"}));
}}]});
for(const required of ["app/globals.css","app/staff/register/page.tsx","app/staff/register/staff-register.module.css","app/staff/register/staff-registration-review-fixture.ts","lib/staff-registration-gender.ts"])if(!Object.keys(result.metafile.inputs).some(p=>p.replaceAll("\\","/")===required))throw Error("Native source missing: "+required);
if(!existsSync(join(output,"app.css")))throw Error("CSS missing");
writeFileSync(join(output,"index.html"),'<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Staff registration M1</title><link rel="stylesheet" href="'+assets+'app.css"></head><body><div id="root"></div><script src="'+assets+'app.js"></script></body></html>');
const spec={jiraTask:"PAP-2488",epicCode:"PLT-PERSON",surface:"staff-registration",reviewUrl:"http://desktop-isrdren:8800"+route,sourceRevision:revision,fixtureId:"STAFF-REGISTRATION-MOCK-001",sourceFiles:{route:"app/staff/register/page.tsx",renderer:"app/staff/register/page.tsx",schema:"lib/staff-registration-gender.ts",fixture:"app/staff/register/staff-registration-review-fixture.ts"}};
const registration=createRegistration(spec,revision,path=>git("show",revision+":"+path),readAssets(output));
const receipt=output+"-registration.json";writeFileSync(receipt,JSON.stringify(registration,null,2));
console.log("PAP2488_ARTIFACT "+JSON.stringify({output,receipt,revision,artifact:registration.artifact.sha256,servingVerified:false}));
