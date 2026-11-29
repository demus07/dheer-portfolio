"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, type CSSProperties } from "react";
import { landingCards, projects, site } from "@/content/site";
import { lastCard, upright } from "@/lib/landing";
import { onFrame } from "@/lib/ticker";

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (n: number) => n * n * (3 - 2 * n);
const out = (n: number) => 1 - (1 - n) ** 3;
const span = (n: number, from: number, to: number) => clamp((n - from) / (to - from));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const cards = landingCards.map((card) => ({ ...card, title: projects.find((p) => p.slug === card.slug)!.title }));
const aspect = cards.map((c) => c.width / c.height);
// Where each card floats above or below the ring's middle, in screen heights.
const lift = [-0.1, 0.07, -0.03, 0.09, -0.07, 0.04];
// How far each letter of his name turns as it falls.
const turn = [-14, 9, -6, 12, -10, 7, -12, 5, -8, 11, -5, 13];

const words = site.fullName.toUpperCase().split(" ");

/**
 * The landing. Six cards from his three projects sit in a row above his name, set across the
 * whole screen. Scrolling lifts the header to the top and draws the cards into a ring that turns,
 * closes onto one card, spins it and tips it edge-on: a line across the middle of the screen,
 * which the creed takes up as its horizon. His name falls away as it goes.
 */
export function Landing({ ready }: { ready: boolean }) {
  const section = useRef<HTMLElement>(null);
  const rule = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLHeadingElement>(null);
  const cardRefs = useRef<HTMLAnchorElement[]>([]);
  const letterRefs = useRef<HTMLSpanElement[]>([]);

  useEffect(() => {
    const el = section.current!;
    const pinEl = el.firstElementChild as HTMLElement;
    const nameEl = name.current!;
    const root = document.documentElement;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let vw = 0;
    let vh = 0;
    let top = 0;
    let height = 0;
    let gutter = 0;
    let gap = 0;
    let header = 0;
    let narrow = false;
    let shown = -1;
    // The card's box is its size in the ring; the row and the last card scale it.
    let ring = 0;
    let rowW = 0;
    let rowTop = 0;
    let drop = 0;

    const measure = () => {
      vw = pinEl.clientWidth;
      vh = pinEl.clientHeight;
      narrow = upright(vw, vh);
      // The same as --gutter, --gap and --header in globals.css.
      gutter = Math.min(64, Math.max(20, vw * 0.04));
      gap = Math.min(24, Math.max(12, vw * 0.016));
      header = 56;
      top = el.getBoundingClientRect().top + window.scrollY;
      height = el.offsetHeight;

      ring = narrow ? Math.min(vw * 0.42, vh * 0.26) : Math.min(vw * 0.17, vh * 0.3, 300);
      // On a phone the row runs off the right edge, as a row of things on a table would.
      rowW = narrow ? (vw - gutter - gap * 2) / 2.55 : (vw - gutter * 2 - gap * 5) / 6;
      rowTop = narrow ? header + 8 : Math.max(16, gutter * 0.35);
      const rowBottom = rowTop + Math.max(...aspect.map((a) => rowW / a));
      // The header starts under the row and rises to the top of the screen.
      drop = narrow ? 0 : rowBottom + Math.min(Math.max(48, vh * 0.1), 120);
      cardRefs.current.forEach((card, i) => {
        card.style.width = `${ring}px`;
        card.style.height = `${ring / aspect[i]}px`;
      });

      // His name runs the width of the page: one line, or on a phone two, as wide as the longer.
      nameEl.style.fontSize = "100px";
      nameEl.style.fontSize = `${((vw - gutter * 2) / nameEl.offsetWidth) * 100}px`;
      shown = -1;
    };

    const tick = () => {
      // Past the landing it still settles at its end once, so a jump down the page leaves the
      // header at the top.
      const p = clamp((window.scrollY - top) / Math.max(1, height - vh));
      if (Math.abs(p - shown) < 0.00005) return;
      shown = p;

      const rise = ease(span(p, 0, 0.16));
      const headerY = drop * (1 - rise);
      root.style.setProperty("--header-drop", `${headerY.toFixed(2)}px`);
      rule.current!.style.transform = `translate3d(0, ${(headerY + header).toFixed(2)}px, 0)`;
      rule.current!.style.opacity = String(drop ? 1 - span(p, 0.08, 0.16) : 0);
      el.toggleAttribute("data-rest", p < 0.02);

      // The ring makes one full turn, bringing the first card round to the front as it closes on it.
      const turnT = still ? 0 : ease(span(p, 0.02, 0.7)) * Math.PI * 2;
      const close = ease(span(p, 0.56, 0.7));
      const cx = vw / 2;
      const cy = mix(vh * (narrow ? 0.42 : 0.44), vh / 2, close);
      const rx = (narrow ? vw * 0.3 : Math.min(vw * 0.3, 470)) * (1 - close);
      const rz = rx * 0.9;
      const final = lastCard(vw, vh) / ring;

      // Then the one card left spins, slowing, and tips back until it is only an edge.
      const spin = still ? 0 : out(span(p, 0.68, 0.86)) * 720;
      const tip = ease(span(p, 0.86, 0.97)) * 90;

      cardRefs.current.forEach((card, i) => {
        const a = (i / cards.length) * Math.PI * 2 + turnT;
        const ringX = cx + Math.sin(a) * rx;
        const ringY = cy + lift[i] * vh * (1 - close);
        const ringZ = Math.cos(a) * rz - rz * 0.5 - i * 3 * close;
        const ringS = mix(1, final, close);
        const rowX = gutter + i * (rowW + gap) + rowW / 2;
        const rowY = rowTop + rowW / aspect[i] / 2;
        const rowS = rowW / ring;
        const x = mix(rowX, ringX, rise);
        const yy = mix(rowY, ringY, rise);
        const z = mix(0, ringZ, rise);
        const s = mix(rowS, ringS, rise);
        const last = i === 0;
        const ry = mix(0, -Math.sin(a) * 14 * (1 - close), rise) + (last ? spin : 0);
        const rX = last ? tip : 0;
        card.style.transform =
          `translate3d(${(x - ring / 2).toFixed(2)}px, ${(yy - ring / aspect[i] / 2).toFixed(2)}px, ${z.toFixed(2)}px) ` +
          `scale(${s.toFixed(4)}) rotateY(${ry.toFixed(2)}deg) rotateX(${rX.toFixed(2)}deg)`;
        // The others go only once they are hidden behind it.
        const gone = last ? span(p, 0.955, 0.97) : span(p, 0.7, 0.71);
        card.style.opacity = String(1 - gone);
        card.style.visibility = gone >= 1 ? "hidden" : "";
      });

      // A hairline holds the ring's middle while it turns, and the tipped card leaves a darker one.
      strip.current!.style.opacity = String(0.14 * span(p, 0.12, 0.22) * (1 - span(p, 0.62, 0.7)));
      strip.current!.style.top = `${cy}px`;
      const lineW = lastCard(vw, vh);
      line.current!.style.width = `${lineW}px`;
      line.current!.style.opacity = String(0.6 * span(p, 0.93, 0.97));

      // His name falls away, letter by letter, as the card goes edge-on.
      letterRefs.current.forEach((letter, j) => {
        const fall = ease(span(p, 0.74 + j * 0.012, 0.9 + j * 0.012));
        letter.style.transform = still
          ? ""
          : `translate3d(0, ${(fall * vh * 0.55).toFixed(2)}px, 0) rotate(${(fall * turn[j % turn.length]).toFixed(2)}deg)`;
        letter.style.opacity = String(1 - fall);
      });
    };

    measure();
    // Boska arrives from Fontshare after the page does, and is wider than the fallback.
    document.fonts.ready.then(measure);
    document.fonts.addEventListener("loadingdone", measure);
    window.addEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    const off = onFrame(tick);
    return () => {
      off();
      observer.disconnect();
      window.removeEventListener("resize", measure);
      document.fonts.removeEventListener("loadingdone", measure);
      root.style.removeProperty("--header-drop");
    };
  }, []);

  let letter = 0;
  return (
    <section className="landing" ref={section} data-ready={ready} data-rest>
      <div className="landing__pin">
        <div className="landing__rule" ref={rule} />
        <div className="landing__strip" ref={strip} />

        <div className="landing__cards">
          {cards.map((card, i) => (
            <Link
              key={card.src}
              href={`/work/${card.slug}`}
              className="card"
              style={{ "--i": i } as CSSProperties}
              aria-label={card.title}
              ref={(n) => {
                if (n) cardRefs.current[i] = n;
              }}
            >
              <span className="card__in">
                <span className="card__face">
                  <Image src={card.src} alt={card.alt} fill sizes="(max-width: 760px) 45vw, 22vw" priority />
                </span>
                {/* The back of the card, seen as it spins: the same project, another room. */}
                <span className="card__face card__face--back" aria-hidden>
                  <Image src={cards[(i + 3) % cards.length].src} alt="" fill sizes="(max-width: 760px) 45vw, 22vw" />
                </span>
                <span className="card__name">{card.title}</span>
              </span>
            </Link>
          ))}
        </div>

        <div className="landing__line" ref={line} />

        <h1 className="landing__name" ref={name} aria-label={site.fullName}>
          {words.map((word) => (
            <span key={word} className="landing__word" aria-hidden>
              {Array.from(word, (ch) => {
                const j = letter++;
                return (
                  <span
                    key={j}
                    className="landing__letter"
                    style={{ "--j": j } as CSSProperties}
                    ref={(n) => {
                      if (n) letterRefs.current[j] = n;
                    }}
                  >
                    <span>{ch}</span>
                  </span>
                );
              })}
            </span>
          ))}
        </h1>
      </div>
    </section>
  );
}
