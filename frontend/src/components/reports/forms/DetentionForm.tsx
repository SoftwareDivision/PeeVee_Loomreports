import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const formSchema = z.object({
    date: z.string().min(1, "Date is required"),
    shift: z.string().min(1, "Shift is required"),
    loomNo: z.string().min(1, "Loom No is required"),
    beamKnotting: z.string().transform(val => parseFloat(val) || 0),
    beamGaitting: z.string().transform(val => parseFloat(val) || 0),
    reedChange: z.string().transform(val => parseFloat(val) || 0),
    electrical: z.string().transform(val => parseFloat(val) || 0),
    maintenance: z.string().transform(val => parseFloat(val) || 0),
    general: z.string().transform(val => parseFloat(val) || 0),
    powerFailure: z.string().transform(val => parseFloat(val) || 0),
    compressor: z.string().transform(val => parseFloat(val) || 0),
    labourShort: z.string().transform(val => parseFloat(val) || 0),
    other: z.string().transform(val => parseFloat(val) || 0),
    remarks: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

interface DetentionFormProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: any) => Promise<void>;
    initialData?: any;
}

export function DetentionForm({ isOpen, onClose, onSubmit, initialData }: DetentionFormProps) {
    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            date: format(new Date(), 'yyyy-MM-dd'),
            shift: "A",
            loomNo: "",
            beamKnotting: 0,
            beamGaitting: 0,
            reedChange: 0,
            electrical: 0,
            maintenance: 0,
            general: 0,
            powerFailure: 0,
            compressor: 0,
            labourShort: 0,
            other: 0,
            remarks: "",
        },
    });

    useEffect(() => {
        if (isOpen) {
            if (initialData) {
                form.reset({
                    ...initialData,
                    date: initialData.date.includes('T') ? initialData.date.split('T')[0] : initialData.date,
                    beamKnotting: String(initialData.beamKnotting),
                    beamGaitting: String(initialData.beamGaitting),
                    reedChange: String(initialData.reedChange),
                    electrical: String(initialData.electrical),
                    maintenance: String(initialData.maintenance),
                    general: String(initialData.general),
                    powerFailure: String(initialData.powerFailure),
                    compressor: String(initialData.compressor),
                    labourShort: String(initialData.labourShort),
                    other: String(initialData.other),
                    remarks: initialData.remarks || "",
                });
            } else {
                form.reset({
                    date: format(new Date(), 'yyyy-MM-dd'),
                    shift: "A",
                    loomNo: "",
                    beamKnotting: 0,
                    beamGaitting: 0,
                    reedChange: 0,
                    electrical: 0,
                    maintenance: 0,
                    general: 0,
                    powerFailure: 0,
                    compressor: 0,
                    labourShort: 0,
                    other: 0,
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
            <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{initialData ? 'Edit Detention Entry' : 'Add Detention Entry'}</DialogTitle>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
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
                                name="shift"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Shift</FormLabel>
                                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select shift" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="A">Shift A</SelectItem>
                                                <SelectItem value="B">Shift B</SelectItem>
                                                <SelectItem value="C">Shift C</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                        <FormField
                            control={form.control}
                            name="loomNo"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Loom No</FormLabel>
                                    <FormControl>
                                        <Input type="text" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <div className="grid grid-cols-2 gap-4">
                            <FormField control={form.control} name="beamKnotting" render={({ field }) => (
                                <FormItem><FormLabel>Beam Knotting</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>
                            )} />
                            <FormField control={form.control} name="beamGaitting" render={({ field }) => (
                                <FormItem><FormLabel>Beam Gaitting</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>
                            )} />
                            <FormField control={form.control} name="reedChange" render={({ field }) => (
                                <FormItem><FormLabel>Reed Change</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>
                            )} />
                            <FormField control={form.control} name="electrical" render={({ field }) => (
                                <FormItem><FormLabel>Electrical</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>
                            )} />
                            <FormField control={form.control} name="maintenance" render={({ field }) => (
                                <FormItem><FormLabel>Maintenance</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>
                            )} />
                            <FormField control={form.control} name="general" render={({ field }) => (
                                <FormItem><FormLabel>General</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>
                            )} />
                            <FormField control={form.control} name="powerFailure" render={({ field }) => (
                                <FormItem><FormLabel>Power Failure</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>
                            )} />
                            <FormField control={form.control} name="compressor" render={({ field }) => (
                                <FormItem><FormLabel>Compressor</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>
                            )} />
                            <FormField control={form.control} name="labourShort" render={({ field }) => (
                                <FormItem><FormLabel>Labour Short</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>
                            )} />
                            <FormField control={form.control} name="other" render={({ field }) => (
                                <FormItem><FormLabel>Other</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>
                            )} />
                        </div>

                        <FormField
                            control={form.control}
                            name="remarks"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Remarks</FormLabel>
                                    <FormControl>
                                        <Textarea className="resize-none" {...field} />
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
