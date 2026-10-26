import {
  isAlert,
  isCyclone,
  isEarthquake,
  isNaturalEvent,
  isStormReport,
  type HazardEvent,
} from '@terra/shared';
import { AlertDetail } from './AlertDetail';
import { CycloneDetail } from './CycloneDetail';
import { NaturalEventDetail, StormReportDetail } from './OtherDetails';
import { QuakeDetail } from './QuakeDetail';

/** Picks the right panel for the kind of event. */
export function EventDetail({ event, onClose }: { event: HazardEvent; onClose: () => void }) {
  if (isEarthquake(event)) return <QuakeDetail event={event} onClose={onClose} />;
  if (isCyclone(event)) return <CycloneDetail event={event} onClose={onClose} />;
  if (isAlert(event)) return <AlertDetail event={event} onClose={onClose} />;
  if (isStormReport(event)) return <StormReportDetail event={event} onClose={onClose} />;
  if (isNaturalEvent(event)) return <NaturalEventDetail event={event} onClose={onClose} />;
  return null;
}
