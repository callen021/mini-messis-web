import { useEffect, useState } from 'react';
import { Footer, Group, Row, Section } from '@/components/List';
import { Page } from '@/components/Page';
import { screenProblem, type ScreenReading } from './screenCheck';

function read(): ScreenReading {
  const nav = navigator as Navigator & { standalone?: boolean };
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
  document.body.appendChild(probe);
  const insetBottom = parseFloat(getComputedStyle(probe).paddingBottom) || 0;
  const insetTop = parseFloat(getComputedStyle(probe).paddingTop) || 0;
  const page = document.querySelector('.app-main');
  probe.remove();
  const bar = document.querySelector('.tabbar:not(.top)');
  return {
    installed: nav.standalone === true || window.matchMedia('(display-mode: standalone)').matches,
    inner: window.innerHeight,
    screen: window.screen.height,
    visual: Math.round(window.visualViewport?.height ?? window.innerHeight),
    offsetTop: Math.round(window.visualViewport?.offsetTop ?? 0),
    scrollY: Math.round(window.scrollY),
    insetTop,
    insetBottom,
    pageBottom: page ? Math.round(page.getBoundingClientRect().bottom) : null,
    barBottom: bar ? Math.round(bar.getBoundingClientRect().bottom) : null,
    portrait: window.innerHeight >= window.innerWidth,
  };
}

/**
 * Settings → Screen check (D150). The installed iPhone app is the one place the bottom bar has
 * come off the bottom edge, and nothing can test that mode automatically: this page says, on the
 * phone itself, whether the bar is on the edge and, when it is not, which of the three known ways
 * it is off, with the numbers to pass on.
 */
export function ScreenCheckPage() {
  const [r, setR] = useState<ScreenReading>(read);
  useEffect(() => {
    const t = window.setInterval(() => setR(read()), 500);
    return () => window.clearInterval(t);
  }, []);
  const problem = screenProblem(r);
  const numbers = [
    `window ${r.inner}`,
    `screen ${r.screen}`,
    `visible ${r.visual}`,
    `shift ${Math.max(r.scrollY, r.offsetTop)}`,
    `bar ${r.barBottom ?? 'none'}`,
    `page ${r.pageBottom ?? 'none'}`,
    `inset ${r.insetBottom}`,
    `top ${r.insetTop}`,
  ].join(' · ');
  return (
    <Page title="Screen check" back={{ to: '/settings', label: 'Settings' }}>
      <Section>Bottom bar</Section>
      <Group>
        <Row
          label={problem ? 'Not right yet' : 'The bar is on the bottom edge'}
          detail={
            problem ??
            'Its background runs to the bottom of the screen, with the icons above the home indicator.'
          }
          icon={problem ? '⚠️' : '✅'}
        />
        <Row label={r.installed ? 'Installed app' : 'In the browser'} detail={numbers} />
      </Group>
      <Footer>
        {r.installed
          ? 'If the bar ever sits above the bottom of the screen, open this page and send your coach or the developer the line of numbers.'
          : 'This check is for the app installed to the Home Screen. In Safari, tap Share → Add to Home Screen, then open it from there.'}
      </Footer>
    </Page>
  );
}
