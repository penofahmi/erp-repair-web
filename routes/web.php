<?php

use App\Http\Controllers\Admin\RoleController;
use App\Http\Controllers\Admin\StaffController;
use App\Http\Controllers\Admin\TestimonialController;
use App\Http\Controllers\Admin\TrashController;
use App\Http\Controllers\Api\AiCopilotController;
use App\Http\Controllers\Api\ProductApiController;
use App\Http\Controllers\Api\SparePartApiController;
use App\Http\Controllers\Communication\ChatController;
use App\Http\Controllers\Communication\WhatsappConfigController;
use App\Http\Controllers\CRM\CustomerController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\Finance\CashflowController;
use App\Http\Controllers\Finance\ProfitLossController;
use App\Http\Controllers\HR\AttendanceController;
use App\Http\Controllers\HR\AttendanceMonitorController;
use App\Http\Controllers\HR\AttendanceSettingController;
use App\Http\Controllers\Inventory\ProcurementController;
use App\Http\Controllers\Inventory\ProductController;
use App\Http\Controllers\Inventory\SparePartController;
use App\Http\Controllers\LandingController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\PublicTestimonialController;
use App\Http\Controllers\Sales\OnlineBookingController;
use App\Http\Controllers\Sales\PosController;
use App\Http\Controllers\Sales\TradeInController;
use App\Http\Controllers\Services\ServiceOrderController;
use App\Http\Controllers\Services\WarrantyController;
use App\Http\Controllers\Settings\LogController;
use App\Http\Controllers\Settings\StoreSettingController;
use App\Http\Controllers\Settings\SystemPreferenceController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Public Routes
|--------------------------------------------------------------------------
*/
Route::get('/', [LandingController::class, 'index'])->name('home');
Route::get('/katalog', [LandingController::class, 'catalog'])->name('katalog');
Route::post('/katalog/book', [LandingController::class, 'bookProduct'])
    ->middleware('throttle:10,1')
    ->name('public.booking.store');
Route::get('/katalog/{slug}', [LandingController::class, 'showProduct'])->name('katalog.show');

/*
|--------------------------------------------------------------------------
| Authenticated Routes (Dynamic Granular Permissions via Spatie)
|--------------------------------------------------------------------------
| Role 'administrator' memiliki Super-Admin bypass (Gate::before).
| Role lain (pegawai, teknisi, maupun role kustom) diatur fleksibel melalui /roles.
*/
Route::middleware(['auth', 'verified', 'is_active'])->group(function () {
    Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');

    // Modul Notifikasi (untuk semua user aktif)
    Route::post('/notifications/{id}/read', [NotificationController::class, 'markAsRead'])->name('notifications.read');
    Route::post('/notifications/read-all', [NotificationController::class, 'markAllAsRead'])->name('notifications.read-all');
    Route::delete('/notifications/{id}', [NotificationController::class, 'destroy'])->name('notifications.destroy');

    // Pencarian Cepat (Autocomplete Internal)
    Route::get('/api/search-customer', [ServiceOrderController::class, 'searchCustomer'])
        ->middleware('permission:services.view|services.create|sales.pos|customers.view')
        ->name('api.search-customer');
    Route::get('/api/spare-parts/search', [SparePartApiController::class, 'search'])
        ->middleware('permission:services.process|sales.pos|inventory.spareparts.view|inventory.procurement')
        ->name('api.spare-parts.search');
    Route::get('/api/products/search', [ProductApiController::class, 'search'])
        ->middleware('permission:sales.pos|inventory.products.view')
        ->name('api.products.search');

    // Modul Live Chat & WhatsApp Mini
    Route::middleware('permission:chat.manage')->group(function () {
        Route::get('/api/chats/contacts', [ChatController::class, 'getContacts'])->name('chat.contacts');
        Route::get('/api/chats/{phone}', [ChatController::class, 'getHistoryByPhone'])->name('chat.history.phone');
        Route::post('/api/chats/{phone}', [ChatController::class, 'sendManualByPhone'])->name('chat.send.phone');
        Route::post('/api/ai/draft-wa-reply', [AiCopilotController::class, 'draftWaReply'])
            ->middleware('throttle:25,1')
            ->name('api.ai.draft-wa-reply');
    });

    // AI Copilot Endpoints
    Route::get('/api/ai/business-insight', [AiCopilotController::class, 'businessInsight'])
        ->middleware(['permission:ai.business_insight', 'throttle:20,1'])
        ->name('api.ai.business-insight');
    Route::post('/api/ai/admin-chat', [AiCopilotController::class, 'chat'])
        ->middleware(['permission:ai.copilot', 'throttle:25,1'])
        ->name('api.ai.admin-chat');

    // Modul Servis & Papan Kanban
    Route::middleware('permission:services.export_import')->group(function () {
        Route::get('/services/export', [ServiceOrderController::class, 'exportExcel'])->name('services.export');
        Route::post('/services/import', [ServiceOrderController::class, 'importExcel'])->name('services.import');
    });

    Route::middleware('permission:services.view')->group(function () {
        Route::get('/services', [ServiceOrderController::class, 'index'])->name('services.index');
        Route::get('/kanban', [ServiceOrderController::class, 'kanban'])->name('kanban.index');
        Route::get('/services/{serviceOrder}', [ServiceOrderController::class, 'show'])->name('services.show');
        Route::get('/services/{serviceOrder}/print-ticket', [ServiceOrderController::class, 'printTicketPDF'])->name('services.print-ticket');
        Route::get('/services/{serviceOrder}/print-receipt', [ServiceOrderController::class, 'printTicketPDF'])->name('services.print-receipt');
    });

    Route::post('/services', [ServiceOrderController::class, 'store'])
        ->middleware('permission:services.create')
        ->name('services.store');

    Route::middleware('permission:services.process|services.edit_full')->group(function () {
        Route::match(['put', 'patch'], '/services/{serviceOrder}', [ServiceOrderController::class, 'update'])->name('services.update');
    });

    Route::middleware('permission:services.process')->group(function () {
        Route::post('/services/{serviceOrder}/trigger-wa', [ServiceOrderController::class, 'triggerWhatsappOffer'])->name('services.trigger-wa');
        Route::post('/services/{serviceOrder}/spareparts', [ServiceOrderController::class, 'attachSparepart'])->name('services.spareparts.attach');
        Route::delete('/services/{serviceOrder}/spareparts/{pivotId}', [ServiceOrderController::class, 'detachSparepart'])->name('services.spareparts.detach');
    });

    Route::delete('/services/{serviceOrder}', [ServiceOrderController::class, 'destroy'])
        ->middleware('permission:services.delete')
        ->name('services.destroy');

    // Modul POS (Point of Sale), Trade-In & Pesanan Daring
    Route::middleware('permission:sales.pos')->group(function () {
        Route::resource('sales/pos', PosController::class)
            ->parameters(['pos' => 'posTransaction'])
            ->only(['index', 'store']);
    });

    Route::middleware('permission:sales.trade_in')->group(function () {
        Route::get('sales/trade-in', [TradeInController::class, 'index'])->name('sales.trade-in.index');
        Route::post('sales/trade-in', [TradeInController::class, 'store'])->name('sales.trade-in.store');
        Route::post('sales/trade-in/{purchaseOrder}/promote', [TradeInController::class, 'promoteToCatalog'])->name('sales.trade-in.promote');
        Route::patch('sales/trade-in/{purchaseOrder}/disposition', [TradeInController::class, 'updateDisposition'])->name('sales.trade-in.disposition');
    });

    Route::middleware('permission:sales.online_booking')->group(function () {
        Route::get('sales/online', [OnlineBookingController::class, 'index'])->name('sales.online.index');
        Route::patch('sales/online/{onlineBooking}/status', [OnlineBookingController::class, 'updateStatus'])->name('sales.online.status');
    });

    // Modul Keuangan — Arus Kas & Laporan Laba Rugi
    Route::middleware('permission:finance.cashflow.view')->group(function () {
        Route::get('finance/cashflow', [CashflowController::class, 'index'])->name('finance.cashflow.index');
        Route::get('finance/cashflow/export', [CashflowController::class, 'export'])->name('finance.cashflow.export');
        Route::get('finance/cashflow/pdf', [CashflowController::class, 'exportPdf'])->name('finance.cashflow.pdf');
    });

    Route::post('finance/cashflow', [CashflowController::class, 'store'])
        ->middleware('permission:finance.cashflow.create')
        ->name('finance.cashflow.store');

    Route::middleware('permission:finance.cashflow.manage')->group(function () {
        Route::put('finance/cashflow/{transaction}', [CashflowController::class, 'update'])->name('finance.cashflow.update');
        Route::delete('finance/cashflow/{transaction}', [CashflowController::class, 'destroy'])->name('finance.cashflow.destroy');
    });

    Route::middleware('permission:finance.profit_loss')->group(function () {
        Route::get('finance/profit-loss', [ProfitLossController::class, 'index'])->name('finance.profit-loss.index');
        Route::get('finance/profit-loss/export', [ProfitLossController::class, 'export'])->name('finance.profit-loss.export');
        Route::get('finance/profit-loss/pdf', [ProfitLossController::class, 'exportPdf'])->name('finance.profit-loss.pdf');
    });

    // Modul Garansi
    Route::middleware('permission:warranties.view')->group(function () {
        Route::get('garansi', [WarrantyController::class, 'index'])->name('garansi.index');
        Route::get('garansi/export', [WarrantyController::class, 'export'])->name('garansi.export');
    });
    Route::post('/garansi/{warranty}/claim', [WarrantyController::class, 'claim'])
        ->middleware('permission:warranties.claim')
        ->name('garansi.claim');
    Route::match(['put', 'patch'], 'garansi/{warranty}', [WarrantyController::class, 'update'])
        ->middleware('permission:warranties.manage')
        ->name('garansi.update');
    Route::post('/garansi/{warranty}/refund', [WarrantyController::class, 'refund'])
        ->middleware('permission:warranties.refund')
        ->name('garansi.refund');

    // Modul Pelanggan / CRM (pastikan /customers/export sebelum /customers/{customer})
    Route::get('/customers/export', [CustomerController::class, 'export'])
        ->middleware('permission:customers.manage')
        ->name('customers.export');

    Route::middleware('permission:customers.view')->group(function () {
        Route::get('/customers', [CustomerController::class, 'index'])->name('customers.index');
        Route::get('/customers/{customer}', [CustomerController::class, 'show'])->name('customers.show');
    });

    Route::middleware('permission:customers.manage')->group(function () {
        Route::post('/customers', [CustomerController::class, 'store'])->name('customers.store');
        Route::put('/customers/{customer}', [CustomerController::class, 'update'])->name('customers.update');
    });

    Route::delete('/customers/{customer}', [CustomerController::class, 'destroy'])
        ->middleware('permission:customers.delete')
        ->name('customers.destroy');

    // Modul Inventaris — Produk, Sparepart & Pengadaan
    Route::get('inventory/products', [ProductController::class, 'index'])
        ->middleware('permission:inventory.products.view')
        ->name('products.index');
    Route::middleware('permission:inventory.products.manage')->group(function () {
        Route::get('inventory/products/create', [ProductController::class, 'create'])->name('products.create');
        Route::post('inventory/products', [ProductController::class, 'store'])->name('products.store');
        Route::get('inventory/products/{product}/edit', [ProductController::class, 'edit'])->name('products.edit');
        Route::put('inventory/products/{product}', [ProductController::class, 'update'])->name('products.update');
    });
    Route::delete('inventory/products/{product}', [ProductController::class, 'destroy'])
        ->middleware('permission:inventory.products.delete')
        ->name('products.destroy');

    Route::get('inventory/spareparts', [SparePartController::class, 'index'])
        ->middleware('permission:inventory.spareparts.view')
        ->name('spareparts.index');
    Route::middleware('permission:inventory.spareparts.manage')->group(function () {
        Route::post('inventory/spareparts', [SparePartController::class, 'store'])->name('spareparts.store');
        Route::put('inventory/spareparts/{sparepart}', [SparePartController::class, 'update'])->name('spareparts.update');
    });
    Route::delete('inventory/spareparts/{sparepart}', [SparePartController::class, 'destroy'])
        ->middleware('permission:inventory.spareparts.delete')
        ->name('spareparts.destroy');
    Route::patch('inventory/spareparts/{sparepart}/adjust-stock', [SparePartController::class, 'adjustStock'])
        ->middleware('permission:inventory.spareparts.adjust_stock')
        ->name('spareparts.adjust-stock');

    Route::middleware('permission:inventory.procurement')->group(function () {
        Route::resource('inventory/procurement', ProcurementController::class)->only(['index', 'store']);
    });

    // Modul Administrasi — Pegawai, Role & Hak Akses, Sampah, WA Config, Logs, Testimoni, Store Settings
    Route::middleware('permission:staff.manage')->group(function () {
        Route::resource('pegawai', StaffController::class)->except(['create', 'edit', 'show']);
        Route::patch('pegawai/{pegawai}/toggle-status', [StaffController::class, 'toggleStatus'])->name('pegawai.toggle-status');
        Route::patch('/pegawai/{pegawai}/reset-password', [StaffController::class, 'resetPassword'])->name('pegawai.reset-password');
    });

    // Modul Absensi & Kehadiran SDM (Mode Fleksibel & Ketat)
    Route::middleware('permission:attendance.self')->group(function () {
        Route::get('attendance', [AttendanceController::class, 'index'])->name('attendance.index');
        Route::post('attendance/clock-in', [AttendanceController::class, 'clockIn'])->name('attendance.clock-in');
        Route::post('attendance/clock-out', [AttendanceController::class, 'clockOut'])->name('attendance.clock-out');
        Route::post('attendance/leave-requests', [AttendanceController::class, 'storeLeaveRequest'])->name('attendance.leave-requests.store');
    });

    Route::middleware('permission:attendance.view_all')->group(function () {
        Route::get('attendance/monitor', [AttendanceMonitorController::class, 'index'])->name('attendance.monitor');
        Route::get('attendance/monitor/export', [AttendanceMonitorController::class, 'export'])->name('attendance.monitor.export');
    });

    Route::middleware('permission:attendance.manage')->group(function () {
        Route::post('attendance/monitor/manual', [AttendanceMonitorController::class, 'storeManual'])->name('attendance.monitor.manual');
        Route::patch('attendance/leave-requests/{leaveRequest}', [AttendanceMonitorController::class, 'reviewLeaveRequest'])->name('attendance.leave-requests.review');
    });

    Route::middleware('permission:attendance.settings')->group(function () {
        Route::get('attendance/settings', [AttendanceSettingController::class, 'index'])->name('attendance.settings');
        Route::put('attendance/settings', [AttendanceSettingController::class, 'update'])->name('attendance.settings.update');
    });

    Route::middleware('permission:roles.manage')->group(function () {
        Route::get('/roles', [RoleController::class, 'index'])->name('roles.index');
        Route::get('/roles/create', [RoleController::class, 'create'])->name('roles.create');
        Route::post('/roles', [RoleController::class, 'store'])->name('roles.store');
        Route::get('/roles/{role}/edit', [RoleController::class, 'edit'])->name('roles.edit');
        Route::put('/roles/{role}', [RoleController::class, 'update'])->name('roles.update');
        Route::delete('/roles/{role}', [RoleController::class, 'destroy'])->name('roles.destroy');
    });

    Route::middleware('permission:trash.manage')->group(function () {
        Route::get('/sampah', [TrashController::class, 'index'])->name('trash.index');
        Route::post('/sampah/{type}/{id}/restore', [TrashController::class, 'restore'])->name('trash.restore');
        Route::delete('/sampah/{type}/{id}/force-delete', [TrashController::class, 'forceDelete'])->name('trash.force-delete');
    });

    Route::middleware('permission:wa.config')->group(function () {
        Route::get('config/wa', [WhatsappConfigController::class, 'index'])->name('config.wa');
        Route::post('config/wa/logout', [WhatsappConfigController::class, 'logout'])->name('config.wa.logout');
        Route::post('config/wa/test-message', [WhatsappConfigController::class, 'sendTestMessage'])->name('config.wa.test-message');
    });

    Route::middleware('permission:logs.view')->group(function () {
        Route::get('logs', [LogController::class, 'index'])->name('logs.index');
        Route::get('logs/export', [LogController::class, 'export'])->name('logs.export');
    });

    Route::middleware('permission:testimonials.manage')->group(function () {
        Route::get('testimonials', [TestimonialController::class, 'index'])->name('admin.testimonials.index');
        Route::patch('testimonials/{testimonial}/status', [TestimonialController::class, 'updateStatus'])->name('admin.testimonials.status');
        Route::delete('testimonials/{testimonial}', [TestimonialController::class, 'destroy'])->name('admin.testimonials.destroy');
    });

    Route::middleware('permission:settings.store')->group(function () {
        Route::get('settings/store', [StoreSettingController::class, 'index'])->name('settings.store.index');
        Route::post('settings/store', [StoreSettingController::class, 'update'])->name('settings.store.update');
    });

    Route::middleware('permission:settings.system')->group(function () {
        Route::get('settings/system', [SystemPreferenceController::class, 'index'])->name('settings.system.index');
        Route::put('settings/system', [SystemPreferenceController::class, 'update'])->name('settings.system.update');
    });
});

Route::post('/testimonials', [PublicTestimonialController::class, 'store'])
    ->middleware('throttle:5,1')
    ->name('public.testimonials.store');

require __DIR__.'/settings.php';
