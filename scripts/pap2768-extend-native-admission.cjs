/** PAP-2768 approved bounded gateway extension. Offline candidate generator only.
 * Does not acquire a lease, write canonical files, restart or publish.
 */
const assert=require("node:assert/strict");
const {readFileSync,writeFileSync,mkdirSync,existsSync}=require("node:fs");
const {createHash}=require("node:crypto");
const {join}=require("node:path");
const hash=s=>createHash("sha256").update(s).digest("hex");
const GATEWAY_PIN="98788fee5be25c0e4fb692de25612327f2a6c5910e6da463b03a1ad4b975fe3b";
const REGISTRY_PIN="fc24bc4ff5a0b648092bf57e0e4e94eeced83482c6bf2f9604fb9dec653ce684";
const station="/tos/station/overview",tv="/tv/house-ambient/tvp2-house-ambient-pap2768-mock-001";
const houseFiles={schema:"lib/pap2768-student-house-gift.ts",fixture:"lib/pap2768-student-house-gift-review.ts",entry:"scripts/native-m1-local/pap2768-student-house-entry.tsx",adapter:"scripts/native-m1-local/pap2768-student-house-review.tsx",journey:"lib/pap2768-student-house-journey-review.ts",art:"lib/pap2768-student-house-review-art.ts",builder:"scripts/build-native-m1-student-house.mjs"};
const routes={tos:{path:station,route:"app/tos/[[...segments]]/page.tsx",renderer:"app/components/tos-vnext/TosVNextStation.tsx"},"pinoria-tv":{path:tv,route:"app/tv/house-ambient/[policyRef]/page.tsx",renderer:"app/pinoria-tv/dressing-avatar-scene.tsx"}};
function replaceOnce(s,a,b){assert.equal(s.split(a).length,2,"Canonical source anchor changed: "+a.slice(0,70));return s.replace(a,b);}
function patchGateway(bytes){
 assert.equal(hash(bytes),GATEWAY_PIN,"Canonical gateway baseline changed");
 let s=bytes.toString("utf8");
 const before="function prepareRegistration(registration, directory){";
 const house="const studentHouseRoutes="+JSON.stringify(routes)+";\nconst studentHouseFiles="+JSON.stringify(houseFiles)+";\nfunction isStudentHouse(r){if(r.jiraTask!==\"PAP-2768\"||r.epicCode!==\"PNR-TV\"||r.fixtureId!==\"STUDENT-HOUSE-GIFT-MOCK-001\"||!Object.hasOwn(studentHouseRoutes,r.surface))return false;const f=studentHouseRoutes[r.surface];const required={route:f.route,renderer:f.renderer,...studentHouseFiles};return r.reviewUrl===ORIGIN+f.path&&Object.keys(required).every(k=>r.sourceFiles?.[k]?.path===required[k]&&sha256.test(r.sourceFiles[k].sha256));}\n";
 s=replaceOnce(s,before,house+before);
 s=replaceOnce(s,'["bo","ho","piner","tos","artchitect","staff-registration","pianohouse","iap"]','["bo","ho","piner","tos","artchitect","staff-registration","pianohouse","iap","pinoria-tv"]');
 s=replaceOnce(s,"  const url=new URL(r.reviewUrl);","  const studentHouse=isStudentHouse(r);\n  if((r.jiraTask===\"PAP-2768\"||r.surface===\"pinoria-tv\")&&!studentHouse)throw Error(\"Invalid Student House registration\");\n  const url=new URL(r.reviewUrl);");
 s=replaceOnce(s,'!(r.surface==="staff-registration"?isStaffReview(r)','!(studentHouse?true:r.surface==="staff-registration"?isStaffReview(r)');
 s=replaceOnce(s,'(r.surface!=="tos"&&r.surface!=="staff-registration"','(!studentHouse&&r.surface!=="tos"&&r.surface!=="staff-registration"');
 s=replaceOnce(s,'r.surface!=="piner"&&r.surface!=="tos"&&url.search===','!studentHouse&&r.surface!=="piner"&&r.surface!=="tos"&&url.search===');
 s=replaceOnce(s,'sharedTos:isSharedTos(r),pinerDestinations:','sharedTos:isSharedTos(r),studentHouse,pinerDestinations:');
 s=replaceOnce(s,'  const piner=entries.filter(x=>x.pinerDestinations);','  const house=entries.filter(x=>x.studentHouse);\n  if(house.length&&(house.length!==2||house.some(x=>x.sourceRevision!==house[0].sourceRevision)))throw Error("Incomplete Student House artifact pair");\n  const piner=entries.filter(x=>x.pinerDestinations);');
 s=replaceOnce(s,'if(entry.surface==="staff-registration"){if(raw!==staffRoute)','if(entry.studentHouse){if(raw!==entry.route)return respond(404,"Unknown Student House M1 review");}else if(entry.surface==="staff-registration"){if(raw!==staffRoute)');
 return s;
}
function patchRegistry(bytes){
 assert.equal(hash(bytes),REGISTRY_PIN,"Canonical registry baseline changed");
 let s=bytes.toString("utf8");
 s=replaceOnce(s,'const quoteRoute="/iap/quote-online";','const quoteRoute="/iap/quote-online";\nconst studentHouseTvRoute='+JSON.stringify(tv)+';');
 s=replaceOnce(s,'return pathname===staffRoute||alias===staffRoute','return pathname===studentHouseTvRoute||alias===studentHouseTvRoute||pathname===staffRoute||alias===staffRoute');
 return s;
}
if(require.main===module){
 const [gatewayRoot,out]=process.argv.slice(2);assert.ok(gatewayRoot&&out&&!existsSync(out),"New offline candidate directory required");
 const g=patchGateway(readFileSync(join(gatewayRoot,"native-m1-gateway.cjs")));
 const r=patchRegistry(readFileSync(join(gatewayRoot,"native-m1-registry.cjs")));
 mkdirSync(out,{recursive:true});writeFileSync(join(out,"native-m1-gateway.cjs"),g);writeFileSync(join(out,"native-m1-registry.cjs"),r);
 console.log(JSON.stringify({gatewayBase:GATEWAY_PIN,registryBase:REGISTRY_PIN,gatewayCandidate:hash(g),registryCandidate:hash(r),liveChanged:false}));
}
module.exports={patchGateway,patchRegistry,GATEWAY_PIN,REGISTRY_PIN,station,tv};
