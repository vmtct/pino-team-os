/** PAP-2480 / PLT-PERSON — native Guest TDD, local fixture only. */
import {createRoot} from "react-dom/client";
import {useState} from "react";
import {BoRegistrationWorkspace,type BoWorkspaceSource} from "@/app/bo/components/registration/BoRegistrationWorkspace";
import {BoLocalReviewCenter} from "@/app/bo/components/registration/BoCenterSelection";
import {unifiedBoWorkspaceSource} from "@/app/bo/architecture/bo-unified-workspace-source";
import {BoMyTimeGuests} from "@/app/bo/mytime-guests/BoMyTimeGuests";
import {guestModule} from "@/app/bo/mytime-guests/schema";
import {createGuestPiiFixture,GUEST_MOCK_CENTER,guestCenterLabel} from "@/app/bo/mytime-guests/guest-pii-m1-fixture";
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import "../../public/bo-authority-source/bo-scoped.css";
import "../../app/bo/design-system/foundation.css";
import "../../app/components/workspace-renderer/tdd-detail-layout.css";
import "../../app/components/workspace-renderer/tdd-table-geometry.css";
import "../../app/components/workspace-renderer/tdd-freeze.css";
const route="/bo/guests";
if(!["http://desktop-isrdren:8800","http://desktop-isrdren.tail3ee007.ts.net:8800"].includes(location.origin)||location.pathname!==route||self.origin!=="null"||location.hash||location.search)throw Error("Local sandbox only");
const source:BoWorkspaceSource={ephemeral:true,readOnly:true,modules:{...unifiedBoWorkspaceSource.modules,guests:guestModule},routeForModule:key=>key==="guests"?route:"#unavailable-local-module",scopeLabel:()=>"M1 · Dữ liệu mẫu",load:async()=>{throw Error("No live transport");}};
function Feature(){const [f]=useState(createGuestPiiFixture);return <BoMyTimeGuests context={f.context} centerLabel={guestCenterLabel} initialRows={f.initialRows} port={f.port} guardianPreview={f.guardianPreview}/>;}
createRoot(document.getElementById("root")!).render(<BoLocalReviewCenter center={{id:GUEST_MOCK_CENTER,displayName:guestCenterLabel}}><BoRegistrationWorkspace source={source} moduleKey="guests" currentUser={{displayName:"M1 · Dữ liệu mẫu"}} content={<Feature/>}/></BoLocalReviewCenter>);