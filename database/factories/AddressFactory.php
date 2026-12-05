<?php

namespace Database\Factories;

use App\Models\Address;
use App\Support\Geo;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A house-numbered address in Podgorica as imported from eMapa.
 *
 * @extends Factory<Address>
 */
class AddressFactory extends Factory
{
    /**
     * Real street names in Podgorica.
     *
     * @var list<string>
     */
    public const array STREETS = [
        'Aerodromska', 'Dositeja Obradovića', 'Kraljevačka', 'Hajduk Veljkova', 'Njegoševa',
        'Bulevar Svetog Petra Cetinjskog', 'Hercegovačka', 'Vojislavljevića', 'Moskovska', 'Vasa Raičkovića',
    ];

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $street = fake()->randomElement(self::STREETS);
        $houseNo = (string) fake()->numberBetween(1, 120);
        $lat = fake()->latitude(42.42, 42.46);
        $lng = fake()->longitude(19.23, 19.29);

        return [
            'label' => "Podgorica, {$street} {$houseNo}",
            'settlement' => 'Podgorica',
            'street' => $street,
            'house_no' => $houseNo,
            'lat' => $lat,
            'lng' => $lng,
            'point' => Geo::point($lat, $lng),
            'source' => 'emapa',
            'fetched_at' => now(),
        ];
    }
}
