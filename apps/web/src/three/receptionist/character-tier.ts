import type { QualityTier } from '../../state/experience-store';

/** Network Information API; Safari and Firefox do not have it. */
interface Connection {
  saveData?: boolean;
  effectiveType?: string;
}

/** The light model is a third smaller; on a slow or metered connection it is worth more than detail. */
export function characterTier(tier: QualityTier, connection = browserConnection()): QualityTier {
  const slow = connection?.saveData === true || /2g|3g/.test(connection?.effectiveType ?? '');
  return slow ? 'mobile' : tier;
}

const browserConnection = () =>
  typeof navigator === 'undefined'
    ? undefined
    : (navigator as Navigator & { connection?: Connection }).connection;
