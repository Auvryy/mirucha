"use client";

import Lenis from "lenis";
import { useEffect, useRef, useState } from "react";
import { SECTION_COUNT, Stage } from "./Stage";

const NAME = "Zeezty";
const MIN_LOAD = 1.5; // seconds: long enough to read the cup filling

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const DETAILS = [
  ["Drinks", "Chiffon Cake Frost, Cream Frost"],
  ["Topping", "Chiffon cake crumbs"],
  ["Served", "Cold, blended with ice"],
];

const MENU = [
  { name: "Chiffon Cake Frost", note: "Cream frost under a heap of chiffon cake crumbs.", token: "--pink" },
  { name: "Cream Frost", note: "Cream blended with ice.", token: "--cyan" },
];

function Loader({ fillRef, pctRef, out }: { fillRef: React.Ref<SVGGElement>; pctRef: React.Ref<HTMLSpanElement>; out: boolean }) {
  // a clear cup with a heaped top, drawn in one line
  const body = "M13 38 H59 L53 124 Q53 127 50 127 H22 Q19 127 19 124 Z";
  const mound = "M11 38 Q14 14 36 12 Q58 14 61 38";
  return (
    <div aria-hidden data-out={out || undefined} className="loader fixed inset-0 z-50 grid place-items-center bg-cyan">
      <div className="flex flex-col items-center gap-7">
        <svg className="loader-cup" width="72" height="132" viewBox="0 0 72 132" fill="none">
          <defs>
            <clipPath id="cup-clip">
              <path d={body} />
            </clipPath>
          </defs>
          <g clipPath="url(#cup-clip)">
            <g ref={fillRef} style={{ transform: "translateY(127px)" }}>
              <path
                className="[animation:wave_1.6s_linear_infinite] [transform-box:fill-box]"
                d="M0 6 Q18 0 36 6 T72 6 T108 6 T144 6 V140 H0 Z"
                fill="var(--white)"
              />
              {[24, 38, 48, 32].map((x, i) => (
                <circle
                  key={i}
                  cx={x}
                  cy={122}
                  r={1.6 + (i % 2)}
                  fill="var(--cyan)"
                  style={{ animation: `bubble ${1.6 + i * 0.35}s ${i * 0.4}s ease-in infinite` }}
                />
              ))}
            </g>
          </g>
          <path d={body} stroke="var(--white)" strokeWidth="3" strokeLinejoin="round" />
          <path d={mound} stroke="var(--white)" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <span ref={pctRef} className="num font-mono text-sm text-white">
          0
        </span>
      </div>
    </div>
  );
}

export default function Experience() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fillRef = useRef<SVGGElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [loaderOut, setLoaderOut] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    history.scrollRestoration = "manual";
    window.scrollTo(0, 0);

    const lenis = new Lenis({ autoRaf: true, lerp: reducedMotion ? 1 : 0.08, anchors: true });
    lenis.stop(); // no scrolling until the cup has landed

    let stage: Stage | null = null;
    let disposed = false;
    const timers: number[] = [];

    const land = () => {
      heroRef.current?.setAttribute("data-in", "");
      headerRef.current?.setAttribute("data-in", "");
      lenis.start();
    };

    // ---- loading: the cup fills up as the real work finishes ----
    let target = 0.08;
    let shown = 0;
    const t0 = performance.now();
    let lastTick = t0;
    let loadRaf = 0;
    let finishing = false;
    const finish = () => {
      if (finishing) return;
      finishing = true;
      setLoaderOut(true);
      timers.push(window.setTimeout(() => (stage ? stage.drop() : land()), reducedMotion ? 0 : 380));
    };
    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTick) / 1000);
      lastTick = now;
      const cap = reducedMotion ? 1 : Math.min(1, (now - t0) / 1000 / MIN_LOAD);
      // steady fill toward what has really loaded, by the clock
      const goal = Math.min(target, cap);
      shown = Math.min(goal, shown + dt * (goal >= 1 ? 1.6 : 0.9));
      if (fillRef.current) fillRef.current.style.transform = `translateY(${127 - shown * 95}px)`;
      if (pctRef.current) pctRef.current.textContent = String(Math.round(shown * 100));
      if (shown >= 1) finish();
      else loadRaf = requestAnimationFrame(tick);
    };
    loadRaf = requestAnimationFrame(tick);

    const display = css("--font-bricolage");
    const mono = css("--font-plex-mono");
    Promise.all([document.fonts.load(`800 100px ${display}`), document.fonts.load(`500 30px ${mono}`)])
      .catch(() => undefined)
      .then(async () => {
        if (disposed) return;
        target = 0.4;
        try {
          stage = new Stage(canvas, {
            reducedMotion,
            name: NAME.toLowerCase(),
            fonts: { display, mono },
            colors: { white: css("--white"), frost: css("--frost"), pink: css("--pink"), cyan: css("--cyan"), deep: css("--deep") },
            onImpact: land,
          });
          target = 0.7;
          await stage.prepare();
          if (disposed) return;
          stage.start();
          update();
        } catch {
          canvas.style.display = "none"; // no WebGL: the page still reads fine
          stage = null;
        }
        target = 1;
      });

    // ---- scroll ----
    const update = () => {
      const s = lenis.scroll / window.innerHeight;
      stage?.setScroll(s);
      stage?.setRunning(s < SECTION_COUNT + 0.6);
    };
    lenis.on("scroll", update);
    window.addEventListener("resize", update);

    const onPointer = (e: PointerEvent) => {
      stage?.setPointer((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
    };
    window.addEventListener("pointermove", onPointer);

    // sections reveal as they come in
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) e.target.setAttribute("data-in", "");
      },
      { threshold: 0.3 },
    );
    document.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));

    return () => {
      disposed = true;
      cancelAnimationFrame(loadRaf);
      timers.forEach(clearTimeout);
      io.disconnect();
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("resize", update);
      lenis.destroy();
      stage?.dispose();
    };
  }, []);

  const h2 = "mt-3 overflow-hidden font-display text-5xl font-extrabold leading-[0.95] tracking-[-0.04em] sm:text-7xl";

  return (
    <>
      {/* stays in the page once faded: removing it mid-fall forces a heavy redraw */}
      <Loader fillRef={fillRef} pctRef={pctRef} out={loaderOut} />

      <canvas ref={canvasRef} aria-hidden className="fixed inset-0 h-lvh w-screen" />

      <header ref={headerRef} className="fixed inset-x-0 top-0 z-30">
        <div className="fade mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
          <a href="#top" className="flex items-center gap-2 font-display text-lg font-extrabold tracking-tight">
            <span aria-hidden className="size-5 rounded-full bg-[radial-gradient(circle,var(--deep)_0_35%,var(--cyan)_36%_62%,var(--pink)_63%)]" />
            {NAME}
          </a>
          <span className="font-mono text-xs text-ink-2">Cream frost drinks</span>
        </div>
      </header>

      <main className="relative z-10">
        {/* hero: the cup sits in the ice below the name */}
        <section id="top" ref={heroRef} className="flex h-svh flex-col px-5 pt-20 sm:px-8 sm:pt-16">
          <div className="mx-auto w-full max-w-7xl">
            <h1
              aria-label={NAME}
              className="flex overflow-hidden font-display text-[clamp(5.5rem,24vw,21rem)] font-extrabold leading-[0.86] tracking-[-0.055em] text-ink"
            >
              {NAME.split("").map((ch, i) => (
                <span key={i} aria-hidden className="rise" style={{ ["--d" as string]: `${120 + i * 55}ms` }}>
                  {ch}
                </span>
              ))}
            </h1>
            <div className="mt-5 flex items-start justify-between gap-6">
              <p className="fade max-w-[26ch] text-lg leading-snug sm:text-xl" style={{ ["--d" as string]: "520ms" }}>
                Chiffon Cake Frost and Cream Frost, served cold.
              </p>
              <p className="fade font-mono text-xs text-ink-2 max-sm:hidden" style={{ ["--d" as string]: "700ms" }}>
                Scroll
              </p>
            </div>
          </div>
        </section>

        {/* the cup floats to the right */}
        <section data-reveal className="flex h-svh items-center px-5 sm:px-8 max-md:items-start max-md:pt-24">
          <div className="mx-auto w-full max-w-7xl">
            <div className="max-w-md rounded-3xl bg-white/80 p-6 backdrop-blur-md sm:p-8">
              <p className="fade font-mono text-xs text-ink-2">The drink</p>
              <h2 className={h2}>
                <span className="rise" style={{ ["--d" as string]: "80ms" }}>
                  Served cold.
                </span>
              </h2>
              <dl className="mt-8 border-t border-ink/15">
                {DETAILS.map(([k, v], i) => (
                  <div
                    key={k}
                    className="fade flex justify-between gap-6 border-b border-ink/15 py-3"
                    style={{ ["--d" as string]: `${200 + i * 90}ms` }}
                  >
                    <dt className="text-ink-2">{k}</dt>
                    <dd className="text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* the cup crosses to the left; the menu sits right */}
        <section data-reveal className="flex h-svh items-center px-5 sm:px-8 max-md:items-start max-md:pt-24">
          <div className="mx-auto flex w-full max-w-7xl justify-end">
            <div className="w-full max-w-md rounded-3xl bg-white/80 p-6 backdrop-blur-md sm:p-8">
              <p className="fade font-mono text-xs text-ink-2">The menu</p>
              <h2 className={h2}>
                <span className="rise" style={{ ["--d" as string]: "80ms" }}>
                  Two frosts.
                </span>
              </h2>
              <ul className="mt-8 space-y-3">
                {MENU.map((m, i) => (
                  <li
                    key={m.name}
                    className="fade flex items-start gap-4 rounded-2xl bg-frost p-4"
                    style={{ ["--d" as string]: `${200 + i * 110}ms` }}
                  >
                    <span aria-hidden className="mt-1 size-4 shrink-0 rounded-full" style={{ background: `var(${m.token})` }} />
                    <span>
                      <span className="block font-medium">{m.name}</span>
                      <span className="mt-0.5 block text-sm text-ink-2">{m.note}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* the cup comes back to the middle */}
        <section data-reveal className="flex h-svh flex-col items-center px-5 pt-24 text-center sm:px-8 sm:pt-28">
          <h2 className="overflow-hidden rounded-full bg-white/80 px-6 py-2 font-display text-5xl font-extrabold leading-[1.05] tracking-[-0.04em] backdrop-blur-md sm:px-8 sm:text-7xl">
            <span className="rise" style={{ ["--d" as string]: "60ms" }}>
              Order one cold.
            </span>
          </h2>
        </section>

        <footer className="relative bg-deep px-5 py-8 text-sm text-white/75 sm:px-8">
          <div className="mx-auto flex w-full max-w-7xl justify-between gap-4">
            <span>© 2026 {NAME}</span>
            <a href="#top" className="hover:text-white">
              Back to top
            </a>
          </div>
        </footer>
      </main>
    </>
  );
}
