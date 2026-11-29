"use client";

import { useRef } from "react";
import { motion, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import { useReducedMotionSafe } from "@/lib/reduced-motion";

const COPIES = [1, 2, 3, 4, 5, 6, 7];

/** One copy of the word. The further back it is, the higher, smaller and fainter. */
function Echo({ depth, spread, text }: { depth: number; spread: MotionValue<number>; text: string }) {
  const transform = useTransform(
    spread,
    (s) =>
      `translate3d(${(depth * 0.05 * s).toFixed(3)}em, ${(-depth * 0.15 * s).toFixed(3)}em, 0) scale(${(1 - depth * 0.025 * s).toFixed(3)})`
  );
  const opacity = useTransform(spread, (s) => Math.min(1, s * 1.6) * (1 - depth / (COPIES.length + 1)));

  return (
    // the word is drawn by CSS, so it is not repeated in the page text
    <motion.span
      aria-hidden
      data-echo={text}
      style={{ transform, opacity }}
      className={`pointer-events-none absolute inset-0 origin-bottom text-transparent select-none before:content-[attr(data-echo)] [-webkit-text-stroke-width:0.018em] ${
        depth % 2 ? "[-webkit-text-stroke-color:var(--color-signal-red-bright)]" : "[-webkit-text-stroke-color:var(--color-web-blue-bright)]"
      }`}
    />
  );
}

/**
 * A one-word section heading that trails copies of itself while it scrolls into
 * view, then folds them back into a single word before it reaches reading height.
 * Scroll drives it both ways; it adds no scroll distance of its own. Under
 * reduced motion there is only the word.
 */
export function EchoHeading({ title }: { title: string }) {
  const reduce = useReducedMotionSafe();
  const ref = useRef<HTMLDivElement>(null);
  // 0 as the word enters from the bottom, 1 once it is a quarter down the screen
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 25%"] });
  const eased = useSpring(scrollYProgress, { stiffness: 220, damping: 34, restDelta: 0.001 });
  const spread = useTransform(eased, [0, 0.45, 0.92], [0.25, 1, 0]);

  return (
    <div
      ref={ref}
      className="relative w-fit font-display leading-[0.92] tracking-wide uppercase [font-size:clamp(2.75rem,8vw,6rem)]"
    >
      {!reduce &&
        // furthest first, so nearer copies paint over it
        [...COPIES].reverse().map((depth) => <Echo key={depth} depth={depth} spread={spread} text={title} />)}
      <h2 className="relative">
        <span className="accent-comic block">{title}</span>
      </h2>
    </div>
  );
}
