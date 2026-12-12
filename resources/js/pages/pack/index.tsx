import { Head } from '@inertiajs/react';
import { PackHeader } from '@/features/pack/components/pack-header';
import { PackSkeleton } from '@/features/pack/components/pack-skeleton';
import { PackUnavailable } from '@/features/pack/components/pack-unavailable';
import { PackWizard } from '@/features/pack/components/pack-wizard';
import { copy } from '@/features/pack/copy';
import { usePackData } from '@/features/pack/hooks/use-pack-data';
import { packBlockReason } from '@/features/pack/lib/eligibility';

type PackPageProps = {
    assessment: string;
};

const PAGE_CLASS =
    'mx-auto flex w-full max-w-296 flex-col gap-6 px-4 pt-4 pb-12 sm:px-8 sm:pt-10 sm:pb-20';

export default function PackPage({ assessment }: PackPageProps) {
    const { status, pack, simplifiedMaxKw, retry, refresh } =
        usePackData(assessment);
    const blockReason =
        pack === null ? null : packBlockReason(pack, simplifiedMaxKw);

    return (
        <>
            <Head title={copy.header.headTitle} />
            <div className={PAGE_CLASS}>
                <PackHeader simplifiedMaxKw={simplifiedMaxKw} />
                {status === 'loading' && <PackSkeleton />}
                {status === 'not_found' && (
                    <PackUnavailable state={{ kind: 'not_found' }} />
                )}
                {status === 'failed' && (
                    <PackUnavailable
                        state={{ kind: 'failed', onRetry: retry }}
                    />
                )}
                {status === 'ready' &&
                    pack !== null &&
                    blockReason !== null && (
                        <PackUnavailable
                            state={{
                                kind: 'blocked',
                                reason: blockReason,
                                assessmentId: assessment,
                            }}
                        />
                    )}
                {status === 'ready' &&
                    pack !== null &&
                    blockReason === null && (
                        <PackWizard
                            pack={pack}
                            simplifiedMaxKw={simplifiedMaxKw}
                            assessmentId={assessment}
                            onPackChanged={refresh}
                        />
                    )}
            </div>
        </>
    );
}
