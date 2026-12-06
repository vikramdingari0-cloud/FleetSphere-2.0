import { expect, test } from '@playwright/test';

test.describe('FleetSphere 2.0 End-to-End Workflows', () => {
  test('Fleet Manager registers vehicle, inspects Fleet Map & Analytics, Driver checks Journey, Finance Officer approves expense', async ({
    page,
  }) => {
    // 1. Cinematic Login Screen -> Fleet Manager
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /sign in to fleetsphere/i })).toBeVisible();
    await page.getByRole('button', { name: /fleet mgr/i }).click();
    await page.getByRole('button', { name: /authenticate & enter/i }).click();

    await expect(page.getByRole('heading', { name: /fleet operations center/i })).toBeVisible();

    // 2. Register a new Vehicle via UI Modal
    await page.getByRole('link', { name: /^vehicles$/i }).click();
    await expect(page.getByRole('heading', { name: /^vehicles$/i })).toBeVisible();

    await page.getByRole('button', { name: /register vehicle/i }).click();
    await page.getByLabel(/registration plate/i).fill('E2E-FLEET-99');
    await page.locator('select[name="branchId"]').selectOption({ index: 1 });
    await page.getByLabel(/^make$/i).fill('Porsche');
    await page.getByLabel(/^model$/i).fill('Cayenne Fleet');
    await page.getByRole('button', { name: /^register vehicle$/i }).last().click();

    await expect(page.getByText('E2E-FLEET-99')).toBeVisible();

    // Open Vehicle Detail Page
    await page.getByText('E2E-FLEET-99').click();
    await expect(page.getByText('Porsche Cayenne Fleet')).toBeVisible();

    // 3. Check Fleet Map honest configuration state & genuine positions
    await page.getByRole('link', { name: /fleet map/i }).click();
    await expect(page.getByRole('heading', { name: /fleet map & routing/i })).toBeVisible();
    await expect(page.getByText(/CA-APEX-01/i)).toBeVisible();

    // 4. Check Analytics & Audit Logs
    await page.getByRole('link', { name: /^analytics$/i }).click();
    await expect(page.getByRole('heading', { name: /fleet analytics/i })).toBeVisible();
    await expect(page.getByText(/documented calculation methodology/i)).toBeVisible();

    await page.getByRole('link', { name: /audit logs/i }).click();
    await expect(page.getByText('VEHICLE_CREATED').first()).toBeVisible();

    // 5. Sign Out -> Sign In as Driver (test mobile-first responsive view too)
    await page.getByRole('button', { name: /sign out/i }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: /^driver$/i }).click();
    await page.getByRole('button', { name: /authenticate & enter/i }).click();

    await expect(page.getByRole('heading', { name: /my journey/i })).toBeVisible();
    await expect(page.getByLabel('Driver quick navigation')).toBeVisible();

    // 6. Sign Out -> Sign In as Finance Officer -> Approve Pending Expense
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: /sign out/i }).click();

    await page.getByRole('button', { name: /^finance$/i }).click();
    await page.getByRole('button', { name: /authenticate & enter/i }).click();

    await expect(page.getByRole('heading', { name: /financial control center/i })).toBeVisible();
    await page.getByRole('link', { name: /expense review/i }).click();
    await expect(page.getByText('Overnight corridor per diem allowance')).toBeVisible();

    await page.getByRole('button', { name: /approve/i }).first().click();
    await page.getByRole('button', { name: /confirm approved/i }).click();
    await expect(page.getByText('Expense approved')).toBeVisible();
  });
});
