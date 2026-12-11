<?php

namespace App\Services\Monitoring;

/**
 * One day of a production entry with its outcome: `status` is new, replace,
 * unchanged or error; `error` is a ProductionError code. A manual day has no
 * `line` and no `input`; a row without a valid date has no `day`.
 */
final readonly class ImportRow
{
    public const string NEW = 'new';

    public const string REPLACE = 'replace';

    public const string UNCHANGED = 'unchanged';

    public const string ERROR = 'error';

    public function __construct(
        public ?int $line,
        public ?string $input,
        public ?string $day,
        public ?float $kwh,
        public string $status,
        public ?float $previousKwh,
        public ?string $error,
    ) {}

    /**
     * @return array{line: ?int, input: ?string, day: ?string, kwh: ?float, status: string, previous_kwh: ?float, error: ?string}
     */
    public function toArray(): array
    {
        return [
            'line' => $this->line,
            'input' => $this->input,
            'day' => $this->day,
            'kwh' => $this->kwh,
            'status' => $this->status,
            'previous_kwh' => $this->previousKwh,
            'error' => $this->error,
        ];
    }
}
