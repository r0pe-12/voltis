<?php

namespace App\Services\Rules\Engine;

use App\Contracts\Data\RuleInput;
use LogicException;

/**
 * The facts known so far. Facts are only added, never changed, and a fact
 * asserted as null still counts as known.
 */
final class WorkingMemory
{
    /**
     * @var array<string, mixed>
     */
    private array $facts = [];

    /**
     * Memory with every input fact asserted, including the null ones.
     */
    public static function fromInput(RuleInput $in): self
    {
        return (new self)
            ->add(Fact::ConsumptionKwh, $in->annualConsumptionKwh)
            ->add(Fact::SpecificYield, $in->specificYield)
            ->add(Fact::MaxRoofKwp, $in->maxRoofKwp)
            ->add(Fact::ConnectionKw, $in->connectionKw)
            ->add(Fact::Phases, $in->phases)
            ->add(Fact::AspectDeg, $in->aspectDeg)
            ->add(Fact::BuildingType, $in->buildingType)
            ->add(Fact::InMontenegro, $in->inMontenegro)
            ->add(Fact::HasDiscount, $in->hasDiscount)
            ->add(Fact::KwpOverride, $in->kwpOverride);
    }

    public function add(Fact $fact, mixed $value): self
    {
        if ($this->has($fact)) {
            throw new LogicException("Fact [{$fact->value}] is already asserted.");
        }

        $this->facts[$fact->value] = $value;

        return $this;
    }

    public function has(Fact $fact): bool
    {
        return array_key_exists($fact->value, $this->facts);
    }

    public function get(Fact $fact): mixed
    {
        if (! $this->has($fact)) {
            throw new LogicException("Fact [{$fact->value}] was never asserted.");
        }

        return $this->facts[$fact->value];
    }
}
