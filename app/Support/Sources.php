<?php

namespace App\Support;

use InvalidArgumentException;

/**
 * The source behind every number the UI shows (`SourceInfo`). Fixed sources
 * are listed here (URLs from SPEC §21); "param:<key>" is the source of the
 * parameter row valid today.
 */
class Sources
{
    /**
     * @var array<string, array{label: string, url: ?string, date: ?string, needs_source: bool}>
     */
    private const FIXED = [
        'pvgis' => [
            'label' => 'PVGIS 5.3 (EU JRC)',
            'url' => 'https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/getting-started-pvgis/api-non-interactive-service_en',
            'date' => null,
            'needs_source' => false,
        ],
        'open-meteo-forecast' => [
            'label' => 'Open-Meteo Forecast (CC BY 4.0)',
            'url' => 'https://open-meteo.com/en/docs',
            'date' => null,
            'needs_source' => false,
        ],
        'open-meteo-satellite' => [
            'label' => 'Open-Meteo Satellite Radiation (CC BY 4.0)',
            'url' => 'https://open-meteo.com/en/docs/satellite-radiation-api',
            'date' => null,
            'needs_source' => false,
        ],
        'overture' => [
            'label' => 'Overture Maps Foundation, zgrade (ODbL)',
            'url' => 'https://docs.overturemaps.org/guides/buildings',
            'date' => null,
            'needs_source' => false,
        ],
        'emapa' => [
            'label' => '© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore',
            'url' => 'https://emapa.me',
            'date' => null,
            'needs_source' => false,
        ],
        'nominatim' => [
            'label' => 'Nominatim, © OpenStreetMap contributors (ODbL)',
            'url' => 'https://operations.osmfoundation.org/policies/nominatim/',
            'date' => null,
            'needs_source' => false,
        ],
        'osm' => [
            'label' => '© OpenStreetMap contributors (ODbL)',
            'url' => 'https://www.openstreetmap.org/copyright',
            'date' => null,
            'needs_source' => false,
        ],
        'voltis' => [
            'label' => 'Proračun Voltisa',
            'url' => null,
            'date' => null,
            'needs_source' => false,
        ],
        'user' => [
            'label' => 'Unos korisnika',
            'url' => null,
            'date' => null,
            'needs_source' => false,
        ],
        'rules' => [
            'label' => 'Pravila ekspertnog sistema Voltisa',
            'url' => null,
            'date' => null,
            'needs_source' => false,
        ],
        'law:oie' => [
            'label' => 'Zakon o korišćenju energije iz obnovljivih izvora (Sl. list CG 82/24)',
            'url' => 'https://cedis.me/wp-content/uploads/2025/05/Zakon-o-koriscenju-energije-iz-obnovljivih-izvora.pdf',
            'date' => '2024-08-23',
            'needs_source' => false,
        ],
        'law:153-dev' => [
            'label' => 'CEDIS Procedura 153-DEV v1 o pojednostavljenom postupku priključenja kupaca-proizvođača',
            'url' => 'https://cedis.me/wp-content/uploads/2026/04/ID-153-DEV-V1-Procedura-o-pojednostavljenom-postupku-prikljucenja-kupaca-proizvodaca-na-distributivni-sistem.pdf',
            'date' => '2025-09-25',
            'needs_source' => false,
        ],
        'law:izgradnja' => [
            'label' => 'Zakon o izgradnji objekata, prečišćen tekst sa izmjenama (114/26)',
            'url' => 'https://www.ingkomora.me/cms/public/dokumenta/8156b8bbf3bf55b9b2b69b9b789d15bc.pdf',
            'date' => null,
            'needs_source' => false,
        ],
    ];

    private const PARAMETER_PREFIX = 'param:';

    /**
     * @return array{label: string, url: ?string, date: ?string, needs_source: bool}
     *
     * @throws InvalidArgumentException for an unknown source key
     */
    public static function info(string $src): array
    {
        if (str_starts_with($src, self::PARAMETER_PREFIX)) {
            return app(Parameters::class)
                ->get(substr($src, strlen(self::PARAMETER_PREFIX)))
                ->toSourceInfo();
        }

        return self::FIXED[$src] ?? throw new InvalidArgumentException("Unknown source [{$src}].");
    }

    /**
     * The sources of the given keys, keyed by source key, in the given order
     * and without duplicates.
     *
     * @param  array<array-key, string>  $srcKeys
     * @return array<string, array{label: string, url: ?string, date: ?string, needs_source: bool}>
     */
    public static function collect(array $srcKeys): array
    {
        $sources = [];

        foreach ($srcKeys as $src) {
            $sources[$src] ??= self::info($src);
        }

        return $sources;
    }
}
