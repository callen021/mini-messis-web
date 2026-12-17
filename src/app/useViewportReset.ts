import { useEffect } from 'react';

/** Everything that can bring up the keyboard. */
const isField = (el: EventTarget | null): el is HTMLElement =>
  el instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);

/**
 * Put the window back at the top. Unconditional (D112): the app shell never scrolls the document
 * on purpose (D110), and on iOS the visual viewport can stay offset while the window reports no
 * scroll at all, which only a scrollTo clears.
 */
export function resetViewport(): void {
  window.scrollTo(0, 0);
  if (document.documentElement.scrollTop) document.documentElement.scrollTop = 0;
  if (document.body.scrollTop) document.body.scrollTop = 0;
}

/**
 * iOS keyboard fix for the installed app (D111): to reveal a focused field, iOS scrolls the
 * document even though the body is overflow: hidden, and leaves that offset in place when the
 * keyboard closes. Fixed elements then sit that many pixels too high, with the page background
 * showing under the tab bar. So whenever a field loses focus, and whenever the visual viewport is
 * back to full height (the keyboard is gone), the window goes back to the top. Nothing happens
 * while the keyboard is up, so iOS can still scroll a field into view while typing; focus moving
 * from one field straight to another is left alone too (D112), so the page never jumps mid-form.
 * A route change resets as well (see useMainScroll), and a closing sheet blurs its field first,
 * so a form that unmounts on submit still takes this path.
 *
 * The bar came back off the bottom once more (D150) with nothing in the shell changed, so a field
 * losing focus is not the only way the document ends up moved. Since nothing in the app ever
 * scrolls the document on purpose, the window is also put back whenever it could have moved and no
 * field has the focus (no keyboard to make room for): when the app starts, comes back to the
 * front or is shown again, when the window is resized or turned, when the document itself
 * scrolls, and after every touch. A stray offset then lasts until the next tap at most.
 */
export function useViewportReset(): void {
  useEffect(() => {
    const timers = new Set<number>();
    const later = (ms: number) => {
      const t = window.setTimeout(() => {
        timers.delete(t);
        resetViewport();
      }, ms);
      timers.add(t);
    };
    const onFocusOut = (e: FocusEvent) => {
      if (!isField(e.target)) return;
      // the keyboard stays up when another field takes the focus: nothing to put back yet
      if (isField(e.relatedTarget)) return;
      // once right away, once after the keyboard's closing animation
      later(60);
      later(400);
    };
    const vv = window.visualViewport;
    const onViewport = () => {
      // the keyboard is closed when the visual viewport is (nearly) the whole layout viewport
      if (vv && vv.height >= window.innerHeight - 40 && (vv.offsetTop || window.scrollY)) resetViewport();
    };
    // the catch-all (D150): never while a field has the focus, so the keyboard keeps its room
    const settle = () => {
      if (isField(document.activeElement)) return;
      resetViewport();
    };
    const settleSoon = () => {
      settle();
      // iOS finishes its own adjustment a moment after the event
      const t = window.setTimeout(() => {
        timers.delete(t);
        settle();
      }, 300);
      timers.add(t);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') settleSoon();
    };
    settleSoon();
    document.addEventListener('focusout', onFocusOut, true);
    vv?.addEventListener('resize', onViewport);
    vv?.addEventListener('scroll', onViewport);
    window.addEventListener('pageshow', settleSoon);
    window.addEventListener('resize', settleSoon);
    window.addEventListener('orientationchange', settleSoon);
    window.addEventListener('scroll', settle, { passive: true });
    document.addEventListener('visibilitychange', onVisible);
    document.addEventListener('touchend', settle, { passive: true, capture: true });
    return () => {
      document.removeEventListener('focusout', onFocusOut, true);
      vv?.removeEventListener('resize', onViewport);
      vv?.removeEventListener('scroll', onViewport);
      window.removeEventListener('pageshow', settleSoon);
      window.removeEventListener('resize', settleSoon);
      window.removeEventListener('orientationchange', settleSoon);
      window.removeEventListener('scroll', settle);
      document.removeEventListener('visibilitychange', onVisible);
      document.removeEventListener('touchend', settle, { capture: true });
      for (const t of timers) window.clearTimeout(t);
    };
  }, []);
}
