/**
 * v0.10.94 — the program's mark (the user's note on 0.10.92: "a page of
 * Shulchan Aruch in blocks"): a page with the two commentary halves in the
 * program's colours and the main text as the dark block in the middle.
 * The same drawing is build/icon.png and build/icon.ico.
 */
export const APP_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" rx="13" fill="#5A3414"/>
<rect x="13" y="6" width="38" height="52" rx="2.5" fill="#F4EAD5"/>
<rect x="33" y="11" width="13.5" height="42" fill="#A8895A"/>
<rect x="17.5" y="11" width="13.5" height="42" fill="#7D6526"/>
<rect x="24" y="19" width="16" height="26" fill="#22150C"/>
<rect x="31.6" y="11" width="0.8" height="42" fill="#F4EAD5" opacity="0.55"/>
</svg>`;

export function AppLogo({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="13" fill="#5A3414" />
      <rect x="13" y="6" width="38" height="52" rx="2.5" fill="#F4EAD5" />
      <rect x="33" y="11" width="13.5" height="42" fill="#A8895A" />
      <rect x="17.5" y="11" width="13.5" height="42" fill="#7D6526" />
      <rect x="24" y="19" width="16" height="26" fill="#22150C" />
      <rect x="31.6" y="11" width="0.8" height="42" fill="#F4EAD5" opacity="0.55" />
    </svg>
  );
}
