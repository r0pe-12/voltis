import { SourceBadge } from '@/components/source-badge';
import type { PackResponse } from '@/types/contracts';
import { formatNumber } from '@/lib/format';
import { copy } from '../copy';
import { formatKw, formatPlaceName } from '../lib/format';
import { PackCard } from './pack-card';

type Row = {
    label: string;
    shortLabel?: string;
    value: string;
    shortValue?: string;
    src?: string;
};

function rows(pack: PackResponse): Row[] {
    const { prefilled } = copy;
    const result: Row[] = [];

    if (pack.installed_kw.value !== null) {
        result.push({
            label: prefilled.installedKw,
            value: `${formatKw(pack.installed_kw.value)} kW`,
            src: pack.installed_kw.src,
        });
    }

    result.push(
        { label: prefilled.primaryEnergy, value: prefilled.primaryEnergyValue },
        {
            label: prefilled.generatorType,
            value: prefilled.generatorTypeValue,
            shortValue: prefilled.generatorTypeValueShort,
        },
        { label: prefilled.operation, value: prefilled.operationValue },
        { label: prefilled.voltage, value: prefilled.voltageValue },
    );

    if (pack.kwh_year.value !== null) {
        result.push(
            {
                label: prefilled.kwhYear,
                value: `${formatNumber(pack.kwh_year.value)} kWh`,
                src: pack.kwh_year.src,
            },
            {
                label: prefilled.kwhMonth,
                shortLabel: prefilled.kwhMonthShort,
                value: prefilled.kwhMonthValue,
                src: pack.kwh_month.src,
            },
        );
    }

    if (pack.parcel_no.value !== null) {
        result.push({
            label: prefilled.parcel,
            value: prefilled.parcelValue(
                pack.parcel_no.value,
                formatPlaceName(pack.cadastral_municipality.value ?? ''),
            ),
            src: pack.parcel_no.src,
        });
    }

    return result;
}

function Responsive({ full, short }: { full: string; short?: string }) {
    if (short === undefined || short === full) {
        return <>{full}</>;
    }

    return (
        <>
            <span className="max-sm:hidden">{full}</span>
            <span className="sm:hidden">{short}</span>
        </>
    );
}

/** What Voltis already wrote into the forms, each value with its source. */
export function PrefilledCard({ pack }: { pack: PackResponse }) {
    return (
        <PackCard id="pack-prefilled" title={copy.prefilled.title}>
            <dl className="flex flex-col">
                {rows(pack).map((row) => (
                    <div
                        key={row.label}
                        className="flex min-h-10 items-center justify-between gap-3 border-b border-ink-100 py-2 last:border-b-0"
                    >
                        <dt className="text-sm text-ink-600">
                            <Responsive
                                full={row.label}
                                short={row.shortLabel}
                            />
                        </dt>
                        <dd className="flex items-center gap-2 text-right font-mono text-sm font-medium text-ink-950">
                            <span>
                                <Responsive
                                    full={row.value}
                                    short={row.shortValue}
                                />
                            </span>
                            {row.src !== undefined && (
                                <SourceBadge
                                    src={row.src}
                                    sources={pack.sources}
                                />
                            )}
                        </dd>
                    </div>
                ))}
            </dl>
        </PackCard>
    );
}
