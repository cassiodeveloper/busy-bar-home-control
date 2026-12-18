import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { build } from "vite";

// Run the actual entry point with a fake clock and transport. No bar, token or home is accessed.
const root = fileURLToPath(new URL("../", import.meta.url));
const bundle = await build({
  configFile: false, root, logLevel: "silent",
  plugins: [{
    name: "test-device", enforce: "pre",
    resolveId(id) { if (id === "@busy-app/busy-lib" || id === "@shared/device") return "\0" + id; },
    load(id) {
      if (id === "\0@busy-app/busy-lib") return "export const appsSettingsGet = hooks.settings; export const displayDraw = hooks.draw;";
      if (id === "\0@shared/device") return "export const device = {};";
    },
  }],
  build: { write: false, minify: false, lib: { entry: root + "src/main.ts", formats: ["iife"], name: "TestApp" } },
});
const code = (Array.isArray(bundle) ? bundle[0] : bundle).output.find((x) => x.type === "chunk").code;
const body = JSON.stringify([[["room", "Room", null]], [["light.room", "light", "room", true, 50, null, null, "Lamp", false]]]);
const drain = () => new Promise(setImmediate);

async function app(holdDraw = false) {
  let now = 100000, serial = 0, input;
  let finishDraw;
  const timers = new Map(), requests = [], draws = [], errors = [];
  const schedule = (fn, ms, interval = false) => {
    const id = ++serial;
    timers.set(id, { fn, at: now + ms, ms, interval });
    return id;
  };
  const context = vm.createContext({
    console: { error: (e) => errors.push(e) },
    Date: class extends Date { static now() { return now; } },
    setTimeout: (fn, ms) => schedule(fn, ms), clearTimeout: (id) => timers.delete(id),
    setInterval: (fn, ms) => schedule(fn, ms, true), clearInterval: (id) => timers.delete(id),
    listen: (_, fn) => { assert.equal(input, undefined); input = fn; return () => { input = undefined; }; },
    fetch: (url) => new Promise((resolve, reject) => requests.push({ url, resolve, reject })),
    hooks: {
      settings: async () => ({ values: { ha_url: "http://test.invalid", ha_token: "test-only" } }),
      draw: async (_, frame) => {
        draws.push(frame);
        if (holdDraw && draws.length === 1) await new Promise((resolve) => { finishDraw = resolve; });
      },
    },
  });
  vm.runInContext(code, context);
  await drain();
  const answer = async (index, text = body, status = 200) => {
    requests[index].resolve({ status, text: async () => text });
    await drain();
  };
  await answer(0);
  return {
    requests, draws, errors, timers, answer, finishDraw: () => finishDraw(),
    input: (key) => { input({ key, action: "short", delta: 1 }); },
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        const [id, t] = next;
        now = t.at;
        if (t.interval) t.at += t.ms; else timers.delete(id);
        t.fn();
        await drain();
      }
      now = end;
      await drain();
    },
  };
}

test("Back cancels the clock and pending back frame; late reads do not redraw", async () => {
  const a = await app();
  await a.advance(6000);
  assert.equal(a.requests.length, 2);
  a.input("encoder"); // schedules a back frame
  a.input("back");
  await a.advance(0);
  assert.equal(a.timers.size, 1, "only the outstanding fetch deadline remains");
  const count = a.draws.length;
  await a.answer(1, body.replace("50", "60"));
  await a.advance(10000);
  assert.equal(a.draws.length, count);
  assert.equal(a.requests.length, 2);
  assert.equal(a.timers.size, 0);
  assert.deepEqual(a.errors, []);
});

test("a display draw completing after exit cannot flush a queued frame", async () => {
  const a = await app(true);
  a.input("encoder"); a.input("back");
  await a.advance(0);
  const count = a.draws.length;
  a.finishDraw(); await drain();
  assert.equal(a.draws.length, count);
  assert.equal(a.timers.size, 0);
});

test("a command completing after Back cannot schedule another read", async () => {
  const a = await app();
  a.input("encoder"); a.input("ok"); a.input("start");
  await drain();
  assert.match(a.requests[1].url, /api\/services\/light\/turn_off/);
  a.input("back"); a.input("back");
  await a.advance(0);
  const count = a.draws.length;
  await a.answer(1, "[]");
  await a.advance(10000);
  assert.equal(a.requests.length, 2);
  assert.equal(a.draws.length, count);
  assert.equal(a.timers.size, 0);
});

test("one transient failure stays quiet; repeated failures back off and show OFFLINE", async () => {
  const a = await app();
  await a.advance(6000);
  a.requests[1].reject(new Error("network")); await drain();
  assert.equal(JSON.stringify(a.draws).includes('OFFLINE'), false);
  await a.advance(6000);
  a.requests[2].reject(new Error("network")); await drain();
  assert.equal(JSON.stringify(a.draws).includes('OFFLINE'), true);
  await a.advance(6000);
  assert.equal(a.requests.length, 3, "retry is delayed after repeated failures");
  await a.advance(6000);
  assert.equal(a.requests.length, 4);
  await a.answer(3);
  await a.advance(6000);
  assert.equal(a.requests.length, 5, "an unchanged successful read resets backoff");
});

test("malformed identical answers are retried as data errors rather than cached as success", async () => {
  const a = await app();
  await a.advance(6000);
  await a.answer(1, "not JSON");
  assert.equal(JSON.stringify(a.draws).includes('DATA ERROR'), true);
  assert.equal(JSON.stringify(a.draws).includes('OFFLINE'), false);
  await a.advance(6000);
  const count = a.draws.length;
  await a.answer(2, "not JSON");
  assert.ok(a.draws.length > count, "the same malformed body fails again");
  assert.equal(JSON.stringify(a.draws.slice(count)).includes('DATA ERROR'), true);
});

test("invalid JSON shape and authentication failures have specific feedback", async () => {
  const a = await app();
  await a.advance(6000);
  await a.answer(1, "{}");
  assert.equal(JSON.stringify(a.draws).includes('DATA ERROR'), true);
  await a.advance(6000);
  await a.answer(2, "", 401);
  assert.equal(JSON.stringify(a.draws).includes('REFUSED'), true);
  assert.equal(JSON.stringify(a.draws).includes('OFFLINE'), false);
});

test("a timed-out transport stays bounded until it actually settles", async () => {
  const a = await app();
  await a.advance(126000);
  assert.equal(a.requests.length, 2, "no new fetch while the timed-out one is alive");
  await a.answer(1);
  await a.advance(6000);
  assert.equal(a.requests.length, 3, "polling resumes after the transport settles");
});

test("rapid commands do not overlap an outstanding Home Assistant request", async () => {
  const a = await app();
  a.input("encoder"); a.input("ok"); a.input("start");
  a.input("start"); a.input("start");
  await drain();
  assert.equal(a.requests.length, 2);
  assert.equal(JSON.stringify(a.draws).includes('WAIT'), true);
});
