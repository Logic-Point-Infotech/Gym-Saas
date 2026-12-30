// src/components/CountUpNumber.js
// Smooth animated number counter with cubic ease-out
import React, { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';

export default function CountUpNumber({
  value = 0,
  duration = 700,
  decimals = 0,
  prefix = '',
  suffix = '',
  useLocale = true,
  style,
}) {
  const target = Number(value);
  const safeTarget = Number.isFinite(target) ? target : 0;
  const prevValue = useRef(0);
  const [display, setDisplay] = useState(safeTarget);

  useEffect(() => {
    const start = prevValue.current;
    const end = safeTarget;
    if (start === end) {
      setDisplay(end);
      return;
    }

    const startTime = Date.now();
    let rafId;

    const tick = () => {
      const elapsed = Date.now() - startTime;
      const t = Math.min(elapsed / duration, 1);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const current = start + (end - start) * eased;
      setDisplay(current);

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevValue.current = end;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [safeTarget, duration]);

  const rounded = decimals > 0 ? display.toFixed(decimals) : Math.round(display);
  const formatted =
    useLocale && decimals === 0 ? Number(rounded).toLocaleString() : String(rounded);

  return (
    <Text style={style}>
      {prefix}
      {formatted}
      {suffix}
    </Text>
  );
}
