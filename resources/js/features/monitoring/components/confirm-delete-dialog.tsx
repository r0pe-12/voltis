import { router } from '@inertiajs/react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { ApiError } from '@/lib/api';
import { login } from '@/routes';

type ConfirmDeleteDialogProps = {
    triggerLabel: string;
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
};

const FAILED = 'Brisanje trenutno nije uspjelo. Pokušaj ponovo.';

/**
 * A delete that happens only after confirming in a dialog. The focus
 * starts on „Odustani"; a refused delete keeps the dialog open with the
 * server's message.
 */
export function ConfirmDeleteDialog({
    triggerLabel,
    title,
    description,
    confirmLabel,
    onConfirm,
}: ConfirmDeleteDialogProps) {
    const [open, setOpen] = useState(false);
    const [pending, setPending] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const busy = useRef(false);
    const cancelRef = useRef<HTMLButtonElement>(null);

    const changeOpen = (next: boolean) => {
        if (busy.current) {
            return;
        }

        setOpen(next);
        setMessage(null);
    };

    const confirm = async () => {
        if (busy.current) {
            return;
        }

        busy.current = true;
        setPending(true);
        setMessage(null);

        try {
            await onConfirm();
        } catch (failure) {
            if (failure instanceof ApiError && failure.status === 401) {
                router.visit(login.url());
            } else {
                setMessage(
                    failure instanceof ApiError ? failure.message : FAILED,
                );
            }
        } finally {
            busy.current = false;
            setPending(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={changeOpen}>
            <DialogTrigger asChild>
                <Button
                    variant="outline"
                    className="w-full text-destructive hover:text-destructive sm:w-auto"
                >
                    {triggerLabel}
                </Button>
            </DialogTrigger>
            <DialogContent
                showCloseButton={false}
                onOpenAutoFocus={(event) => {
                    event.preventDefault();
                    cancelRef.current?.focus();
                }}
            >
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
                {message !== null && (
                    <p role="alert" className="text-sm text-destructive">
                        {message}
                    </p>
                )}
                <DialogFooter>
                    <Button
                        ref={cancelRef}
                        variant="outline"
                        disabled={pending}
                        onClick={() => changeOpen(false)}
                    >
                        Odustani
                    </Button>
                    <Button
                        variant="destructive"
                        disabled={pending}
                        onClick={() => void confirm()}
                    >
                        {confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
