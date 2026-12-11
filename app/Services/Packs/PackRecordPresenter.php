<?php

namespace App\Services\Packs;

use App\Models\DocumentPack;
use Carbon\CarbonInterface;

/**
 * pack-record.json of one document pack: all seven steps in the order of
 * PackStep, whatever the stored JSON holds.
 *
 * @phpstan-type PackRecord array{id: int, assessment_id: string, step_status: array<string, string>, dates: array<string, ?string>, created_at: string, updated_at: string}
 */
final class PackRecordPresenter
{
    /**
     * @return PackRecord
     */
    public function present(DocumentPack $pack): array
    {
        return [
            'id' => $pack->id,
            'assessment_id' => $pack->assessment_id,
            'step_status' => $this->stepStatus($pack->step_status),
            'dates' => $this->dates($pack->dates),
            'created_at' => $this->timestamp($pack->created_at),
            'updated_at' => $this->timestamp($pack->updated_at),
        ];
    }

    /**
     * All seven statuses; an unknown or missing value is `todo`.
     *
     * @param  array<array-key, mixed>|null  $stored
     * @return array<string, 'todo'|'done'>
     */
    public function stepStatus(?array $stored): array
    {
        $status = [];

        foreach (PackStep::keys() as $key) {
            $status[$key] = ($stored[$key] ?? null) === 'done' ? 'done' : 'todo';
        }

        return $status;
    }

    /**
     * All seven dates; anything but a `YYYY-MM-DD` string is null.
     *
     * @param  array<array-key, mixed>|null  $stored
     * @return array<string, string|null>
     */
    public function dates(?array $stored): array
    {
        $dates = [];

        foreach (PackStep::keys() as $key) {
            $value = $stored[$key] ?? null;
            $dates[$key] = is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1 ? $value : null;
        }

        return $dates;
    }

    private function timestamp(?CarbonInterface $moment): string
    {
        return ($moment ?? now())->utc()->format('Y-m-d\TH:i:s\Z');
    }
}
