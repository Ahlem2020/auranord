'use client';

import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AtelierScene, ATELIER_SCENES } from './atelier-scene';

const chapters = [
  { name: 'The feeling', title: <>A softer way<br/>to be <em>you.</em></>, text: 'Hijabs & turbans for every woman.\nA new world of Aura Nord, coming soon.' },
  { name: 'Your rhythm', title: <>A little twist.<br/>Entirely <em>you.</em></>, text: 'A coffee, a conversation, a favorite turban.\nStyle that belongs to your everyday.' },
  { name: 'Your way', title: <>Every age.<br/>Every way of <em>being.</em></>, text: 'In your hair, around your neck, worn your way.\nFor self-expression, for comfort, for you.' },
  { name: 'Your chapter', title: <>Quiet confidence.<br/>Beautifully <em>composed.</em></>, text: 'A sculptural bow. A deep navy sheen.\nReady in a moment, yours all day.' },
  { name: 'Your light', title: <>Warmth in<br/>every <em>fold.</em></>, text: 'Cocoa satin, softly gathered.\nA turban made for wherever the day takes you.' },
];

const chapterProducts = [
  {
    buttonLabel: 'Explore the Sage scarf styling',
    note: 'Sage styling',
    hotspotClass: 'hotspot-scene-0',
    image: '/products-colors.png',
    alt: 'Aura Nord scarves in a range of colors',
    title: 'The Sage Styling Story',
    color: 'Sage',
    type: 'Styling inspiration · hair or neck scarf',
    text: 'A soft sage scarf worn freely in the hair, around the neck, or your own way.',
    href: '/shop',
    cta: 'Explore the collection',
  },
  {
    buttonLabel: 'Discover the Burgundy Atelier Bow Turban',
    note: 'Burgundy bow',
    hotspotClass: 'hotspot-scene-1',
    image: '/products/aura-bow-turban/burgundy.webp',
    alt: 'Atelier Bow Turban in Burgundy on an ivory mannequin',
    title: 'Atelier Bow Turban',
    color: 'Burgundy',
    type: 'Ready-to-wear turban · sculptural bow',
    text: 'Deep burgundy with gathered folds and an asymmetric statement bow.',
    href: '/shop/atelier-bow-turban',
    cta: 'View the piece',
  },
  {
    buttonLabel: 'Discover the Champagne Nordic Drape Instant Hijab',
    note: 'Champagne drape',
    hotspotClass: 'hotspot-scene-2',
    image: '/products/nordic-drape-hijab/champagne.webp',
    alt: 'Nordic Drape Instant Hijab in Champagne on an ivory mannequin',
    title: 'Nordic Drape Instant Hijab',
    color: 'Champagne',
    type: 'Instant hijab · full coverage',
    text: 'Soft, flowing folds with a ready-draped silhouette in warm champagne.',
    href: '/shop/nordic-drape-instant-hijab',
    cta: 'View the piece',
  },
  {
    buttonLabel: 'Discover the Navy Atelier Bow Turban',
    note: 'Navy bow',
    hotspotClass: 'hotspot-scene-3',
    image: '/products/aura-bow-turban/navy.webp',
    alt: 'Atelier Bow Turban in Navy on an ivory mannequin',
    title: 'Atelier Bow Turban',
    color: 'Navy',
    type: 'Ready-to-wear turban · sculptural bow',
    text: 'A midnight navy finish with clean gathered folds and a poised asymmetric bow.',
    href: '/shop/atelier-bow-turban',
    cta: 'View the piece',
  },
  {
    buttonLabel: 'Discover the Cocoa Atelier Bow Turban',
    note: 'Cocoa bow',
    hotspotClass: 'hotspot-scene-4',
    image: '/products/aura-bow-turban/cocoa.webp',
    alt: 'Atelier Bow Turban in Cocoa on an ivory mannequin',
    title: 'Atelier Bow Turban',
    color: 'Cocoa',
    type: 'Ready-to-wear turban · sculptural bow',
    text: 'Warm cocoa with a soft sheen, elegant gathers, and a defined side bow.',
    href: '/shop/atelier-bow-turban',
    cta: 'View the piece',
  },
] as const;

const comingSoonGallery = [
  {
    image: '/coming-soon/terrace.jpg',
    alt: 'Women styling sage and burgundy scarves on a Mediterranean terrace',
    eyebrow: 'Scene 01 · Sage styling',
    title: 'Terrace light',
    href: '/shop',
  },
  {
    image: '/coming-soon/cafe.jpg',
    alt: 'Woman wearing the Burgundy Atelier Bow Turban at a café',
    eyebrow: 'Scene 02 · Burgundy',
    title: 'Cafe rhythm',
    href: '/shop/atelier-bow-turban',
  },
  {
    image: '/coming-soon/atelier.jpg',
    alt: 'Woman wearing a champagne instant hijab in the Aura Nord atelier scene',
    eyebrow: 'Scene 03 · Champagne',
    title: 'Atelier calm',
    href: '/shop/nordic-drape-instant-hijab',
  },
  {
    image: '/coming-soon/library-navy.jpg',
    alt: 'Woman wearing the Navy Atelier Bow Turban in a library lounge',
    eyebrow: 'Scene 04 · Navy',
    title: 'Library composure',
    href: '/shop/atelier-bow-turban',
  },
  {
    image: '/coming-soon/veranda-cocoa.jpg',
    alt: 'Woman wearing the Cocoa Atelier Bow Turban on a coastal veranda',
    eyebrow: 'Scene 05 · Cocoa',
    title: 'Veranda warmth',
    href: '/shop/atelier-bow-turban',
  },
  {
    image: '/products/aura-bow-turban/burgundy.webp',
    alt: 'Atelier Bow Turban in Burgundy on an ivory mannequin',
    eyebrow: 'Atelier Bow Turban · Burgundy',
    title: 'Sculptural and ready to wear',
    href: '/shop/atelier-bow-turban',
  },
  {
    image: '/products/aura-bow-turban/navy.webp',
    alt: 'Atelier Bow Turban in Navy on an ivory mannequin',
    eyebrow: 'Atelier Bow Turban · Navy',
    title: 'Midnight polish',
    href: '/shop/atelier-bow-turban',
  },
  {
    image: '/products/aura-bow-turban/cocoa.webp',
    alt: 'Atelier Bow Turban in Cocoa on an ivory mannequin',
    eyebrow: 'Atelier Bow Turban · Cocoa',
    title: 'Warm, softly gathered',
    href: '/shop/atelier-bow-turban',
  },
] as const;

function Arrow({ down = false }: { down?: boolean }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true" style={down ? { transform: 'rotate(90deg)' } : undefined}><path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.3"/></svg>;
}

export function ComingSoon() {
  const journey = useRef<HTMLElement>(null);
  const progressBar = useRef<HTMLSpanElement>(null);
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const [chapter, setChapter] = useState(0);
  const [paused, setPaused] = useState(false);
  const [detail, setDetail] = useState<number | null>(null);
  const [status, setStatus] = useState<'idle' | 'pending' | 'success' | 'error'>('idle');
  const activeProduct = detail === null ? null : chapterProducts[detail];

  useEffect(() => {
    let frame = 0;
    let lastChapter = -1;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      frame = 0;
      const el = journey.current;
      if (!el) return;
      const distance = Math.max(1, el.offsetHeight - window.innerHeight);
      const p = Math.max(0, Math.min(1, -el.getBoundingClientRect().top / distance));
      const current = Math.min(chapters.length - 1, Math.floor(p * chapters.length));
      setChapter(current);
      if (current !== lastChapter) { setDetail(null); lastChapter = current; }
      if (progressBar.current) progressBar.current.style.transform = `scaleX(${p})`;
      panels.current.forEach((panel, index) => {
        if (!panel) return;
        const local = p * chapters.length - index;
        const opacity = current === index ? Math.min(1, (1 - local) * 6) : 0;
        panel.style.opacity = `${current === chapters.length - 1 ? Number(index === chapters.length - 1) : opacity}`;
        panel.style.transform = reduce.matches ? 'none' : `translate3d(0,${current === index ? Math.max(0, .12 - local) * 100 : 18}px,0)`;
        panel.inert = current !== index;
      });
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule); };
  }, []);

  function goToChapter(index: number) {
    if (!journey.current) return;
    const el = journey.current;
    const top = window.scrollY + el.getBoundingClientRect().top;
    window.scrollTo({ top: top + (el.offsetHeight - window.innerHeight) * (index / chapters.length + .025), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    setDetail(null);
  }

  async function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === 'pending') return;
    const email = new FormData(event.currentTarget).get('email');
    setStatus('pending');
    try {
      const response = await fetch('/api/newsletter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
      if (!response.ok) throw new Error('Subscription failed');
      setStatus('success');
    } catch { setStatus('error'); }
  }

  return <main className="atelier-page" id="aura-top">
    <a className="atelier-skip" href="#aura-invitation">Skip to launch signup</a>
    <section className="atelier-journey" ref={journey} aria-label="The Aura Nord story">
      <div className="atelier-stage">
        <div className="atelier-scene" aria-hidden="true"><AtelierScene paused={paused} chapter={chapter}/></div>
        <div className="atelier-shade" aria-hidden="true"/>
        <header className="atelier-header">
          <a className="atelier-brand" href="#aura-top" aria-label="Aura Nord home">aura nord<span>HIJABS · TURBANS · YOU</span></a>
          <p>beautifully yours, in every way.</p>
          <nav aria-label="Coming soon navigation"><button type="button" onClick={() => goToChapter(1)}>our story</button><a href="mailto:hello@auranord.com" className="atelier-contact">say hello <Arrow/></a><a className="atelier-invite-link" href="#aura-invitation">join the first chapter <Arrow/></a></nav>
        </header>

        <div className="atelier-launch"><span/> AURA NORD IS COMING SOON</div>

        <div className="atelier-narrative">
          {chapters.map((item, index) => <div className="atelier-copy" key={item.name} ref={el => { panels.current[index] = el; }} aria-hidden={chapter !== index} style={{ opacity: index === 0 ? 1 : 0 }}>
            {index === 0 ? <h1>{item.title}</h1> : <h2>{item.title}</h2>}
            <p>{item.text}</p>
            <a href="#aura-invitation" className="atelier-discover">{index === chapters.length - 1 ? 'Let me know when it begins' : 'Be part of the beginning'}<Arrow/></a>
          </div>)}
        </div>

        <div className="atelier-hotspots" aria-label="Explore the collection">
          <button type="button" className={`atelier-hotspot hotspot-hijab ${chapterProducts[chapter].hotspotClass}`} aria-label={chapterProducts[chapter].buttonLabel} aria-expanded={detail === chapter} aria-controls="atelier-product-note" onClick={() => setDetail(detail === chapter ? null : chapter)}><span>+</span><small>{chapterProducts[chapter].note}</small></button>
        </div>
        {activeProduct && detail === chapter && <aside className="atelier-product-note" id="atelier-product-note" aria-label={activeProduct.buttonLabel}>
          <button className="atelier-note-close" type="button" aria-label="Close collection preview" onClick={() => setDetail(null)}>×</button>
          <img src={activeProduct.image} alt={activeProduct.alt}/>
          <div><span className="atelier-product-color">{activeProduct.color}</span><h3>{activeProduct.title}</h3><small>{activeProduct.type}</small><p>{activeProduct.text}</p><a href={activeProduct.href} onClick={() => setDetail(null)}>{activeProduct.cta} <Arrow/></a></div>
        </aside>}

        <div className="atelier-scene-note"><span>AN AURA NORD REVERIE</span><p>{chapter === 0 ? <>A quiet moment.<br/>An everyday kind of beautiful.</> : chapter === 1 ? <>Out in the world.<br/>At home in yourself.</> : chapter === 2 ? <>Style has no single story.<br/>Make room for yours.</> : chapter === 3 ? <>Composed in navy.<br/>Confidence, ready to wear.</> : <>Warm light. Soft structure.<br/>A day shaped your way.</>}</p></div>
        <footer className="atelier-scene-footer"><button type="button" className="atelier-scroll" onClick={() => chapter < chapters.length - 1 ? goToChapter(chapter + 1) : document.getElementById('aura-invitation')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}><Arrow down/><span>scroll to feel the story</span></button><div className="atelier-chapters" aria-label="Story chapters">{chapters.map((item, index) => <button key={item.name} type="button" aria-current={chapter === index ? 'step' : undefined} aria-label={`Chapter ${index + 1}: ${item.name}`} onClick={() => goToChapter(index)}><img src={ATELIER_SCENES[index]} alt=""/><span>0{index + 1}</span>{item.name}</button>)}</div><button className="atelier-pause" type="button" onClick={() => setPaused(!paused)} aria-pressed={paused}>{paused ? 'resume motion' : 'pause motion'}<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">{paused ? <path d="m3 1 8 5-8 5z"/> : <path d="M2 1h2v10H2zm6 0h2v10H8z"/>}</svg></button></footer>
        <div className="atelier-progress" aria-hidden="true"><span ref={progressBar}/></div>
      </div>
    </section>

    <section className="atelier-invitation" id="aura-invitation">
      <div className="atelier-invitation-photo"><img src="/products/nordic-drape-hijab/ivory.webp" alt="The flowing ivory folds of an Aura Nord hijab" loading="lazy"/><span>For every woman.<br/>For every version of you.</span></div>
      <div className="atelier-invitation-copy"><span className="atelier-seal" aria-hidden="true">an.</span><h2>Some things<br/>are worth<br/><em>waiting for.</em></h2><p>Our first collection of hijabs and turbans is taking shape.<br/>Leave your email. We’ll save you a place at the beginning.</p><form onSubmit={subscribe} className="atelier-form"><label htmlFor="launch-email">Your email address</label><div><input id="launch-email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required disabled={status === 'pending' || status === 'success'}/><button disabled={status === 'pending' || status === 'success'}>{status === 'pending' ? 'Joining…' : status === 'success' ? 'You’re on the list' : 'Count me in'}<Arrow/></button></div><p role="status">{status === 'success' ? 'You’re part of the story. We’ll be in touch when we launch.' : status === 'error' ? 'That didn’t go through. Please try again.' : 'Only thoughtful updates. Unsubscribe whenever you like.'}</p></form><a className="atelier-back" href="#aura-top">Return to the moment <Arrow/></a></div>
    </section>
    <section className="atelier-gallery" aria-label="More Aura Nord images">
      <div className="atelier-gallery-copy">
        <span>MORE IMAGES FROM THE FIRST CHAPTER</span>
        <h2>More of the world<br/>that is <em>coming.</em></h2>
        <p>Editorial moments and product previews from the pieces shaping Aura Nord.</p>
      </div>
      <div className="atelier-gallery-grid">
        {comingSoonGallery.map((item) => <a key={item.image} className="atelier-gallery-card" href={item.href}>
          <img src={item.image} alt={item.alt} loading="lazy"/>
          <div><span>{item.eyebrow}</span><strong>{item.title}</strong></div>
        </a>)}
      </div>
    </section>
    <footer className="atelier-footer"><a className="atelier-brand" href="#aura-top">aura nord</a><p>Made for the way you choose to be.</p><span>© {new Date().getFullYear()} Aura Nord</span><a href="mailto:hello@auranord.com">say hello <Arrow/></a></footer>
  </main>;
}
