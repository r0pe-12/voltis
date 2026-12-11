<?php

namespace App\Services\Packs;

/**
 * The seven steps of the simplified CEDIS connection procedure (SPEC §13.5),
 * in the order the user goes through them. The keys are stable: they are the
 * keys of `step_status` and `dates` in pack-record.json.
 */
enum PackStep: string
{
    case SubmitRequest = 'submit_request';
    case TechnicalConditions = 'technical_conditions';
    case BuildingNotice = 'building_notice';
    case Installation = 'installation';
    case CompletionNotice = 'completion_notice';
    case CedisInspection = 'cedis_inspection';
    case SupplyContract = 'supply_contract';

    /**
     * @return list<string>
     */
    public static function keys(): array
    {
        return array_map(fn (self $step): string => $step->value, self::cases());
    }

    /**
     * @return array<string, 'todo'>
     */
    public static function initialStatus(): array
    {
        return array_fill_keys(self::keys(), 'todo');
    }

    /**
     * @return array<string, null>
     */
    public static function initialDates(): array
    {
        return array_fill_keys(self::keys(), null);
    }
}
