import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Client dengan secret key. HANYA untuk kode server. Melewati RLS. */
export const createAdminClient = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
