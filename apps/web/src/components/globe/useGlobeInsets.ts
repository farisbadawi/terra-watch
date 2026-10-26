import { useMemo } from 'react';
import type { Insets } from '../../globe/camera';
import { useIsDesktop } from '../../lib/hooks';
import { useAppStore } from '../../state/store';

/** Space covered by floating panels, in CSS px, so camera flights frame events in the open area. */
export const LAYOUT = {
  gutter: 16,
  topbar: 56,
  listWidth: 360,
  detailWidth: 400,
  mobileSheetPeek: 0.42,
} as const;

export function useGlobeInsets(): Insets {
  const desktop = useIsDesktop();
  const detailOpen = useAppStore((s) => s.selectedId != null);
  return useMemo(() => {
    if (!desktop) {
      const sheet = Math.round(window.innerHeight * LAYOUT.mobileSheetPeek);
      return { top: LAYOUT.topbar, right: 0, bottom: sheet, left: 0 };
    }
    return {
      top: LAYOUT.topbar + LAYOUT.gutter,
      right: detailOpen ? LAYOUT.detailWidth + LAYOUT.gutter * 2 : 0,
      bottom: 40,
      left: LAYOUT.listWidth + LAYOUT.gutter * 2,
    };
  }, [desktop, detailOpen]);
}
