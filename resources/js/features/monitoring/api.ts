import { apiDelete, apiGet, apiPost } from '@/lib/api';
import { destroy as destroyAccount } from '@/routes/api/account';
import {
    daily,
    destroy as destroyRoof,
    forecast,
    index,
    production,
    show,
} from '@/routes/api/roofs';
import type {
    DailyResponse,
    ForecastResponse,
    ProductionPreviewResponse,
    ProductionRequest,
    RoofResponse,
    RoofsResponse,
} from '@/types/contracts';

export function fetchRoofs(): Promise<RoofsResponse> {
    return apiGet<RoofsResponse>(index.url());
}

export function fetchRoof(roofId: number): Promise<RoofResponse> {
    return apiGet<RoofResponse>(show.url(roofId));
}

export function fetchForecast(roofId: number): Promise<ForecastResponse> {
    return apiGet<ForecastResponse>(forecast.url(roofId));
}

export function fetchDaily(
    roofId: number,
    from: string,
    to: string,
): Promise<DailyResponse> {
    return apiGet<DailyResponse>(daily.url(roofId), { from, to });
}

export function postProduction(
    roofId: number,
    body: ProductionRequest,
): Promise<ProductionPreviewResponse> {
    return apiPost<ProductionPreviewResponse>(production.url(roofId), body);
}

export function deleteRoof(roofId: number): Promise<void> {
    return apiDelete(destroyRoof.url(roofId));
}

export function deleteAccount(): Promise<void> {
    return apiDelete(destroyAccount.url());
}
