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
    // Where each card rests before the scroll moves it: its middle, and its width.
    let restX: number[] = [];
    let restY: number[] = [];
    let restW = 0;
    let ringY = 0;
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

      // His name runs the width of the page: one line, or on a phone two, as wide as the longer.
      nameEl.style.fontSize = "100px";
      const nameW = nameEl.offsetWidth / 100;
      const nameH = nameEl.offsetHeight / 100;
      const bottom = vh - nameEl.offsetTop - nameEl.offsetHeight;
      let size = (vw - gutter * 2) / nameW;

      ring = narrow ? Math.min(vw * 0.42, vh * 0.26) : Math.min(vw * 0.17, vh * 0.3, 300);
      const tallest = Math.min(...aspect);
      if (narrow) {
        // Held upright, the cards lie whole in a block, three across on a tablet and two on a
        // phone, whichever lets them be larger, a little above the middle of the space between the
        // header and his name. Each row hangs from its top, so the square cards stand shorter.
        const above = vh - bottom - size * nameH;
        const margin = Math.max(24, vh * 0.03);
        const room = above - header - margin * 2;
        const layout = [3, 2]
          .map((cols) => {
            const rows = cards.length / cols;
            const w = Math.min((vw - gutter * 2 - gap * (cols - 1)) / cols, ((room - gap * (rows - 1)) / rows) * tallest);
            return { cols, rows, w };
          })
          .sort((x, y) => y.w - x.w)[0];
        const { cols, rows, w } = layout;
        const blockW = w * cols + gap * (cols - 1);
        const blockH = (w / tallest) * rows + gap * (rows - 1);
        const left = (vw - blockW) / 2;
        const topY = header + margin + Math.max(0, (room - blockH) * 0.42);
        restW = w;
        restX = cards.map((_, i) => left + (i % cols) * (w + gap) + w / 2);
        restY = cards.map((_, i) => topY + Math.floor(i / cols) * (w / tallest + gap) + w / aspect[i] / 2);
        drop = 0;
      } else {
        let w = (vw - gutter * 2 - gap * 5) / 6;
        const rowTop = Math.max(16, gutter * 0.35);
        // The row, the header under it and his name, top to bottom. On a short screen, a phone on
        // its side, the row and his name shrink together until they fit, and centre.
        const space = Math.min(Math.max(48, vh * 0.1), 120);
        const fixed = rowTop + space + header + 12 + bottom;
        const fit = Math.min(1, (vh - fixed) / (w / tallest + size * nameH));
        w *= fit;
        size *= fit;
        ring *= fit;
        const left = (vw - w * 6 - gap * 5) / 2;
        restW = w;
        restX = cards.map((_, i) => left + i * (w + gap) + w / 2);
        restY = cards.map((_, i) => rowTop + w / aspect[i] / 2);
        // The header starts under the row and rises to the top of the screen.
        drop = rowTop + w / tallest + space;
      }
      // The ring turns in the space between the header and his name, and never reaches his name:
      // half its tallest card, grown a little by the perspective, and the cards' float.
      const nameTop = vh - bottom - size * nameH;
      ringY = (header + nameTop) / 2;
      ring = Math.min(ring, (((nameTop - header) / 2 - 16 - vh * 0.1) * 2 * tallest) / 1.15);
      nameEl.style.fontSize = `${size}px`;
      nameEl.style.left = `${Math.max(gutter, (vw - size * nameW) / 2)}px`;
      cardRefs.current.forEach((card, i) => {
        card.style.width = `${ring}px`;
        card.style.height = `${ring / aspect[i]}px`;
      });
      shown = -1;
    };

    const tick = () => {
      // A frame can still come between leaving the page and this effect's clean-up.
      if (!rule.current) return;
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
      const cy = mix(ringY, vh / 2, close);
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
        const rowX = restX[i];
        const rowY = restY[i];
        const rowS = restW / ring;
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
    // The serif may arrive after the page does, and is wider than the fallback.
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
