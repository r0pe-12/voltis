<?php

namespace App\Services\Geocoding;

use App\Contracts\Data\GeocodeCandidate;
use App\Contracts\Geocoder;
use App\Contracts\NominatimClient;
use App\Exceptions\SourceUnavailable;
use Illuminate\Contracts\Database\Query\Expression;
use Illuminate\Database\Grammar;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Address search that asks Nominatim only when Voltis' own eMapa tables have
 * nothing: addresses first, then streets, then Nominatim.
 *
 * A house number must match exactly ("Aerodromska 2" never returns
 * "Aerodromska 22"); when it does not exist the street is returned as a point
 * on its line. A settlement named in the query puts its places first without
 * filtering out the others ("Aerodromska 22 Berane" lists Berane, then
 * Podgorica). Text is compared folded (see AddressQuery) with pg_trgm
 * word_similarity; the user's text only ever reaches SQL as a bound value.
 */
final class LocalFirstGeocoder implements Geocoder
{
    public const float MIN_WORD_SIMILARITY = 0.6;

    public const int MAX_CANDIDATES = 5;

    /**
     * The best matching streets that get a point and a settlement.
     */
    private const int MAX_STREETS = 20;

    private const int STREET_POINT_DECIMALS = 6;

    private const string SOURCE = 'emapa';

    public function __construct(private NominatimClient $nominatim) {}

    /**
     * @return list<GeocodeCandidate>
     *
     * @throws SourceUnavailable when nothing is found locally and Nominatim does not answer
     */
    public function search(string $query): array
    {
        $candidates = $this->searchLocally(AddressQuery::parse($query, $this->knownSettlements()));

        return $candidates !== [] ? $candidates : $this->nominatim->search($query);
    }

    /**
     * @return list<GeocodeCandidate>
     */
    private function searchLocally(AddressQuery $query): array
    {
        if ($query->text === '') {
            return $query->houseNo !== null && $query->settlement !== null
                ? $this->settlementHouses($query->settlement, $query->houseNo)
                : [];
        }

        if ($query->houseNo !== null) {
            $houseNo = $query->houseNo;
            $addresses = $this->similarAddresses(
                $query,
                fn (Builder $addresses): Builder => $this->whereHouseNumber($addresses, $houseNo),
            );

            return $addresses !== [] ? $addresses : $this->streets($query);
        }

        $namedPlaces = $this->similarAddresses(
            $query,
            fn (Builder $addresses): Builder => $addresses->where(
                fn (Builder $withoutNumber): Builder => $withoutNumber->whereNull('house_no')->orWhere('house_no', ''),
            ),
        );

        return $this->firstPerLabel([...$namedPlaces, ...$this->streets($query)]);
    }

    /**
     * A house in a village whose addresses carry the village name as the
     * street ("Babljak 74"); an exact match counts as full similarity.
     *
     * @return list<GeocodeCandidate>
     */
    private function settlementHouses(string $settlement, string $houseNo): array
    {
        $matches = DB::table('addresses')
            ->select(['id', 'label', 'settlement', 'lat', 'lng'])
            ->selectRaw('1 as score')
            ->where('settlement', $settlement)
            ->where('street', $settlement);

        return $this->rankedAddresses($this->whereHouseNumber($matches, $houseNo), $settlement);
    }

    /**
     * Addresses whose "settlement street" contains the query text.
     *
     * @param  callable(Builder): Builder  $constrain  the house number condition
     * @return list<GeocodeCandidate>
     */
    private function similarAddresses(AddressQuery $query, callable $constrain): array
    {
        $scoredAddresses = DB::table('addresses')
            ->select(['id', 'label', 'settlement', 'lat', 'lng'])
            ->addSelect(self::similarityScore("settlement || ' ' || street"))
            ->addBinding($query->text, 'select');

        $matches = DB::query()
            ->fromSub($constrain($scoredAddresses), 'scored_addresses')
            ->where('score', '>=', self::MIN_WORD_SIMILARITY);

        return $this->rankedAddresses($matches, $query->settlement);
    }

    /**
     * eMapa writes house numbers like "24A" and "24 A"; the query's number is
     * folded and has no spaces.
     */
    private function whereHouseNumber(Builder $addresses, string $houseNo): Builder
    {
        return $addresses->whereRaw("lower(replace(house_no, ' ', '')) = ?", [$houseNo]);
    }

    /**
     * The best MAX_CANDIDATES of the matching addresses, one per label.
     *
     * @param  Builder  $matches  rows with id, label, settlement, lat, lng and score
     * @return list<GeocodeCandidate>
     */
    private function rankedAddresses(Builder $matches, ?string $preferredSettlement): array
    {
        $firstPerLabel = DB::query()
            ->fromSub($matches, 'matches')
            ->distinct('label')
            ->orderBy('label');

        $ranked = DB::query()->fromSub(
            $this->orderByRank($firstPerLabel, $preferredSettlement)->orderBy('id'),
            'first_per_label',
        );

        $addresses = $this->orderByRank($ranked, $preferredSettlement)
            ->orderBy('label')
            ->orderBy('id')
            ->limit(self::MAX_CANDIDATES)
            ->get();

        return array_values($addresses->map(fn (object $address): GeocodeCandidate => new GeocodeCandidate(
            $address->label,
            (float) $address->lat,
            (float) $address->lng,
            self::SOURCE,
        ))->all());
    }

    /**
     * Streets whose name contains the query text, each as the point of its
     * line closest to its centroid (on the line even for a street in several
     * parts), labelled with the settlement of the nearest address.
     *
     * @return list<GeocodeCandidate>
     */
    private function streets(AddressQuery $query): array
    {
        $scoredStreets = DB::table('streets')
            ->select(['id', 'name', 'geom'])
            ->addSelect(self::similarityScore('name'))
            ->addBinding($query->text, 'select');

        $matchingStreets = DB::query()
            ->fromSub($scoredStreets, 'scored_streets')
            ->where('score', '>=', self::MIN_WORD_SIMILARITY)
            ->orderByDesc('score')
            ->orderBy('name')
            ->orderBy('id')
            ->limit(self::MAX_STREETS);

        $streetPoints = DB::query()
            ->fromSub($matchingStreets, 'matching_streets')
            ->select(['id', 'name', 'score'])
            ->selectRaw('ST_ClosestPoint(geom, ST_Centroid(geom)) as point');

        $nearestSettlement = DB::table('addresses')
            ->select('settlement')
            ->orderByRaw('addresses.point <-> street_points.point')
            ->limit(1);

        $locatedStreets = DB::query()
            ->fromSub($streetPoints, 'street_points')
            ->select(['id', 'name', 'score', 'point'])
            ->selectSub($nearestSettlement, 'settlement');

        $streets = DB::query()
            ->fromSub($locatedStreets, 'located_streets')
            ->select(['id', 'name', 'settlement'])
            ->selectRaw('ST_Y(point) as lat')
            ->selectRaw('ST_X(point) as lng');

        $streets = $this->orderByRank($streets, $query->settlement)
            ->orderBy('name')
            ->orderBy('id')
            ->get();

        return $this->firstPerLabel(array_values($streets->map(fn (object $street): GeocodeCandidate => new GeocodeCandidate(
            $street->settlement === null ? $street->name : "{$street->settlement}, {$street->name}",
            round((float) $street->lat, self::STREET_POINT_DECIMALS),
            round((float) $street->lng, self::STREET_POINT_DECIMALS),
            self::SOURCE,
        ))->all()));
    }

    /**
     * How much of the query text (the one bound value) the folded column
     * expression contains, selected as "score". The SQL is built here from a
     * column expression, never from user text; the query builder takes other
     * raw SQL than literal strings only as an expression (as App\Support\Geo).
     */
    private static function similarityScore(string $columnExpression): Expression
    {
        $sql = 'word_similarity(?::text, '.AddressQuery::foldSql($columnExpression).') as score';

        return new class($sql) implements Expression
        {
            public function __construct(private readonly string $sql) {}

            public function getValue(Grammar $grammar): string
            {
                return $this->sql;
            }
        };
    }

    /**
     * Places in the preferred settlement first, then the most similar.
     */
    private function orderByRank(Builder $rows, ?string $preferredSettlement): Builder
    {
        return $rows
            ->when(
                $preferredSettlement !== null,
                fn (Builder $preferred): Builder => $preferred->orderByRaw('coalesce(settlement = ?, false) desc', [$preferredSettlement]),
            )
            ->orderByDesc('score');
    }

    /**
     * The first candidate of every label, at most MAX_CANDIDATES.
     *
     * @param  list<GeocodeCandidate>  $candidates
     * @return list<GeocodeCandidate>
     */
    private function firstPerLabel(array $candidates): array
    {
        $unique = [];

        foreach ($candidates as $candidate) {
            $unique[$candidate->label] ??= $candidate;
        }

        return array_slice(array_values($unique), 0, self::MAX_CANDIDATES);
    }

    /**
     * Settlement names as eMapa writes them, for recognising one in a query.
     *
     * @return list<string>
     */
    private function knownSettlements(): array
    {
        $settlements = DB::table('addresses')
            ->distinct()
            ->orderBy('settlement')
            ->pluck('settlement');

        return array_values($settlements->map(fn (mixed $settlement): string => (string) $settlement)->all());
    }
}
