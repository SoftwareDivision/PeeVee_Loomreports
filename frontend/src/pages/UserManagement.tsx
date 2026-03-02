import { useState, useEffect, useRef } from "react";
import {
    Users,
    UserPlus,
    MoreHorizontal,
    Shield,
    ShieldAlert,
    Search,
    RefreshCw,
    Loader2,
    Trash2,
    Edit2,
    Mail,
    User as UserIcon,
    CheckCircle2,
    XCircle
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
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { toast } from "sonner";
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
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import PermissionDeniedDialog from '@/components/common/PermissionDeniedDialog';
import { api } from "@/lib/api";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAuth } from "@/hooks/useAuth";

interface User {
    id: number;
    name: string;
    email: string;
    roleId: number;
    roleName: string;
    status: string;
    lastActive: string;
}

interface Role {
    id: number;
    name: string;
    description?: string;
}

export default function UserManagement() {
    const [users, setUsers] = useState<User[]>([]);
    const [roles, setRoles] = useState<Role[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isEditMode, setIsEditMode] = useState(false);
    const [selectedUser, setSelectedUser] = useState<User | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);

    // Ref to track if component is mounted
    const isMounted = useRef(true);

    useEffect(() => {
        // Cleanup function to set isMounted to false when component unmounts
        return () => {
            isMounted.current = false;
        };
    }, []);

    const handleRefresh = async () => {
        setIsRefreshing(true);
        await fetchUsers();
        setIsRefreshing(false);
    };

    const { canEditPage, canDeletePage, isAdmin } = useAuth();
    const canEdit = canEditPage('/users');
    const canDelete = canDeletePage('/users');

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

    // Form State
    const [formData, setFormData] = useState({
        name: "",
        email: "",
        password: "",
        roleId: 0,
        status: "Active"
    });

    const [formErrors, setFormErrors] = useState({
        name: "",
        email: "",
        password: "",
        roleId: ""
    });

    const fetchUsers = async () => {
        // Don't fetch if component is unmounted
        if (!isMounted.current) return;

        console.log("Fetching users...");
        setIsLoading(true);
        try {
            const response = await api.get("/api/Users");
            console.log("Users API response:", response);
            if (!response.ok) throw new Error("Failed to fetch users");
            const data = await response.json();
            console.log("Users data:", data);

            // Only update state if component is still mounted
            if (isMounted.current) {
                setUsers(data);
                console.log("Users state updated:", data);
            }
        } catch (error) {
            console.error("Error fetching users:", error);
            toast.error("Error fetching users");
            // Ensure users state is still set to empty array on error to prevent blank page
            if (isMounted.current) {
                setUsers([]);
            }
        } finally {
            if (isMounted.current) {
                setIsLoading(false);
                console.log("Loading state set to false");
            }
        }
    };

    const fetchRoles = async () => {
        try {
            const response = await api.get("/api/Roles");
            if (!response.ok) throw new Error("Failed to fetch roles");
            const data = await response.json();
            setRoles(data);
            // Set default role if available
            if (data.length > 0 && formData.roleId === 0) {
                setFormData(prev => ({ ...prev, roleId: data[0].id }));
            }
        } catch (error) {
            console.error("Error fetching roles", error);
            toast.error("Could not load roles");
        }
    };

    useEffect(() => {
        fetchUsers();
        fetchRoles();
    }, []);

    // Refresh user list when dialog closes to ensure data consistency
    useEffect(() => {
        if (!isDialogOpen) {
            const timer = setTimeout(() => {
                fetchUsers();
            }, 300);
            return () => clearTimeout(timer);
        }
    }, [isDialogOpen]);

    const validateForm = () => {
        const errors = {
            name: "",
            email: "",
            password: "",
            roleId: ""
        };

        let isValid = true;

        if (!formData.name.trim()) {
            errors.name = "Name is required";
            isValid = false;
        }

        if (!formData.email.trim()) {
            errors.email = "Email is required";
            isValid = false;
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
            errors.email = "Invalid email format";
            isValid = false;
        }

        if (!isEditMode && !formData.password) {
            errors.password = "Password is required";
            isValid = false;
        } else if (!isEditMode && formData.password.length < 6) {
            errors.password = "Password must be at least 6 characters";
            isValid = false;
        }

        if (!formData.roleId || formData.roleId === 0) {
            errors.roleId = "Please select a role";
            isValid = false;
        }

        setFormErrors(errors);
        return isValid;
    };

    const handleCreateUser = async () => {
        if (!validateForm()) {
            toast.error("Please fix the form errors");
            return;
        }

        setIsSaving(true);
        try {
            const response = await api.post("/api/Auth/register", {
                name: formData.name,
                email: formData.email,
                password: formData.password,
                roleId: formData.roleId
            });

            if (!response.ok) {
                const errorData = await response.text();
                throw new Error(errorData || "Failed to create user");
            }

            if (!isMounted.current) return;

            toast.success("User created successfully");
            setIsDialogOpen(false);
            resetForm();
            setSearchTerm("");

            // fetchUsers() will be automatically triggered by the isDialogOpen useEffect
        } catch (error: any) {
            console.error("Error creating user:", error);
            toast.error(error.message || "Failed to create user");
        } finally {
            setIsSaving(false);
        }
    };

    const handleUpdateUser = async () => {
        if (!selectedUser) return;

        if (!formData.name.trim()) {
            toast.error("Name is required");
            return;
        }

        setIsSaving(true);
        try {
            const response = await api.put(`/api/Users/${selectedUser.id}`, {
                name: formData.name,
                roleId: formData.roleId,
                status: formData.status
            });

            if (!response.ok) throw new Error("Failed to update user");

            toast.success("User updated successfully");
            setIsDialogOpen(false);
            resetForm();
            setSearchTerm("");

            // Update the specific user in the list
            setUsers(prevUsers =>
                prevUsers.map(user =>
                    user.id === selectedUser.id
                        ? { ...user, ...formData, roleId: formData.roleId }
                        : user
                )
            );

            // Fetch fresh data to ensure consistency
            setTimeout(() => {
                fetchUsers();
            }, 100);
        } catch (error) {
            console.error("Error updating user:", error);
            toast.error("Failed to update user");
        } finally {
            setIsSaving(false);
        }
    };

    const handleDeleteUser = async (id: number) => {
        if (!confirm("Are you sure you want to delete this user? This action cannot be undone.")) return;
        try {
            const response = await api.delete(`/api/Users/${id}`);

            if (!response.ok) throw new Error("Failed to delete user");

            toast.success("User deleted successfully");

            // Remove the user from the list immediately
            setUsers(prevUsers => prevUsers.filter(user => user.id !== id));

            // Fetch fresh data to ensure consistency
            setTimeout(() => {
                fetchUsers();
            }, 100);
        } catch (error) {
            console.error("Error deleting user:", error);
            toast.error("Failed to delete user");
        }
    };

    const resetForm = () => {
        setFormData({
            name: "",
            email: "",
            password: "",
            roleId: roles.length > 0 ? roles[0].id : 0,
            status: "Active"
        });
        setFormErrors({
            name: "",
            email: "",
            password: "",
            roleId: ""
        });
    };

    const openEditDialog = (user: User) => {
        setSelectedUser(user);
        setFormData({
            name: user.name,
            email: user.email,
            password: "",
            roleId: user.roleId || (roles.length > 0 ? roles[0].id : 0),
            status: user.status
        });
        setFormErrors({
            name: "",
            email: "",
            password: "",
            roleId: ""
        });
        setIsEditMode(true);
        setIsDialogOpen(true);
    };

    const openCreateDialog = () => {
        setSelectedUser(null);
        resetForm();
        setIsEditMode(false);
        setIsDialogOpen(true);
    };

    const filteredUsers = users.filter(user =>
        user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (user.roleName && user.roleName.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    return (
        <div className="container mx-auto p-4 md:p-6 space-y-4 md:space-y-6 h-[calc(100vh-4rem)] flex flex-col">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2">
                        <Users className="h-8 w-8 text-primary" />
                        User Management
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        Manage user accounts, roles, and access permissions.
                    </p>
                </div>
                <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                    <DialogTrigger asChild>
                        <Button onClick={() => checkPermission('edit', openCreateDialog)} className="w-full sm:w-auto shrink-0 gap-2">
                            <UserPlus className="h-4 w-4" />
                            Add User
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-[500px]">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">
                                {isEditMode ? (
                                    <>
                                        <Edit2 className="h-5 w-5" />
                                        Edit User
                                    </>
                                ) : (
                                    <>
                                        <UserPlus className="h-5 w-5" />
                                        Add New User
                                    </>
                                )}
                            </DialogTitle>
                            <DialogDescription>
                                {isEditMode
                                    ? "Update user information and permissions."
                                    : "Create a new user account with role assignment."}
                            </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                            <div className="space-y-2">
                                <Label htmlFor="name" className="flex items-center gap-2">
                                    <UserIcon className="h-4 w-4" />
                                    Name
                                </Label>
                                <Input
                                    id="name"
                                    value={formData.name}
                                    onChange={(e) => {
                                        setFormData({ ...formData, name: e.target.value });
                                        setFormErrors({ ...formErrors, name: "" });
                                    }}
                                    placeholder="John Doe"
                                    className={formErrors.name ? "border-destructive" : ""}
                                />
                                {formErrors.name && (
                                    <p className="text-xs text-destructive">{formErrors.name}</p>
                                )}
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="email" className="flex items-center gap-2">
                                    <Mail className="h-4 w-4" />
                                    Email
                                </Label>
                                <Input
                                    id="email"
                                    type="email"
                                    value={formData.email}
                                    onChange={(e) => {
                                        setFormData({ ...formData, email: e.target.value });
                                        setFormErrors({ ...formErrors, email: "" });
                                    }}
                                    placeholder="john@example.com"
                                    disabled={isEditMode}
                                    className={formErrors.email ? "border-destructive" : ""}
                                />
                                {formErrors.email && (
                                    <p className="text-xs text-destructive">{formErrors.email}</p>
                                )}
                            </div>
                            {!isEditMode && (
                                <div className="space-y-2">
                                    <Label htmlFor="password">Password</Label>
                                    <Input
                                        id="password"
                                        type="password"
                                        value={formData.password}
                                        onChange={(e) => {
                                            setFormData({ ...formData, password: e.target.value });
                                            setFormErrors({ ...formErrors, password: "" });
                                        }}
                                        placeholder="••••••••"
                                        className={formErrors.password ? "border-destructive" : ""}
                                    />
                                    {formErrors.password && (
                                        <p className="text-xs text-destructive">{formErrors.password}</p>
                                    )}
                                </div>
                            )}
                            <div className="space-y-2">
                                <Label htmlFor="role" className="flex items-center gap-2">
                                    <Shield className="h-4 w-4" />
                                    Role
                                </Label>
                                <Select
                                    value={formData.roleId.toString()}
                                    onValueChange={(value) => {
                                        setFormData({ ...formData, roleId: parseInt(value) });
                                        setFormErrors({ ...formErrors, roleId: "" });
                                    }}
                                >
                                    <SelectTrigger className={formErrors.roleId ? "border-destructive" : ""}>
                                        <SelectValue placeholder="Select Role" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {roles.map(role => (
                                            <SelectItem key={role.id} value={role.id.toString()}>
                                                <div className="flex items-center gap-2">
                                                    <Shield className="h-3.5 w-3.5" />
                                                    {role.name}
                                                </div>
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {formErrors.roleId && (
                                    <p className="text-xs text-destructive">{formErrors.roleId}</p>
                                )}
                            </div>
                            {isEditMode && (
                                <div className="space-y-2">
                                    <Label htmlFor="status">Status</Label>
                                    <Select
                                        value={formData.status}
                                        onValueChange={(value) => setFormData({ ...formData, status: value })}
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Active">
                                                <div className="flex items-center gap-2">
                                                    <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                                                    Active
                                                </div>
                                            </SelectItem>
                                            <SelectItem value="Inactive">
                                                <div className="flex items-center gap-2">
                                                    <XCircle className="h-3.5 w-3.5 text-gray-400" />
                                                    Inactive
                                                </div>
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                        </div>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setIsDialogOpen(false)} disabled={isSaving}>
                                Cancel
                            </Button>
                            <Button
                                onClick={isEditMode ? handleUpdateUser : handleCreateUser}
                                disabled={isSaving}
                                className="gap-2"
                            >
                                {isSaving ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        {isEditMode ? "Updating..." : "Creating..."}
                                    </>
                                ) : (
                                    isEditMode ? "Update User" : "Create User"
                                )}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>

            <Card className="flex-1 flex flex-col border-muted shadow-md">
                <CardHeader className="pb-3 border-b bg-muted/10">
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle>Users & Roles</CardTitle>
                            <CardDescription>
                                Manage all user accounts and their assigned roles.
                            </CardDescription>
                        </div>
                        <Badge variant="secondary" className="text-sm">
                            {users.length} {users.length === 1 ? 'User' : 'Users'}
                        </Badge>
                    </div>
                </CardHeader>
                <CardContent className="flex-1 flex flex-col overflow-hidden p-0">
                    <div className="p-4 border-b bg-background">
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                            <div className="relative w-full sm:flex-1 sm:max-w-sm">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                    type="search"
                                    id="searchQuery"
                                    name="searchQuery"
                                    autoComplete="new-password"
                                    placeholder="Search users by name, email, or role..."
                                    className="pl-8 w-full"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                            <Button variant="outline" size="sm" className="w-full sm:w-auto h-9 gap-2" onClick={handleRefresh} disabled={isRefreshing}>
                                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                                {isRefreshing ? 'Refreshing...' : 'Refresh'}
                            </Button>
                        </div>
                    </div>

                    <div className="flex-1 overflow-auto">
                        <div className="min-w-[800px]">
                            <Table>
                                <TableHeader className="bg-muted/30 sticky top-0 z-10">
                                    <TableRow>
                                        <TableHead className="w-[50px]"></TableHead>
                                        <TableHead className="min-w-[150px]">User</TableHead>
                                        <TableHead className="min-w-[120px]">Role</TableHead>
                                        <TableHead className="min-w-[100px]">Status</TableHead>
                                        <TableHead className="min-w-[120px]">Last Active</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {isLoading ? (
                                        <TableRow>
                                            <TableCell colSpan={6} className="h-32 text-center">
                                                <div className="flex flex-col items-center gap-2">
                                                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                                                    <p className="text-sm text-muted-foreground">Loading users...</p>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ) : filteredUsers.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={6} className="h-32 text-center">
                                                <div className="flex flex-col items-center gap-2">
                                                    <Users className="h-12 w-12 text-muted-foreground/50" />
                                                    <p className="text-muted-foreground">
                                                        {searchTerm ? "No users found matching your search." : "No users found. Create your first user to get started."}
                                                    </p>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        filteredUsers.map((user) => (
                                            <TableRow key={user.id} className="hover:bg-muted/50">
                                                <TableCell>
                                                    <Avatar className="h-9 w-9">
                                                        <AvatarFallback className="bg-primary/10 text-primary font-medium">
                                                            {user.name.charAt(0).toUpperCase()}
                                                        </AvatarFallback>
                                                    </Avatar>
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex flex-col">
                                                        <span className="font-medium">{user.name}</span>
                                                        <span className="text-xs text-muted-foreground">{user.email}</span>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex items-center gap-2">
                                                        {user.roleName === 'Administrator' ? (
                                                            <ShieldAlert className="h-4 w-4 text-primary" />
                                                        ) : (
                                                            <Shield className="h-4 w-4 text-muted-foreground" />
                                                        )}
                                                        <span className="font-medium">{user.roleName || 'No Role'}</span>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge
                                                        variant={user.status === 'Active' ? 'default' : 'secondary'}
                                                        className="font-normal"
                                                    >
                                                        {user.status === 'Active' ? (
                                                            <CheckCircle2 className="h-3 w-3 mr-1" />
                                                        ) : (
                                                            <XCircle className="h-3 w-3 mr-1" />
                                                        )}
                                                        {user.status}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-muted-foreground text-sm">
                                                    {new Date(user.lastActive).toLocaleDateString('en-US', {
                                                        year: 'numeric',
                                                        month: 'short',
                                                        day: 'numeric'
                                                    })}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" size="icon" className="h-8 w-8">
                                                                <MoreHorizontal className="h-4 w-4" />
                                                                <span className="sr-only">Actions</span>
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end">
                                                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                                            <DropdownMenuItem onClick={() => checkPermission('edit', () => openEditDialog(user))}>
                                                                <Edit2 className="mr-2 h-4 w-4" /> Edit Details
                                                            </DropdownMenuItem>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem
                                                                className="text-destructive focus:text-destructive"
                                                                onClick={() => checkPermission('delete', () => handleDeleteUser(user.id))}
                                                            >
                                                                <Trash2 className="mr-2 h-4 w-4" /> Delete User
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </TableCell>
                                            </TableRow>
                                        )))}
                                </TableBody>
                            </Table>
                        </div>
                    </div>
                </CardContent>
            </Card>
            {/* Permission Alert Dialog */}
            <PermissionDeniedDialog
                open={isPermissionAlertOpen}
                onOpenChange={setIsPermissionAlertOpen}
            />
        </div>
    );
}
