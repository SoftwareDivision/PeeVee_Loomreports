import { useState, useEffect } from 'react';
import { User, Mail, Shield, Key } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

export default function Profile() {
    const [user, setUser] = useState<{ name: string; email?: string; roleName?: string } | null>(null);

    useEffect(() => {
        const userString = localStorage.getItem("user");
        if (userString) {
            try {
                setUser(JSON.parse(userString));
            } catch (e) {
                console.error("Failed to parse user data", e);
            }
        }
    }, []);

    if (!user) {
        return <div className="p-6">Loading profile...</div>;
    }

    return (
        <div className="container max-w-4xl py-6 space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div>
                <h1 className="text-3xl font-bold tracking-tight">Profile</h1>
                <p className="text-muted-foreground">
                    Manage your account settings and preferences.
                </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Personal Information</CardTitle>
                        <CardDescription>Your basic account details.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            <Label>Full Name</Label>
                            <div className="flex items-center gap-2 p-2 border rounded-md bg-muted/50">
                                <User className="h-4 w-4 text-muted-foreground" />
                                <span>{user.name}</span>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label>Role</Label>
                            <div className="flex items-center gap-2 p-2 border rounded-md bg-muted/50">
                                <Shield className="h-4 w-4 text-muted-foreground" />
                                <span>{user.roleName || "User"}</span>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Security</CardTitle>
                        <CardDescription>Manage your password and account security.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="current-password">Current Password</Label>
                            <Input id="current-password" type="password" placeholder="••••••••" />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="new-password">New Password</Label>
                            <Input id="new-password" type="password" />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="confirm-password">Confirm Password</Label>
                            <Input id="confirm-password" type="password" />
                        </div>
                        <Button className="w-full">
                            <Key className="mr-2 h-4 w-4" />
                            Update Password
                        </Button>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
