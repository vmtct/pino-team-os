/** PAP-2768 / PNR-TV: immutable native synthetic artifacts, no listener or publication. */
import {build} from "esbuild";
import {mkdirSync,writeFileSync,existsSync,readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve,join} from "node:path";
import {execFileSync} from "node:child_process";
import {createRegistration,readAssets} from "./m1-preview-provenance.mjs";
const root=process.cwd(),git=(...args)=>execFileSync("git",args,{cwd:root});
const rev=git("rev-parse","HEAD").toString().trim();
if(git("status","--porcelain").toString().trim())throw Error("Clean committed source required");
const base=resolve(".git/pap2768-artifacts/"+rev);
if(existsSync(base))throw Error("Preserve previous artifact");
const hash=b=>createHash("sha256").update(b).digest("hex");
const pins={"frontdesk.png":"e296f0a03760cf0435826070c4ca0dc6fae99f640759c330064e7069d12d9484","HouseBack.png":"c42160f9f98075d8e509b715c8f10f6ae289f21a65b7822bc20b620a2ec0313d","HouseMid.png":"f6e37e772bf980359efd93ef9fc83e7a28935608eb3f5b91609b4d64a1b358c4","HouseFront.png":"eda091b48dff3cc73b1dcac33c7bfdc5806f80ba86f1174b074f5bf44b5cd407","tosStation.png":"175e89453a4b2193f09b54eca52098e7eb1652c52936e26b0624995e7b1ed48c"};
const bytes=Object.fromEntries(Object.entries(pins).map(([name,pin])=>{const b=readFileSync(join(process.env.PAP2768_ASSET_DIR??"",name));if(hash(b)!==pin)throw Error("Unpinned canonical image "+name);return [name,b];}));
for(const [key,route,surface,routeSource,renderer] of [
 ["reception","/tos/reception/overview","tos-reception","app/tos/[[...segments]]/page.tsx","app/components/tos-vnext/ReceptionHouseCheckIn.tsx"],
 ["station","/tos/station/overview","tos","app/tos/[[...segments]]/page.tsx","app/components/tos-vnext/TosVNextStation.tsx"],
 ["tv","/tv/house-ambient/tvp2-house-ambient-pap2768-mock-001","pinoria-tv","app/tv/house-ambient/[policyRef]/page.tsx","app/pinoria-tv/dressing-avatar-scene.tsx"]
]){
 const output=join(base,key),assets=route+"/__m1_assets/";
 mkdirSync(join(output,"AppIcon"),{recursive:true});
 for(const name of Object.keys(bytes))writeFileSync(join(output,(name==="tosStation.png"||name==="frontdesk.png")?"AppIcon/"+name:name),bytes[name]);
 const result=await build({entryPoints:["scripts/native-m1-local/pap2768-student-house-entry.tsx"],outfile:join(output,"app.js"),bundle:true,platform:"browser",format:"iife",jsx:"automatic",minify:true,metafile:true,loader:{".png":"dataurl",".jpg":"dataurl",".svg":"dataurl"},define:{"process.env.NODE_ENV":JSON.stringify("production"),"process.env.NEXT_PUBLIC_TOS_ASSET_BASE":JSON.stringify(assets.slice(0,-1))},plugins:[{name:"local-pinned-house-art",setup(b){b.onLoad({filter:/[\\/]ambient-house-runtime\.tsx$/},a=>{let s=readFileSync(a.path,"utf8");for(const name of ["HouseBack.png","HouseMid.png","HouseFront.png"]){const url="https://assets.pinohouse.art/draft/"+name;if(!s.includes(url))throw Error("House source changed "+name);s=s.replaceAll(url,assets+name);}return {contents:s,loader:"tsx",resolveDir:resolve(a.path,"..")};});}}]});
 for(const input of ["app/components/tos-vnext/TosVNextStation.tsx","app/components/tos-vnext/StationHouseGift.tsx","app/pinoria-tv/dressing-avatar-scene.tsx","lib/pap2768-student-house-journey-review.ts","scripts/native-m1-local/pap2768-student-house-review.tsx","app/components/tos-vnext/ReceptionHouseCheckIn.tsx","app/components/tos-vnext/ReceptionHandoverPanel.tsx","app/components/tos-vnext/ReceptionV4Presentation.tsx"])if(!Object.keys(result.metafile.inputs).some(p=>p.replaceAll("\\","/")===input))throw Error("Native source missing "+input);
 if(!existsSync(join(output,"app.css")))throw Error("CSS missing");
 writeFileSync(join(output,"index.html"),'<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Student House M1A</title><link rel="stylesheet" href="'+assets+'app.css"></head><body><div id="root"></div><script src="'+assets+'app.js"></script></body></html>');
 const spec={jiraTask:"PAP-2768",epicCode:"PNR-TV",surface,reviewUrl:"http://desktop-isrdren:8800"+route,sourceRevision:rev,fixtureId:"STUDENT-HOUSE-GIFT-MOCK-001",sourceFiles:{route:routeSource,renderer,schema:"lib/pap2768-student-house-gift.ts",fixture:"lib/pap2768-student-house-gift-review.ts",entry:"scripts/native-m1-local/pap2768-student-house-entry.tsx",adapter:"scripts/native-m1-local/pap2768-student-house-review.tsx",journey:"lib/pap2768-student-house-journey-review.ts",art:"lib/pap2768-student-house-review-art.ts",builder:"scripts/build-native-m1-student-house.mjs",...(key==="reception"?{reception:"scripts/native-m1-local/pap2768-student-house-reception.tsx",handover:"app/components/tos-vnext/ReceptionHandoverPanel.tsx",presentation:"app/components/tos-vnext/ReceptionV4Presentation.tsx"}:{})}};
 const r=createRegistration(spec,rev,path=>git("show",rev+":"+path),readAssets(output));
 writeFileSync(join(base,key+"-registration.json"),JSON.stringify(r,null,2));
 console.log(JSON.stringify({route,key,output,revision:rev,artifact:r.artifact.sha256,files:r.artifact.files.length,servingVerified:false}));
}
