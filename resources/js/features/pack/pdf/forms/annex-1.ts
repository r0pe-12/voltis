import type { PackDocumentData } from '../document-data';
import { FlowWriter } from '../flow';
import type { Measure, PdfDoc } from '../types';
import { FONT_SIZE } from '../types';
import { valueOrBlank } from './blank';

/** Prilog 1, the statement of the contractor, as in the original (p. 14). */
export function layoutAnnex1(d: PackDocumentData, measure: Measure): PdfDoc {
    const { technical } = d.form;
    const parcel = [
        technical.cadastralMunicipality.trim(),
        technical.parcelNo.trim(),
    ]
        .filter((part) => part !== '')
        .join(', ');

    return new FlowWriter({
        title: 'Prilog 1 – izjava izvođača',
        measure,
        header: { kind: 'plain' },
    })
        .text('Prilog 1:')
        .gap(18)
        .field('', technical.contractorName.trim(), { indent: 40 })
        .text('(naziv privrednog društva, pravnog lica odnosno preduzetnika)', {
            align: 'center',
            size: FONT_SIZE.note,
        })
        .gap(18)
        .text('I Z J A V L J U J E M', { weight: 'bold', align: 'center' })
        .gap(8)
        .text('DA JE OBJEKAT - ELEKTRANA', { align: 'center' })
        .gap(8)
        .table(
            [
                ['Naziv:', technical.plantName],
                ['Lokacija (mjesto):', d.location],
                ['Katastarska opština i parcela:', parcel],
                ['Tip objekta:', technical.objectType],
                ['Namjena objekta:', technical.plantPurpose],
                ['Korišćena primarna energija:', 'sunce'],
            ],
            [190, 293],
        )
        .gap(14)
        .text('I. izgrađen u skladu sa:', { weight: 'bold' })
        .gap(4)
        .text(
            `- Tehničkim uslovima za priključenje elektrane na distributivni sistem električne energije izdatim od strane CEDIS-a broj: ${valueOrBlank(technical.conditionsNo)}, i da su obezbjeđene sve definisane mjere zaštite u skladu sa definisanim uslovima,`,
            { indent: 24 },
        )
        .gap(4)
        .text(
            '- Zakonom, propisima, standardima, tehničkim normativima i normama kvaliteta za ovu vrstu Objekta, te da',
            { indent: 24 },
        )
        .gap(18)
        .text('DA NEMA SKRIVENIH MANA I DA JE PODOBAN ZA UPOTREBU', {
            weight: 'bold',
            align: 'center',
        })
        .gap(18)
        .text(
            'Pod krivičnom i materijalnom odgovornošću izjavljujemo da su svi podaci navedeni u ovoj izjavi istiniti.',
        )
        .gap(12)
        .signatures(['(mjesto i datum)', '(potpis ovlašćenog lica)'])
        .finish();
}
