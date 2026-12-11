import { expect, it } from 'vite-plus/test';
import { packFixture } from '../test/fixtures';
import { monophaseWarning, packBlockReason, packChecks } from './eligibility';

it('allows the showcase roof', () => {
    const pack = packFixture();

    expect(packBlockReason(pack, 16)).toBeNull();
    expect(packChecks(pack, 16).every((check) => check.ok)).toBe(true);
    expect(packChecks(pack, 16).map((check) => check.label)).toEqual([
        'Objekat je u Crnoj Gori',
        'Snaga 3,9 kW je do 16 kW: pojednostavljeni postupak',
        'Snaga ne prelazi priključnu snagu (11 kW)',
        'Objekat nije zgrada sa više stanova',
    ]);
    expect(packChecks(pack, null)[1].label).toBe(
        'Snaga 3,9 kW je u granici pojednostavljenog postupka',
    );
    expect(monophaseWarning(pack)).toBeNull();
});

it('explains each reason without a pack', () => {
    expect(
        packBlockReason(
            packFixture({
                eligible: false,
                building_type: 'apartment_building',
            }),
            16,
        ),
    ).toContain('Za zgradu sa više stanova');
    expect(
        packBlockReason(
            packFixture({
                eligible: false,
                installed_kw: { value: 12 },
                connection_kw: { value: 11 },
            }),
            16,
        ),
    ).toBe(
        'Snaga 12 kW prelazi priključnu snagu 11 kW (Zakon o OIE čl. 62 st. 1). Smanji snagu u procjeni.',
    );
    expect(
        packBlockReason(
            packFixture({
                eligible: false,
                regime: 'net_billing',
                installed_kw: { value: 20 },
                connection_kw: { value: 22 },
            }),
            16,
        ),
    ).toBe(
        'Snaga 20 kW je iznad granice pojednostavljenog postupka od 16 kW: važi redovni postupak, za koji Voltis ne pravi paket.',
    );
    expect(
        packBlockReason(
            packFixture({ eligible: false, in_montenegro: false }),
            16,
        ),
    ).toBe('Objekat nije u Crnoj Gori, pa CEDIS postupak ne važi.');
    expect(
        packBlockReason(
            packFixture({ eligible: false, installed_kw: { value: null } }),
            16,
        ),
    ).toBe('Za ovu procjenu nema preporučene snage, pa nema ni paketa.');
    expect(packBlockReason(packFixture({ eligible: false }), 16)).toBe(
        'Uslovi za pojednostavljeni postupak nijesu ispunjeni.',
    );
});

it('warns about a single-phase connection', () => {
    expect(monophaseWarning(packFixture({ phases: 1 }))).not.toBeNull();
});
