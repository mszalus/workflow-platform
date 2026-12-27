import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../theme';
import ItemDiagram from './ItemDiagram';

const viewer = vi.hoisted(() => ({
  importXML: vi.fn(),
  destroy: vi.fn(),
  zoom: vi.fn(),
  addMarker: vi.fn(),
  viewbox: vi.fn(() => ({ inner: { x: 0, y: 0, width: 800, height: 120 } })),
  resized: vi.fn(),
  elements: new Set<string>(),
}));

vi.mock('../shared-ui', () => ({ apiClient: {} }));
vi.mock('../items/api', () => ({ getWorkflowXml: () => Promise.resolve('<xml/>') }));
vi.mock('bpmn-js/lib/NavigatedViewer', () => ({
  default: function NavigatedViewer() {
    return {
      importXML: viewer.importXML,
      destroy: viewer.destroy,
      get: (service: string) =>
        service === 'canvas'
          ? { zoom: viewer.zoom, addMarker: viewer.addMarker, viewbox: viewer.viewbox, resized: viewer.resized }
          : { get: (id: string) => (viewer.elements.has(id) ? { x: 400, y: 20, width: 100, height: 80 } : undefined) },
    };
  },
}));

function renderDiagram(statusId: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider>
        <ItemDiagram versionId="flow:1:1" statusId={statusId} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('ItemDiagram', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    viewer.elements = new Set(['open']);
    viewer.importXML.mockResolvedValue({});
  });

  it('highlights the current status', async () => {
    renderDiagram('open');

    await waitFor(() => expect(viewer.addMarker).toHaveBeenCalledWith('open', 'wfp-current-status'));
  });

  it('fits the whole workflow on a wide screen', async () => {
    renderDiagram('open');

    await waitFor(() => expect(viewer.zoom).toHaveBeenCalledWith('fit-viewport'));
  });

  describe('on a phone', () => {
    const browserMatchMedia = window.matchMedia;

    beforeEach(() => {
      window.matchMedia = (query) => ({ ...browserMatchMedia(query), matches: query.includes('max-width') });
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    });
    afterEach(() => {
      window.matchMedia = browserMatchMedia;
      vi.restoreAllMocks();
    });

    it('opens at full size, scrolled to the current status', async () => {
      renderDiagram('open');

      const centreOfStatus = 450;
      const margin = 16;
      await waitFor(() =>
        expect(screen.getByLabelText('Workflow diagram').scrollLeft).toBe(centreOfStatus + margin - 300 / 2),
      );
      expect(viewer.zoom).not.toHaveBeenCalled();
    });
  });

  it('highlights nothing when the status is not on the diagram', async () => {
    renderDiagram('END');

    await waitFor(() => expect(viewer.zoom).toHaveBeenCalled());
    expect(viewer.addMarker).not.toHaveBeenCalled();
  });

  it('says so when the workflow has no layout', async () => {
    viewer.importXML.mockRejectedValue(new Error('no diagram to display'));

    renderDiagram('open');

    expect(await screen.findByText('This workflow has no diagram to show.')).toBeTruthy();
  });
});
