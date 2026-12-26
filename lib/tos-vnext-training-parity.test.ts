import test from "node:test";
import assert from "node:assert/strict";
import {renderV4} from "./test-support/v4-render";

test("PAP-3002 Staff training opens only PINO Academy for the active Center", async () => {
  const html = await renderV4("TosVNextTraining", {centerId: "ct"});
  assert.match(html, /aria-label="Học viện PINO"/);
  assert.doesNotMatch(html, /Training Library|Training V5|Tìm training|Đăng ký|Chứng Nhận/);
});

test("PAP-3002 Staff training waits for a Center before mounting Academy", async () => {
  const html = await renderV4("TosVNextTraining", {});
  assert.match(html, /Chọn trung tâm/);
  assert.doesNotMatch(html, /<section|Training Library/);
});
