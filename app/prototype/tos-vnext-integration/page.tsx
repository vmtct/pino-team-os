import {notFound} from "next/navigation";
import {allowPap938LocalPreview} from "./preview-gate";
import TosVNextIntegrationClient from "./TosVNextIntegrationClient";
export const dynamic = "force-dynamic";
/** Local-only native review; never a runtime authorization path. */
export default function Pap938LocalIntegrationPreviewPage() {
 if (!allowPap938LocalPreview(process.env)) notFound();
 return <TosVNextIntegrationClient />;
}