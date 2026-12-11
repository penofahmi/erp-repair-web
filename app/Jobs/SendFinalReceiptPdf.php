<?php

namespace App\Jobs;

use App\Models\ServiceOrder;
use App\Services\ServiceOrderService;
use App\Services\WaGateway;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

class SendFinalReceiptPdf implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function __construct(
        public ServiceOrder $serviceOrder,
        public string $waMessage,
        public bool $sendWa = true,
        public ?string $appBaseUrl = null,
    ) {}

    public function handle(): void
    {
        try {
            // 1. BUAT PDF (Ukuran kertas struk kasir termal 80mm dengan tinggi dinamis)
            $pdf = ServiceOrderService::buildReceiptPdf($this->serviceOrder);

            $fileName = "NotaLunas-{$this->serviceOrder->order_number}.pdf";
            $folderPath = 'documents/receipts/';

            // 2. SIMPAN PDF SECARA TEGAS KE DISK 'PUBLIC'
            Storage::disk('public')->put($folderPath.$fileName, $pdf->output());
            Log::info("Nota Lunas PDF untuk {$this->serviceOrder->order_number} berhasil dibuat di disk public.");

            // 3. KIRIM WA (JIKA DIIZINKAN)
            if ($this->sendWa) {
                $baseUrl = rtrim($this->appBaseUrl ?: (string) config('app.url'), '/');
                $publicPdfUrl = $baseUrl.'/storage/'.ltrim($folderPath.$fileName, '/');

                $customer = $this->serviceOrder->customer()->withTrashed()->first();
                $phone = $customer?->phone;
                if (! $phone) {
                    Log::warning("Nomor WA pelanggan kosong untuk {$this->serviceOrder->order_number}; pengiriman WA dibatalkan.");

                    return;
                }

                $sent = WaGateway::sendDocument(
                    $phone,
                    $this->waMessage,
                    $publicPdfUrl,
                    $fileName,
                    $this->serviceOrder->id,
                    'send_warranty'
                );

                if (! $sent) {
                    Log::warning("Kirim dokumen Nota Lunas PDF gagal untuk {$this->serviceOrder->order_number} (URL: {$publicPdfUrl}). Mencoba fallback pesan teks WA.");
                    WaGateway::sendMessage(
                        $phone,
                        $this->waMessage,
                        $this->serviceOrder->id,
                        'send_warranty',
                        'System'
                    );
                }
            } else {
                Log::info("Kirim WA Lunas untuk {$this->serviceOrder->order_number} di-skip karena instruksi Simpan Saja.");
            }
        } catch (\Throwable $e) {
            Log::error("Gagal membuat/mengirim Nota Lunas PDF untuk {$this->serviceOrder->order_number}: ".$e->getMessage());

            $fallbackPhone = $this->serviceOrder->customer()->withTrashed()->value('phone');
            if ($this->sendWa && $fallbackPhone) {
                WaGateway::sendMessage(
                    $fallbackPhone,
                    $this->waMessage,
                    $this->serviceOrder->id,
                    'send_warranty',
                    'System'
                );
            }
        }
    }
}
