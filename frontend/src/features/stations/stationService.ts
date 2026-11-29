import { config } from '../../config/env';
import { apiClient, ApiError, type ApiClient } from '../../services/api';
import { createMockClient } from '../../services/api/mockClient';
import { stationHandlers } from './stationFixtures';
import { chargerHistorySchema, predictionQuerySchema, stationDetailSchema, stationPatternSchema, stationPredictionSchema, validateHistoryQuery, validateId, type HistoryQuery, type PredictionQuery } from './contracts';

export function createStationService(client: ApiClient) {
  return {
    async detail(stationId: number, signal?: AbortSignal) {
      validateId(stationId, '충전소');
      const response = await client.request(`stations/${stationId}`, { signal, credentials: 'omit' });
      const parsed = stationDetailSchema.safeParse(response);
      if (!parsed.success) throw new ApiError('충전소 상세 응답 형식을 확인할 수 없습니다.', 'invalid-response');
      return parsed.data;
    },
    async history(query: HistoryQuery, signal?: AbortSignal) {
      validateHistoryQuery(query);
      const { chargerId, ...params } = query;
      const response = await client.request(`chargers/${chargerId}/history`, { signal, credentials: 'omit', query: params });
      const parsed = chargerHistorySchema.safeParse(response);
      if (!parsed.success) throw new ApiError('충전기 이력 응답 형식을 확인할 수 없습니다.', 'invalid-response');
      return parsed.data;
    },
    async patterns(stationId: number, signal?: AbortSignal) {
      validateId(stationId, '충전소');
      const response = await client.request(`stations/${stationId}/patterns`, {
        signal, credentials: 'omit', query: { weeks: 4 },
      });
      const parsed = stationPatternSchema.safeParse(response);
      if (!parsed.success || parsed.data.stationId !== stationId) {
        throw new ApiError('충전소 혼잡 패턴 응답 형식을 확인할 수 없습니다.', 'invalid-response');
      }
      return parsed.data;
    },
    async prediction(stationId: number, query: PredictionQuery, signal?: AbortSignal) {
      validateId(stationId, '충전소');
      const params = predictionQuerySchema.safeParse(query);
      if (!params.success) throw new Error('도착 예정 시각이나 남은 시간을 확인해 주세요.');
      const response = await client.request(`stations/${stationId}/prediction`, { signal, credentials: 'omit', query: params.data });
      const parsed = stationPredictionSchema.safeParse(response);
      if (!parsed.success || parsed.data.stationId !== stationId) {
        throw new ApiError('충전소 도착 시점 예측 응답 형식을 확인할 수 없습니다.', 'invalid-response');
      }
      return parsed.data;
    },
  };
}

export const stationService = createStationService(config.environment === 'DEV' ? createMockClient(stationHandlers) : apiClient);
