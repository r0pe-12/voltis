/**
 * The public API of the assess flow for the chat stream (decision N22):
 * the chat imports only from here, never from `features/assess/lib/*`.
 * The test helpers of `test-support/` are not part of it.
 */

export { submitAssessment, AssessFailure } from './lib/submit';
export {
    roofTargetFromMap,
    resolveRoofTarget,
    formatPlaceName,
} from './lib/roof-target';
export type { RoofTarget } from './lib/roof-target';
export { toAssessRequest, emptyDetailsForm } from './lib/details-form';
export type { DetailsForm } from './lib/details-form';
export { formatCompact, parseLocaleNumber } from './lib/numbers';
export { billBlock, tariffsPending, indexParameters } from './lib/parameters';
export type { BillBlock } from './lib/parameters';
export type { ParameterIndex } from './lib/parameters';
export {
    packAction,
    rulesForDisplay,
    ruleStatus,
    buildStatTiles,
} from './lib/result-view';
export type { StatTile } from './lib/result-view';
export { RulesList } from './components/result/rules-list';
export { StatTiles } from './components/result/stat-tiles';
export { RecommendationHero } from './components/result/recommendation-hero';
export { MonthlyChart } from './components/result/monthly-chart';
export { OrientationVariants } from './components/result/orientation-variants';
