'use client';

import { useEffect } from 'react';
import type { RefObject } from 'react';

/** Keep the two horizontal viewports aligned while the document owns vertical scrolling. */
export function useComparisonScroll(
  containerRef: RefObject<HTMLDivElement | null>,
  active: boolean,
) {
  useEffect(() => {
    const container = containerRef.current;
    if (!active || !container) return;
    const header = container.querySelector<HTMLElement>(
      '.comparison-sticky-heading [data-slot="table-container"]',
    );
    const body = container.querySelector<HTMLElement>(
      '.comparison-specs [data-slot="table-container"]',
    );
    const navigation = document.querySelector<HTMLElement>('.topbar');
    const stickyHeading = container.querySelector<HTMLElement>(
      '.comparison-sticky-heading',
    );
    if (!header || !body || !stickyHeading) return;

    const updateSizes = () => {
      const top = navigation?.getBoundingClientRect().height ?? 0;
      container.style.setProperty('--comparison-sticky-top', `${top}px`);
      container.style.setProperty(
        '--comparison-heading-height',
        `${stickyHeading.getBoundingClientRect().height}px`,
      );
      header.scrollLeft = body.scrollLeft;
    };
    const syncHeader = () => {
      if (header.scrollLeft !== body.scrollLeft)
        header.scrollLeft = body.scrollLeft;
    };
    const syncBody = () => {
      if (body.scrollLeft !== header.scrollLeft)
        body.scrollLeft = header.scrollLeft;
    };
    header.addEventListener('scroll', syncBody, { passive: true });
    body.addEventListener('scroll', syncHeader, { passive: true });
    const observer = new ResizeObserver(updateSizes);
    observer.observe(container);
    observer.observe(stickyHeading);
    if (navigation) observer.observe(navigation);
    updateSizes();

    return () => {
      observer.disconnect();
      header.removeEventListener('scroll', syncBody);
      body.removeEventListener('scroll', syncHeader);
    };
  }, [active, containerRef]);
}
