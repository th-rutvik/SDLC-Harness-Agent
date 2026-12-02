import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createAppRouter } from './router.js';

afterEach(cleanup);

// jsdom has no scrollTo; the router calls it on navigation.
window.scrollTo = () => undefined;

describe('dashboard router', () => {
  it('renders the home screen at /', async () => {
    const router = createAppRouter(createMemoryHistory({ initialEntries: ['/'] }));
    render(<RouterProvider router={router} />);

    expect(await screen.findByRole('heading', { name: 'SprintForge' })).toBeDefined();
  });
});
