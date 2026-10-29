import { useEffect } from 'react';
import { activeCamera } from '../globe/controller';
import { switchSurface } from './switchSurface';
import { useAppStore } from '../state/store';
import { initialView } from './region';
import type { HazardEvent } from '@terra/shared';

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/** Global single key shortcuts. Ignored while typing or when a popover is open. */
export function useShortcuts(events: readonly HazardEvent[]) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Command K works everywhere, even while typing.
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const st = useAppStore.getState();
        st.setPaletteOpen(!st.paletteOpen);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      // Our popovers handle their own Escape. (Cesium keeps a hidden role=dialog credits box, so match ours only.)
      // The palette is tracked by paletteOpen, so its closing animation never counts.
      const popoverOpen = [...document.querySelectorAll('[data-popover]')].some(
        (el) => !el.closest('[data-palette]') && el.getClientRects().length > 0,
      );
      const s = useAppStore.getState();
      const engine = activeCamera(s.surface);
      // Single keys belong to whatever is open on top (a lesson, the library, the palette, a
      // popover or menu): they never move the map behind it. Escape is theirs too.
      const dialogOpen =
        s.learn != null ||
        s.learnHubOpen ||
        s.paletteOpen ||
        [...document.querySelectorAll('[role="dialog"][aria-modal="true"], [role="menu"]')].some(
          // Cesium keeps a hidden attribution "dialog" in the page, and the palette counts
          // through paletteOpen (so its closing animation does not): only the rest count.
          (el) =>
            !el.closest('.cesium-widget, .cesium-credit-lightbox, [data-palette]') &&
            el.getClientRects().length > 0,
        );
      if (dialogOpen || (popoverOpen && e.key !== 'Escape')) return;

      switch (e.key) {
        case 'Escape':
          if (!popoverOpen && s.selectedId) s.select(null);
          return;
        case '1':
          s.setMode('explorer');
          return;
        case '2':
          s.setMode('meteorologist');
          return;
        case '/':
          if (popoverOpen) return;
          e.preventDefault();
          s.setPaletteOpen(true);
          return;
        case 'l':
        case 'L':
          s.setLearnHubOpen(true);
          return;
        case 't':
        case 'T':
          s.setTheme(s.theme === 'dark' ? 'light' : 'dark');
          return;
        case '+':
        case '=':
          engine?.zoom(1);
          return;
        case '-':
        case '_':
          engine?.zoom(-1);
          return;
        case 'm':
        case 'M':
          switchSurface('map');
          return;
        case 'g':
        case 'G':
          switchSurface('globe');
          return;
        case 'n':
        case 'N':
          engine?.resetNorth();
          return;
        case '0':
          engine?.resetView(initialView());
          return;
        case 'j':
        case 'k': {
          if (!events.length) return;
          const index = events.findIndex((ev) => ev.id === s.selectedId);
          const next =
            index === -1
              ? 0
              : Math.min(events.length - 1, Math.max(0, index + (e.key === 'j' ? 1 : -1)));
          const target = events[next];
          if (target) s.select(target.id, { fly: true });
          return;
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [events]);
}
