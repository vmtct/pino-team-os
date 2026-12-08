/** PAP-1598: native BO renderer, same read source, isolated synthetic transport. */
import {createRoot} from "react-dom/client";
import {BoRegistrationWorkspace,type BoWorkspaceSource} from "@/app/bo/components/registration/BoRegistrationWorkspace";
import {BoLocalReviewCenter} from "@/app/bo/components/registration/BoCenterSelection";
import {BoApplicationShell} from "@/app/bo/shell/BoApplicationShell";
import {createBoProductionNativeReadSource} from "@/app/bo/architecture/bo-production-native-read-source";
import {isBoProductionNativeReadModule,boProductionNativeReadPath} from "@/lib/bo-production-native-read";
import {WORKFORCE_READ_REVIEW_CENTER,workforceReviewFetch} from "@/app/bo/architecture/workforce-native-read-review-fixture";
import {TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {BoWorkforceAssignmentReadOnlyContext} from "@/app/bo/components/registration/BoWorkforceAssignmentNoteEditor";
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import "../../public/bo-authority-source/bo-scoped.css";
import "../../app/bo/design-system/foundation.css";
import "../../app/components/workspace-renderer/tdd-detail-layout.css";
import "../../app/components/workspace-renderer/tdd-table-geometry.css";
import "../../app/components/workspace-renderer/tdd-freeze.css";

const key=location.pathname.slice("/bo/".length);
if(self.origin!=="null"||!["http://desktop-isrdren:8800","http://desktop-isrdren.tail3ee007.ts.net:8800"].includes(location.origin)||
   !isBoProductionNativeReadModule(key)||!boProductionNativeReadPath(location.pathname,key)||location.search||location.hash)throw Error("Local sandbox only");
const centerId=WORKFORCE_READ_REVIEW_CENTER;
const live=createBoProductionNativeReadSource(key,centerId,[centerId]);
const source:BoWorkspaceSource={...live,ephemeral:true,scopeLabel:()=>"M1 · Dữ liệu mẫu · Chỉ đọc",load:(key,_fetcher,options)=>live.load(key,workforceReviewFetch,options)};
const user={email:"founder-mock@example.invalid",displayName:"Founder · M1 (synthetic)"};
createRoot(document.getElementById("root")!).render(<TddPreferencePolicy.Provider value="ephemeral"><BoLocalReviewCenter center={{id:centerId,displayName:"Center mẫu"}}><BoApplicationShell currentUser={user} staging={false} productionNativeReads><BoWorkforceAssignmentReadOnlyContext.Provider value={true}><BoRegistrationWorkspace source={source} moduleKey={key} options={{centerId}} currentUser={user}/></BoWorkforceAssignmentReadOnlyContext.Provider></BoApplicationShell></BoLocalReviewCenter></TddPreferencePolicy.Provider>);
