<?php

namespace App\Services\Geocoding;

/**
 * A free-text address query split into the street text, the house number and
 * a known settlement ("Aerodromska 22, Berane" → "aerodromska", "22",
 * "Berane"). Text and house number are folded; the settlement keeps the form
 * it has in the addresses table.
 *
 * Folding stands in for the unaccent extension (only postgis and pg_trgm are
 * enabled): people type "Zeljeznicka" and "Medjedovica", and eMapa itself has
 * "Njegoseva" without the caron, so the query and the columns are folded by
 * the same rule in PHP (fold) and in SQL (foldSql).
 */
final readonly class AddressQuery
{
    /**
     * A comma that is not between two digits separates words; "6,8" is a
     * house number and keeps its comma.
     */
    private const string SEPARATING_COMMA = '/(?<!\d),|,(?!\d)/u';

    /**
     * Any run of whitespace, including no-break and other Unicode spaces.
     */
    private const string SPACES = '/[\s\p{Z}]+/u';

    /**
     * A folded house number token: "22", "22a", "6,8", "12/3", "4-6" or "bb".
     */
    private const string HOUSE_NUMBER = '/^(\d+[a-z]?([,\/-]\d+[a-z]?)*|bb)$/u';

    /**
     * Lower-case letters with diacritics and what they fold to.
     *
     * @var array<string, string>
     */
    private const array DIACRITICS = ['č' => 'c', 'ć' => 'c', 'š' => 's', 'ž' => 'z', 'đ' => 'dj'];

    /**
     * @param  string  $text  folded words without the house number and the settlement; may be ''
     * @param  string|null  $houseNo  folded house number token, null when the query has none
     * @param  string|null  $settlement  known settlement in its original form, null when the query names none
     */
    public function __construct(
        public string $text,
        public ?string $houseNo,
        public ?string $settlement,
    ) {}

    /**
     * Lower case with č, ć → c, š → s, ž → z and đ → dj; nothing else (no
     * trimming, punctuation stays).
     */
    public static function fold(string $value): string
    {
        return strtr(mb_strtolower($value), self::DIACRITICS);
    }

    /**
     * The SQL expression that folds like fold(). Đ is replaced separately
     * because lower() under the C locale leaves non-ASCII letters as they are.
     *
     * @param  string  $expression  a column expression or a placeholder written in code, never user text
     */
    public static function foldSql(string $expression): string
    {
        return "replace(replace(lower(translate({$expression}, 'ČĆŠŽčćšž', 'CCSZccsz')), 'đ', 'dj'), 'Đ', 'dj')";
    }

    /**
     * The house number is the last token that looks like one; the settlement
     * is the known one (most words first, then the longest) whose words stand
     * next to each other in the query.
     *
     * @param  list<string>  $knownSettlements  settlement names as stored in the addresses table
     */
    public static function parse(string $query, array $knownSettlements): self
    {
        $tokens = self::tokens($query);

        $houseNo = null;
        $houseNoPosition = self::lastHouseNumberPosition($tokens);

        if ($houseNoPosition !== null) {
            $houseNo = $tokens[$houseNoPosition];
            array_splice($tokens, $houseNoPosition, 1);
        }

        $settlement = null;

        foreach (self::mostWordsFirst($knownSettlements) as ['name' => $knownSettlement, 'tokens' => $settlementTokens]) {
            $settlementPosition = self::sequencePosition($tokens, $settlementTokens);

            if ($settlementPosition !== null) {
                $settlement = $knownSettlement;
                array_splice($tokens, $settlementPosition, count($settlementTokens));

                break;
            }
        }

        return new self(implode(' ', $tokens), $houseNo, $settlement);
    }

    /**
     * Folded words of a value, split on spaces and on commas that are not
     * between two digits. fold() goes through mb_strtolower, which replaces
     * invalid UTF-8, so the patterns cannot fail on the folded value.
     *
     * @return list<string>
     */
    private static function tokens(string $value): array
    {
        $separated = (string) preg_replace(self::SEPARATING_COMMA, ' ', self::fold($value));

        return preg_split(self::SPACES, $separated, -1, PREG_SPLIT_NO_EMPTY) ?: [];
    }

    /**
     * @param  list<string>  $tokens
     */
    private static function lastHouseNumberPosition(array $tokens): ?int
    {
        for ($position = count($tokens) - 1; $position >= 0; $position--) {
            if (preg_match(self::HOUSE_NUMBER, $tokens[$position]) === 1) {
                return $position;
            }
        }

        return null;
    }

    /**
     * Known settlements with their folded words, most words first, then the
     * longest; a settlement without words is left out.
     *
     * @param  list<string>  $knownSettlements
     * @return list<array{name: string, tokens: non-empty-list<string>}>
     */
    private static function mostWordsFirst(array $knownSettlements): array
    {
        $candidates = [];

        foreach ($knownSettlements as $knownSettlement) {
            $settlementTokens = self::tokens($knownSettlement);

            if ($settlementTokens !== []) {
                $candidates[] = ['name' => $knownSettlement, 'tokens' => $settlementTokens];
            }
        }

        usort($candidates, fn (array $first, array $second): int => self::sizeOf($second['tokens']) <=> self::sizeOf($first['tokens']));

        return $candidates;
    }

    /**
     * Word count, then length, for ordering settlements.
     *
     * @param  list<string>  $settlementTokens
     * @return array{0: int, 1: int}
     */
    private static function sizeOf(array $settlementTokens): array
    {
        return [count($settlementTokens), mb_strlen(implode(' ', $settlementTokens))];
    }

    /**
     * Where the needle's tokens first stand next to each other in the tokens.
     *
     * @param  list<string>  $tokens
     * @param  non-empty-list<string>  $needle
     */
    private static function sequencePosition(array $tokens, array $needle): ?int
    {
        $needleLength = count($needle);

        for ($start = 0; $start + $needleLength <= count($tokens); $start++) {
            if (array_slice($tokens, $start, $needleLength) === $needle) {
                return $start;
            }
        }

        return null;
    }
}
