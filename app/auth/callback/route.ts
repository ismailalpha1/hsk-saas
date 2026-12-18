import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { getSafeRedirectPath } from "@/lib/auth-redirect";

export async function GET(request: NextRequest) {
  const providerError = request.nextUrl.searchParams.get("error");
  const code = request.nextUrl.searchParams.get("code");
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (providerError) {
    return redirectToLogin(request, "provider");
  }
  if (!code || !supabaseUrl || !supabaseKey) {
    return redirectToLogin(request, "callback");
  }

  const destination = getSafeRedirectPath(request.nextUrl.searchParams.get("next"));
  const response = NextResponse.redirect(new URL(destination, request.url));
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookies) {
        cookies.forEach(({ name, value }) => request.cookies.set(name, value));
        cookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error("Could not complete the Supabase auth callback.", error);
    return redirectToLogin(request, "exchange");
  }
  return response;
}

function redirectToLogin(request: NextRequest, authError: "provider" | "callback" | "exchange") {
  const loginUrl = request.nextUrl.clone();
  const destination = getSafeRedirectPath(request.nextUrl.searchParams.get("next"));
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("authError", destination === "/reset-password" ? "recovery" : authError);
  loginUrl.searchParams.set("next", destination);
  return NextResponse.redirect(loginUrl);
}
