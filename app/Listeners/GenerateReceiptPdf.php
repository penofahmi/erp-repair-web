<?php

namespace App\Listeners;

use App\Events\ServiceOrderCreated;
use App\Services\ServiceOrderService;
use App\Services\WaGateway;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

class GenerateReceiptPdf implements ShouldQueue
{
    use InteractsWithQueue;

    public function handle(ServiceOrderCreated $event): void
    {
        $serviceOrder = $event->serviceOrder;

        try {
            // 1. BUAT PDF TANDA TERIMA (Ukuran kertas struk kasir termal 80mm dengan tinggi dinamis & kop toko dinamis)
            $pdf = ServiceOrderService::buildReceiptPdf($serviceOrder);

            $fileName = "nota-{$serviceOrder->order_number}.pdf";
            $folderPath = 'documents/receipts/';

            // 2. SIMPAN PDF KE DISK 'PUBLIC'
            Storage::disk('public')->put($folderPath.$fileName, $pdf->output());
            Log::info("Nota PDF untuk {$serviceOrder->order_number} berhasil dibuat di disk public.");

            // 3. KIRIM WA (JIKA DIIZINKAN)
            if ($event->sendWa) {
                $baseUrl = rtrim($event->appBaseUrl ?: (string) config('app.url'), '/');
                $publicPdfUrl = $baseUrl.'/storage/'.ltrim($folderPath.$fileName, '/');

                $sent = WaGateway::sendReceiptWithPdf($serviceOrder, $publicPdfUrl);

                if (! $sent) {
                    Log::warning("Kirim dokumen PDF penerimaan gagal untuk {$serviceOrder->order_number} (URL: {$publicPdfUrl}). Mencoba fallback pesan teks WA.");
                    WaGateway::sendReceiptTextFallback($serviceOrder);
                }
            } else {
                Log::info("Kirim WA untuk {$serviceOrder->order_number} di-skip karena instruksi Simpan Saja.");
            }
        } catch (\Throwable $e) {
            Log::error("Gagal membuat/mengirim nota PDF untuk {$serviceOrder->order_number}: ".$e->getMessage());

            if ($event->sendWa) {
                WaGateway::sendReceiptTextFallback($serviceOrder);
            }
        }
    }
}
