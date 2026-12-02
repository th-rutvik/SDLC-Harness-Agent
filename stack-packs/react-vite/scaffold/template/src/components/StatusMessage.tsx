export type Status = 'loading' | 'empty' | 'error';

interface StatusMessageProps {
  status: Status;
  emptyText?: string;
  errorText?: string;
}

/** Shared loading / empty / error state. Every data-driven screen renders all three. */
export function StatusMessage({
  status,
  emptyText = 'No results.',
  errorText = 'Something went wrong. Please try again.',
}: Readonly<StatusMessageProps>) {
  if (status === 'loading') {
    return (
      <p role="status" aria-live="polite">
        Loading…
      </p>
    );
  }
  if (status === 'error') {
    return <p role="alert">{errorText}</p>;
  }
  return <p>{emptyText}</p>;
}
