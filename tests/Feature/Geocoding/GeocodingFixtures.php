<?php

namespace Tests\Feature\Geocoding;

use App\Support\Geo;
use Illuminate\Support\Facades\DB;

/**
 * Made-up answers of the geocoding sources, shaped like the recorded ones in
 * tests/Fixtures/sources, and a sample of the eMapa addresses and streets.
 */
final class GeocodingFixtures
{
    /**
     * Real eMapa rows from storage/app/emapa; streets are cut down to the
     * first and the last point of every part. Two "Aerodromska 22" (Podgorica
     * and Berane), named places without a number (A7, A8), "Njegoseva"
     * without the caron (A9) and "Avda Međedovića" in two segments (S2, S5).
     */
    public static function sample(): void
    {
        self::address('Podgorica, Aerodromska 22', 'Podgorica', 'Aerodromska', '22', 42.431993, 19.277539);
        self::address('Berane, Aerodromska 22', 'Berane', 'Aerodromska', '22', 42.848118, 19.861803);
        self::address('Berane, Aerodromska 2', 'Berane', 'Aerodromska', '2', 42.849575, 19.862318);
        self::address('Podgorica, Dositeja Obradovića 2', 'Podgorica', 'Dositeja Obradovića', '2', 42.43233, 19.276735);
        self::address('Podgorica, Dositeja Obradovića 30', 'Podgorica', 'Dositeja Obradovića', '30', 42.42957, 19.275272);
        self::address('Babljak 74', 'Babljak', 'Babljak', '74', 42.830535, 19.513687);
        self::address('Trg Nezavisnosti, Podgorica', 'Podgorica', 'Trg Nezavisnosti', null, 42.441293, 19.262898);
        self::address('Željeznička stanica, Kolašin', 'Kolašin', 'Željeznička stanica', null, 42.819643, 19.537082);
        self::address('Herceg Novi, Njegoseva 18', 'Herceg Novi', 'Njegoseva', '18', 42.42721, 18.556425);

        self::street(100171029, 'Aerodromska', [[[19.86255696, 42.84968933], [19.86156365, 42.84675023]]]);
        self::street(100145425, 'Avda Međedovića', [[[19.27793517, 42.43512354], [19.27841457, 42.43514461]]]);
        self::street(100392447, 'Aerodromska', [
            [[19.27862026, 42.43113578], [19.2759635, 42.4334944]],
            [[19.27596351, 42.43349439], [19.27683946, 42.43498419]],
            [[19.27862038, 42.43113566], [19.27971254, 42.43175035]],
        ]);
        self::street(100392529, 'Dositeja Obradovića', [[[19.27532685, 42.42959812], [19.27733642, 42.43244521]]]);
        self::street(31187434615659, 'Avda Međedovića', [
            [[19.2822347, 42.4348971], [19.281751, 42.4338112]],
            [[19.2823094, 42.4353356], [19.2814938, 42.4338481]],
        ]);
    }

    /**
     * One eMapa address row.
     */
    public static function address(string $label, string $settlement, string $street, ?string $houseNo, float $lat, float $lng): void
    {
        DB::table('addresses')->insert([
            'label' => $label,
            'settlement' => $settlement,
            'street' => $street,
            'house_no' => $houseNo,
            'lat' => $lat,
            'lng' => $lng,
            'point' => Geo::point($lat, $lng),
            'source' => 'emapa',
            'fetched_at' => now(),
        ]);
    }

    /**
     * One eMapa street row.
     *
     * @param  list<list<array{0: float, 1: float}>>  $parts  lines of [lng, lat] points
     */
    public static function street(int $id, string $name, array $parts): void
    {
        DB::table('streets')->insert([
            'id' => $id,
            'name' => $name,
            'geom' => Geo::multi(Geo::fromGeoJson(['type' => 'MultiLineString', 'coordinates' => $parts])),
            'source' => 'emapa',
            'fetched_at' => now(),
        ]);
    }

    /**
     * A synthetic Nominatim jsonv2 answer: two usable places and one item
     * without lat that the client must skip.
     *
     * @return list<array<string, mixed>>
     */
    public static function nominatimResponse(): array
    {
        return [
            [
                'place_id' => 57068301,
                'osm_type' => 'node',
                'osm_id' => 4512339871,
                'lat' => '42.4319930',
                'lon' => '19.2775390',
                'category' => 'place',
                'type' => 'house',
                'importance' => 0.00009999999999998899,
                'display_name' => '22, Aerodromska, Zabjelo, Podgorica, Glavni grad Podgorica, 81000, Crna Gora',
                'boundingbox' => ['42.4319430', '42.4320430', '19.2774890', '19.2775890'],
            ],
            [
                'place_id' => 57102488,
                'osm_type' => 'way',
                'osm_id' => 31245870,
                'lat' => '42.4410000',
                'lon' => '19.2630000',
                'category' => 'place',
                'type' => 'square',
                'importance' => 0.21547830926874623,
                'display_name' => 'Trg nezavisnosti, Podgorica, Crna Gora',
                'boundingbox' => ['42.4405120', '42.4414880', '19.2623310', '19.2636690'],
            ],
            [
                'place_id' => 57188014,
                'osm_type' => 'way',
                'osm_id' => 28061399,
                'lon' => '19.2700000',
                'category' => 'highway',
                'type' => 'residential',
                'importance' => 0.05340401388570989,
                'display_name' => 'Pokvarena stavka',
                'boundingbox' => ['42.4300000', '42.4310000', '19.2690000', '19.2710000'],
            ],
        ];
    }
}
