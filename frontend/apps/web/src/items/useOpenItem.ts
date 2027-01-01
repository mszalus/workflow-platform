import type { MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';

export function useOpenItem() {
  const navigate = useNavigate();
  return (key: string) => (event: MouseEvent) => {
    const onControl = (event.target as Element).closest('a, button, input, select, textarea, label');
    const modified = event.ctrlKey || event.metaKey || event.shiftKey;
    const selecting = Boolean(window.getSelection()?.toString());
    if (!onControl && !modified && !selecting) navigate(`/items/${key}`);
  };
}
