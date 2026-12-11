<?php

use App\Http\Controllers\Api\ChatbotController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\ChatController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\FinanceController;
use App\Http\Controllers\Api\V1\InventorySearchController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\ServiceOrderController;
use App\Http\Controllers\Api\V1\WarrantyController;
use App\Http\Controllers\Api\WhatsappWebhookController;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Legacy / External Webhook & Public Chatbot Routes
|--------------------------------------------------------------------------
*/

// Entry point untuk Webhook WhatsApp (Baileys)
Route::post('/message', [WhatsappWebhookController::class, 'handle'])
    ->middleware('throttle:120,1');

// Endpoint untuk AI Chatbot (Landing Page)
Route::middleware('throttle:10,1')->group(function () {
    Route::post('/chatbot/ask', [ChatbotController::class, 'ask'])->name('api.chatbot.ask');
});

// Autentikasi Channel WebSocket (Laravel Reverb) untuk Mobile (Flutter Sanctum)
Broadcast::routes(['middleware' => ['auth:sanctum', 'is_active']]);

/*
|--------------------------------------------------------------------------
| Mobile & External REST API v1 (/api/v1)
|--------------------------------------------------------------------------
*/
Route::prefix('v1')->name('api.v1.')->group(function () {
    // 1. Public Auth Routes
    Route::middleware('throttle:10,1')->group(function () {
        Route::post('/auth/login', [AuthController::class, 'login'])->name('auth.login');
    });

    // 2. Authenticated Routes (Semua Role: administrator, pegawai, teknisi)
    Route::middleware(['auth:sanctum', 'is_active'])->group(function () {
        // Profil & Sesi Token
        Route::get('/auth/me', [AuthController::class, 'me'])->name('auth.me');
        Route::post('/auth/logout', [AuthController::class, 'logout'])->name('auth.logout');
        Route::put('/auth/profile', [AuthController::class, 'updateProfile'])->name('auth.profile.update');
        Route::put('/auth/password', [AuthController::class, 'updatePassword'])->name('auth.password.update');

        // Dashboard Utama (Filter: today, week, month, year)
        Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');

        // Pencarian Cepat (Autocomplete Mobile)
        Route::get('/customers/search', [ServiceOrderController::class, 'searchCustomer'])
            ->middleware('permission:services.view|services.create|sales.pos|customers.view')
            ->name('customers.search');
        Route::get('/inventory/spareparts/search', [InventorySearchController::class, 'searchSpareparts'])
            ->middleware('permission:services.process|sales.pos|inventory.spareparts.view|inventory.procurement')
            ->name('spareparts.search');
        Route::get('/inventory/products/search', [InventorySearchController::class, 'searchProducts'])
            ->middleware('permission:sales.pos|inventory.products.view')
            ->name('products.search');

        // Modul Servis & Papan Kanban
        Route::middleware('permission:services.view')->group(function () {
            Route::get('/kanban', [ServiceOrderController::class, 'kanban'])->name('kanban');
            Route::get('/services', [ServiceOrderController::class, 'index'])->name('services.index');
            Route::get('/services/{serviceOrder}', [ServiceOrderController::class, 'show'])->name('services.show');
            Route::get('/services/{serviceOrder}/receipt-pdf', [ServiceOrderController::class, 'receiptPdf'])->name('services.receipt-pdf');
            Route::get('/services/{serviceOrder}/receipt-data', [ServiceOrderController::class, 'receiptData'])->name('services.receipt-data');
        });

        Route::post('/services', [ServiceOrderController::class, 'store'])
            ->middleware('permission:services.create')
            ->name('services.store');
        Route::put('/services/{serviceOrder}', [ServiceOrderController::class, 'update'])
            ->middleware('permission:services.process|services.edit_full')
            ->name('services.update');

        Route::middleware('permission:services.process')->group(function () {
            Route::post('/services/{serviceOrder}/spareparts', [ServiceOrderController::class, 'attachSparepart'])->name('services.spareparts.attach');
            Route::delete('/services/{serviceOrder}/spareparts/{pivotId}', [ServiceOrderController::class, 'detachSparepart'])->name('services.spareparts.detach');
            Route::post('/services/{serviceOrder}/trigger-wa', [ServiceOrderController::class, 'triggerWhatsapp'])->name('services.trigger-wa');
        });

        Route::delete('/services/{serviceOrder}', [ServiceOrderController::class, 'destroy'])
            ->middleware('permission:services.delete')
            ->name('services.destroy');

        // Modul Garansi (Monitoring & Klaim)
        Route::get('/warranties', [WarrantyController::class, 'index'])
            ->middleware('permission:warranties.view')
            ->name('warranties.index');
        Route::post('/warranties/{warranty}/claim', [WarrantyController::class, 'claim'])
            ->middleware('permission:warranties.claim')
            ->name('warranties.claim');
        Route::put('/warranties/{warranty}', [WarrantyController::class, 'update'])
            ->middleware('permission:warranties.manage')
            ->name('warranties.update');

        // Modul Live Chat WhatsApp (Human-in-the-loop)
        Route::middleware('permission:chat.manage')->group(function () {
            Route::get('/chats/contacts', [ChatController::class, 'contacts'])->name('chats.contacts');
            Route::get('/chats/{phone}', [ChatController::class, 'history'])->name('chats.history');
            Route::post('/chats/{phone}', [ChatController::class, 'send'])->name('chats.send');
        });

        // Modul Notifikasi In-App
        Route::get('/notifications', [NotificationController::class, 'index'])->name('notifications.index');
        Route::post('/notifications/read-all', [NotificationController::class, 'markAllAsRead'])->name('notifications.read-all');
        Route::post('/notifications/{id}/read', [NotificationController::class, 'markAsRead'])->name('notifications.read');
        Route::delete('/notifications/{id}', [NotificationController::class, 'destroy'])->name('notifications.destroy');

        // AI Business Insight & Keuangan (Granular Permissions)
        Route::get('/ai/business-insight', [DashboardController::class, 'businessInsight'])
            ->middleware(['permission:ai.business_insight', 'throttle:20,1'])
            ->name('ai.business-insight');
        Route::get('/finance/cashflow', [FinanceController::class, 'cashflow'])
            ->middleware('permission:finance.cashflow.view')
            ->name('finance.cashflow');
        Route::get('/finance/profit-loss', [FinanceController::class, 'profitLoss'])
            ->middleware('permission:finance.profit_loss')
            ->name('finance.profit-loss');
    });
});
