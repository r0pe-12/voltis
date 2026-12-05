<?php

use App\Services\Rules\RuleFormat;

it('formats numbers with Montenegrin separators and at most the given decimals', function (): void {
    expect(RuleFormat::number(1280.4))->toBe('1.280')
        ->and(RuleFormat::number(5000))->toBe('5.000')
        ->and(RuleFormat::number(3.905, 1))->toBe('3,9')
        ->and(RuleFormat::number(11, 1))->toBe('11')
        ->and(RuleFormat::number(15.3, 1))->toBe('15,3');
});

it('rounds a half away from zero, like the stored power', function (): void {
    expect(RuleFormat::number(16.05, 1))->toBe('16,1')
        ->and(RuleFormat::number(17.25, 1))->toBe('17,3')
        ->and(RuleFormat::number(0.05, 1))->toBe('0,1')
        ->and(RuleFormat::number(2.5))->toBe('3');
});

it('formats a fraction as a percentage', function (): void {
    expect(RuleFormat::percent(0.215))->toBe('21,5 %')
        ->and(RuleFormat::percent(0.05))->toBe('5 %')
        ->and(RuleFormat::percent(0.38))->toBe('38 %');
});
