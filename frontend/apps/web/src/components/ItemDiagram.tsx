import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Text } from '@mantine/core';
import NavigatedViewer from 'bpmn-js/lib/NavigatedViewer';
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import { getWorkflowXml } from '../items/api';
import './ItemDiagram.css';
import { useIsPhone } from './useIsPhone';

const CURRENT_STATUS_MARKER = 'wfp-current-status';
const DIAGRAM_MARGIN = 16;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Canvas {
  zoom: (level: string) => void;
  addMarker: (id: string, marker: string) => void;
  resized: () => void;
  viewbox: (box?: Box) => { inner: Box };
}

// bpmn-js pans with the mouse only, so on a phone the full-size diagram sits in a box that scrolls by touch.
function showFullSizeCentredOn(status: Box, canvas: Canvas, scroller: HTMLElement, diagram: HTMLElement) {
  const { inner } = canvas.viewbox();
  const left = inner.x - DIAGRAM_MARGIN;
  const top = inner.y - DIAGRAM_MARGIN;
  const width = Math.max(inner.width + 2 * DIAGRAM_MARGIN, scroller.clientWidth);
  const height = Math.max(inner.height + 2 * DIAGRAM_MARGIN, scroller.clientHeight);

  diagram.style.width = `${width}px`;
  diagram.style.height = `${height}px`;
  canvas.resized();
  canvas.viewbox({ x: left, y: top, width, height });
  scroller.scrollLeft = status.x + status.width / 2 - left - scroller.clientWidth / 2;
  scroller.scrollTop = status.y + status.height / 2 - top - scroller.clientHeight / 2;
}

export default function ItemDiagram({ versionId, statusId }: { versionId: string; statusId: string }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const diagramRef = useRef<HTMLDivElement>(null);
  const isPhone = useIsPhone();
  const [hasNoLayout, setHasNoLayout] = useState(false);
  const { data: xml } = useQuery({
    queryKey: ['workflowXml', versionId],
    queryFn: () => getWorkflowXml(versionId),
  });

  useEffect(() => {
    const scroller = scrollerRef.current;
    const diagram = diagramRef.current;
    if (!xml || !scroller || !diagram) return;
    let stillDisplayed = true;
    const viewer = new NavigatedViewer({ container: diagram });
    viewer
      .importXML(xml)
      .then(() => {
        if (!stillDisplayed) return;
        const canvas = viewer.get<Canvas>('canvas');
        const status = viewer.get<{ get: (id: string) => Box | undefined }>('elementRegistry').get(statusId);
        if (status && isPhone) {
          showFullSizeCentredOn(status, canvas, scroller, diagram);
        } else {
          canvas.zoom('fit-viewport');
        }
        if (status) canvas.addMarker(statusId, CURRENT_STATUS_MARKER);
      })
      .catch(() => {
        if (stillDisplayed) setHasNoLayout(true);
      });
    return () => {
      stillDisplayed = false;
      viewer.destroy();
      diagram.removeAttribute('style');
    };
  }, [xml, statusId, isPhone]);

  return (
    <>
      {hasNoLayout && <Text size="sm">This workflow has no diagram to show.</Text>}
      <div className="wfp-diagram" style={{ display: hasNoLayout ? 'none' : undefined }}>
        <div ref={scrollerRef} className="wfp-diagram-scroller" aria-label="Workflow diagram">
          <div ref={diagramRef} className="wfp-diagram-canvas" />
        </div>
      </div>
    </>
  );
}
