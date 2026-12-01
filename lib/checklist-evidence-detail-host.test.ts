import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const root="app/bo/opening-evidence/";
void test("verified native Checklist uses the same Detail tab, grid and existing protected media reader",()=>{
 const detail=readFileSync(root+"[subjectType]/[receiptId]/OpeningEvidenceDetail.tsx","utf8"),tab=readFileSync(root+"OpeningEvidenceChecklistTab.tsx","utf8"),gallery=readFileSync(root+"OpeningEvidenceGallery.tsx","utf8");
 assert.match(detail,/const runtimeChecklist=!localReview&&row.subjectType==="CLASS"\?data.checklist:undefined/);
 assert.match(detail,/id:"checklist",label:"Checklist"/);
 assert.match(detail,/<RuntimeOpeningEvidenceChecklistTab data=\{data\} checklist=\{runtimeChecklist\}/);
 assert.match(detail,/provider=openingEvidenceApi/);
 assert.match(tab,/export function RuntimeOpeningEvidenceChecklistTab/);
 assert.equal((tab.match(/<BusinessDataGrid/g)??[]).length,1);
 assert.match(tab,/original.map\(\(item,index\)=>privateRow\(row,item,index\+1,item.privateAssetId\)\)/);
 assert.match(tab,/privateRow\(row,item,itemIndex\+1,media.privateAssetId\)/);
 assert.match(tab,/<PhotoPreview key=\{JSON.stringify\(\[row.centerId,row.openingReceiptId,row.version,assetId\]\)\}/);
 assert.match(gallery,/openingEvidenceApi.photo\(row,assetId,controller.signal\)/);
 const runtime=tab.slice(tab.indexOf("export function RuntimeOpeningEvidenceChecklistTab"));
 assert.doesNotMatch(runtime,/dữ liệu mẫu|checklistSeed|data:image|setupPhoto|localReview/);
});
