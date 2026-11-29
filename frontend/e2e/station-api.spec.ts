import { expect, test } from '@playwright/test';
import type { StationPattern, StationPrediction } from '../src/features/stations/contracts';
import { stationHandlers } from '../src/features/stations/stationFixtures';

test('PRD 상세·이력은 백엔드 API를 조회하고 DEV 샘플로 대체하지 않는다', async ({ page }) => {
  let detailRequests = 0;
  let historyRequests = 0;
  await page.route('**/api/stations/104', async route => {
    detailRequests++;
    const json = await stationHandlers['GET stations/104']({ path: 'stations/104' });
    await route.fulfill({ json });
  });
  await page.route('**/api/chargers/10401/history?*', async route => {
    historyRequests++;
    const url = new URL(route.request().url());
    expect(url.searchParams.has('from')).toBe(true);
    expect(url.searchParams.has('to')).toBe(true);
    const json = await stationHandlers['GET chargers/10401/history']({ path: 'chargers/10401/history', query: Object.fromEntries(url.searchParams) });
    await route.fulfill({ json });
  });
  await page.goto('/stations/104');
  await expect(page.getByRole('heading', { name: '안성휴게소(부산)' })).toBeVisible();
  expect(detailRequests).toBeGreaterThan(0);
  await expect(page.getByLabel('DEV 환경')).toHaveCount(0);
  await page.getByRole('link', { name: '상태 이력 보기' }).first().click();
  await expect(page.getByRole('heading', { name: '충전기 상태 이력' })).toBeVisible();
  await expect(page.getByText('상태 API 수집').first()).toBeVisible();
  expect(historyRequests).toBeGreaterThan(0);
});

test('PRD 혼잡 패턴은 상세에서 이어지고 실제 계약의 집계와 표본 없는 칸을 표시한다', async ({ page }) => {
  await page.route('**/api/stations/104', async route => {
    const json = await stationHandlers['GET stations/104']({ path: 'stations/104' });
    await route.fulfill({ json });
  });
  let attempts = 0;
  await page.route('**/api/stations/104/patterns?*', async route => {
    const url = new URL(route.request().url());
    expect(url.searchParams.get('weeks')).toBe('4');
    if (++attempts === 1) return route.fulfill({ status: 500 });
    const json = await stationHandlers['GET stations/104/patterns']({ path: 'stations/104/patterns' });
    return route.fulfill({ json });
  });
  await page.goto('/stations/104');
  await page.getByRole('link', { name: '혼잡 패턴', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: '다시 시도' }).click();
  await expect(page.getByRole('heading', { name: '안성휴게소(부산)' })).toBeVisible();
  await expect(page.getByText(/최근 4주/)).toBeVisible();
  const occupancy = page.getByRole('table', { name: '요일별 시간대 평균 점유율' });
  await expect(occupancy.getByRole('cell', { name: '28% 표본 24개' }).first()).toBeVisible();
  await expect(occupancy.getByRole('cell', { name: '데이터 없음' })).toBeVisible();
  await page.getByRole('button', { name: '쾌적 비율' }).click();
  await expect(page.getByRole('table', { name: '요일별 시간대 쾌적 비율' })).toBeVisible();
  await expect(page.getByText(/사용률이 50% 미만/)).toBeVisible();
  await expect(page.getByText('시연 데이터', { exact: true })).toHaveCount(0);
});

test('PRD 혼잡 패턴은 관측값이 없을 때와 충전소가 없을 때를 구분한다', async ({ page }) => {
  await page.route('**/api/stations/104/patterns?*', async route => {
    const pattern = await stationHandlers['GET stations/104/patterns']({ path: 'stations/104/patterns' }) as StationPattern;
    return route.fulfill({ json: {
      ...pattern, totalWindows: 0, validWindows: 0, excludedWindows: 0,
      slots: pattern.slots.map(slot => ({ ...slot, samples: 0, averageOccupancyRate: null, comfortRate: null })),
    } });
  });
  await page.route('**/api/stations/999/patterns?*', route => route.fulfill({ status: 404 }));
  await page.goto('/stations/104/patterns');
  await expect(page.getByRole('heading', { name: '집계할 혼잡 패턴이 없어요' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await page.goto('/stations/999/patterns');
  await expect(page.getByRole('heading', { name: '충전소를 찾을 수 없어요' })).toBeVisible();
});

test('PRD 도착 시점 예측은 추천 시각, 통계 대체와 집계 부족을 구분한다', async ({ page }) => {
  const arrivalAt = '2026-11-29T15:20:30';
  await page.route('**/api/stations/104/prediction?*', async route => {
    const params = new URL(route.request().url()).searchParams;
    const request = Object.fromEntries(params);
    const data = await stationHandlers['GET stations/104/prediction']({ path: 'stations/104/prediction', query: request }) as StationPrediction;
    if (!params.has('minutesLater')) {
      expect(request).toEqual({ arrivalAt });
      return route.fulfill({ json: data });
    }
    const isPrior = params.get('minutesLater') === '60';
    const arrival = {
      ...data.arrival, basis: isPrior ? 'PRIOR' : 'SAME_SLOT',
      forecast: null, basisSampleCount: isPrior ? 0 : 8,
    };
    return route.fulfill({ json: { ...data, arrival, timeline: [arrival, ...data.timeline.slice(1)] } });
  });
  await page.goto(`/stations/104/prediction?${new URLSearchParams({ arrivalAt })}`);
  await expect(page.getByText('이용 가능 확률 85%')).toBeVisible();
  await expect(page.getByText(/모델 demo-v1/)).toBeVisible();
  await expect(page.getByText('AI 예상 사용률 42%')).toBeVisible();
  await expect(page.locator('.prediction-timeline li')).toHaveCount(5);
  await expect(page.getByText('시연 데이터', { exact: true })).toHaveCount(0);
  await page.getByLabel('도착 예정 시점').selectOption('15');
  await expect(page.getByText('과거 이용 통계 기반 · 표본 8구간').first()).toBeVisible();
  await expect(page.getByText('AI 예상 사용률 정보 없음')).toBeVisible();
  await page.getByLabel('도착 예정 시점').selectOption('60');
  await expect(page.getByRole('heading', { name: '이 도착 시각의 예측 정보가 없어요' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '현재 급속충전기 상태' })).toBeVisible();
  await expect(page.getByRole('link', { name: '현재 충전기 상태 보기' })).toHaveAttribute('href', '/stations/104/prediction-unavailable');
});
