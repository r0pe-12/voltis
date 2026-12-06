<?php

use App\Contracts\Data\GeocodeCandidate;
use App\Contracts\Geocoder;
use App\Contracts\NominatimClient;
use App\Exceptions\SourceUnavailable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\Feature\Geocoding\GeocodingFixtures;

/**
 * @param  list<GeocodeCandidate>  $candidates
 * @return list<string>
 */
function labels(array $candidates): array
{
    return array_map(fn (GeocodeCandidate $candidate): string => $candidate->label, $candidates);
}

beforeEach(function (): void {
    GeocodingFixtures::sample();
    $this->nominatim = $this->mock(NominatimClient::class);
    $this->geocoder = app(Geocoder::class);
});

it('finds an address with a house number', function (string $query, array $expectedLabels): void {
    $this->nominatim->shouldNotReceive('search');

    expect(labels($this->geocoder->search($query)))->toBe($expectedLabels);
})->with([
    'Aerodromska 22 Podgorica' => ['Aerodromska 22 Podgorica', ['Podgorica, Aerodromska 22', 'Berane, Aerodromska 22']],
    'aerodromska 22, berane' => ['aerodromska 22, berane', ['Berane, Aerodromska 22', 'Podgorica, Aerodromska 22']],
    'Aerodromska 22' => ['Aerodromska 22', ['Berane, Aerodromska 22', 'Podgorica, Aerodromska 22']],
    'Aerodromska 2 Berane' => ['Aerodromska 2 Berane', ['Berane, Aerodromska 2']],
    'Dositeja Obradovica 2' => ['Dositeja Obradovica 2', ['Podgorica, Dositeja Obradovića 2']],
    'Babljak 74' => ['Babljak 74', ['Babljak 74']],
    'Njegoševa 18 Herceg Novi' => ['Njegoševa 18 Herceg Novi', ['Herceg Novi, Njegoseva 18']],
]);

it('returns the exact eMapa point and source', function (): void {
    $this->nominatim->shouldNotReceive('search');

    $candidate = $this->geocoder->search('Aerodromska 22 Podgorica')[0];

    expect($candidate->lat)->toBe(42.431993)
        ->and($candidate->lng)->toBe(19.277539)
        ->and($candidate->source)->toBe('emapa');
});

it('finds named places without a number', function (string $query, array $expectedLabels): void {
    $this->nominatim->shouldNotReceive('search');

    expect(labels($this->geocoder->search($query)))->toBe($expectedLabels);
})->with([
    'zeljeznicka stanica kolasin' => ['zeljeznicka stanica kolasin', ['Željeznička stanica, Kolašin']],
    'Trg Nezavisnosti' => ['Trg Nezavisnosti', ['Trg Nezavisnosti, Podgorica']],
]);

it('falls back to the street when the house number does not exist', function (): void {
    $this->nominatim->shouldNotReceive('search');

    $candidates = $this->geocoder->search('Aerodromska 23 Podgorica');

    expect(labels($candidates))->toBe(['Podgorica, Aerodromska', 'Berane, Aerodromska'])
        ->and($candidates[0]->source)->toBe('emapa');

    $distanceToStreet = DB::scalar(
        'select ST_Distance(geom, ST_SetSRID(ST_MakePoint(?, ?), 4326)) from streets where id = 100392447',
        [$candidates[0]->lng, $candidates[0]->lat],
    );

    expect($distanceToStreet)->toBeLessThan(1e-6);
});

it('gives one candidate for a street split into segments', function (): void {
    $this->nominatim->shouldNotReceive('search');

    $candidates = $this->geocoder->search('Avda Medjedovica');

    expect(labels($candidates))->toBe(['Podgorica, Avda Međedovića'])
        ->and($candidates[0]->lat)->toEqualWithDelta(42.435134, 1e-6)
        ->and($candidates[0]->lng)->toEqualWithDelta(19.278175, 1e-6);
});

it('asks Nominatim only when nothing is found locally', function (): void {
    $nominatimCandidate = new GeocodeCandidate('Vuka Karadžića 5, Podgorica, Crna Gora', 42.44, 19.25, 'nominatim');
    $this->nominatim->shouldReceive('search')->once()->with('Vuka Karadžića 5 Podgorica')->andReturn([$nominatimCandidate]);

    expect($this->geocoder->search('Vuka Karadžića 5 Podgorica'))->toBe([$nominatimCandidate]);
});

it('sends a bare settlement to Nominatim', function (): void {
    $this->nominatim->shouldReceive('search')->once()->with('Kolašin')->andReturn([]);

    expect($this->geocoder->search('Kolašin'))->toBe([]);
});

it('uses Nominatim when the eMapa tables are empty', function (): void {
    DB::table('addresses')->delete();
    DB::table('streets')->delete();
    $this->nominatim->shouldReceive('search')->once()->with('Aerodromska 22 Podgorica')->andReturn([]);

    expect($this->geocoder->search('Aerodromska 22 Podgorica'))->toBe([]);
});

it('lets SourceUnavailable through when nothing is local', function (): void {
    $this->nominatim->shouldReceive('search')->once()->andThrow(new SourceUnavailable('nominatim', 'http_status'));

    expect(fn () => $this->geocoder->search('Vuka Karadžića 5 Podgorica'))->toThrow(SourceUnavailable::class);
});

it('returns at most five candidates with one per label', function (): void {
    $this->nominatim->shouldNotReceive('search');
    GeocodingFixtures::address('Podgorica, Aerodromska 22', 'Podgorica', 'Aerodromska', '22', 42.432100, 19.277600);

    foreach (['Bar', 'Budva', 'Nikšić', 'Žabljak'] as $settlement) {
        GeocodingFixtures::address("{$settlement}, Aerodromska 22", $settlement, 'Aerodromska', '22', 42.0, 19.0);
    }

    expect(labels($this->geocoder->search('Aerodromska 22 Podgorica')))->toBe([
        'Podgorica, Aerodromska 22',
        'Bar, Aerodromska 22',
        'Berane, Aerodromska 22',
        'Budva, Aerodromska 22',
        'Nikšić, Aerodromska 22',
    ]);
});

it('matches a house number regardless of letter case and spaces', function (): void {
    $this->nominatim->shouldNotReceive('search');
    GeocodingFixtures::address('Podgorica, Aerodromska 24 A', 'Podgorica', 'Aerodromska', '24 A', 42.4318, 19.2776);

    expect(labels($this->geocoder->search('Aerodromska 24a Podgorica')))->toBe(['Podgorica, Aerodromska 24 A']);
});

it('treats SQL in the query as plain text', function (): void {
    $query = "Aerodromska'); DROP TABLE addresses; -- 22";
    $this->nominatim->shouldReceive('search')->once()->with($query)->andReturn([]);

    expect($this->geocoder->search($query))->toBe([])
        ->and(Schema::hasTable('addresses'))->toBeTrue()
        ->and(DB::table('addresses')->count())->toBe(9);
});
