import test from "node:test";
import assert from "node:assert/strict";
import { getSafeRedirectPath, isPublicAssetPath, isPublicPagePath } from "./auth-redirect.ts";

test("safe redirect paths preserve internal destinations", () => {
  assert.equal(getSafeRedirectPath("/journey?level=2"), "/journey?level=2");
});

test("safe redirect paths reject external destinations", () => {
  assert.equal(getSafeRedirectPath("https://example.com"), "/dashboard");
  assert.equal(getSafeRedirectPath("//example.com"), "/dashboard");
  assert.equal(getSafeRedirectPath(null), "/dashboard");
});

test("the homepage stays public while app pages require authentication", () => {
  assert.equal(isPublicPagePath("/"), true);
  assert.equal(isPublicPagePath("/login"), true);
  assert.equal(isPublicPagePath("/dashboard"), false);
});

test("public assets bypass page authentication", () => {
  assert.equal(isPublicAssetPath("/assets/pdf/Starter_Pack.pdf"), true);
  assert.equal(isPublicAssetPath("/assets/logos/xuevia-horizontal-light.svg"), true);
  assert.equal(isPublicAssetPath("/profile"), false);
});
