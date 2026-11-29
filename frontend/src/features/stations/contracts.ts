import { z } from 'zod';
import { accessSchema } from '../search/contracts';
import { recommendationBasisSchema } from '../recommendations/contracts';

const nullableText = z.string().nullable();
const localDate = z.string().nullable();
const status = z.enum(['AVAILABLE', 'CHARGING', 'UNAVAILABLE', 'UNKNOWN']);

export const chargerSchema = z.object({
  chargerId: z.number().int().positive(), chgerId: z.string(), chargerType: nullableText,
  outputKw: z.number().int().nonnegative().nullable(), method: nullableText, fast: z.boolean(),
  normalizedStatus: status, statusCode: nullableText, statusUpdatedAt: localDate,
  reliability: z.enum(['NORMAL', 'SUSPECT', 'FAULT', 'UNKNOWN']),
});

export const stationDetailSchema = z.object({
  stationId: z.number().int().positive(), statId: z.string(), name: z.string(),
  address: nullableText, addressDetail: nullableText,
  lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180),
  busiId: nullableText, orgName: nullableText, operatorName: nullableText, operatorCall: nullableText,
  useTime: nullableText, parkingFree: z.boolean().nullable(), limited: z.boolean().nullable(),
  limitDetail: nullableText, infoUpdatedAt: localDate, statusCollectedAt: localDate,
  reliability: z.enum(['NORMAL', 'PARTIAL', 'ALL_ERROR']).nullable(),
  accesses: z.array(accessSchema), chargers: z.array(chargerSchema),
});

export const chargerHistorySchema = z.object({
  chargerId: z.number().int().positive(), from: z.string(), to: z.string(),
  size: z.number().int().min(1).max(500), nextCursor: nullableText,
  items: z.array(z.object({
    statusCode: z.string(), normalizedStatus: status, statusUpdatedAt: z.string(),
    lastChargeStart: localDate, lastChargeEnd: localDate, nowChargeStart: localDate,
    sourceApi: z.enum(['INFO', 'STATUS']), collectedAt: z.string(),
  })),
});

const count = z.number().int().nonnegative();
const ratio = z.number().min(0).max(1);
const patternWeeks = z.number().int().min(1).max(8);
const patternSlot = z.object({
  dayOfWeek: z.number().int().min(1).max(7),
  time: z.string().regex(/^(?:[01]\d|2[0-3]):(?:00|30)$/),
  averageOccupancyRate: ratio.nullable(),
  comfortRate: ratio.nullable(),
  samples: count,
}).refine(slot => slot.samples === 0
  ? slot.averageOccupancyRate === null && slot.comfortRate === null
  : slot.averageOccupancyRate !== null && slot.comfortRate !== null);

export const stationPatternSchema = z.object({
  stationId: z.number().int().positive(), stationName: z.string().min(1), weeks: patternWeeks,
  from: z.iso.datetime({ local: true }), to: z.iso.datetime({ local: true }), comfortThreshold: ratio,
  totalWindows: count, validWindows: count, excludedWindows: count,
  slots: z.array(patternSlot).length(336),
}).refine(pattern => pattern.validWindows + pattern.excludedWindows === pattern.totalWindows
  && pattern.slots.reduce((sum, slot) => sum + slot.samples, 0) === pattern.validWindows
  && new Set(pattern.slots.map(slot => `${slot.dayOfWeek}:${slot.time}`)).size === 336);

const kstDateTime = z.iso.datetime({ local: true });
const predictionPointSchema = z.object({
  arrivalAt: kstDateTime, windowStart: kstDateTime, minutesAhead: z.number().int().nonnegative(),
  probability: ratio, basis: recommendationBasisSchema, basisSampleCount: count,
  statisticalProbability: ratio, realtimeWeight: ratio,
  forecast: z.object({
    probability: ratio, predictedOccupancyRate: ratio.nullable(),
    modelVersion: z.string(), generatedAt: kstDateTime,
  }).nullable(),
}).refine(point => (point.basis === 'AI_FORECAST') === (point.forecast !== null));

export const stationPredictionSchema = z.object({
  stationId: z.number().int().positive(), stationName: z.string().min(1), requestedAt: kstDateTime,
  comfortThreshold: ratio, forecastMaxAgeMinutes: count,
  arrival: predictionPointSchema, timeline: z.array(predictionPointSchema).length(5),
  current: z.object({
    fastChargerCount: count, available: count, charging: count,
    unavailable: count, unknown: count, occupancyRate: ratio.nullable(),
    lastUpdatedAt: kstDateTime.nullable(),
  }),
});

export const predictionQuerySchema = z.union([
  z.strictObject({ arrivalAt: kstDateTime }),
  z.strictObject({ minutesLater: z.number().int().min(0).max(720) }),
  z.strictObject({}),
]);

export type StationDetail = z.infer<typeof stationDetailSchema>;
export type ChargerHistory = z.infer<typeof chargerHistorySchema>;
export type StationPattern = z.infer<typeof stationPatternSchema>;
export type StationPrediction = z.infer<typeof stationPredictionSchema>;
export type PredictionQuery = { arrivalAt?: string; minutesLater?: number };
export interface HistoryQuery { chargerId: number; from: string; to: string; size?: number; cursor?: string }

export function validateId(id: number, label: string) {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error(`${label} 번호가 올바르지 않습니다.`);
}

export function validateHistoryQuery(query: HistoryQuery) {
  validateId(query.chargerId, '충전기');
  const from = Date.parse(`${query.from}+09:00`);
  const to = Date.parse(`${query.to}+09:00`);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to - from > 7 * 86400000) throw new Error('조회 기간은 7일 이내로 선택해 주세요.');
  if (query.size !== undefined && (!Number.isInteger(query.size) || query.size < 1 || query.size > 500)) throw new Error('조회 건수는 1~500이어야 합니다.');
}
