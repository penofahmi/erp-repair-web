<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('store_settings', function (Blueprint $table) {
            $table->string('locale', 10)->default('id')->after('features');
            $table->string('theme_preset', 30)->default('wood')->after('locale');
            $table->string('default_appearance', 15)->default('system')->after('theme_preset');
            $table->string('currency_code', 10)->default('IDR')->after('default_appearance');
            $table->string('currency_symbol', 10)->default('Rp')->after('currency_code');
            $table->string('currency_position', 10)->default('prefix')->after('currency_symbol');
            $table->string('currency_thousand_separator', 5)->default('.')->after('currency_position');
            $table->string('currency_decimal_separator', 5)->default(',')->after('currency_thousand_separator');
            $table->unsignedTinyInteger('currency_decimals')->default(0)->after('currency_decimal_separator');
            $table->string('timezone', 60)->default('Asia/Jakarta')->after('currency_decimals');
            $table->string('date_format', 30)->default('d M Y')->after('timezone');
            $table->string('time_format', 10)->default('24h')->after('date_format');
        });
    }

    public function down(): void
    {
        Schema::table('store_settings', function (Blueprint $table) {
            $table->dropColumn([
                'locale',
                'theme_preset',
                'default_appearance',
                'currency_code',
                'currency_symbol',
                'currency_position',
                'currency_thousand_separator',
                'currency_decimal_separator',
                'currency_decimals',
                'timezone',
                'date_format',
                'time_format',
            ]);
        });
    }
};
