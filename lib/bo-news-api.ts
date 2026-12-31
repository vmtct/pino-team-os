export type NewsPriority = "P0" | "P1" | "P2" | "P3";
export type NewsBriefingStatus = "OPEN" | "CLOSED";
export type NewsAuthorRole = "MANAGER" | "FOUNDER";
export type NewsCategory =
  | "Đã khắc phục"
  | "Ngoại lệ hợp lệ"
  | "Lỗi hệ thống"
  | "Không áp dụng"
  | "Xác nhận vi phạm"
  | "Chờ xác minh";
export type NewsDecision = "Chấp thuận" | "Bổ sung" | "Theo dõi";

export const RESPONSE_CATEGORIES: readonly NewsCategory[] = [
  "Đã khắc phục",
  "Ngoại lệ hợp lệ",
  "Lỗi hệ thống",
  "Không áp dụng",
  "Xác nhận vi phạm",
  "Chờ xác minh",
];

export type RichSegment =
  | string
  | {
      label: string;
      href: string;
      kind: "record" | "list";
      note?: string;
      bold?: boolean;
    };

export interface NewsTableRow {
  cells: string[];
  href?: string;
  linkKind?: "record" | "list";
  linkLabel?: string;
}

export interface NewsChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface NewsEvidenceItem {
  id: string;
  label: string;
  caption: string;
  tone: "ok" | "warn" | "missing";
  imageUrl?: string;
  href?: string;
}

export interface NewsBlock {
  id: string;
  order: number;
  type: string;
  priority: NewsPriority;
  title?: string;
  content?: string;
  segments?: RichSegment[];
  headers?: string[];
  rows?: NewsTableRow[];
  checklist?: NewsChecklistItem[];
  evidence?: NewsEvidenceItem[];
  requiresResponse: boolean;
}

export interface NewsResponse {
  id: string;
  briefing_id: string;
  center_id: string;
  block_id: string;
  priority: NewsPriority;
  author_user_id: string;
  author_role: NewsAuthorRole;
  category: NewsCategory | null;
  decision: NewsDecision | null;
  body: string;
  evidence_url: string | null;
  created_at: string;
}

export interface NewsCounts {
  openTotal: number;
  explainedTotal: number;
  p0: number;
  p1: number;
  p2: number;
  p3: number;
}

export interface NewsBriefingSummary {
  id: string;
  centerId: string;
  reportDate: string;
  code: string;
  sourceRef: string;
  status: NewsBriefingStatus;
  templateVersion: string;
  updatedAt: string;
  counts: NewsCounts;
}

export interface NewsBriefingDetail extends NewsBriefingSummary {
  createdAt: string;
  blocks: NewsBlock[];
  responsesByBlock: Record<string, NewsResponse[]>;
}

export class BoNewsApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "BoNewsApiError";
    this.status = status;
  }
}

function errorMessageForStatus(status: number, fallback?: string): string {
  if (status === 401) return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  if (status === 403) return "Bạn không có quyền truy cập Bản tin của Center này.";
  if (status === 404) return fallback || "Không tìm thấy bản tin hoặc dịch vụ chưa sẵn sàng (404).";
  if (status >= 500) return "Hệ thống Bản tin đang tạm gián đoạn. Vui lòng thử lại sau.";
  return fallback || `Yêu cầu thất bại (HTTP ${status}).`;
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as {
      error?: { message?: unknown; code?: unknown };
    };
    const rawMsg =
      typeof payload?.error?.message === "string" && payload.error.message.trim()
        ? payload.error.message.trim()
        : undefined;
    return errorMessageForStatus(response.status, rawMsg);
  } catch {
    return errorMessageForStatus(response.status);
  }
}

export async function fetchBoNewsList(
  params?: {
    centerId?: string;
    from?: string;
    to?: string;
    priority?: NewsPriority;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<NewsBriefingSummary[]> {
  const qs = new URLSearchParams();
  if (params?.centerId) qs.set("centerId", params.centerId);
  if (params?.from) qs.set("from", params.from);
  if (params?.to) qs.set("to", params.to);
  if (params?.priority) qs.set("priority", params.priority);
  if (params?.limit !== undefined) qs.set("limit", String(params.limit));
  const url = qs.size ? `/api/bo/news?${qs.toString()}` : "/api/bo/news";
  const response = await fetch(url, {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) {
    throw new BoNewsApiError(response.status, await parseErrorMessage(response));
  }
  const payload = (await response.json()) as { data?: unknown };
  if (!Array.isArray(payload?.data)) {
    throw new BoNewsApiError(502, "Phản hồi danh sách Bản tin không đúng định dạng.");
  }
  return payload.data as NewsBriefingSummary[];
}

export async function fetchBoNewsDetail(
  id: string,
  signal?: AbortSignal
): Promise<NewsBriefingDetail> {
  const response = await fetch(`/api/bo/news/${encodeURIComponent(id)}`, {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) {
    throw new BoNewsApiError(response.status, await parseErrorMessage(response));
  }
  const payload = (await response.json()) as { data?: unknown };
  if (!payload?.data || typeof payload.data !== "object") {
    throw new BoNewsApiError(502, "Phản hồi chi tiết Bản tin không đúng định dạng.");
  }
  return payload.data as NewsBriefingDetail;
}

export async function postBoNewsResponse(
  briefingId: string,
  blockId: string,
  body: {
    category?: NewsCategory;
    body: string;
    evidenceUrl?: string;
  }
): Promise<NewsResponse> {
  const response = await fetch(
    `/api/bo/news/${encodeURIComponent(briefingId)}/blocks/${encodeURIComponent(blockId)}/responses`,
    {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  if (!response.ok) {
    throw new BoNewsApiError(response.status, await parseErrorMessage(response));
  }
  const payload = (await response.json()) as { data?: unknown };
  if (!payload?.data || typeof payload.data !== "object") {
    throw new BoNewsApiError(502, "Phản hồi lưu giải trình không đúng định dạng.");
  }
  return payload.data as NewsResponse;
}
