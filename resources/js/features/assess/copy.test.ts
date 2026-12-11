import { describe, expect, it } from 'vite-plus/test';
import { copy } from './copy';

describe('copy', () => {
    it('names the three steps and the 12 months', () => {
        expect(copy.stepper).toEqual(['Krov', 'Detalji', 'Procjena']);
        expect(copy.months.map((month) => month.label).join(' ')).toBe(
            'jan feb mar apr maj jun jul avg sep okt nov dec',
        );
        expect(copy.months.map((month) => month.short).join(' ')).toBe(
            'j f m a m j j a s o n d',
        );
    });

    it('offers the tilts 10, 20, 30 and 40 degrees', () => {
        expect(copy.tilt.presets).toEqual([
            { deg: 10, label: '10°', hint: 'blag' },
            { deg: 20, label: '20°', hint: 'umjeren' },
            { deg: 30, label: '30°', hint: 'najčešći' },
            { deg: 40, label: '40°', hint: 'strm' },
        ]);
        expect(
            copy.tilt.presets.map((preset) => copy.degrees(preset.deg)),
        ).toEqual(copy.tilt.presets.map((preset) => preset.label));
    });

    it('writes the parts of the details subtitle', () => {
        const { subtitle } = copy.details;

        expect(
            [
                subtitle.cadastralMunicipality('Podgorica III'),
                subtitle.area('159,93'),
                subtitle.facing('jugozapad'),
            ].join(subtitle.separator),
        ).toBe('K.O. Podgorica III · krov 159,93 m² · gleda na jugozapad');
    });

    it('writes the texts of Detalji krova that take a value', () => {
        expect(copy.advanced.priceHelp('1.300')).toBe(
            'Prazno = 1.300 €/kWp iz parametara.',
        );
        expect(copy.summary.userSide('jugozapad', '54')).toBe(
            'jugozapad · 54°',
        );
        expect(copy.summary.outlineFacing('jugozapad')).toBe(
            'Krov gleda na jugozapad',
        );
    });

    it('writes the header of the assessment', () => {
        const { header } = copy.result;

        expect(header.eyebrow('4.12.2026. u 10:45')).toBe(
            'Procjena · 4.12.2026. u 10:45',
        );
        expect(
            header.parcel('2090/144', 'Podgorica III') +
                header.roof(header.roofTypes.gable, '30', 'jugozapad'),
        ).toBe(
            'Parcela 2090/144, K.O. Podgorica III · dvovodni krov, nagib 30°, gleda na jugozapad',
        );
    });

    it('writes the hero text with and without the numbers of the user', () => {
        const { heroText } = copy.result;

        expect(heroText.unlimited('5.000', '11')).toBe(
            'Ovoliki sistem godišnje proizvede otprilike koliko potrošiš (5.000 kWh) i manji je od tvoje priključne snage (11 kW).',
        );
        expect(heroText.unlimited(null, '11')).toBe(
            'Ovoliki sistem godišnje proizvede otprilike koliko potrošiš i manji je od tvoje priključne snage (11 kW).',
        );
        expect(heroText.unlimited('5.000', null)).toBe(
            'Ovoliki sistem godišnje proizvede otprilike koliko potrošiš (5.000 kWh).',
        );
        expect(heroText.unlimited(null, null)).toBe(
            'Ovoliki sistem godišnje proizvede otprilike koliko potrošiš.',
        );
        expect(heroText.connectionLimited('11')).toBe(
            'Snaga je ograničena tvojom priključnom snagom (11 kW).',
        );
    });

    it('writes the captions of the tiles and the variants', () => {
        const { tiles, variants } = copy.result;

        expect(tiles.production.caption('1.280')).toBe(
            '1.280 kWh po kWp panela',
        );
        expect(tiles.investment.caption('1.300')).toBe('oko 1.300 €/kWp');
        expect(tiles.co2.caption('0,739')).toBe('faktor 0,739 kg po kWh');
        expect(variants.kwhYear('4.100')).toBe('4.100 kWh godišnje');
    });

    it('writes the texts of the rule list', () => {
        const { rules } = copy.result;

        expect(rules.title('3,9')).toBe('Zašto 3,9 kWp?');
        expect(rules.basis('geometrija', false)).toBe('Osnov · geometrija');
        expect(rules.basis('geometrija', true)).toBe(
            'Osnov · geometrija · čeka parametar',
        );
        expect(rules.showAll(12)).toBe('Prikaži svih 12 pravila');
    });

    it('dates a stale assessment', () => {
        expect(copy.result.stale.text('20.11.2026. u 09:00')).toBe(
            'Prikazujemo posljednju sačuvanu procjenu od 20.11.2026. u 09:00. Ništa ne izmišljamo.',
        );
    });

    it('keeps the characters of the design: ellipsis, dash, subscript, sign', () => {
        expect(copy.calculating.title).toBe('Računam procjenu…');
        expect(copy.result.next.save.saving).toBe('Čuvam…');
        expect(copy.failure.unavailable.text).toContain(
            'Ništa ne izmišljamo — pokušaj',
        );
        expect(copy.result.tiles.co2.label).toBe('Ušteda CO₂');
        expect(copy.result.tiles.payback.caption).toBe('investicija ÷ ušteda');
        expect(copy.result.chart.subtitle).toBe(
            'kWh · klimatski prosjek 2005–2023',
        );
    });

    it('uses one text for the same thing', () => {
        expect(copy.failure.retry).toBe(copy.result.stale.retry);
        expect(copy.result.next.save.action).toBe(copy.result.next.save.title);
        expect(copy.result.next.pack.action).toBe(copy.result.next.pack.title);
        expect(copy.result.rules.status.pending).toBe('čeka parametar');
    });
});
