import { expect, it } from 'vite-plus/test';
import { emptyAddress } from '../lib/form';
import { emptyProgress } from '../lib/steps';
import { filledForm, packFixture } from '../test/fixtures';
import { addressLine, fullName, toDocumentData } from './document-data';

it('formats the numbers of the assessment', () => {
    const data = toDocumentData(
        packFixture(),
        filledForm(),
        emptyProgress(),
        '2026-12-04',
    );

    expect(data.kwhMonth).toEqual([
        '246',
        '273',
        '409',
        '468',
        '533',
        '569',
        '620',
        '578',
        '460',
        '374',
        '244',
        '219',
    ]);
    expect(data.installedKw).toBe('3,9');
    expect(data.kwhYear).toBe('4.994');
    expect(data.location).toBe('Podgorica');
    expect(data.decisionDays).toBe(30);
});

it('leaves an unknown production empty', () => {
    const data = toDocumentData(
        packFixture({ kwh_year: { value: null } }),
        filledForm(),
        emptyProgress(),
        '2026-12-04',
    );

    expect(data.kwhYear).toBe('');
    expect(data.kwhMonth).toEqual(Array.from({ length: 12 }, () => ''));
});

it('writes names and addresses like the forms', () => {
    const { personal } = filledForm();

    expect(fullName(personal, 'last_first')).toBe('Đurović Šćepan Čedo');
    expect(fullName(personal, 'first_last')).toBe('Čedo Šćepan Đurović');
    expect(fullName({ ...personal, fatherName: '' }, 'last_first')).toBe(
        'Đurović Čedo',
    );
    expect(addressLine(personal.residence)).toBe(
        'Ulica Slobode 12, 81000 Podgorica',
    );
    expect(addressLine({ ...emptyAddress(), place: 'Podgorica' })).toBe(
        'Podgorica',
    );
    expect(addressLine(emptyAddress())).toBe('');
});
