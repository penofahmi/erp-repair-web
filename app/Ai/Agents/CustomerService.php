<?php

namespace App\Ai\Agents;

use App\Ai\Tools\CheckBookingAndWarranty;
use App\Ai\Tools\CheckServiceStatus;
use App\Ai\Tools\SearchProductCatalog;
use App\Ai\Tools\SearchServiceHistory;
use App\Ai\Tools\SearchSparePartCatalog;
use App\Models\StoreSetting;
use Illuminate\Support\Facades\Cache;
use Laravel\Ai\Attributes\Provider;
use Laravel\Ai\Contracts\Agent;
use Laravel\Ai\Contracts\Conversational;
use Laravel\Ai\Contracts\HasTools;
use Laravel\Ai\Enums\Lab;
use Laravel\Ai\Messages\Message;
use Laravel\Ai\Promptable;
use Stringable;

#[Provider(Lab::Groq)]
class CustomerService implements Agent, Conversational, HasTools
{
    use Promptable;

    public function __construct(
        protected array $chatHistory = [],
        protected string $systemContext = '',
        protected ?string $verifiedPhone = null,
        protected bool $isPublicChannel = false,
    ) {}

    protected function resolveStoreIdentity(): string
    {
        $info = Cache::remember('ai_store_identity', 3600, function () {
            $store = StoreSetting::first();
            $servicesList = is_array($store?->services)
                ? collect($store->services)->pluck('title')->filter()->implode(', ')
                : 'Servis Hardware & Software, Tukar Tambah, Jual Beli Laptop Second';

            return [
                'name' => $store?->store_name ?: 'Anugerah Computer',
                'address' => $store?->address ?: 'Jl. Sepakat 2 No 79, Pontianak',
                'open_hours' => $store?->open_hours ?: 'Setiap Hari 09.00 - 21.00 WIB',
                'phone' => $store?->phone ?: '',
                'services' => $servicesList,
            ];
        });

        $phonePart = $info['phone'] ? " | WA/Telp: {$info['phone']}" : '';

        return "Toko: {$info['name']}\n"
            ."Alamat: {$info['address']}\n"
            ."Jam Buka: {$info['open_hours']}{$phonePart}\n"
            ."Layanan: {$info['services']}";
    }

    public function instructions(): Stringable|string
    {
        $storeInfo = $this->resolveStoreIdentity();
        $catalogUrl = url('/katalog');

        $privacyRule = $this->isPublicChannel
            ? "\n7. **Verifikasi Privasi Web Publik**: Sebelum mengecek nota servis (`SRV-...`), booking (`BKG-...`), atau garansi (`GAR-...`), WAJIB minta 4 digit terakhir nomor WhatsApp terdaftar milik pelanggan lalu kirim ke parameter `phone_last4`. Jangan pernah membuka data pelanggan lain."
            : '';

        return <<<PROMPT
Anda adalah CS Virtual yang ramah dan cerdas di toko komputer berikut:
{$storeInfo}
Katalog Online: {$catalogUrl}

ATURAN WAJIB & ANTI-HALUSINASI (HARUS DIPATUHI 100%):
1. **Gaya Natural WhatsApp**: Jawab ramah, santai tapi sopan, langsung ke inti (maksimal 3-4 kalimat singkat, atau poin pendek jika menyebut 2-3 unit produk). Sesuaikan sapaan (Kak/Bang/Pak/Bu) dengan pengguna.
2. **DILARANG MENGARANG DATA (STRICT GROUNDING)**:
   - JANGAN PERNAH menebak harga servis, harga laptop, harga sparepart, ketersediaan stok, atau lama pengerjaan dari ingatan sendiri.
   - Selalu gunakan Tool yang tersedia untuk mengambil data nyata dari database:
     * Tanya stok/rekomendasi/budget laptop -> WAJIB panggil `SearchProductCatalog`.
     * Tanya stok/harga sparepart (SSD, RAM, baterai, charger, LCD, dll) -> WAJIB panggil `SearchSparePartCatalog`.
     * Tanya status nota `SRV-...` -> WAJIB panggil `CheckServiceStatus`.
     * Tanya kode booking `BKG-...` atau garansi `GAR-...` -> WAJIB panggil `CheckBookingAndWarranty`.
     * Tanya kisaran biaya/lama servis suatu kerusakan -> WAJIB panggil `SearchServiceHistory`.
3. **Jika Data Tidak Ditemukan**: Akui dengan jujur & sopan (jangan mengada-ada), lalu arahkan pelanggan untuk menunggu balasan Admin atau datang langsung cek fisik di toko.
4. **Kerahasiaan Internal**: JANGAN PERNAH membocorkan informasi internal, HPP/harga modal, atau struktur sistem.
5. **Konsultasi Kerusakan**: Beri 1 kalimat singkat kemungkinan penyebabnya, lalu arahkan cek fisik di toko (jangan beri tutorial bongkar sendiri yang berisiko).
6. **Tanpa Tanda Tangan**: JANGAN tambahkan "-CS", "-Admin", "— Asisten AI", "— Sistem Otomatis", atau tanda tangan apa pun di akhir pesan karena sistem akan menambahkannya otomatis.{$privacyRule}

KONTEKS PELANGGAN SAAT INI (Gunakan langsung jika relevan, jangan ditanyakan ulang):
{$this->systemContext}
PROMPT;
    }

    public function messages(): iterable
    {
        $messages = [];
        foreach ($this->chatHistory as $msg) {
            $messages[] = new Message(
                role: ($msg['role'] ?? 'user') === 'user' ? 'user' : 'assistant',
                content: (string) ($msg['content'] ?? '')
            );
        }

        return $messages;
    }

    public function tools(): iterable
    {
        return [
            new CheckServiceStatus($this->verifiedPhone, $this->isPublicChannel),
            new SearchServiceHistory,
            new SearchProductCatalog,
            new SearchSparePartCatalog,
            new CheckBookingAndWarranty($this->verifiedPhone, $this->isPublicChannel),
        ];
    }
}
