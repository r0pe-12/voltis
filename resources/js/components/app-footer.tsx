import { Link } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { AppLogo, focusRingClass, useNavItems } from '@/components/app-header';
import type { NavItem } from '@/components/app-header';
import { cn } from '@/lib/utils';
import { home } from '@/routes';

/** Footer labels of the header sections (the footer spells „Izvori" out). */
const FOOTER_LABELS: Record<NavItem['key'], string> = {
    map: 'Mapa',
    roofs: 'Moj krov',
    pack: 'Dokumentacija',
    sources: 'Izvori i parametri',
};

const focusClass = cn('rounded-sm', focusRingClass('dark'));

function ExternalLink({
    href,
    children,
}: {
    href: string;
    children: ReactNode;
}) {
    return (
        <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className={cn(
                'underline decoration-ink-600 underline-offset-2 transition-colors duration-(--duration-fast) hover:text-white hover:decoration-current',
                focusClass,
            )}
        >
            {children}
        </a>
    );
}

/**
 * Every attribution of docs/SPEC.md §18 plus eMapa, word for word. They are
 * mandatory; the map and the Izvori page repeat them. `lang` marks the lines
 * that stay in English, so a screen reader pronounces them as English.
 */
const ATTRIBUTIONS: { key: string; lang?: 'en'; content: ReactNode }[] = [
    {
        key: 'osm-overture',
        lang: 'en',
        content: (
            <>
                ©{' '}
                <ExternalLink href="https://www.openstreetmap.org/copyright">
                    OpenStreetMap contributors
                </ExternalLink>{' '}
                (ODbL) · Overture Maps Foundation (buildings)
            </>
        ),
    },
    { key: 'openfreemap', content: 'OpenFreeMap (podloga)' },
    {
        key: 'terrain',
        lang: 'en',
        content:
            'Terrain: Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers; Mapzen / AWS Terrain Tiles',
    },
    {
        key: 'copernicus-dem',
        lang: 'en',
        content:
            'Relief: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.',
    },
    {
        key: 'esa-worldcover',
        lang: 'en',
        content:
            '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium (CC BY 4.0)',
    },
    {
        key: 'open-meteo',
        lang: 'en',
        content: (
            <>
                Weather data by{' '}
                <ExternalLink href="https://open-meteo.com/">
                    Open-Meteo.com
                </ExternalLink>{' '}
                (CC BY 4.0)
            </>
        ),
    },
    {
        key: 'pvgis',
        lang: 'en',
        content: 'PVGIS © European Union (EU JRC)',
    },
    {
        key: 'emapa',
        content: '© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore',
    },
    {
        key: 'law',
        content:
            'CEDIS Procedura 153-DEV; Zakon o OIE (Sl. list CG 82/24); Zakon o izgradnji objekata (114/26)',
    },
];

const headingClass =
    'font-mono text-[11px] leading-4 tracking-[0.1em] text-ink-400 uppercase';

/**
 * Footer after docs/design/export (procjena-1440/390, landing-7-crna-gora-podnozje-1440):
 * logo and tagline, the application links, the data sources and attributions,
 * and the student-project line.
 */
export function AppFooter() {
    const items = useNavItems();

    return (
        <footer className="bg-ink-950 text-ink-300">
            <div className="px-4 pt-12 pb-8 md:px-8 md:pt-14">
                <div className="grid gap-10 md:grid-cols-2 md:gap-x-16 lg:grid-cols-[320px_180px_minmax(0,1fr)] lg:gap-y-0">
                    <div>
                        <Link
                            href={home.url()}
                            aria-label="Voltis, početna strana"
                            className={cn('block w-fit text-white', focusClass)}
                        >
                            <AppLogo className="block" />
                        </Link>
                        <p className="mt-4 max-w-[340px] text-sm leading-normal">
                            Procjena, praćenje i papiri za solarni krov u Crnoj
                            Gori. Svaki broj ima izvor.
                        </p>
                    </div>

                    <nav aria-labelledby="footer-app">
                        <h2 id="footer-app" className={headingClass}>
                            Aplikacija
                        </h2>
                        <ul className="mt-2 flex flex-col gap-2 text-sm leading-5">
                            {items.map((item) => (
                                <li key={item.key}>
                                    <Link
                                        href={item.href}
                                        className={cn(
                                            'text-ink-50 underline-offset-2 hover:text-white hover:underline',
                                            focusClass,
                                        )}
                                    >
                                        {FOOTER_LABELS[item.key]}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </nav>

                    <section
                        aria-labelledby="footer-sources"
                        className="md:col-span-2 lg:col-span-1"
                    >
                        <h2 id="footer-sources" className={headingClass}>
                            Izvori podataka i atribucije
                        </h2>
                        <ul className="mt-2 flex flex-col gap-[7px] text-[13px] leading-5">
                            {ATTRIBUTIONS.map((attribution) => (
                                <li
                                    key={attribution.key}
                                    lang={attribution.lang}
                                >
                                    {attribution.content}
                                </li>
                            ))}
                        </ul>
                    </section>
                </div>

                <div className="mt-10 flex flex-col gap-2 border-t border-ink-800 pt-5 font-mono text-xs leading-5 text-ink-400 lg:flex-row lg:justify-between lg:gap-6">
                    <p>
                        Studentski projekat · Petar Simonović 24/076 · Ana
                        Vukićević 24/136 · 2026
                    </p>
                    <p>Procjene nijesu ponuda ni pravni savjet.</p>
                </div>
            </div>
        </footer>
    );
}
