import { copy } from '../../copy';
import { PACK_STEPS, stepStatusLabel } from '../../lib/steps';
import type { PackDocumentData } from '../document-data';
import { FlowWriter } from '../flow';
import type { Measure, PdfDoc } from '../types';
import { FONT_SIZE } from '../types';
import { valueOrBlank } from './blank';
import { FORM_002_ATTACHMENTS } from './form-002';

/** The seven steps with deadlines and progress; no personal data. */
export function layoutStepsSheet(
    d: PackDocumentData,
    measure: Measure,
): PdfDoc {
    const { technical } = d.form;
    const object = [
        d.location,
        technical.parcelNo.trim() === ''
            ? ''
            : `parcela ${technical.parcelNo.trim()}`,
        technical.cadastralMunicipality.trim() === ''
            ? ''
            : `K.O. ${technical.cadastralMunicipality.trim()}`,
    ]
        .filter((part) => part !== '')
        .join(', ');
    const power =
        d.installedKw === '' ? valueOrBlank('', 8) : `${d.installedKw} kW`;
    const noteValues = {
        decisionDays: d.decisionDays,
        installedKw: d.installedKw,
    };
    const w = new FlowWriter({
        title: 'Koraci i rokovi priključenja',
        measure,
        header: { kind: 'plain' },
    });

    w.text('Koraci i rokovi priključenja', {
        weight: 'bold',
        size: FONT_SIZE.heading,
    })
        .text(copy.header.subtitle, { size: FONT_SIZE.note })
        .gap(10)
        .text(`Objekat: ${valueOrBlank(object, 20)} · Snaga: ${power}`)
        .gap(10)
        .table(
            [
                ['#', 'Korak', 'Rok ili napomena', 'Stanje'],
                ...PACK_STEPS.map((key, index) => [
                    String(index + 1),
                    copy.steps.items[key].title,
                    copy.steps.items[key].note(noteValues),
                    stepStatusLabel(key, d.progress, d.decisionDays) ?? '',
                ]),
            ],
            [24, 190, 174, 95],
            { boldFirstRow: true },
        )
        .gap(12)
        .text(copy.download.bring001Title, { weight: 'bold' });

    for (const item of copy.download.bring001) {
        w.text(`- ${item}`, { indent: 12 });
    }

    w.gap(8).text('Uz obavještenje 002 ponesi:', { weight: 'bold' });

    for (const item of FORM_002_ATTACHMENTS) {
        w.text(`- ${item}`, { indent: 12 });
    }

    return w.finish();
}
