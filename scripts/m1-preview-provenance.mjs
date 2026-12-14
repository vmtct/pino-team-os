/** PAP-2345 / PLT-M1-DELIVERY. Offline registration evidence only; never publishes or authorizes a preview. */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, lstatSync, realpathSync } from "node:fs";
import { resolve, join, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";

const sha = /^[a-f0-9]{40}$/;
const sourcePath = /^(?:app|lib|packages)\/[A-Za-z0-9_./()-]+\.(?:tsx?|jsx?|css)$/;
const safeRelative = p => typeof p === "string" && !p.includes("\\") && !isAbsolute(p) &&
  p.split("/").every(part => part && part !== "." && part !== ".." && /^[A-Za-z0-9_.()-]+$/.test(part));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");

export const TOS_CANONICAL_PREVIEW_PATHS=Object.freeze(["/tos","/tos/shift/today","/tos/shift/schedule","/tos/shift/history","/tos/shift/income","/tos/classroom"]);
const studentHouseRoutes=Object.freeze({
  "tos-reception":{path:"/tos/reception/overview",route:"app/tos/[[...segments]]/page.tsx",renderer:"app/components/tos-vnext/ReceptionHouseCheckIn.tsx"},
  tos:{path:"/tos/station/overview",route:"app/tos/[[...segments]]/page.tsx",renderer:"app/components/tos-vnext/TosVNextStation.tsx"},
  "pinoria-tv":{path:"/tv/house-ambient/tvp2-house-ambient-pap2768-mock-001",route:"app/tv/house-ambient/[policyRef]/page.tsx",renderer:"app/pinoria-tv/dressing-avatar-scene.tsx"}
});
const studentHouseFiles={schema:"lib/pap2768-student-house-gift.ts",fixture:"lib/pap2768-student-house-gift-review.ts",entry:"scripts/native-m1-local/pap2768-student-house-entry.tsx",adapter:"scripts/native-m1-local/pap2768-student-house-review.tsx",journey:"lib/pap2768-student-house-journey-review.ts",art:"lib/pap2768-student-house-review-art.ts",builder:"scripts/build-native-m1-student-house.mjs"};

export function createRegistration(spec, revision, readSource, assets) {
  if (!sha.test(revision) || spec.sourceRevision !== revision) throw new Error("Source revision mismatch");
  if (!/^PAP-[1-9][0-9]*$/.test(spec.jiraTask ?? "") || !/^[A-Z][A-Z0-9-]+$/.test(spec.epicCode ?? "")) throw new Error("Invalid ownership");
  const sharedTos=spec.surface==="tos"&&spec.jiraTask==="PAP-2450"&&spec.epicCode==="PLT-TOS"&&spec.fixtureId==="PAYROLL-CAMERA-MOCK-001";
  const studentHouse=spec.jiraTask==="PAP-2768"&&spec.epicCode==="PNR-TV"&&spec.fixtureId==="STUDENT-HOUSE-GIFT-MOCK-001"&&Object.hasOwn(studentHouseRoutes,spec.surface);
  if(spec.jiraTask==="PAP-2768"&&!studentHouse)throw Error("Invalid Student House identity");
  const staffReview=spec.surface==="staff-registration"&&spec.jiraTask==="PAP-2488"&&spec.epicCode==="PLT-PERSON"&&spec.fixtureId==="STAFF-REGISTRATION-MOCK-001";
  if (!(["bo","ho"].includes(spec.surface)||sharedTos||staffReview||studentHouse) || !/^[A-Z][A-Z0-9-]*-MOCK-001$/.test(spec.fixtureId ?? "")) throw new Error("Invalid surface/fixture");
  const url = new URL(spec.reviewUrl);
  if (url.origin !== "http://desktop-isrdren:8800" || url.username || url.password || url.hash || url.search ||
      !(studentHouse?spec.reviewUrl==="http://desktop-isrdren:8800"+studentHouseRoutes[spec.surface].path:staffReview?spec.reviewUrl==="http://desktop-isrdren:8800/staff/register":sharedTos?TOS_CANONICAL_PREVIEW_PATHS.includes(url.pathname)&&spec.reviewUrl==="http://desktop-isrdren:8800"+url.pathname:/^\/(?:bo|ho)\/(?:[a-z0-9-]+\/)*[a-z0-9-]+$/.test(url.pathname)&&url.pathname.startsWith("/" + spec.surface + "/")) || /(?:^|\/)(?:api|auth|login|logout|admin|server)(?:\/|$)/.test(url.pathname)) throw new Error("Noncanonical review route");
  const sourceFiles = {};
  const exactHouseFiles=studentHouse?{route:studentHouseRoutes[spec.surface].route,renderer:studentHouseRoutes[spec.surface].renderer,...studentHouseFiles,...(spec.surface==="tos-reception"?{reception:"scripts/native-m1-local/pap2768-student-house-reception.tsx",handover:"app/components/tos-vnext/ReceptionHandoverPanel.tsx",presentation:"app/components/tos-vnext/ReceptionV4Presentation.tsx"}:{})}:null;
  for (const role of exactHouseFiles?Object.keys(exactHouseFiles):["route","renderer","schema","fixture"]) {
    const path = spec.sourceFiles?.[role];
    const exactTosRoute=sharedTos&&role==="route"&&path==="app/tos/[[...segments]]/page.tsx";
    if(staffReview&&path!==({route:"app/staff/register/page.tsx",renderer:"app/staff/register/page.tsx",schema:"lib/staff-registration-gender.ts",fixture:"app/staff/register/staff-registration-review-fixture.ts"})[role])throw new Error("Exact Staff registration source required: "+role);
    if(exactHouseFiles&&path!==exactHouseFiles[role])throw Error("Exact Student House source required: "+role);
    if (!exactHouseFiles&&!exactTosRoute&&(!safeRelative(path) || !sourcePath.test(path))) throw new Error("Invalid source path: " + role);
    if(sharedTos&&role==="route"&&!exactTosRoute)throw new Error("Canonical TOS route source required");
    const bytes = readSource(path);
    if (!bytes.length) throw new Error("Empty source file: " + role);
    sourceFiles[role] = {path, sha256:hash(bytes)};
  }
  const files = [...assets].map(({path, bytes}) => {
    if (!safeRelative(path) || !Buffer.isBuffer(bytes) || !bytes.length) throw new Error("Invalid asset");
    return {path, size:bytes.length, sha256:hash(bytes)};
  }).sort((a,b)=> a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  if (!files.length || new Set(files.map(x=>x.path.toLowerCase())).size !== files.length) throw new Error("Empty or ambiguous artifact");
  return {
    schemaVersion:1, kind:"M1_OFFLINE_PREVIEW_REGISTRATION", jiraTask:spec.jiraTask, epicCode:spec.epicCode,
    surface:spec.surface, reviewUrl:url.href, sourceRevision:revision, fixtureId:spec.fixtureId,
    sourceFiles, artifact:{files, sha256:hash(JSON.stringify(files))},
    servingVerified:false, admissionVerified:false, founderGate:"PENDING_MANUAL"
  };
}

export function readAssets(directory) {
  const root = realpathSync(directory);
  if (!lstatSync(directory).isDirectory() || lstatSync(directory).isSymbolicLink()) throw new Error("Artifact directory required");
  const files = [];
  function visit(dir) {
    for (const name of readdirSync(dir)) {
      const path = join(dir,name);
      const stat = lstatSync(path);
      if (stat.isSymbolicLink()) throw new Error("Symbolic link not allowed");
      const rel = relative(root,realpathSync(path));
      if (rel === ".." || rel.startsWith(".." + (process.platform==="win32"?"\\":"/")) || isAbsolute(rel)) throw new Error("Asset escapes root");
      if (stat.isDirectory()) visit(path);
      else if (stat.isFile()) files.push({path:rel.split("\\").join("/"),bytes:readFileSync(path)});
      else throw new Error("Unsupported artifact entry");
    }
  }
  visit(root);
  return files;
}

export function registrationFromDisk(repo, spec, directory) {
  const git = (...args) => execFileSync("git",["-C",repo,...args]);
  const revision = git("rev-parse","HEAD").toString("utf8").trim();
  if (git("status","--porcelain").toString("utf8").trim()) throw new Error("Dirty source worktree");
  return createRegistration(spec,revision,path=>git("show",revision+":"+path),readAssets(directory));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 5) throw new Error("Usage: node scripts/m1-preview-provenance.mjs <source-worktree> <registration-spec.json> <artifact-dir>");
    console.log(JSON.stringify(registrationFromDisk(process.argv[2],JSON.parse(readFileSync(process.argv[3],"utf8")),process.argv[4]),null,2));
  } catch (error) { console.error(error.message); process.exitCode=1; }
}
