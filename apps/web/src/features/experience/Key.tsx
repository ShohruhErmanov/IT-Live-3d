import { useExperienceStore } from '../../state/experience-store';

/** Key that does the same as the button; without a keyboard it would only confuse. */
export function Key({ children }: { children: string }) {
  const touch = useExperienceStore((s) => s.touch);
  if (touch) return null;
  return (
    <kbd aria-hidden="true" className="rounded-[0.3rem] border border-white/30 px-1.5 font-sans text-xs">
      {children}
    </kbd>
  );
}
