// PAP-2457 / PNR-APP-HUB — isolated M1-A artifact builder. No service or database bindings.
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {createHash} from "node:crypto";
import {copyFileSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {join, resolve} from "node:path";
import {parseRoute, getShellAdapter, PROGRAMS, TABS, routeFor, type Program} from "../src/adapter.mjs";
import {renderHtml} from "../src/view.mjs";
import {CLIENT} from "../src/client.mjs";
import {CSS} from "../src/styles.mjs";
import {artifacts} from "../src/static-review-artifacts.mjs";
import {PinoriaInstancePreview} from "../../app/bo/pinoria-world/PinoriaInstancePreview";

const [workspace, assets, output, revision, stagingModule] = process.argv.slice(2).map(value=>value.trim());
if(!workspace||!assets||!output||!/^[a-f0-9]{40}$/.test(revision))throw Error("Expected workspace, assets, output and full source revision");
const source = resolve(workspace);
const fixtureId = "PORTFOLIO-MOCK-001";
const person = Object.freeze({id:"PERSON-MOCK-001",code:"PERSON-MOCK-001",displayName:"Trần Thanh Mai",givenName:"Mai"});
const assetNames = {
 "https://assets.pinohouse.art/site/core/Pino%20Sigil.png":"pino-sigil.png",
 "/piner_app_logo_no_yellow_transparent.png":"piner-wordmark.png",
 "/piner_mobile_shell_background.png":"piner-background.png",
 "/piner_journey_background.png":"afterschool-background.png",
 "/piner_mytime_background.png":"mytime-background.png",
 "https://assets.pinohouse.art/pinoria/char-base.png":"pinoria-base.png"
};
const hash = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
const srcFile = (path: string) => ({path, sha256:hash(readFileSync(join(source,path)))});
const localSource = (name: string) => readFileSync(join(source,"piner-shell","src",name),"utf8");
const routes = ["/piner", ...(Object.keys(PROGRAMS) as Program[]).flatMap(space=>TABS.map(tab=>routeFor(space,tab)))];
const registries = [];
for(const pathname of routes){
 const route = parseRoute(pathname);
 if (!route) throw Error("Unmapped Piner fixture route");
 const prefix = pathname+"/__m1_assets/";
 const transparent = prefix+"transparent.png";
 const publicAsset= (key: keyof typeof assetNames)=>prefix+assetNames[key];
 const avatarRules: string[] = [];
 const worldAvatarHtml = renderToStaticMarkup(<div className="destination-world" data-piner-world-renderer="PinoriaInstancePreview">
  <PinoriaInstancePreview accessible unlocked={[]} scene={{
   id:"WORLD-SCENE-MOCK",displayName:"Khung cảnh mẫu",baseAssetKey:"https://piner-m1.invalid"+publicAsset("/piner_mobile_shell_background.png"),
   canvasWidth:430,canvasHeight:445,layers:[{id:"AVATAR-ANCHOR-MOCK",kind:"CHARACTER",displayName:"Avatar",mediaType:null,
    // The tall mock PNG has transparent padding. Place its visible body in the center of the scene.
    anchor:"BOTTOM_CENTER",positionY:88,scale:4.1,zIndex:1,enabled:true}]
  }} character={{id:person.id,wardRender:null,config:{
   hair:"https://piner-m1.invalid"+transparent,face:"https://piner-m1.invalid"+transparent,outfit:"https://assets.pinohouse.art/pinoria/char-base.png"
  }}}/>
 </div>)
 .replaceAll("https://piner-m1.invalid"+prefix,prefix)
 .replace(/\sstyle="([^"]*)"/g, (_, declarations: string) => {
  // Only the trusted, static World fixture above reaches this compiler.
  if (!/^[a-z0-9 :;,%()./#_-]+$/.test(declarations)) throw Error("Unexpected inline World fixture CSS");
  const slot = avatarRules.length;
  avatarRules.push(`.destination-world [data-world-style="${slot}"]{${declarations}}`);
  return ` data-world-style="${slot}"`;
 });
 const chrome = {students:[{id:person.id,label:person.displayName,program:"PINO Afterschool"}],selectedId:person.id,studentState:"ready" as const};
 const reviewBytes = artifacts[pathname];
 const review = reviewBytes ? JSON.parse(reviewBytes) as {posts: unknown} : null;
 const portfolio = review && route.kind==="member" ? {space:route.space,state:"ready" as const,profileKey:route.space==="house"?person.id:null,posts:review.posts} : null;
 const model = {person,worldAvatarHtml,
  wardrobe:[{name:"Trang phục cơ bản",slot:"Trang phục",image:publicAsset("https://assets.pinohouse.art/pinoria/char-base.png")}],
  banners:[{title:"Sắc màu sáng tạo",image:publicAsset("/piner_journey_background.png")},
   {title:"Khoảnh khắc MyTime",image:publicAsset("/piner_mytime_background.png")}]};
 if (stagingModule && pathname === "/piner/house") {
  let stagedModel = JSON.stringify(model);
  let stagedCss = [localSource("member-destinations.css"), ...avatarRules].join("\n");
  for (const [url,filename] of Object.entries(assetNames)) {
   stagedModel = stagedModel.replaceAll(prefix+filename,url);
   stagedCss = stagedCss.replaceAll(prefix+filename,url);
  }
  stagedModel = stagedModel.replaceAll(transparent,"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=");
  stagedCss = stagedCss.replace('url("piner-background.png")','url("/piner_mobile_shell_background.png")');
  if (stagedModel.includes(prefix) || stagedCss.includes(prefix)) throw Error("Unmapped Staging fixture asset");
  writeFileSync(resolve(stagingModule), "// Generated by build-member-destinations-m1.tsx. Synthetic review data only.\n"+
   "export const fixture = "+stagedModel+";\n"+
   "export const stylesheet = "+JSON.stringify(stagedCss)+";\n"+
   "export const script = "+JSON.stringify(localSource("member-destinations-client.js"))+";\n");
 }
 let html = renderHtml(route,getShellAdapter(),{memberChrome:chrome,portfolio,memberDestinations:model});
 let css = [CSS, localSource("member-destinations.css"), ...avatarRules].join("\n");
 for(const [url,filename] of Object.entries(assetNames)){
  html=html.replaceAll(url,prefix+filename);
  css=css.replaceAll(url,prefix+filename);
 }
 html=html.replace('href="/" class="brand"','href="/piner" class="brand"')
  .replace("/piner-shell.css?v=pap2194",prefix+"shell.css")
  .replace("/piner-shell.js?v=pap2194",prefix+"shell.js");
 const dir=join(output,pathname.replace(/^\//,"").replaceAll("/","-"));
 mkdirSync(dir,{recursive:true});
 writeFileSync(join(dir,"index.html"),html);
 writeFileSync(join(dir,"shell.css"),css);
 writeFileSync(join(dir,"shell.js"),CLIENT+"\n"+localSource("member-destinations-client.js")+
  '\ndocument.addEventListener("piner:sign-out",()=>location.assign("/piner"));');
 for(const filename of Object.values(assetNames))copyFileSync(join(assets,filename),join(dir,filename));
 writeFileSync(join(dir,"transparent.png"),Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=","base64"));
 const files=["index.html","shell.css","shell.js","transparent.png",...Object.values(assetNames)].sort().map(path=>{
  const bytes=readFileSync(join(dir,path));
  return {path,size:bytes.length,sha256:hash(bytes)};
 });
 const registration={schemaVersion:1,kind:"M1_OFFLINE_PREVIEW_REGISTRATION",jiraTask:"PAP-2457",epicCode:"PNR-APP-HUB",surface:"piner",
  reviewUrl:"http://desktop-isrdren:8800"+pathname,sourceRevision:revision,fixtureId,photoCount:2,
  sourceFiles:{route:srcFile("piner-shell/src/adapter.mjs"),renderer:srcFile("piner-shell/src/view.mjs"),
   schema:srcFile("piner-shell/src/member-destinations.mjs"),fixture:srcFile("piner-shell/scripts/build-member-destinations-m1.tsx")},
  artifact:{files,sha256:hash(JSON.stringify(files))},servingVerified:false,admissionVerified:false,founderGate:"PENDING_MANUAL"};
 registries.push({registration,directory:dir});
}
writeFileSync(join(output,"registrations.json"),JSON.stringify(registries,null,2)+"\n");
console.log("Built",registries.length,"pinned Piner routes.");
