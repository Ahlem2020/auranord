'use client';

import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AnimatedLogo } from './animated-logo';
import { AtelierScene, ATELIER_SCENES } from './atelier-scene';

const chapters = [
  { name: 'The feeling', title: <>A softer way<br/>to be <em>you.</em></>, text: 'Hijabs & turbans for every woman.\nA new world of Aura Nord, coming soon.' },
  { name: 'Your rhythm', title: <>A little twist.<br/>Entirely <em>you.</em></>, text: 'A coffee, a conversation, a favorite turban.\nStyle that belongs to your everyday.' },
  { name: 'Your way', title: <>Every age.<br/>Every way of <em>being.</em></>, text: 'In your hair, around your neck, worn your way.\nFor self-expression, for comfort, for you.' },
  { name: 'Your chapter', title: <>Quiet confidence.<br/>Beautifully <em>composed.</em></>, text: 'A sculptural bow. A deep navy sheen.\nReady in a moment, yours all day.' },
  { name: 'Your light', title: <>Warmth in<br/>every <em>fold.</em></>, text: 'Cocoa satin, softly gathered.\nA turban made for wherever the day takes you.' },
];

function Arrow({ down = false }: { down?: boolean }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true" style={down ? { transform: 'rotate(90deg)' } : undefined}><path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.3"/></svg>;
}

export function ComingSoon() {
  const journey = useRef<HTMLElement>(null);
  const progressBar = useRef<HTMLSpanElement>(null);
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const [chapter, setChapter] = useState(0);
  const [paused, setPaused] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [status, setStatus] = useState<'idle' | 'pending' | 'success' | 'error'>('idle');
  useEffect(() => {
    if (!waitlistOpen) return;
    const modal = dialog.current;
    if (!modal) return;
    const previousOverflow = document.body.style.overflow;
    modal.showModal();
    document.body.style.overflow = 'hidden';
    return () => { modal.close(); document.body.style.overflow = previousOverflow; };
  }, [waitlistOpen]);

  useEffect(() => {
    let frame = 0;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      frame = 0;
      const el = journey.current;
      if (!el) return;
      const distance = Math.max(1, el.offsetHeight - window.innerHeight);
      const p = Math.max(0, Math.min(1, -el.getBoundingClientRect().top / distance));
      const current = Math.min(chapters.length - 1, Math.floor(p * chapters.length));
      setChapter(current);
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
  }

  async function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === 'pending') return;
    const email = new FormData(event.currentTarget).get('email');
    setStatus('pending');
    try {
      const response = await fetch('/api/newsletter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
      if (!response.ok) throw new Error('Subscription failed');
      const result = await response.json() as { confirmationSent?: boolean };
      setConfirmationSent(result.confirmationSent === true);
      setStatus('success');
    } catch { setStatus('error'); }
  }

  return <main className="atelier-page" id="aura-top">
    <button className="atelier-skip" type="button" onClick={() => setWaitlistOpen(true)}>Join the waitlist</button>
    <section className="atelier-journey" ref={journey} aria-label="The Aura Nord story">
      <div className="atelier-stage">
        <div className="atelier-scene" aria-hidden="true"><AtelierScene paused={paused || waitlistOpen} chapter={chapter}/></div>
        <div className="atelier-shade" aria-hidden="true"/>
        <header className="atelier-header">
          <a className="atelier-brand" href="#aura-top" aria-label="Aura Nord home"><AnimatedLogo className="atelier-logo"/><strong className="atelier-brand-name">Aura Nord</strong><span>HIJABS · TURBANS</span></a>
          <p>beautifully yours, in every way.</p>
          <nav aria-label="Coming soon navigation"><button type="button" onClick={() => goToChapter(1)}>our story</button><a href="mailto:hello@auranord.com" className="atelier-contact">say hello <Arrow/></a><button type="button" className="atelier-invite-link" onClick={() => setWaitlistOpen(true)}>Join the waitlist <Arrow/></button></nav>
        </header>

        <div className="atelier-launch"><span/> AURA NORD IS COMING SOON</div>

        <div className="atelier-narrative">
          {chapters.map((item, index) => <div className="atelier-copy" key={item.name} ref={el => { panels.current[index] = el; }} aria-hidden={chapter !== index} style={{ opacity: index === 0 ? 1 : 0 }}>
            {index === 0 ? <h1>{item.title}</h1> : <h2>{item.title}</h2>}
            <p>{item.text}</p>
            <button type="button" onClick={() => setWaitlistOpen(true)} className="atelier-discover">{index === chapters.length - 1 ? 'Let me know when it begins' : 'Join the waitlist'}<Arrow/></button>
          </div>)}
        </div>

        <div className="atelier-scene-note"><span>AN AURA NORD REVERIE</span><p>{chapter === 0 ? <>A quiet moment.<br/>An everyday kind of beautiful.</> : chapter === 1 ? <>Out in the world.<br/>At home in yourself.</> : chapter === 2 ? <>Style has no single story.<br/>Make room for yours.</> : chapter === 3 ? <>Composed in navy.<br/>Confidence, ready to wear.</> : <>Warm light. Soft structure.<br/>A day shaped your way.</>}</p></div>
        <footer className="atelier-scene-footer"><button type="button" className="atelier-scroll" onClick={() => chapter < chapters.length - 1 ? goToChapter(chapter + 1) : setWaitlistOpen(true)}><Arrow down/><span>scroll to feel the story</span></button><div className="atelier-chapters" aria-label="Story chapters">{chapters.map((item, index) => <button key={item.name} type="button" aria-current={chapter === index ? 'step' : undefined} aria-label={`Chapter ${index + 1}: ${item.name}`} onClick={() => goToChapter(index)}><img src={ATELIER_SCENES[index]} alt=""/><span>0{index + 1}</span>{item.name}</button>)}</div><button className="atelier-pause" type="button" onClick={() => setPaused(!paused)} aria-pressed={paused}>{paused ? 'resume motion' : 'pause motion'}<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">{paused ? <path d="m3 1 8 5-8 5z"/> : <path d="M2 1h2v10H2zm6 0h2v10H8z"/>}</svg></button></footer>
        <div className="atelier-progress" aria-hidden="true"><span ref={progressBar}/></div>
      </div>
    </section>

    <dialog ref={dialog} className="atelier-waitlist-modal" aria-labelledby="waitlist-title" onCancel={() => setWaitlistOpen(false)} onClose={() => setWaitlistOpen(false)} onClick={event => { if (event.target === event.currentTarget) setWaitlistOpen(false); }}>
      <div className="atelier-invitation">
      <button type="button" className="atelier-modal-close" aria-label="Close waitlist" onClick={() => setWaitlistOpen(false)}><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16" stroke="currentColor" strokeWidth="1.5"/></svg></button>
      <div className="atelier-invitation-photo"><img src="/coming-soon/signup-model.avif" alt="Model in an ivory suit wearing a flowing sage and cream scarf" loading="lazy"/><span>For every woman.<br/>For every version of you.</span></div>
      <div className="atelier-invitation-copy"><a className="atelier-seal" href="#aura-top" onClick={() => setWaitlistOpen(false)} aria-label="Aura Nord home"><AnimatedLogo className="atelier-logo"/></a><h2 id="waitlist-title">Some things<br/>are worth<br/><em>waiting for.</em></h2><p>Our first collection of hijabs and turbans is taking shape.<br/>Leave your email. We’ll save you a place at the beginning.</p><form onSubmit={subscribe} className="atelier-form"><label htmlFor="launch-email">Your email address</label><div><input id="launch-email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required disabled={status === 'pending' || status === 'success'}/><button disabled={status === 'pending' || status === 'success'}>{status === 'pending' ? 'Joining…' : status === 'success' ? 'You’re on the list' : 'Join the waitlist'}<Arrow/></button></div><p role="status">{status === 'success' ? confirmationSent ? 'You’re on the waitlist. Your confirmation email has been sent—please check your inbox or spam folder.' : 'You’re on the waitlist. Your confirmation email is delayed; your place is saved.' : status === 'error' ? 'That didn’t go through. Please try again.' : 'Only thoughtful updates. Unsubscribe whenever you like.'}</p></form><button type="button" className="atelier-back" onClick={() => setWaitlistOpen(false)}>Return to the story <Arrow/></button></div>
      </div>
    </dialog>
  </main>;
}
