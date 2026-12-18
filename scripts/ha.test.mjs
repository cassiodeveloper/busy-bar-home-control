import { test } from "node:test";
import assert from "node:assert/strict";
import { factSeconds, fetchWithin, requestPending, settingsFrom, templateRequest, linkFrom, linkHelp, linkLines } from "../src/ha.ts";

test("settings need both fields, trimmed, without a trailing slash", () => {
  assert.equal(settingsFrom(undefined), null);
  assert.equal(settingsFrom({ ha_url: "http://1.2.3.4:8123", ha_token: " " }), null);
  assert.deepEqual(settingsFrom({ ha_url: " http://1.2.3.4:8123// ", ha_token: " t " }), {
    url: "http://1.2.3.4:8123",
    token: "t",
  });
});

test("a bare address gets Home Assistant's scheme and port", () => {
  const url = (ha_url) => settingsFrom({ ha_url, ha_token: "t" }).url;
  assert.equal(url("192.168.1.20"), "http://192.168.1.20:8123");
  assert.equal(url("192.168.1.20:8123/"), "http://192.168.1.20:8123");
  assert.equal(url("192.168.1.20:80"), "http://192.168.1.20:80");
  assert.equal(url("http://192.168.1.20"), "http://192.168.1.20");
  assert.equal(url("HTTPS://ha.example.org"), "HTTPS://ha.example.org");
});

test("template request carries the token and the template", () => {
  const { url, init } = templateRequest({ url: "http://h:8123", token: "abc" }, "{{ 1 }}");
  assert.equal(url, "http://h:8123/api/template");
  assert.equal(init.method, "POST");
  assert.equal(init.headers.Authorization, "Bearer abc");
  assert.deepEqual(JSON.parse(init.body), { template: "{{ 1 }}" });
});

test("answers map to what the user must fix", () => {
  assert.deepEqual(linkFrom(401, ""), { kind: "refused" });
  assert.deepEqual(linkFrom(500, ""), { kind: "error", status: 500 });
  assert.deepEqual(linkFrom(200, "12"), { kind: "ok", areas: 12 });
  assert.deepEqual(linkFrom(200, "?"), { kind: "ok", areas: 0 });
});

test("every state has two ASCII lines", () => {
  for (const l of [{ kind: "setup" }, { kind: "unreachable", detail: "" }, { kind: "refused" }, { kind: "error", status: 500 }, { kind: "ok", areas: 3 }]) {
    const lines = linkLines(l);
    assert.equal(lines.length, 2);
    for (const s of lines) assert.match(s, /^[\x20-\x7E]+$/);
  }
});

test("a failed link explains itself on the back and offers a retry", () => {
  assert.deepEqual(linkHelp({ kind: "unreachable", detail: "" }, "http://h:8123").slice(0, 2), ["No answer from Home Assistant at", "http://h:8123"]);
  assert.match(linkHelp({ kind: "refused" }, "").join(" "), /token/);
  assert.match(linkHelp({ kind: "error", status: 500 }, "")[0], /HTTP 500/);
  for (const k of [{ kind: "unreachable", detail: "" }, { kind: "refused" }, { kind: "error", status: 404 }]) assert.match(linkHelp(k, "").at(-1), /^Start: try again/);
});

import { homeFrom, servicesFor } from "../src/ha.ts";

test("names stay as Home Assistant gives them", () => {
  const body = JSON.stringify([[["den", "Den", null]], [["media_player.den", "media", "den", true, 30, null, null, "Den: Smart speaker - Living Nest", false]]]);
  assert.equal(homeFrom(body).devices[0].name, "Den: Smart speaker - Living Nest");
});

test("the template's answer becomes a home", () => {
  const body = JSON.stringify([
    [["office", "Office", 20.5], ["garage", "Garage", null]],
    [
      ["cover.office", "cover", "office", true, 70, null, null, "Office Shutter", "closing"],
      ["light.group", "light", "office", false, 0, null, ["light.a"], "Lamps", false],
      ["light.a", "light", "office", false, 0, null, null, "Office - Desk lamp", false],
      ["climate.office", "climate", "office", true, 21, 19, null, "Radiator", "heating"],
    ],
    [], [], false, null, null, null, true, "Maison",
  ]);
  const h = homeFrom(body);
  assert.deepEqual(h.areas[1], { id: "garage", name: "Garage", temp: undefined });
  assert.equal(h.devices[0].name, "Office Shutter");
  assert.equal(h.devices[0].moving, "closing");
  assert.deepEqual([h.devices[3].heating, h.devices[3].moving, h.devices[0].heating], [true, undefined, undefined], "a thermostat heats, a cover moves");
  assert.deepEqual([h.heating, h.name], [true, "Maison"]);
  assert.deepEqual(h.devices[1].members, ["light.a"]);
  assert.equal(h.devices[2].name, "Office - Desk lamp");
  assert.throws(() => homeFrom("<html>"));
});

test("commands become Home Assistant service calls", () => {
  const ids = ["cover.office"];
  assert.deepEqual(servicesFor({ type: "set", kind: "cover", ids, value: 70 }), [["cover", "set_cover_position", { entity_id: ids, position: 70 }]]);
  assert.deepEqual(servicesFor({ type: "stop", ids }), [["cover", "stop_cover", { entity_id: ids }]]);
  assert.deepEqual(servicesFor({ type: "power", kind: "cover", ids, on: false }), [["cover", "close_cover", { entity_id: ids }]]);
  assert.deepEqual(servicesFor({ type: "set", kind: "light", ids: ["light.a"], value: 0 }), [["light", "turn_off", { entity_id: ["light.a"] }]]);
  assert.deepEqual(servicesFor({ type: "set", kind: "light", ids: ["light.a"], value: 60 }), [["light", "turn_on", { entity_id: ["light.a"], brightness_pct: 60 }]]);
  assert.deepEqual(servicesFor({ type: "set", kind: "media", ids: ["m"], value: 30 }), [["media_player", "volume_set", { entity_id: ["m"], volume_level: 0.3 }]]);
  assert.deepEqual(servicesFor({ type: "scene", ids: ["scene.x"] }), [["scene", "turn_on", { entity_id: ["scene.x"] }]]);
  const sw = ["switch.plug", "input_boolean.mail"];
  assert.deepEqual(servicesFor({ type: "power", kind: "switch", ids: sw, on: true }), [["homeassistant", "turn_on", { entity_id: sw }]]);
});

test("alerts and events are read", () => {
  const body = JSON.stringify([[["office", "Office", null]], [], [["battery", "b.x", "Office - Window Battery", "office", 2]], [["e.d", "Bell", "t1", true]], true]);
  const h = homeFrom(body);
  assert.deepEqual(h.alerts, [{ kind: "battery", id: "b.x", name: "Office - Window Battery", area: "office", since: 120 }], "minutes become seconds");
  assert.deepEqual(h.events, [{ id: "e.d", name: "Bell", at: "t1", doorbell: true }]);
  assert.equal(h.armed, true);
});

test("weather and sun are read, the sun as absolute times", () => {
  const body = JSON.stringify([[], [], [], [], false, ["rainy", 4.5], [true, "16:49", 10, "08:23", 1000]]);
  const h = homeFrom(body, 1000);
  assert.deepEqual(h.weather, { state: "rainy", temp: 4.5 });
  assert.deepEqual(h.sun, { up: true, set: "16:49", setAt: 601000, rise: "08:23", riseAt: 60001000 }, "minutes become absolute times");
  assert.equal(homeFrom(JSON.stringify([[], []])).weather, undefined, "a home without weather or sun still reads");
});

test("time per fact: one of the setting's options, else 15 s", () => {
  assert.equal(factSeconds(undefined), 15);
  assert.equal(factSeconds({ fact_seconds: "30" }), 30);
  assert.equal(factSeconds({ fact_seconds: "5" }), 5);
  assert.equal(factSeconds({ fact_seconds: "7" }), 15);
});

test("a stalled body times out without allowing overlapping requests, then releases the gate", async () => {
  const real = globalThis.fetch;
  let finish;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return { status: 200, text: () => new Promise((resolve) => { finish = resolve; }) }; };
  try {
    await assert.rejects(fetchWithin("http://x", {}, 30), /timeout/);
    assert.equal(requestPending(), true);
    for (let i = 0; i < 10; i++) await assert.rejects(fetchWithin("http://x", {}, 30), /request pending/);
    assert.equal(calls, 1);
    finish("late");
    await new Promise(setImmediate);
    assert.equal(requestPending(), false);
    globalThis.fetch = async () => ({ status: 200, text: async () => "recovered" });
    assert.equal((await fetchWithin("http://x", {}, 30)).body, "recovered");
  } finally {
    globalThis.fetch = real;
  }
});

test("headers arriving after timeout do not allocate an unused body", async () => {
  const real = globalThis.fetch;
  let finish;
  let bodies = 0;
  globalThis.fetch = () => new Promise((resolve) => { finish = resolve; });
  try {
    await assert.rejects(fetchWithin("http://x", {}, 15), /timeout/);
    finish({ status: 200, text: async () => { bodies++; return "large body"; } });
    await new Promise(setImmediate);
    assert.equal(bodies, 0);
    assert.equal(requestPending(), false);
  } finally { globalThis.fetch = real; }
});

test("synchronous fetch errors and late rejections both release the gate", async () => {
  const real = globalThis.fetch;
  let fail;
  try {
    globalThis.fetch = () => { throw new Error("network"); };
    await assert.rejects(fetchWithin("http://x", {}, 1000), /network/);
    assert.equal(requestPending(), false);
    globalThis.fetch = () => new Promise((_, reject) => { fail = reject; });
    await assert.rejects(fetchWithin("http://x", {}, 15), /timeout/);
    fail(new Error("late network error"));
    await new Promise(setImmediate);
    assert.equal(requestPending(), false);
  } finally { globalThis.fetch = real; }
});

test("labelled sensors come as the template's 11th field; an older answer without it reads as none", () => {
  const body = JSON.stringify([[], [], [], [], false, null, null, null, false, null, [["Office CO2", "1240", "ppm", "carbon_dioxide"]]]);
  assert.deepEqual(homeFrom(body).sensors, [{ name: "Office CO2", state: "1240", unit: "ppm", cls: "carbon_dioxide" }]);
  assert.deepEqual(homeFrom(JSON.stringify([[], []])).sensors, []);
});

test("a read gives every field of the home, even empty: the app copies it whole over the previous read", () => {
  // An empty answer (no weather, no sun, no sensors) must still clear what the previous read had.
  const h = homeFrom(JSON.stringify([[], []]));
  for (const k of ["areas", "devices", "alerts", "events", "armed", "weather", "sun", "inside", "heating", "name", "sensors"])
    assert.ok(Object.hasOwn(h, k), k);
  const home = { areas: [], devices: [], sensors: [{ name: "CO2", state: "432", unit: "ppm", cls: "carbon_dioxide" }], inside: 19.5 };
  Object.assign(home, homeFrom(JSON.stringify([[], [], [], [], false, null, null, 20.2, false, null, [["CO2", "633", "ppm", "carbon_dioxide"]]])));
  assert.equal(home.sensors[0].state, "633");
  assert.equal(home.inside, 20.2);
});
