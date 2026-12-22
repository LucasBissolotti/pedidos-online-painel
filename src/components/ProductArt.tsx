import type { ArtKind } from '@/domain/types';

/** Ilustrações simples em SVG: a demonstração não usa fotos de terceiros. */
const ART: Record<ArtKind, React.ReactNode> = {
  cake: (
    <>
      <rect x="14" y="30" width="36" height="20" rx="4" fill="#8a5236" />
      <path d="M14 34c0-4 2-6 6-6h24c4 0 6 2 6 6v2c-3 0-3 4-6 4s-3-4-6-4-3 4-6 4-3-4-6-4-3 4-6 4-3-4-6-4Z" fill="#4b2a1c" />
      <circle cx="32" cy="23" r="5" fill="#d9395f" />
      <path d="M32 18c1-4 4-5 6-5" stroke="#3f7d4a" strokeWidth="2" fill="none" />
    </>
  ),
  'carrot-cake': (
    <>
      <path d="M10 33h44v15a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4Z" fill="#eb9a3c" />
      <path d="M10 37c0-6 3-9 9-9h26c6 0 9 3 9 9-4 0-3 6-7 6s-3-5-8-5-4 4-9 4-5-4-10-4-6 3-10-1Z" fill="#4b2a1c" />
      <path d="M22 24l20-8c2 5-3 10-20 8Z" fill="#f07a1a" />
      <path d="M41 17c1-5 4-7 8-7M41 17c4-2 8-1 10 1" stroke="#3f7d4a" strokeWidth="2.500" strokeLinecap="round" fill="none" />
    </>
  ),
  pie: (
    <>
      <path d="M10 40h44l-5 11H15Z" fill="#c98d4a" />
      <path d="M11 40c2-6 7-5 9-10 3 3 7-3 12-8 5 5 9 11 12 8 2 5 7 4 9 10Z" fill="#fff3d6" />
      <path d="M26 29c3-2 5-4 6-6 1 2 3 4 6 6" stroke="#d9a04f" strokeWidth="2" fill="none" />
    </>
  ),
  candy: (
    <>
      {[[22, 26], [42, 26], [32, 43]].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <path d={`M${x! - 11} ${y! + 3}h22l-3 8h-16Z`} fill="#f2b8c6" />
          <circle cx={x} cy={y} r="9" fill="#5a3222" />
          <circle cx={x! - 3} cy={y! - 3} r="1.4" fill="#c99a7a" />
          <circle cx={x! + 3} cy={y! + 1} r="1.4" fill="#c99a7a" />
        </g>
      ))}
    </>
  ),
  cupcake: (
    <>
      <path d="M18 36h28l-4 17H22Z" fill="#e58aa2" />
      <path d="M26 38l2 14M32 38v14M38 38l-2 14" stroke="#c4627d" strokeWidth="2" />
      <path d="M16 37c-2-7 4-11 8-10 0-6 4-9 8-9s8 3 8 9c4-1 10 3 8 10Z" fill="#fff0cf" />
      <circle cx="32" cy="16" r="4" fill="#d9395f" />
    </>
  ),
  brownie: (
    <>
      <path d="M13 28l20-8 18 8-20 9Z" fill="#7a4327" />
      <path d="M13 28v14l18 9V37ZM31 37v14l20-9V28Z" fill="#54291a" />
      <circle cx="27" cy="27" r="3" fill="#d9a873" />
      <circle cx="39" cy="28" r="2.500" fill="#d9a873" />
    </>
  ),
  coffee: (
    <>
      <path d="M16 28h28v10a14 14 0 0 1-28 0Z" fill="#fff" />
      <path d="M44 31h3a6 6 0 0 1 0 12h-4" stroke="#fff" strokeWidth="4" fill="none" />
      <ellipse cx="30" cy="29" rx="12" ry="3" fill="#6b3f26" />
      <path d="M24 22c-3-4 3-5 0-9M34 22c-3-4 3-5 0-9" stroke="#8a6a58" strokeWidth="2" fill="none" />
      <rect x="12" y="52" width="38" height="3" rx="1.500" fill="#b9a99d" />
    </>
  ),
  juice: (
    <>
      <path d="M19 18h26l-4 35H23Z" fill="#fff" opacity="0.8" />
      <path d="M21 28h22l-3 23H24Z" fill="#f59e1b" />
      <path d="M36 30 44 9" stroke="#d9395f" strokeWidth="3" />
      <circle cx="19" cy="20" r="8" fill="#ffb938" />
      <circle cx="19" cy="20" r="5" fill="#ffd67a" />
    </>
  ),
  burger: (
    <>
      <path d="M12 29c0-10 9-14 20-14s20 4 20 14Z" fill="#d9953f" />
      <path d="M22 21h2M32 19h2M41 22h2" stroke="#fff1cf" strokeWidth="2.500" strokeLinecap="round" />
      <path d="M11 33c4-3 6 2 10 0s6 2 11 0 7 2 11 0 7-1 10 0" stroke="#4f8a3c" strokeWidth="4" fill="none" />
      <path d="M13 36h38l-6 6-5-4H13Z" fill="#f7c331" />
      <rect x="12" y="39" width="40" height="7" rx="3.500" fill="#6e3820" />
      <path d="M13 48h38c0 4-3 6-7 6H20c-4 0-7-2-7-6Z" fill="#d9953f" />
    </>
  ),
  fries: (
    <>
      {[18, 24, 30, 36, 42].map((x, i) => (
        <rect key={x} x={x} y={i % 2 ? 12 : 18} width="5" height="28" rx="2" fill="#f7c331" transform={`rotate(${(i - 2) * 6} ${x + 2} 40)`} />
      ))}
      <path d="M15 32c5 6 29 6 34 0l-5 22H20Z" fill="#c8341f" />
    </>
  ),
  rings: (
    <>
      <circle cx="24" cy="36" r="11" fill="none" stroke="#d99a3d" strokeWidth="6" />
      <circle cx="41" cy="40" r="10" fill="none" stroke="#c4812a" strokeWidth="6" />
      <circle cx="35" cy="24" r="10" fill="none" stroke="#e8ae52" strokeWidth="6" />
    </>
  ),
  soda: (
    <>
      <rect x="21" y="14" width="22" height="40" rx="5" fill="#c8341f" />
      <rect x="23" y="11" width="18" height="4" rx="2" fill="#aab2b8" />
      <rect x="23" y="53" width="18" height="3" rx="1.500" fill="#aab2b8" />
      <path d="M21 36c7-6 15 6 22 0v8c-7 6-15-6-22 0Z" fill="#fff" />
    </>
  ),
  water: (
    <>
      <path d="M27 9h10v7c6 4 7 8 7 14v20a5 5 0 0 1-5 5H25a5 5 0 0 1-5-5V30c0-6 1-10 7-14Z" fill="#bfe3f5" />
      <rect x="27" y="7" width="10" height="5" rx="2" fill="#2e7cb0" />
      <rect x="20" y="33" width="24" height="12" fill="#2e7cb0" />
    </>
  ),
  box: (
    <>
      <path d="M12 26l20-10 20 10-20 10Z" fill="#e2b77c" />
      <path d="M12 26v20l20 10V36ZM32 36v20l20-10V26Z" fill="#c99456" />
      <path d="M22 21l20 10v8" stroke="#8a5a2b" strokeWidth="3" fill="none" />
    </>
  ),
};

export function ProductArt({ art }: { art: ArtKind }) {
  return (
    <span className="product-art" data-art={art} aria-hidden="true">
      <svg viewBox="0 0 64 64">{ART[art]}</svg>
    </span>
  );
}
