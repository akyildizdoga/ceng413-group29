import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkspacePage } from './WorkspacePage';

function mockFetch(response: Promise<Response>) {
  return vi.spyOn(globalThis, 'fetch').mockReturnValue(response);
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, '', '#requirement-detail');
});

describe('WorkspacePage', () => {
  it('renders the Ripple requirements workspace', () => {
    mockFetch(new Promise(() => {}));
    render(<WorkspacePage />);

    expect(screen.getByText('Ripple')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Create and manage projects' })).toBeInTheDocument();
    expect(screen.getAllByText('RIP-REQ-001')).toHaveLength(2);
    expect(screen.getByText('Acceptance criteria')).toBeInTheDocument();
    expect(screen.getByText('Linked test cases')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create' })).not.toBeInTheDocument();
  });

  it('reports a healthy system from /api/v1/meta', async () => {
    const spy = mockFetch(Promise.resolve(Response.json({ name: 'Ripple', version: '0.1.0', database: 'up' })));
    render(<WorkspacePage />);

    expect(await screen.findByText('All systems operational')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith('/api/v1/meta', expect.anything());
  });

  it('reports an unavailable database', async () => {
    mockFetch(Promise.resolve(Response.json({ name: 'Ripple', version: '0.1.0', database: 'down' })));
    render(<WorkspacePage />);

    expect(await screen.findByText('Database unavailable')).toBeInTheDocument();
  });

  it('reports an unreachable server', async () => {
    mockFetch(Promise.resolve(new Response('oops', { status: 502 })));
    render(<WorkspacePage />);

    expect(await screen.findByText('Server unreachable')).toBeInTheDocument();
  });

  it('navigates through the project workspace pages', () => {
    mockFetch(new Promise(() => {}));
    render(<WorkspacePage />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Projects' })[0]!);
    expect(screen.getByRole('heading', { name: 'Projects' })).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Overview' })[0]!);
    expect(screen.getByRole('heading', { name: 'Ripple Platform overview' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Epics' }));
    expect(screen.getByRole('heading', { name: 'Epics' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sprints' }));
    expect(screen.getByRole('heading', { name: 'Sprints' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Board' }));
    expect(screen.getByRole('heading', { name: 'Sprint board' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Test cases' }));
    expect(screen.getByRole('heading', { name: 'Test cases' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Test runs' }));
    expect(screen.getByRole('heading', { name: 'Test runs' })).toBeInTheDocument();
  });

  it('creates a project from the projects page', () => {
    mockFetch(new Promise(() => {}));
    render(<WorkspacePage />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Projects' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Create project' }));
    const dialog = screen.getByRole('dialog', { name: 'Create project' });
    fireEvent.change(within(dialog).getByLabelText('Project key'), { target: { value: 'new' } });
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'New Project' } });
    fireEvent.change(within(dialog).getByLabelText('Description'), {
      target: { value: 'A project created in the UI.' },
    });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Create project' }));

    expect(screen.getByRole('heading', { name: 'Project settings' })).toBeInTheDocument();
    expect(screen.getByText('New Project')).toBeInTheDocument();
  });

  it('creates a task from the tasks page', () => {
    mockFetch(new Promise(() => {}));
    render(<WorkspacePage />);

    fireEvent.click(screen.getByRole('button', { name: 'Tasks' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create task' }));
    const dialog = screen.getByRole('dialog', { name: 'Create task' });
    fireEvent.change(within(dialog).getByLabelText('Title'), {
      target: { value: 'Prepare the demo' },
    });
    fireEvent.change(within(dialog).getByLabelText('Description'), {
      target: { value: 'Prepare the project flow for the presentation.' },
    });
    fireEvent.change(within(dialog).getByLabelText('Priority'), { target: { value: 'high' } });
    fireEvent.change(within(dialog).getByLabelText('Status'), { target: { value: 'in_progress' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create task' }));

    expect(screen.getByRole('heading', { name: 'Tasks' })).toBeInTheDocument();
    expect(screen.getByText('Prepare the demo')).toBeInTheDocument();
    expect(screen.getByText('in progress')).toBeInTheDocument();
  });

  it('edits the requirement and adds a criterion', () => {
    mockFetch(new Promise(() => {}));
    render(<WorkspacePage />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0]!);
    const editDialog = screen.getByRole('dialog', { name: 'Edit requirement' });
    fireEvent.change(within(editDialog).getByLabelText('Title'), {
      target: { value: 'Updated requirement title' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Save requirement' }));
    expect(screen.getByRole('heading', { name: 'Updated requirement title' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add criterion' }));
    const addDialog = screen.getByRole('dialog', { name: 'Add acceptance criterion' });
    fireEvent.change(within(addDialog).getByLabelText('Criterion text'), {
      target: { value: 'A new acceptance criterion.' },
    });
    fireEvent.click(within(addDialog).getByRole('button', { name: 'Add criterion' }));
    expect(screen.getByText('A new acceptance criterion.')).toBeInTheDocument();
  });

  it('archives and unarchives the requirement', () => {
    mockFetch(new Promise(() => {}));
    render(<WorkspacePage />);

    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    const confirmDialog = screen.getByRole('dialog', { name: 'Archive requirement' });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Archive requirement' }));
    expect(screen.getByText('Archived')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Unarchive' }));
    expect(screen.queryByText('Archived')).not.toBeInTheDocument();
  });

  it('edits and deletes acceptance criteria', () => {
    mockFetch(new Promise(() => {}));
    render(<WorkspacePage />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[1]!);
    const editDialog = screen.getByRole('dialog', { name: 'Edit acceptance criterion' });
    fireEvent.change(within(editDialog).getByLabelText('Criterion text'), {
      target: { value: 'Updated criterion.' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Save criterion' }));
    expect(screen.getByText('Updated criterion.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delete criterion 1' }));
    const confirmDialog = screen.getByRole('dialog', { name: 'Delete acceptance criterion' });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Delete criterion' }));
    expect(screen.queryByText('Updated criterion.')).not.toBeInTheDocument();
  });

  it('edits and archives project settings', () => {
    mockFetch(new Promise(() => {}));
    render(<WorkspacePage />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Projects' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

    const editDialog = screen.getByRole('dialog', { name: 'Edit project' });
    fireEvent.change(within(editDialog).getByLabelText('Name'), {
      target: { value: 'Updated Ripple' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Save project' }));
    expect(screen.getByText('Updated Ripple')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    const confirmDialog = screen.getByRole('dialog', { name: 'Archive project' });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Archive project' }));
    expect(screen.getByText('Archived')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Unarchive' }));
    expect(screen.queryByText('Archived')).not.toBeInTheDocument();
  });
});
