<?php

use App\Support\Geo;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\DB;

it('geocodes an eMapa address in the shape of geocode.json', function (): void {
    DB::table('addresses')->insert([
        'label' => 'Podgorica, Aerodromska 22',
        'settlement' => 'Podgorica',
        'street' => 'Aerodromska',
        'house_no' => '22',
        'lat' => 42.431993,
        'lng' => 19.277539,
        'point' => Geo::point(42.431993, 19.277539),
        'source' => 'emapa',
        'fetched_at' => now(),
    ]);

    $response = $this->getJson(route('api.geocode', ['q' => 'Aerodromska 22 Podgorica']));

    $response->assertOk();
    expectMatchesContract($response, 'geocode.json');
})->skip('tok: geocode-sources');

it('lists the current parameters in the shape of parameters.json', function (): void {
    $this->seed(ParametersSeeder::class);

    $response = $this->getJson(route('api.parameters'));

    $response->assertOk();
    expectMatchesContract($response, 'parameters.json');
})->skip('tok: geocode-sources');
