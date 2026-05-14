import { useState, useRef, useEffect } from 'react';
import { format, addMonths, subMonths, setMonth, setYear, addYears, subYears } from 'date-fns';
import { parseInputDate } from '@/utils/dateUtils';
import { RefreshCw, Search, Calendar as CalendarIcon, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DayPicker } from 'react-day-picker';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { DateRange } from 'react-day-picker';

export type FilterMode = 'current' | 'month' | 'custom';

const MONTH_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MONTH_FULL  = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// ─────────────────────────────────────────────────────────────────────────────
//  MonthYearPicker
//  Two-level picker: month grid (default) ↔ year grid (click the year number)
// ─────────────────────────────────────────────────────────────────────────────
function MonthYearPicker({
  value,
  onChange,
  yearRange = 12,
}: {
  value: Date;
  onChange: (d: Date) => void;
  yearRange?: number;
}) {
  const currentYear = new Date().getFullYear();
  const [viewYear, setViewYear] = useState(value.getFullYear());
  // 'months' = show month grid, 'years' = show year grid
  const [view, setView] = useState<'months' | 'years'>('months');

  // Year grid: show yearRange years ending at currentYear
  const yearStart = currentYear - yearRange + 1;
  const years = Array.from({ length: yearRange }, (_, i) => yearStart + i).reverse();

  if (view === 'years') {
    return (
      <div className="p-3 w-[220px] select-none">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold text-muted-foreground">Select Year</span>
          <button
            className="text-xs px-2 py-0.5 rounded hover:bg-accent transition-colors text-muted-foreground"
            onClick={() => setView('months')}
          >
            ← Back
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {years.map(y => {
            const selected = value.getFullYear() === y;
            return (
              <button
                key={y}
                onClick={() => {
                  setViewYear(y);
                  setView('months');
                }}
                className={cn(
                  'rounded py-1.5 text-xs font-medium transition-colors',
                  selected
                    ? 'bg-primary text-primary-foreground'
                    : 'hover:bg-accent text-foreground'
                )}
              >
                {y}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Month grid view
  return (
    <div className="p-3 w-[220px] select-none">
      {/* Year nav row — year number is clickable */}
      <div className="flex items-center justify-between mb-3">
        <button
          className="h-7 w-7 flex items-center justify-center rounded hover:bg-accent transition-colors"
          onClick={() => setViewYear(y => Math.max(y - 1, yearStart))}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          className="text-sm font-semibold px-2 py-0.5 rounded hover:bg-accent transition-colors"
          onClick={() => setView('years')}
          title="Click to pick a year"
        >
          {viewYear} ▾
        </button>
        <button
          className="h-7 w-7 flex items-center justify-center rounded hover:bg-accent transition-colors"
          onClick={() => setViewYear(y => Math.min(y + 1, currentYear))}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* 3×4 month grid */}
      <div className="grid grid-cols-3 gap-1">
        {MONTH_SHORT.map((m, i) => {
          const selected = value.getMonth() === i && value.getFullYear() === viewYear;
          return (
            <button
              key={m}
              onClick={() => onChange(new Date(viewYear, i, 1))}
              className={cn(
                'rounded py-1.5 text-xs font-medium transition-colors',
                selected
                  ? 'bg-primary text-primary-foreground'
                  : 'hover:bg-accent text-foreground'
              )}
            >
              {m}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  SmartRangeCalendar
//  A DayPicker in range mode whose caption header is clickable.
//  Clicking "December 2024" slides in an inline MonthYearPicker grid.
// ─────────────────────────────────────────────────────────────────────────────
function SmartRangeCalendar({
  selected,
  onSelect,
}: {
  selected: DateRange | undefined;
  onSelect: (range: DateRange | undefined) => void;
}) {
  const [month, setCalMonth] = useState<Date>(selected?.from ?? new Date());
  // null = normal day view, else the month whose caption was clicked
  const [pickerFor, setPickerFor] = useState<Date | null>(null);

  // Custom Caption component — needs to be defined inside so it closes over state
  function Caption({ displayMonth }: { displayMonth: Date }) {
    const isPickerOpen = pickerFor != null &&
      pickerFor.getMonth() === displayMonth.getMonth() &&
      pickerFor.getFullYear() === displayMonth.getFullYear();

    const handlePrev = () => setCalMonth(m => subMonths(m, 1));
    const handleNext = () => setCalMonth(m => addMonths(m, 1));
    const togglePicker = () =>
      setPickerFor(p => p ? null : displayMonth);

    const handleMonthYearPick = (d: Date) => {
      // Snap the viewed month to the chosen date; left calendar = chosen month
      setCalMonth(d);
      setPickerFor(null);
    };

    return (
      <div className="relative">
        {/* Caption bar */}
        <div className="flex items-center justify-between px-1 mb-1">
          <button
            className="h-7 w-7 flex items-center justify-center rounded border bg-background hover:bg-accent transition-colors"
            onClick={handlePrev}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            className="text-sm font-medium px-2 py-0.5 rounded hover:bg-accent transition-colors flex items-center gap-1"
            onClick={togglePicker}
            title="Click to pick month & year"
          >
            {format(displayMonth, 'MMMM yyyy')}
            <ChevronRight className={cn('h-3 w-3 transition-transform', isPickerOpen && 'rotate-90')} />
          </button>

          <button
            className="h-7 w-7 flex items-center justify-center rounded border bg-background hover:bg-accent transition-colors"
            onClick={handleNext}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Inline month/year picker — slides in below the caption */}
        {isPickerOpen && (
          <div className="absolute top-full left-0 right-0 z-50 bg-popover border rounded-md shadow-lg mt-1">
            <MonthYearPicker value={displayMonth} onChange={handleMonthYearPick} />
          </div>
        )}
      </div>
    );
  }

  return (
    <DayPicker
      mode="range"
      month={month}
      onMonthChange={setCalMonth}
      selected={selected}
      onSelect={onSelect}
      numberOfMonths={2}
      showOutsideDays
      className="p-3"
      classNames={{
        months: 'flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0',
        month: 'space-y-4',
        caption: 'flex justify-center pt-1 relative items-center',
        caption_label: 'text-sm font-medium',
        nav: 'hidden', // we handle nav in Caption
        nav_button: 'hidden',
        nav_button_previous: 'hidden',
        nav_button_next: 'hidden',
        table: 'w-full border-collapse space-y-1',
        head_row: 'flex',
        head_cell: 'text-muted-foreground rounded-md w-9 font-normal text-[0.8rem]',
        row: 'flex w-full mt-2',
        cell: 'h-9 w-9 text-center text-sm p-0 relative [&:has([aria-selected].day-range-end)]:rounded-r-md [&:has([aria-selected].day-outside)]:bg-accent/50 [&:has([aria-selected])]:bg-accent first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md focus-within:relative focus-within:z-20',
        day: cn(buttonVariants({ variant: 'ghost' }), 'h-9 w-9 p-0 font-normal aria-selected:opacity-100'),
        day_range_end: 'day-range-end',
        day_selected: 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground',
        day_today: 'bg-accent text-accent-foreground',
        day_outside: 'day-outside text-muted-foreground opacity-50 aria-selected:bg-accent/50 aria-selected:text-muted-foreground aria-selected:opacity-30',
        day_disabled: 'text-muted-foreground opacity-50',
        day_range_middle: 'aria-selected:bg-accent aria-selected:text-accent-foreground',
        day_hidden: 'invisible',
      }}
      components={{
        Caption: Caption as any,
      }}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  ReportFilterBar props
// ─────────────────────────────────────────────────────────────────────────────
interface ReportFilterBarProps {
  onRefresh?: () => void;
  loading?: boolean;

  filterMode?: FilterMode;
  onFilterModeChange?: (mode: FilterMode) => void;

  date?: Date;
  onDateChange?: (date: Date) => void;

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

  // Group Filter (Single)
  groupId?: number;
  onGroupIdChange?: (groupId: number | undefined) => void;
  showGroup?: boolean;

  // Group Filter (Multi)
  groupIds?: number[];
  onGroupIdsChange?: (ids: number[]) => void;
  showMultiGroup?: boolean;
  availableGroups?: { groupId: number; groupName: string }[];

  extraFilters?: React.ReactNode;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Main component
// ─────────────────────────────────────────────────────────────────────────────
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
  searchPlaceholder = 'Search...',
  showSearch = false,
  loomNos,
  onLoomNosChange,
  showLoom = false,
  availableLooms = [],
  sheds,
  onShedsChange,
  showShed = false,
  availableSheds = [],
  groupId,
  onGroupIdChange,
  showGroup = false,
  groupIds,
  onGroupIdsChange,
  showMultiGroup = false,
  availableGroups = [],
  extraFilters,
  className,
}: ReportFilterBarProps & { className?: string }) {

  // Shift multi-select toggle
  const toggleShift = (s: string) => {
    if (!onShiftsChange || !shifts) return;
    onShiftsChange(
      shifts.includes(s)
        ? shifts.filter(sh => sh !== s)
        : [...shifts, s]
    );
  };

  // Loom multi-select toggle
  const toggleLoom = (loomNo: number) => {
    if (!onLoomNosChange || !loomNos) return;
    onLoomNosChange(
      loomNos.includes(loomNo) ? loomNos.filter(l => l !== loomNo) : [...loomNos, loomNo]
    );
  };

  // Shed multi-select toggle
  const toggleShed = (shed: string) => {
    if (!onShedsChange || !sheds) return;
    onShedsChange(
      sheds.includes(shed) ? sheds.filter(s => s !== shed) : [...sheds, shed]
    );
  };
  
  // Group multi-select toggle
  const toggleGroup = (id: number) => {
    if (!onGroupIdsChange || !groupIds) return;
    onGroupIdsChange(
      groupIds.includes(id) ? groupIds.filter(g => g !== id) : [...groupIds, id]
    );
  };

  return (
    <div className={cn('flex flex-col lg:flex-row flex-wrap gap-3 items-end lg:items-center print:hidden', className)}>

      {/* ── Filter Mode Selector ── */}
      {onFilterModeChange && (
        <Select value={filterMode} onValueChange={(v) => onFilterModeChange(v as FilterMode)}>
          <SelectTrigger className="w-full sm:w-[130px] h-10 border-none shadow-[0_4px_15px_rgb(0,0,0,0.03)] bg-white/70 backdrop-blur-sm rounded-xl">
            <SelectValue placeholder="Mode" />
          </SelectTrigger>
          <SelectContent className="rounded-xl border-none shadow-xl">
            <SelectItem value="current">Current</SelectItem>
            <SelectItem value="month">Monthwise</SelectItem>
            <SelectItem value="custom">Customize</SelectItem>
          </SelectContent>
        </Select>
      )}

      {/* ── Date Pickers ── */}
      {showDate && (
        <div className="flex items-center gap-2">

          {/* CURRENT mode — native date input */}
          {filterMode === 'current' && date && onDateChange && (
            <div className="flex items-center gap-2 bg-white/70 backdrop-blur-sm px-3 py-1 rounded-xl border-none shadow-[0_4px_15px_rgb(0,0,0,0.03)] h-10">
              <CalendarIcon className="h-4 w-4 text-slate-400" />
              <input
                type="date"
                className="bg-transparent text-sm border-none focus:ring-0 p-1 outline-none h-full font-semibold text-slate-700"
                value={format(date, 'yyyy-MM-dd')}
                onChange={(e) => e.target.value && onDateChange(parseInputDate(e.target.value))}
              />
            </div>
          )}

          {/* MONTH mode — MonthYearPicker */}
          {filterMode === 'month' && date && onDateChange && (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="h-10 min-w-[160px] justify-between font-bold border-none shadow-[0_4px_15px_rgb(0,0,0,0.03)] bg-white/70 backdrop-blur-sm rounded-xl text-slate-700 hover:bg-white transition-all">
                  <CalendarIcon className="mr-2 h-4 w-4 text-slate-400" />
                  <span>{format(date, 'MMMM yyyy')}</span>
                  <ChevronRight className="ml-2 h-3 w-3 text-slate-400" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0 border-none shadow-2xl rounded-2xl" align="start">
                <MonthYearPicker value={date} onChange={(d) => onDateChange(d)} />
              </PopoverContent>
            </Popover>
          )}

          {/* CUSTOM mode — range calendar */}
          {filterMode === 'custom' && onDateRangeChange && (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    'w-full sm:w-[280px] justify-start text-left font-bold h-10 border-none shadow-[0_4px_15px_rgb(0,0,0,0.03)] bg-white/70 backdrop-blur-sm rounded-xl text-slate-700 hover:bg-white transition-all',
                    !dateRange && 'text-slate-400'
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4 text-slate-400" />
                  {dateRange?.from ? (
                    dateRange.to ? (
                      <span className="truncate">
                        {format(dateRange.from, 'dd MMM yyyy')} – {format(dateRange.to, 'dd MMM yyyy')}
                      </span>
                    ) : (
                      format(dateRange.from, 'dd MMM yyyy')
                    )
                  ) : (
                    <span>Pick a date range</span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0 border-none shadow-2xl rounded-2xl overflow-visible" align="start">
                <SmartRangeCalendar
                  selected={dateRange}
                  onSelect={onDateRangeChange}
                />
              </PopoverContent>
            </Popover>
          )}
        </div>
      )}

      {/* ── Shift Selector (Single) ── */}
      {showShift && onShiftChange && !showMultiShift && (
        <Select value={shift || 'All'} onValueChange={onShiftChange}>
          <SelectTrigger className="w-full sm:w-[120px] h-10 border-none shadow-[0_4px_15px_rgb(0,0,0,0.03)] bg-white/70 backdrop-blur-sm rounded-xl font-bold text-slate-700">
            <SelectValue placeholder="Shift" />
          </SelectTrigger>
          <SelectContent className="rounded-xl border-none shadow-xl">
            <SelectItem value="All">All Shifts</SelectItem>
            <SelectItem value="A">Shift A</SelectItem>
            <SelectItem value="B">Shift B</SelectItem>
            <SelectItem value="C">Shift C</SelectItem>
          </SelectContent>
        </Select>
      )}

      {/* ── Group Multi-Select ── */}
      {showMultiGroup && onGroupIdsChange && availableGroups.length > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-10 min-w-[140px] justify-between border-none shadow-[0_4px_15px_rgb(0,0,0,0.03)] bg-white/70 backdrop-blur-sm rounded-xl font-bold text-slate-700 hover:bg-white transition-all">
              <div className="flex items-center gap-2 overflow-hidden">
                <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="truncate">
                  {groupIds && groupIds.length > 0
                    ? groupIds.length === 1 
                      ? availableGroups.find(g => g.groupId === groupIds[0])?.groupName || "1 Group"
                      : `${groupIds.length} Groups`
                    : 'All Groups'}
                </span>
              </div>
              <ChevronsUpDown className="ml-1 h-3 w-3 opacity-50 shrink-0" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[240px] p-2 border-none shadow-2xl rounded-2xl bg-white/95 backdrop-blur-md" align="start">
            <div className="flex items-center justify-between mb-2 px-2 py-1 border-b border-slate-100">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Loom Groups</span>
              {groupIds && groupIds.length > 0 && (
                <Button variant="ghost" size="sm" className="h-6 px-2 text-[10px] font-bold text-primary hover:text-primary hover:bg-primary/5" onClick={() => onGroupIdsChange([])}>
                  Clear Selection
                </Button>
              )}
            </div>
            <ScrollArea className="h-[250px] pr-2">
              <div className="space-y-0.5 p-1">
                {availableGroups.map(group => (
                  <label key={group.groupId} className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-xl cursor-pointer text-sm font-semibold transition-all group",
                    groupIds?.includes(group.groupId) 
                      ? "bg-primary/5 text-primary" 
                      : "hover:bg-slate-50 text-slate-600"
                  )}>
                    <div className={cn(
                      "w-4 h-4 rounded border flex items-center justify-center transition-all",
                      groupIds?.includes(group.groupId)
                        ? "bg-primary border-primary"
                        : "border-slate-300 group-hover:border-primary/50"
                    )}>
                      <Checkbox
                        checked={groupIds?.includes(group.groupId) ?? false}
                        onCheckedChange={() => toggleGroup(group.groupId)}
                        className="hidden" // use custom box
                      />
                      {groupIds?.includes(group.groupId) && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                    </div>
                    <div className="flex flex-col">
                      <span>{group.groupName}</span>
                      {/* Optional: show loom ranges if needed */}
                    </div>
                  </label>
                ))}
              </div>
            </ScrollArea>
          </PopoverContent>
        </Popover>
      )}

      {/* ── Shift Selector (Multi) ── */}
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

      {/* ── Loom Multi-Select ── */}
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

      {/* ── Shed Multi-Select ── */}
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

      {/* ── Extra Filters ── */}
      {extraFilters}

      {/* ── Search Input ── */}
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

      {/* ── Refresh Button ── */}
      {onRefresh && (
        <Button 
          variant="outline" 
          onClick={onRefresh} 
          disabled={loading} 
          className="h-10 min-w-[110px] ml-auto sm:ml-0 border-none shadow-[0_4px_15px_rgb(0,0,0,0.03)] bg-primary text-primary-foreground hover:bg-primary/90 hover:scale-105 active:scale-95 transition-all rounded-xl font-bold"
        >
          <RefreshCw className={cn('h-4 w-4 sm:mr-2', loading && 'animate-spin')} />
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      )}
    </div>
  );
}
