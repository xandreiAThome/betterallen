import { reducedMotion } from './reduced-motion';

const REVEAL_MS = 500;

/**
 * Fade and rise `[data-reveal]` elements once, on first view (#38).
 *
 * - `data-reveal`: the distance in pixels; `data-reveal-ms`: the
 *   duration.
 * - `data-reveal-stagger` / `data-reveal-delay` on a parent: the
 *   delay between, and before, elements that appear together.
 *
 * Only elements below the viewport are hidden first, so nothing
 * flashes and a failed script hides nothing.
 */
export function initReveals(doc: Document = document): void {
  const win = doc.defaultView;
  if (!win || reducedMotion(win).matches) return;
  const pending = [
    ...doc.querySelectorAll<HTMLElement>('[data-reveal]'),
  ].filter(el => el.getBoundingClientRect().top >= win.innerHeight);
  if (pending.length === 0) return;

  const observer = new IntersectionObserver(entries => {
    const shownPerGroup = new Map<HTMLElement | null, number>();
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      const el = target as HTMLElement;
      observer.unobserve(el);
      const group = el.closest<HTMLElement>('[data-reveal-stagger]');
      const position = shownPerGroup.get(group) ?? 0;
      shownPerGroup.set(group, position + 1);
      const stagger = Number(group?.dataset.revealStagger ?? 0);
      el.removeAttribute('data-reveal-pending');
      // The preference can change after the page loads.
      if (reducedMotion(win).matches) continue;
      el.animate(
        [
          {
            opacity: 0,
            transform: `translateY(${Number(el.dataset.reveal)}px)`,
          },
          { opacity: 1, transform: 'none' },
        ],
        {
          duration: Number(el.dataset.revealMs ?? REVEAL_MS),
          delay: Number(group?.dataset.revealDelay ?? 0) + position * stagger,
          easing: 'ease-out',
          fill: 'backwards',
        }
      );
    }
  });
  for (const el of pending) {
    el.setAttribute('data-reveal-pending', '');
    observer.observe(el);
  }
}
