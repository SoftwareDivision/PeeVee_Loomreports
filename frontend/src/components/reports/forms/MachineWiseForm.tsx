import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

const formSchema = z.object({
    date: z.string().min(1, "Date is required"),
    machineName: z.string().min(1, "Machine Name is required"),
    shiftA: z.string().transform(val => parseFloat(val) || 0),
    shiftB: z.string().transform(val => parseFloat(val) || 0),
    shiftC: z.string().transform(val => parseFloat(val) || 0),
    remarks: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

interface MachineWiseFormProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: any) => Promise<void>;
    initialData?: any;
}

export function MachineWiseForm({ isOpen, onClose, onSubmit, initialData }: MachineWiseFormProps) {
    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            date: format(new Date(), 'yyyy-MM-dd'),
            machineName: "",
            shiftA: 0,
            shiftB: 0,
            shiftC: 0,
            remarks: "",
        },
    });

    useEffect(() => {
        if (isOpen) {
            if (initialData) {
                form.reset({
                    ...initialData,
                    date: initialData.date.includes('T') ? initialData.date.split('T')[0] : initialData.date,
                    shiftA: String(initialData.shiftA),
                    shiftB: String(initialData.shiftB),
                    shiftC: String(initialData.shiftC),
                    remarks: initialData.remarks || "",
                });
            } else {
                form.reset({
                    date: format(new Date(), 'yyyy-MM-dd'),
                    machineName: "",
                    shiftA: 0,
                    shiftB: 0,
                    shiftC: 0,
                    remarks: "",
                });
            }
        }
    }, [isOpen, initialData, form]);

    const handleSubmit = async (data: FormValues) => {
        await onSubmit(data);
        form.reset();
        onClose();
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                <DialogTitle>{initialData ? 'Edit Sizing & Warping Production' : 'Add Sizing & Warping Production'}</DialogTitle>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="date"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Date</FormLabel>
                                    <FormControl>
                                        <Input type="date" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="machineName"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Machine Name</FormLabel>
                                    <FormControl>
                                        <Input placeholder="e.g. M-01" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <div className="grid grid-cols-3 gap-2">
                            <FormField
                                control={form.control}
                                name="shiftA"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Shift A</FormLabel>
                                        <FormControl>
                                            <Input type="number" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="shiftB"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Shift B</FormLabel>
                                        <FormControl>
                                            <Input type="number" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="shiftC"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Shift C</FormLabel>
                                        <FormControl>
                                            <Input type="number" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                        <FormField
                            control={form.control}
                            name="remarks"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Remarks</FormLabel>
                                    <FormControl>
                                        <Input placeholder="Optional remarks" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <div className="flex justify-end gap-2">
                            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                            <Button type="submit">{initialData ? 'Update' : 'Submit'}</Button>
                        </div>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
