import { BoNewsClient } from "../BoNewsClient";

export const dynamic = "force-dynamic";

export default async function BoNewsDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BoNewsClient initialBriefingId={id} />;
}
