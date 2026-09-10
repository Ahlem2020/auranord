"use client";

import type { CSSProperties } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { BlogPost } from "../../lib/store-db";

// A scroll-snap rail rather than a JS slider: the browser already does momentum,
// snapping, touch and keyboard scrolling better than a hand-rolled track would.
// The arrows only nudge that native scroll along.
export function BlogCarousel({ posts, labels }: {
  posts: BlogPost[];
  labels: { overline: string; heading: string; viewAll: string; previous: string; next: string; read: string; pause: string; play: string };
}) {
  const track = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const [revealed, setRevealed] = useState(false);
  const [playing, setPlaying] = useState(true);
  // Hover and focus pause without re-running the autoplay effect, so a pointer
  // crossing the rail never restarts the interval.
  const held = useRef(false);

  const measure = useCallback(() => {
    const rail = track.current;
    if (!rail) return;
    const max = rail.scrollWidth - rail.clientWidth;
    setEdges({ start: rail.scrollLeft <= 1, end: rail.scrollLeft >= max - 1 });
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  // The cards only hide themselves once JS is running (data-reveal), so without
  // it — or before hydration — they are simply visible. Fires once: re-animating
  // on every scroll past is an interface fighting its reader.
  useEffect(() => {
    const section = rail.current;
    if (!section) return;
    // No observer (ancient browser): show the cards on the next frame rather
    // than leaving them hidden. Scheduled, never set synchronously in an effect.
    if (!("IntersectionObserver" in window)) {
      const frame = requestAnimationFrame(() => setRevealed(true));
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setRevealed(true);
        observer.disconnect();
      }
    }, { threshold: 0.2 });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  // Autoplay. Every guard here is one of the reasons an auto-advancing carousel
  // is normally a bad idea: it stops for reduced motion, for a hidden tab, for a
  // pointer or keyboard focus on the rail, and for good once the reader steers.
  useEffect(() => {
    const rail = track.current;
    if (!rail || !playing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const timer = window.setInterval(() => {
      if (held.current || document.hidden) return;
      const card = rail.firstElementChild as HTMLElement | null;
      const max = rail.scrollWidth - rail.clientWidth;
      if (!card || max <= 1) return;
      const gap = parseFloat(getComputedStyle(rail).columnGap) || 0;
      const step = card.offsetWidth + gap;
      rail.scrollTo({
        left: rail.scrollLeft >= max - 1 ? 0 : Math.min(rail.scrollLeft + step, max),
        behavior: "smooth",
      });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [playing]);

  function nudge(direction: 1 | -1) {
    // The reader is steering now; stop advancing underneath them.
    setPlaying(false);
    const rail = track.current;
    const card = rail?.firstElementChild as HTMLElement | null;
    if (!rail || !card) return;
    const gap = parseFloat(getComputedStyle(rail).columnGap) || 0;
    rail.scrollBy({
      left: direction * (card.offsetWidth + gap),
      // Smooth scrolling is motion too — honour the same preference the CSS does.
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }

  const atEnds = edges.start && edges.end;

  return <section className="blog-rail" ref={rail} data-reveal="" data-visible={revealed ? "" : undefined}
    onMouseEnter={() => { held.current = true; }} onMouseLeave={() => { held.current = false; }}
    onFocusCapture={() => { held.current = true; }} onBlurCapture={() => { held.current = false; }}>
    <div className="section-head">
      <div><p className="overline">{labels.overline}</p><h2>{labels.heading}</h2></div>
      <div className="rail-tail">
        <Link href="/blog">{labels.viewAll}</Link>
        {!atEnds && <div className="rail-nav">
          <button type="button" className="rail-play" aria-label={playing ? labels.pause : labels.play} aria-pressed={!playing} onClick={() => setPlaying(!playing)}>{playing ? "❙❙" : "▶"}</button>
          <button type="button" aria-label={labels.previous} disabled={edges.start} onClick={() => nudge(-1)}>←</button>
          <button type="button" aria-label={labels.next} disabled={edges.end} onClick={() => nudge(1)}>→</button>
        </div>}
      </div>
    </div>
    {/* JS off: the reveal never runs, so the cards must not stay at opacity 0. */}
    <noscript><style>{".blog-rail[data-reveal] .blog-card{opacity:1;transform:none}"}</style></noscript>
    <div className="blog-rail-track" ref={track} onScroll={measure} tabIndex={0} role="region" aria-label={labels.heading}>
      {posts.map((post, index) => <Link key={post.slug} className="blog-card" href={`/blog/${post.slug}`} style={{ "--i": index } as CSSProperties}>
        <div className="blog-card-image" style={post.coverImage ? { backgroundImage: `url(${post.coverImage})` } : undefined} role={post.coverAlt ? "img" : undefined} aria-label={post.coverAlt || undefined}/>
        <small>{post.publishedAt ? new Date(post.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : ""}</small>
        <h3>{post.title}</h3>
        <p>{post.excerpt}</p>
        <span className="rail-read">{labels.read}</span>
      </Link>)}
    </div>
  </section>;
}
