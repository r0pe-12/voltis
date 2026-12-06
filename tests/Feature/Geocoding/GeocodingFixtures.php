<?php

namespace Tests\Feature\Geocoding;

/**
 * Made-up answers of the geocoding sources, shaped like the recorded ones in
 * tests/Fixtures/sources.
 */
final class GeocodingFixtures
{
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
