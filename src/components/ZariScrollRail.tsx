import React, { useEffect, useRef } from 'react';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/**
 * Global right-edge antique gold zari thread scroll indicator.
 * Tracks damped page scroll progress across every SENSEL view using
 * transforms and opacity only, and respects prefers-reduced-motion.
 */
export const ZariScrollRail: React.FC = () => {
  const railRef = useRef<HTMLDivElement | null>(null);
  const beadRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduced = mq.matches;
    let rafId = 0;
    let last = 0;
    let cur = -1;

    const getScrollState = () => {
      const scrollable = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const goal = scrollable > 40 ? clamp(window.scrollY / scrollable) : 0;
      return { scrollable, goal };
    };

    const apply = (progress: number, scrollable: number) => {
      const rail = railRef.current;
      const bead = beadRef.current;
      if (!rail || !bead) return;
      if (reduced || scrollable <= 40) {
        rail.style.opacity = '0';
        return;
      }
      rail.style.opacity = '1';
      const travel = Math.max(0, rail.clientHeight);
      const y = progress * travel;
      const rot = progress * 720;
      bead.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg)`;
    };

    const step = (now: number) => {
      rafId = 0;
      if (reduced) {
        apply(0, 0);
        return;
      }
      const { scrollable, goal } = getScrollState();
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;

      if (cur < 0) {
        cur = goal;
      } else {
        cur += (goal - cur) * (1 - Math.exp(-dt / 0.1));
      }

      if (Math.abs(goal - cur) < 0.0005) {
        cur = goal;
      }

      apply(cur, scrollable);

      if (Math.abs(goal - cur) >= 0.0005) {
        rafId = window.requestAnimationFrame(step);
      } else {
        last = 0;
      }
    };

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(step);
    };

    const onMqChange = () => {
      reduced = mq.matches;
      cur = -1;
      schedule();
    };

    // Observe body height changes (switching between views or opening panels)
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => schedule())
        : null;
    ro?.observe(document.body);

    mq.addEventListener?.('change', onMqChange);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();

    return () => {
      ro?.disconnect();
      mq.removeEventListener?.('change', onMqChange);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="zari-rail" ref={railRef} aria-hidden="true">
      <svg
        ref={beadRef}
        className="zari-rail-bead"
        viewBox="0 0 20 20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M10 1.5L18.5 10L10 18.5L1.5 10L10 1.5Z"
          fill="#17130d"
          stroke="#e3b23c"
          strokeWidth="1.5"
        />
        <path
          d="M10 5.5L14.5 10L10 14.5L5.5 10L10 5.5Z"
          fill="#e3b23c"
        />
      </svg>
    </div>
  );
};
