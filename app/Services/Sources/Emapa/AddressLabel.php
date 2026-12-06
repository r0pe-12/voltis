<?php

namespace App\Services\Sources\Emapa;

use InvalidArgumentException;

/**
 * Splits an eMapa address label ("Podgorica, Ulica Komunica Botun 45") into
 * settlement, street and house number. The label itself is always stored
 * as eMapa gives it; this only fills the searchable parts.
 *
 * Labels in the bulk files do not all follow "settlement, street number":
 * villages have no comma ("Babljak 74"), buildings and squares without a
 * number are written the other way round ("Željeznička stanica, Kolašin"),
 * and a house number may contain a comma ("Bar, Ronkulska ulica 6,8").
 */
final class AddressLabel
{
    /**
     * Settlement and street are never empty.
     *
     * @return array{settlement: string, street: string, house_no: ?string}
     *
     * @throws InvalidArgumentException when the label is blank (callers skip such features first)
     */
    public static function parse(string $label, ?string $number): array
    {
        $label = trim($label);
        $number = $number === null ? null : trim($number);

        if ($label === '') {
            throw new InvalidArgumentException('The eMapa address label is blank.');
        }

        if ($number === '') {
            $number = null;
        }

        [$settlement, $street] = $number === null
            ? self::splitWithoutNumber($label)
            : self::splitWithNumber($label, $number);

        $settlement = trim($settlement);
        $street = trim($street);

        if ($street === '') {
            $street = $settlement;
        }

        // Not reachable with the real eMapa labels: keeps settlement and
        // street non-empty for degenerate ones such as "Kolašin," or a label
        // that is only its number.
        if ($settlement === '') {
            $settlement = $street !== '' ? $street : $label;
            $street = $settlement;
        }

        return ['settlement' => $settlement, 'street' => $street, 'house_no' => $number];
    }

    /**
     * "Bar, Zelen, Donja Brca bb" → settlement before the first comma, the
     * rest is the street; without a comma both are the label without the
     * number.
     *
     * @return array{0: string, 1: string}
     */
    private static function splitWithNumber(string $label, string $number): array
    {
        $core = str_ends_with($label, $number)
            ? substr($label, 0, -strlen($number))
            : $label;
        $core = rtrim($core, ' ,');

        $comma = strpos($core, ',');

        if ($comma === false) {
            return [$core, $core];
        }

        return [substr($core, 0, $comma), substr($core, $comma + 1)];
    }

    /**
     * "Trg Nezavisnosti, Podgorica" → settlement after the last comma, the
     * street before it; without a comma both are the label.
     *
     * @return array{0: string, 1: string}
     */
    private static function splitWithoutNumber(string $label): array
    {
        $comma = strrpos($label, ',');

        if ($comma === false) {
            return [$label, $label];
        }

        return [substr($label, $comma + 1), substr($label, 0, $comma)];
    }
}
