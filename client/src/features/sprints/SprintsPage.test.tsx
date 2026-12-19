import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { Sprint } from '@ripple/shared';
import { renderWithProviders } from '../../test/render';
import { SprintsPage } from './SprintsPage';
import { PROJECT_ID, apiError, callsTo, makeSprint, mockApi, testQueryClient } from './testApi';

const listPath = `/api/v1/projects/${PROJECT_ID}/sprints`;

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/projects/:projectId/sprints" element={<SprintsPage />} />
    </Routes>,
    { initialEntries: [`/projects/${PROJECT_ID}/sprints`], queryClient: testQueryClient() },
  );
}

const sprint = (n: number, values: Partial<Sprint>) =>
  makeSprint({ id: `00000000-0000-4000-8000-00000000000${n}`, name: `Sprint ${n}`, ...values });

function fillForm(values: { name?: string; goal?: string; startDate?: string; endDate?: string }) {
  const form = screen.getByRole('form', { name: 'Create sprint' });
  if (values.name !== undefined)
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: values.name } });
  if (values.goal !== undefined)
    fireEvent.change(within(form).getByLabelText('Goal'), { target: { value: values.goal } });
  if (values.startDate !== undefined)
    fireEvent.change(within(form).getByLabelText('Start date'), { target: { value: values.startDate } });
  if (values.endDate !== undefined)
    fireEvent.change(within(form).getByLabelText('End date'), { target: { value: values.endDate } });
  return form;
}

describe('SprintsPage', () => {
  it('lists the sprints grouped Active, Planned, Completed with links to each sprint', async () => {
    mockApi([
      {
        method: 'GET',
        path: listPath,
        body: [
          sprint(1, { state: 'completed' }),
          sprint(2, { state: 'planned' }),
          sprint(3, { state: 'active', goal: 'Finish login' }),
        ],
      },
    ]);
    renderPage();

    const active = await screen.findByRole('list', { name: 'Active sprints' });
    expect(within(active).getByRole('link', { name: 'Sprint 3' })).toHaveAttribute(
      'href',
      `/projects/${PROJECT_ID}/sprints/00000000-0000-4000-8000-000000000003`,
    );
    expect(within(active).getByText('Finish login')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Planned sprints' })).getByText('Sprint 2')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Completed sprints' })).getByText('Sprint 1')).toBeInTheDocument();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['Active', 'Planned', 'Completed']);
  });

  it('shows an empty state when the project has no sprints', async () => {
    mockApi([{ method: 'GET', path: listPath, body: [] }]);
    renderPage();
    expect(await screen.findByText('No sprints yet')).toBeInTheDocument();
  });

  it('shows the server error when the list cannot be loaded', async () => {
    mockApi([{ method: 'GET', path: listPath, status: 404, body: apiError('NOT_FOUND', 'Project not found') }]);
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Project not found');
  });

  it('creates a sprint and refreshes the list', async () => {
    const created = sprint(4, { name: 'Sprint 4', goal: 'Board', startDate: '2026-12-20', endDate: '2026-12-27' });
    let sprints: Sprint[] = [];
    const api = mockApi([
      { method: 'GET', path: listPath, body: () => sprints },
      {
        method: 'POST',
        path: listPath,
        status: 201,
        body: () => {
          sprints = [created];
          return created;
        },
      },
    ]);
    renderPage();
    await screen.findByText('No sprints yet');

    fireEvent.click(screen.getByRole('button', { name: '+ Create sprint' }));
    const form = fillForm({ name: 'Sprint 4', goal: 'Board', startDate: '2026-12-20', endDate: '2026-12-27' });
    fireEvent.click(within(form).getByRole('button', { name: 'Create sprint' }));

    expect(await screen.findByRole('link', { name: 'Sprint 4' })).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Create sprint' })).not.toBeInTheDocument();
    const [, init] = callsTo(api, 'POST', listPath)[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      name: 'Sprint 4',
      goal: 'Board',
      startDate: '2026-12-20',
      endDate: '2026-12-27',
    });
  });

  it.each([
    ['an empty name', { name: '  ', startDate: '2026-12-20', endDate: '2026-12-27' }, 'Enter a name.'],
    ['a missing start date', { name: 'S', endDate: '2026-12-27' }, 'Choose a start date.'],
    [
      'an end date before the start date',
      { name: 'S', startDate: '2026-12-27', endDate: '2026-12-20' },
      'The end date must not be before the start date.',
    ],
  ])('blocks %s before sending anything', async (_case, values, message) => {
    const api = mockApi([{ method: 'GET', path: listPath, body: [] }]);
    renderPage();
    await screen.findByText('No sprints yet');

    fireEvent.click(screen.getByRole('button', { name: '+ Create sprint' }));
    const form = fillForm(values);
    fireEvent.click(within(form).getByRole('button', { name: 'Create sprint' }));

    expect(await within(form).findByText(message)).toBeInTheDocument();
    expect(callsTo(api, 'POST', listPath)).toHaveLength(0);
  });

  it('keeps the form open and shows the server message when creating fails', async () => {
    mockApi([
      { method: 'GET', path: listPath, body: [] },
      { method: 'POST', path: listPath, status: 422, body: apiError('RULE_VIOLATION', 'Project is archived') },
    ]);
    renderPage();
    await screen.findByText('No sprints yet');

    fireEvent.click(screen.getByRole('button', { name: '+ Create sprint' }));
    const form = fillForm({ name: 'S', startDate: '2026-12-20', endDate: '2026-12-27' });
    fireEvent.click(within(form).getByRole('button', { name: 'Create sprint' }));

    await waitFor(() => expect(within(form).getByRole('alert')).toHaveTextContent('Project is archived'));
    expect(screen.getByRole('form', { name: 'Create sprint' })).toBeInTheDocument();
  });
});
