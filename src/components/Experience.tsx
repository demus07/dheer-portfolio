"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { film, filmFrames, landingCards, projects, site, work } from "@/content/site";
import { Creed } from "./Creed";
import { About } from "./About";
import { Footer } from "./Footer";
import { Journey } from "./Journey";
import { Landing } from "./Landing";
import { Loader } from "./Loader";
import { ProcessVideo } from "./ProcessVideo";
import { onFrame } from "@/lib/ticker";

const cardImages = landingCards.map((card) => card.src);
// The projects: one tall render for each, cropped from the middle of the picture.
const panels = (
  [
    ["maatik", "vessel"],
    ["light-of-bharat", "dining"],
    ["shararat", "booths"],
  ] as const
).map(([slug, name]) => ({ ...work[slug][name], slug, title: projects.find((p) => p.slug === slug)!.title }));
// How far each panel starts below the others, in screens. The middle one leads, as on Santal.
const lag = [0.45, 0.15, 0.32];

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (n: number) => n * n * (3 - 2 * n);
const span = (n: number, from: number, to: number) => clamp((n - from) / (to - from));
const frameSrc = (i: number) => `/film/${String(i).padStart(3, "0")}.webp`;

// Where the visitor was on the home page, kept across a visit to a project. The browser's back
// button brings them back to that very place; a link to /#work brings them to the projects.
let homeY: number | null = null;
let back = false;
if (typeof window !== "undefined") window.addEventListener("popstate", () => (back = true));

/**
 * Renders the portfolio home page and its scroll-led visual narrative.
 *
 * The landing's cards close onto one and tip into a line, which hands the visitor into the creed,
 * the Shararat walkthrough, the selected work, the process and the journey.
 */
export function Experience() {
  const reel = useRef<HTMLElement>(null);
  const frameBox = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worksRef = useRef<HTMLElement>(null);
  const panelRefs = useRef<HTMLAnchorElement[]>([]);

  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [caption, setCaption] = useState(-1);

  useEffect(() => {
    const reelEl = reel.current!;
    const canvas = canvasRef.current!;
    const context = canvas.getContext("2d");
    const boxEl = frameBox.current!;
    const worksEl = worksRef.current!;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const previous = history.scrollRestoration;
    history.scrollRestoration = "manual";

    let vw = 0;
    let vh = 0;
    let reelTop = 0;
    let reelH = 0;
    let worksTop = 0;
    let worksH = 0;
    let worksHold = 0;
    let filmT = 0;
    let drawn = -1;
    let shownCaption = -2;
    // The walkthrough loads in order, a few frames at a time, once it is close.
    const frames: HTMLImageElement[] = [];
    let next = 0;
    const loadOne = () => {
      if (next >= filmFrames.count) return;
      const img = new window.Image();
      frames[next] = img;
      img.src = frameSrc(next++);
      img.decode().catch(() => {}).finally(loadOne);
    };
    const loadFilm = () => {
      if (next > 0) return;
      for (let i = 0; i < 6; i++) loadOne();
    };
    const ready = (i: number) => frames[i]?.complete && frames[i].naturalWidth > 0;

    const cover = (img: HTMLImageElement) => {
      const scale = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      context!.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    };

    // Each frame dissolves into the next, so 12 frames a second reads as continuous.
    // His cuts stay cuts.
    const drawFilm = (position: number) => {
      if (!context || Math.abs(position - drawn) < 0.003) return;
      const a = Math.floor(position);
      const t = position - a;
      let base = -1;
      for (let d = 0; d <= a && base < 0; d++) if (ready(a - d)) base = a - d;
      if (base < 0) return;
      drawn = position;
      context.globalAlpha = 1;
      cover(frames[base]);
      if (base === a && t > 0.01 && ready(a + 1) && !filmFrames.cuts.includes(a + 1)) {
        context.globalAlpha = t;
        cover(frames[a + 1]);
        context.globalAlpha = 1;
      }
    };

    const top = (el: HTMLElement) => el.getBoundingClientRect().top + window.scrollY;
    // Screen heights are read off the walkthrough's pin, which is 100svh, the unit every section here
    // is sized in. On a phone window.innerHeight changes as the browser's bars come and go.
    const pinEl = reelEl.firstElementChild as HTMLElement;
    const measure = () => {
      vw = window.innerWidth;
      vh = pinEl.clientHeight;
      reelTop = top(reelEl);
      reelH = reelEl.offsetHeight;
      worksTop = top(worksEl);
      worksH = worksEl.offsetHeight;
      worksHold = (worksEl.lastElementChild as HTMLElement).offsetHeight;
      const frameWidth = boxEl.clientWidth;
      const canvasWidth = Math.min(frameWidth, 1600);
      const canvasHeight = Math.round((canvasWidth * boxEl.clientHeight) / Math.max(1, frameWidth));
      if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
        canvas.width = canvasWidth;
        canvas.height = canvasHeight;
        drawn = -1;
        reelEl.removeAttribute("data-frame-visible");
      }
    };

    const tick = () => {
      const y = window.scrollY;
      homeY = y;

      // The walkthrough arrives full screen out of the dive, and the scroll plays it.
      if (y > reelTop - vh * 4) loadFilm();
      if (y < reelTop && reelEl.hasAttribute("data-frame-visible")) {
        reelEl.removeAttribute("data-frame-visible");
      }
      if (y + vh > reelTop && y < reelTop + reelH) {
        const q = clamp((y - reelTop) / (reelH - vh));
        filmT += (span(q, 0.02, 0.74) - filmT) * (still ? 1 : 0.18);
        // Its last screen lies under the projects. As their wall rises over it, the film settles
        // back and dims into the dark, so the pictures arrive on it, never after a blank screen.
        const recede = ease(span(q, 0.74, 1));
        boxEl.style.transform = recede > 0 ? `scale(${(1 - recede * 0.1).toFixed(4)})` : "";
        boxEl.style.opacity = String(1 - recede * 0.94);
        reelEl.style.setProperty("--shut", recede.toFixed(3));
        drawFilm(filmT * (filmFrames.count - 1));
        if (y >= reelTop && drawn >= 0 && !reelEl.hasAttribute("data-frame-visible")) {
          reelEl.setAttribute("data-frame-visible", "");
        }
        const c = film.findIndex((s) => q >= s.from && q <= s.to);
        if (c !== shownCaption) {
          shownCaption = c;
          setCaption(c);
        }
      }

      // The projects rise from below, the middle one first, and settle level as the section fills
      // the screen. There they hold still for a moment before the page moves on. Their title comes
      // up at the top only once the section has, so it never slides across the film. On a phone
      // they stand one above the other and simply scroll.
      if (y + vh > worksTop && y < worksTop + worksH) {
        worksEl.style.setProperty("--label", span(y, worksTop - vh * 0.2, worksTop).toFixed(3));
        const fixed = still || vw < 760;
        const settle = worksTop + Math.max(1, worksH - vh - worksHold);
        const rise = fixed ? 1 : ease(span(y, worksTop - vh, settle));
        panelRefs.current.forEach((panel, i) => {
          const off = fixed ? 0 : lag[i] * vh * (1 - rise);
          panel.style.transform = off > 0.01 ? `translate3d(0, ${off.toFixed(2)}px, 0)` : "";
        });
      }
    };

    // The projects as they stand still, level, with their title up: the place to browse them from.
    // On a phone they stand one above the other, so it is the top of the first.
    const projectsY = () => (vw < 760 ? worksTop : worksTop + Math.max(1, worksH - vh - worksHold));
    const jump = (y: number) => {
      // The smooth scroll still holds the last page's height until told, and would stop short.
      window.lenis?.resize();
      window.lenis ? window.lenis.scrollTo(y, { immediate: true, force: true }) : window.scrollTo(0, y);
    };

    measure();
    const returning = back && homeY !== null ? homeY : null;
    back = false;
    const arrive = () => jump(returning ?? (location.hash === "#work" ? projectsY() : 0));
    arrive();
    // Once more after the router has done its own scrolling for the new page.
    const settle = requestAnimationFrame(() => requestAnimationFrame(arrive));

    // On the home page itself, Work glides to the projects rather than to the top of their section.
    const toWork = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a");
      if (!a || a.pathname !== "/" || a.hash !== "#work" || e.metaKey || e.ctrlKey) return;
      // Kept from the smooth scroll's own anchor handling, which would stop at the section's top.
      e.preventDefault();
      e.stopPropagation();
      history.replaceState(history.state, "", "/#work");
      if (window.lenis) window.lenis.scrollTo(projectsY(), { duration: 1.6 });
      else window.scrollTo({ top: projectsY(), behavior: still ? "auto" : "smooth" });
    };
    document.addEventListener("click", toWork, true);

    window.addEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    observer.observe(boxEl);
    const off = onFrame(tick);

    return () => {
      off();
      cancelAnimationFrame(settle);
      document.removeEventListener("click", toWork, true);
      observer.disconnect();
      window.removeEventListener("resize", measure);
      history.scrollRestoration = previous;
    };
  }, []);

  const done = () => {
    setLoading(false);
    window.lenis?.start();
  };

  return (
    <>
      {loading && (
        <Loader images={cardImages} brief={() => back || location.hash === "#work"} onLift={() => setReady(true)} onDone={done} />
      )}

      <Landing ready={ready} />

      {site.showAbout && <About />}

      <Creed />

      <section className="reel" ref={reel} aria-label="Shararat, a walkthrough">
        <div className="reel__pin">
          <div className="reel__frame" ref={frameBox}>
            <canvas ref={canvasRef} role="img" aria-label="Walkthrough of Shararat" />
          </div>
          <p className="reel__label">Shararat, a walkthrough</p>
          <div className="reel__captions">
            {film.map((c, i) => (
              <p key={c.text} data-on={i === caption}>
                {c.text}
              </p>
            ))}
          </div>
        </div>
      </section>

      <section className="works" id="work" ref={worksRef} aria-labelledby="works-title">
        <h2 id="works-title" className="works__label">
          Selected projects
        </h2>
        <div className="works__panels">
          {panels.map((panel, i) => (
            <Link
              key={panel.slug}
              href={`/work/${panel.slug}`}
              className="shot"
              aria-label={panel.title}
              ref={(n) => {
                if (n) panelRefs.current[i] = n;
              }}
            >
              {/* Cropped to a tall slice, a picture shows only its middle, so it needs to load about as wide as the panel is tall. */}
              <Image src={panel.src} alt={panel.alt} fill sizes="(max-width: 760px) 120vw, 100vw" />
              <span className="shot__name" aria-hidden>
                {panel.title}
              </span>
            </Link>
          ))}
        </div>
        {/* The pause after the projects, while they stand still. */}
        <div className="works__hold" />
      </section>

      <ProcessVideo />

      <Journey />

      <Footer />
    </>
  );
}
