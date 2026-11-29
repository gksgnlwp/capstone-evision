import { expect, test } from '@playwright/test';

const recommendation = '/recommendations?destination=부산역&destLat=35.1151&destLng=129.0415&remainingRangeKm=150&demo=1';

test('지도에서 연 상세와 이력에서 뒤로 가면 검색 필터가 적용된 목록으로 돌아간다', async ({ page }) => {
  await page.goto('/map');
  await page.getByRole('button', { name: 'IC 인근', exact: true }).click();
  const station = page.getByRole('link', { name: '오산IC 인근 충전소 상세 보기' });
  await station.click();
  await expect(page).toHaveURL(/\/stations\/103$/);
  await page.getByRole('link', { name: '상태 이력 보기' }).first().click();
  await expect(page.getByRole('heading', { name: '충전기 상태 이력' })).toBeVisible();
  const back = page.getByRole('button', { name: '뒤로 가기', exact: true });
  await back.click();
  await expect(page).toHaveURL(/\/stations\/103$/);
  await back.click();
  await expect(page).toHaveURL(/\/map$/);
  await expect(page.getByRole('button', { name: 'IC 인근', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(station).toBeVisible();
  await expect(page.getByRole('link', { name: '안성휴게소(부산) 상세 보기', exact: true })).toHaveCount(0);
});

test('비교에서 연 상세와 추천에서 바로 연 예측은 각각 진입 화면으로 돌아간다', async ({ page }) => {
  await page.goto(recommendation);
  await page.getByRole('checkbox', { name: '안성휴게소(부산) 비교 선택' }).check();
  await page.getByRole('checkbox', { name: '오산IC 인근 충전소 비교 선택' }).check();
  await page.getByRole('link', { name: '선택한 2곳 비교하기' }).click();
  await page.getByRole('link', { name: '상세 보기', exact: true }).first().click();
  await page.getByRole('button', { name: '뒤로 가기', exact: true }).click();
  await expect(page).toHaveURL(/\/compare\?.*ids=/);
  await page.getByRole('button', { name: '← 추천 결과', exact: true }).click();
  await expect(page.getByRole('heading', { name: '추천 상위 5곳' })).toBeVisible();
  await page.getByRole('link', { name: '도착 시점 예측', exact: true }).first().click();
  await page.getByRole('button', { name: '← 이전 화면', exact: true }).click();
  await expect(page).toHaveURL(/\/recommendations\?.*remainingRangeKm=150/);
  await expect(page.getByRole('heading', { name: '추천 상위 5곳' })).toBeVisible();
});

test('이전 방문 기록 없이 연 충전소 하위 화면은 상세를 거쳐 목록으로 이동한다', async ({ page }) => {
  await page.goto('/stations/104/patterns');
  const back = page.getByRole('button', { name: '뒤로 가기', exact: true });
  await back.click();
  await expect(page).toHaveURL(/\/stations\/104$/);
  await back.click();
  await expect(page).toHaveURL(/\/map$/);
  await expect(page.getByRole('heading', { name: /충전소 목록/ })).toBeVisible();
});

test('즐겨찾기에서 연 상세는 새로고침해도 즐겨찾기로 돌아간다', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('evision.favoriteStationIds', '[104]'));
  await page.goto('/favorites');
  await page.getByRole('link', { name: '안성휴게소(부산)', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: '뒤로 가기', exact: true }).click();
  await expect(page).toHaveURL(/\/favorites$/);
  await expect(page.getByRole('link', { name: '안성휴게소(부산)', exact: true })).toBeVisible();
});

test('추천 조건과 도착 시각 입력을 적용한 뒤에도 뒤로 가기는 이전 화면으로 이동한다', async ({ page }) => {
  await page.goto('/map');
  await page.getByRole('link', { name: '목적지로 충전소 추천받기' }).click();
  await page.getByRole('button', { name: '시연 목적지 사용' }).click();
  await page.getByLabel('남은 주행 가능 거리 (km)').fill('150');
  await page.getByRole('button', { name: '시연 위치 사용' }).click();
  await page.getByRole('link', { name: /도착 예정시각 변경/ }).click();
  await page.getByRole('button', { name: '45분 후', exact: true }).click();
  await page.getByRole('link', { name: '추천 결과로 돌아가기' }).click();
  await expect(page.getByText('선택한 45분 후 · 추천 미적용')).toBeVisible();
  await page.getByRole('button', { name: '뒤로 가기', exact: true }).click();
  await expect(page).toHaveURL(/\/map$/);
});
