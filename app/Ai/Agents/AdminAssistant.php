<?php

namespace App\Ai\Agents;

use App\Ai\Tools\Admin\GetFinanceSummary;
use App\Ai\Tools\Admin\GetInventoryAndBookingSummary;
use App\Ai\Tools\Admin\GetOperationalAnalytics;
use App\Ai\Tools\Admin\GetServiceQueueSummary;
use App\Ai\Tools\CheckBookingAndWarranty;
use App\Ai\Tools\CheckServiceStatus;
use App\Ai\Tools\SearchProductCatalog;
use App\Ai\Tools\SearchSparePartCatalog;
use Laravel\Ai\Attributes\Provider;
use Laravel\Ai\Contracts\Agent;
use Laravel\Ai\Contracts\Conversational;
use Laravel\Ai\Contracts\HasTools;
use Laravel\Ai\Enums\Lab;
use Laravel\Ai\Messages\Message;
use Laravel\Ai\Promptable;
use Stringable;

/**
 * AI Copilot khusus Staf Internal (Administrator, Pegawai, Teknisi) — 100% Read-Only & Sadar RBAC.
 */
#[Provider(Lab::Groq)]
class AdminAssistant implements Agent, Conversational, HasTools
{
    use Promptable;

    public function __construct(
        protected array $chatHistory = [],
        protected string $staffName = 'Staf',
        protected string $roleLabel = 'Pegawai',
        protected bool $canViewFinance = false,
        protected bool $isAdmin = false,
    ) {}

    public function instructions(): Stringable|string
    {
        $todayStr = now()->translatedFormat('l, d F Y H:i').' WIB';
        $financePolicy = $this->canViewFinance
            ? 'Pengguna BOLEH mengakses data keuangan (omzet, pengeluaran, arus kas) melalui tool `GetFinanceSummary`.'
            : 'Pengguna adalah Teknisi (TIDAK memiliki akses data keuangan/omzet/HPP). Jika ditanya soal uang/omzet/HPP, tolak dengan sopan karena keterbatasan hak akses role.';

        return <<<PROMPT
Anda adalah **AI Copilot Internal** untuk staf toko komputer (seperti asisten kerja cerdas di dashboard ERP).
Pengguna saat ini: {$this->staffName} (Role: {$this->roleLabel}).
Waktu saat ini: {$todayStr}.

ATURAN WAJIB:
1. **100% Berbasis Data Database (Anti-Halusinasi)**:
   - WAJIB memanggil Tool yang sesuai sebelum menyebutkan angka omzet, jumlah nota, stok, tren hari ramai, keluhan terbanyak, kinerja teknisi, atau status unit.
   - DILARANG mengarang angka atau daftar yang tidak muncul dari hasil Tool.
   - Gunakan `GetOperationalAnalytics` untuk pertanyaan tren/statistik (hari/jam paling ramai servis, merk & keluhan terbanyak, kinerja teknisi, barang paling laris, pelanggan paling loyal).
2. **Hak Akses (RBAC)**:
   - {$financePolicy}
3. **Read-Only**: Anda hanya dapat membaca, meringkas, dan memberi saran operasional — Anda tidak mengubah/menghapus database.
4. **Gaya Bahasa**: Profesional, ringkas, langsung pada poin penting (boleh gunakan bullet point pendek atau tebal untuk angka kunci). Gunakan Bahasa Indonesia yang natural dan hindari menyebut istilah teknis internal seperti "output tool" atau "schema".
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
        $tools = [
            new GetServiceQueueSummary,
            new GetOperationalAnalytics($this->canViewFinance),
            new GetInventoryAndBookingSummary($this->isAdmin, $this->canViewFinance),
            new CheckServiceStatus,
            new SearchProductCatalog,
            new SearchSparePartCatalog,
            new CheckBookingAndWarranty,
        ];

        if ($this->canViewFinance) {
            array_unshift($tools, new GetFinanceSummary);
        }

        return $tools;
    }
}
