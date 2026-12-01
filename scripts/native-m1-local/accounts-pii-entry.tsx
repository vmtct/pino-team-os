/** PAP-2479 / PLT-PERSON — native BO Accounts TDD review only. */
import {createRoot} from "react-dom/client";
import {BoRegistrationWorkspace,type BoWorkspaceSource} from "@/app/bo/components/registration/BoRegistrationWorkspace";
import {BoLocalReviewCenter} from "@/app/bo/components/registration/BoCenterSelection";
import {unifiedBoWorkspaceSource} from "@/app/bo/architecture/bo-unified-workspace-source";
import {AfterschoolAccounts,directory} from "@/app/bo/afterschool-accounts/AfterschoolAccounts";
import {ACCOUNT_MOCK_CENTER,isLocalAccountPiiReview} from "@/app/bo/afterschool-accounts/account-pii-m1-fixture";
import {TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import "../../public/bo-authority-source/bo-scoped.css";
import "../../app/bo/design-system/foundation.css";
import "../../app/components/workspace-renderer/tdd-detail-layout.css";
import "../../app/components/workspace-renderer/tdd-table-geometry.css";
import "../../app/components/workspace-renderer/tdd-freeze.css";
const route="/bo/afterschool-accounts";
if(!isLocalAccountPiiReview(location.origin,location.pathname,location.search,location.hash,self.origin))throw Error("Local sandbox only");
const source:BoWorkspaceSource={ephemeral:true,readOnly:true,modules:{...unifiedBoWorkspaceSource.modules,"afterschool-accounts":directory},routeForModule:key=>key==="afterschool-accounts"?route:"#unavailable-local-module",scopeLabel:()=>"M1 · Dữ liệu mẫu",load:async()=>{throw Error("No live transport");}};
createRoot(document.getElementById("root")!).render(<TddPreferencePolicy.Provider value="ephemeral"><BoLocalReviewCenter center={{id:ACCOUNT_MOCK_CENTER,displayName:"Cần Thơ · Mẫu"}}><BoRegistrationWorkspace source={source} moduleKey="afterschool-accounts" currentUser={{displayName:"M1 · Dữ liệu mẫu"}} content={<AfterschoolAccounts localPiiReview/>}/></BoLocalReviewCenter></TddPreferencePolicy.Provider>);