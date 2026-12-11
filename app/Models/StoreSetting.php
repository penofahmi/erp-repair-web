<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class StoreSetting extends Model
{
    protected $guarded = [];

    protected $casts = [
        'slider_images' => 'array',
        'services' => 'array',
        'features' => 'array',
        'currency_decimals' => 'integer',
    ];

    /**
     * Mengembalikan logo toko sebagai inline data URI (base64) agar 100% aman dirender oleh DomPDF.
     */
    public function logoBase64(): ?string
    {
        if (! $this->logo_path) {
            return null;
        }

        $relative = ltrim(str_replace('/storage/', '', $this->logo_path), '/');
        $candidates = [
            storage_path('app/public/'.$relative),
            public_path(ltrim($this->logo_path, '/')),
        ];

        foreach ($candidates as $filePath) {
            if (! is_file($filePath) || ! is_readable($filePath)) {
                continue;
            }
            $ext = strtolower(pathinfo($filePath, PATHINFO_EXTENSION));
            $mime = match ($ext) {
                'png' => 'image/png',
                'jpg', 'jpeg' => 'image/jpeg',
                'gif' => 'image/gif',
                'webp' => 'image/webp',
                'svg' => 'image/svg+xml',
                default => null,
            };
            if (! $mime) {
                return null;
            }
            $raw = @file_get_contents($filePath);
            if ($raw === false) {
                return null;
            }

            return 'data:'.$mime.';base64,'.base64_encode($raw);
        }

        return null;
    }
}
