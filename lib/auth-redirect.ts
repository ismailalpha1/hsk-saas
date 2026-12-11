export function getSafeRedirectPath(path: string | null): string {
  if (!path || !path.startsWith("/") || path.startsWith("//")) return "/dashboard";

  try {
    const base = new URL("https://xuevia.invalid");
    const destination = new URL(path, base);
    if (destination.origin !== base.origin) return "/dashboard";
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return "/dashboard";
  }
}

export function isPublicPagePath(pathname: string): boolean {
  return pathname === "/"
    || pathname === "/login"
    || pathname === "/auth/callback"
    || pathname === "/dialogues"
    || pathname === "/unsubscribe"
    || pathname === "/robots.txt"
    || pathname === "/sitemap.xml";
}

export function isPublicAssetPath(pathname: string): boolean {
  return pathname.startsWith("/assets/");
}
