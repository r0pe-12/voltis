import type { ReactNode } from 'react';
import { AppFooter } from '@/components/app-footer';
import { AppHeader } from '@/components/app-header';

/**
 * Layout of the landing (`/`): the header floats transparent over the dark
 * scene from the very top, the footer follows the story.
 */
export default function LandingLayout({ children }: { children: ReactNode }) {
    return (
        <div className="min-h-svh bg-ink-950 text-ink-50">
            <a
                href="#sadrzaj"
                className="sr-only rounded-md bg-card text-sm font-semibold text-ink-950 shadow-md focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950 focus-visible:outline-none"
            >
                Preskoči na sadržaj
            </a>
            <AppHeader variant="landing" />
            <main id="sadrzaj">{children}</main>
            <AppFooter />
        </div>
    );
}
