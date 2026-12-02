---
name: react-testing
description: Testing patterns for the react-vite pack — Vitest + React Testing Library + user-event, MSW handlers generated from the contract, and the loading/empty/error matrix. Use for frontend component and hook tests.
---

# React testing (react-vite pack)

## Rules

- **Query by role or label** (`getByRole('button', { name: 'Apply' })`). If you can't, the component probably has an accessibility bug.
- **Drive interactions with `@testing-library/user-event`**, not `fireEvent`.
- **Mock the network with MSW**, using the handlers orval generated from the contract, overridden per test for errors and empty data. Never mock `fetch` or the hooks directly.
- **Matrix:** every data-driven component has tests for loading, empty, error and success, plus one test per acceptance criterion it covers. Name tests after the criterion ID when there is one.
- **Isolation:** create a fresh `QueryClient` per test (`retry: false`), and wrap the component in a `renderWithProviders` helper.
- **No snapshot tests** for behavior. Visual checks belong to QA's visual regression.

## Example

```tsx
it('UT-CHK-03 shows the discounted total after applying a valid code', async () => {
  const user = userEvent.setup();
  renderWithProviders(<Checkout />);
  await user.type(screen.getByLabelText('Discount code'), 'SAVE10');
  await user.click(screen.getByRole('button', { name: 'Apply' }));
  expect(await screen.findByTestId('order-total')).toHaveTextContent('$45.00');
});
```
