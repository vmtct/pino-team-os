/** PAP-2439 / PAP-759: canonical isolated HO Checklist native entry. */
import {createRoot} from "react-dom/client";
import {BoRegistrationWorkspace,type BoWorkspaceSource} from "@/app/bo/components/registration/BoRegistrationWorkspace";
import {ChecklistContent} from "@/app/ho/checklist/ChecklistContent";
import {CHECKLIST_PREVIEW,checklistSchema} from "@/app/ho/checklist/schema";
import {toLegacyModule,type ModuleSchema} from "@/lib/workspace-schema";
import {hoModules} from "@/lib/ho-system";
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import "../../public/ho-authority-source/ho-scoped.css";
import "../../app/ho/ho-theme.css";
import "../../app/components/workspace-renderer/tdd-detail-layout.css";
import "../../app/components/workspace-renderer/tdd-table-geometry.css";
import "../../app/components/workspace-renderer/tdd-freeze.css";
const route="/ho/checklist",q=new URLSearchParams(location.search),record=q.get("record");
if(!["http://desktop-isrdren:8800","http://desktop-isrdren.tail3ee007.ts.net:8800"].includes(location.origin)||self.origin!=="null"||location.pathname!==route||location.hash||[...q.keys()].some(k=>k!=="record")||q.getAll("record").length>1||(record!==null&&record!=="CHECKLIST-MOCK-001"))throw Error("Local Checklist review only");
const source:BoWorkspaceSource={surface:"ho",ephemeral:true,readOnly:true,modules:{...hoModules,checklist:toLegacyModule(checklistSchema as unknown as ModuleSchema)},routeForModule:key=>key==="checklist"?route:"#unavailable-local-module",scopeLabel:()=>"",load:async()=>{throw Error("No live transport");}};
createRoot(document.getElementById("root")!).render(<BoRegistrationWorkspace source={source} moduleKey="checklist" currentUser={{displayName:"M1 · Dữ liệu mẫu"}} content={<ChecklistContent permissionKeys={[CHECKLIST_PREVIEW]} initialRecord={record?"checklist-01":undefined}/>}/>);
