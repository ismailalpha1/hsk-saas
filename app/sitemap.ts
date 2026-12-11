import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo";

const CONTENT_LAST_MODIFIED = new Date("2026-12-07T00:00:00.000Z");

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: getSiteUrl("/"), lastModified: CONTENT_LAST_MODIFIED, changeFrequency: "monthly", priority: 1 },
    { url: getSiteUrl("/dialogues"), lastModified: CONTENT_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.8 },
  ];
}
