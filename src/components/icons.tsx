import type { ReactNode, SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 20, p: SVGProps<SVGSVGElement> = {}) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "currentColor",
  ...p,
});
const mk = (d: ReactNode) =>
  function Icon({ size, ...p }: P) {
    return <svg {...base(size, p)}>{d}</svg>;
  };
const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const PlayI = mk(<path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14Z" />);
export const PauseI = mk(
  <>
    <rect x="6" y="4.5" width="4.2" height="15" rx="1.4" />
    <rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4" />
  </>,
);
export const NextI = mk(
  <>
    <path d="M5 5.6v12.8a.8.8 0 0 0 1.25.66l9.2-6.4a.8.8 0 0 0 0-1.32l-9.2-6.4A.8.8 0 0 0 5 5.6Z" />
    <rect x="16.5" y="5" width="2.7" height="14" rx="1.2" />
  </>,
);
export const PrevI = mk(
  <>
    <path d="M19 5.6v12.8a.8.8 0 0 1-1.25.66l-9.2-6.4a.8.8 0 0 1 0-1.32l9.2-6.4A.8.8 0 0 1 19 5.6Z" />
    <rect x="4.8" y="5" width="2.7" height="14" rx="1.2" />
  </>,
);
export const RepeatI = mk(
  <g {...stroke}>
    <path d="M17 2l4 4-4 4" />
    <path d="M3 11V9a3 3 0 0 1 3-3h15" />
    <path d="M7 22l-4-4 4-4" />
    <path d="M21 13v2a3 3 0 0 1-3 3H3" />
  </g>,
);
export const Repeat1I = mk(
  <g {...stroke}>
    <path d="M17 2l4 4-4 4" />
    <path d="M3 11V9a3 3 0 0 1 3-3h15" />
    <path d="M7 22l-4-4 4-4" />
    <path d="M21 13v2a3 3 0 0 1-3 3H3" />
    <path d="M11 10h1v4" />
  </g>,
);
export const ShuffleI = mk(
  <g {...stroke}>
    <path d="M16 3h5v5" />
    <path d="M4 20 21 3" />
    <path d="M21 16v5h-5" />
    <path d="m15 15 6 6" />
    <path d="M4 4l5 5" />
  </g>,
);
export const HeartI = mk(
  <path {...stroke} d="M12 21s-7.5-4.6-9.6-9.3C.9 8.2 2.8 4.5 6.4 4.5c2 0 3.5 1 4.6 2.6l1 1.4 1-1.4c1.1-1.6 2.6-2.6 4.6-2.6 3.6 0 5.5 3.7 4 7.2C19.5 16.4 12 21 12 21Z" />,
);
export const HeartFillI = mk(
  <path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.2 2.8 4.5 6.4 4.5c2 0 3.5 1 4.6 2.6l1 1.4 1-1.4c1.1-1.6 2.6-2.6 4.6-2.6 3.6 0 5.5 3.7 4 7.2C19.5 16.4 12 21 12 21Z" />,
);
export const SearchI = mk(
  <g {...stroke}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </g>,
);
export const HomeI = mk(
  <g {...stroke}>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5 9.5V21h5v-6h4v6h5V9.5" />
  </g>,
);
export const LinkI = mk(
  <g {...stroke}>
    <path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5" />
    <path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5" />
  </g>,
);
export const VolumeI = mk(
  <g {...stroke}>
    <path d="M11 5 6 9H2v6h4l5 4V5Z" fill="currentColor" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    <path d="M18.5 5.5a9 9 0 0 1 0 13" />
  </g>,
);
export const MuteI = mk(
  <g {...stroke}>
    <path d="M11 5 6 9H2v6h4l5 4V5Z" fill="currentColor" />
    <path d="m22 9-6 6M16 9l6 6" />
  </g>,
);
export const ListI = mk(
  <g {...stroke}>
    <path d="M8 6h13M8 12h13M8 18h13" />
    <circle cx="3.5" cy="6" r="1" fill="currentColor" />
    <circle cx="3.5" cy="12" r="1" fill="currentColor" />
    <circle cx="3.5" cy="18" r="1" fill="currentColor" />
  </g>,
);
export const DotsI = mk(
  <g fill="currentColor">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </g>,
);
export const MoonI = mk(<path {...stroke} d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />);
export const CompressI = mk(
  <g {...stroke}>
    <path d="M9 4v5H4M15 20v-5h5M20 9h-5V4M4 15h5v5" />
  </g>,
);
export const SearchPlusI = mk(
  <g {...stroke}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </g>,
);
export const CloseI = mk(
  <g {...stroke}>
    <path d="M18 6 6 18M6 6l12 12" />
  </g>,
);
export const CheckI = mk(<path {...stroke} d="m4 12.5 5 5L20 6.5" />);
export const PlusI = mk(<path {...stroke} d="M12 5v14M5 12h14" />);
export const LyricsI = mk(
  <g {...stroke}>
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="M7 10.5h4M13 10.5h4M7 14.5h10" />
  </g>,
);
export const TrashI = mk(
  <g {...stroke}>
    <path d="M4 7h16" />
    <path d="M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2" />
    <path d="M6.5 7l.8 12a2 2 0 0 0 2 1.8h5.4a2 2 0 0 0 2-1.8l.8-12" />
    <path d="M10 11v5.5M14 11v5.5" />
  </g>,
);
export const EditI = mk(
  <g {...stroke}>
    <path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3Z" />
    <path d="m14.5 6.5 3 3" />
  </g>,
);
export const NoteI = mk(<path d="M9 18V6.5l11-2.2V16M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3Zm11-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3Z" {...stroke} />);
export const SparkI = mk(
  <path {...stroke} d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" />,
);
export const UserI = mk(
  <g {...stroke}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
  </g>,
);
export const ClipboardI = mk(
  <g {...stroke}>
    <rect x="8" y="3" width="8" height="4" rx="1" />
    <path d="M16 5h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2" />
  </g>,
);
export const ChevronI = mk(<path {...stroke} d="m9 6 6 6-6 6" />);
export const BackI = mk(<path {...stroke} d="m15 6-6 6 6 6" />);
export const MailI = mk(
  <g {...stroke}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m3 7 9 6 9-6" />
  </g>,
);
export const LogoutI = mk(
  <g {...stroke}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <path d="m16 17 5-5-5-5M21 12H9" />
  </g>,
);
export const WaveI = mk(
  <g {...stroke}>
    <path d="M2 12h2l2-7 3 14 3-11 3 7 3-4h4" />
  </g>,
);
export const SlidersI = mk(
  <g {...stroke}>
    <path d="M4 6h16M4 12h16M4 18h16" />
    <circle cx="9" cy="6" r="2" fill="currentColor" stroke="none" />
    <circle cx="15" cy="12" r="2" fill="currentColor" stroke="none" />
    <circle cx="7" cy="18" r="2" fill="currentColor" stroke="none" />
  </g>,
);

/* ---------- brand badges ---------- */
export function BrandIcon({ id, size = 26 }: { id: string; size?: number }) {
  const r = Math.round(size * 0.28);
  const wrap = (bg: string, inner: ReactNode) => (
    <span
      style={{ width: size, height: size, borderRadius: r, background: bg }}
      className="inline-grid shrink-0 place-items-center text-white shadow-[inset_0_1px_0_rgba(255,255,255,.35)]"
    >
      {inner}
    </span>
  );
  const s = Math.round(size * 0.62);
  switch (id) {
    case "spotify":
      return wrap(
        "linear-gradient(135deg,#2bd45f,#1aa34a)",
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round">
          <path d="M5 9c5-1.6 10-1.1 14 1.2" />
          <path d="M6 13c4-1.2 8-.8 11.4 1" />
          <path d="M7 16.6c3-.8 6-.5 8.6.8" />
        </svg>,
      );
    case "soundcloud":
      return wrap(
        "linear-gradient(135deg,#ff8a1f,#ff4a00)",
        <svg width={s} height={s} viewBox="0 0 24 24" fill="#fff">
          <path d="M3 14.5v3M5.5 12.5v5M8 11v6.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M10.5 17.5v-8a5.5 5.5 0 0 1 8.6 3.2 3 3 0 0 1-.6 5.8h-8Z" />
        </svg>,
      );
    case "youtube":
      return wrap(
        "linear-gradient(135deg,#ff3b3b,#d90f2c)",
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.9">
          <circle cx="12" cy="12" r="8.6" />
          <path d="m10 8.6 5.2 3.4-5.2 3.4Z" fill="#fff" stroke="none" />
        </svg>,
      );
    case "apple":
      return wrap(
        "linear-gradient(135deg,#ff5f7e,#fa233b)",
        <svg width={s} height={s} viewBox="0 0 24 24" fill="#fff">
          <path d="M9 17.5V7.2l9-1.8v10.2" stroke="#fff" strokeWidth="1.9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="7.2" cy="17.6" r="2.2" />
          <circle cx="16.2" cy="15.8" r="2.2" />
        </svg>,
      );
    case "yandex":
      return wrap(
        "linear-gradient(135deg,#ffe66d,#f5c400)",
        <svg width={s} height={s} viewBox="0 0 24 24" fill="#171717">
          <path d="M9 17.5V7.2l9-1.8v10.2" stroke="#171717" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="7.2" cy="17.6" r="2.2" />
          <circle cx="16.2" cy="15.8" r="2.2" />
        </svg>,
      );
    default:
      return wrap(
        "linear-gradient(135deg,#7c5cff,#c04dff)",
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round">
          <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" />
        </svg>,
      );
  }
}
