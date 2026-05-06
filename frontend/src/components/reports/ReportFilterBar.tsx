import { useState, useEffect } from 'react';
import { format, startOfMonth, endOfMonth, addMonths, subMonths } from 'date-fns';
import { Filter, RefreshCw, Search, X, Calendar as CalendarIcon, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { DateRange } from 'react-day-picker';

export type FilterMode = 'current' | 'month' | 'custom';

interface ReportFilterBarProps {
    onRefresh?: () => void;
    loading?: boolean;

    // Filter Mode
    filterMode?: FilterMode;
    onFilterModeChange?: (mode: FilterMode) => void;

    // Date Filter (Single)
    date?: Date;
    onDateChange?: (date: Date) => void;

    // Date Range Filter
    dateRange?: DateRange;
    onDateRangeChange?: (range: DateRange | undefined) => void;

    showDate?: boolean;

    // Shift Filter (Single)
    shift?: string;
    onShiftChange?: (shift: string) => void;
    showShift?: boolean;

    // Shift Filter (Multi-select)
    shifts?: string[];
    onShiftsChange?: (shifts: string[]) => void;
    showMultiShift?: boolean;
    availableShifts?: string[];

    // Search Filter
    searchTerm?: string;
    onSearchChange?: (term: string) => void;
    searchPlaceholder?: string;
    showSearch?: boolean;

    // Loom Filter (multi-select)
    loomNos?: number[];
    onLoomNosChange?: (loomNos: number[]) => void;
    showLoom?: boolean;
    availableLooms?: number[];

    // Shed Filter (multi-select)
    sheds?: string[];
    onShedsChange?: (sheds: string[]) => void;
    showShed?: boolean;
    availableSheds?: string[];

    // Extra custom filters
    extraFilters?: React.ReactNode;
}

export function ReportFilterBar({
    onRefresh,
    loading = false,
    filterMode = 'current',
    onFilterModeChange,
    date,
    onDateChange,
    dateRange,
    onDateRangeChange,
    showDate = true,
    shift,
    onShiftChange,
    showShift = false,
    shifts,
    onShiftsChange,
    showMultiShift = false,
    availableShifts = ['A', 'B', 'C'],
    searchTerm,
    onSearchChange,
    searchPlaceholder = "Search...",
    showSearch = false,
    loomNos,
    onLoomNosChange,
    showLoom = false,
    availableLooms = [],
    sheds,
    onShedsChange,
    showShed = false,
    availableSheds = [],
    extraFilters,
    className,
}: ReportFilterBarProps & { className?: string }) {

    // Loom multi-select toggle
    const toggleLoom = (loomNo: number) => {
        if (!onLoomNosChange || !loomNos) return;
        onLoomNosChange(
            loomNos.includes(loomNo)
                ? loomNos.filter(l => l !== loomNo)
                : [...loomNos, loomNo]
        );
    };

    // Shed multi-select toggle
    const toggleShed = (shed: string) => {
        if (!onShedsChange || !sheds) return;
        onShedsChange(
            sheds.includes(shed)
                ? sheds.filter(s => s !== shed)
                : [...sheds, shed]
        );
    };

    // Shift multi-select toggle
    const toggleShift = (s: string) => {
        if (!onShiftsChange || !shifts) return;
        onShiftsChange(
            shifts.includes(s)
                ? shifts.filter(sh => sh !== s)
                : [...shifts, s]
        );
    };

    // Month Navigation for 'month' mode
    const handleMonthChange = (direction: 'prev' | 'next') => {
        if (!date || !onDateChange) return;
        const newDate = direction === 'prev' ? subMonths(date, 1) : addMonths(date, 1);
        onDateChange(newDate);
    };

    return (
        <div className={cn("flex flex-col lg:flex-row flex-wrap gap-3 items-end lg:items-center print:hidden", className)}>

            {/* Filter Mode Selector */}
            {onFilterModeChange && (
                <Select value={filterMode} onValueChange={(v) => onFilterModeChange(v as FilterMode)}>
                    <SelectTrigger className="w-[130px] h-9">
                        <SelectValue placeholder="Mode" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="current">Current</SelectItem>
                        <SelectItem value="month">Monthwise</SelectItem>
                        <SelectItem value="custom">Customize</SelectItem>
                    </SelectContent>
                </Select>
            )}

            {/* Date Pickers based on Mode */}
            {showDate && (
                <div className="flex items-center gap-2">
                    {filterMode === 'current' && date && onDateChange && (
                        <div className="flex items-center gap-2 bg-card p-1 rounded-md border shadow-sm h-9">
                            <input
                                type="date"
                                className="bg-transparent text-sm border-none focus:ring-0 p-1 outline-none h-full"
                                value={format(date, 'yyyy-MM-dd')}
                                onChange={(e) => e.target.value && onDateChange(new Date(e.target.value))}
                            />
                        </div>
                    )}

                    {filterMode === 'month' && date && onDateChange && (
                        <div className="flex items-center gap-1 bg-card rounded-md border shadow-sm px-2 h-9">
                            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleMonthChange('prev')}>
                                <ChevronLeft className="h-4 w-4" />
                            </Button>
                            <span className="text-sm font-medium w-[100px] text-center">
                                {format(date, 'MMMM yyyy')}
                            </span>
                            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleMonthChange('next')}>
                                <ChevronRight className="h-4 w-4" />
                            </Button>
                        </div>
                    )}

                    {filterMode === 'custom' && onDateRangeChange && (
                        <div className={cn("grid gap-2")}>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button
                                        id="date"
                                        variant={"outline"}
                                        className={cn(
                                            "w-[240px] justify-start text-left font-normal h-9",
                                            !dateRange && "text-muted-foreground"
                                        )}
                                    >
                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                        {dateRange?.from ? (
                                            dateRange.to ? (
                                                <>
                                                    {format(dateRange.from, "LLL dd, y")} -{" "}
                                                    {format(dateRange.to, "LLL dd, y")}
                                                </>
                                            ) : (
                                                format(dateRange.from, "LLL dd, y")
                                            )
                                        ) : (
                                            <span>Pick a date range</span>
                                        )}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar
                                        initialFocus
                                        mode="range"
                                        defaultMonth={dateRange?.from}
                                        selected={dateRange}
                                        onSelect={onDateRangeChange}
                                        numberOfMonths={2}
                                    />
                                </PopoverContent>
                            </Popover>
                        </div>
                    )}
                </div>
            )}

            {/* Shift Selector (Hide in Month/Custom mode usually? Or keep it?) -> Keeping it for now */}
            {showShift && onShiftChange && !showMultiShift && (
                <Select value={shift || 'All'} onValueChange={onShiftChange}>
                    <SelectTrigger className="w-[100px] h-9">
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

            {/* Shift Multi-Select */}
            {showMultiShift && onShiftsChange && availableShifts.length > 0 && (
                <Popover>
                    <PopoverTrigger asChild>
                        <Button variant="outline" size="sm" className="h-9 min-w-[120px] justify-between">
                            {shifts && shifts.length > 0
                                ? `${shifts.length} Shift${shifts.length > 1 ? 's' : ''}`
                                : 'All Shifts'}
                            <ChevronsUpDown className="ml-1 h-3 w-3 opacity-50" />
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[200px] p-2" align="start">
                        <div className="flex items-center justify-between mb-2 px-1">
                            <span className="text-xs font-medium text-muted-foreground">Select Shifts</span>
                            {shifts && shifts.length > 0 && (
                                <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => onShiftsChange([])}>
                                    Clear
                                </Button>
                            )}
                        </div>
                        <ScrollArea className="h-[200px]">
                            <div className="space-y-1">
                                {availableShifts.map(s => (
                                    <label key={s} className="flex items-center gap-2 px-2 py-1.5 rounded-sm hover:bg-accent cursor-pointer text-sm">
                                        <Checkbox
                                            checked={shifts?.includes(s) ?? false}
                                            onCheckedChange={() => toggleShift(s)}
                                        />
                                        Shift {s}
                                    </label>
                                ))}
                            </div>
                        </ScrollArea>
                    </PopoverContent>
                </Popover>
            )}

            {/* Loom Multi-Select */}
            {showLoom && onLoomNosChange && availableLooms.length > 0 && (
                <Popover>
                    <PopoverTrigger asChild>
                        <Button variant="outline" size="sm" className="h-9 min-w-[120px] justify-between">
                            {loomNos && loomNos.length > 0
                                ? `${loomNos.length} Loom${loomNos.length > 1 ? 's' : ''}`
                                : 'All Looms'}
                            <ChevronsUpDown className="ml-1 h-3 w-3 opacity-50" />
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[200px] p-2" align="start">
                        <div className="flex items-center justify-between mb-2 px-1">
                            <span className="text-xs font-medium text-muted-foreground">Select Looms</span>
                            {loomNos && loomNos.length > 0 && (
                                <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => onLoomNosChange([])}>
                                    Clear
                                </Button>
                            )}
                        </div>
                        <ScrollArea className="h-[200px]">
                            <div className="space-y-1">
                                {availableLooms.map(loom => (
                                    <label key={loom} className="flex items-center gap-2 px-2 py-1.5 rounded-sm hover:bg-accent cursor-pointer text-sm">
                                        <Checkbox
                                            checked={loomNos?.includes(loom) ?? false}
                                            onCheckedChange={() => toggleLoom(loom)}
                                        />
                                        Loom {loom}
                                    </label>
                                ))}
                            </div>
                        </ScrollArea>
                    </PopoverContent>
                </Popover>
            )}

            {/* Shed Multi-Select */}
            {showShed && onShedsChange && availableSheds.length > 0 && (
                <Popover>
                    <PopoverTrigger asChild>
                        <Button variant="outline" size="sm" className="h-9 min-w-[120px] justify-between">
                            {sheds && sheds.length > 0
                                ? `${sheds.length} Shed${sheds.length > 1 ? 's' : ''}`
                                : 'All Sheds'}
                            <ChevronsUpDown className="ml-1 h-3 w-3 opacity-50" />
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[200px] p-2" align="start">
                        <div className="flex items-center justify-between mb-2 px-1">
                            <span className="text-xs font-medium text-muted-foreground">Select Sheds</span>
                            {sheds && sheds.length > 0 && (
                                <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => onShedsChange([])}>
                                    Clear
                                </Button>
                            )}
                        </div>
                        <ScrollArea className="h-[200px]">
                            <div className="space-y-1">
                                {availableSheds.map(shed => (
                                    <label key={shed} className="flex items-center gap-2 px-2 py-1.5 rounded-sm hover:bg-accent cursor-pointer text-sm">
                                        <Checkbox
                                            checked={sheds?.includes(shed) ?? false}
                                            onCheckedChange={() => toggleShed(shed)}
                                        />
                                        {shed}
                                    </label>
                                ))}
                            </div>
                        </ScrollArea>
                    </PopoverContent>
                </Popover>
            )}

            {/* Extra Filters */}
            {extraFilters}

            {/* Search Input */}
            {showSearch && onSearchChange && (
                <div className="relative w-full sm:w-[180px]">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder={searchPlaceholder}
                        value={searchTerm || ''}
                        onChange={(e) => onSearchChange(e.target.value)}
                        className="pl-8 h-9"
                    />
                </div>
            )}

            {/* Refresh Button */}
            {onRefresh && (
                <Button variant="outline" size="sm" onClick={onRefresh} disabled={loading} className="h-9 ml-auto sm:ml-0">
                    <RefreshCw className={cn("h-4 w-4 sm:mr-2", loading && "animate-spin")} />
                    <span className="hidden sm:inline">Refresh</span>
                </Button>
            )}
        </div>
    );
}
