import { useMemo } from 'react';
import type { Insets } from '../../globe/camera';
import { useIsDesktop } from '../../lib/hooks';
import { useAppStore } from '../../state/store';
import { useStormCheck } from '../stormcheck/store';

/** Space covered by floating panels, in CSS px, so camera flights frame events in the open area. */
export const LAYOUT = {
  gutter: 12,
  topbar: 56,
  listWidth: 360,
  detailWidth: 392,
  mobileSheetPeek: 0.42,
} as const;

export function useGlobeInsets(): Insets {
  const desktop = useIsDesktop();
  // The storm check panel sits where the event panel does.
  const eventOpen = useAppStore((s) => s.selectedId != null);
  const stormOpen = useStormCheck((s) => s.open);
  const detailOpen = eventOpen || stormOpen;
  return useMemo(() => {
    if (!desktop) {
      const sheet = Math.round(window.innerHeight * LAYOUT.mobileSheetPeek);
      return { top: LAYOUT.topbar, right: 0, bottom: sheet, left: 0 };
    }
    return {
      top: LAYOUT.gutter,
      right: detailOpen ? LAYOUT.detailWidth + LAYOUT.gutter * 2 : 64,
      bottom: LAYOUT.gutter,
      left: LAYOUT.listWidth + LAYOUT.gutter * 2,
    };
  }, [desktop, detailOpen]);
}
