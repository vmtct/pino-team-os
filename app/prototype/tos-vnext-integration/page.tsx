import {notFound} from "next/navigation";
import {allowPap938LocalPreview} from "./preview-gate";
import TosVNextIntegrationClient from "./TosVNextIntegrationClient";
import QuoteReview from "./QuoteReview";
export const dynamic = "force-dynamic";
/** Local-only native review; never a runtime authorization path. */
export default async function Pap938LocalIntegrationPreviewPage({searchParams}:{searchParams:Promise<{review?:string}>}) {
 if (!allowPap938LocalPreview(process.env)) notFound();
 if ((await searchParams).review==="shift-lead-quote") return <QuoteReview/>;
 return <TosVNextIntegrationClient />;
}