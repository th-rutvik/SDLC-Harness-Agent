import { render, screen } from '@testing-library/react';

import { StatusMessage } from './StatusMessage';

describe('StatusMessage', () => {
  it('announces loading politely', () => {
    render(<StatusMessage status="loading" />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
  });

  it('shows errors as an alert', () => {
    render(<StatusMessage status="error" errorText="Could not load orders." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load orders.');
  });

  it('shows the empty text', () => {
    render(<StatusMessage status="empty" emptyText="No orders yet." />);
    expect(screen.getByText('No orders yet.')).toBeInTheDocument();
  });
});
