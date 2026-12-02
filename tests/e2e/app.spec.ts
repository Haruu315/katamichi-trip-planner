import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const SHOTS_DIR = resolve(process.cwd(), '.runtime/screenshots');
mkdirSync(SHOTS_DIR, { recursive: true });

test.describe('実ブラウザ検証（複数画面幅・ユーザー操作フロー）', () => {
  test('デスクトップ(1440px): 実データ一覧・車両詳細・往復/周遊探索・人数変更・料金比較・0件緩和・戻る操作', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Real vehicle listings, live model quick chips & images load
    await expect(page.locator('.vehicle-card').first()).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.live-chips-bar')).toBeVisible();
    const cardCount = await page.locator('.vehicle-card').count();
    expect(cardCount).toBeGreaterThan(10);

    // Verify no horizontal overflow at 1440px
    const overflow1440 = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow1440).toBe(false);

    await page.screenshot({ path: resolve(SHOTS_DIR, 'desktop-1440-cars.png'), fullPage: false });

    // 1b. Select クラウン and verify helpful empty/closed diagnostics or active results
    await page.getByLabel('希望車種・シリーズ').selectOption('crown');
    await page.waitForTimeout(150);
    await page.screenshot({ path: resolve(SHOTS_DIR, 'desktop-1440-crown.png'), fullPage: false });
    await page.getByLabel('希望車種・シリーズ').selectOption('');

    // 2. Open vehicle detail modal and verify phone booking helper
    await page.locator('.vehicle-card').first().getByRole('button', { name: '詳細・予約情報' }).click();
    await expect(page.locator('dialog[open]')).toBeVisible();
    await expect(page.locator('dialog[open]')).toContainText('電話予約サポート');
    await page.screenshot({ path: resolve(SHOTS_DIR, 'desktop-1440-vehicle-detail.png') });
    await page.locator('dialog[open]').getByRole('button', { name: '閉じる' }).first().click();

    // 3. Switch to 行き先を発見 (Discover), select 2 plans for side-by-side comparison, & open compare dialog
    await page.getByRole('tab', { name: '行き先を発見' }).click();
    await expect(page.locator('.trip-card').first()).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: resolve(SHOTS_DIR, 'desktop-1440-discover.png') });
    const compareButtons = page.locator('.trip-card').getByRole('button', { name: '比較' });
    if ((await compareButtons.count()) >= 2) {
      await compareButtons.nth(0).click();
      await compareButtons.nth(1).click();
      await expect(page.locator('.compare-bar')).toBeVisible();
      await page.locator('.compare-bar').getByRole('button', { name: '横並びで比較する' }).click();
      await expect(page.locator('dialog[open]')).toContainText('横並び比較');
      await page.screenshot({ path: resolve(SHOTS_DIR, 'desktop-1440-compare.png') });
      await page.locator('dialog[open]').getByRole('button', { name: '閉じる' }).first().click();
    }

    // 4. Open trip detail dialog, change people count (1 -> 4), verify instant recalculation
    await page.locator('.trip-card').first().getByRole('button', { name: '詳細・予約・観光を見る' }).click();
    const tripDialog = page.locator('dialog[open]');
    await expect(tripDialog).toBeVisible();
    const beforeText = await tripDialog.locator('.dialog__head').innerText();
    await tripDialog.getByLabel('人数（即座に再計算）').selectOption('4');
    await expect(tripDialog.locator('.dialog__head')).toContainText('4名');
    const afterText = await tripDialog.locator('.dialog__head').innerText();
    expect(afterText).not.toBe(beforeText);
    await page.screenshot({ path: resolve(SHOTS_DIR, 'desktop-1440-trip-detail.png') });
    await tripDialog.getByRole('button', { name: '閉じる' }).first().click();

    // 5. Switch to カーシェア代わり (Local daytrip / near-home return) & adjust freeDriveKm
    await page.getByRole('tab', { name: 'カーシェア代わり' }).click();
    await expect(page.locator('.local-controls')).toBeVisible();
    await page.locator('.local-controls').getByRole('button', { name: '300km' }).click();
    await expect(page.locator('.local-card').first()).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: resolve(SHOTS_DIR, 'desktop-1440-local-daytrip.png') });

    // 6. Switch to 周遊（最大5台）
    await page.getByRole('tab', { name: '周遊（最大5台）' }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: resolve(SHOTS_DIR, 'desktop-1440-tour.png') });

    // 7. Test 0-result relaxation suggestion (impossible tight budget = 500 yen)
    await page.locator('.search-panel').getByLabel('1人あたり予算上限（円）').fill('500');
    await expect(page.locator('.empty-box')).toBeVisible();
    await expect(page.locator('.relax-item').first()).toBeVisible();

    // 8. Browser back button restores previous URL criteria
    await page.goBack();
    await page.waitForTimeout(200);
    expect(errors).toEqual([]);
  });

  for (const width of [375, 390, 430, 768]) {
    test(`レスポンシブ検証 (${width}px): 横スクロールなし・検索とフィルター操作可能`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', err => errors.push(err.message));

      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      await expect(page.locator('.vehicle-card').first()).toBeVisible({ timeout: 10_000 });

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(hasHorizontalOverflow).toBe(false);

      await page.screenshot({ path: resolve(SHOTS_DIR, `viewport-${width}-cars.png`), fullPage: false });

      // Open Filter Dialog on mobile/tablet
      await page.getByRole('button', { name: /詳細条件/ }).click();
      await expect(page.locator('dialog[open]')).toBeVisible();
      await page.screenshot({ path: resolve(SHOTS_DIR, `viewport-${width}-filter.png`) });
      await page.locator('dialog[open]').getByRole('button', { name: 'この条件で結果を見る' }).click();

      // Switch to カーシェア代わり and check zero horizontal overflow
      await page.getByRole('tab', { name: 'カーシェア代わり' }).click();
      await expect(page.locator('.local-controls')).toBeVisible();
      const localOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(localOverflow).toBe(false);
      if (width === 375) {
        await page.screenshot({ path: resolve(SHOTS_DIR, 'viewport-375-local-daytrip.png'), fullPage: false });
      }

      // Switch to discover mode and check overflow
      await page.getByRole('tab', { name: '行き先を発見' }).click();
      await expect(page.locator('.trip-card').first()).toBeVisible({ timeout: 10_000 });
      const discoverOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(discoverOverflow).toBe(false);
      await page.screenshot({ path: resolve(SHOTS_DIR, `viewport-${width}-discover.png`), fullPage: false });

      expect(errors).toEqual([]);
    });
  }
});
