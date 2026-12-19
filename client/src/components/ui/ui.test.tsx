import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ErrorMessage } from './ErrorMessage';
import { CountedField } from './CountedField';
import { Button } from './Button';
import { Card } from './Card';
import { PageHeader } from './PageHeader';
import { PriorityBadge } from './PriorityBadge';
import { StatusBadge } from './StatusBadge';
import { formatDateTime } from './formatDateTime';

describe('shared UI components', () => {
  it.each([undefined, 3])('shows the current count and limit for a field with %s rows', (rows) => {
    const props = { label: 'Title', maxLength: 10, rows, onChange: () => {} };
    const { rerender } = render(<CountedField {...props} value="abc" />);
    const input = screen.getByRole('textbox', { name: 'Title' });
    expect(input).toHaveAttribute('maxlength', '10');
    expect(input).toHaveAccessibleDescription('3/10 characters');
    rerender(<CountedField {...props} value="0123456789" />);
    expect(input).toHaveAccessibleDescription('10/10 characters');
    rerender(<CountedField {...props} value="" />);
    expect(input).toHaveAccessibleDescription('0/10 characters');
  });

  it('shows requirement and test status labels', () => {
    render(
      <>
        <StatusBadge status="verified" />
        <StatusBadge status="not_run" />
      </>,
    );
    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText('Not Run')).toBeInTheDocument();
  });

  it('shows priority labels and errors', () => {
    render(
      <>
        <PriorityBadge priority="critical" />
        <ErrorMessage error={new Error('Request failed')} />
      </>,
    );
    expect(screen.getByText('critical')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Request failed');
  });

  it('shows form validation strings', () => {
    render(<ErrorMessage error="Invalid project" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid project');
  });

  it('formats timestamps in the local timezone', () => {
    expect(formatDateTime('2026-12-18T12:00:00Z')).not.toBe('');
  });

  it('renders the shared mockup design components', () => {
    render(
      <>
        <PageHeader title="Project overview" subtitle="A quick view." action={<Button>Open</Button>} />
        <Card>
          <p>Shared card</p>
        </Card>
      </>,
    );
    expect(screen.getByRole('heading', { name: 'Project overview' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open' })).toBeInTheDocument();
    expect(screen.getByText('Shared card')).toBeInTheDocument();
  });
});
