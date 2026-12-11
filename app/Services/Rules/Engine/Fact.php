<?php

namespace App\Services\Rules\Engine;

/**
 * Facts in the working memory: the input facts come from RuleInput, the
 * others are derived by the rules.
 */
enum Fact: string
{
    case ConsumptionKwh = 'input.consumption_kwh';
    case SpecificYield = 'input.specific_yield';
    case MaxRoofKwp = 'input.max_roof_kwp';
    case ConnectionKw = 'input.connection_kw';
    case Phases = 'input.phases';
    case AspectDeg = 'input.aspect_deg';
    case BuildingType = 'input.building_type';
    case InMontenegro = 'input.in_montenegro';
    case HasDiscount = 'input.has_discount';
    case KwpOverride = 'input.kwp_override';

    case TargetKwp = 'kwp.target';
    case KwpAfterRoof = 'kwp.after_roof';
    case FinalKwp = 'kwp.final';
    case SimplifiedProcedure = 'procedure.simplified';
    case Regime = 'regime';
    case SharedBuilding = 'building.shared';
    case DiscountedTariff = 'tariff.discounted';
    case ConnectionOk = 'pack.connection_ok';
    case PackOffered = 'pack.offered';
    case PackBlockedShared = 'pack.blocked_shared';
}
