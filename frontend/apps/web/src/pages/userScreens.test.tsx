import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Link, MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../theme';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { ProjectProvider, type Project } from '../projects/ProjectContext';

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));

vi.mock('../shared-ui', () => ({
  useAuth: () => ({ username: 'user-a', tenantId: 'tenant-a', roles: ['user'], logout: vi.fn() }),
  apiClient: api,
}));
vi.mock('../components/ItemDiagram', () => ({ default: () => null }));

const projects: Project[] = [
  {
    key: 'PROJ',
    name: 'Platform',
    itemTypes: [
      { name: 'Bug', workflowKey: 'bug-flow' },
      { name: 'Task', workflowKey: 'task-flow' },
    ],
  },
];

const answerField = {
  id: 'f1',
  fieldKey: 'answer',
  label: 'Answer',
  fieldType: 'DROPDOWN',
  required: true,
  sortOrder: 0,
  options: [
    { id: 'o1', label: 'Yes, please', value: 'Yes, please', sortOrder: 0 },
    { id: 'o2', label: 'No', value: 'No', sortOrder: 1 },
  ],
};

function item(overrides = {}) {
  return {
    key: 'PROJ-1',
    version: 3,
    project: 'PROJ',
    type: 'Bug',
    title: 'Fix login',
    description: 'It redirects badly',
    priority: 'MEDIUM',
    assignee: 'user-a',
    reporter: 'user-b',
    statusId: 'open',
    statusName: 'Open',
    statusCategory: 'OPEN',
    fields: { answer: 'No' },
    workflowVersionId: 'bug-flow:1:1',
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: new Date().toISOString(),
    transitions: [{ id: 'startWork', name: 'Start work' }],
    openSteps: [],
    ...overrides,
  };
}

function page(content: unknown[]) {
  return { content, page: 0, size: 25, totalElements: content.length, totalPages: 1, last: true };
}

const history = [
  {
    timestamp: new Date().toISOString(),
    actor: 'user-a',
    kind: 'STATUS',
    from: 'Open',
    to: 'Doing',
    transition: 'Start work',
  },
  {
    timestamp: new Date().toISOString(),
    actor: 'user-b',
    kind: 'FIELD',
    field: 'fields.answer',
    from: 'No',
    to: 'Yes',
  },
  { timestamp: new Date().toISOString(), actor: 'user-b', kind: 'FIELD', field: 'description', from: 'a', to: 'b' },
  { timestamp: new Date().toISOString(), actor: 'user-b', kind: 'CREATED' },
];

const attachments = [
  { id: 'a1', fileName: 'mine.pdf', sizeBytes: 2048, uploadedBy: 'user-a', uploadedAt: new Date().toISOString() },
  { id: 'a2', fileName: 'theirs.png', sizeBytes: 512, uploadedBy: 'user-b', uploadedAt: new Date().toISOString() },
];

let itemsResponse = page([]);

function renderAt(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(['projects'], projects);
  return render(
    <QueryClientProvider client={queryClient}>
      <ProjectProvider>
        <MemoryRouter initialEntries={[path]}>
          <ThemeProvider>
            <App />
          </ThemeProvider>
        </MemoryRouter>
      </ProjectProvider>
    </QueryClientProvider>,
  );
}

function itemRequests() {
  return api.get.mock.calls.filter(([url]) => url === '/items').map(([, config]) => config.params as URLSearchParams);
}

beforeEach(() => {
  localStorage.clear();
  itemsResponse = page([]);
  api.put.mockReset().mockResolvedValue({ data: undefined });
  api.post.mockReset();
  api.patch.mockReset();
  api.delete.mockReset();
  api.get.mockReset().mockImplementation((url: string, config?: { params: URLSearchParams }) => {
    if (url === '/items') {
      const reportedByMe = config?.params.get('filter') === 'reporter:eq:me';
      return Promise.resolve({ data: reportedByMe ? page([]) : itemsResponse });
    }
    if (url === '/items/PROJ-1') return Promise.resolve({ data: item() });
    if (url === '/items/PROJ-1/comments') {
      return Promise.resolve({
        data: [{ id: 'c1', userId: 'user-b', content: 'Reproduced', createdAt: '2026-11-01T10:00:00Z' }],
      });
    }
    if (url === '/items/PROJ-1/history') return Promise.resolve({ data: history });
    if (url === '/items/PROJ-1/attachments') return Promise.resolve({ data: attachments });
    if (url === '/fields/schemas') return Promise.resolve({ data: [answerField] });
    if (url === '/notifications/unread-count') return Promise.resolve({ data: { count: 0 } });
    return Promise.resolve({ data: projects });
  });
});

describe('My work', () => {
  it('groups my items by status category and leaves out old done items', async () => {
    itemsResponse = page([
      item({ key: 'PROJ-1', title: 'In flight', statusCategory: 'IN_PROGRESS' }),
      item({ key: 'PROJ-2', title: 'Just finished', statusCategory: 'DONE' }),
      item({ key: 'PROJ-3', title: 'Long finished', statusCategory: 'DONE', updatedAt: '2020-01-01T00:00:00Z' }),
    ]);

    renderAt('/my-work');

    expect(await screen.findByRole('heading', { name: 'IN PROGRESS (1)' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'DONE, last 7 days (1)' })).toBeTruthy();
    expect(screen.queryByText('Long finished')).toBeNull();
    expect(itemRequests()[0].getAll('filter')).toEqual(['assignee:eq:me']);
  });

  it('opens an item by clicking anywhere in its row', async () => {
    itemsResponse = page([item()]);
    renderAt('/my-work');

    fireEvent.click(await screen.findByText('Fix login'));

    expect(await screen.findByRole('heading', { name: 'Fix login' })).toBeTruthy();
  });
});

describe('Items', () => {
  const lastRequest = () => itemRequests().at(-1)!;

  async function addFilterOn(fieldKey: string) {
    fireEvent.click(await screen.findByRole('button', { name: '+ Add filter' }));
    await screen.findByRole('option', { name: 'Answer (cf)' });
    fireEvent.change(screen.getByLabelText('Field'), { target: { value: fieldKey } });
  }

  it('lists the current project', async () => {
    itemsResponse = page([item()]);

    renderAt('/items');

    expect(await screen.findByRole('link', { name: 'PROJ-1' })).toBeTruthy();
    expect(lastRequest().get('project')).toBe('PROJ');
    expect(lastRequest().get('sort')).toBe('updatedAt,desc');
  });

  it('opens an item by clicking anywhere in its row', async () => {
    itemsResponse = page([item()]);
    renderAt('/items');

    fireEvent.click(await screen.findByRole('cell', { name: 'Fix login' }));

    expect(await screen.findByRole('heading', { name: 'Fix login' })).toBeTruthy();
  });

  it('names the priority and an empty assignee', async () => {
    itemsResponse = page([item({ priority: 'HIGH', assignee: null })]);

    renderAt('/items');

    expect(await screen.findByRole('cell', { name: 'High' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'Unassigned' })).toBeTruthy();
  });

  it('escapes a comma inside a selected value', async () => {
    renderAt('/items');
    await addFilterOn('cf.answer');
    fireEvent.change(screen.getByLabelText('Operator'), { target: { value: 'in' } });

    const values = screen.getByLabelText('Value') as HTMLSelectElement;
    Array.from(values.options).forEach((option) => (option.selected = true));
    fireEvent.change(values);
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => expect(lastRequest().getAll('filter')).toEqual(['cf.answer:in:Yes\\, please,No']));
  });

  it('skips a filter row with no value', async () => {
    renderAt('/items');
    await addFilterOn('assignee');

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => expect(itemRequests().length).toBeGreaterThan(0));
    expect(lastRequest().getAll('filter')).toEqual([]);
  });

  it('sorts when a column header is clicked', async () => {
    renderAt('/items');

    fireEvent.click(await screen.findByRole('button', { name: 'Title' }));

    await waitFor(() => expect(lastRequest().get('sort')).toBe('title,asc'));
  });
});

describe('Create item', () => {
  async function openDialog() {
    fireEvent.click(await screen.findByRole('button', { name: '+ Create' }));
    return screen.findByRole('dialog', { name: 'Create item' });
  }

  it('creates an item with its custom fields and opens it', async () => {
    api.post.mockResolvedValue({ data: item() });
    renderAt('/my-work');
    const dialog = within(await openDialog());

    fireEvent.change(dialog.getByLabelText('Title'), { target: { value: 'New bug' } });
    fireEvent.change(await dialog.findByLabelText('Answer *'), { target: { value: 'No' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Create' }));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/items', {
        project: 'PROJ',
        type: 'Bug',
        title: 'New bug',
        description: '',
        assignee: undefined,
        priority: 'MEDIUM',
        fields: { answer: 'No' },
      }),
    );
    expect(await screen.findByRole('heading', { name: 'Fix login' })).toBeTruthy();
  });

  it('shows why the server refused an item', async () => {
    api.post.mockRejectedValue({ response: { data: { message: "Field 'answer' is required" } } });
    renderAt('/my-work');
    const dialog = within(await openDialog());

    fireEvent.change(dialog.getByLabelText('Title'), { target: { value: 'New bug' } });
    fireEvent.change(await dialog.findByLabelText('Answer *'), { target: { value: 'No' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Create' }));

    expect(await dialog.findByText("Field 'answer' is required")).toBeTruthy();
  });

  it('asks for the definitions of the chosen item type', async () => {
    renderAt('/my-work');
    const dialog = within(await openDialog());

    fireEvent.change(dialog.getByLabelText('Type'), { target: { value: 'Task' } });

    await waitFor(() => {
      const requests = api.get.mock.calls.filter(([url]) => url === '/fields/schemas');
      expect(requests.at(-1)![1].params.get('type')).toBe('Task');
    });
  });
});

describe('Item detail', () => {
  it('shows the item with its comments', async () => {
    renderAt('/items/PROJ-1');

    expect(await screen.findByRole('heading', { name: 'Fix login' })).toBeTruthy();
    expect(screen.getByText('It redirects badly')).toBeTruthy();
    expect(await screen.findByText('Reproduced')).toBeTruthy();
  });

  it('shows the history newest first', async () => {
    renderAt('/items/PROJ-1');

    expect(await screen.findByText('Open -> Doing (Start work)')).toBeTruthy();
    expect(screen.getByText('answer No -> Yes')).toBeTruthy();
    expect(screen.getByText('description changed')).toBeTruthy();
    expect(screen.getByText('created')).toBeTruthy();
  });

  it('moves the item and shows its new status', async () => {
    api.post.mockResolvedValue({ data: item({ statusName: 'Doing', transitions: [] }) });
    renderAt('/items/PROJ-1');

    fireEvent.click(await screen.findByRole('button', { name: 'Start work' }));

    expect(await screen.findByText('Doing')).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/items/PROJ-1/transitions', { transitionId: 'startWork' });
  });

  it('completes an open step', async () => {
    api.get.mockImplementationOnce(() =>
      Promise.resolve({ data: item({ transitions: [], openSteps: [{ id: 'review', name: 'Review' }] }) }),
    );
    api.get.mockImplementation((url: string) => {
      if (url === '/items/PROJ-1') {
        return Promise.resolve({ data: item({ transitions: [], openSteps: [{ id: 'review', name: 'Review' }] }) });
      }
      const emptyLists = ['/items/PROJ-1/comments', '/items/PROJ-1/attachments', '/fields/schemas'];
      return Promise.resolve({ data: emptyLists.includes(url) ? [] : projects });
    });
    api.post.mockResolvedValue({ data: item({ transitions: [], openSteps: [] }) });
    renderAt('/items/PROJ-1');

    fireEvent.click(await screen.findByRole('button', { name: 'Complete: Review' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/items/PROJ-1/steps', { stepId: 'review' }));
  });

  it('lists attachments and offers delete only on my own', async () => {
    renderAt('/items/PROJ-1');

    expect(await screen.findByRole('button', { name: 'theirs.png' })).toBeTruthy();
    expect(screen.getByText(/2 KB · user-a/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete mine.pdf' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete theirs.png' })).toBeNull();
  });

  it('uploads a chosen file', async () => {
    api.post.mockResolvedValue({ data: {} });
    renderAt('/items/PROJ-1');

    const file = new File(['hello'], 'notes.txt');
    fireEvent.change(await screen.findByLabelText(/Attach a file/), { target: { files: [file] } });

    await waitFor(() => expect(api.post).toHaveBeenCalled());
    const [url, form, config] = api.post.mock.calls[0];
    expect(url).toBe('/items/PROJ-1/attachments');
    expect((form as FormData).get('file')).toBe(file);
    expect(config.headers['Content-Type']).toBe('multipart/form-data');
  });

  it('refuses a file over the limit without uploading it', async () => {
    renderAt('/items/PROJ-1');

    const file = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'big.bin');
    fireEvent.change(await screen.findByLabelText(/Attach a file/), { target: { files: [file] } });

    expect((await screen.findByRole('alert')).textContent).toBe('Files can be at most 10 MB');
    expect(api.post).not.toHaveBeenCalled();
  });

  it('deletes an attachment after confirmation', async () => {
    api.delete.mockResolvedValue({ data: undefined });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderAt('/items/PROJ-1');

    fireEvent.click(await screen.findByRole('button', { name: 'Delete mine.pdf' }));

    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/items/PROJ-1/attachments/a1'));
    confirm.mockRestore();
  });

  it('posts a comment', async () => {
    api.post.mockResolvedValue({ data: {} });
    renderAt('/items/PROJ-1');

    fireEvent.change(await screen.findByLabelText('Add a comment'), { target: { value: 'On it' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/items/PROJ-1/comments', { content: 'On it' }));
  });

  it('saves the assignee, priority and custom fields', async () => {
    api.patch.mockResolvedValue({ data: item({ priority: 'HIGH' }) });
    renderAt('/items/PROJ-1');

    fireEvent.change(await screen.findByLabelText('Priority'), { target: { value: 'HIGH' } });
    fireEvent.change(await screen.findByLabelText('Answer *'), { target: { value: 'Yes, please' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/items/PROJ-1', {
        version: 3,
        assignee: 'user-a',
        priority: 'HIGH',
        fields: { answer: 'Yes, please' },
      }),
    );
  });

  it('edits the description', async () => {
    api.patch.mockResolvedValue({ data: item({ description: 'Clearer' }) });
    renderAt('/items/PROJ-1');

    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Clearer' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save description' }));

    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/items/PROJ-1', { version: 3, description: 'Clearer' }),
    );
    expect(await screen.findByText('Clearer')).toBeTruthy();
  });

  it('opens the newest description for editing after a cancelled edit', async () => {
    api.post.mockResolvedValue({ data: item({ version: 4, statusName: 'Doing', description: 'Theirs' }) });
    renderAt('/items/PROJ-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Discarded' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    fireEvent.click(screen.getByRole('button', { name: 'Start work' }));
    await screen.findByText('Theirs');
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

    expect(screen.getByLabelText('Description')).toHaveProperty('value', 'Theirs');
  });

  it('sends the new version when saving again', async () => {
    api.patch.mockResolvedValue({ data: item({ version: 4, priority: 'HIGH' }) });
    renderAt('/items/PROJ-1');
    fireEvent.change(await screen.findByLabelText('Priority'), { target: { value: 'HIGH' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' })).toHaveProperty('disabled', false));

    fireEvent.change(screen.getByLabelText('Priority'), { target: { value: 'MEDIUM' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(2));
    expect(api.patch.mock.calls[1][1]).toMatchObject({ version: 4, priority: 'MEDIUM' });
  });

  it('keeps unsaved details and their version when a newer item arrives', async () => {
    api.post.mockResolvedValue({ data: item({ version: 4, statusName: 'Doing', assignee: 'user-b' }) });
    api.patch.mockRejectedValue({ response: { status: 409 } });
    renderAt('/items/PROJ-1');
    fireEvent.change(await screen.findByLabelText('Priority'), { target: { value: 'HIGH' } });

    fireEvent.click(screen.getByRole('button', { name: 'Start work' }));
    await screen.findByText('Doing');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/This item changed after you started editing/)).toBeTruthy();
    expect(api.patch.mock.calls[0][1]).toMatchObject({ version: 3, priority: 'HIGH', assignee: 'user-a' });
    expect(screen.getByLabelText('Priority')).toHaveProperty('value', 'HIGH');
  });

  it('shows the newest details while nothing is being edited', async () => {
    api.post.mockResolvedValue({ data: item({ version: 4, statusName: 'Doing', assignee: 'user-b' }) });
    renderAt('/items/PROJ-1');

    fireEvent.click(await screen.findByRole('button', { name: 'Start work' }));

    await waitFor(() => expect(screen.getByLabelText('Assignee')).toHaveProperty('value', 'user-b'));
  });

  it.each([
    { form: 'details', open: null, label: 'Priority', typed: 'HIGH', save: 'Save changes' },
    { form: 'description', open: 'Edit', label: 'Description', typed: 'Mine', save: 'Save description' },
  ])('reloads the item after a $form conflict', async ({ open, label, typed, save }) => {
    api.patch.mockRejectedValue({ response: { status: 409 } });
    renderAt('/items/PROJ-1');
    await screen.findByRole('heading', { name: 'Fix login' });
    if (open) fireEvent.click(screen.getByRole('button', { name: open }));
    fireEvent.change(screen.getByLabelText(label), { target: { value: typed } });
    fireEvent.click(screen.getByRole('button', { name: save }));
    const reload = await screen.findByRole('button', { name: 'Discard my changes and reload' });
    expect(screen.getByLabelText(label)).toHaveProperty('value', typed);

    const respond = api.get.getMockImplementation()!;
    api.get.mockImplementation((url: string, config) =>
      url === '/items/PROJ-1'
        ? Promise.resolve({ data: item({ version: 4, priority: 'LOW', description: 'Theirs' }) })
        : respond(url, config),
    );
    fireEvent.click(reload);

    expect(await screen.findByText('Theirs')).toBeTruthy();
    expect(screen.getByLabelText('Priority')).toHaveProperty('value', 'LOW');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not carry unsaved input over to another item', async () => {
    const respond = api.get.getMockImplementation()!;
    api.get.mockImplementation((url: string, config) => {
      if (url === '/items/PROJ-2') return Promise.resolve({ data: item({ key: 'PROJ-2', title: 'Other item' }) });
      if (url.startsWith('/items/PROJ-2/')) return Promise.resolve({ data: [] });
      if (url.startsWith('/notifications') && !url.endsWith('unread-count')) {
        return Promise.resolve({ data: page([]) });
      }
      return respond(url, config);
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(['projects'], projects);
    queryClient.setQueryData(['item', 'PROJ-2'], item({ key: 'PROJ-2', title: 'Other item' }));
    render(
      <QueryClientProvider client={queryClient}>
        <ProjectProvider>
          <MemoryRouter initialEntries={['/items/PROJ-1']}>
            <ThemeProvider>
              <Link to="/items/PROJ-2">Go to PROJ-2</Link>
              <App />
            </ThemeProvider>
          </MemoryRouter>
        </ProjectProvider>
      </QueryClientProvider>,
    );
    fireEvent.change(await screen.findByLabelText('Priority'), { target: { value: 'HIGH' } });
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

    fireEvent.click(screen.getByRole('link', { name: 'Go to PROJ-2' }));

    expect(await screen.findByRole('heading', { name: 'Other item' })).toBeTruthy();
    expect(screen.getByLabelText('Priority')).toHaveProperty('value', 'MEDIUM');
    expect(screen.queryByLabelText('Description')).toBeNull();
  });

  it('saves the description once when its button is clicked twice', async () => {
    api.patch.mockReturnValue(new Promise(() => {}));
    renderAt('/items/PROJ-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const save = screen.getByRole('button', { name: 'Save description' });

    fireEvent.click(save);
    await waitFor(() => expect(save).toHaveProperty('disabled', true));
    fireEvent.click(save);

    expect(api.patch).toHaveBeenCalledTimes(1);
  });

  it.each([
    { first: 'Save changes', second: 'Save description', sent: { description: 'Mine' } },
    { first: 'Save description', second: 'Save changes', sent: { priority: 'HIGH' } },
  ])('does not conflict with my own save: $first, then $second', async ({ first, second, sent }) => {
    api.patch.mockResolvedValue({ data: item({ version: 4 }) });
    renderAt('/items/PROJ-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Mine' } });
    fireEvent.change(screen.getByLabelText('Priority'), { target: { value: 'HIGH' } });

    fireEvent.click(screen.getByRole('button', { name: first }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(api.get.mock.calls.filter(([url]) => url.endsWith('/history')).length).toBe(2));
    fireEvent.click(screen.getByRole('button', { name: second }));

    await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(2));
    expect(api.patch.mock.calls[1][1]).toMatchObject({ version: 4, ...sent });
  });

  it('explains an item that cannot be loaded', async () => {
    api.get.mockImplementation((url: string) =>
      url === '/items/PROJ-1'
        ? Promise.reject({ response: { data: { message: 'Item not found: PROJ-1' } } })
        : Promise.resolve({ data: [] }),
    );
    renderAt('/items/PROJ-1');

    expect(await screen.findByText('Item not found: PROJ-1')).toBeTruthy();
  });
});
