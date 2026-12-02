---
name: e2e-playwright
description: How to write stable Playwright E2E tests — role-based locators, web-first assertions, isolated synthetic data, traces/video, and test IDs tied to acceptance criteria. Use for E2E tests and demo recordings.
user-invocable: false
metadata:
  category: quality
---

# E2E tests with Playwright

**When to use:** QA writing E2E tests, and the PM recording demo videos.

## Rules

- **Locators:** use `getByRole`, `getByLabel` and `getByText`. Use `data-testid` only when no accessible name exists. Never use CSS or XPath chains.
- **Assertions:** use web-first assertions (`await expect(locator).toHaveText(...)`). **Never** use `waitForTimeout`.
- **Isolation:** each test creates its own data through the API or seed helpers, with unique synthetic values. Tests can run in parallel and in any order.
- **Auth:** log in once per role in a setup project, and reuse `storageState`.
- **Naming:** `test('E2E-CHK-03 applies valid discount code', ...)`. The ID matches the test plan.
- **Evidence:** config sets `trace: 'on-first-retry'`, `video: 'retain-on-failure'` and `screenshot: 'only-on-failure'`. Demo runs use `video: 'on'`.
- **Retries:** 2 in CI, 0 locally. A test that only passes on retry is a bug to fix, not to ignore.
- **Browsers:** Chromium always. Firefox and WebKit when the NFRs name them.

## Example

```ts
test('E2E-CHK-03 applies valid discount code', async ({ page, api }) => {
  await api.seedCart({ items: [{ sku: 'SKU-TEST-1', qty: 1, price: '50.00' }] });
  await page.goto('/checkout');
  await page.getByLabel('Discount code').fill('SAVE10');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByTestId('order-total')).toHaveText('$45.00');
});
```

**Bad:** `await page.waitForTimeout(3000); expect(await page.$('.total')).toBeTruthy()`. It is flaky, and it checks nothing meaningful.
