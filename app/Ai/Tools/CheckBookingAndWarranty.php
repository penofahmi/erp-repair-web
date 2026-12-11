<?php

namespace App\Ai\Tools;

use App\Enums\BookingStatus;
use App\Enums\WarrantyStatus;
use App\Models\OnlineBooking;
use App\Models\Warranty;
use Carbon\Carbon;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Tools\Request;
use Stringable;

/**
 * Tool AI untuk mengecek kode Booking Online (BKG-...) atau kode Kartu Garansi (GAR-...).
 */
class CheckBookingAndWarranty implements Tool
{
    public function __construct(
        protected ?string $verifiedPhone = null,
        protected bool $isPublicChannel = false,
    ) {}

    public function description(): Stringable|string
    {
        return 'Gunakan alat ini jika pelanggan menyebutkan kode Booking Online (format: BKG-YYYYMMDD-XXX) atau kode Kartu Garansi (format: GAR-YYYYMMDD-XXX) untuk mengecek status dan masa berlakunya.';
    }

    public function handle(Request $request): Stringable|string
    {
        $code = strtoupper(trim((string) ($request['code'] ?? '')));

        if ($code === '') {
            return 'DATA SISTEM: Kode kosong. Minta pelanggan menyebutkan kode booking (BKG-...) atau kode garansi (GAR-...).';
        }

        $phoneLast4 = preg_replace('/\D+/', '', (string) ($request['phone_last4'] ?? '')) ?? '';

        if (str_starts_with($code, 'BKG-')) {
            $booking = OnlineBooking::with(['product' => fn ($q) => $q->withTrashed()])
                ->where('booking_number', $code)
                ->first();

            if (! $booking) {
                return "DATA SISTEM: Kode booking '{$code}' tidak ditemukan. Minta pelanggan cek ulang kodenya.";
            }

            if ($denied = $this->verifyOwnership($booking->customer_phone, $phoneLast4, 'booking')) {
                return $denied;
            }

            $statusVal = $booking->status instanceof BookingStatus ? $booking->status->value : (string) $booking->status;
            $statusLabel = $booking->status instanceof BookingStatus ? $booking->status->label() : strtoupper($statusVal);
            $expiresText = $booking->expires_at
                ? Carbon::parse($booking->expires_at)->translatedFormat('d M Y, H:i').' WIB'
                : '-';
            $isExpired = in_array($statusVal, ['pending', 'confirmed'], true)
                && $booking->expires_at
                && Carbon::parse($booking->expires_at)->isPast();

            $customerLine = $this->isPublicChannel ? '' : "Atas Nama: {$booking->customer_name}\n";

            return "DATA RESMI BOOKING ONLINE:\n"
                ."Kode Booking: {$booking->booking_number}\n"
                .'Unit: '.($booking->product?->name ?? 'Unit Laptop')."\n"
                .$customerLine
                ."Status: {$statusLabel}".($isExpired ? ' (Sudah melewati batas waktu 24 jam)' : '')."\n"
                ."Berlaku Hingga: {$expiresText}";
        }

        if (str_starts_with($code, 'GAR-')) {
            $warranty = Warranty::with([
                'serviceOrder' => fn ($q) => $q->withTrashed(),
                'serviceOrder.customer' => fn ($q) => $q->withTrashed(),
                'serviceOrder.device' => fn ($q) => $q->withTrashed(),
                'posTransaction.customer' => fn ($q) => $q->withTrashed(),
                'posTransaction.items.product' => fn ($q) => $q->withTrashed(),
            ])->where('warranty_code', $code)->first();

            if (! $warranty) {
                return "DATA SISTEM: Kode garansi '{$code}' tidak ditemukan. Minta pelanggan mengecek ulang kode di nota/struknya.";
            }

            $ownerPhone = $warranty->serviceOrder?->customer?->phone ?? $warranty->posTransaction?->customer?->phone;
            if ($denied = $this->verifyOwnership($ownerPhone, $phoneLast4, 'kartu garansi')) {
                return $denied;
            }

            $rawStatus = $warranty->status instanceof WarrantyStatus ? $warranty->status->value : (string) $warranty->status;
            $isExpired = $warranty->end_date && Carbon::parse($warranty->end_date)->startOfDay()->lt(today());
            $statusLabel = match (true) {
                $rawStatus === 'void' => 'HANGUS / VOID',
                $rawStatus === 'expired' || $isExpired => 'KEDALUWARSA',
                default => 'AKTIF',
            };
            $endDate = $warranty->end_date
                ? Carbon::parse($warranty->end_date)->translatedFormat('d M Y')
                : '-';

            $unitName = $warranty->serviceOrder
                ? trim(($warranty->serviceOrder->device?->brand ?? '').' '.($warranty->serviceOrder->device?->model ?? ''))
                : ($warranty->posTransaction?->items?->first(fn ($i) => $i->product !== null)?->product?->name ?? 'Unit Laptop');

            return "DATA RESMI KARTU GARANSI:\n"
                ."Kode Garansi: {$warranty->warranty_code}\n"
                ."Unit: {$unitName}\n"
                ."Status: {$statusLabel}\n"
                ."Berlaku s/d: {$endDate}\n"
                ."Jumlah Klaim: {$warranty->claim_count} kali";
        }

        return "DATA SISTEM: Format kode '{$code}' tidak dikenali. Gunakan BKG-... untuk booking, GAR-... untuk garansi, atau SRV-... (via CheckServiceStatus) untuk nota servis.";
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'code' => $schema->string()
                ->description('Kode Booking Online (BKG-...) atau kode Kartu Garansi (GAR-...) yang disebutkan pelanggan.')
                ->required(),
            'phone_last4' => $schema->string()
                ->description('4 digit terakhir nomor WhatsApp terdaftar milik pelanggan untuk verifikasi privasi (wajib pada chat web publik).'),
        ];
    }

    protected function verifyOwnership(?string $ownerPhone, string $phoneLast4, string $entityLabel): ?string
    {
        $ownerDigits = $this->normalizePhoneDigits($ownerPhone);

        if ($this->verifiedPhone !== null) {
            if ($ownerDigits === '') {
                return "DATA SISTEM: Kode {$entityLabel} ini tidak memiliki nomor WhatsApp terdaftar untuk verifikasi otomatis. Arahkan pelanggan mengonfirmasi langsung ke Admin.";
            }
            $callerDigits = $this->normalizePhoneDigits($this->verifiedPhone);
            if ($callerDigits !== $ownerDigits) {
                return "DATA SISTEM: Demi privasi pelanggan, kode {$entityLabel} tersebut tidak terdaftar pada nomor WhatsApp ini. Arahkan pelanggan menghubungi menggunakan nomor terdaftar atau konfirmasi ke Admin.";
            }

            return null;
        }

        if ($this->isPublicChannel) {
            if ($ownerDigits === '') {
                return "DATA SISTEM: Kode {$entityLabel} ini tidak memiliki nomor WhatsApp terdaftar untuk verifikasi otomatis di web. Arahkan pelanggan mengonfirmasi langsung ke Admin via WhatsApp.";
            }
            if (strlen($phoneLast4) !== 4 || ! str_ends_with($ownerDigits, $phoneLast4)) {
                return "DATA SISTEM: Demi menjaga privasi pelanggan, minta pelanggan menyebutkan 4 digit terakhir nomor WhatsApp yang terdaftar pada {$entityLabel} tersebut sebelum menampilkan datanya.";
            }
        }

        return null;
    }

    protected function normalizePhoneDigits(?string $phone): string
    {
        $digits = preg_replace('/\D+/', '', (string) $phone) ?? '';
        if (str_starts_with($digits, '0')) {
            return '62'.substr($digits, 1);
        }
        if (str_starts_with($digits, '8')) {
            return '62'.$digits;
        }

        return $digits;
    }
}
