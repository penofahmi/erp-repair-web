<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Testimonial;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class TestimonialController extends Controller
{
    /**
     * Menampilkan daftar testimoni dengan KPI moderasi, filter, dan paginasi standar.
     */
    public function index(Request $request): Response
    {
        $perPage = $this->resolvePerPageParam($request);
        $limit = $this->resolvePerPage($request);

        $testimonials = Testimonial::query()
            ->when($request->filled('search'), function ($query) use ($request) {
                $search = trim((string) $request->input('search'));
                $query->where(function ($q) use ($search) {
                    $q->where('name', 'like', "%{$search}%")
                        ->orWhere('role', 'like', "%{$search}%")
                        ->orWhere('text', 'like', "%{$search}%");
                });
            })
            ->when($request->filled('status') && $request->input('status') !== 'all', function ($query) use ($request) {
                $query->where('status', $request->input('status'));
            })
            ->when($request->filled('rating') && $request->input('rating') !== 'all', function ($query) use ($request) {
                $query->where('rating', (int) $request->input('rating'));
            })
            ->latest()
            ->paginate($limit)
            ->withQueryString()
            ->through(fn (Testimonial $item) => [
                'id' => $item->id,
                'name' => $item->name,
                'role' => $item->role ?: 'Pelanggan',
                'rating' => (int) $item->rating,
                'text' => $item->text,
                'status' => $item->status,
                'created_at_formatted' => $item->created_at
                    ? Carbon::parse($item->created_at)->locale('id')->translatedFormat('d M Y, H:i')
                    : '-',
            ]);

        $summary = [
            'total' => Testimonial::count(),
            'pending' => Testimonial::where('status', 'pending')->count(),
            'approved' => Testimonial::where('status', 'approved')->count(),
            'rejected' => Testimonial::where('status', 'rejected')->count(),
            'avg_rating' => round((float) (Testimonial::avg('rating') ?? 0), 1),
        ];

        return Inertia::render('testimonials/index', [
            'testimonials' => $testimonials,
            'summary' => $summary,
            'filters' => [
                'search' => $request->input('search', ''),
                'status' => $request->input('status', 'all'),
                'rating' => $request->input('rating', 'all'),
                'per_page' => $perPage,
            ],
        ]);
    }

    /**
     * Memperbarui status moderasi testimoni (pending / approved / rejected).
     */
    public function updateStatus(Request $request, Testimonial $testimonial): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:pending,approved,rejected'],
        ]);

        $testimonial->update($validated);

        $label = match ($validated['status']) {
            'approved' => 'disetujui dan ditampilkan di halaman depan',
            'rejected' => 'ditolak',
            default => 'dikembalikan ke antrean menunggu',
        };

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Testimoni dari {$testimonial->name} berhasil {$label}.",
        ]);

        return redirect()->back();
    }

    /**
     * Menghapus testimoni dari database.
     */
    public function destroy(Testimonial $testimonial): RedirectResponse
    {
        $name = $testimonial->name;
        $testimonial->delete();

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Testimoni dari {$name} berhasil dihapus.",
        ]);

        return redirect()->back();
    }
}
