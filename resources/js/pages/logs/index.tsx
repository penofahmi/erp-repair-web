import { Head, router } from '@inertiajs/react';
import {
    Activity,
    AlertTriangle,
    BrainCircuit,
    CalendarDays,
    Download,
    FilterX,
    MessageSquare,
    Search,
    ShieldCheck,
    Users,
    Zap,
} from 'lucide-react';
import { useState } from 'react';
import {
    Cell,
    Legend,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip as RechartsTooltip,
} from 'recharts';
import { useDebouncedCallback } from 'use-debounce';

import { ActivityLogsTable } from '@/components/settings/activity-logs-table';
import { LogTable } from '@/components/settings/logs-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import Heading from '@/components/ui/heading';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';
import { exportMethod as exportLogs, index as logsIndex } from '@/routes/logs';
import type { LogsPageProps } from '@/types/settings';

const COLORS = ['#0ea5e9', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6', '#6366f1'];

export default function LogList({
    activeTab = 'ai',
    logs,
    filters,
    intentStats = [],
    sourceStats = [],
    academicMetrics,
    activityLogs,
    activitySummary,
    activityFilters,
    activityOptions,
}: LogsPageProps) {
    const [tab, setTab] = useState<'ai' | 'activity'>(activeTab);

    const [filterState, setFilterState] = useState({
        search: filters.search ?? '',
        intent: filters.intent ?? 'all',
        status: filters.status ?? 'all',
        direction: filters.direction ?? 'all',
        resolver: filters.resolver ?? 'all',
        date_from: filters.date_from ?? '',
        date_to: filters.date_to ?? '',
    });

    const [activityFilterState, setActivityFilterState] = useState({
        activity_search: activityFilters?.activity_search ?? '',
        activity_module: activityFilters?.activity_module ?? 'all',
        activity_severity: activityFilters?.activity_severity ?? 'all',
        activity_user: activityFilters?.activity_user ?? 'all',
        activity_date_from: activityFilters?.activity_date_from ?? '',
        activity_date_to: activityFilters?.activity_date_to ?? '',
    });

    const intentLabelMap: Record<string, string> = {
        setuju: 'Setuju',
        batal: 'Batal',
        tanya_status: 'Tanya Status',
        lainnya: 'Lainnya',
    };

    const sourceLabelMap: Record<string, string> = {
        nlp_model: 'NLP Klasifikasi',
        llm_model: 'LLM Generatif',
        human: 'Manusia Admin',
        system: 'System',
        pending: 'Menunggu Antrean',
    };

    const mappedIntentStats = intentStats.map((item) => ({
        ...item,
        originalName: item.name,
        name: intentLabelMap[item.name] || item.name.replace(/_/g, ' '),
    }));

    const mappedSourceStats = sourceStats.map((item) => ({
        ...item,
        originalName: item.name,
        name: sourceLabelMap[item.name] || item.name.replace(/_/g, ' '),
    }));

    const buildAiQuery = (next: typeof filterState, includePerPage = true) => {
        const query: Record<string, string> = { tab: 'ai' };
        if (next.search) query.search = next.search;
        if (next.intent !== 'all') query.intent = next.intent;
        if (next.status !== 'all') query.status = next.status;
        if (next.direction !== 'all') query.direction = next.direction;
        if (next.resolver !== 'all') query.resolver = next.resolver;
        if (next.date_from) query.date_from = next.date_from;
        if (next.date_to) query.date_to = next.date_to;
        if (includePerPage && typeof window !== 'undefined') {
            const perPage = new URLSearchParams(window.location.search).get('per_page');
            if (perPage && perPage !== '10') query.per_page = perPage;
        }
        return query;
    };

    const buildActivityQuery = (next: typeof activityFilterState, includePerPage = true) => {
        const query: Record<string, string> = { tab: 'activity' };
        if (next.activity_search) query.activity_search = next.activity_search;
        if (next.activity_module !== 'all') query.activity_module = next.activity_module;
        if (next.activity_severity !== 'all') query.activity_severity = next.activity_severity;
        if (next.activity_user !== 'all') query.activity_user = next.activity_user;
        if (next.activity_date_from) query.activity_date_from = next.activity_date_from;
        if (next.activity_date_to) query.activity_date_to = next.activity_date_to;
        if (includePerPage && typeof window !== 'undefined') {
            const perPage = new URLSearchParams(window.location.search).get('per_page');
            if (perPage && perPage !== '10') query.per_page = perPage;
        }
        return query;
    };

    const switchTab = (nextTab: 'ai' | 'activity') => {
        setTab(nextTab);
        const query =
            nextTab === 'activity'
                ? buildActivityQuery(activityFilterState)
                : buildAiQuery(filterState);

        router.get(logsIndex.url(), query, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const applyAiFilters = (next: typeof filterState) => {
        router.get(logsIndex.url(), buildAiQuery(next), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const applyActivityFilters = (next: typeof activityFilterState) => {
        router.get(logsIndex.url(), buildActivityQuery(next), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const handleSearchDebounce = useDebouncedCallback((value: string) => {
        applyAiFilters({ ...filterState, search: value });
    }, 350);

    const handleActivitySearchDebounce = useDebouncedCallback((value: string) => {
        applyActivityFilters({ ...activityFilterState, activity_search: value });
    }, 350);

    const handleFilterChange = (key: keyof typeof filterState, value: string) => {
        const next = { ...filterState, [key]: value };
        setFilterState(next);
        applyAiFilters(next);
    };

    const handleActivityFilterChange = (
        key: keyof typeof activityFilterState,
        value: string,
    ) => {
        const next = { ...activityFilterState, [key]: value };
        setActivityFilterState(next);
        applyActivityFilters(next);
    };

    const resetAiFilters = () => {
        const clean = {
            search: '',
            intent: 'all',
            status: 'all',
            direction: 'all',
            resolver: 'all',
            date_from: '',
            date_to: '',
        };
        setFilterState(clean);
        router.get(logsIndex.url(), { tab: 'ai' }, { preserveState: true, replace: true });
    };

    const resetActivityFilters = () => {
        const clean = {
            activity_search: '',
            activity_module: 'all',
            activity_severity: 'all',
            activity_user: 'all',
            activity_date_from: '',
            activity_date_to: '',
        };
        setActivityFilterState(clean);
        router.get(logsIndex.url(), { tab: 'activity' }, { preserveState: true, replace: true });
    };

    const handleExportCsv = () => {
        const query =
            tab === 'activity'
                ? buildActivityQuery(activityFilterState, false)
                : buildAiQuery(filterState, false);
        window.location.href = exportLogs.url({ query });
    };

    const isAiFiltered = Boolean(
        filterState.search ||
            filterState.intent !== 'all' ||
            filterState.status !== 'all' ||
            filterState.direction !== 'all' ||
            filterState.resolver !== 'all' ||
            filterState.date_from ||
            filterState.date_to,
    );

    const isActivityFiltered = Boolean(
        activityFilterState.activity_search ||
            activityFilterState.activity_module !== 'all' ||
            activityFilterState.activity_severity !== 'all' ||
            activityFilterState.activity_user !== 'all' ||
            activityFilterState.activity_date_from ||
            activityFilterState.activity_date_to,
    );

    return (
        <>
            <Head title="Log Sistem" />
            <div className="flex flex-col gap-6 p-4 md:p-6">
                {/* Header & Export */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <Heading
                        title="Log Sistem"
                        description="Pantau analitik AI, percakapan WhatsApp, dan riwayat aktivitas pengguna."
                    />
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleExportCsv}
                        className="w-fit shrink-0"
                    >
                        <Download className="mr-2 h-4 w-4" />
                        Export CSV
                    </Button>
                </div>

                {/* Tab Switcher */}
                <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/30 p-1.5">
                    <button
                        type="button"
                        onClick={() => switchTab('ai')}
                        className={cn(
                            'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-all',
                            tab === 'ai'
                                ? 'bg-background text-foreground shadow-xs ring-1 ring-border'
                                : 'text-muted-foreground hover:bg-background/60 hover:text-foreground',
                        )}
                    >
                        <BrainCircuit className="h-4 w-4" />
                        <span>Log AI &amp; WhatsApp</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => switchTab('activity')}
                        className={cn(
                            'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-all',
                            tab === 'activity'
                                ? 'bg-background text-foreground shadow-xs ring-1 ring-border'
                                : 'text-muted-foreground hover:bg-background/60 hover:text-foreground',
                        )}
                    >
                        <Activity className="h-4 w-4" />
                        <span>Aktivitas Sistem</span>
                    </button>
                </div>

                {tab === 'ai' ? (
                    <>
                        {/* 4 AI & System Metrics KPI Cards */}
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <Card>
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Akurasi NLP
                                    </CardTitle>
                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
                                        <BrainCircuit className="h-4 w-4" />
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    <div className="font-mono text-2xl font-bold">
                                        {academicMetrics.avgConfidence}%
                                    </div>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Rata-rata confidence score NLP
                                    </p>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Otonomi Sistem
                                    </CardTitle>
                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                                        <ShieldCheck className="h-4 w-4" />
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    <div className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                        {academicMetrics.autonomyRate}%
                                    </div>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Pesan selesai otomatis tanpa admin
                                    </p>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Efisiensi Token
                                    </CardTitle>
                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                                        <Zap className="h-4 w-4" />
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    <div className="font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
                                        ~{academicMetrics.savedTokens.toLocaleString('id-ID')}
                                    </div>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Estimasi token LLM dihemat
                                    </p>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Pesan Masuk
                                    </CardTitle>
                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                                        <MessageSquare className="h-4 w-4" />
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    <div className="font-mono text-2xl font-bold">
                                        {academicMetrics.totalInbound.toLocaleString('id-ID')}
                                    </div>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Total pesan pelanggan dievaluasi
                                    </p>
                                </CardContent>
                            </Card>
                        </div>

                        {/* 2 Pie Charts */}
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                            <Card>
                                <CardHeader>
                                    <CardTitle className="text-base">Distribusi Topik</CardTitle>
                                    <CardDescription>
                                        Klik grafik untuk memfilter tabel.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="h-[280px]">
                                    {intentStats.length > 0 ? (
                                        <ResponsiveContainer width="100%" height={260}>
                                            <PieChart>
                                                <Pie
                                                    data={mappedIntentStats}
                                                    cx="50%"
                                                    cy="45%"
                                                    innerRadius={56}
                                                    outerRadius={84}
                                                    paddingAngle={4}
                                                    dataKey="value"
                                                    onClick={(entry: any) =>
                                                        entry?.originalName &&
                                                        handleFilterChange(
                                                            'intent',
                                                            entry.originalName,
                                                        )
                                                    }
                                                    className="cursor-pointer"
                                                >
                                                    {mappedIntentStats.map((_, index) => (
                                                        <Cell
                                                            key={`intent-${index}`}
                                                            fill={COLORS[index % COLORS.length]}
                                                        />
                                                    ))}
                                                </Pie>
                                                <RechartsTooltip
                                                    contentStyle={{
                                                        backgroundColor: 'var(--popover)',
                                                        borderColor: 'var(--border)',
                                                        borderRadius: '0.5rem',
                                                        fontSize: '0.75rem',
                                                    }}
                                                    itemStyle={{
                                                        color: 'var(--popover-foreground)',
                                                    }}
                                                    formatter={(value: any) => [
                                                        `${value} Pesan`,
                                                        'Jumlah',
                                                    ]}
                                                />
                                                <Legend
                                                    verticalAlign="bottom"
                                                    height={36}
                                                    wrapperStyle={{ fontSize: '0.75rem' }}
                                                />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    ) : (
                                        <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                                            Belum ada data klasifikasi pada rentang ini.
                                        </div>
                                    )}
                                </CardContent>
                            </Card>

                            <Card>
                                <CardHeader>
                                    <CardTitle className="text-base">Resolusi Beban Kerja</CardTitle>
                                    <CardDescription>
                                        Perbandingan penanganan NLP, LLM, dan admin.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="h-[280px]">
                                    {sourceStats.length > 0 ? (
                                        <ResponsiveContainer width="100%" height={260}>
                                            <PieChart>
                                                <Pie
                                                    data={mappedSourceStats}
                                                    cx="50%"
                                                    cy="45%"
                                                    innerRadius={56}
                                                    outerRadius={84}
                                                    paddingAngle={4}
                                                    dataKey="value"
                                                    onClick={(entry: any) =>
                                                        entry?.originalName &&
                                                        handleFilterChange(
                                                            'resolver',
                                                            entry.originalName,
                                                        )
                                                    }
                                                    className="cursor-pointer"
                                                >
                                                    {mappedSourceStats.map((_, index) => (
                                                        <Cell
                                                            key={`source-${index}`}
                                                            fill={
                                                                COLORS[
                                                                    (index + 1) % COLORS.length
                                                                ]
                                                            }
                                                        />
                                                    ))}
                                                </Pie>
                                                <RechartsTooltip
                                                    contentStyle={{
                                                        backgroundColor: 'var(--popover)',
                                                        borderColor: 'var(--border)',
                                                        borderRadius: '0.5rem',
                                                        fontSize: '0.75rem',
                                                    }}
                                                    itemStyle={{
                                                        color: 'var(--popover-foreground)',
                                                    }}
                                                    formatter={(value: any) => [
                                                        `${value} Pesan`,
                                                        'Jumlah',
                                                    ]}
                                                />
                                                <Legend
                                                    verticalAlign="bottom"
                                                    height={36}
                                                    wrapperStyle={{ fontSize: '0.75rem' }}
                                                />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    ) : (
                                        <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                                            Belum ada data resolusi pada rentang ini.
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>

                        {/* AI Filter Bar */}
                        <div className="flex flex-col gap-3 rounded-xl border bg-card p-3.5 shadow-xs">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
                                    <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        placeholder="Cari pesan, pengirim, atau nomor HP..."
                                        className="bg-background pl-9"
                                        value={filterState.search}
                                        onChange={(e) => {
                                            setFilterState((prev) => ({
                                                ...prev,
                                                search: e.target.value,
                                            }));
                                            handleSearchDebounce(e.target.value);
                                        }}
                                    />
                                </div>

                                <Select
                                    value={filterState.direction}
                                    onValueChange={(val) =>
                                        handleFilterChange('direction', val)
                                    }
                                >
                                    <SelectTrigger className="w-full bg-background sm:w-[155px]">
                                        <SelectValue placeholder="Arah Pesan" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Semua Arah</SelectItem>
                                        <SelectItem value="inbound">Pesan Masuk</SelectItem>
                                        <SelectItem value="outbound">Pesan Keluar</SelectItem>
                                    </SelectContent>
                                </Select>

                                <Select
                                    value={filterState.resolver}
                                    onValueChange={(val) =>
                                        handleFilterChange('resolver', val)
                                    }
                                >
                                    <SelectTrigger className="w-full bg-background sm:w-[165px]">
                                        <SelectValue placeholder="Ditangani Oleh" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Semua Penangan</SelectItem>
                                        <SelectItem value="nlp_model">NLP Klasifikasi</SelectItem>
                                        <SelectItem value="llm_model">LLM Generatif</SelectItem>
                                        <SelectItem value="human">Manusia Admin</SelectItem>
                                        <SelectItem value="system">System</SelectItem>
                                        <SelectItem value="pending">Menunggu Antrean</SelectItem>
                                    </SelectContent>
                                </Select>

                                <Select
                                    value={filterState.intent}
                                    onValueChange={(val) =>
                                        handleFilterChange('intent', val)
                                    }
                                >
                                    <SelectTrigger className="w-full bg-background sm:w-[150px]">
                                        <SelectValue placeholder="Semua Intent" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Semua Intent</SelectItem>
                                        <SelectItem value="tanya_status">Tanya Status</SelectItem>
                                        <SelectItem value="setuju">Setuju Servis</SelectItem>
                                        <SelectItem value="batal">Batal Servis</SelectItem>
                                        <SelectItem value="lainnya">Lainnya</SelectItem>
                                    </SelectContent>
                                </Select>

                                <Select
                                    value={filterState.status}
                                    onValueChange={(val) =>
                                        handleFilterChange('status', val)
                                    }
                                >
                                    <SelectTrigger className="w-full bg-background sm:w-[185px]">
                                        <SelectValue placeholder="Semua Status" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Semua Status</SelectItem>
                                        <SelectItem value="analyzing">Menganalisa</SelectItem>
                                        <SelectItem value="processed">Diproses</SelectItem>
                                        <SelectItem value="db_fallback_triggered">Fallback DB</SelectItem>
                                        <SelectItem value="merged_into_burst">Tergabung</SelectItem>
                                        <SelectItem value="handoff_triggered">Butuh Admin</SelectItem>
                                        <SelectItem value="muted_waiting_for_admin">Menunggu Admin</SelectItem>
                                        <SelectItem value="muted_due_to_admin_activity">Admin Aktif</SelectItem>
                                        <SelectItem value="manual_reply">Balasan Admin</SelectItem>
                                        <SelectItem value="notification">Notifikasi Sistem</SelectItem>
                                        <SelectItem value="test_message">Tes Gateway</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5 border-t pt-2.5">
                                <span className="text-xs font-medium text-muted-foreground">
                                    Rentang Tanggal:
                                </span>
                                <Input
                                    type="date"
                                    value={filterState.date_from}
                                    onChange={(e) =>
                                        handleFilterChange('date_from', e.target.value)
                                    }
                                    className="h-8 w-[150px] bg-background text-xs"
                                />
                                <span className="text-xs text-muted-foreground">s/d</span>
                                <Input
                                    type="date"
                                    value={filterState.date_to}
                                    onChange={(e) =>
                                        handleFilterChange('date_to', e.target.value)
                                    }
                                    className="h-8 w-[150px] bg-background text-xs"
                                />

                                {isAiFiltered && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={resetAiFilters}
                                        className="ml-auto h-8 text-xs text-muted-foreground hover:text-foreground"
                                    >
                                        <FilterX className="mr-1.5 h-3.5 w-3.5" />
                                        Reset Filter
                                    </Button>
                                )}
                            </div>
                        </div>

                        {/* AI Log Table */}
                        <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
                            <LogTable logs={logs} />
                        </div>
                    </>
                ) : (
                    <>
                        {/* 4 Audit Trail KPI Cards */}
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <Card>
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Hari Ini
                                    </CardTitle>
                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-100 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400">
                                        <Activity className="h-4 w-4" />
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    <div className="font-mono text-2xl font-bold">
                                        {activitySummary.total_today}
                                    </div>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Aktivitas tercatat hari ini
                                    </p>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        7 Hari Terakhir
                                    </CardTitle>
                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
                                        <CalendarDays className="h-4 w-4" />
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    <div className="font-mono text-2xl font-bold">
                                        {activitySummary.total_7d}
                                    </div>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Total jejak audit pekan ini
                                    </p>
                                </CardContent>
                            </Card>

                            <Card
                                className={cn(
                                    'cursor-pointer transition-all hover:border-amber-400',
                                    activityFilterState.activity_severity === 'warning' &&
                                        'border-amber-500 ring-1 ring-amber-500/40',
                                )}
                                onClick={() =>
                                    handleActivityFilterChange(
                                        'activity_severity',
                                        activityFilterState.activity_severity === 'warning'
                                            ? 'all'
                                            : 'warning',
                                    )
                                }
                            >
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Aksi Sensitif
                                    </CardTitle>
                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                                        <AlertTriangle className="h-4 w-4" />
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    <div className="font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
                                        {activitySummary.sensitive_count}
                                    </div>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Peringatan &amp; kritis 30 hari
                                    </p>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Pengguna Aktif
                                    </CardTitle>
                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                                        <Users className="h-4 w-4" />
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    <div className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                        {activitySummary.active_users_today}
                                    </div>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Akun beraktivitas hari ini
                                    </p>
                                </CardContent>
                            </Card>
                        </div>

                        {/* Activity Filter Bar */}
                        <div className="flex flex-col gap-3 rounded-xl border bg-card p-3.5 shadow-xs">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
                                    <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        placeholder="Cari deskripsi, pengguna, aksi, atau IP..."
                                        className="bg-background pl-9"
                                        value={activityFilterState.activity_search}
                                        onChange={(e) => {
                                            setActivityFilterState((prev) => ({
                                                ...prev,
                                                activity_search: e.target.value,
                                            }));
                                            handleActivitySearchDebounce(e.target.value);
                                        }}
                                    />
                                </div>

                                <Select
                                    value={activityFilterState.activity_module}
                                    onValueChange={(val) =>
                                        handleActivityFilterChange('activity_module', val)
                                    }
                                >
                                    <SelectTrigger className="w-full bg-background sm:w-[170px]">
                                        <SelectValue placeholder="Semua Modul" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Semua Modul</SelectItem>
                                        {activityOptions.modules.map((mod) => (
                                            <SelectItem key={mod.value} value={mod.value}>
                                                {mod.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>

                                <Select
                                    value={activityFilterState.activity_severity}
                                    onValueChange={(val) =>
                                        handleActivityFilterChange('activity_severity', val)
                                    }
                                >
                                    <SelectTrigger className="w-full bg-background sm:w-[155px]">
                                        <SelectValue placeholder="Semua Level" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Semua Level</SelectItem>
                                        <SelectItem value="info">Info</SelectItem>
                                        <SelectItem value="warning">Peringatan</SelectItem>
                                        <SelectItem value="danger">Kritis</SelectItem>
                                    </SelectContent>
                                </Select>

                                <Select
                                    value={activityFilterState.activity_user}
                                    onValueChange={(val) =>
                                        handleActivityFilterChange('activity_user', val)
                                    }
                                >
                                    <SelectTrigger className="w-full bg-background sm:w-[180px]">
                                        <SelectValue placeholder="Semua Pengguna" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Semua Pengguna</SelectItem>
                                        {activityOptions.users.map((u) => (
                                            <SelectItem key={u.id} value={String(u.id)}>
                                                {u.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5 border-t pt-2.5">
                                <span className="text-xs font-medium text-muted-foreground">
                                    Rentang Tanggal:
                                </span>
                                <Input
                                    type="date"
                                    value={activityFilterState.activity_date_from}
                                    onChange={(e) =>
                                        handleActivityFilterChange(
                                            'activity_date_from',
                                            e.target.value,
                                        )
                                    }
                                    className="h-8 w-[150px] bg-background text-xs"
                                />
                                <span className="text-xs text-muted-foreground">s/d</span>
                                <Input
                                    type="date"
                                    value={activityFilterState.activity_date_to}
                                    onChange={(e) =>
                                        handleActivityFilterChange(
                                            'activity_date_to',
                                            e.target.value,
                                        )
                                    }
                                    className="h-8 w-[150px] bg-background text-xs"
                                />

                                {isActivityFiltered && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={resetActivityFilters}
                                        className="ml-auto h-8 text-xs text-muted-foreground hover:text-foreground"
                                    >
                                        <FilterX className="mr-1.5 h-3.5 w-3.5" />
                                        Reset Filter
                                    </Button>
                                )}
                            </div>
                        </div>

                        {/* Activity Audit Table */}
                        <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
                            <ActivityLogsTable logs={activityLogs} />
                        </div>
                    </>
                )}
            </div>
        </>
    );
}

LogList.layout = (page: React.ReactNode) => (
    <AppLayout breadcrumbs={[{ title: 'Log Sistem', href: '/logs' }]}>
        {page}
    </AppLayout>
);
