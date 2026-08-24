import React, { useEffect, useRef } from 'react';

const ITEM_H = 44;
const HEIGHT = 220;

/**
 * A single scroll-snap wheel column. Items are selected by scrolling; the
 * centered item is highlighted. `index` is controlled by the parent.
 */
function WheelColumn({ items, index, onIndexChange, width }) {
  const ref = useRef(null);
  const timer = useRef(null);

  // Position the initial selection once on mount.
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = index * ITEM_H;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleScroll = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const raw = Math.round(el.scrollTop / ITEM_H);
      const clamped = Math.max(0, Math.min(items.length - 1, raw));
      if (Math.abs(el.scrollTop - index * ITEM_H) < 2) return; // already settled
      if (clamped !== index) onIndexChange(clamped);
      el.scrollTo({ top: clamped * ITEM_H, behavior: 'smooth' });
    }, 120);
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="wheel-col" style={{ width }}>
      <div className="wheel-scroll" ref={ref} onScroll={handleScroll} style={{ height: HEIGHT }}>
        <div style={{ height: (HEIGHT - ITEM_H) / 2 }} aria-hidden />
        {items.map((it, i) => (
          <div
            key={i}
            className={'wheel-item' + (i === index ? ' active' : '')}
            style={{ height: ITEM_H, lineHeight: `${ITEM_H}px` }}
          >
            {it}
          </div>
        ))}
        <div style={{ height: (HEIGHT - ITEM_H) / 2 }} aria-hidden />
      </div>
    </div>
  );
}

const range = (n) => Array.from({ length: n }, (_, i) => i);

/**
 * Clock-style wheel time picker.
 * `value` is "HH:MM" (24h internally); rendering adapts to the time format:
 * in 12h mode we show a 1-12 hour wheel plus an AM/PM wheel.
 */
export default function TimeWheel({ value, onChange, timeFormat }) {
  const [h, m] = value.split(':').map(Number);
  const use24 = timeFormat === '24h';
  const pm = h >= 12;

  const hourItems = use24
    ? range(24).map((i) => String(i).padStart(2, '0'))
    : range(12).map((i) => String(i + 1));
  const minuteItems = range(60).map((i) => String(i).padStart(2, '0'));
  // 12h wheel displays 1..12; convert the 24h hour into a 0-based wheel index.
  const hIndex = use24 ? h : ((h % 12 || 12) - 1);

  const set = (nh, nm) => onChange(`${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`);

  return (
    <div className="timewheel">
      <WheelColumn
        items={hourItems}
        index={hIndex}
        width={72}
        onIndexChange={(i) => set(use24 ? i : ((i + 1) % 12) + (pm ? 12 : 0), m)}
      />
      <WheelColumn
        items={minuteItems}
        index={m}
        width={72}
        onIndexChange={(i) => set(h, i)}
      />
      {!use24 && (
        <WheelColumn
          items={['AM', 'PM']}
          index={pm ? 1 : 0}
          width={64}
          onIndexChange={(i) => set((h % 12) + i * 12, m)}
        />
      )}
    </div>
  );
}
