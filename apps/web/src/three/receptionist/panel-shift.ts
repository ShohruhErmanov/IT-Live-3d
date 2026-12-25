/** Sizes of the conversation panel (Receptionist.tsx): a column on wide screens, a sheet at the bottom of phones. */
const COLUMN_PX = 416;
const SHEET_BELOW_PX = 640;
const SHEET_SHARE = 0.62;
/** Part of the height that the card of the tour covers at the bottom: at a stop, and on the way there. */
const CARD_SHARE = { stop: 0.36, way: 0.2 } as const;
export type TourCard = keyof typeof CARD_SHARE | null;

/** Shape of the part of the picture that stays free when the conversation is opened; it can be opened at any time. */
export function freeAspect(width: number, height: number): number {
  return (width < SHEET_BELOW_PX ? width : width - COLUMN_PX) / height;
}

/** Pixels by which the picture moves to the left and up so that its centre lies in the free part of the screen. */
export function panelShift(
  width: number,
  height: number,
  { chat, card }: { chat: boolean; card: TourCard },
): { x: number; y: number } {
  const sheet = chat && width < SHEET_BELOW_PX;
  const covered = sheet ? SHEET_SHARE : card ? CARD_SHARE[card] : 0;
  return { x: chat && !sheet ? COLUMN_PX / 2 : 0, y: Math.round((height * covered) / 2) };
}
