// Tests the built relay page logic. Builds dist/relay with --local first.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

let RelayPage;
const DESKS = [
  { id: "hanbit-metro", name: "Hanbit Metro", kind: "subway", serves: "", tool: "hanbit_metro_desk", link: "http://127.0.0.1:8101/" },
  { id: "bluebus", name: "Bluebus", kind: "bus", serves: "", tool: "bluebus_desk", link: "http://127.0.0.1:8102/" },
];
const REPORT = {
  category: "bag", color: "black", brand: "", keywords: ["backpack"],
  lostFrom: "2026-12-13T17:00+09:00", lostTo: "2026-12-13T23:00+09:00", places: ["Gangnam"],
};

before(async () => {
  execFileSync("node", ["scripts/build_relay.mjs", "--local"], { stdio: "ignore" });
  ({ RelayPage } = await import("../dist/relay/js/relay-page.js"));
});

test("answers need a report first", () => {
  const page = new RelayPage(DESKS);
  const r = page.recordDeskAnswer({ deskId: "bluebus", tier: "none" });
  assert.equal(r.ok, false);
});

test("set report then record a match", () => {
  const page = new RelayPage(DESKS);
  assert.equal(page.setReport(REPORT).ok, true);
  const r = page.recordDeskAnswer({ deskId: "hanbit-metro", tier: "likely", itemId: "m900", label: "black backpack" });
  assert.equal(r.ok, true);
  assert.equal(page.getState().answers["hanbit-metro"].itemId, "m900");
});

test("unknown tier, unknown desk and match without id are refused", () => {
  const page = new RelayPage(DESKS);
  page.setReport(REPORT);
  assert.equal(page.recordDeskAnswer({ deskId: "bluebus", tier: "not_here" }).field, "tier");
  assert.equal(page.recordDeskAnswer({ deskId: "nowhere", tier: "none" }).field, "deskId");
  assert.equal(page.recordDeskAnswer({ deskId: "bluebus", tier: "possible" }).field, "itemId");
});

test("list_desks gives today's date in Seoul and every desk", () => {
  const page = new RelayPage(DESKS);
  const r = page.listDesks();
  assert.match(r.todayInSeoul, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(r.desks.length, 2);
});
