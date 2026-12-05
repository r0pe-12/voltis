import { Head } from '@inertiajs/react';

type PackPageProps = {
    assessment: string;
};

export default function PackPage(_props: PackPageProps) {
    return (
        <>
            <Head title="Dokumentacija za priključenje" />
            <h1>Dokumentacija za priključenje</h1>
        </>
    );
}
