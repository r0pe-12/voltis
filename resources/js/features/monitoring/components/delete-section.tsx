import { router } from '@inertiajs/react';
import { useId } from 'react';
import { home } from '@/routes';
import { index } from '@/routes/roofs';
import { deleteAccount, deleteRoof } from '../api';
import { ConfirmDeleteDialog } from './confirm-delete-dialog';

type DeleteSectionProps = {
    roof?: { id: number; label: string };
};

/** Deleting this roof or the whole account, always after confirmation. */
export function DeleteSection({ roof }: DeleteSectionProps) {
    const headingId = useId();

    return (
        <section
            aria-labelledby={headingId}
            className="mt-12 border-t border-ink-200 pt-8"
        >
            <h2
                id={headingId}
                className="font-display text-xl font-semibold text-ink-950"
            >
                Brisanje podataka
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
                Podatke možeš obrisati u svakom trenutku. Brisanje se ne može
                vratiti.
            </p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                {roof !== undefined && (
                    <ConfirmDeleteDialog
                        triggerLabel="Obriši ovaj krov"
                        title={`Obrisati krov „${roof.label}"?`}
                        description="Brišu se krov i svi njegovi podaci: prognoza, satelitska mjerenja, tvoj unos proizvodnje i kalibracija. Ovo se ne može vratiti."
                        confirmLabel="Da, obriši krov"
                        onConfirm={async () => {
                            await deleteRoof(roof.id);
                            router.visit(index.url(), { replace: true });
                        }}
                    />
                )}
                <ConfirmDeleteDialog
                    triggerLabel="Obriši nalog"
                    title="Obrisati nalog?"
                    description="Brišu se tvoj nalog, svi sačuvani krovovi sa svim podacima i procjene na kojima su napravljeni. Poslije toga se odjavljuješ. Ovo se ne može vratiti."
                    confirmLabel="Da, obriši nalog"
                    onConfirm={async () => {
                        await deleteAccount();
                        router.visit(home.url(), { replace: true });
                    }}
                />
            </div>
        </section>
    );
}
