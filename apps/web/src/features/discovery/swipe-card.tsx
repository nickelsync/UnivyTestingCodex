'use client';

import { useRef, useState, type ReactNode } from 'react';
import type { PeopleSwipe } from '@univy/shared';

const swipeDistance = 65;

export function SwipeCard({ children, disabled, onSwipe }: {
  children: ReactNode;
  disabled: boolean;
  onSwipe: (decision: PeopleSwipe['decision']) => void;
}) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const [offset, setOffset] = useState(0);

  return (
    <div
      className="touch-pan-y select-none overflow-clip py-1"
      data-swipe-card
      onPointerDown={(event) => {
        if (disabled || !event.isPrimary || event.button !== 0) return;
        start.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const point = start.current;
        if (!point || point.id !== event.pointerId) return;
        const dx = event.clientX - point.x;
        if (Math.abs(dx) > Math.abs(event.clientY - point.y)) setOffset(Math.max(-110, Math.min(110, dx)));
      }}
      onPointerUp={(event) => {
        const point = start.current;
        if (point?.id !== event.pointerId) return;
        start.current = null;
        setOffset(0);
        const dx = event.clientX - point.x;
        if (!disabled && Math.abs(dx) >= swipeDistance && Math.abs(dx) > Math.abs(event.clientY - point.y)) {
          onSwipe(dx > 0 ? 'like' : 'pass');
        }
      }}
      onLostPointerCapture={() => { start.current = null; setOffset(0); }}
    >
      <div
        style={{ '--swipe-offset': `${offset}px` } as React.CSSProperties}
        className="motion-safe:translate-x-(--swipe-offset) motion-safe:data-[rest=true]:transition-transform motion-safe:duration-200"
        data-rest={offset === 0}
        onDragStart={(event) => event.preventDefault()}
      >
        {children}
      </div>
    </div>
  );
}
