/**
 * The data sources and attributions on /izvori (SPEC §12.1 ekran 7, §18).
 * The layout's footer keeps its own attribution list (with links) and does
 * not export it, so the page lists the same lines here as plain text.
 */

export type DataSource = {
    name: string;
    /** What Voltis takes from the source. */
    use: string;
    /** How often the source is read. */
    cadence: string;
};

export const DATA_SOURCES: DataSource[] = [
    {
        name: 'PVGIS 5.3 (EU JRC)',
        use: 'godišnja i mjesečna proizvodnja, horizont terena',
        cadence: 'klimatski prosjek 2005–2023',
    },
    {
        name: 'Open-Meteo Forecast',
        use: 'zračenje, temperatura i vjetar po satima',
        cadence: 'svakog sata',
    },
    {
        name: 'Open-Meteo Satellite Radiation',
        use: 'izmjereno zračenje po satima',
        cadence: 'svakog sata, kasni oko 20 min',
    },
    {
        name: 'Overture Maps (buildings)',
        use: 'obrisi i visine zgrada na mapi',
        cadence: 'po uvozu',
    },
    {
        name: 'eMapa (TELETEH DOO)',
        use: 'objekti, parcele i adrese',
        cadence: 'na klik; adrese: uvoz 4.12.2026.',
    },
    {
        name: 'OpenFreeMap',
        use: 'podloga mape',
        cadence: 'statično',
    },
    {
        name: 'AWS Terrain Tiles (EU-DEM)',
        use: '3D teren i sjenčenje reljefa',
        cadence: 'statično',
    },
    {
        name: 'Copernicus DEM GLO-30',
        use: 'reljef Crne Gore na naslovnoj (30 m, voda iz maske vode)',
        cadence: 'statično',
    },
    {
        name: 'ESA WorldCover 2021',
        use: 'boja tla na reljefu naslovne (šuma, kamen, polja, naselja)',
        cadence: 'statično',
    },
    {
        name: 'Nominatim (OpenStreetMap)',
        use: 'rezervno geokodiranje adrese',
        cadence: 'po upitu',
    },
    {
        name: 'Zakon o OIE 82/24 · CEDIS 153-DEV · Zakon o izgradnji objekata 114/26',
        use: 'pravila ekspertnog sistema i obrasci',
        cadence: 'kad se propis promijeni',
    },
];

/** Every mandatory attribution, word for word, in the order of the design. */
export const ATTRIBUTIONS: string[] = [
    '© OpenStreetMap contributors (ODbL) · Overture Maps Foundation (buildings)',
    'OpenFreeMap (podloga)',
    'Terrain: Europe terrain data produced using Copernicus data and information funded by the European Union – EU-DEM layers; Mapzen / AWS Terrain Tiles',
    'Relief: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.',
    '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium (CC BY 4.0)',
    'Weather data by Open-Meteo.com (CC BY 4.0)',
    'PVGIS © European Union (EU JRC)',
    '© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore',
    'CEDIS Procedura 153-DEV; Zakon o OIE (Sl. list CG 82/24); Zakon o izgradnji objekata (114/26)',
];
