<?php

namespace App\Enums;

enum TradeInDisposition: string
{
    case CatalogReady = 'catalog_ready';
    case Inspection = 'inspection';
    case Cannibal = 'cannibal';

    public function label(): string
    {
        return match ($this) {
            self::CatalogReady => 'Siap Katalog',
            self::Inspection => 'Perlu Cek',
            self::Cannibal => 'Kanibal',
        };
    }

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_map(fn (self $case) => $case->value, self::cases());
    }
}
