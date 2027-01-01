import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useOpenItem } from './useOpenItem';

function Row() {
  const openItem = useOpenItem();
  return (
    <div onClick={openItem('PROJ-1')}>
      Fix login <button>Watch</button>
    </div>
  );
}

function renderRow() {
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<Row />} />
        <Route path="/items/PROJ-1" element={<p>Item page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => vi.restoreAllMocks());

describe('useOpenItem', () => {
  it('leaves a click on a control inside the row to that control', () => {
    renderRow();

    fireEvent.click(screen.getByRole('button', { name: 'Watch' }));

    expect(screen.queryByText('Item page')).toBeNull();
  });

  it.each(['ctrlKey', 'metaKey', 'shiftKey'])('ignores a click with %s held', (modifier) => {
    renderRow();

    fireEvent.click(screen.getByText('Fix login'), { [modifier]: true });

    expect(screen.queryByText('Item page')).toBeNull();
  });

  it('ignores the click that ends a text selection', () => {
    vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => 'Fix' } as Selection);
    renderRow();

    fireEvent.click(screen.getByText('Fix login'));

    expect(screen.queryByText('Item page')).toBeNull();
  });
});
