# 📝 Catatan Riwayat Revisi & Pengerjaan (Changelog)

Dokumen ini mencatat setiap perubahan, perbaikan bug, penyesuaian logika bisnis, dan instruksi revisi (baik dari evaluasi mandiri maupun masukan dosen pembimbing/stakeholder).

---

### [2026-12-05] - Manajemen Multi-Foto Laptop, Auto-Crop & Cropper 4:3 Interaktif, serta Halaman Detail Katalog Publik (`/katalog/{slug}`)
- **Kategori**: Modul Inventaris Katalog Laptop, Landing Page Publik, Responsivitas Mobile/Desktop & Booking Web/WA
- **Perubahan yang Dilakukan**:
  1. **Skema & Backend Multi-Foto (`2026_05_01_000001_create_product_images_table.php`, `ProductImage.php`, `Product.php`, `ProductController.php`, `TrashController.php`)**:
     - Menambahkan tabel `product_images` (`image_path`, `caption`, `sort_order`, `is_primary`) lengkap dengan *backfill* otomatis untuk foto lama di `products.image_path`.
     - Menambahkan `Product::syncPrimaryImage()` agar kolom legacy `products.image_path` selalu sinkron dengan foto Cover sehingga Kasir POS, Trade-In, dan Booking Online tetap kompatibel 100%.
     - Mendukung upload multi-foto (maks 8 foto per unit), edit caption angle, ubah urutan, ganti cover, crop ulang foto lama, serta pembersihan file fisik otomatis pada update & *forceDelete* di `/sampah`.
  2. **Auto-Crop 4:3 WebP & Cropper Interaktif Admin (`utils/image-crop.ts`, `image-crop-modal.tsx`, `product-gallery-manager.tsx`, `product-form.tsx`, `product-table.tsx`, `inventory/products/list.tsx`)**:
     - Otomatis melakukan *center-crop* rasio standar `4:3` dan kompresi **WebP (`1200×900px`)** di browser saat multi-upload agar seluruh kartu katalog seragam dan ringan.
     - Menambahkan **`ImageCropModal`** berbasis HTML5 Canvas + Pointer Events (ramah geser jari di HP maupun mouse di desktop) dengan fitur pan/geser, slider zoom (`100%–300%`), rotasi `90°`, dan garis bantu *rule-of-thirds*.
     - Menambahkan **`ProductGalleryManager`** di `ProductForm` (pilih cover ★, atur urutan `←/→`, preset label angle seperti *Tampak Depan*, *Keyboard*, *Layar*, *Port Samping*, *Detail Minus*) serta meng-upgrade modal *Lihat Detail Unit* di `ProductTable` menjadi galeri multi-foto + link langsung ke halaman publik.
  3. **Halaman Detail Laptop Responsif & Pemesanan Dual-Channel Web/WA (`LandingController.php`, `routes/web.php`, `product-card.tsx`, `product-gallery-carousel.tsx`, `pages/catalog-detail.tsx`, `types/landing.ts`, `types/product.ts`)**:
     - Menyeragamkan `ProductCard` di `/` dan `/katalog` ke rasio `aspect-[4/3]` dengan badge jumlah foto, garansi, tombol **Detail Unit** (`/katalog/{slug}`), dan **Booking**.
     - Membangun halaman detail **`/katalog/{slug}`** responsif (Desktop 2 kolom sticky `7:5`, Mobile 1 kolom + **Sticky Bottom Action Bar** dekat jempol) dilengkapi **`ProductGalleryCarousel`** (`embla-carousel-react`) yang mendukung touch-swipe, thumbnail strip, dan **Fullscreen Lightbox** (`object-contain`), tombol **Bagikan Unit**, spesifikasi terstruktur, catatan kondisi/minus, unit rekomendasi lainnya, serta 2 jalur pemesanan berdampingan: **Booking via Web** (kunci unit 24 jam) dan **Pesan / Tanya via WhatsApp** (pre-filled pesan + link unit).
  4. **Perbaikan Layout Publik Detail Katalog, Dropdown `per_page` Global & Real-Time Reverb Pesanan Daring (`app.tsx`, `pagination.tsx`, `OnlineBookingBroadcast.php`, `OnlineBookingNotification.php`, `notification-popover.tsx`, `sales/online-booking/list.tsx`)**:
     - Mengecualikan halaman `catalog-detail` dari default `AppLayout` di `resources/js/app.tsx` agar sidebar admin tidak tampil pada halaman detail katalog publik.
     - Memperbaiki komponen global `Pagination` (`pagination.tsx`) agar membaca `per_page` secara reaktif dari `usePage().url` & `filters.per_page` (tidak lagi tertahan di label `10 Baris` akibat React Compiler memoization).
     - Memasang notifikasi database + broadcast real-time Laravel Reverb (`OnlineBookingBroadcast` `.booking.crud` di `admin.notifications`) saat booking online baru masuk atau diperbarui, sehingga lonceng + toast admin/kasir langsung muncul dan halaman `/sales/online`, Kasir POS (`/sales/pos`), Katalog Produk (`/inventory/products`), serta Dashboard (`/dashboard`, debounce 2 detik) otomatis tersinkronisasi secara real-time (tetap aman bila server Reverb sedang offline).
  5. **Suara Notifikasi Web Real-Time ala WA/IG (`utils/notification-sound.ts`, `notification-popover.tsx`, `global-chat-widget.tsx`)**:
     - Membangun engine audio ringan berbasis **Web Audio API** (tanpa file MP3 eksternal, 0 KB, *auto-unlock* pada klik/ketik pertama sesuai *Autoplay Policy* browser, dengan cooldown anti-tumpuk 450ms) dan 3 profil chime lembut: `message` (chat WA masuk & info servis), `booking` (chime 3-nada untuk booking laptop baru), dan `alert` (chat darurat/pembatalan).
     - Menambahkan tombol toggle **Suara Aktif / Senyap (`Volume2` / `VolumeX`)** di header popover Lonceng Notifikasi yang tersimpan di `localStorage` dan memutar bunyi pratinjau saat diaktifkan.
  6. **Tampilan Full-Canvas Bersih Halaman Kasir POS (`sales/pos/list.tsx`, `pos-cart.tsx`)**:
     - Menghapus blok judul/deskripsi dan 2 kotak header atas (`Omzet Hari Ini` & `Riwayat`) sehingga halaman `/sales/pos` tampil penuh langsung 2 panel kerja (`PosCatalog` + `PosCart`), sementara akses **Riwayat Hari Ini** tetap tersedia ringkas via 1 ikon `History` di header panel `Pesanan Aktif`.
  7. **Penyelarasan Penuh Pengaturan Toko (`StoreSetting`) di Admin, Login, Favicon, Landing, Struk POS & PDF (`HandleInertiaRequests.php`, `StoreSettingController.php`, `StoreSetting.php`, `routes/web.php`, `app.blade.php`, `app-logo.tsx`, `app-logo-icon.tsx`, `auth-card-layout.tsx`, `settings/layout.tsx`, `settings/store.tsx`, `navbar.tsx`, `footer.tsx`, `floating-chatbot.tsx`, `PosController.php`, `receipt-modal.tsx`, `service_receipt.blade.php`, `cashflow_report.blade.php`, `profit_loss_report.blade.php`)**:
     - Membagikan `storeBranding` (`name`, `logo_path`, `address`, `phone`, `whatsapp_url`) via cache di `HandleInertiaRequests` & `app.blade.php` sehingga penggantian logo dan nama toko di `/settings/store` otomatis memperbarui **Sidebar Admin**, **Halaman Login**, **Favicon Tab Browser**, **Landing Page** (`Navbar`, `Footer` tagline, `FloatingChatbot`), **Struk POS**, serta **Kop Nota Servis 80mm & Laporan Keuangan PDF** (via `StoreSetting::logoBase64()` aman untuk DomPDF).
     - Memindahkan rute `GET/POST settings/store` ke grup RBAC khusus `role:administrator` dan menyembunyikan tab *Pengaturan Toko* di `SettingsLayout` untuk non-admin.
     - Menambahkan validasi file upload (`logo` & `new_slider_images.*`), fitur **Hapus Logo**, pembersihan file fisik slider lama yang dihapus, live preview logo & slider baru, **pemilih ikon visual** untuk Layanan & Keunggulan, serta perbaikan warna Dark Mode (`bg-muted/30`).
     - Merapikan responsivitas section **Kunjungi Kami & Google Maps** (`location-section.tsx`): proporsi 12-kolom (`5:7` di desktop, 1 kolom ringkas di mobile), rasio peta adaptif (`aspect-[4/3]` di HP, `16/10` di tablet, penuh tinggi kartu di desktop) tanpa efek `grayscale` agar jalan/landmark langsung jelas di HP, serta tambahan tombol **Petunjuk Arah** ke Google Maps.
  8. **Perbaikan Bug UI Landing Page, Katalog Utama, Katalog Lengkap, Detail Katalog & Lightbox (`product-gallery-carousel.tsx`, `navbar.tsx`, `booking-modal.tsx`, `testimonial-section.tsx`, `catalog.tsx`, `catalog-detail.tsx`, `welcome.tsx`, `product-card.tsx`, `features-section.tsx`, `services-section.tsx`, `LandingController.php`)**:
     - **Fix Lightbox Perbesar Gambar**: Memindahkan render Lightbox fullscreen ke `document.body` via `createPortal` (`z-[200]`, `h-dvh w-screen`) sehingga tidak lagi tertutup Navbar (`z-50`) atau terpotong container sticky; menambahkan klik backdrop untuk tutup, swipe jari di mobile, thumbnail strip bawah, serta reset `selectedIndex` saat pindah unit (`key={product.id}`).
     - **Fix Menu Mobile Navbar & Modal Portal**: Menambahkan tombol hamburger + menu dropdown mobile di `Navbar` (sebelumnya navigasi hilang total di HP), serta memindahkan `BookingModal` dan modal Testimoni ke `createPortal(..., document.body)` dengan class `dark`.
     - **Fix Katalog Lengkap (`/katalog`)**: Memperbaiki bug tinggi dropdown *"Semua Merk"* (`!h-12` sejajar input search & tombol Cari), menambahkan tombol `Cari` & `Clear (X)`, filter tab status (`Semua Unit` / `Tersedia` / `Di-Booking` / `Terjual`), warna dark eksplisit pada `SelectContent`, dan label pagination bahasa Indonesia.
     - **Fix Detail Katalog & Konsistensi Landing**: Mengganti `overflow-x-hidden` ke `overflow-x-clip` agar `lg:sticky` bekerja mulus di desktop, memperbaiki padding atas `pt-28 sm:pt-32` agar tidak mepet Navbar, menyelaraskan warna badge status (`Tersedia` emerald, `Di-Booking` amber, `Terjual` zinc) antara Katalog Utama, Katalog Lengkap, dan Detail Katalog, merge field-by-field `store` fallback di `welcome.tsx`, serta menyeragamkan spacing responsif section (`py-16 sm:py-24 lg:py-28`).
  9. **Penataan Ulang Dashboard Utama Admin (`DashboardController.php`, `dashboard.tsx`, `quick-actions.tsx`, `ai-business-insight-widget.tsx`)**:
     - Memindahkan **Pintasan Aksi Cepat** ke baris atas (5 tombol kompak sadar RBAC: *Antrean Servis*, *Kanban Teknisi*, *Kasir POS*, *Arus Kas*, *Pesanan Daring*) sehingga langsung terjangkau tanpa harus scroll ke bawah.
     - Menyeragamkan 4 Kartu KPI ke gaya standar seluruh aplikasi (klikable langsung ke modul masing-masing, tanpa kartu gradient mencolok sendiri) dan mempertahankan grafik `FinanceTrendChart` tetap utuh.
     - Menambahkan panel **Perlu Perhatian Hari Ini** (Booking Online Baru, Servis Siap Diambil, Servis Menginap > 3 Hari, Sparepart Menipis/Habis, dan badge Ulasan Baru) sejajar dengan `ServiceStatusChart`, serta menyelaraskan kartu **AI Business Insight** ke tema semantik Light/Dark dengan tombol muat ulang.
  10. **Dokumentasi README v1.0 & 4 Suite Automated Feature Tests Pest v4 (`README.md`, `PROGRESS_TRACKER.md`, `tests/Feature/ServiceOrderFlowTest.php`, `PosAndWarrantyFlowTest.php`, `OnlineBookingAndCatalogMediaTest.php`, `RbacAndStoreSettingsTest.php`)**:
      - Memperbarui `README.md` utama agar mencerminkan seluruh fitur Web v1.0, arsitektur Hybrid AI + Reverb, dan panduan instalasi/pengujian.
      - Menulis 4 suite Feature Test Pest v4 (`RefreshDatabase` SQLite `:memory:`) yang menguji alur servis & kas cash-basis (Fast-Track, DP, overpayment auto-refund, proteksi sparepart batal), POS & garansi/refund, booking online publik & multi-foto `product_images`, serta keamanan RBAC lintas role & Pengaturan Toko.
  11. **Audit & Penyempurnaan WhatsApp Mini (`ChatController.php`, `global-chat-widget.tsx`) + Perataan Preset Grafik Dashboard (`finance-trend-chart.tsx`)**:
      - **Fix Bug `unread_count` Backend (`ChatController.php`)**: Memperbaiki logika `unread_count` yang sebelumnya tidak pernah berkurang (menghitung pesan inbound setelah pesan outbound terakhir, dan mengubah status `pending` → `human` saat admin membalas), menormalisasi pencarian nomor HP (`08`/`+62`/`62`), serta menautkan nama resmi CRM `Customer` & nomor/status nota servis terakhir pada tiap kontak.
      - **Upgrade UI/UX WhatsApp Mini (`global-chat-widget.tsx`)**: Menambahkan pencarian kontak cepat, badge jumlah unread di tombol FAB, nama pelanggan + tombol pintas **Nota** di header chat, jam kirim + label **Bot** pada bubble pesan, error toast + pemulihan teks saat WA Gateway gagal kirim, mode panel bawah responsif di layar HP, *drag threshold* 5px agar klik tidak gagal, dan perbaikan warna Dark Mode + standar font minimal `text-xs`.
      - **Fix Posisi Preset Grafik Dashboard (`finance-trend-chart.tsx`)**: Menambahkan `items-stretch` & `w-full` agar grup tombol *Ringkasan / Keuangan / Operasional / Semua* rata kanan rapi.
  12. **Upgrade Menyeluruh AI Pelanggan (5 Database Tools Anti-Halusinasi) + AI Bantu Balas WA + AI Copilot Admin ala Meta AI (`CustomerService.php`, `CheckServiceStatus.php`, `SearchServiceHistory.php`, `SearchProductCatalog.php`, `SearchSparePartCatalog.php`, `CheckBookingAndWarranty.php`, `IntentHandler.php`, `AdminAssistant.php`, `GetFinanceSummary.php`, `GetServiceQueueSummary.php`, `GetInventoryAndBookingSummary.php`, `AiCopilotController.php`, `admin-ai-copilot-drawer.tsx`, `header-actions.tsx`, `global-chat-widget.tsx`, `AiToolsAndCopilotTest.php`)**:
      - **AI Pelanggan Anti-Ngarang (5 Tools)**: Memperbaiki bug Enum `WarrantyStatus` di `CheckServiceStatus` (kini menampilkan `final_cost`, DP, sisa bayar, catatan teknisi), memfilter `final_cost > 0` di `SearchServiceHistory` agar tidak melaporkan `Rp 0`, menambahkan 3 tool database baru (`SearchProductCatalog` hanya unit `ready` + link `/katalog/{slug}`, `SearchSparePartCatalog` tanpa HPP, dan `CheckBookingAndWarranty` untuk `BKG-...` & `GAR-...`), serta menyinkronkan identitas toko prompt langsung dari `StoreSetting`.
      - **AI Bantu Balas di WhatsApp Mini (`POST /api/ai/draft-wa-reply`)**: Menambahkan tombol `✨` pada kotak ketik `GlobalChatWidget` untuk menyusun draf balasan natural berbasis riwayat chat + nota/booking/katalog DB (*Human-in-the-loop*, admin dapat edit sebelum kirim).
      - **AI Copilot Chat Admin (`POST /api/ai/admin-chat` — `AdminAiCopilotDrawer`)**: Drawer chat asisten kerja di header panel admin berbasis Read-Only Analytics Tools (`GetFinanceSummary`, `GetServiceQueueSummary`, `GetInventoryAndBookingSummary`) dengan penegakan RBAC ketat (`teknisi` tidak mendapat tool keuangan & non-admin tidak melihat HPP), plus perbaikan `businessInsight` (`returned`, non-inden, `?refresh=1`) dan 6 automated test baru (`AiToolsAndCopilotTest`).
      - **Hotfix `GetServiceQueueSummary` & PDF Nota Servis (`GetServiceQueueSummary.php`, `ServiceOrderService.php`, `service_receipt.blade.php`)**: Melengkapi class `App\Ai\Tools\Admin\GetServiceQueueSummary` yang sempat tertimpa sehingga AI Copilot Admin sempat melempar `Class not found`, serta memperbaiki error `Undefined variable $order` saat `ServiceOrderService::buildReceiptPdf()` mengirim variabel `serviceOrder` ke template `pdf.service_receipt`.
      - **Tool Analitik Operasional & Tren Bisnis (`GetOperationalAnalytics.php`, `AdminAssistant.php`)**: Menambahkan tool read-only berbasis database untuk menjawab pertanyaan tren strategis pemilik/admin: hari & jam paling ramai servis (`busiest_days`), merk & keluhan terbanyak + SLA/rasio batal (`top_issues`), peringkat kinerja teknisi sadar RBAC (`technician_performance`), serta item POS/sparepart terlaris & pelanggan loyal (`top_sales`).
  13. **Audit & Perbaikan Total Alur WhatsApp vs Non-WA Penerimaan & Progres Servis (`service-form-modal.tsx`, `ServiceOrderCreated.php`, `GenerateReceiptPdf.php`, `SendFinalReceiptPdf.php`, `ServiceOrderService.php`, `ServiceOrderController.php`, `WaGateway.php`, `WhatsappWebhookController.php`, `ServiceOrderFlowTest.php`)**:
      - **Fix Race Condition `send_wa` di `ServiceFormModal`**: Tombol *Simpan & Kirim WA* sebelumnya memakai `type="submit"` + `onClick={() => setData('send_wa', true)}` sehingga React state belum sempat ter-update saat `onSubmit` berjalan (`send_wa` selalu terkirim `false`). Diperbaiki dengan fungsi `submitOrder(shouldSendWa: boolean)` yang menyuntikkan `send_wa` secara sinkron via `transform()`.
      - **Fix URL PDF di Queue Worker & Fallback Pesan Teks**: Meneruskan `$appBaseUrl` asli dari request HTTP (`request()->getSchemeAndHttpHost()`) ke `ServiceOrderCreated` & `SendFinalReceiptPdf` agar Baileys tidak gagal mengunduh PDF karena `APP_URL=http://localhost` tanpa port; `GenerateReceiptPdf` kini memakai `ServiceOrderService::buildReceiptPdf()`, dan baik `GenerateReceiptPdf` maupun `SendFinalReceiptPdf` otomatis melakukan fallback ke `WaGateway::sendMessage` bila kirim dokumen PDF gagal.
      - **Integritas Transaksi, Logging & Webhook**: Memindahkan dispatch job/broadcast `updateOrder()` ke setelah `DB::transaction()` commit, menambahkan log detail HTTP error di `WaGateway::sendDocument`/`sendMessage`, menyinkronkan nama toko dinamis & merapikan format `sendOffer`/`sendStatusUpdate` (rincian DP & sisa bayar), memperbaiki toast `ServiceOrderController::store()`, serta mencegah `Duplicate entry wa_message_id` di `WhatsappWebhookController`.
      - **Fix Pilih Pelanggan Lama di `ServiceFormModal` (`service-form-modal.tsx`, `StoreServiceOrderRequest.php`, `ServiceOrderController::searchCustomer`)**: Memperbaiki error validasi misterius saat memilih pelanggan lama + opsi *"Daftarkan Perangkat Baru"* (sebelumnya mengirim string `'new_device'` yang ditolak aturan `exists:devices,id` tanpa menampilkan pesan error field-nya), merapikan urutan input (*No. WhatsApp* dulu sebelum *Nama Lengkap*), menambahkan tombol **Ganti pelanggan**, menampilkan daftar pesan error validasi spesifik di Alert merah, serta menormalisasi pencarian nomor HP (`08`↔`62`) pada `/api/search-customer`.
      - **Konteks Multi-Unit WA AI & Draft Balas (`IntentHandler.php`, `AiCopilotController.php`, `AiToolsAndCopilotTest.php`)**: Memperbaiki skenario pelanggan yang memiliki lebih dari 1 unit servis aktif (sebelumnya AI hanya menerima 1 nota terakhir sehingga mengklaim unit lain tidak ada di sistem). Kini `IntentHandler::buildCustomerContext()` menyuntikkan seluruh unit aktif/belum diambil (termasuk total biaya gabungan & jumlah unit yang belum diestimasi), 3 riwayat terakhir + garansi, dan booking online aktif, menyertakan referensi nomor nota & unit pada balasan otomatis `setuju`/`batal`, serta memperluas proteksi Human Handoff pembatalan lintas unit.
      - **Trailing-Edge Message Debouncing & Burst Aggregation (`config/services.php`, `WhatsappWebhookController.php`, `ProcessInboundWaMessage.php`, `ChatbotPipeline.php`, `IntentHandler.php`)**: Menambahkan jeda debounce 5 detik (`WA_DEBOUNCE_SECONDS`, default `5`) pada pesan WA masuk untuk menggabungkan chat pelanggan yang terpotong-potong (*burst messaging*) menjadi 1 konteks teks utuh di memori sebelum masuk `ChatbotPipeline` & `IntentHandler` (tanpa mengubah tampilan bubble asli di DB/WhatsApp Mini, dan bubble sebelumnya ditandai `merged_into_burst`).
      - **Standarisasi Tanda Tangan Pesan WhatsApp (`WaGateway.php`, `IntentHandler.php`, `CustomerService.php`, `ProcessInboundWaMessage.php`, `AiCopilotController.php`)**: Menyeragamkan identitas pengirim di akhir pesan WA menjadi `_— Sistem Otomatis_` (notifikasi resmi/nota/update status), `_— Asisten AI_` (balasan AI generatif), dan `_— Admin (Inisial)_` (balasan staf via Web), dilengkapi `WaGateway::stripSignature()` untuk membersihkan tanda tangan baru maupun legacy dari riwayat percakapan LLM.
  14. **Audit & Perbaikan Alur Ganti Password (`/settings/security` — `security.tsx`, `SecurityController.php`, `PasswordUpdateRequest.php`, `AppServiceProvider.php`, `confirm-password.tsx`, `PegawaiController.php`)**:
      - Mengubah form Update Password di `settings/security.tsx` dari Wayfinder `<Form>` (`POST ?_method=PUT`) menjadi controlled `useForm` dengan direct `PUT /settings/password`, tombol `type="submit"` + spinner loading, indikator berhasil inline, dan hanya mereset field yang bermasalah (tidak menghapus semua kolom saat salah ketik).
      - Menyegarkan `auth.password_confirmed_at` di `SecurityController::update()` agar redirect kembali ke `/settings/security` tidak terpental ke `/user/confirm-password` (yang sebelumnya menelan toast/error validasi).
      - Menambahkan pesan validasi berbahasa Indonesia pada `PasswordUpdateRequest`, menyeragamkan aturan `Password::defaults()` menjadi minimal 8 karakter di semua environment (menghapus syarat 12 karakter + simbol + pengecekan eksternal HaveIBeenPwned di production yang rawan gagal offline), memperbaiki halaman `confirm-password.tsx` (bahasa Indonesia + tombol kembali aman tanpa redirect loop), serta mengoreksi pesan panduan di `PegawaiController::resetPassword()`.
- **Dampak**: Manajemen foto stok laptop jauh lebih cepat dan seragam untuk admin (bisa langsung foto dari HP), sementara calon pembeli mendapatkan pengalaman cek multi-angle layaknya e-commerce modern yang responsif di HP maupun desktop dengan pilihan pesan via Web atau WhatsApp.

---

### [2026-12-05] - Audit & Perbaikan Menyeluruh Kasir POS (`/sales/pos`): Event Flash Struk, Rekomputasi Harga DB, CSS Cetak Termal 80mm & Garansi Laptop POS
- **Kategori**: Modul Penjualan & Kasir (POS), Integritas Transaksi, Garansi POS & UX
- **Perubahan yang Dilakukan**:
  1. **Perbaikan Kritis Struk & Reset Keranjang (`sales/pos/list.tsx`)**:
     - Mengganti listener `usePage().props.flash?.invoice_data` (yang selalu `undefined` di Inertia v2/v3) dengan `router.on('flash', ...)` agar struk otomatis terbuka, keranjang langsung kosong, dan katalog stok langsung me-refresh pasca checkout.
  2. **Keamanan & Integritas Backend (`PosController.php`, `PosTransaction.php`, `WarrantyController.php`)**:
     - Menghitung ulang 100% harga item, subtotal, total, dan validasi `discount <= total` + `paid_amount >= final` langsung dari harga database (`lockForUpdate()`) serta mencegah duplikasi `product_id` dalam 1 transaksi.
     - Menambahkan `withTrashed()` pada relasi `customer`, `items.product`, dan `items.sparePart` di Riwayat POS Hari Ini agar cetak ulang struk tidak kehilangan nama barang.
     - Menerbitkan **Kartu Garansi otomatis (`GAR-YYYYMMDD-XXX`)** untuk unit laptop yang memiliki `warranty_days > 0` saat terjual di POS (tercetak di struk & terintegrasi penuh di `/garansi` untuk pelacakan, klaim, dan refund).
  3. **Tata Ulang UI Kasir Standar Industri & CSS Cetak Termal 80mm (`payment-modal.tsx`, `pos-catalog.tsx`, `pos-cart.tsx`, `sales/pos/list.tsx`, `receipt-modal.tsx`, `app.css`)**:
     - Memisahkan alur pembayaran ke **`PaymentModal`** khusus (pola Moka/Square/Majoo) dengan pilihan `Tunai/Transfer/QRIS`, **tombol pecahan uang pintar** dinamis sesuai total belanja, kotak kembalian/kurang besar, dan `Enter` langsung selesaikan & cetak struk — sehingga panel keranjang kanan (`PosCart`) kini lega dan tidak pernah terpotong di layar laptop 13–14 inci.
     - Merapikan toolbar katalog menjadi 1 baris (Cari/Barcode `F1` + Filter Kategori + Toggle tampilan **Grid / Daftar**), menambahkan pill **Omzet Hari Ini** di header POS, thumbnail foto laptop, kode `SKU`, dan badge jumlah item di keranjang (`Nx`).
     - Menambahkan aturan `@media print` untuk `.print-content` & `.print-hide` di `resources/css/app.css` agar `window.print()` hanya mencetak struk 80mm bersih tanpa sidebar/latar web.
  4. **Penataan Kepadatan Kartu Halaman Servis & Kanban Full-View (`/services`, `/kanban` — `service-status-tabs.tsx`, `services/list.tsx`, `services/kanban.tsx`, `ServiceOrderController.php`)**:
     - Mengubah 5 kartu tab status besar menjadi **1 baris Tab Pill tipis** yang mencakup seluruh fase (`Semua`, `Antrean Baru`, `Konfirmasi`, `Disetujui`, `Dikerjakan`, `Selesai`, `Diambil`, `Batal`) sehingga tidak lagi bertumpuk/duplikat dengan 4 Kartu KPI di atasnya, sekaligus menambahkan indikator *active ring* pada Kartu KPI saat difilter.
     - Menyederhanakan halaman `/kanban` menjadi tampilan bersih *full-canvas* Kanban tanpa header deskripsi, kolom search, maupun filter agar area papan kolom tampil maksimal.
     - Merapikan tabel **Data Sparepart** (`sparepart-table.tsx`) dan **Katalog Produk** (`product-table.tsx`): menghapus efek blur & toggle mata pada kolom Harga Modal/HPP (langsung tampil jelas khusus Admin) serta mengganti dropdown `⋯` 1-item menjadi 3 tombol ikon aksi langsung (`Edit`, `Stock Opname`/`Detail`, `Hapus`).
- **Dampak**: Kasir POS kini 100% andal untuk transaksi harian (struk muncul & tercetak bersih 80mm, harga anti-manipulasi, dan penjualan laptop otomatis menerbitkan garansi resmi), serta halaman antrean servis jauh lebih lega dan rapi.

---

### [2026-12-05] - Fitur Refund Garansi Penuh/Parsial (Skenario Langsung di `/garansi` & Tiket `KLAIM GARANSI` Batal di `/services`)
- **Kategori**: Modul Garansi, Layanan Servis, Akuntansi Cash-Basis & SOP
- **Perubahan yang Dilakukan**:
  1. **Skenario A — Refund Langsung dari Modul Garansi (`POST /garansi/{warranty}/refund` — `WarrantyController.php`, `routes/web.php`, `warranty-table.tsx`, `warranty-action-modal.tsx`, `types/warranty.ts`)**:
     - Menambahkan kalkulasi otomatis `refundable_amount` dari total pembayaran nota servis asal (`DP + Pelunasan − Refund sebelumnya`).
     - Menambahkan aksi **`Refund Garansi`** (khusus `administrator|pegawai`) di menu `⋯` tabel `/garansi` lengkap dengan preset **`Full 100%`** / **`50%`**, pilihan metode keluar (`Tunai`/`Transfer`/`QRIS`), dan alasan wajib.
     - Secara atomik mencatat Kas Keluar `TransactionCategory::REFUND` pada tanggal refund dan otomatis menutup permanen kartu garansi (`VOID`) agar tidak dapat diklaim ulang.
  2. **Skenario B — Refund dari Tiket `KLAIM GARANSI` yang Dibatalkan (`ServiceOrderService.php`, `UpdateServiceOrderRequest.php`, `ServiceOrderController.php`, `service-process-modal.tsx`)**:
     - Menambahkan helper `extractWarrantyFromComplaint()` & `getRefundableAmountForWarranty()` sehingga tiket klaim garansi (Rp 0) otomatis mewarisi plafon refund dari nota servis asalnya saat masuk `CANCELLED` → `RETURNED`.
     - Menambahkan kotak cepat **`Tanpa Refund (Rp 0)`** vs **`Refund Full (Rp ...)`** di `ServiceProcessModal` tampilan `CANCELLED` untuk tiket klaim garansi; saat `RETURNED` dengan refund > 0, kartu garansi asal otomatis di-`VOID` (dan otomatis dipulihkan kembali jika transaksi `RETURNED` di-rollback).
  3. **Dokumentasi SOP (`docs/SOP_ALUR_SERVIS.md`, `docs/PROGRESS_TRACKER.md`)**:
     - Menambahkan prosedur resmi Refund Garansi ke Tahap 6 SOP Alur Servis dan memperbarui status `WRN-05`.
- **Dampak**: Toko kini dapat menangani unit kambuh yang diputuskan refund penuh/sebagian dengan 1 klik — laci kasir & Laporan Laba Rugi langsung sinkron tanpa merusak pembukuan nota lama, serta garansi terkunci otomatis.

---

### [2026-12-05] - Perbaikan 6 Bug Alur Bisnis Servis, Penyatuan `ServiceOrderService` & Penyusunan SOP Resmi (`docs/SOP_ALUR_SERVIS.md`)
- **Kategori**: Modul Layanan Servis, Akuntansi Cash-Basis, Integritas Stok Sparepart & SOP Operasional
- **Perubahan yang Dilakukan**:
  1. **Perbaikan Bug Finansial & Akuntansi Cash-Basis (`ServiceOrderService.php`)**:
     - **Proteksi Metode Bayar DP**: memperbaiki bug dimana metode bayar pelunasan menimpa `payment_method` transaksi DP hari pertama (menjaga akurasi Cek Laci Tunai vs Rekening Bank).
     - **Cash-Basis pada Pembatalan**: transaksi `REFUND` dan `CHECKING_FEE` kini hanya dibukukan saat unit benar-benar diserahkan kembali (`RETURNED`), bukan saat masih `CANCELLED` (unit masih di toko).
     - **Auto-Refund Kelebihan Bayar DP saat `TAKEN`**: jika `down_payment > final_cost`, sistem otomatis mencatat selisihnya sebagai Kas Keluar `TransactionCategory::REFUND` agar laci kasir klop dengan Buku Kas.
     - **Koreksi Durasi Garansi pada Nota `TAKEN`**: Admin kini dapat mengubah masa garansi dari halaman Detail Servis (`/services/{id}`).
  2. **Integritas Stok Sparepart & Validasi Bisnis (`StoreServiceOrderRequest.php`, `UpdateServiceOrderRequest.php`, `ServiceOrderService.php`)**:
     - Memperbaiki *false-positive* warning "Stok Minus" pada `attachSparepart()` (hanya memicu warning jika stok aktual `< 0`, bukan saat stok pas `0`).
     - **Proteksi Fisik Sparepart saat Batal**: memblokir transisi ke `RETURNED` jika masih ada sparepart terpasang di nota (wajib cabut fisik & klik Copot di modal `CANCELLED`), serta otomatis memulihkan stok sparepart terpasang saat nota dihapus (`deleteOrder`).
     - Menambahkan validasi backend `down_payment <= estimated_cost`, wajib DP jika unit inden dibawa pulang, dan `refund_amount <= down_payment`.
  3. **Penyatuan *Single Source of Truth* (`ServiceOrderController.php`)**:
     - Menyatukan `store()`, `update()`, `destroy()`, `attachSparepart()`, dan `detachSparepart()` di `ServiceOrderController` agar memanggil `ServiceOrderService` (menghapus ~450 baris duplikasi kode antara Web & Mobile API), serta memperbaiki hotfix enum `REFUND` & `FINAL_SERVICE` di `show()`.
  4. **Pembaruan UI, Aturan Tombol & Dokumen SOP (`service-table.tsx`, `service-form-modal.tsx`, `service-process-modal.tsx`, `detail.tsx`, `docs/SOP_ALUR_SERVIS.md`)**:
     - **Fix Sisa Pembayaran pada Status `Sudah Diambil` (`taken`)**: `ServiceOrderController::index()` kini mengirim `remaining = 0` & `is_paid = true` untuk status `taken`, dan `service-table.tsx` menampilkan badge hijau **`LUNAS`** (serta **`Selesai Batal`** untuk `returned` dan baris `Refund DP` bila ada), menghapus tampilan palsu *"Sisa: Rp ..."*.
     - **Hierarki Tombol Utama = Simpan Biasa (Non-WA) & Rule of 2 + `⋯`**: pada `ServiceFormModal` dan seluruh tahapan `ServiceProcessModal`, tombol Primary selalu aksi simpan/proses biasa (`Simpan`, `Lanjut Konfirmasi`, `Mulai Kerjakan`, `Selesai`, `Serahkan (Lunas)`, `Kembalikan Unit`), sedangkan kirim WA diposisikan sebagai tombol sekunder (`outline`). Dropdown `⋯` hanya dipakai saat aksi ≥ 3 (pada mode *Fast-Track* dan status `taken`/`returned` yang hanya punya 2 aksi, tombol ditampilkan langsung tanpa `⋯`).
     - Menambahkan panel peringatan & tombol **Copot** sparepart langsung pada tampilan `CANCELLED` di `ServiceProcessModal` (menonaktifkan tombol `Kembalikan` hingga sparepart dicopot), metode bayar untuk pengembalian kelebihan DP, serta menyusun dokumen resmi **`docs/SOP_ALUR_SERVIS.md`**.
- **Dampak**: Alur bisnis servis kini bebas selisih laci kasir, bebas kebocoran stok sparepart pada servis batal, tersinkronisasi 100% antara Web dan Mobile API, serta memiliki pedoman SOP operasional tertulis.

---

### [2026-12-04] - Alur *Fast-Track* Servis Aman (*Two-Step Financial Gate*), Penunjukan Teknisi & Standarisasi Form Servis
- **Kategori**: Modul Layanan Servis, Kanban, Integritas Operasional & Standarisasi UI/UX
- **Perubahan yang Dilakukan**:
  1. **State Machine *Fast-Track* + *Two-Step Financial Gate* (`UpdateServiceOrderRequest.php`, `ServiceOrderController.php`, `ServiceOrderService.php`)**:
     - Mengizinkan staf (`pegawai`/`teknisi`) melakukan **Forward Fast-Track** di Zona Operasional (`waiting_checking` / `waiting_approval` / `approved` → langsung ke `in_progress` atau `completed`), sambil tetap memproteksi Zona Gerbang Keuangan (`taken` wajib melewati `completed`) agar pelunasan kas, potongan stok sparepart, dan penerbitan garansi tetap aman.
     - Menambahkan field **`technician_id`** pada validasi & proses update agar Admin/Pegawai depan dapat menunjuk teknisi pengerja yang sebenarnya (tidak lagi salah menimpa `technician_id` dengan akun Admin), auto-fallback `final_cost` dari `estimated_cost` saat masuk `completed`, serta sinkronisasi otomatis `is_unit_left_at_store = true` saat loncat ke `completed`.
  2. **Mode *Fast-Track Selesai* & *Smart Drag-to-Complete* (`service-process-modal.tsx`, `kanban-board.tsx`, `services/kanban.tsx`, `services/list.tsx`)**:
     - Menambahkan pintasan **"Langsung Selesai"** (dan *"Setuju & Mulai Kerjakan"* di `waiting_approval`) pada `ServiceProcessModal` sehingga admin cukup 1 kali buka modal untuk memverifikasi **Teknisi Pengerja**, **Sparepart Terpakai**, **Biaya Akhir**, dan **Catatan Tindakan** lalu klik `Selesai & WA` / `Selesai (Tanpa WA)`.
     - Mengaktifkan **Smart Drag-to-Complete** di Kanban (`/kanban`): men-drag kartu dari kolom awal langsung ke `Selesai (Siap Diambil)` kini otomatis membuka modal dalam mode *Fast-Track Selesai*.
  3. **Standarisasi Penuh 3 Form Servis & Perbaikan Halaman Detail Servis (`service-process-modal.tsx`, `service-form-modal.tsx`, `service-detail-form.tsx`, `services/detail.tsx`, `ServiceOrderController::show`)**:
     - Menghapus kartu gelap keras `bg-slate-900 text-slate-100` pada tampilan `completed`/`cancelled` di `ServiceProcessModal`, menggantinya dengan kartu semantik `bg-muted/40 border text-foreground` yang konsisten di Light & Dark Mode.
     - Menghilangkan seluruh font mikroskopis (`text-[9px]`, `text-[10px]`, `text-[11px]`) menjadi minimal `text-xs` (label/badge) dan `text-sm` + tinggi `h-9` (input), menambahkan dropdown **Teknisi Pengerja** di `ServiceDetailForm`, serta menghapus duplikasi fungsi format Rupiah di `ServiceFormModal`.
     - **Perbaikan Halaman Detail Servis (`/services/{id}`)**: memperbaiki link Cetak Nota PDF yang sebelumnya 404 (mengarah ke `/services/{id}/print-receipt` dinamis 80mm), memperbaiki kalkulasi Ringkasan Keuangan pada status `taken` (*Sudah Lunas*) & `cancelled`/`returned` (*Biaya Cek & Refund DP*), memuat & menampilkan panel **Sparepart Terpasang** (dengan aksi pasang/copot langsung), **Riwayat Transaksi Kas**, **Kartu Garansi**, **Jejak Petugas** (`Diterima`, `Teknisi`, `Diserahkan`), header `<Heading />` + tombol Kembali, serta normalisasi nomor WhatsApp & tombol **Live Chat WA**.
- **Dampak**: Admin tidak lagi perlu klik buka-tutup modal 3–4 kali saat teknisi lupa update progres di bengkel, pelaporan kinerja teknisi & stok sparepart tetap 100% akurat, dan seluruh form servis kini selaras dengan `STANDAR_UI_UX.md`.

---

### [2026-12-04] - Penyempurnaan Menyeluruh Modul Transaksi & Penjualan (`/sales/pos`, `/sales/trade-in`, `/sales/online`) + Booking Online Katalog Publik (`/katalog`)
- **Kategori**: Modul Penjualan & Kasir (POS), Trade-In, Pesanan Daring (`POS-05`), Booking Publik (`POS-06`) & RBAC
- **Perubahan yang Dilakukan**:
  1. **Kasir POS (`/sales/pos` — `PosController.php`, `types/pos.ts`, `pos-cart.tsx`, `receipt-modal.tsx`, `sales/pos/list.tsx`)**:
     - Menambahkan pilihan metode pembayaran **`Tunai` / `Transfer` / `QRIS`** di keranjang (otomatis mengisi uang bayar pas untuk `Transfer`/`QRIS`), pencatatan nama item asli dari database pada struk (tidak lagi tertulis `"Item"`), dan pemilihan opsional **Pelanggan (CRM)** yang tertaut ke riwayat transaksi.
     - Memperbaiki struk belanja agar dinamis mengikuti `StoreSetting` (nama toko, alamat, no. HP), menampilkan nama kasir, pelanggan, waktu transaksi, serta metode pembayaran.
     - Menambahkan refresh katalog otomatis (`refreshKey`) pasca checkout, memblokir penambahan sparepart non-inden bersaldo habis/minus, memperbaiki stale closure shortcut keyboard **`F2`**, serta menambahkan **Modal Riwayat POS Hari Ini** dengan tombol cetak ulang struk.
  2. **Pembelian Bekas / Trade-In (`/sales/trade-in` — `TradeInController.php`, `trade-in-table.tsx`, `sales/trade-in/list.tsx`, `routes/web.php`)**:
     - Memproteksi seluruh rute `sales/*` dalam grup RBAC `role:administrator|pegawai`.
     - Memperbaiki kebocoran pencarian `orWhere` & menormalisasi pencarian nomor HP (`08`↔`62`), menambahkan **3 Kartu KPI**, filter metode bayar & rentang tanggal, badge metode bayar, dan **Modal Detail Transaksi**.
     - Menambahkan fitur **"Masukkan ke Katalog Laptop"** (`POST /sales/trade-in/{purchaseOrder}/promote`) agar unit bekas yang baru dibeli dapat langsung dipublikasikan ke `products` (`status = ready`) dengan HPP dan foto otomatis terisi.
  3. **Pesanan Daring Admin (`POS-05` — `OnlineBookingController.php`, `online-booking-table.tsx`, `sales/online-booking/list.tsx`)**:
     - Menuntaskan alur aksi manajemen booking (`PATCH /sales/online/{onlineBooking}/status`): **Konfirmasi** (memperpanjang masa tahan unit 24 jam), **Selesaikan & Bayar** (modal pilih metode bayar & diskon → otomatis buat/tautkan `Customer`, `PosTransaction`, `PosTransactionItem`, catat kas masuk `POS_RETAIL`, dan ubah status laptop menjadi `sold`), serta **Batalkan** via `AlertDialog` yang otomatis mengembalikan status laptop ke `ready`.
     - Menambahkan **4 Kartu KPI klik-filter**, perbaikan badge status enum (`pending`/`confirmed`/`success`/`cancelled`), indikator kedaluwarsa, pencarian HP ternormalisasi, dan pintasan Chat WA langsung ke pemesan.
  4. **Formulir Booking Online Katalog Publik (`POS-06` — `LandingController::bookProduct`, `booking-modal.tsx`, `product-card.tsx`, `product-list.tsx`, `catalog.tsx`, `welcome.tsx`)**:
     - Menambahkan endpoint publik `POST /katalog/book` (`throttle:10,1`) dengan `Product::lockForUpdate()` yang memvalidasi status `ready`, menerbitkan nomor `BKG-YYYYMMDD-XXX`, menahan unit selama 24 jam (`status = booked`), dan menormalisasi nomor WhatsApp pelanggan.
     - Membangun **`BookingModal`** pada `/katalog` dan beranda (`/`) dengan gaya kaca gelap selaras `TestimonialSection` (`AnimatePresence` + `backdrop-blur-2xl`), preview unit, info hold 24 jam, tampilan **Booking Berhasil** beserta tombol salin kode booking & tombol **Konfirmasi via WhatsApp Toko** (pre-filled pesan otomatis), label status bahasa Indonesia (`Tersedia`, `Di-Booking`, `Terjual`), serta mengaktifkan `useFlashToast()` pada halaman publik.
  5. **Penyelarasan UI/UX Standar Global (`sales/pos/list.tsx`, `pos-catalog.tsx`, `pos-cart.tsx`, `trade-in-table.tsx`, `online-booking-table.tsx`, `trade-in-form-modal.tsx`)**:
     - Menyelaraskan Kasir POS (`/sales/pos`) ke layout standar `p-4 md:p-6` dengan `<Heading />`, tombol header `Riwayat Hari Ini`, dua panel kartu `rounded-xl border bg-card` proporsional (memperbaiki overflow lebar 65% + 37%), mengganti warna biru keras `bg-blue-600` & header gelap `bg-slate-900` dengan token tema semantik (`primary`, `muted`, `card`) agar konsisten di Light & Dark Mode.
     - Menambahkan kolom **`No`** standar pada `TradeInTable` dan `OnlineBookingTable`, serta menyelaraskan token warna header/footer `TradeInFormModal`.
- **Dampak**: Seluruh modul web operasional (Servis, Kanban, Garansi, POS, Trade-In, Booking Online Publik & Admin, Inventaris, Keuangan, CRM, Pegawai, WA Gateway, Testimoni, Log AI, dan Arsip Data) kini 100% terintegrasi dari hulu ke hilir.

---

### [2026-12-04] - Penyempurnaan Modul Layanan Servis (`/services`), Kanban (`/kanban`), Garansi (`/garansi`) & Dukungan Backdate Tanggal Servis
- **Kategori**: Modul Layanan Servis, Papan Teknisi (Kanban), Garansi & Operasional Bengkel
- **Perubahan yang Dilakukan**:
  1. **Input & Koreksi Tanggal Masuk Servis / Backdate (`StoreServiceOrderRequest`, `UpdateServiceOrderRequest`, `ServiceOrderController`, `service-form-modal.tsx`, `service-detail-form.tsx`)**:
     - Menambahkan input **`service_date` (`datetime-local`)** tanpa migrasi database baru (memanfaatkan `service_orders.created_at` dan `transactions.transaction_date`).
     - Saat registrasi servisan lama (*backdate*), No. Nota otomatis mengikuti tanggal tersebut (`SRV-YYYYMMDD-XXX`) dan tanggal transaksi DP di buku kas ikut disinkronkan.
     - Pada form Edit Lengkap Servis (`/services/{id}`), Admin/Pegawai dapat mengoreksi tanggal masuk servis sekaligus menyinkronkan tanggal transaksi DP terkait.
  2. **Perbaikan Kritis Modul Garansi (`WarrantyController.php`, `garansi/list.tsx`, `warranty-table.tsx`, `types/warranty.ts`)**:
     - Memperbaiki bug perbandingan enum `$w->status === 'active'` yang sebelumnya menyebabkan garansi kedaluwarsa tetap tampil `Aktif`.
     - Memperbaiki filter **`Sudah Diklaim` (`claim_count > 0`)**, membungkus query pencarian dalam closure agar tidak membocorkan filter status, menormalisasi pencarian nomor HP (`08`↔`62`), serta memblokir klaim pada garansi `void` atau `expired` di backend.
     - Menambahkan **4 Kartu KPI Garansi** (*Aktif*, *Akan Habis ≤ 7 Hari*, *Pernah Diklaim*, *Kedaluwarsa/Hangus*), indikator **Sisa Hari Garansi**, format nomor WA `+62`, dan tampilan alasan *Void*.
  3. **Upgrade Daftar Antrean Servis (`ServiceOrderController::index`, `services/list.tsx`, `service-filters.tsx`, `service-status-tabs.tsx`, `service-table.tsx`)**:
     - Menambahkan **4 Kartu KPI Operasional** (*Unit di Toko*, *Sedang Dikerjakan*, *Siap Diambil*, *Menginap > 3 Hari*), angka counter di setiap tab status, serta filter **Periode (`Hari Ini`/`Minggu Ini`/`Bulan Ini`/`Menginap > 3 Hari`)**, **Tipe Perangkat**, dan **Teknisi**.
     - Menampilkan nama **Teknisi** penanggung jawab, badge **SLA Aging** (`≥ 3 hari` kuning, `≥ 7 hari` merah) untuk unit aktif, format nomor `+62`, dan memperbaiki deteksi badge `Klaim Garansi`.
  4. **Perbaikan & Peningkatan Kanban Board (`ServiceOrderController::kanban`, `services/kanban.tsx`, `kanban-board.tsx`, `kanban-card.tsx`)**:
     - Menyertakan `pivot_id` pada `spare_parts` serta `refund_amount` & `financials` agar copot sparepart dari modal Kanban berjalan mulus.
     - Menambahkan sinkronisasi `useEffect` pada `selectedService` di `KanbanBoard` sehingga modal otomatis menampilkan sparepart yang baru dipasang/dicopot.
     - Menambahkan **Pencarian Cepat** & **Filter Teknisi** di header Kanban, badge teknisi, indikator aging (`Xh`), dan memperbaiki deteksi badge `Klaim Garansi`.
- **Dampak**: Seluruh alur servis, papan teknisi, dan manajemen garansi kini akurat 100%, mendukung input mundur untuk servisan lama yang lupa dicatat, dan membantu tim memprioritaskan unit yang menginap lama di bengkel.

---

### [2026-12-04] - Audit & Penyempurnaan Menyeluruh Modul Stok & Inventaris (`/inventory/*`) + Integritas Stok Servis & POS
- **Kategori**: Modul Inventaris & Gudang (Produk, Sparepart, Pengadaan), Integritas POS/Servis & RBAC
- **Perubahan yang Dilakukan**:
  1. **Perbaikan Bug Kritis Lintas Modul (POS, Servis & API Pencarian)**:
     - **`ProductApiController::search()`**: Membungkus kondisi pencarian `name`/`brand`/`slug` dalam closure `where(fn ($q) => ...)` agar laptop berstatus `sold` atau `booked` tidak lagi bocor muncul di pencarian Kasir POS.
     - **`SparePartApiController::search()`**: Menyertakan `sku` dan `purchase_price` (khusus Admin) sehingga form Pengadaan Barang otomatis mengisi Harga Beli dengan benar (sebelumnya selalu `0`).
     - **`PosController::store()`**: Menambahkan `lockForUpdate()` & validasi stok sparepart (kecuali barang inden) serta verifikasi status laptop wajib `ready` sebelum checkout untuk mencegah *double-sell* dan stok minus di kasir retail.
     - **RBAC Route (`routes/web.php`, `app-sidebar.tsx`)**: Semua staf dapat melihat Katalog & Sparepart, `administrator|pegawai` dapat tambah/edit serta menginput **Pengadaan Barang** (tercatat nama petugas penginputnya), sedangkan Hapus, Stock Opname, dan Nilai Aset/HPP katalog diproteksi khusus `administrator`.
  2. **Data Sparepart & Stock Opname (`SparePartController.php`, `spareparts/list.tsx`, `sparepart-table.tsx`, `sparepart-opname-modal.tsx`, `sparepart-form.tsx`)**:
     - Memperbaiki tampilan stok minus dari servis (`Minus (-X)` badge merah tegas, tidak lagi dilabeli `Habis (0)`), menambahkan filter `Menipis (1–5)` & `Stok Minus (< 0)`, serta deteksi bentrok SKU di Arsip Data.
     - Menambahkan fitur **Penyesuaian Stok (*Stock Opname*)** (`PATCH /inventory/spareparts/{sparepart}/adjust-stock`) khusus Admin dengan 3 mode (`Atur Jadi`, `Tambah +`, `Kurangi -`), preview stok langsung, quick-reason tags, dan jejak audit log.
     - Menambahkan **4 Kartu KPI** (*Total Jenis SKU*, *Stok Menipis*, *Habis & Minus*, *Nilai Aset Stok HPP* khusus Admin), jejak pemakaian (`X Servis`, `Y POS`), serta proteksi HPP pada backend & UI untuk non-admin.
  3. **Katalog Produk Laptop (`ProductController.php`, `products/list.tsx`, `product-table.tsx`, `product-form.tsx`)**:
     - Memperbaiki bug penghapusan file gambar saat *Soft Delete* (foto kini dipertahankan agar tetap utuh saat dipulihkan dari `/sampah`, dan baru dihapus pada *Force Delete*).
     - Menambahkan pencarian berdasarkan spesifikasi (`processor`, `ram`, `storage`, `vga`), input `VGA / GPU`, **4 Kartu KPI**, kolom **Estimasi Margin** (khusus Admin), serta **Modal Preview Detail & Foto Unit**.
  4. **Pengadaan Barang (`ProcurementController.php`, `procurement/list.tsx`, `procurement-table.tsx`, `procurement-form.tsx`)**:
     - Menambahkan **3 Kartu KPI** (*Transaksi Pengadaan*, *Belanja Bulan Ini*, *Total Nominal Terfilter*), filter pencarian/metode bayar/rentang tanggal, badge metode bayar (`Tunai`/`Transfer`/`QRIS`), format input Rupiah bertitik, dan **Modal Detail Pengadaan** menggantikan `alert()` browser.
- **Dampak**: Koneksi antara gudang, servis, kasir POS, dan arus kas kini sinkron, aman dari *double-sell* dan stok minus tak terdeteksi, serta menyediakan Stock Opname praktis bagi pemilik toko.

---

### [2026-12-04] - Penyempurnaan Modul Testimoni (`/testimonials`), Log Sistem (`/logs`) & Arsip Data (`/sampah`)
- **Kategori**: Panel Admin, Moderasi Ulasan, Analitik AI Skripsi & Recycle Bin (`TSH-04`)
- **Perubahan yang Dilakukan**:
  1. **Manajemen Testimoni (`app/Http/Controllers/Admin/TestimonialController.php`, `resources/js/pages/admin/testimonials/index.tsx`)**:
     - Mengubah `Testimonial::latest()->get()` menjadi paginasi standar (`10/25/50/100/Semua`) lengkap dengan komponen global `<Pagination />`.
     - Menambahkan **4 Kartu KPI Moderasi** (*Total Ulasan*, *Menunggu Moderasi*, *Disetujui*, *Rating Rata-Rata*), filter pencarian, status (`pending`/`approved`/`rejected`), rating (`1–5`), tanggal ulasan bahasa Indonesia, dan opsi kembalikan ke antrean menunggu.
  2. **Log Sistem & Analitik AI (`app/Http/Controllers/Settings/LogController.php`, `routes/web.php`, `logs/list.tsx`, `logs-table.tsx`, `types/settings.ts`)**:
     - Menambahkan filter khusus **`resolver`** (`nlp_model`, `llm_model`, `human`, `system`, `pending`), **rentang tanggal (`date_from`–`date_to`)**, serta pencarian nomor HP ternormalisasi (`08`↔`62`). Klik irisan pie chart *"Resolusi Beban Kerja"* kini memfilter `resolver` secara presisi tanpa membajak kolom search.
     - Menambahkan endpoint **`GET /logs/export`** (CSV UTF-8 BOM lengkap dengan Skor SVM, Token LLM Prompt/Completion, FSM State, dan No. Nota) untuk kebutuhan pengolahan data evaluasi skripsi.
     - Memperbaiki dark mode (`text-foreground`), menaikkan font mikro `text-[11px]` menjadi `text-xs`, memformat nomor HP `+62`, menautkan nomor nota servis terkait, serta menambahkan **Modal Detail Log** untuk membaca pesan panjang secara utuh.
  3. **Arsip Data / Tempat Sampah (`app/Http/Controllers/Admin/TrashController.php`, `sampah/list.tsx`, `sampah-filters.tsx`, `sampah-table.tsx`, `types/sampah.ts`)**:
     - Menuntaskan **`TSH-04`**: menambahkan dukungan penuh *Soft Deletes*, *Restore* (dengan cek keunikan `slug`/`sku`/`email`/`phone`), dan *Force Delete* (termasuk pembersihan file foto produk) untuk **Produk Laptop** dan **Sparepart**.
     - Menambahkan proteksi `try/catch (QueryException)` pada `forceDelete()` agar data yang masih terkait relasi Foreign Key (nota servis/transaksi) menampilkan toast informatif alih-alih crash HTTP `500`.
     - Menambahkan **5 Kartu Ringkasan Arsip** yang dapat diklik untuk memfilter langsung per kategori, normalisasi pencarian HP, serta format waktu hapus bahasa Indonesia.
- **Dampak**: Seluruh modul panel Administrator kini konsisten dengan standar UI/UX global, aman terhadap kesalahan relasi database, dan siap pakai untuk operasional harian maupun bahan evaluasi skripsi.

---

### [2026-12-04] - Perbaikan & Peningkatan Halaman Integrasi WhatsApp (`/config/wa`): Deteksi Offline, Uji Kirim Pesan & KPI Aktivitas WA
- **Kategori**: Komunikasi, WhatsApp Gateway (Baileys) & Diagnostik Sistem
- **Perubahan yang Dilakukan**:
  1. **Backend Diagnostik & Uji Kirim (`app/Http/Controllers/Communication/ConfigWaController.php`, `routes/web.php`)**:
     - Membedakan status **`serverOnline`** (*Online / Offline*) secara eksplisit dari **`isConnected`** agar admin langsung tahu saat Node.js Baileys mati atau `WA_GATEWAY_URL` belum diset.
     - Menggunakan akses null-coalescing aman terhadap respons JSON Baileys, membersihkan suffix JID (`:xx@s.whatsapp.net`) & menormalisasi nomor HP.
     - Menambahkan feedback `Inertia::flash('toast')` yang jelas pada aksi `logout()` (sukses / error HTTP / timeout).
     - Menambahkan endpoint `POST /config/wa/test-message` (`sendTestMessage`) untuk menguji pengiriman pesan keluar melalui `WaGateway::sendMessage()` serta metrik harian `waMetrics` dari `ChatLog`.
  2. **Frontend Adaptif & Informatif (`types/wa.ts`, `config-wa.tsx`, `wa-status-card.tsx`, `wa-qr-card.tsx`, `wa-test-card.tsx`)**:
     - Mengubah polling menjadi **adaptif** (`4 detik` saat menunggu QR, `20 detik` saat sudah terhubung, dan `keepAlive: false` agar tidak membebani server saat tab di-background) + tombol Refresh dengan indikator spin dan flash toast listener.
     - Memperjelas 3 kondisi visual di `WaStatusCard` & `WaQrCard`: **Terhubung**, **Menunggu Scan QR**, dan **Server Offline** (tidak lagi terjebak pesan *"Menyiapkan Barcode..."* saat server mati), disertai panel diagnostik (`Endpoint URL`, `Token Gateway`, `Cek Terakhir`).
     - Menambahkan **4 Kartu KPI Aktivitas WA** (*Pesan Masuk Hari Ini*, *Pesan Keluar Hari Ini*, *Respon Otomatis Hari Ini*, *Total Riwayat Log*) serta kartu **Uji Kirim Pesan WhatsApp**.
- **Dampak**: Admin dapat mendiagnosis masalah koneksi Baileys dalam hitungan detik, memverifikasi pengiriman pesan keluar langsung dari web, serta memantau volume lalu lintas pesan WA harian secara real-time tanpa membebani server dengan polling agresif.

---

### [2026-12-04] - Penyempurnaan Modul Manajemen Pegawai (`/pegawai`): Proteksi Akun Sendiri, Cabut Token Sanctum, KPI & Aktivitas Kerja
- **Kategori**: Modul Staf & Hak Akses (RBAC), Keamanan Akun & Standarisasi UI/UX
- **Perubahan yang Dilakukan**:
  1. **Keamanan & Proteksi Backend (`app/Http/Controllers/Admin/PegawaiController.php`, `app/Models/User.php`)**:
     - Memblokir Administrator menurunkan role akunnya sendiri (`update`) maupun me-reset password akun sendiri ke `'password'` (`resetPassword`).
     - Memanggil `$pegawai->tokens()->delete()` saat akun dinonaktifkan, dihapus, atau di-reset password agar sesi mobile/Sanctum langsung terputus.
     - Menormalisasi pencarian & penyimpanan `phone_number` (`08...` ↔ `628...`), membatasi validasi role ketat ke `['administrator', 'teknisi', 'pegawai']`, mendeteksi bentrok email/no HP dengan akun di Arsip Data (*Soft Deleted*), mengisi `email_verified_at = now()`, serta menambahkan opsi input `password` awal opsional saat registrasi.
     - Menambahkan relasi `handledServiceOrders`, `createdServiceOrders`, dan `posTransactions` pada `User` untuk menghitung ringkasan kinerja staf tanpa N+1.
  2. **Perbaikan TypeScript & Peningkatan UI (`pegawai.ts`, `list.tsx`, `pegawai-table.tsx`, `pegawai-form.tsx`, `pegawai-alert.tsx`)**:
     - Memperbaiki error TypeScript (`PaginatedPegawai` tidak diekspor & prop `roles` di `PegawaiForm`) serta typo pada `PegawaiAlert`.
     - Menambahkan **4 Kartu KPI** (**Total Staf**, **Akun Aktif**, **Tim Teknisi**, **Kasir & Admin**), kolom **Aktivitas Kerja** (*Servis Ditangani* / *Terima Servis* & *POS*), badge **`Anda`** pada baris akun login aktif (mengunci dropdown Role & menyembunyikan aksi berbahaya pada diri sendiri), format nomor `+62`, opsi password awal dengan toggle lihat sandi, serta pintasan **Chat WhatsApp** di dropdown `⋯`.
- **Dampak**: Manajemen staf lebih aman dari risiko salah klik/terkunci sendiri, sesi akun nonaktif langsung dicabut di web maupun mobile, serta memberi visibilitas kontribusi kerja tiap staf bagi pemilik toko.

---

### [2026-12-04] - Penyempurnaan Menyeluruh Modul Pelanggan / CRM (`/customers`): RBAC, Pencarian HP Pintar, CRUD, Profil 360° & Export Excel
- **Kategori**: Modul Pelanggan (CRM), RBAC & Standarisasi UI/UX
- **Perubahan yang Dilakukan**:
  1. **Perbaikan RBAC & Pencarian Nomor HP (`routes/web.php`, `app/Http/Controllers/CRM/CustomerController.php`)**:
     - Memproteksi rute `/customers` (`index`, `store`, `show`, `update`, `export`) khusus `role:administrator|pegawai`, sementara `DELETE /customers/{customer}` tetap khusus `administrator` (dan tombol hapus di UI kini disembunyikan bagi non-admin agar tidak memicu error `403`).
     - Memperbaiki pencarian nomor HP agar otomatis menormalisasi format `08...` / `8...` / `+62...` menjadi `62...`, serta mendukung pencarian alamat.
  2. **CRUD Tambah & Edit Manual Pelanggan (`CRM-03`, `customer-form-modal.tsx`)**:
     - Menambahkan form modal Tambah & Edit pelanggan (nama, no. WhatsApp terformat `+62`, alamat) lengkap dengan validasi keunikan nomor HP ternormalisasi dan proteksi bentrok nomor yang berada di Tempat Sampah (*Soft Deleted*).
  3. **Modal Detail Profil Pelanggan 360° (`customer-detail-modal.tsx`, `GET /customers/{customer}`)**:
     - Menampilkan ringkasan total transaksi (*Lifetime Value*), jumlah servis, belanja POS, dan jumlah perangkat, disertai 4 tab riwayat interaktif: **Riwayat Servis** (dengan tautan langsung ke detail nota), **Perangkat**, **Belanja POS**, dan **Trade-In**, serta tombol pintas **Chat WhatsApp**.
  4. **KPI, Filter Segmen, Sorting, Export CSV & *Rule of 2 + More Options (`⋯`)*** (`list.tsx`, `customer-filters.tsx`, `customer-table.tsx`):
     - Menambahkan 4 kartu KPI (**Total Pelanggan**, **Baru Bulan Ini**, **Pelanggan Loyal ≥2x Servis**, **Perangkat Terdaftar**), filter segmen, sorting dinamis, tombol **Export Excel (CSV UTF-8 BOM)**, format nomor HP rapi, badge `Loyal`, serta aksi tabel 2 tombol utama (**Detail** & **Edit**) + dropdown `⋯` (**Chat WA**, **Lihat Semua Servis**, dan **Hapus** khusus Admin).
- **Dampak**: Modul Pelanggan kini berfungsi penuh sebagai CRM operasional yang aman sesuai role, bebas bug pencarian nomor HP lokal, dan memudahkan kasir maupun owner menelusuri seluruh histori pelanggan dalam 1 klik.

---

### [2026-12-04] - Perbaikan Logika Biaya, Data Dinamis & Layout PDF Nota Servis Termal 80mm (`service_receipt.blade.php`)
- **Kategori**: Layanan Servis, PDF Nota Termal 80mm & Integritas Informasi Pelanggan
- **Masalah yang Diperbaiki**:
  1. Nota berstatus **LUNAS (`taken`)** sebelumnya masih menghitung `cost - dp` dan menampilkan **`SISA TAGIHAN`** sebesar pelunasan.
  2. Nota berstatus **Batal / Dikembalikan (`cancelled` / `returned`)** salah fallback ke `estimated_cost` saat batal gratis (`final_cost = 0`), tidak menampilkan rincian **Refund DP** maupun **Biaya Cek**, serta melabeli petugas penyerahan dengan `Penerima / Kasir` (`createdBy`).
  3. Header toko (nama, alamat, dan nomor WA `0812-3456-7890`) masih hardcode dan tidak sinkron dengan `StoreSetting`.
  4. Rincian **Sparepart Terpasang** tidak muncul di PDF, status garansi **VOID** tidak dicek, tinggi kertas dikunci `600pt` (rawan pecah ke halaman 2), dan kolom nominal belum memakai `white-space: nowrap`.
- **Perubahan yang Dilakukan**:
  - Memperbarui [service_receipt.blade.php](file:///home/penofahmi/Projects/anugerah-computer/resources/views/pdf/service_receipt.blade.php):
    - Memisahkan logika rincian biaya secara tegas untuk 3 kondisi: **Lunas (`taken`)** dengan stempel `STATUS PEMBAYARAN: LUNAS` & `SISA TAGIHAN: Rp 0`, **Batal/Dikembalikan (`cancelled`/`returned`)** dengan rincian `Biaya Pengecekan`, `DP Awal`, `Refund DP`, dan stempel status pengembalian, serta **Servis Aktif** (termasuk deteksi `"Menunggu Cek"` & `"Klaim Garansi"`).
    - Mengambil identitas toko secara dinamis dari `StoreSetting`, menampilkan daftar `spareParts` terpasang, metode bayar (`Tunai`/`Transfer Bank`/`QRIS`), tanggal bahasa Indonesia (`Tgl Masuk` & `Tgl Diambil/Kembali`), pengecekan garansi `void`, akses relasi null-safe, serta CSS thermal 80mm yang rapi (`nowrap` pada angka Rupiah).
  - Menambahkan helper terpusat `ServiceOrderService::buildReceiptPdf()` dengan eager-loading lengkap (`withTrashed`, `spareParts`, `transactions`, `warranty`) dan **kalkulasi tinggi kertas dinamis** (`540pt`–`1200pt`), lalu menggunakannya pada `ServiceOrderController::printTicketPDF`, `Api\V1\ServiceOrderController::receiptPdf`, dan `SendFinalReceiptPdf`.
- **Dampak**: Seluruh nota PDF servis (cetak langsung, API mobile, maupun pengiriman otomatis ke WhatsApp) kini akurat 100% di semua status, rapi di kertas termal 80mm, dan tidak membingungkan pelanggan.

---

### [2026-12-04] - Penyempurnaan Menyeluruh Modul Keuangan Web (Arus Kas, Laba Rugi, RBAC Kasir, Export/PDF & Akurasi Laci Kas)
- **Kategori**: Modul Keuangan (Finance), RBAC, Pelaporan & Akurasi Pembukuan
- **Perubahan yang Dilakukan**:
  1. **RBAC & Akses Kasir (`routes/web.php`, `resources/js/components/dashboard/app-sidebar.tsx`)**:
     - Memberikan akses menu **Arus Kas Harian (`/finance/cashflow`)** kepada role **`pegawai` (Kasir)** untuk mencatat transaksi manual operasional, memantau saldo laci kas saat tutup toko, serta export Excel & cetak PDF.
     - Membatasi aksi **Edit/Hapus transaksi manual** serta akses penuh **Laporan Laba Rugi (`/finance/profit-loss`)** khusus untuk **`administrator`**.
  2. **Arus Kas Harian Lengkap (`app/Http/Controllers/Finance/CashflowController.php`, `resources/js/pages/finance/cashflow/list.tsx`, `cashflow-form-modal.tsx`, `cashflow-table.tsx`)**:
     - **Input Transaksi Manual**: Modal tambah & edit transaksi manual untuk `operasional_toko` (pengeluaran) dan `pendapatan_lain` (pemasukan) dengan detail keterangan wajib + quick-tag chips (Listrik, Internet, Gaji, ATK, Kebersihan, dll.), pilihan metode bayar (`Tunai`, `Transfer`, `QRIS`), dan tanggal/jam transaksi.
     - **Proteksi Integritas Akuntansi**: Transaksi otomatis dari Servis, POS, maupun Trade-In dikunci (`read-only`) di Arus Kas agar tidak merusak kesesuaian nota/stok; penghapusan manual oleh admin menggunakan konfirmasi `AlertDialog`.
     - **Filter Lengkap & Dinamis**: Preset periode (`Semua`, `Hari Ini`, `7 Hari`, `Bulan Ini`), rentang tanggal kustom (`date_from`–`date_to`), pencarian keterangan/petugas, filter tipe, kategori, dan metode pembayaran.
     - **Kartu Ringkasan Laci Kas**: 4 KPI dinamis mengikuti filter aktif termasuk perbandingan **Cek Laci Tunai (`cash_net`) vs Rekening/QRIS (`non_cash_net`)**.
  3. **Laporan Laba Rugi Interaktif (`app/Http/Controllers/Finance/ProfitLossController.php`, `resources/js/pages/finance/profit-loss/report.tsx`, `profit-loss-table.tsx`)**:
     - Menambahkan **Pemilih Tahun (`available_years`)**, 4 KPI utama (**Total Pemasukan**, **Total Pengeluaran**, **Laba/Rugi Bersih**, **Profit Margin %**).
     - Menambahkan **Grafik Bar Perbandingan Pemasukan vs Pengeluaran (12 Bulan)** dengan tooltip Rupiah.
     - Menambahkan **Breakdown per Kategori** 2 kolom (**Sumber Pendapatan** vs **Rincian Beban & Pengeluaran**) lengkap dengan jumlah transaksi dan bar proporsi persentase.
     - Memperbarui tabel 12 bulan lengkap dengan kolom margin per bulan dan baris ringkasan **`TOTAL TAHUN`**.
  4. **Export Excel (CSV UTF-8 BOM) & Cetak PDF A4 (`resources/views/pdf/cashflow_report.blade.php`, `profit_loss_report.blade.php`)**:
     - Menyediakan tombol **Export Excel** dan **Cetak PDF** (DomPDF A4) pada Arus Kas (mengikuti filter aktif) maupun Laporan Laba Rugi (per tahun terpilih).
  5. **Akurasi Sumber Dana di Trade-In & Pengadaan Stok**:
     - Menghapus hardcode `'payment_method' => 'cash'` dan menambahkan pemilih **`Tunai` / `Transfer` / `QRIS`** pada `TradeInController` + `trade-in-form-modal.tsx` serta `ProcurementController` + `procurement-form.tsx`.
- **Dampak**: Pembukuan toko kini operasional 100% dari ujung ke ujung—kasir bisa mencatat biaya harian & mencocokkan uang fisik laci kas dengan akurat, sementara pemilik toko memperoleh laporan Laba Rugi visual per tahun dan dokumen Excel/PDF siap arsip.

---

### [2026-12-04] - Tata Ulang Layout Dashboard Utama & Grafik Terpadu Multi-Metrik dengan Filter Interaktif
- **Kategori**: Dashboard Utama, Visualisasi Data & UX Eksekutif
- **Perubahan yang Dilakukan**:
  1. **Agregasi Multi-Metrik Sinkron (`app/Services/DashboardService.php`)**:
     - Memperluas kueri time-series (per jam / 7 hari / harian / 12 bulan) untuk menggabungkan metrik keuangan & operasional secara serempak: `income` (Pemasukan), `expense` (Pengeluaran), `service_revenue` (Pendapatan Servis), `pos_sales` (Penjualan POS), `profit` (Laba Bersih), `service_in` (Servisan Masuk), `service_done` (Servisan Selesai), dan `pos_count` (Jumlah Transaksi POS).
     - Memperkaya kartu KPI `stats` dengan rincian `service_revenue`, `pos_sales`, `service_in`, `service_done`, dan `pos_count` pada periode terpilih.
  2. **Satu Grafik Terpadu dengan Filter Metrik (`resources/js/components/dashboard/finance-trend-chart.tsx`)**:
     - Mengubah grafik dari `BarChart` biasa menjadi **`ComposedChart` Dual Y-Axis** (Sumbu Y Kiri untuk Rupiah, Sumbu Y Kanan untuk Jumlah Unit/Transaksi — otomatis menyesuaikan metrik yang aktif).
     - Menambahkan **4 Preset Mode Cepat**: `Ringkasan`, `Keuangan`, `Operasional`, dan `Semua`.
     - Menambahkan **8 Chip Filter Multi-Pilih** sehingga user bisa menyalakan/mematikan metrik secara bebas (`Pemasukan`, `Pengeluaran`, `Omset Servis`, `Penjualan POS`, `Laba Bersih`, `Servis Masuk`, `Servis Selesai`, `Trx POS`) lengkap dengan ringkasan total metrik aktif di bagian bawah grafik dan tooltip pintar (Rp vs Unit/Trx).
  3. **Tata Ulang Hierarki Layout (`resources/js/pages/dashboard.tsx`)**:
     - Menghapus duplikasi filter periode (kini 1 kontrol periode global bersih di header).
     - Susunan vertikal eksekutif: **Header + Filter Periode → 4 Kartu KPI (dengan sub-rincian Servis & POS) → Grafik Utama Full-Width 12 Kolom → Panel Bawah 2 Kolom Seimbang (7:5 untuk AI Business Insight + Quick Actions | Distribusi Status Servis)**.
  4. **Penyempurnaan `ServiceStatusChart`**:
     - Menampilkan angka **Total Nota** tepat di tengah donut chart serta daftar legend terstruktur 2-kolom dengan angka per status.
- **Dampak**: Dashboard utama jauh lebih bersih, informatif, tidak terasa sempit, dan memungkinkan pemilik toko membandingkan tren uang masuk/keluar sekaligus volume servisan masuk & transaksi POS dalam satu grafik yang dapat difilter bebas.

---

### [2026-12-04] - Penerapan Standarisasi UI/UX Global: Pagination (`10/25/50/100/Semua`) & Rule of 2 + More Options (`⋯`)
- **Kategori**: Standarisasi UI/UX & Konsistensi Komponen Web
- **Perubahan yang Dilakukan**:
  1. **Standar Paginasi Backend Terpusat (`app/Http/Controllers/Controller.php`)**:
     - Menambahkan helper `resolvePerPage()` & `resolvePerPageParam()` dengan default seragam **`10` baris**, opsi `10`, `25`, `50`, `100`, dan `all` (batas pengaman `1.000` baris).
     - Diterapkan ke seluruh 12 controller web (`ServiceOrder`, `Warranty`, `Pegawai`, `Trash`, `Customer`, `Product`, `SparePart`, `Procurement`, `TradeIn`, `OnlineBooking`, `Cashflow`, `Log`).
  2. **Komponen Global `Pagination` (`resources/js/components/ui/pagination.tsx`)**:
     - Tetap menampilkan footer ringkasan *"Menampilkan X - Y dari Z data"* + dropdown pemilih **`10 / 25 / 50 / 100 / Semua`** otomatis membaca & menjaga parameter URL aktif.
     - Memasang `<Pagination />` di `CashflowTable`, `TradeInTable`, `OnlineBookingTable` (sebelumnya hilang!), mengganti pagination duplikat di `WarrantyTable`, dan menghapus dropdown `per_page` duplikat dari 6 filter bar atas (`ServiceFilters`, `PegawaiList`, `TrashFilters`, `CustomerFilters`, `WarrantiesIndex`, `LogList`).
  3. **Penerapan *Rule of 2 + More Options (`⋯`)* & Konsistensi Tombol**:
     - **`PegawaiTable`**: Dirapikan dari 4 tombol berjejer menjadi 1 tombol utama (`Edit Data`) + dropdown `⋯` (`Reset Password`, `Nonaktifkan/Aktifkan Akun`, `Hapus Akun`).
     - **`WarrantyTable`**: Dirapikan menjadi 1 tombol utama (`Klaim Garansi`) + dropdown `⋯` (`Lacak Nota Servis`, `Hanguskan (Void)`) serta mengeliminasi font mikroskopis `9px`/`10px`.
     - **`TrashTable`**: Diseragamkan ke gaya icon button (`h-8 w-8`) + tooltip (Hijau `Pulihkan`, Merah `Hapus Permanen`).
     - **`TestimonialIndex`**: Menambahkan `AppLayout` yang hilang, flash toast handler, dropdown `⋯` untuk hapus, dan mengganti `window.confirm` browser dengan `AlertDialog`.
- **Dampak**: Seluruh tabel web kini tampil seragam, rapi, bebas salah klik aksi destruktif, dan mendukung pengaturan jumlah baris yang konsisten dari satu tempat.

---

### [2026-12-04] - Penetapan Standarisasi UI/UX, Jumlah Baris Tabel (`per_page`) & Aturan Tombol Aksi Web
- **Kategori**: Standarisasi UI/UX & Konsistensi Komponen Web
- **Temuan Audit Inkonstistensi**:
  1. Default baris tabel berbeda-beda antar modul (`5` di Pegawai & Sampah, `10` di Servis/Garansi/Inventaris, `15` di Cashflow/Logs), sebagian modul belum punya selector `per_page`, dan opsi `all` berisiko membebani performa.
  2. Pola tombol aksi baris tabel tidak seragam (di `PegawaiTable` 4 ikon berjejer langsung tanpa dropdown, di `TrashTable` mencampur tombol teks & ikon merah, sedangkan `ServiceTable` sudah memakai pola 2 ikon + `MoreHorizontal`).
  3. Header halaman dan padding antar modul masih bervariasi.
- **Standar yang Ditetapkan ([`docs/STANDAR_UI_UX.md`](./STANDAR_UI_UX.md))**:
  1. **Pagination & Baris**: Default seragam **`10` baris** (opsi `10`, `25`, `50`, `100`, batas aman max `100` tanpa `all`), dengan pemilih baris terintegrasi di footer `Pagination`.
  2. **Rule of 2 + More Options (`⋯`)**:
     - Total aksi $\le 2$ → tampilkan langsung semua tombol ikon + tooltip.
     - Total aksi $\ge 3$ → tampilkan maksimal **2 tombol aksi paling sering dipakai**, sisanya + aksi destruktif (`Hapus`, `Void`, `Reset Password`, `Nonaktifkan`) masuk ke dropdown `MoreHorizontal` (`⋯`).
  3. **Standar Gaya Tombol, Semantik Warna, Tipografi (min `text-xs`), dan Ukuran Modal**.
- **Dampak**: Seluruh pengembangan dan perapihan modul web kini memiliki pedoman tunggal yang konsisten dan profesional.

---

### [2026-12-01] - Implementasi Backend REST API v1 Fase 1 (`/api/v1`) & Postman Collection Siap Uji
- **Kategori**: Backend Mobile API (Flutter), Keamanan Sanctum/RBAC & Pengujian Postman
- **Perubahan yang Dilakukan**:
  1. **Pondasi API & Keamanan (`MOB-01`)**:
     - Membuat `app/Traits/ApiResponse.php` untuk menyeragamkan respons JSON (`success`, `message`, `data`, `meta`, `errors`, `error_code`).
     - Menambahkan trait `Laravel\Sanctum\HasApiTokens` ke `app/Models/User.php`.
     - Merefaktor `app/Http/Middleware/CheckUserIsActive.php` agar mendukung mode Web (session) dan API stateless (langsung mencabut token Sanctum + mengembalikan JSON `403 ACCOUNT_INACTIVE`).
     - Menambahkan Global JSON Exception Handler pada `bootstrap/app.php` untuk seluruh rute `/api/*` (`401`, `403`, `404`, `422`, `429`).
  2. **Shared Service Layer & API Resources (`MOB-03`)**:
     - Mengekstrak `app/Services/DashboardService.php` (kini digunakan bersama oleh Web `DashboardController` dan Mobile `Api\V1\DashboardController`) serta `app/Services/ServiceOrderService.php` (registrasi servis + DP, update operasional/penuh, `syncServiceFinancials` idempoten & reversible, garansi, attach/detach sparepart).
     - Membuat 5 API Resource di `app/Http/Resources/V1/`: `UserResource`, `ServiceOrderResource`, `WarrantyResource`, `TransactionResource`, `NotificationResource`.
  3. **Controller & Routing `/api/v1` (`MOB-02`, `MOB-04`, `MOB-05`, `MOB-06`, sebagian `MOB-08`/`MOB-09`)**:
     - `Api\V1\AuthController`: Login (Bearer Token + roles), `me`, `logout`, update profil & password.
     - `Api\V1\DashboardController`: Dashboard multi-periode (`today`/`week`/`month`/`year`) dengan proteksi angka keuangan berdasarkan role + AI Business Insight.
     - `Api\V1\ServiceOrderController`: Daftar servis, Kanban grouped, CRUD, attach/detach sparepart, trigger WA, download PDF 80mm, JSON struk thermal printer, autocomplete pelanggan.
     - `Api\V1\WarrantyController`: List, Void (Admin/Pegawai), Claim (buat nota Rp 0).
     - `Api\V1\FinanceController`: Cashflow (Admin/Pegawai) dan Profit & Loss (Administrator only).
     - `Api\V1\ChatController`, `NotificationController`, `InventorySearchController`.
     - Pendaftaran seluruh endpoint terproteksi RBAC di `routes/api.php` beserta `Broadcast::routes` Sanctum untuk Reverb WebSocket.
  4. **Postman Collection v2.1**:
     - Membuat [`docs/postman/anugerah-computer-api-v1.postman_collection.json`](./postman/anugerah-computer-api-v1.postman_collection.json) lengkap dengan skrip otomatis penyimpan `{{token}}` & `{{service_id}}` serta 3 skenario login role (`administrator`, `pegawai`, `teknisi`) untuk pengujian RBAC langsung di Postman.
- **Catatan Eksekusi Terminal**: Jalankan `composer require laravel/sanctum && php artisan vendor:publish --provider="Laravel\Sanctum\SanctumServiceProvider" && php artisan migrate` pada direktori proyek sebelum mulai menguji di Postman.

---

### [2026-12-01] - Penyusunan PRD Aplikasi Mobile (Flutter) & Spesifikasi Teknis Backend REST API (`/api/v1`)
- **Kategori**: Perencanaan Arsitektur, Mobile API & Dokumentasi
- **Latar Belakang**: Rencana ekspansi dashboard operasional toko ke platform mobile menggunakan **Flutter** untuk 3 peran (`administrator`, `teknisi`, `pegawai`) yang berbagi satu backend Laravel 13.
- **Dokumen yang Dibuat & Diperbarui**:
  1. **[`docs/PRD_MOBILE_FLUTTER.md`](./PRD_MOBILE_FLUTTER.md)**:
     - Merumuskan arsitektur tingkat tinggi (Flutter ↔ Laravel 13 REST API `/api/v1` + Reverb WebSocket + FCM).
     - Menetapkan **Matriks Hak Akses Role (RBAC)** terperinci untuk `administrator`, `pegawai` (Kasir), dan `teknisi`.
     - Merinci alur layar & spesifikasi fungsional seluruh modul (Auth, Dashboard & AI Insight, Servis & Kanban dengan proteksi DP/Pelunasan/Refund/Rollback, Garansi, POS/Trade-In, Inventaris, Keuangan, CRM & Live Chat WA, serta Panel Admin).
     - Menyusun roadmap implementasi 3 fase yang terukur.
  2. **[`docs/API_SPEC_MOBILE.md`](./API_SPEC_MOBILE.md)**:
     - Mendokumentasikan 6 persiapan pondasi backend wajib: instalasi `laravel/sanctum`, trait `HasApiTokens`, refactor `CheckUserIsActive` agar stateless-safe (JSON `403` + revoke token), Global JSON Exception Handler di `bootstrap/app.php`, ekstraksi *Shared Service Layer* (`app/Services/`), serta standar *Full URL* gambar & Reverb auth.
     - Menetapkan standar amplop JSON (`success`, `message`, `data`, `meta`, `errors`) serta kontrak enum baku (`ServiceStatus`, `TransactionType`, `TransactionCategory`, `PaymentMethod`).
     - Menyusun katalog lengkap seluruh endpoint `/api/v1/*`, payload contoh, channel Reverb, skema FCM, dan panduan integrasi `Dio` di Flutter.
  3. **Pembaruan Indeks & Tracker**: Mendaftarkan kedua dokumen di `docs/README.md` dan menambahkan daftar checklist modul **Mobile API (`MOB-01` s/d `MOB-12`)** di `docs/PROGRESS_TRACKER.md`.
- **Dampak**: Pengembangan backend API dan aplikasi Flutter kini memiliki cetak biru (*blueprint*) tunggal yang jelas, terarah, dan bebas ambiguitas antar-modul.

---

### [2026-11-14] - Perbaikan Pembukuan Pelunasan vs DP di Arus Kas & Penyempurnaan UI Kasir Penyerahan Unit
- **Kategori**: Integritas Keuangan & Antarmuka Kasir (UI/UX)
- **Masalah yang Ditemukan (Root Causes)**:
  1. **Input Rancu "Uang Muka / Dibayar" di Modal Selesai**: Pada modal proses servis (`service-process-modal.tsx`), ketika servisan selesai dan siap diserahkan, terdapat kolom input bertuliskan "Uang Muka / Dibayar" yang terikat ke state `down_payment`.
  2. **Salah Tafsir Kasir**: Kasir mengira kolom tersebut adalah tempat mengetik "Uang yang dibayar pelanggan saat ambil unit" (misal Rp 700.000). Kasir mengetik Rp 700.000 ke kolom itu.
  3. **Efek Fatal di Arus Kas**: Nilai `down_payment` berubah menjadi Rp 700.000 sehingga sisa tagihan pelunasan dihitung Rp 0 (`final_cost - down_payment = 0`). Akibatnya, seluruh nominal Rp 700.000 dibukukan di sistem sebagai kategori `dp_servis` (Uang Muka), bukan `pelunasan_servis`.
  4. **Studi Kasus Data Riil**: Pada nota `SRV-20261110-001` (Order ID: 2), transaksi ID 4 tercatat sebagai `dp_servis` Rp 700.000 saat unit diambil, padahal pelanggan tidak ada DP awal dan melunasi penuh di akhir.
  5. **Kurangnya Kejelasan Visual di Buku Kas**: Di halaman `/finance/cashflow`, kolom kategori transaksi masih berupa teks mentah tanpa penanda visual, sehingga kasir/owner sulit membedakan secara instan transaksi DP vs Pelunasan vs Refund.
- **Perubahan yang Dilakukan**:
  1. **Pemisahan Tegas DP vs Pelunasan di Modal Selesai (`service-process-modal.tsx`)**:
     - Menghapus input rancu `Uang Muka / Dibayar` dari panel selesai.
     - Biaya Akhir Perbaikan dan Uang Muka (DP) Awal ditampilkan secara rapi dan read-only (dengan tombol `[Koreksi DP]` jika kasir memang perlu mengoreksi DP pendaftaran).
     - Menambahkan **Kotak Tagihan Pelunasan (Kasir Directive)** berlatar hijau terang (*Emerald*) yang otomatis menghitung sisa tagihan (`Tagihan Pelunasan (Kas Masuk): Rp X`) dengan instruksi eksplisit: *"✓ Saat tombol 'Serahkan Unit' ditekan, nominal Rp X otomatis dibukukan sebagai Pelunasan Servis (LUNAS) di Buku Kas."*
     - Menangani kondisi jika DP sudah lunas (`remaining === 0`) atau kelebihan DP (`remaining < 0`).
     - Menyediakan pilihan metode bayar pelunasan (Tunai, Transfer, QRIS).
     - Tombol aksi penyerahan dipertegas menjadi `"Serahkan Unit & WA (Lunas)"`.
  2. **Rincian Finansial Lengkap di Status Diambil (`taken`)**:
     - Pada kartu status `taken`, modal menampilkan ringkasan struk pelunasan lengkap: Total Biaya, DP Awal, dan Pelunasan Saat Diambil.
  3. **Penyempurnaan Formulir Edit Lengkap (`service-detail-form.tsx`)**:
     - Melabeli kolom secara presisi sebagai `"Uang Muka (DP) Awal"`.
     - Memberikan helper text dinamis yang memperlihatkan nilai pelunasan saat unit diambil.
  4. **Penyempurnaan Visual Badge di Buku Kas (`cashflow-table.tsx`)**:
     - Menambahkan helper `getCategoryBadge` dengan warna representatif:
       - `dp_servis` -> 🔵 Badge Biru `[DP Servis]`
       - `pelunasan_servis` -> 🟢 Badge Hijau Emerald `[Pelunasan Servis]`
       - `pengembalian_dana` -> 🔴 Badge Merah Rose `[Refund Pelanggan]`
       - `biaya_pengecekan` -> 🟡 Badge Kuning Amber `[Biaya Cek (Batal)]`
       - `penjualan_kasir` -> 🟣 Badge Ungu `[Penjualan POS]`
       - `pembelian_bekas` -> 🔵 Badge Indigo `[Beli Laptop Bekas]`
       - `pembelian_stok_sparepart` -> 🟠 Badge Oranye `[Stok Sparepart]`
       - `operasional_toko` -> ⚫ Badge Abu-abu `[Operasional Toko]`
  5. **Koreksi Data Riil di Database**:
     - Memperbaiki data nota `SRV-20261110-001` (Order ID: 2): mengembalikan `down_payment = 0` dan mengoreksi transaksi ID 4 menjadi kategori `pelunasan_servis` senilai Rp 700.000.
- **Dampak**: Pembukuan di Buku Kas 100% akurat: DP tercatat sebagai DP Servis saat pendaftaran, dan pelunasan tercatat sebagai Pelunasan Servis saat unit diambil. Kasir tidak akan keliru menginput data, dan laporan kas harian mudah dipantau.

---

### [2026-11-14] - Implementasi Alur Pembatalan Fleksibel & Pengembalian Dana (Refund DP) Kasir
- **Kategori**: Alur Bisnis Servis & Integritas Keuangan Kasir
- **Kebutuhan Bisnis (Konteks Toko Pontianak)**:
  - Pembatalan servis memiliki alur fleksibel: kadang gratis (bebas biaya Rp 0), kadang dikenakan biaya pengecekan/analisa teknisi (*checking fee*).
  - Jika pelanggan pernah membayar Uang Muka (DP), pengembalian dana harus fleksibel:
    1. **Kembalikan DP Penuh (100% Refund)**: Kasir mengembalikan seluruh DP ke pelanggan.
    2. **Potong Biaya Cek, Sisa Dibalikkan (Refund Sebagian)**: DP dipotong biaya cek, selisihnya dikembalikan ke pelanggan.
    3. **DP Hangus / Tanpa Refund (Refund Rp 0)**: DP hangus atau dianggap biaya pengecekan, kasir tidak mengeluarkan uang.
    4. **Biaya Cek Melebihi DP**: Pelanggan membayar sisa kekurangan biaya cek kepada kasir.
  - Kasir membutuhkan instruksi fisik yang jelas dan mencolok di antarmuka agar tidak bingung apakah harus mengeluarkan uang kas dari laci (*Kas Keluar / Refund*) atau menerima uang dari pelanggan (*Kas Masuk / Biaya Cek*).
- **Perubahan yang Dilakukan**:
  1. **Backend Validation (`app/Http/Requests/UpdateServiceOrderRequest.php`)**:
     - Menambahkan aturan validasi `'refund_amount' => ['nullable', 'numeric', 'min:0']`.
     - Mengecualikan validasi batas DP (`down_payment <= maxCost`) untuk status `CANCELLED` dan `RETURNED` agar tidak memblokir pembatalan servis yang biaya akhirnya Rp 0.
     - Memperluas matriks transisi status (`after()` hook) agar pegawai/teknisi dapat membatalkan servis dari semua status aktif (`WAITING_CHECKING`, `WAITING_APPROVAL`, `APPROVED`, `IN_PROGRESS`, `COMPLETED`), memproses pengembalian unit (`RETURNED`), serta melakukan *rollback* status jika terjadi salah klik.
  2. **Logika Pembukuan Kas Idempoten (`ServiceOrderController::syncServiceFinancials`)**:
     - Menambahkan parameter `refundAmount`.
     - Jika status `RETURNED` atau `CANCELLED`:
       - **Kas Keluar (Refund)**: Jika `refundAmount > 0`, sistem mencatat/memperbarui transaksi bertipe `EXPENSE` dengan kategori `TransactionCategory::REFUND`.
       - **Kas Masuk (Checking Fee)**: Jika ada biaya cek yang melebihi DP (`finalCost - downPayment > 0`), sistem mencatat transaksi bertipe `INCOME` dengan kategori `TransactionCategory::CHECKING_FEE`.
       - Mencegah *double-counting*: Nilai DP yang ditahan toko tidak dicatat ulang sebagai checking fee karena uang fisiknya sudah tercatat di kas masuk saat pendaftaran awal.
       - Otomatis menghapus transaksi pelunasan `FINAL_SERVICE`.
     - **Rollback Bersih**: Jika status diubah kembali ke status aktif (`in_progress`, `completed`, dll.), semua transaksi `REFUND`, `CHECKING_FEE`, dan garansi otomatis dihapus bersih.
  3. **Data Eager-Loading (`ServiceOrderController.php`)**:
     - Memuat relasi `transactions` pada `index()` dan `show()` untuk mengekstrak `refund_amount` tanpa kueri tambahan (N+1 safe).
  4. **Antarmuka Modal Proses Servis (`service-process-modal.tsx`)**:
     - Menambahkan state `refund_amount`.
     - Merombak total tampilan untuk status `cancelled` menjadi **Panel Penyelesaian Batal & Pengembalian Unit**:
       - Ringkasan DP yang pernah dibayar.
       - Input fleksibel Biaya Pengecekan (default Rp 0 / Bebas Biaya).
       - Tombol jalan pintas 1-klik kebijakan toko: *Refund Full (100%)*, *Potong Biaya Cek*, *DP Hangus (Rp 0)*.
       - Input manual nominal refund.
       - **Kartu Petunjuk Aksi Kasir**: Menampilkan instruksi visual besar berlatar belakang warna mencolok:
         - 🟥 **KAS KELUAR (Refund)**: "Kembalikan uang fisik ke pelanggan: Rp X"
         - 🟩 **KAS MASUK (Biaya Cek)**: "Terima pembayaran dari pelanggan: Rp X"
         - 🟦 **BEBAS BIAYA (Rp 0)**: "Tidak ada pertukaran uang kas"
       - Pilihan metode bayar kasir (Tunai, Transfer, QRIS).
       - Input catatan teknisi / alasan pembatalan.
       - Tombol aksi: "Kembalikan & WA", dropdown "Kembalikan (Tanpa WA)", dan "Lanjut Servis (Buka Kembali)".
     - Menambahkan menu **Opsi Koreksi / Rollback** pada status `taken` dan `returned` agar pegawai dapat membatalkan kesalahan klik status tanpa hambatan.
  5. **Formulir Edit Lengkap (`service-detail-form.tsx`)**:
     - Menambahkan input "Pengembalian Dana (Refund DP)" yang otomatis muncul saat status diubah ke `cancelled` atau `returned`.
     - Mengubah label `final_cost` menjadi "Biaya Pengecekan" ketika berada pada status batal.
- **Dampak**: Alur pembatalan servis toko di Pontianak terlayani secara 100% fleksibel, kasir memiliki panduan visual fisik yang presisi tanpa risiko salah hitung kas, dan pembukuan uang masuk/keluar di sistem sinkron sempurna dengan laci kasir riil.

---

### [2026-11-14] - Audit & Perbaikan Menyeluruh Alur Servis & Pembukuan Kas Masuk
- **Kategori**: Alur Bisnis Servis & Integritas Keuangan
- **Masalah yang Ditemukan (Root Causes)**:
  1. **Uang Muka (DP) Tidak Pernah Masuk Buku Kas**: Saat penerimaan servis di awal (`store`), nilai DP tersimpan di data servis tetapi `Transaction` kas masuk tidak dibuat sama sekali. Uang fisik ada di laci, tapi laporan kas harian 0.
  2. **Pelunasan Menghitung Biaya Penuh (Double Count DP)**: Saat status diubah ke `taken`, sistem mencatat transaksi sebesar `final_cost` penuh, padahal pelanggan hanya membayar sisa tagihan (`final_cost - down_payment`).
  3. **Duplikasi Transaksi Akibat Salah Klik Status**: Jika pegawai salah klik status menjadi `taken`, transaksi dicatat. Saat diedit kembali ke status belum diambil (`completed`/`in_progress`), transaksi tidak dihapus. Ketika unit benar-benar diambil nanti, transaksi dibuat ulang (tercatat 2x lipat/fiktif).
  4. **Edit Nominal Tidak Memperbarui Transaksi**: Jika unit sudah berstatus `taken` lalu nominal biaya diperbaiki, transaksi lama tidak diperbarui sehingga buku kas tidak cocok dengan nota.
  5. **Crash Fatal pada Servis Batal (`RETURNED`)**: Pemanggilan `TransactionCategory::OTHER_INCOME` memicu fatal error karena enum tersebut belum dideklarasikan di `TransactionCategory.php`.
  6. **Metode Pembayaran Hilang di Modal**: Di `service-process-modal.tsx`, pilihan metode bayar (Tunai/Transfer/QRIS) tidak diteruskan ke payload request sehingga selalu jatuh ke default 'cash'.
- **Solusi & Perubahan yang Dilakukan**:
  1. **Enum `TransactionCategory`**: Menambahkan enum `CHECKING_FEE` ('biaya_pengecekan') dan `OTHER_INCOME` ('pendapatan_lain').
  2. **Pencatatan DP Otomatis di Pendaftaran Awal (`store`)**: Jika ada DP saat registrasi servis, sistem langsung mencatat transaksi `DP_SERVICE`. Formulir frontdesk juga dilengkapi pilihan metode bayar DP (Tunai, Transfer, QRIS).
  3. **Mekanisme `syncServiceFinancials` (Idempoten & Reversible)**:
     - **DP Sinkron**: Otomatis memperbarui atau membuat transaksi DP jika ada perubahan DP saat perbaikan.
     - **Pelunasan Presisi**: Saat `taken`, transaksi `FINAL_SERVICE` yang dicatat HANYA sisa tagihan riil (`max(0, final_cost - down_payment)`).
     - **Rollback Otomatis saat Salah Klik**: Jika status diubah mundur dari `taken`/`returned` ke status aktif, transaksi pelunasan/checking fee **otomatis dihapus**, garansi yang terlanjur terbit **otomatis dihapus**, status penyerah unit di-reset, dan lokasi unit dikembalikan menjadi di toko (`is_unit_left_at_store = true`).
     - **Sinkronisasi Edit Nominal**: Jika biaya akhir diedit saat unit sudah berstatus `taken`, nominal transaksi yang ada langsung diperbarui (tidak membuat transaksi baru).
  4. **Pencegahan Duplikasi Garansi**: Garansi menggunakan pengecekan `updateOrCreate` pada record yang sudah ada.
  5. **Payload Frontend**: Memperbaiki `service-process-modal.tsx` agar meneruskan `payment_method` dengan benar.
- **Dampak**: Pembukuan kas toko 100% presisi, tidak ada lagi selisih uang masuk di kasir, dan pegawai bebas mengedit/memperbaiki salah klik tanpa merusak laporan keuangan.

---

### [2026-11-09] - Pembaruan Dashboard: Filter Arus Kas & Eliminasi Widget Tidak Perlu
- **Kategori**: Dashboard & Visualisasi Keuangan
- **Perubahan yang Dilakukan**:
  1. **Eliminasi Widget Sesuai Arahan**:
     - Menghapus widget **Stok Menipis** (`LowStockWidget`) dan **Servisan Terbaru** (`RecentServicesWidget`) dari tampilan dashboard utama (`resources/js/pages/dashboard.tsx`).
     - Mengeliminasi kueri database `$lowStockSpareparts` dan `$recentServices` pada `app/Http/Controllers/DashboardController.php` untuk efisiensi beban kerja server.
  2. **Implementasi Filter Arus Kas Multi-Periode**:
     - Menambahkan filter periode `period`: `today` (Hari Ini), `week` (7 Hari / Minggu Ini), `month` (Bulan Ini), dan `year` (Tahun Ini) pada `DashboardController.php`.
     - Keempat kartu KPI utama (Total Pemasukan, Total Pengeluaran, Arus Kas Bersih / Laba, dan Servis Berjalan) kini dinamis dan responsif mengikuti rentang periode yang dipilih.
  3. **Penyempurnaan Grafik Arus Kas (`FinanceTrendChart`)**:
     - Menyediakan tombol pemilih periode interaktif di bagian atas dashboard dan header kartu grafik.
     - Agregasi data grafik otomatis menyesuaikan rentang waktu:
       - **Hari Ini**: Distribusi per jam operasional toko (08:00 - 21:00).
       - **Minggu Ini**: Distribusi 7 hari terakhir (hari & tanggal).
       - **Bulan Ini**: Distribusi harian sepanjang bulan berjalan (tanggal 1 s/d akhir bulan).
       - **Tahun Ini**: Distribusi 12 bulan (Januari - Desember).
     - Tooltip moneter interaktif berformat Rupiah (`Rp X.XXX.XXX`).
- **Dampak**: Tampilan dashboard lebih rapi, terfokus pada kesehatan arus kas toko, dan memudahkan owner menganalisis performa finansial secara cepat.

---

### [2026-11-09] - Audit Sistem & Inisialisasi Dokumentasi Terpusat
- **Kategori**: Dokumentasi, Routing & Bug Fix
- **Perubahan yang Dilakukan**:
  1. **Dokumentasi Terpusat**: Membentuk folder `docs/` berisi panduan master progress tracker, daftar spesifikasi fitur, catatan teknis, dan log revisi ini.
  2. **Perbaikan Case-Sensitive Middleware (`bootstrap/app.php`)**:
     - *Masalah*: Import middleware `use App\Http\Middleware\Checkuserisactive;` berpotensi memicu error *Class Not Found* pada server Linux karena perbedaan huruf besar-kecil.
     - *Solusi*: Diperbaiki menjadi `use App\Http\Middleware\CheckUserIsActive;`.
  3. **Penyelarasan Rute Garansi (`resources/js/pages/garansi/list.tsx`)**:
     - *Masalah*: Terdapat sisa pemanggilan rute `/warranties` saat melakukan reset filter dan breadcrumb, padahal rute resmi sistem adalah `/garansi`.
     - *Solusi*: Mengubah seluruh pemanggilan rute ke `/garansi`.
  4. **Pencegahan Runtime Crash pada Toast (`resources/js/pages/garansi/list.tsx`)**:
     - Menambahkan validasi keberadaan fungsi tipe toast sebelum dieksekusi agar tidak terjadi TypeError saat flash message kosong atau tidak berformat baku.
- **Dampak**: Navigasi halaman garansi stabil dan aplikasi siap dijalankan di lingkungan Linux production tanpa masalah case-sensitivity.

---

### [2026-11-07] - Integrasi Metrik Skripsi & Penyempurnaan AI Pipeline
- **Kategori**: Fitur Inti (Skripsi), Log Sistem & Chatbot
- **Perubahan yang Dilakukan**:
  1. **Halaman Log Sistem & Analitik Skripsi (`/logs`)**:
     - Menambahkan kalkulasi metrik kuantitatif evaluasi skripsi:
       - Rata-rata Skor Keyakinan (*Average Confidence Score*) FastText SVM.
       - Estimasi Penghematan Token LLM (*Token Savings*) berkat penanganan mandiri oleh NLP lokal.
       - Tingkat Otonomi Sistem (*Autonomy Rate*) = % percakapan yang selesai tanpa intervensi manusia.
     - Visualisasi distribusi intent masuk (*inbound*) dan resolver (*nlp_model*, *llm_model*, *system*, *human*).
  2. **Pipeline Hybrid AI Cerdas (`ChatbotPipeline` & `IntentHandler`)**:
     - Integrasi FastText NLP Microservice (Python) dengan ambang batas keyakinan ($\ge 0.75$).
     - Mekanisme *fallback* ke Groq LLM (`IntentAnalyzer`) untuk mengklasifikasikan intent kritis (*setuju*, *batal*, *lainnya*).
     - Agen AI Generatif (`CustomerService`) dengan panduan respons singkat (maksimal 2-3 kalimat) dan larangan halusinasi harga.
     - Penyediaan 2 tools internal bagi LLM: `CheckServiceStatus` dan `SearchServiceHistory`.
  3. **Mekanisme Anti-Echo Loop pada Webhook WhatsApp**:
     - Mencegah pesan *outbound* yang dikirimkan bot atau sistem diproses ulang sebagai pesan *inbound* baru jika diterima kembali dalam rentang waktu 15 detik.
  4. **Live Chat Global Widget (`GlobalChatWidget`)**:
     - Menambahkan widget obrolan di pojok antarmuka admin/staf untuk membaca histori chat WhatsApp pelanggan dan membalas secara langsung dari web.

---

### [2026-11-06] - Modul Kasir Retail (POS) & Pembelian Unit Bekas (Trade-In)
- **Kategori**: Modul Transaksi & Keuangan
- **Perubahan yang Dilakukan**:
  1. **Kasir POS (`/sales/pos`)**:
     - Pembangunan antarmuka kasir cepat untuk suku cadang dan produk fisik (laptop).
     - Eksekusi transaksi atomik via `DB::transaction`: mencatat `PosTransaction`, `PosTransactionItem`, memotong stok fisik gudang, dan otomatis membukukan kas masuk di tabel `transactions`.
     - Dukungan struk kasir termal langsung setelah pembayaran sukses.
  2. **Tukar Tambah / Pembelian Bekas (`/sales/trade-in`)**:
     - Formulir pembelian laptop bekas dari pelanggan dengan pencatatan spesifikasi, nomor seri, dan catatan kondisi.
     - Auto-generate kode `TRD-YYYYMMDD-XXXX` dan pencatatan kas keluar toko.

---

### [2026-11-05] - Modul Inti Servis, Papan Kanban, dan Cetak Dokumen PDF
- **Kategori**: Modul Operasional Toko
- **Perubahan yang Dilakukan**:
  1. **Manajemen Tiket Servis (`/services`) & Kanban Board (`/kanban`)**:
     - Alur lengkap status servis: *Menunggu Pengecekan* ➔ *Tunggu Konfirmasi WA* ➔ *Sedang Dikerjakan* ➔ *Selesai* ➔ *Diambil/Dikembalikan*.
  2. **Cetak Dokumen PDF**:
     - Nota digital tiket servis baru dan nota lunas menggunakan kertas kasir termal ukuran 80mm berbasis `barryvdh/laravel-dompdf`.
  3. **Otomatisasi Garansi**:
     - Pembuatan record `warranties` secara otomatis saat unit servis selesai dikerjakan atau diserahkan ke pelanggan.

