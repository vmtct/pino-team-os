/** PAP-2477 / PLT-PERSON native review entry. */
import {createRoot} from "react-dom/client";
import {BoBillPiiM1,assertBillPiiM1Route} from "./bill-pii-review";
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import "../../public/bo-authority-source/bo-scoped.css";
import "../../app/bo/design-system/foundation.css";
import "../../app/components/workspace-renderer/tdd-detail-layout.css";
import "../../app/components/workspace-renderer/tdd-table-geometry.css";
import "../../app/components/workspace-renderer/tdd-freeze.css";
assertBillPiiM1Route("/bo/bills");
createRoot(document.getElementById("root")!).render(<BoBillPiiM1/>);