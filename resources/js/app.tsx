import { createInertiaApp } from '@inertiajs/react';
import AppLayout from '@/layouts/app-layout';
import LandingLayout from '@/layouts/landing-layout';

const appName = 'Voltis';

/**
 * Pages that fill the viewport under the header and have no footer in the
 * design: the map (mapa-*) and the login split screen (prijava-*).
 */
const NO_FOOTER_PAGES = new Set(['map/index', 'auth/login']);

void createInertiaApp({
    title: (title) => {
        if (!title) {
            return appName;
        }

        return title.includes(appName) ? title : `${title} · ${appName}`;
    },
    layout: (name) => {
        if (name === 'landing/index') {
            return LandingLayout;
        }

        if (NO_FOOTER_PAGES.has(name)) {
            return [AppLayout, { footer: false }];
        }

        return AppLayout;
    },
    progress: {
        color: 'var(--color-primary)',
    },
});
