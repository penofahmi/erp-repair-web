import { LineChart } from 'lucide-react';
import {
    Table,
    TableBody,
    TableCell,
    TableFooter,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useAppSettings } from '@/hooks/use-app-settings';
import type { ProfitLossPageProps, ProfitLossReportItem } from '@/types/finance';

interface ProfitLossTableProps {
    reports: ProfitLossReportItem[];
    year: number;
    summary?: ProfitLossPageProps['summary'];
}

export function ProfitLossTable({ reports, year, summary }: ProfitLossTableProps) {
    const { formatCurrency } = useAppSettings();

    const totalService = reports.reduce((acc, curr) => acc + (curr.service_income ?? 0), 0);
    const totalSales = reports.reduce((acc, curr) => acc + (curr.sales_income ?? 0), 0);
    const totalOther = reports.reduce((acc, curr) => acc + (curr.other_income ?? 0), 0);
    const totalIncome = summary?.total_income ?? reports.reduce((acc, curr) => acc + curr.income, 0);
    const totalExpense = summary?.total_expense ?? reports.reduce((acc, curr) => acc + curr.expense, 0);
    const totalProfit = summary?.total_profit ?? totalIncome - totalExpense;
    const totalMargin =
        summary?.profit_margin ??
        (totalIncome > 0 ? Math.round((totalProfit / totalIncome) * 1000) / 10 : 0);

    if (reports.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                <LineChart className="mb-4 h-12 w-12 opacity-20" />
                <h3 className="text-base font-medium text-foreground">Belum Ada Data</h3>
                <p className="text-sm">Tidak ada transaksi yang tercatat pada tahun {year}.</p>
            </div>
        );
    }

    return (
        <div className="overflow-x-auto rounded-lg border">
            <Table>
                <TableHeader className="bg-muted/50">
                    <TableRow>
                        <TableHead className="w-[130px]">Bulan</TableHead>
                        <TableHead className="text-right whitespace-nowrap">Servis</TableHead>
                        <TableHead className="text-right whitespace-nowrap">Penjualan</TableHead>
                        <TableHead className="text-right whitespace-nowrap">Lainnya</TableHead>
                        <TableHead className="text-right whitespace-nowrap">Total Pemasukan</TableHead>
                        <TableHead className="text-right whitespace-nowrap">Pengeluaran</TableHead>
                        <TableHead className="text-right whitespace-nowrap">Laba Bersih</TableHead>
                        <TableHead className="w-[85px] text-right">Margin</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {reports.map((item) => {
                        const margin =
                            item.income > 0 ? ((item.profit / item.income) * 100).toFixed(1) : null;
                        const isEmptyMonth = item.income === 0 && item.expense === 0;

                        return (
                            <TableRow
                                key={item.month_number}
                                className={isEmptyMonth ? 'text-muted-foreground/70' : undefined}
                            >
                                <TableCell className="text-sm font-medium">{item.month}</TableCell>
                                <TableCell className="text-right font-mono text-xs text-sky-700 dark:text-sky-400">
                                    {item.service_income > 0 ? formatCurrency(item.service_income) : '—'}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs text-violet-700 dark:text-violet-400">
                                    {item.sales_income > 0 ? formatCurrency(item.sales_income) : '—'}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs text-muted-foreground">
                                    {item.other_income > 0 ? formatCurrency(item.other_income) : '—'}
                                </TableCell>
                                <TableCell className="text-right font-mono text-sm font-medium text-emerald-600 dark:text-emerald-400">
                                    {formatCurrency(item.income)}
                                </TableCell>
                                <TableCell className="text-right font-mono text-sm text-rose-600 dark:text-rose-400">
                                    {formatCurrency(item.expense)}
                                </TableCell>
                                <TableCell
                                    className={`text-right font-mono text-sm font-semibold ${
                                        item.profit > 0
                                            ? 'text-indigo-600 dark:text-indigo-400'
                                            : item.profit < 0
                                              ? 'text-rose-600 dark:text-rose-400'
                                              : 'text-muted-foreground'
                                    }`}
                                >
                                    {formatCurrency(item.profit)}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs text-muted-foreground">
                                    {margin !== null ? `${margin}%` : '—'}
                                </TableCell>
                            </TableRow>
                        );
                    })}
                </TableBody>
                <TableFooter className="bg-muted/60 font-bold">
                    <TableRow>
                        <TableCell className="text-sm font-bold text-foreground">
                            TOTAL {year}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-bold text-sky-700 dark:text-sky-400">
                            {formatCurrency(totalService)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-bold text-violet-700 dark:text-violet-400">
                            {formatCurrency(totalSales)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-bold text-muted-foreground">
                            {formatCurrency(totalOther)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(totalIncome)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm font-bold text-rose-700 dark:text-rose-400">
                            {formatCurrency(totalExpense)}
                        </TableCell>
                        <TableCell
                            className={`text-right font-mono text-sm font-bold ${
                                totalProfit >= 0
                                    ? 'text-indigo-700 dark:text-indigo-400'
                                    : 'text-rose-700 dark:text-rose-400'
                            }`}
                        >
                            {formatCurrency(totalProfit)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-bold text-foreground">
                            {totalIncome > 0 ? `${totalMargin}%` : '—'}
                        </TableCell>
                    </TableRow>
                </TableFooter>
            </Table>
        </div>
    );
}
