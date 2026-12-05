import { Head } from '@inertiajs/react';

type ProductionProps = {
    roof: number | string;
};

export default function Production(_props: ProductionProps) {
    return (
        <>
            <Head title="Unos proizvodnje" />
            <h1>Unos proizvodnje</h1>
        </>
    );
}
