"use client";

import { useRef } from "react";

/**
 * Pointer-tracked 3D tilt. The rotation is intentionally small so text stays
 * crisp; the card lifts toward the cursor and a soft sheen follows it.
 */
export default function TiltCard({
  children,
  className = "",
  maxTilt = 4,
  lift = 3,
  ...props
}: {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  lift?: number;
} & React.HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef<number | null>(null);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (e.pointerType !== "mouse") return;

    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty("--rx", `${(0.5 - py) * maxTilt * 2}deg`);
      el.style.setProperty("--ry", `${(px - 0.5) * maxTilt * 2}deg`);
      el.style.setProperty("--ty", `-${lift}px`);
      el.style.setProperty("--mx", `${px * 100}%`);
      el.style.setProperty("--my", `${py * 100}%`);
    });
  };

  const reset = () => {
    const el = ref.current;
    if (!el) return;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--ty", "0px");
  };

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={reset}
      className={`tilt-3d tilt-sheen ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
