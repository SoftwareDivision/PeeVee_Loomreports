import { useState, useEffect } from "react";
import {
    Shield,
    Plus,
    Trash2,
    Save,
    Search,
    RefreshCw,
    UserCog,
    CheckSquare,
    Square,
    Loader2,
    AlertCircle,
    Info,
    Edit2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardDescription
} from "@/components/ui/card";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { APP_ROUTES } from "@/config/routes";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DialogFooter,
    DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import PermissionDeniedDialog from '@/components/common/PermissionDeniedDialog';
import { useAuth } from "@/hooks/useAuth";

interface Role {
    id: number;
    name: string;
    description: string;
    permissions: RolePermission[];
}

interface AppPage {
    id: number;
    name: string;
    route: string;
}

interface RolePermission {
    id: number;
    roleId: number;
    appPageId: number;
    appPage: AppPage;
    canView: boolean;
    canEdit: boolean;
    canDelete: boolean;
}

interface PermissionUpdateDto {
    roleId: number;
    appPageId: number;
    canView: boolean;
    canEdit: boolean;
    canDelete: boolean;
}

export default function RoleManagement() {
    const [roles, setRoles] = useState<Role[]>([]);
    const [pages, setPages] = useState<AppPage[]>([]);
    const [selectedRole, setSelectedRole] = useState<Role | null>(null);
    const [searchTerm, setSearchTerm] = useState("");
    const [pageSearchTerm, setPageSearchTerm] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [formData, setFormData] = useState({ name: "", description: "" });

    const { canEditPage, canDeletePage, isAdmin } = useAuth();
    const canEdit = canEditPage('/roles');
    const canDelete = canDeletePage('/roles');

    const [isPermissionAlertOpen, setIsPermissionAlertOpen] = useState(false);

    const checkPermission = (type: 'edit' | 'delete', action: () => void) => {
        if (isAdmin) {
            action();
            return;
        }
        if (type === 'edit' && canEdit) {
            action();
            return;
        }
        if (type === 'delete' && canDelete) {
            action();
            return;
        }
        setIsPermissionAlertOpen(true);
    };

    useEffect(() => {
        fetchRoles();
        fetchPages();
    }, []);

    const fetchRoles = async () => {
        try {
            const response = await api.get("/api/Roles");
            if (!response.ok) throw new Error("Failed to fetch roles");
            const data = await response.json();
            setRoles(data);

            if (selectedRole) {
                const refreshedRole = data.find((r: Role) => r.id === selectedRole.id);
                if (refreshedRole) {
                    setSelectedRole(refreshedRole);
                    setHasUnsavedChanges(false);
                }
            } else if (data.length > 0) {
                setSelectedRole(data[0]);
            }
        } catch (error) {
            console.error("Failed to fetch roles", error);
            toast.error("Could not load roles");
        }
    };

    const fetchPages = async () => {
        try {
            const response = await api.get("/api/Pages");
            if (!response.ok) throw new Error("Failed to fetch pages");
            const data = await response.json();
            setPages(data);
        } catch (error) {
            console.error("Failed to fetch pages", error);
            toast.error("Could not load pages");
        }
    };

    const handleSyncPages = async () => {
        setIsLoading(true);
        try {
            const payload = APP_ROUTES.map(r => ({ name: r.name, route: r.route }));
            const response = await api.post("/api/Pages/Sync", payload);
            if (response.ok) {
                toast.success("Pages synced successfully");
                fetchPages();
            } else {
                throw new Error("Sync failed");
            }
        } catch (error) {
            toast.error("Failed to sync pages");
        } finally {
            setIsLoading(false);
        }
    };

    const handleCreateRole = async () => {
        if (!formData.name.trim()) {
            toast.error("Role name is required");
            return;
        }

        try {
            const response = await api.post("/api/Roles", {
                name: formData.name.trim(),
                description: formData.description.trim() || "Custom Role"
            });

            if (response.ok) {
                toast.success("Role created successfully");
                setFormData({ name: "", description: "" });
                setIsDialogOpen(false);
                fetchRoles();
            } else {
                toast.error("Failed to create role");
            }
        } catch (error) {
            toast.error("Error creating role");
        }
    };

    const handleDeleteRole = async (id: number, name: string) => {
        if (!confirm(`Are you sure you want to delete the role "${name}"? This action cannot be undone.`)) return;
        try {
            const response = await api.delete(`/api/Roles/${id}`);
            if (response.ok) {
                toast.success("Role deleted successfully");
                if (selectedRole?.id === id) {
                    setSelectedRole(null);
                    setHasUnsavedChanges(false);
                }
                fetchRoles();
            } else {
                toast.error("Failed to delete role");
            }
        } catch (error) {
            toast.error("Error deleting role");
        }
    };

    const getPermission = (pageId: number) => {
        return selectedRole?.permissions?.find(p => p.appPage?.id === pageId);
    };

    const updatePermission = (pageId: number, type: 'view' | 'edit' | 'delete', checked: boolean) => {
        if (!selectedRole) return;

        const updatedPermissions = [...(selectedRole.permissions || [])];
        const existingIndex = updatedPermissions.findIndex(p => p.appPage?.id === pageId);

        if (existingIndex >= 0) {
            const perm = { ...updatedPermissions[existingIndex] };
            if (type === 'view') perm.canView = checked;
            if (type === 'edit') perm.canEdit = checked;
            if (type === 'delete') perm.canDelete = checked;
            updatedPermissions[existingIndex] = perm;
        } else {
            const page = pages.find(p => p.id === pageId);
            if (!page) return;

            updatedPermissions.push({
                id: 0,
                roleId: selectedRole.id,
                appPageId: pageId,
                appPage: page,
                canView: type === 'view' ? checked : false,
                canEdit: type === 'edit' ? checked : false,
                canDelete: type === 'delete' ? checked : false
            });
        }

        setSelectedRole({ ...selectedRole, permissions: updatedPermissions });
        setHasUnsavedChanges(true);
    };

    const handleSavePermissions = async () => {
        if (!selectedRole) return;
        setIsSaving(true);
        try {
            const payload: PermissionUpdateDto[] = selectedRole.permissions.map(p => ({
                roleId: selectedRole.id,
                appPageId: p.appPage.id || p.appPageId,
                canView: p.canView,
                canEdit: p.canEdit,
                canDelete: p.canDelete
            }));

            const response = await api.post("/api/Roles/Permissions", payload);

            if (response.ok) {
                toast.success("Permissions saved successfully");
                setHasUnsavedChanges(false);
                fetchRoles();
            } else {
                toast.error("Failed to save permissions");
            }
        } catch (error) {
            toast.error("Error saving permissions");
        } finally {
            setIsSaving(false);
        }
    };

    const toggleAll = (type: 'view' | 'edit' | 'delete', checked: boolean) => {
        if (!selectedRole) return;
        const newPermissions = [...(selectedRole.permissions || [])];

        filteredPages.forEach(page => {
            const existingIndex = newPermissions.findIndex(p => p.appPage?.id === page.id);
            if (existingIndex >= 0) {
                if (type === 'view') newPermissions[existingIndex].canView = checked;
                if (type === 'edit') newPermissions[existingIndex].canEdit = checked;
                if (type === 'delete') newPermissions[existingIndex].canDelete = checked;
            } else if (checked) {
                newPermissions.push({
                    id: 0,
                    roleId: selectedRole.id,
                    appPageId: page.id,
                    appPage: page,
                    canView: type === 'view',
                    canEdit: type === 'edit',
                    canDelete: type === 'delete'
                });
            }
        });
        setSelectedRole({ ...selectedRole, permissions: newPermissions });
        setHasUnsavedChanges(true);
    };

    const filteredRoles = roles.filter(r => r.name.toLowerCase().includes(searchTerm.toLowerCase()));
    const filteredPages = pages.filter(p =>
        p.name.toLowerCase().includes(pageSearchTerm.toLowerCase()) ||
        p.route.toLowerCase().includes(pageSearchTerm.toLowerCase())
    );

    const getPermissionStats = (role: Role) => {
        const total = pages.length;
        const withAccess = role.permissions?.filter(p => p.canView || p.canEdit || p.canDelete).length || 0;
        return { total, withAccess };
    };

    const ToggleAllButton = ({ type, label }: { type: 'view' | 'edit' | 'delete', label: string }) => {
        const allChecked = filteredPages.every(p => getPermission(p.id)?.[`can${type.charAt(0).toUpperCase() + type.slice(1)}` as keyof RolePermission]);

        return (
            <div className="flex flex-col items-center gap-1">
                <span className="font-semibold">{label}</span>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 w-6 p-0"
                            onClick={() => toggleAll(type, !allChecked)}
                        >
                            {allChecked ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Toggle all</TooltipContent>
                </Tooltip>
            </div>
        );
    };

    return (
        <TooltipProvider>
            <div className="container mx-auto p-4 md:p-6 space-y-4 md:space-y-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2">
                            <UserCog className="h-6 w-6 md:h-8 md:w-8 text-primary" />
                            Role Management
                        </h1>
                        <p className="text-sm text-muted-foreground mt-1">Define roles and configure page-level permissions.</p>
                    </div>
                    <div className="flex gap-2 w-full sm:w-auto">
                        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                            <DialogTrigger asChild>
                                <Button className="gap-2 flex-1 sm:flex-none" onClick={(e) => {
                                    if (!canEdit && !isAdmin) {
                                        e.preventDefault();
                                        setIsPermissionAlertOpen(true);
                                    }
                                }}>
                                    <Plus className="h-4 w-4" />
                                    Add Role
                                </Button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-[500px]">
                                <DialogHeader>
                                    <DialogTitle className="flex items-center gap-2">
                                        <Shield className="h-5 w-5" />
                                        Create New Role
                                    </DialogTitle>
                                    <DialogDescription>
                                        Create a new role and assign permissions later.
                                    </DialogDescription>
                                </DialogHeader>
                                <div className="space-y-4 py-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="roleName">Role Name</Label>
                                        <Input
                                            id="roleName"
                                            placeholder="e.g., Manager, Operator"
                                            value={formData.name}
                                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                            onKeyDown={(e) => e.key === 'Enter' && handleCreateRole()}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="roleDescription">Description (Optional)</Label>
                                        <Input
                                            id="roleDescription"
                                            placeholder="Brief description of this role"
                                            value={formData.description}
                                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                            onKeyDown={(e) => e.key === 'Enter' && handleCreateRole()}
                                        />
                                    </div>
                                </div>
                                <DialogFooter>
                                    <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                                        Cancel
                                    </Button>
                                    <Button onClick={handleCreateRole} disabled={!formData.name.trim()}>
                                        Create Role
                                    </Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                        <Button onClick={() => checkPermission('edit', handleSyncPages)} variant="outline" disabled={isLoading} className="gap-2">
                            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                            <span className="hidden sm:inline">Sync</span>
                        </Button>
                    </div>
                </div>

                {/* Main Content */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-6">
                    {/* Roles List */}
                    <Card className="lg:col-span-4 border-muted shadow-md">
                        <CardHeader className="pb-3 border-b bg-muted/10">
                            <CardTitle className="text-base md:text-lg font-medium flex items-center gap-2">
                                <Shield className="h-4 w-4 md:h-5 md:w-5" />
                                Roles
                            </CardTitle>
                            <div className="relative mt-3">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Search roles..."
                                    className="pl-8 h-9"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                        </CardHeader>
                        <CardContent className="p-0">
                            <ScrollArea className="h-[calc(100vh-20rem)] md:h-[calc(100vh-18rem)]">
                                <div className="p-3 space-y-2">
                                    {filteredRoles.length === 0 ? (
                                        <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                                            <Shield className="h-12 w-12 mb-2 opacity-50" />
                                            <p className="text-sm">No roles found</p>
                                        </div>
                                    ) : (
                                        filteredRoles.map(role => {
                                            const stats = getPermissionStats(role);
                                            const isSelected = selectedRole?.id === role.id;

                                            return (
                                                <div
                                                    key={role.id}
                                                    onClick={() => {
                                                        if (hasUnsavedChanges && !confirm("You have unsaved changes. Discard them?")) return;
                                                        setSelectedRole(role);
                                                        setHasUnsavedChanges(false);
                                                    }}
                                                    className={`
                                                        group flex items-center justify-between p-3 rounded-lg cursor-pointer transition-all duration-200 border
                                                        ${isSelected ? 'bg-primary/10 border-primary/30 shadow-sm' : 'hover:bg-muted/50 border-transparent hover:border-border'}
                                                    `}
                                                >
                                                    <div className="flex items-center gap-3 flex-1 min-w-0">
                                                        <div className={`p-2 rounded-full shrink-0 ${isSelected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                                                            <Shield className="h-4 w-4" />
                                                        </div>
                                                        <div className="flex flex-col min-w-0 flex-1">
                                                            <span className={`font-medium truncate ${isSelected ? 'text-primary' : ''}`}>
                                                                {role.name}
                                                            </span>
                                                            <span className="text-xs text-muted-foreground truncate">{role.description}</span>
                                                            <Badge variant="outline" className="text-xs font-normal mt-1 w-fit">
                                                                {stats.withAccess}/{stats.total} pages
                                                            </Badge>
                                                        </div>
                                                    </div>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            checkPermission('delete', () => handleDeleteRole(role.id, role.name));
                                                        }}
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </ScrollArea>
                        </CardContent>
                    </Card>

                    {/* Permissions Matrix */}
                    <Card className="lg:col-span-8 border-muted shadow-md">
                        {selectedRole ? (
                            <>
                                <CardHeader className="pb-3 border-b bg-muted/10">
                                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <Badge variant="outline" className="text-xs font-normal text-muted-foreground">
                                                    Role
                                                </Badge>
                                                <CardTitle className="text-lg md:text-xl truncate">{selectedRole.name}</CardTitle>
                                                {hasUnsavedChanges && (
                                                    <Badge variant="secondary" className="gap-1">
                                                        <AlertCircle className="h-3 w-3" />
                                                        Unsaved
                                                    </Badge>
                                                )}
                                            </div>
                                            <CardDescription className="mt-1 text-sm">{selectedRole.description}</CardDescription>
                                        </div>
                                        <Button
                                            onClick={() => checkPermission('edit', handleSavePermissions)}
                                            disabled={isSaving || !hasUnsavedChanges}
                                            className="gap-2 w-full sm:w-auto"
                                            size="sm"
                                        >
                                            {isSaving ? (
                                                <>
                                                    <Loader2 className="h-4 w-4 animate-spin" />
                                                    Saving...
                                                </>
                                            ) : (
                                                <>
                                                    <Save className="h-4 w-4" />
                                                    Save Changes
                                                </>
                                            )}
                                        </Button>
                                    </div>
                                </CardHeader>
                                <CardContent className="p-0">
                                    <div className="p-3 md:p-4 border-b bg-background">
                                        <div className="relative">
                                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                            <Input
                                                placeholder="Search pages..."
                                                className="pl-8 h-9"
                                                value={pageSearchTerm}
                                                onChange={(e) => setPageSearchTerm(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                    <ScrollArea className="h-[calc(100vh-26rem)] md:h-[calc(100vh-22rem)]">
                                        <div className="flex-1 overflow-x-auto">
                                            <div className="min-w-[600px]">
                                                <Table>
                                                    <TableHeader className="bg-muted/30 sticky top-0 z-10">
                                                        <TableRow>
                                                            <TableHead className="min-w-[200px]">Page / Feature</TableHead>
                                                            <TableHead className="w-[100px] text-center">
                                                                <ToggleAllButton type="view" label="View" />
                                                            </TableHead>
                                                            <TableHead className="w-[100px] text-center">
                                                                <ToggleAllButton type="edit" label="Edit" />
                                                            </TableHead>
                                                            <TableHead className="w-[100px] text-center">
                                                                <ToggleAllButton type="delete" label="Delete" />
                                                            </TableHead>
                                                            <TableHead className="min-w-[150px] hidden md:table-cell">Route</TableHead>
                                                        </TableRow>
                                                    </TableHeader>
                                                    <TableBody>
                                                        {filteredPages.length === 0 ? (
                                                            <TableRow>
                                                                <TableCell colSpan={5} className="h-32 text-center">
                                                                    <div className="flex flex-col items-center gap-2">
                                                                        <Info className="h-12 w-12 opacity-50 text-muted-foreground" />
                                                                        <p className="text-sm text-muted-foreground">
                                                                            {pageSearchTerm ? "No pages match your search" : "No pages found"}
                                                                        </p>
                                                                        {!pageSearchTerm && (
                                                                            <Button variant="link" onClick={handleSyncPages}>
                                                                                Sync pages from config
                                                                            </Button>
                                                                        )}
                                                                    </div>
                                                                </TableCell>
                                                            </TableRow>
                                                        ) : (
                                                            filteredPages.map(page => {
                                                                const perm = getPermission(page.id);
                                                                const hasAccess = perm?.canView || perm?.canEdit || perm?.canDelete;

                                                                return (
                                                                    <TableRow key={page.id} className={hasAccess ? "bg-primary/5" : ""}>
                                                                        <TableCell className="font-medium">
                                                                            <div className="flex items-center gap-2">
                                                                                <div className={`w-1 h-8 rounded-full ${hasAccess ? 'bg-primary' : 'bg-transparent'}`} />
                                                                                {page.name}
                                                                            </div>
                                                                        </TableCell>
                                                                        <TableCell className="text-center">
                                                                            <div className="flex justify-center">
                                                                                <Checkbox
                                                                                    checked={perm?.canView || false}
                                                                                    onCheckedChange={(c) => updatePermission(page.id, 'view', c as boolean)}
                                                                                />
                                                                            </div>
                                                                        </TableCell>
                                                                        <TableCell className="text-center">
                                                                            <div className="flex justify-center">
                                                                                <Checkbox
                                                                                    checked={perm?.canEdit || false}
                                                                                    onCheckedChange={(c) => updatePermission(page.id, 'edit', c as boolean)}
                                                                                />
                                                                            </div>
                                                                        </TableCell>
                                                                        <TableCell className="text-center">
                                                                            <div className="flex justify-center">
                                                                                <Checkbox
                                                                                    checked={perm?.canDelete || false}
                                                                                    onCheckedChange={(c) => updatePermission(page.id, 'delete', c as boolean)}
                                                                                />
                                                                            </div>
                                                                        </TableCell>
                                                                        <TableCell className="text-muted-foreground text-xs font-mono hidden md:table-cell">
                                                                            {page.route}
                                                                        </TableCell>
                                                                    </TableRow>
                                                                );
                                                            })
                                                        )}
                                                    </TableBody>
                                                </Table>
                                            </div>
                                        </div>
                                    </ScrollArea>
                                </CardContent>
                            </>
                        ) : (
                            <div className="flex flex-col items-center justify-center h-[calc(100vh-16rem)] text-muted-foreground space-y-4">
                                <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center">
                                    <UserCog className="h-8 w-8 text-muted-foreground/50" />
                                </div>
                                <div className="text-center">
                                    <h3 className="text-lg font-medium text-foreground">No Role Selected</h3>
                                    <p className="text-sm">Select a role from the list to view and edit its permissions.</p>
                                </div>
                            </div>
                        )}
                    </Card>
                </div>
            </div>
            {/* Permission Alert Dialog */}
            <PermissionDeniedDialog
                open={isPermissionAlertOpen}
                onOpenChange={setIsPermissionAlertOpen}
            />
        </TooltipProvider>
    );
}
