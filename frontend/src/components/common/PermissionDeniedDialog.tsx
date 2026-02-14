import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogAction
} from '@/components/ui/alert-dialog';
import { ShieldX } from "lucide-react";

interface PermissionDeniedDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title?: string;
    description?: string;
}

export default function PermissionDeniedDialog({
    open,
    onOpenChange,
    title = "Access Denied",
    description = "You don't have permission to perform this action. Please contact your Administrator.",
}: PermissionDeniedDialogProps) {
    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            <AlertDialogContent className="text-center sm:max-w-[425px]">
                <div className="flex justify-center items-center py-4">
                    <ShieldX className="text-destructive h-24 w-32 animate-pulse stroke-[1.5]" />
                </div>
                <AlertDialogHeader>
                    <AlertDialogTitle className="text-xl font-semibold text-center">{title}</AlertDialogTitle>
                    <AlertDialogDescription className="text-center mt-2">
                        {description}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="mt-4 flex justify-center sm:justify-center">
                    <AlertDialogAction onClick={() => onOpenChange(false)} className="w-full sm:w-auto min-w-[100px]">
                        Close
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
