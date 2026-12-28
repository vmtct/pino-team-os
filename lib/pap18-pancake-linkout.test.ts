import assert from "node:assert/strict";
import test from "node:test";
import { conversationUrl, type LeadConversation } from "../app/bo/sales/leads/lead-household-presentation";

const item: LeadConversation = {
  label: "Zalo", routingId: "pzl_demo", refId: "pzl_u_01_02", state: "ready",
};

test("Pancake routing changes preserve the opaque conversation reference", () => {
  assert.equal(conversationUrl(item), "https://pancake.vn/pzl_demo?c_id=pzl_u_01_02");
  assert.equal(conversationUrl({...item, routingId:"pzl_next"}), "https://pancake.vn/pzl_next?c_id=pzl_u_01_02");
});

test("Missing, disabled and ambiguous mappings never produce links", () => {
  for (const state of ["disabled", "ambiguous", "unavailable"] as const)
    assert.equal(conversationUrl({...item, state}), null);
  for (const value of [null, "", "https://example.org", "..", "a/b", "x?c_id=y", "a#b", "x&y", "%2F", "a b", "x".repeat(321)]) {
    assert.equal(conversationUrl({...item, routingId:value}), null);
    assert.equal(conversationUrl({...item, refId:value}), null);
  }
});
