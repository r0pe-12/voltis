import { expect, it } from 'vite-plus/test';
import { emptyProgress } from '../../lib/steps';
import { filledForm, packFixture } from '../../test/fixtures';
import { bodyText, expectInOrder, measure } from '../../test/pdf';
import { toDocumentData } from '../document-data';
import { layoutStepsSheet } from './steps-sheet';

it('lists the steps with deadlines and no personal data', () => {
    const progress = emptyProgress();
    progress.step_status.submit_request = 'done';
    progress.dates.submit_request = '2026-12-04';
    const text = bodyText(
        layoutStepsSheet(
            toDocumentData(packFixture(), filledForm(), progress, '2026-12-04'),
            measure,
        ),
    );

    expectInOrder(text, [
        'Objekat: Podgorica, parcela 2090/144, K.O. Podgorica III · Snaga: 3,9 kW',
        '1 Predaja zahtjeva 001 na arhivi CEDIS-a Dopuna u roku od 3 dana ako nešto fali. predato: 4.12.2026.',
        '2 CEDIS izdaje tehničke uslove ili odbija Najkasnije 30 dana. rok: 3.1.2027.',
        '4 Ugradnja (izvođač) Specifikacija iz procjene: 3,9 kWp.',
        'Uz zahtjev 001 ponesi:',
        'Uz obavještenje 002 ponesi:',
    ]);
    expect(text).not.toContain('Đurović');
    expect(text).not.toContain('0101990210005');
});
