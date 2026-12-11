<?php

namespace App\Enums;

enum TransactionCategory: string
{
    case DP_SERVICE = 'dp_servis';
    case FINAL_SERVICE = 'pelunasan_servis';
    case POS_RETAIL = 'penjualan_kasir';
    case TRADE_IN = 'pembelian_bekas';
    case BUY_SPAREPART = 'pembelian_stok_sparepart';
    case OPERATIONAL = 'operasional_toko';
    case REFUND = 'pengembalian_dana';
    case CHECKING_FEE = 'biaya_pengecekan';
    case OTHER_INCOME = 'pendapatan_lain';

    /**
     * Daftar nilai kategori yang masuk induk pemasukan Servis.
     *
     * @return array<int, string>
     */
    public static function serviceIncomeValues(): array
    {
        return [
            self::DP_SERVICE->value,
            self::FINAL_SERVICE->value,
            self::CHECKING_FEE->value,
        ];
    }

    /**
     * Daftar nilai kategori yang masuk induk pemasukan Penjualan.
     *
     * @return array<int, string>
     */
    public static function salesIncomeValues(): array
    {
        return [
            self::POS_RETAIL->value,
        ];
    }

    /**
     * Kelompok induk pemasukan utama (service | sales | other).
     */
    public function incomeGroup(): string
    {
        return match ($this) {
            self::DP_SERVICE, self::FINAL_SERVICE, self::CHECKING_FEE => 'service',
            self::POS_RETAIL => 'sales',
            default => 'other',
        };
    }

    public function label(): string
    {
        return match ($this) {
            self::DP_SERVICE => 'DP Servis',
            self::FINAL_SERVICE => 'Pelunasan Servis',
            self::POS_RETAIL => 'Penjualan',
            self::TRADE_IN => 'Pembelian Bekas',
            self::BUY_SPAREPART => 'Belanja Sparepart',
            self::OPERATIONAL => 'Operasional Toko',
            self::REFUND => 'Refund Pelanggan',
            self::CHECKING_FEE => 'Biaya Pengecekan',
            self::OTHER_INCOME => 'Pendapatan Lain',
        };
    }
}
