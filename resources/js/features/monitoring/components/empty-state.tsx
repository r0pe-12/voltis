import { Link, router } from '@inertiajs/react';
import { ArrowRight, HousePlus, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { map } from '@/routes';
import { useChatStore } from '@/stores/chat';
import emptyRoof from '../assets/empty-roof.jpg';

/** No saved roof yet (stanje-prazno-1440.png). */
export function EmptyState() {
    const askAssistant = () => {
        useChatStore.getState().setOpen(true);
        router.visit(map.url());
    };

    return (
        <section className="mx-auto flex w-full max-w-[560px] flex-col items-center text-center">
            <img
                src={emptyRoof}
                alt=""
                width={560}
                height={230}
                className="h-[230px] w-full rounded-lg object-cover"
            />
            <span className="mt-4 flex size-16 items-center justify-center rounded-lg bg-sun-100 text-sun-700">
                <HousePlus aria-hidden className="size-6" />
            </span>
            <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-ink-950">
                Još nemaš sačuvan krov
            </h2>
            <p className="mt-4 text-base text-ink-600">
                Procijeni krov na mapi, pa ga sačuvaj da svaki dan pratiš
                očekivano, izmjereno i stvarno.
            </p>
            <div className="mt-6 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                <Button asChild size="lg" className="w-full sm:w-auto">
                    <Link href={map.url()}>
                        Procijeni krov na mapi
                        <ArrowRight aria-hidden />
                    </Link>
                </Button>
                <Button
                    size="lg"
                    variant="outline"
                    className="w-full sm:w-auto"
                    onClick={askAssistant}
                >
                    <MessageCircle aria-hidden />
                    Pitaj Voltis asistenta
                </Button>
            </div>
        </section>
    );
}
