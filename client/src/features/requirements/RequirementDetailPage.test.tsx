import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { RequirementDetailPage } from './RequirementDetailPage';

const projectId = '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
const epic = {
  id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  projectId,
  key: 'RIP-EP-001',
  title: 'Project management',
  description: '',
  priority: 'high',
  position: 1,
  archivedAt: null,
  createdAt: '2026-12-18T12:00:00Z',
  updatedAt: '2026-12-18T12:00:00Z',
};
const requirement = {
  id: '9e8a17b2-2f0a-4e5d-a1c8-6f4623d7289e',
  projectId,
  epicId: epic.id,
  key: 'RIP-REQ-001',
  title: 'Create a project',
  description: 'Project creation',
  priority: 'high',
  archivedAt: null,
  createdAt: '2026-12-18T12:00:00Z',
  updatedAt: '2026-12-18T12:00:00Z',
  status: 'no_tests',
};
const criterion = {
  id: '70672460-cf46-4ecf-a47a-5236a13c0fd1',
  requirementId: requirement.id,
  position: 1,
  text: 'Project key must be unique.',
  createdAt: '2026-12-18T12:00:00Z',
  updatedAt: '2026-12-18T12:00:00Z',
};

beforeEach(() => {
  vi.restoreAllMocks();
});

function renderPage() {
  renderWithProviders(
    <Routes>
      <Route path="/projects/:projectId/requirements/:requirementId" element={<RequirementDetailPage />} />
    </Routes>,
    { initialEntries: [`/projects/${projectId}/requirements/${requirement.id}`] },
  );
}

describe('RequirementDetailPage', () => {
  it('blocks details and criteria for a requirement from another project', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input) =>
        Promise.resolve(Response.json(String(input).includes('/epics') ? [] : { ...requirement, projectId: epic.id })),
      );
    renderPage();
    expect(await screen.findByText('Requirement not found')).toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => String(url).includes('/criteria'))).toBe(false);
  });

  it('loads requirement and acceptance criteria', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url === `/api/v1/requirements/${requirement.id}/runs`) return Promise.resolve(Response.json([]));
      if (url.includes('/criteria')) return Promise.resolve(Response.json([criterion]));
      if (url.includes('/epics')) return Promise.resolve(Response.json([epic]));
      return Promise.resolve(Response.json(requirement));
    });
    renderPage();

    expect(await screen.findByText('Create a project')).toBeInTheDocument();
    expect(screen.getByText('Project key must be unique.')).toBeInTheDocument();
    expect(screen.getByText('No Tests')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Execution history' }));
    expect(await screen.findByText('No runs yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Linked tests' }));
    expect(screen.getByRole('button', { name: 'Linked tests' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('creates and edits acceptance criteria', async () => {
    let criteria = [criterion];
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url === `/api/v1/requirements/${requirement.id}/runs`) return Promise.resolve(Response.json([]));
      if (url.includes('/criteria') && init?.method === 'POST') {
        const newCriterion = {
          ...criterion,
          id: 'e10b3492-b388-4238-9cba-958f8f5af2e4',
          position: 2,
          text: 'New criterion',
        };
        criteria = [...criteria, newCriterion];
        return Promise.resolve(Response.json(newCriterion));
      }
      if (url.includes('/criteria') && init?.method === 'PATCH') {
        criteria = criteria.map((item) => (item.id === criterion.id ? { ...item, text: 'Edited criterion' } : item));
        return Promise.resolve(Response.json(criteria[0]));
      }
      if (url.includes('/criteria')) return Promise.resolve(Response.json(criteria));
      if (url.includes('/epics')) return Promise.resolve(Response.json([epic]));
      return Promise.resolve(Response.json(requirement));
    });
    renderPage();

    expect(await screen.findByText('Project key must be unique.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '+ Add criterion' }));
    const addForm = screen.getByRole('button', { name: 'Add criterion' }).closest('form')!;
    fireEvent.change(within(addForm).getByLabelText('Criterion text'), {
      target: { value: 'New criterion' },
    });
    fireEvent.click(within(addForm).getByRole('button', { name: 'Add criterion' }));
    expect(await screen.findByText('New criterion', { selector: 'p' })).toBeInTheDocument();
    await waitFor(() => expect(addForm).not.toBeInTheDocument());

    fireEvent.click(within(screen.getByText(criterion.text).parentElement!).getByRole('button', { name: 'Edit' }));
    const editForm = screen.getByRole('button', { name: 'Save criterion' }).closest('form')!;
    fireEvent.change(within(editForm).getByLabelText('Criterion text'), {
      target: { value: 'Edited criterion' },
    });
    fireEvent.click(within(editForm).getByRole('button', { name: 'Save criterion' }));
    expect(await screen.findByText('Edited criterion', { selector: 'p' })).toBeInTheDocument();
  });
});
