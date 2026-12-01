"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { site } from "@/content/site";
import { onFrame } from "@/lib/ticker";
import { Clock } from "./Clock";

export function Header() {
  const ref = useRef<HTMLElement>(null);
  const pathname = usePathname();

  // Where the page's words run up under the header, it steps aside while you read on and comes
  // back as soon as you scroll up: all of a project page, and the home page from the projects on.
  // Over the home page's opening scenes it stays, as they are drawn around it.
  useEffect(() => {
    const el = ref.current!;
    const project = pathname.startsWith("/work/");
    if (!project && pathname !== "/") return;
    let last = window.scrollY;
    const off = onFrame(() => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 4) return;
      const works = project ? null : document.querySelector<HTMLElement>(".works");
      const from = project ? 120 : works ? works.getBoundingClientRect().bottom + y - window.innerHeight * 0.5 : Infinity;
      el.toggleAttribute("data-away", y > last && y > from);
      last = y;
    });
    return () => {
      off();
      el.removeAttribute("data-away");
    };
  }, [pathname]);

  return (
    <header className="header" ref={ref}>
      <Link href="/" className="header__name">
        {site.fullName}
      </Link>
      <span className="header__fact">{site.role}</span>
      <Clock />
      <nav className="header__nav" aria-label="Main">
        <Link href="/#work">Work</Link>
        {site.showAbout && <Link href="/#about">About</Link>}
        <a href="#contact">Contact</a>
      </nav>
    </header>
  );
}
