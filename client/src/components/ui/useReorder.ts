import { useState, type DragEvent } from 'react';

// Reorder only the visible slots. Filtered or archived items retain their original positions.
export function moveVisible(all: string[], visible: string[], from: string, to: string) {
  const start = visible.indexOf(from);
  const end = visible.indexOf(to);
  if (start < 0 || end < 0 || start === end) return;
  const next = visible.slice();
  next.splice(start, 1);
  next.splice(end, 0, from);
  const slots = new Set(visible);
  let index = 0;
  return all.map((id) => (slots.has(id) ? next[index++]! : id));
}

export function useReorder(all: string[], visible: string[], pending: boolean, save: (ids: string[]) => void) {
  const [source, setSource] = useState('');
  const [target, setTarget] = useState('');
  function clear() {
    setSource('');
    setTarget('');
  }
  function move(from: string, to?: string) {
    if (!to || pending) return;
    const ids = moveVisible(all, visible, from, to);
    if (ids) save(ids);
  }
  return {
    step: (id: string, offset: number) => move(id, visible[visible.indexOf(id) + offset]),
    handle: (id: string) => ({
      draggable: !pending,
      title: 'Drag to reorder',
      onDragStart: (event: DragEvent) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', id);
        setSource(id);
      },
      onDragEnd: clear,
    }),
    row: (id: string) => ({
      'data-drop': id === target && source !== id,
      onDragOver: (event: DragEvent) => {
        if (source) {
          event.preventDefault();
          setTarget(id);
        }
      },
      onDrop: (event: DragEvent) => {
        if (!source) return;
        event.preventDefault();
        move(source, id);
        clear();
      },
    }),
  };
}
