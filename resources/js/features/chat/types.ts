import type * as GeoJSON from 'geojson';
import type { BillBlock, StatTile } from '@/features/assess';
import type { RoofType } from '@/features/map/aspect';
import type { PlaceCandidate } from '@/features/map/geocode';
import type {
    AssessResponse,
    BuildingAtResponse,
    SourceInfo,
    Sourced,
} from '@/types/contracts';
import type { ChatReply } from './copy';
import type { ChatPhase } from './progress';

/** A non-null `useMapStore` selection. */
export type MapSelection =
    | { kind: 'building'; building: BuildingAtResponse }
    | { kind: 'drawn'; polygon: GeoJSON.Polygon };

export type ChatSurface = 'hero' | 'sidebar';

export type BuildingType = 'house' | 'apartment_building' | 'other';

export type ConsumptionKind = 'kwh_year' | 'bill_monthly_eur' | 'kwh_monthly';

export type RoofCardData = {
    area: Sourced<number>;
    aspect: Sourced<number>;
    parcelNo: string | null;
    sources: Record<string, SourceInfo>;
};

export type ResultCardData = {
    kwp: Sourced<number>;
    tiles: StatTile[];
    rules: { id: string; title: string; explanation: string }[];
    warnings: string[];
    sources: Record<string, SourceInfo>;
};

export type ChatWidget =
    | { kind: 'roof'; data: RoofCardData }
    | { kind: 'result'; data: ResultCardData };

export type ChatEntry = {
    id: string;
    role: 'bot' | 'user';
    text: string;
    widget: ChatWidget | null;
    replies: ChatReply[];
    chosen: string | null;
};

export type PendingKind = 'geocode' | 'building' | 'parameters' | 'assess';

export type ChatContext = {
    v: 1;
    surface: ChatSurface;
    seq: number;
    pending: { kind: PendingKind; id: number } | null;
    query: string | null;
    candidates: PlaceCandidate[];
    place: PlaceCandidate | null;
    roof: { selection: MapSelection; origin: 'chat' | 'map' } | null;
    confirmed: boolean;
    roofType: RoofType | null;
    /** The side the user confirmed or turned; null = the server computes it. */
    aspectDeg: number | null;
    buildingType: BuildingType | null;
    phases: 1 | 3 | null;
    connectionKw: number | null;
    /** `''` = skipped, `null` = not asked yet. Never sent to the server. */
    meterNumber: string | null;
    consumptionKind: ConsumptionKind | null;
    consumptionValue: number | null;
    consumptionValues: number[] | null;
    hasDiscount: boolean | null;
    /**
     * What stops a bill from being turned into kWh; `'none'` when nothing
     * does, `null` until the parameters are loaded.
     */
    billBlock: BillBlock | 'none' | null;
    assessmentId: string | null;
};

export type ChatSnapshot = {
    phase: ChatPhase;
    context: ChatContext;
    entries: ChatEntry[];
};

export type FailureKind = 'invalid' | 'throttled' | 'unavailable' | 'failed';

export type ChatEvent =
    | {
          type: 'open';
          surface: ChatSurface;
          mapSelection?: MapSelection | null;
      }
    | { type: 'resume' }
    | { type: 'reset' }
    | { type: 'reply'; value: string }
    | { type: 'text'; text: string }
    | { type: 'geocoded'; id: number; candidates: PlaceCandidate[] }
    | { type: 'geocode_failed'; id: number; status: number | null }
    | { type: 'building_found'; id: number; building: BuildingAtResponse }
    | { type: 'building_missing'; id: number }
    | { type: 'building_failed'; id: number; status: number | null }
    | { type: 'map_selected'; selection: MapSelection; panelOpen: boolean }
    | { type: 'aspect_changed'; selection: MapSelection; deg: number | null }
    | { type: 'parameters'; id: number; billBlock: BillBlock | null }
    | { type: 'assessed'; id: number; result: AssessResponse }
    | {
          type: 'assess_failed';
          id: number;
          kind: FailureKind;
          message: string;
      };

export type ChatEffect =
    | { type: 'geocode'; id: number; query: string }
    | { type: 'fetch_building'; id: number; lat: number; lng: number }
    | { type: 'fly_to'; lng: number; lat: number }
    | {
          type: 'select_roof';
          building: BuildingAtResponse;
          highlightId: string;
      }
    | {
          type: 'restore_map';
          selection: MapSelection;
          aspectDeg: number | null;
      }
    | { type: 'set_aspect'; deg: number }
    | { type: 'set_draft'; roofType: RoofType | null }
    | { type: 'start_drawing' }
    | { type: 'load_parameters'; id: number; connectionKw: number }
    | { type: 'assess'; id: number }
    | { type: 'visit'; to: 'map' | 'result' | 'pack' }
    | { type: 'set_open'; open: boolean; phoneOnly: boolean };

export type Transition = { snapshot: ChatSnapshot; effects: ChatEffect[] };
