import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isStoreOpen } from "./lib/store-hours";

// Membatasi storefront sesuai jam operasional dan melindungi halaman staf.
export async function proxy(request: NextRequest) {
  const isAdminPath = request.nextUrl.pathname.startsWith("/admin");
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  if (!isAdminPath) {
    const { data, error } = await supabase
      .from("settings")
      .select("store_opens_at, store_closes_at, temporarily_closed, saturday_open")
      .eq("id", 1)
      .single();
    if (error) {
      console.error("Gagal memuat jam operasional.", error);
      return NextResponse.json({ error: "Jam operasional sementara tidak dapat diverifikasi." }, { status: 503 });
    }
    if (!isStoreOpen(new Date(), data.store_opens_at, data.store_closes_at, data.temporarily_closed, data.saturday_open)) {
      return NextResponse.rewrite(new URL("/closed", request.url));
    }
    return response;
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user && request.nextUrl.pathname !== "/admin/login") {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }
  return response;
}

export const config = {
  matcher: ["/", "/menu/:path*", "/cart/:path*", "/checkout/:path*", "/order/:path*", "/admin/:path*"],
};
