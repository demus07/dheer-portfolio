"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { film, filmFrames, projects, ringCards, site, work } from "@/content/site";
import { Creed } from "./Creed";
import { About } from "./About";
import { Footer } from "./Footer";
import { Journey } from "./Journey";
import { Loader } from "./Loader";
import { ProcessVideo } from "./ProcessVideo";
import { onFrame } from "@/lib/ticker";

const heroImages = projects.flatMap((project) => ringCards[project.slug]);
const PROJECT_PAIR_INDICES = [
  [0, 1],
  [1, 2],
  [2, 0],
] as const;
const projectPairs = PROJECT_PAIR_INDICES.map(
  ([firstIndex, secondIndex]) => [projects[firstIndex], projects[secondIndex]] as const,
);
const HERO_PAIR_END = 0.68;
const YIN_CENTER = 500;
const YIN_SEED_RADIUS = 78;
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
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const frameSrc = (i: number) => `/film/${String(i).padStart(3, "0")}.webp`;

const getYinLobePath = (offset: number): string =>
  `M 500 0 A 500 500 0 0 1 500 1000 C ${776 + offset} 1000 ${776 + offset} 500 ${500 + offset} 500 C ${224 + offset} 500 ${224 + offset} 0 500 0 Z`;

const getYinSeamPath = (offset: number): string =>
  `M 500 0 C ${224 + offset} 0 ${224 + offset} 500 ${500 + offset} 500 C ${776 + offset} 500 ${776 + offset} 1000 500 1000`;

function ImageSet({ images, offset }: { images: ReadonlyArray<string>; offset: number }) {
  return (
    <>
      {Array.from({ length: 4 }, (_, imageIndex) => (
        <image
          key={images[offset + imageIndex]}
          href={images[offset + imageIndex]}
          x={imageIndex * 250}
          y="0"
          width="250"
          height="1000"
          preserveAspectRatio="xMidYMid slice"
        />
      ))}
    </>
  );
}

function ProjectMosaic({ images }: { images: ReadonlyArray<string> }) {
  return (
    <>
      <g className="yin-yang__set yin-yang__set--first">
        <ImageSet images={images} offset={0} />
      </g>
      <g className="yin-yang__set yin-yang__set--second">
        <ImageSet images={images} offset={4} />
      </g>
    </>
  );
}

/**
 * Renders the portfolio home page and its scroll-led visual narrative.
 *
 * The hero balances two projects in a photographic yin-yang, then hands the
 * visitor into the creed, Shararat walkthrough, selected work, process, and journey.
 */
export function Experience() {
  const stage = useRef<HTMLElement>(null);
  const yinYang = useRef<HTMLDivElement>(null);
  const yinLobePath = useRef<SVGPathElement>(null);
  const yinSeamPath = useRef<SVGPathElement>(null);
  const topSeed = useRef<SVGCircleElement>(null);
  const bottomSeed = useRef<SVGCircleElement>(null);
  const topSeedOutline = useRef<SVGCircleElement>(null);
  const bottomSeedOutline = useRef<SVGCircleElement>(null);
  const pairRefs = useRef<SVGGElement[]>([]);
  const reel = useRef<HTMLElement>(null);
  const frameBox = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worksRef = useRef<HTMLElement>(null);
  const panelRefs = useRef<HTMLAnchorElement[]>([]);

  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [activePairIndex, setActivePairIndex] = useState(0);
  const [caption, setCaption] = useState(-1);

  useEffect(() => {
    const stageEl = stage.current!;
    const yinYangEl = yinYang.current!;
    const yinLobePathEl = yinLobePath.current!;
    const yinSeamPathEl = yinSeamPath.current!;
    const topSeedEl = topSeed.current!;
    const bottomSeedEl = bottomSeed.current!;
    const topSeedOutlineEl = topSeedOutline.current!;
    const bottomSeedOutlineEl = bottomSeedOutline.current!;
    const reelEl = reel.current!;
    const canvas = canvasRef.current!;
    const context = canvas.getContext("2d");
    const boxEl = frameBox.current!;
    const worksEl = worksRef.current!;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const previous = history.scrollRestoration;
    history.scrollRestoration = "manual";
    if (!location.hash) window.scrollTo(0, 0);

    let vw = 0;
    let vh = 0;
    let stageTop = 0;
    let stageH = 0;
    let reelTop = 0;
    let reelH = 0;
    let worksTop = 0;
    let worksH = 0;
    let pointerTargetX = 0;
    let pointerTargetY = 0;
    let pointerX = 0;
    let pointerY = 0;
    let filmT = 0;
    let drawn = -1;
    let shownPair = -1;
    let shownCaption = -2;
    const canFollowPointer = window.matchMedia(
      "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
    ).matches;

    const handlePointerMove = (event: PointerEvent) => {
      const bounds = yinYangEl.getBoundingClientRect();
      pointerTargetX = clamp((event.clientX - bounds.left) / bounds.width) * 2 - 1;
      pointerTargetY = clamp((event.clientY - bounds.top) / bounds.height) * 2 - 1;
    };

    const handlePointerLeave = () => {
      pointerTargetX = 0;
      pointerTargetY = 0;
    };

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
    // Screen heights are read off the stage's pin, which is 100svh, the unit every section here is
    // sized in. On a phone window.innerHeight changes as the browser's bars come and go.
    const pinEl = stageEl.firstElementChild as HTMLElement;
    const measure = () => {
      vw = window.innerWidth;
      vh = pinEl.clientHeight;
      stageTop = top(stageEl);
      stageH = stageEl.offsetHeight;
      reelTop = top(reelEl);
      reelH = reelEl.offsetHeight;
      worksTop = top(worksEl);
      worksH = worksEl.offsetHeight;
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

      pointerX += (pointerTargetX - pointerX) * 0.09;
      pointerY += (pointerTargetY - pointerY) * 0.09;
      const seamOffset = pointerX * 50;
      yinLobePathEl.setAttribute("d", getYinLobePath(seamOffset));
      yinSeamPathEl.setAttribute("d", getYinSeamPath(seamOffset));
      const seedCenter = String(YIN_CENTER + seamOffset * 0.45);
      topSeedEl.setAttribute("cx", seedCenter);
      bottomSeedEl.setAttribute("cx", seedCenter);
      topSeedOutlineEl.setAttribute("cx", seedCenter);
      bottomSeedOutlineEl.setAttribute("cx", seedCenter);
      yinYangEl.style.setProperty("--pointer-x", `${(pointerX * 10).toFixed(2)}px`);
      yinYangEl.style.setProperty("--pointer-y", `${(pointerY * 10).toFixed(2)}px`);
      yinYangEl.style.setProperty("--pointer-x-inverse", `${(-pointerX * 10).toFixed(2)}px`);
      yinYangEl.style.setProperty("--pointer-y-inverse", `${(-pointerY * 10).toFixed(2)}px`);
      // Three project pairings pass through the two lobes. At the end the circle compresses into
      // the single line that the creed takes up as its horizon.
      if (y < stageTop + stageH) {
        const p = clamp((y - stageTop) / (stageH - vh));
        const open = ease(span(p, 0, 0.3));
        const exit = ease(span(p, 0.7, 0.97));
        stageEl.style.setProperty("--open", open.toFixed(4));
        stageEl.style.setProperty("--exit", exit.toFixed(4));
        stageEl.style.setProperty("--flatten", (still ? 0 : exit).toFixed(4));
        stageEl.style.setProperty("--symbol-opacity", String(still ? 1 - exit : 1 - exit * 0.18));
        const isOpen = String(open > 0.82 && exit < 0.4);
        if (stageEl.dataset.open !== isOpen) stageEl.dataset.open = isOpen;

        const pairProgress = Math.min(
          projectPairs.length - 0.001,
          (p / HERO_PAIR_END) * projectPairs.length,
        );
        const currentPairIndex = Math.floor(pairProgress);
        const nextPairIndex = Math.min(currentPairIndex + 1, projectPairs.length - 1);
        const chapterProgress = pairProgress - currentPairIndex;
        const pairChange = still
          ? Number(chapterProgress > 0.9)
          : ease(span(chapterProgress, 0.78, 1));
        pairRefs.current.forEach((pairElement, pairIndex) => {
          const opacity =
            pairIndex === currentPairIndex ? 1 - pairChange : pairIndex === nextPairIndex ? pairChange : 0;
          pairElement.style.opacity = opacity.toFixed(4);
        });
        pairRefs.current[currentPairIndex]?.style.setProperty(
          "--set",
          String(still ? Number(chapterProgress >= 0.5) : ease(span(chapterProgress, 0.38, 0.62))),
        );
        if (nextPairIndex !== currentPairIndex) {
          pairRefs.current[nextPairIndex]?.style.setProperty("--set", "0");
        }

        const visiblePairIndex = pairChange >= 0.5 ? nextPairIndex : currentPairIndex;
        if (visiblePairIndex !== shownPair) {
          shownPair = visiblePairIndex;
          setActivePairIndex(visiblePairIndex);
        }
      }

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
      // the screen. Their title comes up at the top only once the section has, so it never slides
      // across the film. On a phone they stand one above the other and simply scroll.
      if (y + vh > worksTop && y < worksTop + worksH) {
        worksEl.style.setProperty("--label", span(y, worksTop - vh * 0.2, worksTop).toFixed(3));
        const fixed = still || vw < 760;
        const settle = worksTop + Math.max(1, worksH - vh);
        const rise = fixed ? 1 : ease(span(y, worksTop - vh, settle));
        panelRefs.current.forEach((panel, i) => {
          const off = fixed ? 0 : lag[i] * vh * (1 - rise);
          panel.style.transform = off > 0.01 ? `translate3d(0, ${off.toFixed(2)}px, 0)` : "";
        });
      }
    };

    measure();
    if (canFollowPointer) {
      yinYangEl.addEventListener("pointermove", handlePointerMove);
      yinYangEl.addEventListener("pointerleave", handlePointerLeave);
    }
    window.addEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    observer.observe(boxEl);
    const off = onFrame(tick);

    return () => {
      off();
      observer.disconnect();
      yinYangEl.removeEventListener("pointermove", handlePointerMove);
      yinYangEl.removeEventListener("pointerleave", handlePointerLeave);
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
      {loading && <Loader images={heroImages} onLift={() => setReady(true)} onDone={done} />}

      <section className="stage" ref={stage} data-ready={ready}>
        <div className="stage__pin">
          <h1 className="stage__name" aria-label={site.fullName}>
            {site.fullName.split(" ").map((word) => (
              <span key={word} className="mask" aria-hidden>
                <span>{word}</span>
              </span>
            ))}
          </h1>

          <div className="yin-yang" ref={yinYang}>
            <svg
              viewBox="0 0 1000 1000"
              role="img"
              aria-label={`${projectPairs[activePairIndex][0].title} and ${projectPairs[activePairIndex][1].title}, two projects in balance`}
            >
              <defs>
                <clipPath id="yin-circle">
                  <circle cx="500" cy="500" r="500" />
                </clipPath>
                <clipPath id="yin-first-lobe">
                  <path ref={yinLobePath} d={getYinLobePath(0)} />
                </clipPath>
                <clipPath id="yin-top-seed">
                  <circle ref={topSeed} cx="500" cy="250" r={YIN_SEED_RADIUS} />
                </clipPath>
                <clipPath id="yin-bottom-seed">
                  <circle ref={bottomSeed} cx="500" cy="750" r={YIN_SEED_RADIUS} />
                </clipPath>
              </defs>

              {projectPairs.map(([firstProject, secondProject], pairIndex) => (
                <g
                  key={`${firstProject.slug}-${secondProject.slug}`}
                  className="yin-yang__pair"
                  ref={(pairElement) => {
                    if (pairElement) pairRefs.current[pairIndex] = pairElement;
                  }}
                  style={{ opacity: pairIndex === 0 ? 1 : 0 }}
                >
                  <g clipPath="url(#yin-circle)">
                    <g className="yin-yang__lobe yin-yang__lobe--second">
                      <ProjectMosaic images={ringCards[secondProject.slug]} />
                    </g>
                  </g>
                  <g clipPath="url(#yin-first-lobe)">
                    <g className="yin-yang__lobe yin-yang__lobe--first">
                      <ProjectMosaic images={ringCards[firstProject.slug]} />
                    </g>
                  </g>
                  <g
                    clipPath="url(#yin-top-seed)"
                    className="yin-yang__seed-image yin-yang__seed-image--second"
                  >
                    <image
                      href={ringCards[secondProject.slug][0]}
                      x="350"
                      y="100"
                      width="300"
                      height="300"
                      preserveAspectRatio="xMidYMid slice"
                    />
                  </g>
                  <g
                    clipPath="url(#yin-bottom-seed)"
                    className="yin-yang__seed-image yin-yang__seed-image--first"
                  >
                    <image
                      href={ringCards[firstProject.slug][0]}
                      x="350"
                      y="600"
                      width="300"
                      height="300"
                      preserveAspectRatio="xMidYMid slice"
                    />
                  </g>
                </g>
              ))}

              <path ref={yinSeamPath} d={getYinSeamPath(0)} className="yin-yang__seam" />
              <circle
                ref={topSeedOutline}
                className="yin-yang__seed-outline yin-yang__seed-outline--top"
                cx="500"
                cy="250"
                r={YIN_SEED_RADIUS}
              />
              <circle
                ref={bottomSeedOutline}
                className="yin-yang__seed-outline yin-yang__seed-outline--bottom"
                cx="500"
                cy="750"
                r={YIN_SEED_RADIUS}
              />
              <circle className="yin-yang__edge" cx="500" cy="500" r="499" />
            </svg>
          </div>

          <div className="stage__foot">
            <p className="stage__intro">
              {site.role}, {site.location}
            </p>
            <a className="talk" href="#contact">
              Let’s talk <span aria-hidden>→</span>
            </a>
          </div>

          <div className="stage__work">
            <h2 className="stage__title">Three rooms, so far.</h2>
            <ul className="stage__names">
              {projectPairs.map(([firstProject, secondProject], pairIndex) => (
                <li
                  key={`${firstProject.slug}-${secondProject.slug}`}
                  data-on={pairIndex === activePairIndex}
                  aria-hidden={pairIndex !== activePairIndex}
                >
                  <div className="stage__pair">
                    <Link
                      href={`/work/${firstProject.slug}`}
                      className="stage__project"
                      tabIndex={pairIndex === activePairIndex ? 0 : -1}
                    >
                      {firstProject.title}
                    </Link>
                    <span className="stage__balance" aria-hidden>
                      ↔
                    </span>
                    <Link
                      href={`/work/${secondProject.slug}`}
                      className="stage__project"
                      tabIndex={pairIndex === activePairIndex ? 0 : -1}
                    >
                      {secondProject.title}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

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
      </section>

      <ProcessVideo />

      <Journey />

      <Footer />
    </>
  );
}
