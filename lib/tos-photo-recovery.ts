export type EvidenceFlow = "attendance" | "reception" | "checklist" | "legacy";

function failure(flow: EvidenceFlow, stage: string, message: string): never {
  // No file names, image bytes, staff identifiers or device metadata.
  console.warn("tos.photo.failure", { flow, stage });
  throw new Error(message);
}

export function encodeEvidence(source: HTMLCanvasElement, flow: EvidenceFlow): string {
  const budget = flow === "attendance" ? 358400 : 500 * 1024;
  let canvas = source;
  try {
    for (let step = 0; step < 5; step++) {
      for (const quality of [0.86, 0.72, 0.58, 0.44]) {
        const uri = canvas.toDataURL("image/jpeg", quality);
        if (!uri.startsWith("data:image/jpeg;base64,")) continue;
        const bytes = atob(uri.slice(23)).length;
        if (bytes >= 128 && bytes <= budget) return uri;
      }
      if (step === 4) break;
      const smaller = document.createElement("canvas");
      smaller.width = Math.max(1, Math.round(canvas.width * 0.75));
      smaller.height = Math.max(1, Math.round(canvas.height * 0.75));
      const ctx = smaller.getContext("2d");
      if (!ctx) throw new Error();
      ctx.drawImage(source, 0, 0, smaller.width, smaller.height);
      canvas = smaller;
    }
  } catch {
    return failure(flow, "encode", "Không thể xử lý ảnh. Vui lòng chụp lại.");
  }
  return failure(flow, "size", "Ảnh vẫn quá lớn sau khi nén. Vui lòng chụp lại.");
}

export async function prepareEvidence(file: File, flow: Exclude<EvidenceFlow, "attendance">): Promise<string> {
  if (!file.size) return failure(flow, "empty", "Tệp ảnh trống. Vui lòng chọn lại.");
  if (file.size > 32 * 1024 * 1024) return failure(flow, "input-size", "Ảnh vượt 32 MB. Vui lòng chọn ảnh nhỏ hơn.");
  const heic = /^image\/hei[cf]$/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
  if (!heic && !/^image\/(jpeg|png|webp)$/i.test(file.type) &&
      !(file.type === "" && /\.(jpe?g|png|webp)$/i.test(file.name))) {
    return failure(flow, "format", "Định dạng không hỗ trợ. Chọn JPEG, PNG, WebP hoặc HEIC.");
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  let bitmap: ImageBitmap | undefined;
  try {
    image.src = url;
    try {
      await image.decode();
    } catch {
      if (!heic) return failure(flow, "decode", "Không đọc được ảnh. Vui lòng chọn ảnh khác.");
      try {
        const { heicTo } = await import("heic-to/csp");
        bitmap = await heicTo({ blob: file, type: "bitmap" });
      } catch {
        return failure(flow, "decode", "Thiết bị không đọc được ảnh HEIC. Chọn ảnh JPEG hoặc chụp lại.");
      }
    }
    const width = bitmap?.width ?? image.naturalWidth;
    const height = bitmap?.height ?? image.naturalHeight;
    const edge = Math.max(width, height);
    if (!edge) return failure(flow, "dimensions", "Ảnh không có kích thước hợp lệ.");
    const ratio = Math.min(1, 1600 / edge);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) return failure(flow, "canvas", "Không đủ bộ nhớ để xử lý ảnh. Vui lòng thử lại.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap ?? image, 0, 0, canvas.width, canvas.height);
    return encodeEvidence(canvas, flow);
  } finally {
    bitmap?.close();
    URL.revokeObjectURL(url);
  }
}
