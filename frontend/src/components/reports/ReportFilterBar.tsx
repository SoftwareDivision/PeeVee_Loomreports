import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { Filter, RefreshCw, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';

interface ReportFilterBarProps {
    onRefresh?: () => void;
    loading?: boolean;

    // Date Filter
    date?: Date;
    onDateChange?: (date: Date) => void;
    showDate?: boolean;

    // Shift Filter
    shift?: string;
    onShiftChange?: (shift: string) => void;
    showShift?: boolean;

    // Search Filter
    searchTerm?: string;
    onSearchChange?: (term: string) => void;
    searchPlaceholder?: string;
    showSearch?: boolean;
}

export function ReportFilterBar({
    onRefresh,
    loading = false,
    date,
    onDateChange,
    showDate = true,
    shift,
    onShiftChange,
    showShift = false,
    searchTerm,
    onSearchChange,
    searchPlaceholder = "Search...",
    showSearch = false,
}: ReportFilterBarProps) {
    return (
        <div className="flex flex-col sm:flex-row gap-3 items-end sm:items-center">

            {/* Search Input */}
            {showSearch && onSearchChange && (
                <div className="relative w-full sm:w-[200px]">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder={searchPlaceholder}
                        value={searchTerm || ''}
                        onChange={(e) => onSearchChange(e.target.value)}
                        className="pl-8 h-9"
                    />
                </div>
            )}

            {/* Date Picker */}
            {showDate && date && onDateChange && (
                <div className="flex items-center gap-2 bg-card p-1 rounded-md border shadow-sm">
                    <input
                        type="date"
                        className="bg-transparent text-sm border-none focus:ring-0 p-1 outline-none"
                        value={format(date, 'yyyy-MM-dd')}
                        onChange={(e) => e.target.value && onDateChange(new Date(e.target.value))}
                    />
                </div>
            )}

            {/* Shift Selector */}
            {showShift && onShiftChange && (
                <Select value={shift || 'All'} onValueChange={onShiftChange}>
                    <SelectTrigger className="w-[120px] h-9">
                        <SelectValue placeholder="Shift" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="All">All Shifts</SelectItem>
                        <SelectItem value="A">Shift A</SelectItem>
                        <SelectItem value="B">Shift B</SelectItem>
                        <SelectItem value="C">Shift C</SelectItem>
                    </SelectContent>
                </Select>
            )}

            {/* Refresh Button */}
            {onRefresh && (
                <Button variant="outline" size="sm" onClick={onRefresh} disabled={loading} className="h-9">
                    <RefreshCw className={cn("h-4 w-4 mr-2", loading && "animate-spin")} />
                    Refresh
                </Button>
            )}
        </div>
    );
}
