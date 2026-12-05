import { createBrowserClient } from "@supabase/ssr";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
// null when env vars are missing: the app then runs fully offline with local data + localStorage
export const supabase = url && key ? createBrowserClient(url, key) : null;
