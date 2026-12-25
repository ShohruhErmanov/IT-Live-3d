/** Somebody who is led keeps this distance to the guide. */
const KEEP_M = 1.1;
/** The guide leads once she is this far in front on the common way. */
const LEAD_M = 0.6;
/** Further away than this the guide is on her way from somewhere else; the visitor then simply goes ahead. */
const TOGETHER_M = 8;

const share = (value: number) => Math.min(1, Math.max(0, value));

/**
 * How far the guide is in front of the visitor on the common way. Their places at the stop are up to four metres apart;
 * `guideExtra` is how much longer the way to her place is.
 */
export const guideLead = (visitorRemaining: number, guideRemaining: number, guideExtra: number): number =>
  visitorRemaining - (guideRemaining - guideExtra);

/** Share of the walking speed for a visitor who is led: she goes first, the visitor does not tread on her heels. */
export function followingSpeed(way: {
  distance: number;
  /** See `guideLead`. */
  lead: number;
  guideRemaining: number;
  /** She has room to get past; a narrow corridor or a doorway is no place to wait. */
  canBePassed: boolean;
}): number {
  const { distance, lead, guideRemaining, canBePassed } = way;
  if (guideRemaining < 0.3 || distance > TOGETHER_M) return 1;
  if (lead < LEAD_M) return canBePassed ? 0 : 1;
  return share((distance - KEEP_M) / 0.9);
}
