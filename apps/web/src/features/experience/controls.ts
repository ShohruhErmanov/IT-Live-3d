/** Shared looks of the panels and buttons over the picture. */
export const PANEL = 'rounded-panel border border-white/10 bg-surface-1/90 shadow-lg backdrop-blur-sm';

const BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 text-sm font-medium transition-colors duration-(--duration-fast)';
export const PRIMARY = `${BUTTON} bg-brand-600 text-white hover:bg-brand-700`;
export const SECONDARY = `${BUTTON} border border-on-surface-muted/40 hover:bg-surface-2`;
