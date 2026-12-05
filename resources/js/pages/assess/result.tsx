import { Head } from '@inertiajs/react';

type ResultProps = {
    assessment: string;
};

export default function Result(_props: ResultProps) {
    return (
        <>
            <Head title="Procjena za tvoj krov" />
            <h1>Procjena za tvoj krov</h1>
        </>
    );
}
