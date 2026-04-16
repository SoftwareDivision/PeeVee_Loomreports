import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog';
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
    FormDescription,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

const formSchema = z.object({
    groupName: z.string().min(1, 'Group name is required'),
    loomRanges: z.string().min(1, 'Loom range is required')
        .regex(/^[\d\s\-,&]+$/, 'Invalid format. Use numbers, dashes (1-10) and commas (1,5).'),
});

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: z.infer<typeof formSchema>) => void;
    initialData?: z.infer<typeof formSchema>;
}

export function LoomGroupForm({ isOpen, onClose, onSubmit, initialData }: Props) {
    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: initialData || {
            groupName: '',
            loomRanges: '',
        },
    });

    const handleSubmit = (values: z.infer<typeof formSchema>) => {
        onSubmit(values);
        form.reset();
        onClose();
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>{initialData ? 'Edit Loom Group' : 'Add New Loom Group'}</DialogTitle>
                    <DialogDescription>
                        {initialData ? 'Update the details for this loom group.' : 'Define a new group by naming it and specifying its loom ranges.'}
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="groupName"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Group Name</FormLabel>
                                    <FormControl>
                                        <Input placeholder="e.g. Group 1" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="loomRanges"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Loom Ranges</FormLabel>
                                    <FormControl>
                                        <Input placeholder="e.g. 1-10, 15, 20-25" {...field} />
                                    </FormControl>
                                    <FormDescription>
                                        Use dashes for ranges and commas for multiple entries.
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={onClose}>
                                Cancel
                            </Button>
                            <Button type="submit">
                                {initialData ? 'Save Changes' : 'Add Group'}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
