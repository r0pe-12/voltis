<?php

use App\Contracts\Data\RuleInput;
use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\WorkingMemory;

it('keeps a fact asserted as null', function (): void {
    $memory = (new WorkingMemory)->add(Fact::MaxRoofKwp, null);

    expect($memory->has(Fact::MaxRoofKwp))->toBeTrue()
        ->and($memory->get(Fact::MaxRoofKwp))->toBeNull();
});

it('refuses to assert a fact twice', function (): void {
    $memory = (new WorkingMemory)->add(Fact::TargetKwp, 4.0);

    expect(fn () => $memory->add(Fact::TargetKwp, 4.0))->toThrow(LogicException::class);
});

it('refuses to read a fact that was never asserted', function (): void {
    expect(fn () => (new WorkingMemory)->get(Fact::FinalKwp))->toThrow(LogicException::class);
});

it('loads every input fact from RuleInput', function (): void {
    $memory = WorkingMemory::fromInput(new RuleInput(
        annualConsumptionKwh: 5000,
        specificYield: 1280.4,
        maxRoofKwp: null,
        connectionKw: 11,
        phases: 3,
        aspectDeg: 54,
        buildingType: 'house',
        inMontenegro: true,
        hasDiscount: false,
    ));

    expect($memory->get(Fact::ConsumptionKwh))->toBe(5000.0)
        ->and($memory->get(Fact::AspectDeg))->toBe(54.0)
        ->and($memory->get(Fact::MaxRoofKwp))->toBeNull()
        ->and($memory->get(Fact::BuildingType))->toBe('house')
        ->and($memory->has(Fact::TargetKwp))->toBeFalse();

    expect($memory->get(Fact::SpecificYield))->toBe(1280.4)
        ->and($memory->get(Fact::ConnectionKw))->toBe(11.0)
        ->and($memory->get(Fact::Phases))->toBe(3)
        ->and($memory->get(Fact::InMontenegro))->toBeTrue()
        ->and($memory->get(Fact::HasDiscount))->toBeFalse()
        ->and($memory->get(Fact::KwpOverride))->toBeNull();
});
