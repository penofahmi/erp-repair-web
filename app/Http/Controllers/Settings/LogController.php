<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\ChatLog;
use App\Models\User;
use App\Support\ActivityLogger;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class LogController extends Controller
{
    /**
     * Normalisasi nomor HP untuk pencarian (08... -> 628...).
     */
    private function normalizePhone(?string $value): string
    {
        if (! $value) {
            return '';
        }

        $clean = preg_replace('/[^0-9]/', '', $value) ?? '';

        if ($clean === '') {
            return '';
        }

        if (str_starts_with($clean, '0')) {
            return '62'.substr($clean, 1);
        }

        if (str_starts_with($clean, '8')) {
            return '62'.$clean;
        }

        return $clean;
    }

    /**
     * Query builder terpusat untuk tabel Log AI & WhatsApp dan export CSV.
     */
    private function buildFilteredQuery(Request $request, bool $includeAllFilters = true): Builder
    {
        $query = ChatLog::query();

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $normalizedPhone = $this->normalizePhone($search);

            $query->where(function (Builder $q) use ($search, $normalizedPhone) {
                $q->where('message', 'like', "%{$search}%")
                    ->orWhere('final_intent', 'like', "%{$search}%")
                    ->orWhere('sender_name', 'like', "%{$search}%")
                    ->orWhere('resolved_by', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%");

                if ($normalizedPhone !== '' && $normalizedPhone !== $search) {
                    $q->orWhere('phone', 'like', "%{$normalizedPhone}%");
                }
            });
        }

        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', $request->input('date_from'));
        }

        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', $request->input('date_to'));
        }

        if ($includeAllFilters) {
            if ($request->filled('direction') && $request->input('direction') !== 'all') {
                $query->where('direction', $request->input('direction'));
            }

            if ($request->filled('intent') && $request->input('intent') !== 'all') {
                $query->where('final_intent', $request->input('intent'));
            }

            if ($request->filled('status') && $request->input('status') !== 'all') {
                $query->where('handling_status', $request->input('status'));
            }

            if ($request->filled('resolver') && $request->input('resolver') !== 'all') {
                $resolver = $request->input('resolver');
                if ($resolver === 'pending') {
                    $query->where(function (Builder $q) {
                        $q->whereNull('resolved_by')->orWhere('resolved_by', 'pending');
                    });
                } else {
                    $query->where('resolved_by', $resolver);
                }
            }
        }

        return $query;
    }

    /**
     * Query builder terpusat untuk tabel Aktivitas Sistem (Audit Trail) dan export CSV.
     */
    private function buildActivityQuery(Request $request): Builder
    {
        $query = ActivityLog::query();

        if ($request->filled('activity_search')) {
            $search = trim((string) $request->input('activity_search'));
            $query->where(function (Builder $q) use ($search) {
                $q->where('description', 'like', "%{$search}%")
                    ->orWhere('user_name', 'like', "%{$search}%")
                    ->orWhere('module', 'like', "%{$search}%")
                    ->orWhere('action', 'like', "%{$search}%")
                    ->orWhere('ip_address', 'like', "%{$search}%");
            });
        }

        if ($request->filled('activity_module') && $request->input('activity_module') !== 'all') {
            $query->where('module', (string) $request->input('activity_module'));
        }

        if ($request->filled('activity_severity') && $request->input('activity_severity') !== 'all') {
            $query->where('severity', (string) $request->input('activity_severity'));
        }

        if ($request->filled('activity_user') && $request->input('activity_user') !== 'all') {
            $query->where('user_id', (int) $request->input('activity_user'));
        }

        if ($request->filled('activity_date_from')) {
            $query->whereDate('created_at', '>=', (string) $request->input('activity_date_from'));
        }

        if ($request->filled('activity_date_to')) {
            $query->whereDate('created_at', '<=', (string) $request->input('activity_date_to'));
        }

        return $query;
    }

    /**
     * Menampilkan halaman Log Sistem dengan 2 Tab:
     * 1. Log AI & WhatsApp (Analitik Hybrid AI & Metrik Skripsi)
     * 2. Aktivitas Sistem (Audit Trail Operasional & Keamanan)
     */
    public function index(Request $request): Response
    {
        $activeTab = in_array($request->query('tab'), ['ai', 'activity'], true)
            ? (string) $request->query('tab')
            : 'ai';

        $perPage = $this->resolvePerPageParam($request);
        $limit = $this->resolvePerPage($request);

        // --- TAB 1: LOG AI & WHATSAPP (METRIK SKRIPSI DIPERTAHANKAN PENUH) ---
        $logs = $this->buildFilteredQuery($request, true)
            ->with([
                'customer' => fn ($q) => $q->withTrashed()->select('id', 'name', 'phone'),
                'serviceOrder' => fn ($q) => $q->withTrashed()->select('id', 'order_number', 'status'),
            ])
            ->latest()
            ->paginate($limit)
            ->withQueryString();

        $aggregateQuery = $this->buildFilteredQuery($request, false);

        $intentStats = (clone $aggregateQuery)
            ->selectRaw('final_intent as name, count(*) as value')
            ->whereNotNull('final_intent')
            ->where('final_intent', '!=', 'merged')
            ->where('direction', 'inbound')
            ->groupBy('final_intent')
            ->get();

        $sourceStats = (clone $aggregateQuery)
            ->selectRaw('resolved_by as name, count(*) as value')
            ->whereNotNull('resolved_by')
            ->where('resolved_by', '!=', 'pending')
            ->where('direction', 'inbound')
            ->groupBy('resolved_by')
            ->get();

        $avgConfidence = (clone $aggregateQuery)
            ->where('direction', 'inbound')
            ->whereNotNull('svm_confidence_score')
            ->avg('svm_confidence_score') ?? 0;

        $nlpHandledCount = (clone $aggregateQuery)
            ->where('direction', 'inbound')
            ->where('resolved_by', 'nlp_model')
            ->count();

        $avgLlmTokens = (clone $aggregateQuery)
            ->where('direction', 'inbound')
            ->where('resolved_by', 'llm_model')
            ->whereNotNull('llm_prompt_tokens')
            ->selectRaw('AVG(COALESCE(llm_prompt_tokens, 0) + COALESCE(llm_completion_tokens, 0)) as avg_tokens')
            ->value('avg_tokens');

        $avgLlmTokens = $avgLlmTokens ? (float) $avgLlmTokens : 800.0;
        $savedTokens = $nlpHandledCount * $avgLlmTokens;

        $totalInbound = (clone $aggregateQuery)->where('direction', 'inbound')->count();
        $humanInbound = (clone $aggregateQuery)
            ->where('direction', 'inbound')
            ->where(function (Builder $q) {
                $q->whereIn('resolved_by', ['human', 'pending'])
                    ->orWhereNull('resolved_by')
                    ->orWhereIn('handling_status', ['handoff_triggered', 'muted_waiting_for_admin', 'muted_due_to_admin_activity']);
            })
            ->count();
        $aiInbound = max(0, $totalInbound - $humanInbound);
        $autonomyRate = $totalInbound > 0 ? ($aiInbound / $totalInbound) * 100 : 0;

        // --- TAB 2: AKTIVITAS SISTEM (AUDIT TRAIL UMUM) ---
        $hasActivityTable = Schema::hasTable('activity_logs');
        $moduleLabels = ActivityLogger::modules();

        if ($hasActivityTable) {
            $activityLogs = $this->buildActivityQuery($request)
                ->latest('created_at')
                ->latest('id')
                ->paginate($limit, ['*'], 'activity_page')
                ->withQueryString();

            $activityLogs->through(fn (ActivityLog $item) => [
                'id' => $item->id,
                'user_id' => $item->user_id,
                'user_name' => $item->user_name ?? 'Sistem',
                'user_role' => $item->user_role,
                'module' => $item->module,
                'module_label' => $moduleLabels[$item->module] ?? ucfirst($item->module),
                'action' => $item->action,
                'severity' => $item->severity,
                'description' => $item->description,
                'subject_type' => $item->subject_type,
                'subject_id' => $item->subject_id,
                'properties' => $item->properties,
                'ip_address' => $item->ip_address,
                'user_agent' => $item->user_agent,
                'created_at' => $item->created_at?->toIso8601String(),
                'created_at_formatted' => $item->created_at
                    ? Carbon::parse($item->created_at)->locale('id')->translatedFormat('d M Y, H:i:s')
                    : '-',
            ]);

            $activitySummary = [
                'total_today' => ActivityLog::whereDate('created_at', today())->count(),
                'total_7d' => ActivityLog::where('created_at', '>=', now()->subDays(7))->count(),
                'sensitive_count' => ActivityLog::whereIn('severity', ['warning', 'danger'])
                    ->where('created_at', '>=', now()->subDays(30))
                    ->count(),
                'active_users_today' => (int) ActivityLog::whereDate('created_at', today())
                    ->whereNotNull('user_id')
                    ->distinct('user_id')
                    ->count('user_id'),
            ];
        } else {
            $activityLogs = new LengthAwarePaginator([], 0, $limit, 1, [
                'path' => $request->url(),
                'pageName' => 'activity_page',
            ]);
            $activitySummary = [
                'total_today' => 0,
                'total_7d' => 0,
                'sensitive_count' => 0,
                'active_users_today' => 0,
            ];
        }

        $activityUsers = User::withTrashed()
            ->select(['id', 'name'])
            ->orderBy('name')
            ->get()
            ->map(fn (User $u) => ['id' => $u->id, 'name' => $u->name])
            ->values();

        return Inertia::render('logs/index', [
            'activeTab' => $activeTab,
            'logs' => $logs,
            'filters' => [
                'search' => $request->input('search', ''),
                'intent' => $request->input('intent', 'all'),
                'status' => $request->input('status', 'all'),
                'direction' => $request->input('direction', 'all'),
                'resolver' => $request->input('resolver', 'all'),
                'date_from' => $request->input('date_from', ''),
                'date_to' => $request->input('date_to', ''),
                'per_page' => $perPage,
            ],
            'intentStats' => $intentStats,
            'sourceStats' => $sourceStats,
            'academicMetrics' => [
                'avgConfidence' => round((float) $avgConfidence * 100, 1),
                'savedTokens' => round($savedTokens),
                'autonomyRate' => round($autonomyRate, 1),
                'totalInbound' => $totalInbound,
            ],
            'activityLogs' => $activityLogs,
            'activitySummary' => $activitySummary,
            'activityFilters' => [
                'activity_search' => $request->input('activity_search', ''),
                'activity_module' => $request->input('activity_module', 'all'),
                'activity_severity' => $request->input('activity_severity', 'all'),
                'activity_user' => $request->input('activity_user', 'all'),
                'activity_date_from' => $request->input('activity_date_from', ''),
                'activity_date_to' => $request->input('activity_date_to', ''),
            ],
            'activityOptions' => [
                'modules' => collect($moduleLabels)
                    ->map(fn (string $label, string $value) => ['value' => $value, 'label' => $label])
                    ->values(),
                'users' => $activityUsers,
            ],
        ]);
    }

    /**
     * Export CSV untuk Tab Log AI & WhatsApp (default) atau Tab Aktivitas Sistem (?tab=activity).
     */
    public function export(Request $request): StreamedResponse
    {
        if ($request->query('tab') === 'activity') {
            return $this->exportActivityCsv($request);
        }

        $query = $this->buildFilteredQuery($request, true)
            ->with(['serviceOrder' => fn ($q) => $q->withTrashed()->select('id', 'order_number')])
            ->latest('id');

        $fileName = 'Log-Sistem-AI-'.now()->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($query) {
            $handle = fopen('php://output', 'w');
            fprintf($handle, chr(0xEF).chr(0xBB).chr(0xBF));

            fputcsv($handle, [
                'Waktu',
                'Arah',
                'Pengirim',
                'No. WhatsApp',
                'Pesan',
                'Proses FSM',
                'Intent',
                'Skor SVM (%)',
                'SVM Lolos',
                'LLM Prompt Tokens',
                'LLM Completion Tokens',
                'Total LLM Tokens',
                'Ditangani Oleh',
                'No. Nota Servis',
            ]);

            $query->chunk(500, function ($logs) use ($handle) {
                foreach ($logs as $log) {
                    $promptTokens = (int) ($log->llm_prompt_tokens ?? 0);
                    $completionTokens = (int) ($log->llm_completion_tokens ?? 0);

                    fputcsv($handle, [
                        $log->created_at ? Carbon::parse($log->created_at)->format('Y-m-d H:i:s') : '-',
                        $log->direction === 'inbound' ? 'Masuk' : 'Keluar',
                        $this->escapeCsvFormula($log->sender_name ?? '-'),
                        $log->phone ? "'".$log->phone : '-',
                        $this->escapeCsvFormula($log->message ?? ''),
                        $log->handling_status ?? '-',
                        $log->final_intent ?? '-',
                        $log->svm_confidence_score !== null ? round((float) $log->svm_confidence_score * 100, 2) : '',
                        $log->svm_confidence_score !== null ? ($log->is_svm_successful ? 'Ya' : 'Tidak') : '',
                        $promptTokens ?: '',
                        $completionTokens ?: '',
                        ($promptTokens + $completionTokens) ?: '',
                        $log->resolved_by ?? 'pending',
                        $log->serviceOrder?->order_number ?? '-',
                    ]);
                }
            });

            fclose($handle);
        }, $fileName, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Export CSV untuk Tab Aktivitas Sistem (Audit Trail).
     */
    private function exportActivityCsv(Request $request): StreamedResponse
    {
        $fileName = 'Log-Aktivitas-Sistem-'.now()->format('Y-m-d').'.csv';
        $moduleLabels = ActivityLogger::modules();
        $hasTable = Schema::hasTable('activity_logs');

        return response()->streamDownload(function () use ($request, $moduleLabels, $hasTable) {
            $handle = fopen('php://output', 'w');
            fprintf($handle, chr(0xEF).chr(0xBB).chr(0xBF));

            fputcsv($handle, [
                'Waktu',
                'Pengguna',
                'Role',
                'Modul',
                'Aksi',
                'Level',
                'Deskripsi',
                'Alamat IP',
            ]);

            if ($hasTable) {
                $this->buildActivityQuery($request)
                    ->latest('created_at')
                    ->latest('id')
                    ->chunk(500, function ($items) use ($handle, $moduleLabels) {
                        foreach ($items as $item) {
                            $severityLabel = match ($item->severity) {
                                'danger' => 'Kritis',
                                'warning' => 'Peringatan',
                                default => 'Info',
                            };

                            fputcsv($handle, [
                                $item->created_at ? Carbon::parse($item->created_at)->format('Y-m-d H:i:s') : '-',
                                $this->escapeCsvFormula($item->user_name ?? 'Sistem'),
                                $this->escapeCsvFormula($item->user_role ?? '-'),
                                $moduleLabels[$item->module] ?? $item->module,
                                $item->action,
                                $severityLabel,
                                $this->escapeCsvFormula($item->description ?? ''),
                                $item->ip_address ?? '-',
                            ]);
                        }
                    });
            }

            fclose($handle);
        }, $fileName, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    protected function escapeCsvFormula(string $value): string
    {
        if ($value !== '' && in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$value;
        }

        return $value;
    }
}
