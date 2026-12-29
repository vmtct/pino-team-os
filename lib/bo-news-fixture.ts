export type BriefingPriority = "P0" | "P1" | "P2" | "P3";
export type BriefingStatus = "Cần giải trình" | "Chờ Founder" | "Cần bổ sung" | "Theo dõi" | "Đã đóng";
export type ManagerReviewStatus = "Chờ xử lý" | "Đang xử lý" | "Đã trình";
export type FounderReviewStatus = "Chưa trình" | "Chờ duyệt" | "Bổ sung" | "Theo dõi" | "Chấp thuận";
export type BlockStatus = "OPEN" | "EXPLAINED" | "NEEDS_INFO" | "ACCEPTED" | "WAIVED";
export type ResponseCategory =
  | "Đã khắc phục"
  | "Ngoại lệ hợp lệ"
  | "Lỗi hệ thống"
  | "Không áp dụng"
  | "Xác nhận vi phạm"
  | "Chờ xác minh";

export type DeepLinkKind = "record" | "list";

export interface DeepLinkRef {
  kind: DeepLinkKind;
  label: string;
  href: string;
  note?: string;
}

export interface BriefingResponse {
  id: string;
  authorRole: "MANAGER" | "FOUNDER";
  authorName: string;
  category?: ResponseCategory;
  decision?: "Chấp thuận" | "Bổ sung" | "Theo dõi";
  text: string;
  evidenceLink?: string;
  createdAt: string;
}

export type BriefingBlockType =
  | "section_header"
  | "callout"
  | "text"
  | "action_item"
  | "table"
  | "checklist"
  | "evidence_strip"
  | "divider";

export type RichSegment =
  | string
  | { label: string; href: string; kind: DeepLinkKind; note?: string; bold?: boolean };

export interface BriefingBlock {
  id: string;
  order: number;
  type: BriefingBlockType;
  section?: string;
  priority: BriefingPriority;
  title?: string;
  content?: string;
  segments?: RichSegment[];
  rows?: { cells: string[]; href?: string; linkKind?: DeepLinkKind; linkLabel?: string }[];
  headers?: string[];
  checklist?: { id: string; label: string; done: boolean }[];
  evidence?: { id: string; label: string; caption: string; tone: "ok" | "warn" | "missing" }[];
  deepLinks?: DeepLinkRef[];
  requiresResponse: boolean;
  blockStatus: BlockStatus;
  responses: BriefingResponse[];
}

export interface DailyBriefing {
  id: string;
  code: string;
  reportDate: string;
  centerId: string;
  centerName: string;
  status: BriefingStatus;
  managerName: string;
  managerReview: ManagerReviewStatus;
  founderReview: FounderReviewStatus;
  sourceRef: string;
  updatedAt: string;
  blocks: BriefingBlock[];
}

export const RESPONSE_CATEGORIES: ResponseCategory[] = [
  "Đã khắc phục",
  "Ngoại lệ hợp lệ",
  "Lỗi hệ thống",
  "Không áp dụng",
  "Xác nhận vi phạm",
  "Chờ xác minh",
];

export const BRIEFING_CENTERS = [
  { id: "ctr-can-tho", name: "Cần Thơ" },
  { id: "ctr-qa-east", name: "QA Center Đông" },
] as const;

export function countOpenBlocks(briefing: DailyBriefing): {
  total: number;
  p0: number;
  p1: number;
  p2: number;
  p3: number;
} {
  const open = briefing.blocks.filter(
    (b) => b.requiresResponse && b.blockStatus !== "ACCEPTED" && b.blockStatus !== "WAIVED"
  );
  return {
    total: open.length,
    p0: open.filter((b) => b.priority === "P0").length,
    p1: open.filter((b) => b.priority === "P1").length,
    p2: open.filter((b) => b.priority === "P2").length,
    p3: open.filter((b) => b.priority === "P3").length,
  };
}

export const INITIAL_BRIEFINGS: DailyBriefing[] = [
  {
    id: "brf-ct-2026-12-28",
    code: "CT–2026-12-28",
    reportDate: "2026-12-28",
    centerId: "ctr-can-tho",
    centerName: "Cần Thơ",
    status: "Cần giải trình",
    managerName: "Minh An",
    managerReview: "Đang xử lý",
    founderReview: "Chưa trình",
    sourceRef: "Pi3 POM · đọc lúc 07:15 (dữ liệu mẫu)",
    updatedAt: "2026-12-29T07:20:00+07:00",
    blocks: [
      {
        id: "B-00",
        order: 1,
        type: "callout",
        section: "Tổng quan",
        priority: "P1",
        title: "Tóm tắt sáng 29/12 cho ngày 28/12",
        content:
          "Tổng thể 8/9 ca làm có đủ giờ vào–ra. Còn 3 mục bắt buộc Manager giải trình (1 P0, 1 P1, 1 P2). Lưu ý: dữ liệu chỉ phản ánh bản ghi đã phát sinh trên Staging, chưa tự suy luận ca vắng nếu thiếu lịch phân ca.",
        requiresResponse: false,
        blockStatus: "ACCEPTED",
        responses: [],
      },
      {
        id: "EX-01",
        order: 2,
        type: "action_item",
        section: "Nhân sự",
        priority: "P0",
        title: "Ca chiều của Phúc (17:30–21:00) chưa checkout",
        content:
          "Ghi nhận giờ vào ca lúc 17:26 có ảnh minh chứng rõ, nhưng chưa có giờ ra ca và chưa có ảnh ra ca đến 07:15 sáng nay. Cần đối chiếu thực tế để reconcile công.",
        segments: [
          "Ca chiều của ",
          {
            label: "Phúc (17:30–21:00)",
            href: "/bo/workforce/timekeeping?centerId=ctr-can-tho&workDate=2026-12-28",
            kind: "list",
            note: "Danh sách Timekeeping · chờ PAP-3013 để mở thẳng từng ca",
            bold: true,
          },
          " có ảnh vào ca lúc 17:26 rõ nhưng chưa có giờ ra và ảnh ra ca đến 07:15 sáng nay. Cần đối chiếu trên ",
          {
            label: "bảng công ngày của Phúc",
            href: "/bo/payroll-daily/staff-phuc/2026-12-28",
            kind: "record",
          },
          " hoặc kiểm tra ",
          {
            label: "hồ sơ nhân sự",
            href: "/bo/staff/staff-phuc",
            kind: "record",
          },
          " để reconcile.",
        ],
        deepLinks: [
          {
            kind: "list",
            label: "Timekeeping",
            href: "/bo/workforce/timekeeping?centerId=ctr-can-tho&workDate=2026-12-28",
            note: "Chờ hoàn thiện deep-link thẳng từng ca (PAP-3013)",
          },
          {
            kind: "record",
            label: "Bảng công ngày của Phúc",
            href: "/bo/payroll-daily/staff-phuc/2026-12-28",
          },
          {
            kind: "record",
            label: "Hồ sơ nhân sự Phúc",
            href: "/bo/staff/staff-phuc",
          },
        ],
        requiresResponse: true,
        blockStatus: "OPEN",
        responses: [],
      },
      {
        id: "EX-02",
        order: 3,
        type: "action_item",
        section: "Checklist",
        priority: "P1",
        title: "Phiếu mở lớp PianoHouse · F07 đang chờ duyệt ảnh",
        content:
          "Giáo viên đã gửi phiếu lúc 17:48 với 2 ảnh minh chứng. Trạng thái vẫn là PENDING quá 12 giờ. Cần kiểm tra chất lượng phòng học và duyệt hoặc yêu cầu chụp bổ sung.",
        segments: [
          "Giáo viên đã gửi ",
          {
            label: "phiếu mở lớp PianoHouse · F07",
            href: "/bo/opening-evidence/CLASS/rcp-f07-20261228",
            kind: "record",
            bold: true,
          },
          " lúc 17:48 với 2 ảnh minh chứng nhưng trạng thái vẫn PENDING quá 12 giờ. Kiểm tra chất lượng phòng hoặc đối chiếu trong ",
          {
            label: "Lớp đang chạy",
            href: "/bo/running-classes",
            kind: "list",
            note: "Danh sách · chờ PAP-3014",
          },
          " trước khi duyệt.",
        ],
        deepLinks: [
          {
            kind: "record",
            label: "Phiếu mở lớp F07",
            href: "/bo/opening-evidence/CLASS/rcp-f07-20261228",
          },
          {
            kind: "list",
            label: "Lớp đang chạy",
            href: "/bo/running-classes",
            note: "Chờ PAP-3014",
          },
        ],
        requiresResponse: true,
        blockStatus: "EXPLAINED",
        responses: [
          {
            id: "rsp-01",
            authorRole: "MANAGER",
            authorName: "Minh An",
            category: "Chờ xác minh",
            text: "Đã kiểm tra 2 ảnh phòng học, góc bàn hơi tối. Đã nhắn giáo viên bổ sung góc rộng trước 14:00 hôm nay.",
            createdAt: "2026-12-29T08:10:00+07:00",
          },
        ],
      },
      {
        id: "B-03",
        order: 4,
        type: "evidence_strip",
        section: "Checklist",
        priority: "P2",
        title: "Ảnh minh chứng nổi bật trong ngày",
        evidence: [
          { id: "ev-1", label: "Vào ca · Phúc", caption: "17:26 · Rõ mặt", tone: "ok" },
          { id: "ev-2", label: "Ra ca · Phúc", caption: "Chưa có ảnh", tone: "missing" },
          { id: "ev-3", label: "Mở lớp · F07", caption: "17:48 · Chờ duyệt", tone: "warn" },
        ],
        requiresResponse: false,
        blockStatus: "OPEN",
        responses: [],
      },
      {
        id: "B-04",
        order: 5,
        type: "divider",
        priority: "P3",
        requiresResponse: false,
        blockStatus: "ACCEPTED",
        responses: [],
      },
      {
        id: "B-05",
        order: 6,
        type: "section_header",
        section: "Học viên & Chuyên môn",
        priority: "P2",
        title: "04 · Đối chiếu nhân sự & lượt đến tiêu biểu",
        requiresResponse: false,
        blockStatus: "ACCEPTED",
        responses: [],
      },
      {
        id: "B-06",
        order: 7,
        type: "table",
        section: "Nhân sự",
        priority: "P2",
        headers: ["Đối tượng", "Nghiệp vụ", "Ghi nhận", "Hồ sơ"],
        rows: [
          {
            cells: ["Phúc", "Ca chiều", "17:26 → chưa ra ca", "Thiếu checkout"],
            href: "/bo/workforce/timekeeping",
            linkKind: "list",
            linkLabel: "Mở danh sách ↗",
          },
          {
            cells: ["Lớp F07", "Checklist mở lớp", "17:48 · PENDING", "Chờ duyệt"],
            href: "/bo/opening-evidence/CLASS/rcp-f07-20261228",
            linkKind: "record",
            linkLabel: "Mở hồ sơ ↗",
          },
          {
            cells: ["HV Bảo An", "Tiếp tân", "18:02 → chưa checkout", "Đối chiếu"],
            href: "/bo/student-visits",
            linkKind: "list",
            linkLabel: "Mở danh sách ↗",
          },
        ],
        requiresResponse: false,
        blockStatus: "OPEN",
        responses: [],
      },
      {
        id: "EX-03",
        order: 8,
        type: "action_item",
        section: "Tiếp tân",
        priority: "P2",
        title: "1 lượt học viên chưa ghi nhận checkout cuối ngày",
        content:
          "HV Bảo An check-in lúc 18:02 nhưng chưa có lượt rời. Nhờ Manager xác nhận phụ huynh đã đón đúng giờ hay lễ tân quên thao tác.",
        segments: [
          "HV Bảo An check-in lúc 18:02 trên ",
          {
            label: "Student Visits",
            href: "/bo/student-visits",
            kind: "list",
            bold: true,
          },
          " nhưng chưa có lượt rời. Đối chiếu thêm ",
          {
            label: "Nhật ký lớp học",
            href: "/bo/classroom-diaries",
            kind: "list",
            note: "Danh sách · chờ PAP-3012",
          },
          " để xác nhận phụ huynh đã đón đúng giờ hay lễ tân quên thao tác.",
        ],
        deepLinks: [
          {
            kind: "list",
            label: "Student Visits",
            href: "/bo/student-visits",
          },
          {
            kind: "list",
            label: "Nhật ký lớp học",
            href: "/bo/classroom-diaries",
            note: "Chờ PAP-3012",
          },
        ],
        requiresResponse: true,
        blockStatus: "OPEN",
        responses: [],
      },
      {
        id: "B-07",
        order: 9,
        type: "checklist",
        section: "Quy trình",
        priority: "P3",
        title: "Điều kiện hoàn tất bản tin sáng",
        checklist: [
          { id: "chk-1", label: "Manager đã giải trình tất cả mục P0 và P1", done: false },
          { id: "chk-2", label: "Đã đối chiếu ảnh minh chứng mở lớp", done: true },
          { id: "chk-3", label: "Đặt trạng thái Chờ Founder sau khi trình", done: false },
        ],
        requiresResponse: false,
        blockStatus: "OPEN",
        responses: [],
      },
      {
        id: "B-08",
        order: 10,
        type: "text",
        section: "Ghi chú",
        priority: "P3",
        title: "Ghi chú vận hành",
        content:
          "Gỡ cảnh báo hoặc giải trình trong Bản tin chỉ áp dụng cho báo cáo vận hành, KHÔNG tự thay đổi dữ liệu chấm công hay học vụ trên Core.",
        requiresResponse: false,
        blockStatus: "ACCEPTED",
        responses: [],
      },
    ],
  },
  {
    id: "brf-qe-2026-12-28",
    code: "QE–2026-12-28",
    reportDate: "2026-12-28",
    centerId: "ctr-qa-east",
    centerName: "QA Center Đông",
    status: "Chờ Founder",
    managerName: "Gia Hân",
    managerReview: "Đã trình",
    founderReview: "Chờ duyệt",
    sourceRef: "Pi3 POM · đọc lúc 07:18 (dữ liệu mẫu)",
    updatedAt: "2026-12-29T09:05:00+07:00",
    blocks: [
      {
        id: "B-00",
        order: 1,
        type: "callout",
        section: "Tổng quan",
        priority: "P2",
        title: "Đã giải trình đủ — chờ Founder duyệt",
        content: "1 ngoại lệ trực ca đã được Manager giải trình kèm căn cứ; không còn mục P0.",
        requiresResponse: false,
        blockStatus: "ACCEPTED",
        responses: [],
      },
      {
        id: "EX-01",
        order: 2,
        type: "action_item",
        section: "Nhân sự",
        priority: "P1",
        title: "Ngoại lệ trực quầy ca sáng (đổi người sát giờ)",
        content: "Hệ thống ghi nhận nhân sự thay thế vào trễ 12 phút so với khung ca gốc.",
        deepLinks: [
          {
            kind: "record",
            label: "Mở hồ sơ Duty Exception ↗",
            href: "/bo/workforce/duty-exceptions?dutyException=de-qe-20261228",
          },
        ],
        requiresResponse: true,
        blockStatus: "EXPLAINED",
        responses: [
          {
            id: "rsp-qe-1",
            authorRole: "MANAGER",
            authorName: "Gia Hân",
            category: "Ngoại lệ hợp lệ",
            text: "Nhân sự gốc báo ốm lúc 07:10; bạn Linh nhận ca thay thế từ 08:12 và trực đầy đủ tới cuối ca.",
            createdAt: "2026-12-29T08:55:00+07:00",
          },
        ],
      },
    ],
  },
  {
    id: "brf-ct-2026-12-27",
    code: "CT–2026-12-27",
    reportDate: "2026-12-27",
    centerId: "ctr-can-tho",
    centerName: "Cần Thơ",
    status: "Đã đóng",
    managerName: "Minh An",
    managerReview: "Đã trình",
    founderReview: "Chấp thuận",
    sourceRef: "Pi3 POM · đọc lúc 07:10 (dữ liệu mẫu)",
    updatedAt: "2026-12-28T11:30:00+07:00",
    blocks: [
      {
        id: "B-00",
        order: 1,
        type: "callout",
        section: "Tổng quan",
        priority: "P3",
        title: "Hoàn tất đối chiếu ngày 27/12",
        content: "Tất cả ca làm và phiếu mở lớp đã xác nhận đầy đủ.",
        requiresResponse: false,
        blockStatus: "ACCEPTED",
        responses: [],
      },
      {
        id: "EX-01",
        order: 2,
        type: "action_item",
        section: "Checklist",
        priority: "P2",
        title: "Xác nhận lại ảnh mở ca sáng bị mờ nhẹ",
        content: "Ảnh chụp quầy lúc 08:01 hơi ngược sáng.",
        deepLinks: [
          {
            kind: "record",
            label: "Mở hồ sơ mở ca ↗",
            href: "/bo/opening-evidence/RECEPTION/rcp-open-20261227",
          },
        ],
        requiresResponse: true,
        blockStatus: "ACCEPTED",
        responses: [
          {
            id: "rsp-27-1",
            authorRole: "MANAGER",
            authorName: "Minh An",
            category: "Đã khắc phục",
            text: "Đã hướng dẫn nhân sự trực bật đèn quầy trước khi chụp ảnh mở ca.",
            createdAt: "2026-12-28T09:00:00+07:00",
          },
          {
            id: "rsp-27-2",
            authorRole: "FOUNDER",
            authorName: "Tri Van Minh",
            decision: "Chấp thuận",
            text: "OK, đóng mục này.",
            createdAt: "2026-12-28T11:30:00+07:00",
          },
        ],
      },
    ],
  },
];
