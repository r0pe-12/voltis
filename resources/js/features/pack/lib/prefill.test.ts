import { expect, it } from 'vite-plus/test';
import { packFixture } from '../test/fixtures';
import { chatMeterNumber, prefillForm } from './prefill';

it('prefills what Voltis knows', () => {
    const form = prefillForm(packFixture(), '2026-12-04', null);

    expect(form.technical.objectType).toBe('porodična stambena kuća');
    expect(form.technical.parcelNo).toBe('2090/144');
    expect(form.technical.cadastralMunicipality).toBe('Podgorica III');
    expect(form.personal.objectAddress.place).toBe('Podgorica');
    expect(form.technical.plantName).toBe('Fotonaponska elektrana 3,9 kW');
    expect(form.connection.plannedConnection).toBe('februar 2027.');
    expect(form.connection.date).toBe('4.12.2026.');
    expect(form.connection.meterNo).toBe('');
    expect(form.personal.jmb).toBe('');
    expect(form.saveDraft).toBe(true);
});

it('leaves unknown places empty and formats eMapa capitals', () => {
    const unknown = prefillForm(
        packFixture({
            location: { value: null, src: 'user' },
            parcel_no: { value: null, src: 'user' },
        }),
        '2026-12-04',
        null,
    );

    expect(unknown.personal.objectAddress.place).toBe('');
    expect(unknown.connection.place).toBe('');
    expect(unknown.technical.parcelNo).toBe('');

    const capitals = prefillForm(
        packFixture({
            cadastral_municipality: { value: 'PODGORICA III', src: 'emapa' },
            location: { value: 'PODGORICA', src: 'emapa' },
        }),
        '2026-12-04',
        null,
    );

    expect(capitals.technical.cadastralMunicipality).toBe('Podgorica III');
    expect(capitals.personal.objectAddress.place).toBe('Podgorica');
});

it('prefills the meter number from the chat', () => {
    expect(
        prefillForm(packFixture(), '2026-12-04', '12345678').connection.meterNo,
    ).toBe('12345678');
    expect(chatMeterNumber({ meterNumber: ' 87654321 ' })).toBe('87654321');
    expect(chatMeterNumber({ meterNumber: '' })).toBeNull();
    expect(chatMeterNumber({ meterNumber: null })).toBeNull();
    expect(chatMeterNumber({})).toBeNull();
    expect(chatMeterNumber({ meterNumber: 42 })).toBeNull();
});
