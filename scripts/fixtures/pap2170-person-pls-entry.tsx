/** PAP-2170 local i3 native M1A entry; no authenticated Staging path. */
import {createRoot} from "react-dom/client";
import {PersonPlsFixtureWorkspace} from "./pap2170-person-pls-fixture";
import {PLS_REVIEW_IDS} from "@/app/ho/system/people/schema";
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import "../../public/ho-authority-source/ho-scoped.css";
import "../../app/ho/ho-theme.css";
import "../../app/components/workspace-renderer/tdd-detail-layout.css";
import "../../app/components/workspace-renderer/tdd-table-geometry.css";
import "../../app/components/workspace-renderer/tdd-freeze.css";
const query=new URLSearchParams(location.search),record=query.get("record");
if(location.hostname!=="127.0.0.1"||location.pathname!=="/ho/system/people"||self.origin!=="null"||location.hash||[...query.keys()].some(k=>k!=="record")||query.getAll("record").length>1||(record!==null&&!PLS_REVIEW_IDS.includes(record)))throw Error("Local isolated fixture only");
createRoot(document.getElementById("root")!).render(<PersonPlsFixtureWorkspace/>);
