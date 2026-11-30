import assert from "node:assert/strict";
import {test} from "node:test";
import worker from "../src/staging-worker.mjs";

const origin = "https://app.staging.pinohouse.art";
const id = "0193f065-f946-71e0-b7e9-677a4a34956f";
const path = "/api/piner/house/pinoria/" + id;
const request = (url = origin + path, options = {}) => new Request(url, {
  ...options, headers: { "sec-fetch-site": "same-origin", cookie: "fixture",
    authorization: "caller setting", "cf-connecting-ip": "203.0.113.9", ...options.headers }
});

test("House Pinoria namespace denies before Identity outside the exact admitted read", async () => {
  const env = { APP_ENV: "staging", PINER_HOUSE_PINORIA_READ_ENABLED: "true",
    PINER_HOUSE_PINORIA_IDENTITY: { fetch() { assert.fail("unexpected Identity dispatch"); } } };
  for (const [input, settings, status] of [
    [request(), {...env, PINER_HOUSE_PINORIA_READ_ENABLED: "false"}, 404],
    [request("https://other.invalid" + path), env, 404],
    [request(origin + path + "?program=MYTIME"), env, 404],
    [request(origin + path.replace("/house/", "/%68ouse/")), env, 404],
    [request(origin + path, {method:"POST"}), env, 405],
    [request(origin + path, {headers:{"sec-fetch-site":"cross-site"}}), env, 403],
  ]) {
    const result = await worker.fetch(input, settings, {});
    assert.equal(result.status, status);
    assert.match(result.headers.get("cache-control"), /no-store/);
  }
});

test("House Pinoria forwards only the necessary request headers and filters image metadata", async () => {
  const env = { APP_ENV: "staging", PINER_HOUSE_PINORIA_READ_ENABLED: "true",
    PINER_HOUSE_PINORIA_IDENTITY: { fetch(input) {
      assert.equal(input.url, origin + path + "/item/" + id);
      assert.equal(input.method, "GET");
      assert.equal(input.redirect, "manual");
      assert.equal(input.headers.get("cookie"), "fixture");
      assert.equal(input.headers.get("authorization"), null);
      return new Response("png", {headers:{"content-type":"image/png", "set-cookie":"internal", location:"https://private.invalid"}});
    } } };
  const result = await worker.fetch(request(origin + path + "/item/" + id), env, {});
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("content-type"), "image/png");
  assert.equal(result.headers.get("set-cookie"), null);
  assert.equal(result.headers.get("location"), null);
  assert.equal(await result.text(), "png");
});
