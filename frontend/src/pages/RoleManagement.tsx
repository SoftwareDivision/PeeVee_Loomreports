import { useState, useEffect } from "react";
import {
    Shield,
    Plus,
    Trash2,
    Save,
    CheckCircle,
    RefreshCw,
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

export default function RoleManagement() {
    const [roles, setRoles] = useState<Role[]>([]);
    const [pages, setPages] = useState<AppPage[]>([]);
    const [selectedRole, setSelectedRole] = useState<Role | null>(null);
    const [newRoleName, setNewRoleName] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        fetchRoles();
        fetchPages();
    }, []);

    const fetchRoles = async () => {
        try {
            const response = await fetch("https://localhost:7133/api/Roles");
            const data = await response.json();
            setRoles(data);
            if (data.length > 0 && !selectedRole) {
                setSelectedRole(data[0]);
            }
        } catch (error) {
            console.error("Failed to fetch roles", error);
        }
    };

    const fetchPages = async () => {
        try {
            const response = await fetch("https://localhost:7133/api/Pages");
            const data = await response.json();
            setPages(data);
        } catch (error) {
            console.error("Failed to fetch pages", error);
        }
    };

    const handleSyncPages = async () => {
        setIsLoading(true);
        try {
            const payload = APP_ROUTES.map(r => ({ Name: r.name, Route: r.route }));
            const response = await fetch("https://localhost:7133/api/Pages/Sync", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                toast.success("Pages synced successfully");
                fetchPages();
            }
        } catch (error) {
            toast.error("Failed to sync pages");
        } finally {
            setIsLoading(false);
        }
    };

    const handleCreateRole = async () => {
        if (!newRoleName) return;
        try {
            const response = await fetch("https://localhost:7133/api/Roles", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ Name: newRoleName, Description: "Custom Role" })
            });

            if (response.ok) {
                toast.success("Role created");
                setNewRoleName("");
                fetchRoles();
            }
        } catch (error) {
            toast.error("Failed to create role");
        }
    };

    const handleDeleteRole = async (id: number) => {
        if (!confirm("Delete role?")) return;
        try {
            await fetch(`https://localhost:7133/api/Roles/${id}`, { method: "DELETE" });
            toast.success("Role deleted");
            fetchRoles();
            if (selectedRole?.id === id) setSelectedRole(null);
        } catch (error) {
            toast.error("Failed to delete role");
        }
    };

    const getPermission = (pageId: number) => {
        return selectedRole?.permissions?.find(p => p.appPage.id === pageId);
    };

    const updatePermission = (pageId: number, type: 'view' | 'edit' | 'delete', checked: boolean) => {
        if (!selectedRole) return;

        const updatedPermissions = [...(selectedRole.permissions || [])];
        const existingIndex = updatedPermissions.findIndex(p => p.appPage.id === pageId);

        if (existingIndex >= 0) {
            const perm = { ...updatedPermissions[existingIndex] };
            if (type === 'view') perm.canView = checked;
            if (type === 'edit') perm.canEdit = checked;
            if (type === 'delete') perm.canDelete = checked;
            updatedPermissions[existingIndex] = perm;
        } else {
            // Find page details locally since we don't have full permission object yet
            const page = pages.find(p => p.id === pageId);
            if (!page) return;

            updatedPermissions.push({
                id: 0, // new
                roleId: selectedRole.id,
                appPageId: pageId,
                appPage: page,
                canView: type === 'view' ? checked : false,
                canEdit: type === 'edit' ? checked : false,
                canDelete: type === 'delete' ? checked : false
            });
        }

        setSelectedRole({ ...selectedRole, permissions: updatedPermissions });
    };

    const handleSavePermissions = async () => {
        if (!selectedRole) return;
        try {
            // Transform for API
            const payload = selectedRole.permissions.map(p => ({
                RoleId: selectedRole.id,
                AppPageId: p.appPage.id, // Ensure we send ID, not object if backend expects ID
                CanView: p.canView,
                CanEdit: p.canEdit,
                CanDelete: p.canDelete
            }));

            const response = await fetch("https://localhost:7133/api/Roles/Permissions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                toast.success("Permissions saved");
                fetchRoles(); // Refresh to ensure IDs are consistent
            }
        } catch (error) {
            toast.error("Failed to save permissions");
        }
    };

    return (
        <div className="container mx-auto p-6 space-y-6 animate-in fade-in duration-500">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Role Management</h1>
                    <p className="text-muted-foreground">Manage roles and page permissions</p>
                </div>
                <Button onClick={handleSyncPages} variant="outline" disabled={isLoading}>
                    <RefreshCw className={`mr-2 h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                    Sync Pages
                </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                {/* Roles List */}
                <div className="md:col-span-3 space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg">Roles</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex gap-2">
                                <Input
                                    placeholder="New Role"
                                    value={newRoleName}
                                    onChange={(e) => setNewRoleName(e.target.value)}
                                />
                                <Button size="icon" onClick={handleCreateRole}>
                                    <Plus className="h-4 w-4" />
                                </Button>
                            </div>
                            <div className="space-y-2">
                                {roles.map(role => (
                                    <div
                                        key={role.id}
                                        className={`flex items-center justify-between p-2 rounded-md cursor-pointer transition-colors ${selectedRole?.id === role.id ? 'bg-primary/10 text-primary' : 'hover:bg-accent'}`}
                                        onClick={() => setSelectedRole(role)}
                                    >
                                        <div className="flex items-center gap-2">
                                            <Shield className="h-4 w-4" />
                                            <span className="font-medium">{role.name}</span>
                                        </div>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-6 w-6 text-muted-foreground hover:text-destructive"
                                            onClick={(e) => { e.stopPropagation(); handleDeleteRole(role.id); }}
                                        >
                                            <Trash2 className="h-3 w-3" />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Permissions Matrix */}
                <div className="md:col-span-9">
                    <Card className="h-full">
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Permissions: {selectedRole?.name}</CardTitle>
                                <CardDescription>Configure access rights for this role</CardDescription>
                            </div>
                            <Button onClick={handleSavePermissions}>
                                <Save className="mr-2 h-4 w-4" />
                                Save Changes
                            </Button>
                        </CardHeader>
                        <CardContent>
                            <div className="border rounded-md">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Page Name</TableHead>
                                            <TableHead>Route</TableHead>
                                            <TableHead className="w-[100px] text-center">View</TableHead>
                                            <TableHead className="w-[100px] text-center">Edit</TableHead>
                                            <TableHead className="w-[100px] text-center">Delete</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {pages.map(page => {
                                            const perm = getPermission(page.id);
                                            return (
                                                <TableRow key={page.id}>
                                                    <TableCell className="font-medium">{page.name}</TableCell>
                                                    <TableCell className="text-muted-foreground text-xs">{page.route}</TableCell>
                                                    <TableCell className="text-center">
                                                        <Checkbox
                                                            checked={perm?.canView || false}
                                                            onCheckedChange={(c) => updatePermission(page.id, 'view', c as boolean)}
                                                        />
                                                    </TableCell>
                                                    <TableCell className="text-center">
                                                        <Checkbox
                                                            checked={perm?.canEdit || false}
                                                            onCheckedChange={(c) => updatePermission(page.id, 'edit', c as boolean)}
                                                        />
                                                    </TableCell>
                                                    <TableCell className="text-center">
                                                        <Checkbox
                                                            checked={perm?.canDelete || false}
                                                            onCheckedChange={(c) => updatePermission(page.id, 'delete', c as boolean)}
                                                        />
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
