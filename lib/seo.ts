import type { Metadata } from "next";

const FALLBACK_SITE_URL = "https://xuevia.vercel.app";
export const SOCIAL_IMAGE_PATH = "/assets/social/xuevia-og-1200x630.png";
let warnedAboutPreviewOrigin = false;

export function getSiteOrigin(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || FALLBACK_SITE_URL;
  let url: URL;

  try {
    url = new URL(configuredUrl);
  } catch {
    throw new Error("NEXT_PUBLIC_SITE_URL must be an absolute HTTPS origin.");
  }

  if (
    url.protocol !== "https:"
    || url.username
    || url.password
    || url.search
    || url.hash
    || url.pathname !== "/"
  ) {
    throw new Error("NEXT_PUBLIC_SITE_URL must be an HTTPS origin without a path or credentials.");
  }

  if (url.hostname.endsWith(".vercel.app") && url.hostname !== "xuevia.vercel.app") {
    if (!warnedAboutPreviewOrigin) {
      console.warn("Ignoring NEXT_PUBLIC_SITE_URL because it points to a Vercel preview; using the stable fallback origin.");
      warnedAboutPreviewOrigin = true;
    }
    return FALLBACK_SITE_URL;
  }

  return url.origin;
}

export function getSiteUrl(path = "/"): string {
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("?") || path.includes("#")) {
    throw new Error("Canonical paths must be local absolute paths without a query or fragment.");
  }

  const origin = getSiteOrigin();
  const url = new URL(path, origin);
  if (url.origin !== origin) {
    throw new Error("Canonical paths must stay on the configured site origin.");
  }

  if (url.pathname !== "/") {
    url.pathname = url.pathname.replace(/\/+$/, "");
  }

  return url.pathname === "/" ? origin : url.toString();
}

export function createPageMetadata({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  const url = getSiteUrl(path);
  const image = getSiteUrl(SOCIAL_IMAGE_PATH);
  const imageAlt = "Xuevia — Learn Chinese for the moments that matter.";

  return {
    title,
    description,
    robots: { index: true, follow: true },
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      url,
      siteName: "Xuevia",
      title,
      description,
      images: [{ url: image, width: 1200, height: 630, alt: imageAlt }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export function serializeJsonLd(value: Record<string, unknown>): string {
  const json = JSON.stringify(value);
  if (json === undefined) {
    throw new TypeError("Structured data must be JSON serializable.");
  }

  const escapes: Record<string, string> = {
    "<": "\\u003c",
    ">": "\\u003e",
    "&": "\\u0026",
    "\u2028": "\\u2028",
    "\u2029": "\\u2029",
  };

  return json.replace(/[<>&\u2028\u2029]/g, character => escapes[character]);
}
