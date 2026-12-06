<?php

namespace App\Services\Rules;

use App\Contracts\Data\Recommendation;
use App\Contracts\Data\RuleInput;
use App\Contracts\ExpertSystem;
use App\Exceptions\MissingParameter;
use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\ForwardChainer;
use App\Services\Rules\Engine\WorkingMemory;
use App\Support\Parameters;
use InvalidArgumentException;

/**
 * Sizes the system and picks the billing regime by forward chaining over the
 * rules R1 to R12, with the thresholds valid today from parameters.
 */
class ForwardChainingExpertSystem implements ExpertSystem
{
    private const array BUILDING_TYPES = ['house', 'apartment_building', 'other'];

    public function __construct(
        private readonly Parameters $parameters,
        private readonly ForwardChainer $chainer,
    ) {}

    /**
     * @throws InvalidArgumentException naming the first impossible field; a
     *                                  valid input is the caller's duty
     * @throws MissingParameter when a threshold valid today is missing or has
     *                          no value
     */
    public function evaluate(RuleInput $in): Recommendation
    {
        $this->validate($in);

        $chain = $this->chainer->run(
            RuleSet::all(),
            WorkingMemory::fromInput($in),
            RuleThresholds::fromParameters($this->parameters),
        );

        $memory = $chain->memory;
        $kwp = $this->known($memory, Fact::FinalKwp);
        $regime = $this->known($memory, Fact::Regime);

        return new Recommendation(
            kwp: $kwp === null ? null : (float) $kwp,
            regime: $regime === null ? 'out_of_scope' : (string) $regime,
            packEligible: $this->known($memory, Fact::ConnectionOk) === true
                && $this->known($memory, Fact::PackOffered) === true
                && $this->known($memory, Fact::PackBlockedShared) !== true,
            rules: $chain->results,
            warnings: $chain->warnings,
        );
    }

    private function validate(RuleInput $in): void
    {
        $positive = 'must be finite and greater than 0';
        $checks = [
            'annualConsumptionKwh' => [$this->isPositive($in->annualConsumptionKwh), $positive],
            'specificYield' => [$this->isPositive($in->specificYield), $positive],
            'connectionKw' => [$this->isPositive($in->connectionKw), $positive],
            'maxRoofKwp' => [$in->maxRoofKwp === null || $this->isPositive($in->maxRoofKwp), "must be null or {$positive}"],
            'phases' => [$in->phases === 1 || $in->phases === 3, 'must be 1 or 3'],
            'aspectDeg' => [$in->aspectDeg >= -180.0 && $in->aspectDeg <= 180.0, 'must be between -180 and 180'],
            'buildingType' => [in_array($in->buildingType, self::BUILDING_TYPES, true), 'must be one of '.implode(', ', self::BUILDING_TYPES)],
            'kwpOverride' => [$in->kwpOverride === null || $this->isPositive($in->kwpOverride), "must be null or {$positive}"],
        ];

        foreach ($checks as $field => [$valid, $requirement]) {
            if (! $valid) {
                throw new InvalidArgumentException("RuleInput {$field} {$requirement}.");
            }
        }
    }

    private function isPositive(float $value): bool
    {
        return is_finite($value) && $value > 0.0;
    }

    /**
     * The fact's value, or null when it was never asserted.
     */
    private function known(WorkingMemory $memory, Fact $fact): mixed
    {
        return $memory->has($fact) ? $memory->get($fact) : null;
    }
}
