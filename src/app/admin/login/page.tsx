"use client";
import { useActionState } from "react";
import { signIn, signOut } from "@/app/actions/admin";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

function Notice() {
  if (useSearchParams().get("error") !== "not-staff") return null;
  return (
    <div className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">
      Akun ini belum terdaftar sebagai staf. Tambahkan ke tabel <code>staff</code> (lihat README).
      <button type="button" className="mt-2 block underline" onClick={() => signOut()}>Keluar dari akun ini</button>
    </div>
  );
}

export default function LoginPage() {
  const [state, action, pending] = useActionState(signIn, {});
  return (
    <main className="grid min-h-dvh place-items-center bg-neutral-50 p-4">
      <form action={action} className="card w-full max-w-sm !p-6">
        <h1 className="font-display text-2xl">Kembara Sufi<span className="text-gold">.</span></h1>
        <p className="mb-6 mt-1 text-sm text-neutral-500">Masuk ke dashboard admin / kasir</p>
        <Suspense><Notice /></Suspense>
        <label className="block text-sm font-medium">Email
          <input className="field mt-1" name="email" type="email" required autoComplete="username" />
        </label>
        <label className="mt-3 block text-sm font-medium">Password
          <input className="field mt-1" name="password" type="password" required autoComplete="current-password" />
        </label>
        {state.error && <p role="alert" className="mt-3 text-sm text-red-700">{state.error}</p>}
        <button className="btn-dark mt-6 w-full" disabled={pending}>{pending ? "Masuk…" : "Masuk"}</button>
      </form>
    </main>
  );
}
