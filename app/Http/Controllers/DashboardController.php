<?php

namespace App\Http\Controllers;

use App\Enums\BookingStatus;
use App\Models\OnlineBooking;
use App\Models\ServiceOrder;
use App\Models\SparePart;
use App\Models\Testimonial;
use App\Services\DashboardService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __construct(
        protected DashboardService $dashboardService
    ) {}

    /**
     * Tampilkan halaman dashboard utama beserta ringkasan statistik, grafik terpadu,
     * dan radar operasional "Perlu Perhatian".
     */
    public function index(Request $request): Response
    {
        $user = $request->user();
        if ($user && $user->roles()->exists() && ! $user->can('dashboard.view')) {
            abort(403, 'Role Anda tidak memiliki izin untuk mengakses halaman Dashboard.');
        }

        $canViewFinance = (bool) $user?->can('dashboard.view_finance');
        $canManageBookings = (bool) $user?->can('sales.online_booking');
        $canManageTestimonials = (bool) $user?->can('testimonials.manage');
        $canViewServices = (bool) $user?->can('services.view');
        $canViewSpareparts = (bool) $user?->can('inventory.spareparts.view');

        $period = (string) $request->input('period', 'today');
        $summary = $this->dashboardService->getSummary($period, $canViewFinance);

        if (! $canViewServices) {
            $summary['stats']['active_services'] = 0;
            $summary['stats']['service_in'] = 0;
            $summary['stats']['service_done'] = 0;
            $summary['chart_data']['services'] = [];
        }

        $alerts = [
            'pending_bookings' => $canManageBookings
                ? (int) OnlineBooking::where('status', BookingStatus::PENDING->value)->count()
                : 0,
            'ready_pickup_services' => $canViewServices
                ? (int) ServiceOrder::where('status', 'completed')->count()
                : 0,
            'overdue_services' => $canViewServices
                ? (int) ServiceOrder::whereNotIn('status', ['completed', 'taken', 'cancelled', 'returned'])
                    ->where('created_at', '<=', now()->subDays(3))
                    ->count()
                : 0,
            'low_stock_spareparts' => $canViewSpareparts
                ? (int) SparePart::where('is_always_indent', false)
                    ->where('stock', '<=', 5)
                    ->count()
                : 0,
            'pending_testimonials' => $canManageTestimonials
                ? (int) Testimonial::where('status', 'pending')->count()
                : 0,
        ];

        return Inertia::render('dashboard', [
            ...$summary,
            'alerts' => $alerts,
        ]);
    }
}
