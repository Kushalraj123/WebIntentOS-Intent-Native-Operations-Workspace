import { expect, test } from '@playwright/test';

test.describe('WebIntentOS Live Hackathon Demonstrations E2E', () => {
  test('executes Demos 1, 2, 3, 4 (Security), and 5 (Intelligent Recovery) end-to-end', async ({ page }) => {
    await page.goto('/login');

    // Sign in as ADMIN via one-click persona button
    await page.getByRole('button', { name: /Aarav Mehta/i }).click();
    await expect(page.getByText('AI Command Center')).toBeVisible();

    // DEMO 1: Product Intelligence
    await page.getByRole('button', { name: /Demo 1/i }).click();
    await expect(page.getByText('Shortest-Valid-Workflow Proof')).toBeVisible();
    await expect(page.getByText('P-1001')).toBeVisible();
    await expect(page.getByText('P-1003')).toBeVisible();

    // DEMO 2: Payment Investigation
    await page.getByRole('button', { name: /Demo 2/i }).click();
    await expect(page.getByText('CARD_3DS_DECLINED')).toBeVisible();
    await expect(page.getByText('ORD-1004')).toBeVisible();

    // DEMO 3: Automated Report
    await page.getByRole('button', { name: /Demo 3/i }).click();
    await expect(page.getByRole('button', { name: /Download CSV/i })).toBeVisible();

    // DEMO 5: Intelligent Recovery (Ambiguity -> Clarify -> Verify)
    await page.getByRole('button', { name: /Demo 5/i }).click();
    await expect(page.getByText(/User Clarification Required/i)).toBeVisible();
    await page.getByRole('button', { name: /P-1005/i }).click();
    await expect(page.getByText(/confirmed stock changed/i)).toBeVisible();

    // DEMO 4: Security (Switch to ANALYST -> Unauthorized Price Change Blocked)
    await page.getByRole('button', { name: /Aarav Mehta/i }).click();
    await page.getByRole('button', { name: /^Sign Out$/i }).click();
    await page.getByRole('button', { name: /Rohan Kulkarni/i }).click();
    await page.getByRole('button', { name: /Demo 4/i }).click();
    await expect(page.getByText(/Unauthorized Operation Blocked/i)).toBeVisible();
  });
});
