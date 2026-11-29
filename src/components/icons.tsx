import type { ReactNode, SVGProps } from "react";

type Props = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: Props & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export const HomeIcon = (p: Props) => (
  <Icon {...p}><path d="M3 11l9-8 9 8" /><path d="M5 9.5V21h14V9.5" /><path d="M10 21v-6h4v6" /></Icon>
);
export const BookOpenIcon = (p: Props) => (
  <Icon {...p}><path d="M12 6c-2-1.5-5-2-9-2v15c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2z" /><path d="M12 6v15" /></Icon>
);
export const WordsIcon = (p: Props) => (
  <Icon {...p}><path d="M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" /><path d="M4 18a2 2 0 0 1 2-2h13" /><path d="M9 8h6" /></Icon>
);
export const UserIcon = (p: Props) => (
  <Icon {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></Icon>
);
export const SearchIcon = (p: Props) => (
  <Icon {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></Icon>
);
export const MenuIcon = (p: Props) => (
  <Icon {...p}><path d="M4 6h16" /><path d="M4 12h10" /><path d="M4 18h16" /></Icon>
);
export const CaretIcon = (p: Props) => (
  <Icon {...p}><path d="M6 9l6 6 6-6" /></Icon>
);
export const CloseIcon = (p: Props) => (
  <Icon {...p}><path d="M6 6l12 12" /><path d="M18 6L6 18" /></Icon>
);
export const ArrowRightIcon = (p: Props) => (
  <Icon {...p}><path d="M4 12h16" /><path d="M14 6l6 6-6 6" /></Icon>
);
export const ArrowLeftIcon = (p: Props) => (
  <Icon {...p}><path d="M20 12H4" /><path d="M10 6l-6 6 6 6" /></Icon>
);
export const BookmarkIcon = ({ filled, ...p }: Props & { filled?: boolean }) => (
  <Icon {...p} fill={filled ? "currentColor" : "none"}><path d="M6 3h12v18l-6-4-6 4z" /></Icon>
);
export const CheckIcon = (p: Props) => (
  <Icon {...p}><path d="M4 12l5 5L20 6" /></Icon>
);
export const PanelIcon = (p: Props) => (
  <Icon {...p}><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16" /></Icon>
);
export const RepeatIcon = (p: Props) => (
  <Icon {...p}><path d="M4 12a8 8 0 0 1 14-5.3L20 9" /><path d="M20 4v5h-5" /><path d="M20 12a8 8 0 0 1-14 5.3L4 15" /><path d="M4 20v-5h5" /></Icon>
);
export const LogoutIcon = (p: Props) => (
  <Icon {...p}><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="M9 8l-4 4 4 4" /><path d="M5 12h11" /></Icon>
);
export const SpeakerIcon = (p: Props) => (
  <Icon {...p}><path d="M11 5L6 9H3v6h3l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" /></Icon>
);
export const CardsIcon = (p: Props) => (
  <Icon {...p}><rect x="8" y="3" width="12" height="16" rx="2" /><path d="M16 21H6a2 2 0 0 1-2-2V7" /><path d="M14 8.5l-2 2.5 2 2.5 2-2.5z" /></Icon>
);
export const SortIcon = (p: Props) => (
  <Icon {...p}><path d="M4 7h16" /><path d="M7 12h10" /><path d="M10 17h4" /></Icon>
);
export const FolderIcon = (p: Props) => (
  <Icon {...p}><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M8 13h8" /></Icon>
);
export const PageIcon = (p: Props) => (
  <Icon {...p}><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" /></Icon>
);
/** Filled book with a bookmark: the reader's dictionary counter (replaces the 📔 emoji). */
export const DictionaryIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" className={className} aria-hidden="true">
    <rect x="4" y="2.5" width="16" height="19" rx="3" fill="currentColor" />
    <path d="M20 17.5H8a2 2 0 0 0 0 4h12" fill="#fff" fillOpacity="0.92" />
    <path d="M8 2.5v15" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.4" />
    <path d="M13.5 2.5h4v8.5l-2-1.6-2 1.6z" fill="#201f4b" fillOpacity="0.85" />
  </svg>
);
// The icons below follow Lucide's drawings (https://lucide.dev), ISC License,
// Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 (Feather, MIT),
// all other copyright (c) for Lucide are held by Lucide Contributors 2022.
export const ClockIcon = (p: Props) => (
  <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Icon>
);
/** Stacked sheets: how many chapters a book has. */
export const LayersIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z" />
    <path d="M2 12.65l9.17 4.16a2 2 0 0 0 1.66 0L22 12.65" /><path d="M2 17.65l9.17 4.16a2 2 0 0 0 1.66 0L22 17.65" />
  </Icon>
);
export const HeartIcon = ({ filled, ...p }: Props & { filled?: boolean }) => (
  <Icon {...p} fill={filled ? "currentColor" : "none"}>
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z" />
  </Icon>
);
/** Four rising bars: the four levels, A1 to B2 (matches the level pills' steps). */
export const LevelsIcon = (p: Props) => (
  <Icon {...p}><path d="M4 21v-4" /><path d="M9.33 21v-8" /><path d="M14.67 21V8" /><path d="M20 21V4" /></Icon>
);
/** A pointer with click rays: "one tap". */
export const TapIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M14 4.1L12 6" /><path d="M5.1 8l-2.9-.8" /><path d="M6 12l-1.9 2" /><path d="M7.2 2.2L8 5.1" />
    <path d="M9.04 9.69a.5.5 0 0 1 .65-.65l11 4.5a.5.5 0 0 1-.07.95l-4.35 1.04a1 1 0 0 0-.74.74l-1.04 4.35a.5.5 0 0 1-.95.07z" />
  </Icon>
);
/** Book spines on a shelf: books read. */
export const BooksIcon = (p: Props) => (
  <Icon {...p}><path d="M16 6l4 14" /><path d="M12 6v14" /><path d="M8 8v12" /><path d="M4 4v16" /></Icon>
);
export const CheckCircleIcon = (p: Props) => (
  <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M9 12l2 2 4-4" /></Icon>
);
export const AlertIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M21.73 18l-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
    <path d="M12 9v4" /><path d="M12 17h.01" />
  </Icon>
);
export const SlidersIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M20 7h-9" /><path d="M14 17H5" /><circle cx="17" cy="17" r="3" /><circle cx="7" cy="7" r="3" />
  </Icon>
);
export const LockIcon = (p: Props) => (
  <Icon {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></Icon>
);

/** Google's multicolour "G", as Google's sign-in guidelines ask for on the button. */
export const GoogleIcon = (p: Props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...p}>
    <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.63h6.46a5.52 5.52 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24z" />
    <path fill="#FBBC05" d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29v-3.1H1.27a12 12 0 0 0 0 10.78l4.01-3.1z" />
    <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4.01 3.1C6.22 6.87 8.87 4.76 12 4.76z" />
  </svg>
);
