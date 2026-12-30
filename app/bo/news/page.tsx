import { Suspense } from "react";
import { BoNewsClient } from "./BoNewsClient";

export const dynamic = "force-dynamic";

export default function BoNewsPage() {
  return (
    <Suspense fallback={<p role="status">Đang tải Bản tin…</p>}>
      <BoNewsClient />
    </Suspense>
  );
}
