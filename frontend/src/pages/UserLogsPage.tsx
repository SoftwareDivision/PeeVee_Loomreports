import { useState, useEffect, useCallback } from "react";
import {
    ClipboardList,
    Search,
    RefreshCw,
    Loader2,
    Calendar,
    Filter,
    ChevronLeft,
    ChevronRight,
    User as UserIcon,
    Activity,
    Globe,
    Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { api } from "@/lib/api";
import {
    getUserLogs,
    getLogActions,
    type UserLogEntry,
    type UserLogPagedResult,
    type UserLogParams,
} from "@/services/userLogService";

const ACTION_COLORS: Record<string, string> = {
    Login: "bg-green-500/10 text-green-700 border-green-200",
    Logout: "bg-slate-500/10 text-slate-700 border-slate-200",
    Import: "bg-blue-500/10 text-blue-700 border-blue-200",
    Edit: "bg-amber-500/10 text-amber-700 border-amber-200",
    Delete: "bg-red-500/10 text-red-700 border-red-200",
    Create: "bg-purple-500/10 text-purple-700 border-purple-200",
};

const getActionBadgeClass = (action: string) =>
    ACTION_COLORS[action] || "bg-muted text-muted-foreground border-muted";

export default function UserLogsPage() {
    const [logs, setLogs] = useState<UserLogEntry[]>([]);
    const [totalCount, setTotalCount] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [isLoading, setIsLoading] = useState(true);
    const [actions, setActions] = useState<string[]>([]);
    const [users, setUsers] = useState<{ id: number; name: string }[]>([]);

    // Filters
    const [page, setPage] = useState(1);
    const [pageSize] = useState(25);
    const [filterAction, setFilterAction] = useState<string>("");
    const [filterUserId, setFilterUserId] = useState<string>("");
    const [filterFrom, setFilterFrom] = useState<string>("");
    const [filterTo, setFilterTo] = useState<string>("");

    const fetchLogs = useCallback(async () => {
        setIsLoading(true);
        try {
            const params: UserLogParams = { page, pageSize };
            if (filterAction && filterAction !== "all") params.action = filterAction;
            if (filterUserId && filterUserId !== "all") params.userId = parseInt(filterUserId);
            if (filterFrom) params.from = filterFrom;
            if (filterTo) params.to = filterTo;

            const data = await getUserLogs(params);
            setLogs(data.items);
            setTotalCount(data.totalCount);
            setTotalPages(data.totalPages);
        } catch (error) {
            console.error("Error fetching logs:", error);
            toast.error("Failed to load user logs");
        } finally {
            setIsLoading(false);
        }
    }, [page, pageSize, filterAction, filterUserId, filterFrom, filterTo]);

    const fetchActions = async () => {
        try {
            const data = await getLogActions();
            setActions(data);
        } catch (error) {
            console.error("Error fetching actions:", error);
        }
    };

    const fetchUsers = async () => {
        try {
            const response = await api.get("/api/Users");
            if (response.ok) {
                const data = await response.json();
                setUsers(data.map((u: any) => ({ id: u.id, name: u.name })));
            }
        } catch (error) {
            console.error("Error fetching users:", error);
        }
    };

    useEffect(() => {
        fetchActions();
        fetchUsers();
    }, []);

    useEffect(() => {
        fetchLogs();
    }, [fetchLogs]);

    const handleClearFilters = () => {
        setFilterAction("");
        setFilterUserId("");
        setFilterFrom("");
        setFilterTo("");
        setPage(1);
    };

    const hasActiveFilters = filterAction || filterUserId || filterFrom || filterTo;

    const formatTimestamp = (ts: string) => {
        const d = new Date(ts);
        return d.toLocaleString("en-IN", {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: true,
        });
    };

    return (
        <div className="container mx-auto p-4 md:p-6 space-y-4 md:space-y-6 h-auto md:h-[calc(100vh-4rem)] min-h-[calc(100vh-4rem)] flex flex-col">
            {/* Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2">
                        <ClipboardList className="h-8 w-8 text-primary" />
                        User Logs
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        Track all user activity across the application.
                    </p>
                </div>
                <Button
                    variant="outline"
                    size="sm"
                    className="gap-2 shrink-0 w-full sm:w-auto"
                    onClick={() => { setPage(1); fetchLogs(); }}
                >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Refresh
                </Button>
            </div>

            {/* Filters */}
            <Card className="border-muted shadow-sm">
                <CardContent className="p-4">
                    <div className="flex flex-wrap items-end gap-3">
                        {/* Action Filter */}
                        <div className="space-y-1.5 w-full sm:w-auto sm:min-w-[160px] flex-1">
                            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                                <Activity className="h-3 w-3" />
                                Action
                            </label>
                            <Select value={filterAction} onValueChange={(v) => { setFilterAction(v); setPage(1); }}>
                                <SelectTrigger className="h-9">
                                    <SelectValue placeholder="All Actions" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Actions</SelectItem>
                                    {actions.map((a) => (
                                        <SelectItem key={a} value={a}>{a}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* User Filter */}
                        <div className="space-y-1.5 w-full sm:w-auto sm:min-w-[180px] flex-1">
                            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                                <UserIcon className="h-3 w-3" />
                                User
                            </label>
                            <Select value={filterUserId} onValueChange={(v) => { setFilterUserId(v); setPage(1); }}>
                                <SelectTrigger className="h-9">
                                    <SelectValue placeholder="All Users" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Users</SelectItem>
                                    {users.map((u) => (
                                        <SelectItem key={u.id} value={u.id.toString()}>{u.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* From Date */}
                        <div className="space-y-1.5 w-full sm:w-auto flex-1">
                            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                From
                            </label>
                            <Input
                                type="date"
                                className="h-9 w-full sm:w-[150px]"
                                value={filterFrom}
                                onChange={(e) => { setFilterFrom(e.target.value); setPage(1); }}
                            />
                        </div>

                        {/* To Date */}
                        <div className="space-y-1.5 w-full sm:w-auto flex-1">
                            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                To
                            </label>
                            <Input
                                type="date"
                                className="h-9 w-full sm:w-[150px]"
                                value={filterTo}
                                onChange={(e) => { setFilterTo(e.target.value); setPage(1); }}
                            />
                        </div>

                        {hasActiveFilters && (
                            <Button
                                variant="ghost"
                                size="sm"
                                className="h-9 w-full sm:w-auto text-muted-foreground hover:text-foreground"
                                onClick={handleClearFilters}
                            >
                                Clear All
                            </Button>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Logs Table */}
            <Card className="flex-1 flex flex-col border-muted shadow-md overflow-hidden">
                <CardHeader className="pb-3 border-b bg-muted/10">
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle>Activity Log</CardTitle>
                            <CardDescription>
                                {totalCount} total {totalCount === 1 ? 'entry' : 'entries'}
                                {hasActiveFilters && ' (filtered)'}
                            </CardDescription>
                        </div>
                        <Badge variant="secondary" className="text-sm">
                            Page {page} of {totalPages || 1}
                        </Badge>
                    </div>
                </CardHeader>
                <CardContent className="flex-1 flex flex-col overflow-hidden p-0">
                    <div className="flex-1 overflow-auto">
                        <div className="min-w-[800px]">
                            <Table>
                                <TableHeader className="bg-muted/30 sticky top-0 z-10">
                                    <TableRow>
                                        <TableHead className="w-[180px]">
                                            <div className="flex items-center gap-1.5">
                                                <Clock className="h-3.5 w-3.5" />
                                                Timestamp
                                            </div>
                                        </TableHead>
                                        <TableHead>
                                            <div className="flex items-center gap-1.5">
                                                <UserIcon className="h-3.5 w-3.5" />
                                                User
                                            </div>
                                        </TableHead>
                                        <TableHead className="w-[120px]">
                                            <div className="flex items-center gap-1.5">
                                                <Activity className="h-3.5 w-3.5" />
                                                Action
                                            </div>
                                        </TableHead>
                                        <TableHead>Details</TableHead>
                                        <TableHead className="w-[140px]">
                                            <div className="flex items-center gap-1.5">
                                                <Globe className="h-3.5 w-3.5" />
                                                IP Address
                                            </div>
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {isLoading ? (
                                        <TableRow>
                                            <TableCell colSpan={5} className="h-32 text-center">
                                                <div className="flex flex-col items-center gap-2">
                                                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                                                    <p className="text-sm text-muted-foreground">Loading logs...</p>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ) : logs.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={5} className="h-32 text-center">
                                                <div className="flex flex-col items-center gap-2">
                                                    <ClipboardList className="h-12 w-12 text-muted-foreground/50" />
                                                    <p className="text-muted-foreground">
                                                        {hasActiveFilters
                                                            ? "No logs match the current filters."
                                                            : "No log entries yet. User activity will appear here."}
                                                    </p>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        logs.map((log) => (
                                            <TableRow key={log.id} className="hover:bg-muted/50">
                                                <TableCell className="text-sm text-muted-foreground font-mono">
                                                    {formatTimestamp(log.timestamp)}
                                                </TableCell>
                                                <TableCell>
                                                    <span className="font-medium">{log.userName}</span>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge
                                                        variant="outline"
                                                        className={`font-normal ${getActionBadgeClass(log.action)}`}
                                                    >
                                                        {log.action}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-sm text-muted-foreground max-w-[300px] truncate">
                                                    {log.details || "—"}
                                                </TableCell>
                                                <TableCell className="text-sm text-muted-foreground font-mono">
                                                    {log.ipAddress || "—"}
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    </div>

                    {/* Pagination */}
                    {totalPages > 1 && (
                        <div className="flex items-center justify-between px-4 py-3 border-t bg-muted/5">
                            <p className="text-sm text-muted-foreground">
                                Showing {((page - 1) * pageSize) + 1}–{Math.min(page * pageSize, totalCount)} of {totalCount}
                            </p>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={page <= 1}
                                    onClick={() => setPage(p => Math.max(1, p - 1))}
                                    className="gap-1"
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                    Previous
                                </Button>
                                <span className="text-sm font-medium px-2">
                                    {page} / {totalPages}
                                </span>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={page >= totalPages}
                                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                    className="gap-1"
                                >
                                    Next
                                    <ChevronRight className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
