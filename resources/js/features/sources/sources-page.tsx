import { ParametersCard } from './parameters-card';
import { AttributionsCard, DataSourcesCard } from './source-cards';
import { useParameters } from './use-parameters';

/**
 * The content of /izvori after docs/design/export (izvori-1440/390): where
 * every number comes from — the current parameters from the server, the
 * outside data sources and the attributions. No layout and no `<Head>`, so
 * it renders without an Inertia page.
 */
export function SourcesPage() {
    const { status, rows, reload } = useParameters();

    return (
        <div className="px-4 pt-6 pb-8 md:px-8 md:pt-10 md:pb-16">
            <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 md:gap-8">
                <header className="flex flex-col gap-2">
                    <p className="font-mono text-xs leading-4 tracking-[0.1em] text-muted-foreground uppercase">
                        Izvori i parametri
                    </p>
                    <h1 className="font-display text-2xl leading-tight font-bold tracking-tight text-ink-950 md:text-3xl">
                        Odakle dolazi svaki broj
                    </h1>
                    <p className="text-sm leading-normal text-ink-600 md:text-base">
                        Nijedna tarifa, cijena ni faktor nije upisan u kod.
                        Vrijednosti koje tim još nije potvrdio nose oznaku
                        „nepotvrđeno“.
                    </p>
                </header>
                <ParametersCard status={status} rows={rows} onRetry={reload} />
                <DataSourcesCard />
                <AttributionsCard />
            </div>
        </div>
    );
}
