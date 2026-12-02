import React, { useEffect, useRef, useState } from 'react';
import { clampPanelPosition, type PanelPosition } from '../utils/floatingPanel';

/** El contenido y sus botones siguen funcionando; solo el encabezado inicia el arrastre. */
export function DraggableStatusPanel({ children }: { children: React.ReactNode }) {
  const panelRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{ pointerId: number; offsetX: number; offsetY: number; handle: Element } | null>(null);
  const [position, setPosition] = useState<PanelPosition | null>(null);
  const [dragging, setDragging] = useState(false);

  const constrain = (point: PanelPosition) => {
    const rect = panelRef.current?.getBoundingClientRect();
    return rect ? clampPanelPosition(point, rect.width, rect.height, window.innerWidth, window.innerHeight) : point;
  };

  useEffect(() => {
    const fix = () => setPosition(old => {
      if (!old) return old;
      const next = constrain(old);
      return next.x === old.x && next.y === old.y ? old : next;
    });
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fix) : undefined;
    if (panelRef.current) observer?.observe(panelRef.current);
    window.addEventListener('resize', fix);
    return () => { observer?.disconnect(); window.removeEventListener('resize', fix); };
  }, []);

  const isHandle = (target: EventTarget | null) => target instanceof Element && Boolean(target.closest('[data-drag-handle]'));
  const onPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (!isHandle(event.target) || !event.isPrimary || event.button !== 0) return;
    const handle = (event.target as Element).closest('[data-drag-handle]')!;
    const rect = event.currentTarget.getBoundingClientRect();
    dragRef.current = { pointerId: event.pointerId, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top, handle };
    handle.setPointerCapture(event.pointerId);
    setDragging(true);
    setPosition(constrain({ x: rect.left, y: rect.top }));
  };
  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setPosition(constrain({ x: event.clientX - drag.offsetX, y: event.clientY - drag.offsetY }));
  };
  const onPointerEnd = (event: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (drag.handle.hasPointerCapture(event.pointerId)) drag.handle.releasePointerCapture(event.pointerId);
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (!isHandle(event.target)) return;
    if (event.key === 'Home') { event.preventDefault(); setPosition(null); return; }
    const delta: Record<string, PanelPosition> = {
      ArrowLeft: { x: -16, y: 0 }, ArrowRight: { x: 16, y: 0 }, ArrowUp: { x: 0, y: -16 }, ArrowDown: { x: 0, y: 16 },
    };
    if (!(event.key in delta)) return;
    event.preventDefault();
    const rect = panelRef.current?.getBoundingClientRect();
    if (rect) setPosition(constrain({ x: rect.left + delta[event.key].x, y: rect.top + delta[event.key].y }));
  };

  return <aside
    ref={panelRef}
    aria-label="Estado atmosférico"
    className={`fixed bottom-4 left-4 z-40 w-[calc(100%-2rem)] max-w-sm max-h-[70vh] overflow-y-auto rounded-2xl shadow-2xl border border-slate-500/50 ${dragging ? 'select-none cursor-grabbing' : ''}`}
    style={position ? { left: position.x, top: position.y, bottom: 'auto' } : undefined}
    onPointerDown={onPointerDown}
    onPointerMove={onPointerMove}
    onPointerUp={onPointerEnd}
    onPointerCancel={onPointerEnd}
    onLostPointerCapture={() => { dragRef.current = null; setDragging(false); }}
    onDoubleClick={event => { if (isHandle(event.target)) setPosition(null); }}
    onKeyDown={onKeyDown}
  >{children}</aside>;
}
