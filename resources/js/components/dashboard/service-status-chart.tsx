import * as React from "react";
import { Pie, PieChart, Cell } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { PieChart as PieChartIcon } from "lucide-react";

interface ServiceChartData {
    status: string;
    count: number;
}

const STATUS_META: Record<string, { label: string; color: string }> = {
    waiting_checking: { label: "Menunggu Dicek", color: "#ec4899" },
    waiting_approval: { label: "Menunggu Konfirmasi", color: "#f97316" },
    approved: { label: "Disetujui", color: "#14b8a6" },
    in_progress: { label: "Sedang Diperbaiki", color: "#2563eb" },
    completed: { label: "Siap Diambil", color: "#10b981" },
    taken: { label: "Sudah Diambil", color: "#059669" },
    cancelled: { label: "Dibatalkan", color: "#ef4444" },
    returned: { label: "Dikembalikan", color: "#64748b" },
};

const chartConfig = Object.fromEntries(
    Object.entries(STATUS_META).map(([key, val]) => [key, val])
);

export function ServiceStatusChart({ data = [] }: { data: ServiceChartData[] }) {
    const formattedData = React.useMemo(
        () =>
            data
                .filter((item) => item.count > 0)
                .map((item) => ({
                    ...item,
                    label: STATUS_META[item.status]?.label || item.status,
                    fill: STATUS_META[item.status]?.color || "#94a3b8",
                })),
        [data]
    );

    const totalServices = React.useMemo(
        () => formattedData.reduce((acc, curr) => acc + curr.count, 0),
        [formattedData]
    );

    return (
        <Card className="flex flex-col h-full shadow-sm border-slate-200/80 dark:border-slate-800">
            <CardHeader className="pb-2">
                <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                    <PieChartIcon className="w-4 h-4 text-primary" />
                    Distribusi Status Servis
                </CardTitle>
                <CardDescription className="text-xs">
                    Komposisi seluruh tiket servis aktif & riwayat ({totalServices} total nota)
                </CardDescription>
            </CardHeader>

            <CardContent className="flex-1 flex flex-col justify-between gap-4 pt-2">
                {totalServices === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center py-10 text-center text-muted-foreground">
                        <PieChartIcon className="h-10 w-10 mb-2 opacity-20" />
                        <span className="text-sm">Belum ada data servis tercatat.</span>
                    </div>
                ) : (
                    <>
                        <div className="relative mx-auto w-full max-w-[220px]">
                            <ChartContainer
                                config={chartConfig}
                                className="mx-auto aspect-square max-h-[210px]"
                            >
                                <PieChart>
                                    <ChartTooltip
                                        cursor={false}
                                        content={<ChartTooltipContent hideLabel />}
                                    />
                                    <Pie
                                        data={formattedData}
                                        dataKey="count"
                                        nameKey="status"
                                        innerRadius={58}
                                        outerRadius={86}
                                        strokeWidth={3}
                                    >
                                        {formattedData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={entry.fill} />
                                        ))}
                                    </Pie>
                                </PieChart>
                            </ChartContainer>
                            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                                <span className="text-2xl font-black text-foreground">
                                    {totalServices}
                                </span>
                                <span className="text-xs text-muted-foreground">Total Nota</span>
                            </div>
                        </div>

                        {/* Legend Terstruktur */}
                        <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-3 border-t border-border/60 text-xs">
                            {formattedData.map((item) => (
                                <div key={item.status} className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span
                                            className="w-2.5 h-2.5 rounded-full shrink-0"
                                            style={{ backgroundColor: item.fill }}
                                        />
                                        <span className="truncate text-muted-foreground">
                                            {item.label}
                                        </span>
                                    </div>
                                    <span className="font-mono font-bold text-foreground shrink-0">
                                        {item.count}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </CardContent>
        </Card>
    );
}
