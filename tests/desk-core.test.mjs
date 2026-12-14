// Tests for the desk's matching and owner-check rules, on the generated demo desks.
// Run: node --test "tests/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DeskCore, CATEGORIES } from "../kit/desk/js/desk-core.js";

const load = (id) => JSON.parse(readFileSync(new URL(`../desks/${id}/desk.json`, import.meta.url)));
const METRO = load("hanbit-metro");
const OTHERS = ["bluebus", "daybreak-cafe", "civic-police"].map(load);
const DEMO_NOW = Date.parse("2026-12-14T13:00:00+09:00");

/** The demo story's report: a black backpack lost on Line 2 near Gangnam last evening. */
const DEMO_REPORT = {
  category: "bag",
  color: "black",
  brand: "",
  keywords: ["backpack"],
  lostFrom: "2026-12-13T18:30:00+09:00",
  lostTo: "2026-12-13T20:00:00+09:00",
  places: ["Gangnam station", "2호선"],
};

test("the demo report finds the scripted backpack as likely at the metro desk", () => {
  const result = DeskCore.search(METRO, DEMO_REPORT, DEMO_NOW);
  assert.equal(result.ok, true);
  assert.equal(result.tier, "likely");
  assert.equal(result.matches[0].itemId, "m900");
  assert.ok(result.placesUnderstood.includes("gangnam"));
});

test("the demo report finds no likely match at the other desks", () => {
  for (const desk of OTHERS) {
    const result = DeskCore.search(desk, DEMO_REPORT, DEMO_NOW);
    assert.equal(result.ok, true, desk.desk.id);
    assert.notEqual(result.tier, "likely", desk.desk.id);
  }
});

test("a match never shows hidden details, the finder or the full list", () => {
  const result = DeskCore.search(METRO, { ...DEMO_REPORT, places: [], keywords: [] }, DEMO_NOW);
  assert.ok(result.matches.length <= 3);
  for (const match of result.matches) {
    assert.deepEqual(Object.keys(match).sort(), ["foundAt", "foundPlace", "heldAt", "holdUntil", "itemId", "label", "tier"]);
  }
});

test("Korean and English place names resolve to the same place", () => {
  const ids = DeskCore.resolvePlaces(METRO.places, ["강남역", "Gangnam Station", "홍대입구역"]);
  assert.deepEqual([...ids].sort(), ["gangnam", "hongik-univ"]);
});

test("a different category or an earlier find never matches", () => {
  assert.equal(DeskCore.search(METRO, { ...DEMO_REPORT, category: "wallet" }, DEMO_NOW).matches.some((m) => m.itemId === "m900"), false);
  const later = { ...DEMO_REPORT, lostFrom: "2026-12-13T20:00:00+09:00", lostTo: "2026-12-13T21:00:00+09:00" };
  assert.equal(DeskCore.search(METRO, later, DEMO_NOW).matches.some((m) => m.itemId === "m900"), false);
});

test("bad reports are refused with a reason", () => {
  assert.equal(DeskCore.search(METRO, { ...DEMO_REPORT, category: "car" }).ok, false);
  assert.equal(DeskCore.search(METRO, { ...DEMO_REPORT, lostTo: "2026-12-01T00:00:00+09:00" }).ok, false);
  assert.equal(DeskCore.search(METRO, { ...DEMO_REPORT, lostFrom: "yesterday" }).ok, false);
  assert.ok(CATEGORIES.includes("bag"));
});

test("the owner check accepts a hidden word and refuses a wrong one", async () => {
  const item = METRO.items.find((candidate) => candidate.id === "m900");
  assert.equal(await DeskCore.checkOwnerDetail(METRO, item, "My laptop and a blue tumbler"), true);
  assert.equal(await DeskCore.checkOwnerDetail(METRO, item, "노트북이 들어 있어요"), true);
  assert.equal(await DeskCore.checkOwnerDetail(METRO, item, "노트북, 충전기"), true);
  assert.equal(await DeskCore.checkOwnerDetail(METRO, item, "just some clothes"), false);
});

test("pickup requests follow the desk's days and holding period", () => {
  const ok = { itemId: "m900", visitDate: "2026-12-15" };
  assert.equal(DeskCore.pickupProblem(METRO, ok, DEMO_NOW), null);
  assert.match(DeskCore.pickupProblem(METRO, { ...ok, visitDate: "2026-12-19" }, DEMO_NOW), /closed/);
  assert.match(DeskCore.pickupProblem(METRO, { ...ok, visitDate: "2026-12-31" }, DEMO_NOW), /keeps this item until/);
  assert.match(DeskCore.pickupProblem(METRO, { ...ok, itemId: "zzz" }, DEMO_NOW), /No found item/);
  assert.equal(DeskCore.pickupReference(ok), "LR-M900-1215");
});

test("a backpack of another color is never ranked above the right color", () => {
  const wholeDay = { ...DEMO_REPORT, lostFrom: "2026-12-13T00:00:00+09:00", lostTo: "2026-12-13T23:59:59+09:00" };
  const result = DeskCore.search(METRO, wholeDay, DEMO_NOW);
  assert.equal(result.matches[0].itemId, "m900");
  for (const match of result.matches.filter((m) => m.tier === "likely")) {
    assert.match(match.label, /black/);
  }
});

test("demo dates move to today, real desks stay put", () => {
  const data = {
    generatedFor: "2026-12-14",
    desk: { demo: true },
    items: [{ id: "m900", foundAt: "2026-12-13T19:40:00+09:00" }],
  };
  const jan8 = Date.parse("2027-01-08T10:00:00+09:00");
  const live = DeskCore.liveDates(data, jan8);
  assert.equal(live.items[0].foundAt, "2027-01-07T19:40:00+09:00");
  assert.equal(live.generatedFor, "2027-01-08");
  assert.equal(data.items[0].foundAt, "2026-12-13T19:40:00+09:00");
  assert.equal(DeskCore.liveDates({ ...data, desk: { demo: false } }, jan8).items[0].foundAt, "2026-12-13T19:40:00+09:00");
  assert.equal(DeskCore.liveDates(data, Date.parse("2026-12-14T08:00:00+09:00")), data);
});
