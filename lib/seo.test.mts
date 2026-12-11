import test from "node:test";
import assert from "node:assert/strict";
import { createPageMetadata, getSiteOrigin, getSiteUrl, serializeJsonLd } from "./seo.ts";

test("canonical URLs use the configured HTTPS origin and omit non-root trailing slashes", () => {
  const original = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "https://www.xuevia.app/";
  try {
    assert.equal(getSiteOrigin(), "https://www.xuevia.app");
    assert.equal(getSiteUrl("/"), "https://www.xuevia.app");
    assert.equal(getSiteUrl("/dialogues/"), "https://www.xuevia.app/dialogues");
    assert.throws(() => getSiteUrl("//elsewhere.example/path"), /local absolute paths/);
  } finally {
    if (original === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = original;
  }
});

test("preview origins use the stable fallback and malformed origins fail explicitly", () => {
  const original = process.env.NEXT_PUBLIC_SITE_URL;
  try {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    assert.equal(getSiteOrigin(), "https://xuevia.vercel.app");
    process.env.NEXT_PUBLIC_SITE_URL = "https://xuevia-git-preview.vercel.app";
    assert.equal(getSiteOrigin(), "https://xuevia.vercel.app");
    process.env.NEXT_PUBLIC_SITE_URL = "http://preview.example";
    assert.throws(() => getSiteOrigin(), /HTTPS origin/);
  } finally {
    if (original === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = original;
  }
});

test("page metadata emits absolute canonical and social image URLs", () => {
  const original = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "https://www.xuevia.app";
  try {
    const metadata = createPageMetadata({
      title: "Practical Chinese Dialogues",
      description: "Practice everyday Chinese.",
      path: "/dialogues",
    });
    assert.equal(metadata.alternates?.canonical, "https://www.xuevia.app/dialogues");
    assert.deepEqual(metadata.openGraph?.images, [{
      url: "https://www.xuevia.app/assets/social/xuevia-og-1200x630.png",
      width: 1200,
      height: 630,
      alt: "Xuevia — Learn Chinese for the moments that matter.",
    }]);
  } finally {
    if (original === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = original;
  }
});

test("JSON-LD serialization escapes markup-breaking characters", () => {
  const serialized = serializeJsonLd({
    name: "</script><script>alert('not executable')</script>",
    note: "line\u2028break",
  });
  assert.equal(serialized.includes("</script>"), false);
  assert.equal(serialized.includes("\\u003c/script\\u003e"), true);
  assert.equal(serialized.includes("\\u2028"), true);
});
