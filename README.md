# Kembara Sufi — Website Pemesanan Restoran

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage, Realtime)

> **Status pengujian:** build produksi dan pengecekan TypeScript lolos, seluruh 172 harga di data awal
> sudah dicocokkan dengan daftar menu asli. Aplikasi ini **belum pernah dijalankan terhadap database
> Supabase**. Jalankan [Checklist uji coba](#6-checklist-uji-coba-sebelum-dipakai) sebelum dipakai pelanggan.

## Isi

| Halaman | Alamat | Akses |
|---|---|---|
| Menu pelanggan | `/menu` | Publik sesuai jam di Pengaturan; tutup setiap Sabtu |
| Menu dari QR meja | `/menu?table=TABLE_001` | Publik sesuai jam di Pengaturan; tutup setiap Sabtu |
| Keranjang & checkout | `/cart`, `/checkout` | Publik sesuai jam di Pengaturan; tutup setiap Sabtu |
| Status pesanan | `/order/<token-acak>` | Pemegang link sesuai jam di Pengaturan; tutup setiap Sabtu |
| Dashboard | `/admin` | Admin (verifikasi ulang password) |
| Pesanan realtime | `/admin/orders` | Admin, kasir, driver (hanya delivery untuk driver) |
| Cetak struk | `/admin/receipt/<id>` | Admin, kasir |
| Kelola menu | `/admin/menu` | Admin, kasir |
| Meja & QR Code | `/admin/tables` | Admin, kasir |
| Pengaturan | `/admin/settings` | Admin, kasir; driver (lihat saja) |

## 1. Menghubungkan Supabase

1. Buat project di https://supabase.com (region Eropa biasanya paling dekat ke Kairo).
2. Buka **SQL Editor**, lalu jalankan isi file berikut **satu per satu, berurutan**:
   1. `supabase/migrations/0001_schema.sql` — tabel dan fungsi pemesanan
   2. `supabase/migrations/0002_security.sql` — RLS, hak akses, bucket foto, realtime
   3. `supabase/migrations/0003_seed_menu.sql` — 12 kategori, 105 menu, 172 harga, 2 area delivery
   4. `supabase/migrations/0004_order_history_delete.sql` — izinkan admin menghapus pesanan selesai atau dibatalkan
   5. `supabase/migrations/0005_dashboard_sales_stats.sql` — statistik pesanan dan penjualan per periode serta kategori
   6. `supabase/migrations/0006_dashboard_delivery_breakdown.sql` — rincian dan filter tujuan delivery
   7. `supabase/migrations/0007_delivery_staff_assignments.sql` — pengaturan petugas delivery dan snapshot kontak pada pesanan
   8. `supabase/migrations/0008_dashboard_unlock.sql` — batasi akses statistik dashboard ke server setelah verifikasi password admin
   9. `supabase/migrations/0009_rbac_staff_except_dashboard.sql` — beri akses penuh area operasional kepada staf selain Dashboard
   10. `supabase/migrations/0010_booking_arrival_time.sql` — Pelanggan yang booking harus menetapkan jam kedatangannya
   11. `supabase/migrations/0011_driver_role.sql` — role driver, pembatasan akses, dan izin pesanan delivery
   12. `supabase/migrations/0012_order_completion_audit.sql` — catat akun, role, dan waktu saat pesanan diselesaikan
   13. `supabase/migrations/0013_store_operating_hours.sql` — simpan jam buka dan tutup yang dapat diatur admin
   14. `supabase/migrations/0014_temporary_store_closure.sql` — opsi penutupan sementara saat libur mendadak
   15. `supabase/migrations/0015_delivery_payment_method.sql` — simpan dan wajibkan metode pembayaran untuk delivery
   16. `supabase/migrations/0016_delivery_payment_sales_stats.sql` — rincian penjualan delivery Cash/Transfer

   Jalankan masing-masing **sekali saja**. File ketiga akan bentrok bila diulang.
3. **Authentication → Sign In / Providers**: matikan pendaftaran publik (*Allow new users to sign up*).
4. **Authentication → Users → Add user**: buat akun admin (email + password, centang *Auto Confirm User*).
5. Jadikan akun itu admin, di SQL Editor:

   ```sql
   insert into public.staff (user_id, name, role)
   select id, 'Owner', 'admin' from auth.users where email = 'emailkamu@contoh.com';
   ```

   Untuk kasir, ulangi langkah 4–5 dengan `'cashier'` sebagai role. Kasir dapat mengakses
   semua halaman dan fitur operasional kecuali Dashboard.
   Untuk driver, buat user lalu tambahkan ke `staff` dengan role `'driver'`:

   ```sql
   insert into public.staff (user_id, name, role)
   select id, 'Nama Driver', 'driver' from auth.users where email = 'driver@contoh.com';
   ```

   Driver hanya dapat membuka Pesanan (khusus pesanan delivery, dapat memperbarui status) dan Pengaturan dalam mode lihat saja.
6. **Database → Publications → `supabase_realtime`**: pastikan tabel `orders` tercentang
   (migration sudah mencoba menambahkannya).
7. **Storage**: pastikan bucket `menu-images` ada dan berstatus Public.

## 2. Menjalankan secara lokal

Butuh Node.js 20.9 atau lebih baru.

```bash
npm install
cp .env.example .env.local   # lalu isi nilainya
npm run dev
```

Buka http://localhost:3000 (pelanggan) dan http://localhost:3000/admin (staf).

## 3. Konfigurasi `.env.local`

| Variabel | Ambil dari | Rahasia? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API → Project URL | Tidak |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable key / anon key | Tidak (dijaga RLS) |
| `SUPABASE_SECRET_KEY` | Secret key / service_role key | **Ya.** Hanya di server |

Jangan commit `.env.local`, dan jangan memberi awalan `NEXT_PUBLIC_` pada secret key.

## 4. Deployment (Vercel)

1. Push folder ini ke repository GitHub (private).
2. Di https://vercel.com → **Add New → Project** → pilih repository.
3. Isi ketiga environment variable di atas.
4. Deploy. Variabel `NEXT_PUBLIC_*` ditanam saat build, jadi **redeploy** setiap kali nilainya berubah.
5. Login ke `/admin` → **Meja & QR** → tambah meja → cetak QR.
   QR meja mengarah ke `https://kembara-sufi.vercel.app/menu` beserta kode mejanya.

VPS juga bisa: `npm ci && npm run build && npm start` di belakang reverse proxy HTTPS.

## 5. Printer struk

**Sekarang:** tombol *Print Receipt* membuka struk, pilih 58mm atau 80mm, lalu dicetak lewat
dialog print browser (`window.print()`).

1. Install driver printer thermal di komputer kasir sampai muncul sebagai printer di OS.
2. Di dialog print: pilih printer itu, ukuran kertas sesuai roll, margin *None*,
   matikan *Headers and footers*.

Log pencetakan dicatat saat tombol ditekan. Browser tidak memberi tahu apakah kertas benar-benar keluar.

**Nanti (ESC/POS):** browser tidak bisa langsung memakai printer USB struk begitu saja. Untuk cetak
tanpa dialog, perlu perantara seperti [QZ Tray](https://qz.io) yang terpasang di komputer kasir
(termasuk urusan sertifikat/penandatanganan). Titik integrasinya sudah disiapkan di
`src/lib/printing/index.ts`: buat driver baru dengan interface `ReceiptPrinter`. Driver QZ Tray
sendiri belum dibuat.

## 6. Checklist uji coba sebelum dipakai

- [ ] `/menu` menampilkan menu; filter kategori dan hamburger bekerja
- [ ] Mie Aceh meminta pilihan Goreng/Basah/Kuah; Teh Tarek hanya punya pilihan Dingin
- [ ] Tambah meja di admin, scan QR-nya, muncul "Kamu memesan dari Meja 01"
- [ ] `/menu?table=NGAWUR` menampilkan peringatan QR tidak valid
- [ ] Pesanan dine-in masuk ke `/admin/orders` tanpa refresh
- [ ] Takeaway dan delivery Sabik – Asyir tersimpan dengan total yang benar
- [ ] Delivery mewajibkan Cash atau Transfer sebelum pesanan dapat dikonfirmasi
- [ ] Dashboard Delivery menampilkan penjualan selesai terpisah untuk Cash dan Transfer
- [ ] Delivery Uber: kasir mengisi ongkir, total ikut berubah
- [ ] Status berjalan Pending → Accepted → Preparing → Ready → Completed
- [ ] Ubah harga suatu menu: pesanan lama tetap memakai harga lama
- [ ] Upload foto menu dari admin
- [ ] Login sebagai kasir: halaman Menu, Meja, Pengaturan tidak bisa dibuka
- [ ] Cetak struk 58mm dan 80mm di printer asli

## 7. Struktur proyek

```
supabase/migrations/     SQL: skema, keamanan, data menu
src/app/(shop)/          halaman pelanggan
src/app/admin/           halaman staf + struk
src/app/actions/         server actions (validasi Zod di server)
src/components/customer/ UI pelanggan
src/components/admin/    UI dashboard
src/lib/                 Supabase client, keranjang, format, printing
src/proxy.ts             proteksi /admin
```

## 8. Catatan desain

- **Harga dihitung di database.** Fungsi `create_order` mengambil harga dari tabel; bila total yang
  dilihat pelanggan berbeda, pesanan ditolak.
- **Riwayat aman.** `order_items` menyimpan salinan nama, variasi, dan harga saat transaksi.
- **Pelanggan tidak menulis ke database langsung.** Pesanan masuk lewat server action.
- **Kasir hanya bisa mengubah status**, dan ongkir melalui fungsi `set_delivery_fee`.
- **Harga IDR disimpan sendiri** sesuai daftar menu, tidak dihitung dari kurs. Kurs dipakai untuk
  ongkir Uber dan tombol saran harga.
- **Ice Blended** belum menjadi variasi terpisah karena daftar menu tidak memberi harganya.
  Tambahkan lewat Admin → Menu → Edit → Tambah variasi.
- **Kode meja mudah ditebak** (`TABLE_001`). Server memastikan meja ada dan aktif, tapi tidak bisa
  memastikan pemesan benar-benar duduk di sana. Bila perlu, pakai kode acak saat membuat meja
  (mis. `T01-k8f3x9`).
- **Belum ada rate limiting** pada pemesanan publik. Pertimbangkan sebelum link disebar luas.
