import { useEffect, useState } from 'react';
import { useLocation } from '@tanstack/react-router';

/** Keep both public floating controls clear of the rendered enrollment bar. */
export function useFloatingBottomInset() {
  const pathname = useLocation({ select: location => location.pathname });
  const [inset, setInset] = useState(0);

  useEffect(() => {
    let bar: Element | null = null;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const height = bar?.getBoundingClientRect().height ?? 0;
      setInset(previous => previous === height ? previous : height);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const resize = new ResizeObserver(schedule);
    const findBar = () => {
      const next = document.querySelector('[data-mobile-enroll-bar]');
      if (next !== bar) {
        resize.disconnect();
        bar = next;
        if (bar) resize.observe(bar);
      }
      schedule();
    };
    const mutations = new MutationObserver(records => {
      // Chat messages, timers and decorative updates cannot change the bar.
      if (!bar?.isConnected || records.some(record =>
        [...record.addedNodes, ...record.removedNodes].some(node => node instanceof Element &&
          (node.matches('[data-mobile-enroll-bar]') || node.querySelector('[data-mobile-enroll-bar]')))
      )) findBar();
    });
    mutations.observe(document.body, { childList: true, subtree: true });
    findBar();
    return () => { resize.disconnect(); mutations.disconnect(); cancelAnimationFrame(frame); };
  }, [pathname]);

  return inset;
}