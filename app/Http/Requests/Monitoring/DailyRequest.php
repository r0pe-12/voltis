<?php

namespace App\Http\Requests\Monitoring;

use App\Services\Monitoring\LocalDay;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;
use InvalidArgumentException;

/**
 * Query of GET /api/roofs/{roof}/daily: local days `from` … `to` (Y-m-d). Without
 * them the range is the 14 days ending tomorrow; at most 366 days.
 */
class DailyRequest extends FormRequest
{
    /**
     * The most days of one range.
     */
    public const int MAX_DAYS = 366;

    /**
     * The days of the default range.
     */
    public const int DEFAULT_DAYS = 14;

    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, list<string>>
     */
    public function rules(): array
    {
        return [
            'from' => ['date_format:Y-m-d'],
            'to' => ['date_format:Y-m-d', 'after_or_equal:from'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'from' => 'početni datum',
            'to' => 'krajnji datum',
        ];
    }

    /**
     * A range longer than MAX_DAYS is an error on `to`.
     *
     * @return list<Closure(Validator): void>
     */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            [$from, $to] = $this->range();

            if ($from->diffInDays($to) + 1 > self::MAX_DAYS) {
                $validator->errors()->add('to', 'Raspon može biti najviše '.self::MAX_DAYS.' dana.');
            }
        }];
    }

    /**
     * The validated range as local days.
     *
     * @return array{0: CarbonImmutable, 1: CarbonImmutable}
     */
    public function range(): array
    {
        return [LocalDay::parse((string) $this->input('from')), LocalDay::parse((string) $this->input('to'))];
    }

    protected function prepareForValidation(): void
    {
        if (! $this->filled('to')) {
            $this->merge(['to' => LocalDay::today()->addDay()->format('Y-m-d')]);
        }

        if ($this->filled('from')) {
            return;
        }

        try {
            $to = LocalDay::parse((string) $this->input('to'));
        } catch (InvalidArgumentException) {
            return;
        }

        $this->merge(['from' => $to->subDays(self::DEFAULT_DAYS - 1)->format('Y-m-d')]);
    }
}
