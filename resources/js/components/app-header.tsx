import { Form, Link, router, usePage } from '@inertiajs/react';
import { ChevronDown, House, LogOut, Menu, UserRound, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import {
    Sheet,
    SheetClose,
    SheetContent,
    SheetDescription,
    SheetTitle,
    SheetTrigger,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { home, login, map, pack, sources } from '@/routes';
import { logout } from '@/routes/auth';
import { index as myRoofs } from '@/routes/roofs';
import { useAssessmentStore } from '@/stores/assessment';
import type { User } from '@/types/auth';

/**
 * Height of the header in px: 56 on a phone (`h-14`), 64 from the `md`
 * breakpoint (768 px) up (`md:h-16`). A full-height page under the header
 * (the map) subtracts it from `100svh`.
 */
export const APP_HEADER_HEIGHT = { base: 56, md: 64 } as const;

/**
 * `app` — white bar with a bottom border, in the page flow (every page but the landing);
 * `landing` — transparent bar fixed over the dark landing scene.
 */
export type AppHeaderVariant = 'app' | 'landing';

export type NavItem = {
    key: 'map' | 'roofs' | 'pack' | 'sources';
    label: string;
    href: string;
    active: boolean;
};

/**
 * Design-system focus (ds-komponente): a 2 px `ring` ring 2 px off the
 * surface — the white bar and menus, or the dark landing scene.
 */
export function focusRingClass(surface: 'light' | 'dark'): string {
    return cn(
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none',
        surface === 'dark'
            ? 'focus-visible:ring-offset-ink-950'
            : 'focus-visible:ring-offset-card',
    );
}

/**
 * The Voltis logo from docs/design/logo/voltis-logo.svg: the sun in `sun-500`,
 * the roof and the wordmark in `currentColor`.
 */
export function AppLogo({ className }: { className?: string }) {
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            width="91"
            height="32"
            viewBox="0 0 91 32"
            aria-hidden="true"
            className={cn('shrink-0', className)}
        >
            <path
                className="fill-sun-500"
                d="M7.09 17.77q-.809-2.186-.514-4.499 .296-2.312 1.628-4.225 1.332-1.913 3.398-2.993 2.067-1.079 4.398-1.079 2.331 0 4.398 1.079 2.066 1.08 3.398 2.993 1.332 1.913 1.628 4.225 .295 2.313-.514 4.499l-8.91-7.42z"
            />
            <path
                fill="currentColor"
                d="M2.912 22.694l12-10q.229-.191 .509-.292 .281-.102 .579-.102 .298 0 .579 .102 .28 .101 .509 .292l12 10q.26 .216 .417 .516 .157 .299 .188 .636 .031 .337-.07 .66-.101 .323-.317 .582-.217 .26-.516 .417-.299 .157-.636 .188-.337 .031-.66-.07-.323-.101-.582-.317l-12-10 1.088-1.306 1.088 1.306-12 10q-.259 .216-.582 .317-.323 .101-.66 .07-.337-.031-.636-.188-.299-.157-.516-.417-.216-.259-.317-.582-.101-.323-.07-.66 .031-.337 .188-.636 .157-.3 .417-.516z"
            />
            <path
                fill="currentColor"
                transform="translate(40 3)"
                d="M4.813 20l-4.695-14.518h3.459l3.277 11.865h.064l3.223-11.865h3.453l-4.689 14.518zM17.893 20.306q-1.644 0-2.928-.671-1.283-.672-2.008-2.014-.726-1.349-.726-3.379 0-2.1 .752-3.443 .752-1.348 2.036-2.003 1.289-.655 2.906-.655 1.676 0 2.949 .676 1.273 .672 1.987 2.02 .714 1.348 .714 3.4 0 2.1-.746 3.443-.747 1.342-2.036 1.987-1.284 .639-2.9 .639zM17.962 17.927q.769 0 1.3-.408 .532-.414 .811-1.209 .285-.795 .285-1.901 0-1.198-.306-2.031-.301-.832-.865-1.278-.559-.451-1.353-.451-.747 0-1.284 .419-.532 .419-.817 1.219-.284 .8-.284 1.918 0 1.756 .666 2.739 .666 .983 1.847 .983zM24.351 20v-15.292h3.18v15.292zM33.11 20.247q-1.917 0-2.873-.999-.951-.999-.951-3.067v-5.231h-1.311v-2.057h.194q1.208-.145 1.719-.795 .515-.65 .628-1.955l.027-.301h1.88v2.61h2.75v2.573h-2.75v4.882q0 .843 .403 1.214 .408 .365 1.031 .365 .322 0 .671-.096 .355-.097 .645-.274v2.814q-.634 .194-1.144 .253-.505 .064-.919 .064zM35.955 20v-11.548h3.18v11.548zM37.523 7.464q-.918 0-1.407-.392-.483-.392-.483-1.128 0-.757 .489-1.144 .488-.392 1.401-.392 .935 0 1.418 .397 .489 .398 .489 1.139 0 .72-.489 1.122-.483 .398-1.418 .398zM45.192 20.306q-1.145 0-2.127-.231-.978-.231-1.698-.736-.719-.51-1.095-1.353-.371-.843-.301-2.047l2.787-.241q.017 .811 .323 1.326 .311 .511 .87 .747 .558 .231 1.337 .231 .838 0 1.386-.279 .553-.285 .553-.892 0-.371-.231-.596-.231-.226-.757-.398-.526-.171-1.429-.381-1.063-.258-1.944-.526-.881-.269-1.52-.65-.634-.387-.972-.967-.333-.585-.333-1.456 0-1.165 .623-1.992 .628-.833 1.735-1.279 1.111-.445 2.567-.445 1.321 0 2.46 .419 1.139 .419 1.794 1.353 .655 .935 .505 2.465l-2.729 .28q.065-.715-.209-1.198-.269-.489-.779-.731-.51-.247-1.214-.247-.838 0-1.31 .323-.473 .317-.473 .821 0 .409 .29 .672 .295 .263 .875 .435 .58 .166 1.445 .354 .758 .151 1.563 .382 .806 .225 1.499 .623 .693 .392 1.122 1.042 .43 .65 .43 1.654 0 1.064-.591 1.858-.585 .795-1.708 1.23-1.122 .43-2.744 .43z"
            />
        </svg>
    );
}

/** Path of the current Inertia page, without the query string or hash. */
function currentPath(url: string): string {
    return url.split(/[?#]/)[0] ?? '/';
}

function startsWithSegment(path: string, prefix: string): boolean {
    return path === prefix || path.startsWith(`${prefix}/`);
}

/**
 * The application sections of the header and the footer, with the one the
 * current page belongs to marked active. „Dokumentacija" needs an assessment:
 * the one of the current page (`/procjena/{id}`, `/dokumentacija/{id}`), else
 * the last result in this tab, else „Izvori", which names the CEDIS procedure
 * and the laws the papers come from.
 */
export function useNavItems(): NavItem[] {
    const page = usePage();
    const lastAssessmentId = useAssessmentStore(
        (state) => state.result?.id ?? null,
    );
    const path = currentPath(page.url);
    const pageAssessment = page.props.assessment;
    const assessmentId =
        typeof pageAssessment === 'string' ? pageAssessment : lastAssessmentId;

    return [
        {
            key: 'map',
            label: 'Mapa',
            href: map.url(),
            active:
                startsWithSegment(path, '/mapa') ||
                startsWithSegment(path, '/procjena'),
        },
        {
            key: 'roofs',
            label: 'Moj krov',
            href: myRoofs.url(),
            active:
                startsWithSegment(path, '/moj-krov') ||
                startsWithSegment(path, '/prijava'),
        },
        {
            key: 'pack',
            label: 'Dokumentacija',
            href:
                assessmentId === null
                    ? sources.url()
                    : pack.url(assessmentId),
            active: startsWithSegment(path, '/dokumentacija'),
        },
        {
            key: 'sources',
            label: 'Izvori',
            href: sources.url(),
            active: startsWithSegment(path, '/izvori'),
        },
    ];
}

/** Closes a menu as soon as Inertia navigates to another page. */
function useCloseOnNavigate(setOpen: (open: boolean) => void): void {
    useEffect(() => router.on('navigate', () => setOpen(false)), [setOpen]);
}

function LogoutForm({ className }: { className: string }) {
    return (
        <Form {...logout.form()} className="contents">
            {({ processing }) => (
                <button
                    type="submit"
                    disabled={processing}
                    className={className}
                >
                    <LogOut aria-hidden="true" className="size-4" />
                    Odjava
                </button>
            )}
        </Form>
    );
}

const menuItemClass =
    'flex h-10 w-full items-center gap-2 rounded-sm px-3 text-left text-sm font-medium text-ink-700 transition-colors duration-(--duration-fast) hover:bg-muted hover:text-ink-950 focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none disabled:opacity-50';

function UserMenu({
    user,
    variant,
}: {
    user: User;
    variant: AppHeaderVariant;
}) {
    const [open, setOpen] = useState(false);
    useCloseOnNavigate(setOpen);

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
                className={cn(
                    'inline-flex h-10 max-w-64 items-center gap-2 rounded-md border px-3 text-[15px] font-semibold transition-colors duration-(--duration-fast)',
                    variant === 'landing'
                        ? 'border-white/60 bg-white/8 text-white hover:bg-white/15'
                        : 'border-input bg-card text-ink-950 hover:bg-muted',
                    focusRingClass(variant === 'landing' ? 'dark' : 'light'),
                )}
            >
                <UserRound aria-hidden="true" className="size-4 shrink-0" />
                <span className="sr-only">Meni korisnika: </span>
                <span className="truncate max-lg:sr-only">
                    {user.name ?? user.email}
                </span>
                <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
            </PopoverTrigger>
            <PopoverContent
                align="end"
                aria-label="Meni korisnika"
                className="w-64 gap-0 p-1.5"
            >
                <div className="px-3 pt-2 pb-2.5">
                    <p className="font-mono text-[11px] tracking-[0.1em] text-ink-500 uppercase">
                        Prijavljen nalog
                    </p>
                    <p className="mt-1 truncate text-sm text-ink-950">
                        {user.email}
                    </p>
                </div>
                <Separator className="mb-1.5" />
                <Link href={myRoofs.url()} className={menuItemClass}>
                    <House aria-hidden="true" className="size-4" />
                    Moj krov
                </Link>
                <LogoutForm className={menuItemClass} />
            </PopoverContent>
        </Popover>
    );
}

function MobileMenu({
    items,
    user,
    variant,
}: {
    items: NavItem[];
    user: User | null;
    variant: AppHeaderVariant;
}) {
    const [open, setOpen] = useState(false);
    useCloseOnNavigate(setOpen);

    return (
        <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
                aria-label="Otvori meni"
                className={cn(
                    'inline-flex size-11 items-center justify-center rounded-md transition-colors duration-(--duration-fast) md:hidden',
                    variant === 'landing'
                        ? 'text-white hover:bg-white/10'
                        : 'text-ink-950 hover:bg-muted',
                    focusRingClass(variant === 'landing' ? 'dark' : 'light'),
                )}
            >
                <Menu aria-hidden="true" className="size-6" />
            </SheetTrigger>
            <SheetContent
                side="right"
                showCloseButton={false}
                className="gap-0 bg-card p-0 text-ink-950"
            >
                <div className="flex h-14 items-center justify-between border-b border-border px-4">
                    <SheetTitle className="sr-only">Meni</SheetTitle>
                    <SheetDescription className="sr-only">
                        Djelovi aplikacije i nalog
                    </SheetDescription>
                    <AppLogo className="text-ink-950" />
                    <SheetClose
                        aria-label="Zatvori meni"
                        className={cn(
                            '-mr-1.5 inline-flex size-11 items-center justify-center rounded-md text-ink-950 hover:bg-muted',
                            focusRingClass('light'),
                        )}
                    >
                        <X aria-hidden="true" className="size-6" />
                    </SheetClose>
                </div>
                <nav
                    aria-label="Glavni meni"
                    className="flex flex-col gap-1 p-3"
                >
                    {items.map((item) => (
                        <Link
                            key={item.key}
                            href={item.href}
                            aria-current={item.active ? 'page' : undefined}
                            className={cn(
                                'flex h-12 items-center rounded-md px-3 text-base transition-colors duration-(--duration-fast) hover:bg-muted',
                                focusRingClass('light'),
                                item.active
                                    ? 'bg-muted font-semibold text-ink-950'
                                    : 'font-medium text-ink-600',
                            )}
                        >
                            {item.label}
                        </Link>
                    ))}
                </nav>
                <Separator />
                <div className="flex flex-col gap-1 p-3">
                    {user === null ? (
                        <Link
                            href={login.url()}
                            className={cn(
                                'flex h-11 items-center justify-center rounded-md border border-input bg-card text-[15px] font-semibold text-ink-950 transition-colors duration-(--duration-fast) hover:bg-muted',
                                focusRingClass('light'),
                            )}
                        >
                            Prijava
                        </Link>
                    ) : (
                        <>
                            <p className="px-3 pb-1 font-mono text-[11px] tracking-[0.1em] text-ink-500 uppercase">
                                Prijavljen nalog
                            </p>
                            <p className="truncate px-3 pb-2 text-sm text-ink-950">
                                {user.email}
                            </p>
                            <Link
                                href={myRoofs.url()}
                                className={menuItemClass}
                            >
                                <House aria-hidden="true" className="size-4" />
                                Moj krov
                            </Link>
                            <LogoutForm className={menuItemClass} />
                        </>
                    )}
                </div>
            </SheetContent>
        </Sheet>
    );
}

/**
 * Header after docs/design/export (procjena-1440/390, landing-1-zora-1440/390):
 * logo, the four sections in the middle (a sheet on a phone) and the user menu —
 * „Prijava" for a guest, „Moj krov" and „Odjava" (form POST /auth/logout) for
 * a signed-in user.
 */
export function AppHeader({ variant = 'app' }: { variant?: AppHeaderVariant }) {
    const user = usePage().props.auth.user;
    const items = useNavItems();
    const isLanding = variant === 'landing';

    return (
        <header
            className={cn(
                'z-40 h-14 md:h-16',
                isLanding
                    ? 'fixed inset-x-0 top-0 bg-linear-to-b from-ink-950/80 to-ink-950/0 text-white'
                    : 'relative border-b border-border bg-card text-ink-950',
            )}
        >
            <div className="grid h-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:px-8">
                <Link
                    href={home.url()}
                    aria-label="Voltis, početna strana"
                    className={cn(
                        'justify-self-start rounded-sm',
                        focusRingClass(isLanding ? 'dark' : 'light'),
                    )}
                >
                    <AppLogo />
                </Link>

                <nav
                    aria-label="Glavni meni"
                    className="hidden items-center gap-8 md:flex"
                >
                    {items.map((item) => (
                        <Link
                            key={item.key}
                            href={item.href}
                            aria-current={item.active ? 'page' : undefined}
                            className={cn(
                                'rounded-sm text-[15px] whitespace-nowrap transition-colors duration-(--duration-fast)',
                                focusRingClass(isLanding ? 'dark' : 'light'),
                                isLanding
                                    ? item.active
                                        ? 'font-semibold text-white'
                                        : 'font-medium text-ink-200 hover:text-white'
                                    : item.active
                                      ? 'font-semibold text-ink-950'
                                      : 'font-medium text-ink-500 hover:text-ink-950',
                            )}
                        >
                            {item.label}
                        </Link>
                    ))}
                </nav>

                <div className="flex items-center justify-self-end">
                    <div className="hidden md:block">
                        {user === null ? (
                            <Link
                                href={login.url()}
                                className={cn(
                                    'inline-flex h-10 items-center rounded-md border px-4 text-[15px] font-semibold transition-colors duration-(--duration-fast)',
                                    isLanding
                                        ? 'border-white/60 bg-white/8 text-white hover:bg-white/15'
                                        : 'border-input bg-card text-ink-950 hover:bg-muted',
                                    focusRingClass(
                                        isLanding ? 'dark' : 'light',
                                    ),
                                )}
                            >
                                Prijava
                            </Link>
                        ) : (
                            <UserMenu user={user} variant={variant} />
                        )}
                    </div>
                    <MobileMenu items={items} user={user} variant={variant} />
                </div>
            </div>
        </header>
    );
}
