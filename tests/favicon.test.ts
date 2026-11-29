import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  BTNX_FAVICON_PATH,
  FAVICON_TIMING,
  computeFaviconTransform,
} from "../src/utils/faviconController";

const ROOT = path.resolve(process.cwd());

test("BTNX Animated & Adaptive Favicon Suite", async (t) => {
  await t.test("timing constants match 5s cycle with 900ms spin, 350ms out, 450ms in", () => {
    assert.equal(FAVICON_TIMING.rotationMs, 900);
    assert.equal(FAVICON_TIMING.zoomOutMs, 350);
    assert.equal(FAVICON_TIMING.zoomInMs, 450);
    assert.equal(FAVICON_TIMING.activeDurationMs, 1700);
    assert.equal(FAVICON_TIMING.repeatIntervalMs, 5000);
  });

  await t.test("rotation phase completes one full 360-degree turn over 0..900ms", () => {
    const start = computeFaviconTransform(0);
    assert.equal(start.phase, "rotation");
    assert.equal(start.angleRad, 0);
    assert.equal(start.scale, 1);

    const mid = computeFaviconTransform(450);
    assert.equal(mid.phase, "rotation");
    assert.ok(Math.abs(mid.angleRad - Math.PI) < 1e-6);
    assert.equal(mid.scale, 1);

    const almostEnd = computeFaviconTransform(899);
    assert.equal(almostEnd.phase, "rotation");
    assert.ok(almostEnd.angleRad > Math.PI * 1.99 && almostEnd.angleRad <= Math.PI * 2);
  });

  await t.test("zoom-out phase scales smoothly from 1.0 down to 0.70 over 900..1250ms", () => {
    const begin = computeFaviconTransform(900);
    assert.equal(begin.phase, "zoom-out");
    assert.equal(begin.angleRad, 0);
    assert.equal(begin.scale, 1);

    const mid = computeFaviconTransform(1075);
    assert.equal(mid.phase, "zoom-out");
    assert.ok(Math.abs(mid.scale - 0.85) < 1e-6);

    const end = computeFaviconTransform(1249.9);
    assert.ok(end.scale >= 0.69 && end.scale <= 0.71);
  });

  await t.test("zoom-in phase overshoots subtly (1.05..1.10) and settles back to 1.0 by 1700ms", () => {
    const start = computeFaviconTransform(1250);
    assert.equal(start.phase, "zoom-in");
    assert.ok(Math.abs(start.scale - 0.7) < 1e-6);

    const peak = computeFaviconTransform(1250 + 450 * 0.62);
    assert.equal(peak.phase, "zoom-in");
    assert.ok(peak.scale >= 1.05 && peak.scale <= 1.1, `Expected overshoot ~1.07, got ${peak.scale}`);

    const settle = computeFaviconTransform(1699.9);
    assert.ok(Math.abs(settle.scale - 1) < 0.002);
  });

  await t.test("remains completely stationary during 1700..5000ms and repeats every 5 seconds", () => {
    for (const ms of [1700, 2500, 3800, 4999, 6700, 9999]) {
      const rest = computeFaviconTransform(ms);
      assert.equal(rest.phase, "rest");
      assert.equal(rest.angleRad, 0);
      assert.equal(rest.scale, 1);
    }

    const cycle2Mid = computeFaviconTransform(5450);
    assert.equal(cycle2Mid.phase, "rotation");
    assert.ok(Math.abs(cycle2Mid.angleRad - Math.PI) < 1e-6);
  });

  await t.test("adaptive transparent SVG, black/white PNG variants, and HTML refs exist", () => {
    const svgFile = fs.readFileSync(path.join(ROOT, "public", "favicon.svg"), "utf8");
    assert.ok(svgFile.includes(BTNX_FAVICON_PATH));
    assert.ok(svgFile.includes("fill=\"none\""));
    assert.ok(svgFile.includes("@media (prefers-color-scheme: light)"));
    assert.ok(svgFile.includes("@media (prefers-color-scheme: dark)"));
    assert.ok(svgFile.includes("@media (prefers-reduced-motion: no-preference)"));
    assert.ok(svgFile.includes("5s"));

    const expectedAssets = [
      "public/favicon.svg",
      "public/favicon.ico",
      "public/favicon-32x32.png",
      "public/favicon-black-32x32.png",
      "public/favicon-white-32x32.png",
      "public/favicon-192x192.png",
      "public/favicon-512x512.png",
      "public/apple-touch-icon.png",
      "mcp/public/favicon.svg",
      "mcp/public/favicon.ico",
      "mcp/public/favicon-32x32.png",
    ];
    for (const rel of expectedAssets) {
      assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing favicon asset: ${rel}`);
    }

    for (const htmlRel of [
      "index.html",
      "admin/index.html",
      "support/index.html",
      "src/admin/index.html",
      "mcp/public/index.html",
    ]) {
      const html = fs.readFileSync(path.join(ROOT, htmlRel), "utf8");
      assert.ok(
        html.includes("/favicon.svg?v=3"),
        `Expected cache-busted adaptive /favicon.svg?v=3 in ${htmlRel}`
      );
    }
  });
});
