import { Head } from '@inertiajs/react';

type ShowProps = {
    roof: number | string;
};

export default function Show(_props: ShowProps) {
    return (
        <>
            <Head title="Moj krov" />
            <h1>Moj krov</h1>
        </>
    );
}
