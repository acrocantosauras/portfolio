"use client";

import { useEffect, useId, useRef } from "react";
import { useReducedMotionSafe } from "@/lib/reduced-motion";

// The artwork is drawn in the photo's own pixel space (600 x 692), and sliced
// the same way as the <img> underneath (cover, anchored top), so the mask sits
// on the face at every size.
const W = 600;
const H = 692;

const HEAD =
  "M302 188C369 188 410 236 406 304C405 346 401 384 386 411C365 447 336 469 304 471C271 469 240 447 220 411C205 384 197 346 196 304C193 236 235 188 302 188Z";
const BODY =
  "M240 420V500C214 502 186 510 168 525C112 546 70 570 59 604L38 692H560L541 604C527 570 484 546 433 525C412 510 388 500 362 500V420Z";
const SIDES =
  "M59 604L38 692H190C178 640 168 575 168 525C112 546 70 570 59 604ZM541 604L560 692H414C426 640 434 575 433 525C484 546 527 570 541 604Z";
const LENSES = [
  "M214 296C246 298 280 312 292 342C272 362 232 358 218 336C210 322 210 308 214 296Z",
  "M390 296C358 298 324 312 312 342C332 362 372 358 386 336C394 322 394 308 390 296Z",
];

/** Spokes from a centre, joined by rings that sag toward it. */
function webPath(cx: number, cy: number, spokes: number, rings: number[]) {
  const at = (i: number, r: number) => {
    const a = (i / spokes) * Math.PI * 2 + 0.13;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const;
  };
  const f = (n: number) => n.toFixed(1);
  let d = "";
  const far = rings[rings.length - 1] * 1.25;
  for (let i = 0; i < spokes; i++) {
    const [x, y] = at(i, far);
    d += `M${cx} ${cy}L${f(x)} ${f(y)}`;
  }
  for (const r of rings) {
    for (let i = 0; i < spokes; i++) {
      const [x0, y0] = at(i, r);
      const [x1, y1] = at(i + 1, r);
      const [mx, my] = at(i + 0.5, r * 0.82);
      d += `M${f(x0)} ${f(y0)}Q${f(mx)} ${f(my)} ${f(x1)} ${f(y1)}`;
    }
  }
  return d;
}

const HEAD_WEB = webPath(303, 318, 14, [24, 52, 84, 120, 160]);
const BODY_WEB = webPath(303, 560, 16, [34, 74, 122, 178, 244, 318]);
const NIGHT_WEB = webPath(600, 0, 18, [90, 180, 280, 390, 510, 640, 780]);

/** One drop of the liquid: how big it is and how lazily it follows. */
const DROPS = [
  { r: 92, ease: 0.3 },
  { r: 70, ease: 0.19 },
  { r: 52, ease: 0.13 },
  { r: 36, ease: 0.09 },
  { r: 23, ease: 0.065 },
];
const COVER = 900; // radius that hides the whole photo

/**
 * A liquid window that follows the pointer over the portrait and shows the mask
 * underneath: the suit, drawn for this page, lined up with the face. Drag a
 * finger across it on a touch screen. `full` opens it all the way, for the
 * button, so nothing depends on having a mouse.
 *
 * It only animates while something is still moving. Under reduced motion there
 * is no trailing liquid: one round window sits exactly at the pointer.
 */
export function LiquidReveal({ full }: { full: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const reduce = useReducedMotionSafe();
  const svgRef = useRef<SVGSVGElement>(null);
  const dropRefs = useRef<(SVGCircleElement | null)[]>([]);
  const fullRef = useRef(full);
  const wake = useRef<() => void>(() => {});

  useEffect(() => {
    fullRef.current = full;
    wake.current();
  }, [full]);

  useEffect(() => {
    const svg = svgRef.current;
    const host = svg?.parentElement;
    if (!svg || !host) return;

    const target = { x: W / 2, y: 320, on: false };
    const drops = DROPS.map(() => ({ x: W / 2, y: 320, r: 0 }));
    let raf = 0;
    let linger = 0;

    const frame = (now: number) => {
      raf = 0;
      let moving = false;
      drops.forEach((d, i) => {
        const open = fullRef.current;
        const tx = open ? W / 2 : target.x;
        const ty = open ? H / 2 : target.y;
        // under reduced motion there is only the one drop, and it does not trail
        const want = open ? (i === 0 ? COVER : 0) : target.on && (!reduce || i === 0) ? DROPS[i].r : 0;
        const k = reduce ? 1 : DROPS[i].ease;
        d.x += (tx - d.x) * k;
        d.y += (ty - d.y) * k;
        d.r += (want - d.r) * (reduce ? 1 : open ? 0.09 : 0.16);
        if (Math.abs(tx - d.x) + Math.abs(ty - d.y) + Math.abs(want - d.r) > 0.6) moving = true;
        // a slow breathing wobble keeps the edge alive while it is open
        const wobble = reduce || open || d.r < 2 ? 0 : Math.sin(now / 260 + i * 1.9) * 4;
        const el = dropRefs.current[i];
        el?.setAttribute("cx", d.x.toFixed(1));
        el?.setAttribute("cy", d.y.toFixed(1));
        el?.setAttribute("r", Math.max(0, d.r + wobble).toFixed(1));
      });
      if (moving || (target.on && !reduce && !fullRef.current)) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    wake.current = kick;

    // screen point -> photo point, through any rotation on the frame
    const aim = (e: PointerEvent) => {
      const m = svg.getScreenCTM();
      if (!m) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      if (!target.on) {
        // start where the pointer arrived instead of flying in from the middle
        drops.forEach((d) => {
          if (d.r < 2) {
            d.x = p.x;
            d.y = p.y;
          }
        });
      }
      target.x = p.x;
      target.y = p.y;
      target.on = true;
      window.clearTimeout(linger);
      kick();
    };
    const close = () => {
      target.on = false;
      kick();
    };
    const up = (e: PointerEvent) => {
      // after a touch, leave it open for a moment so it can be seen
      if (e.pointerType !== "mouse") linger = window.setTimeout(close, 1400);
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType === "mouse") close();
    };

    host.addEventListener("pointermove", aim);
    host.addEventListener("pointerdown", aim);
    host.addEventListener("pointerup", up);
    host.addEventListener("pointercancel", up);
    host.addEventListener("pointerleave", leave);
    kick();

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(linger);
      host.removeEventListener("pointermove", aim);
      host.removeEventListener("pointerdown", aim);
      host.removeEventListener("pointerup", up);
      host.removeEventListener("pointercancel", up);
      host.removeEventListener("pointerleave", leave);
    };
  }, [reduce]);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMin slice"
      className="pointer-events-none absolute inset-0 z-[1] h-full w-full"
      aria-hidden
    >
      <defs>
        <filter id={`goo-${id}`} filterUnits="userSpaceOnUse" x="-100" y="-100" width={W + 200} height={H + 200}>
          <feGaussianBlur in="SourceGraphic" stdDeviation="14" />
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -10" />
        </filter>
        <mask id={`window-${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}>
          <g filter={`url(#goo-${id})`}>
            {DROPS.map((d, i) => (
              <circle
                key={d.r}
                ref={(el) => {
                  dropRefs.current[i] = el;
                }}
                r="0"
                fill="#fff"
              />
            ))}
          </g>
        </mask>
        <clipPath id={`head-${id}`}>
          <path d={HEAD} />
        </clipPath>
        <clipPath id={`body-${id}`}>
          <path d={BODY} />
        </clipPath>
      </defs>

      <g mask={`url(#window-${id})`}>
        {/* behind him it turns to night */}
        <rect width={W} height={H} fill="#0b1222" />
        <path d={NIGHT_WEB} fill="none" stroke="#6b9bff" strokeOpacity="0.28" strokeWidth="1.4" />

        {/* shoulders */}
        <path d={BODY} fill="#dc3128" stroke="#05060b" strokeWidth="5" />
        <g clipPath={`url(#body-${id})`}>
          <path d={SIDES} fill="#1d5fd1" />
          <path d={BODY_WEB} fill="none" stroke="#05060b" strokeWidth="2.4" strokeOpacity="0.8" />
        </g>

        {/* the mask */}
        <path d={HEAD} fill="#dc3128" />
        <g clipPath={`url(#head-${id})`}>
          <path d={HEAD_WEB} fill="none" stroke="#05060b" strokeWidth="2.4" strokeOpacity="0.85" />
          {/* light from one side, so it reads as a head and not a sticker */}
          <ellipse cx="258" cy="262" rx="74" ry="92" fill="#fff" opacity="0.08" />
          <path d="M406 200C372 300 392 400 300 480H420Z" fill="#05060b" opacity="0.28" />
        </g>
        <path d={HEAD} fill="none" stroke="#05060b" strokeWidth="5" />
        {LENSES.map((d) => (
          <path key={d} d={d} fill="#f6f1e6" stroke="#05060b" strokeWidth="9" strokeLinejoin="round" />
        ))}
      </g>
    </svg>
  );
}
