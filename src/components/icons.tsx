import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base(props: IconProps) {
  const { size = 22, ...rest } = props;
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    ...rest,
  };
}

export const HomeIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3 11.5 12 4l9 7.5" />
    <path d="M5.5 10v9a1 1 0 0 0 1 1H9a1 1 0 0 0 1-1v-4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v4a1 1 0 0 0 1 1h2.5a1 1 0 0 0 1-1v-9" />
  </svg>
);

export const LibraryIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="3" y="4" width="7" height="16" rx="1.5" />
    <rect x="14" y="4" width="7" height="16" rx="1.5" />
  </svg>
);

export const PlaylistIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 6h13M4 12h13M4 18h7" />
    <circle cx="19" cy="17" r="2.4" />
    <path d="M21.4 17V8" />
  </svg>
);

export const SearchIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m21 21-4.3-4.3" />
  </svg>
);

export const SettingsIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M19.4 13.5a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.04 1.56V19.5a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87A1.7 1.7 0 0 0 3 12.44H2.9a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.55 7.33a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.04-1.56V1.4a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.04 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.11a1.7 1.7 0 0 0 1.56 1.04h.09a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.56 1.04Z" />
  </svg>
);

export const RefreshIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M20 11a8 8 0 0 0-14.3-4.6L4 8.5" />
    <path d="M4 4v4.5h4.5" />
    <path d="M4 13a8 8 0 0 0 14.3 4.6L20 15.5" />
    <path d="M20 20v-4.5h-4.5" />
  </svg>
);

export const PlayIcon = (p: IconProps) => (
  <svg {...base(p)} fill="currentColor" stroke="none">
    <path d="M7 4.5v15l13-7.5-13-7.5Z" />
  </svg>
);

export const PauseIcon = (p: IconProps) => (
  <svg {...base(p)} fill="currentColor" stroke="none">
    <rect x="6" y="4.5" width="4.5" height="15" rx="1" />
    <rect x="13.5" y="4.5" width="4.5" height="15" rx="1" />
  </svg>
);

export const NextIcon = (p: IconProps) => (
  <svg {...base(p)} fill="currentColor" stroke="none">
    <path d="M6 5v14l10-7Z" />
    <rect x="17" y="5" width="2.2" height="14" rx="0.5" />
  </svg>
);

export const PreviousIcon = (p: IconProps) => (
  <svg {...base(p)} fill="currentColor" stroke="none">
    <path d="M18 5v14L8 12Z" />
    <rect x="4.8" y="5" width="2.2" height="14" rx="0.5" />
  </svg>
);

export const ShuffleIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3 6h3.5c1.3 0 2.5.7 3.2 1.8l4.6 8.4a3.7 3.7 0 0 0 3.2 1.8H21" />
    <path d="m18 4 3 2-3 2" />
    <path d="M3 18h3.5c1.3 0 2.5-.7 3.2-1.8l.6-1" />
    <path d="m18 20 3-2-3-2" />
    <path d="m14.3 8.8.5-.9A3.7 3.7 0 0 1 18 6h3" />
  </svg>
);

export const RepeatIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 7h13a3 3 0 0 1 3 3v1" />
    <path d="m7 4-3 3 3 3" />
    <path d="M20 17H7a3 3 0 0 1-3-3v-1" />
    <path d="m17 20 3-3-3-3" />
  </svg>
);

export const RepeatOneIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 7h13a3 3 0 0 1 3 3v1" />
    <path d="m7 4-3 3 3 3" />
    <path d="M20 17H7a3 3 0 0 1-3-3v-1" />
    <path d="m17 20 3-3-3-3" />
    <path d="M12 9.5v3" />
  </svg>
);

export const HeartIcon = ({ filled, ...p }: IconProps & { filled?: boolean }) => (
  <svg {...base(p)} fill={filled ? 'currentColor' : 'none'}>
    <path d="M12 20.5s-7.5-4.7-9.8-9.2C.7 8 1.9 4.6 5 3.6c2-.6 4 .2 5 1.9 1-1.7 3-2.5 5-1.9 3.1 1 4.3 4.4 2.8 7.7-2.3 4.5-9.8 9.2-9.8 9.2Z" />
  </svg>
);

export const QueueIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 6h16M4 12h10M4 18h10" />
    <path d="M17 15v6M14.5 18h5" />
  </svg>
);

export const PlusIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const MoreIcon = (p: IconProps) => (
  <svg {...base(p)} fill="currentColor" stroke="none">
    <circle cx="5" cy="12" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="19" cy="12" r="1.8" />
  </svg>
);

export const ChevronDownIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const ChevronLeftIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m15 18-6-6 6-6" />
  </svg>
);

export const CameraIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1-1.8A1 1 0 0 1 9.36 4.7h5.28a1 1 0 0 1 .86.5L16.5 7h2A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5v-9Z" />
    <circle cx="12" cy="13" r="3.4" />
  </svg>
);

export const CloseIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

export const CheckIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m5 13 4 4L19 7" />
  </svg>
);

export const TrashIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-8 0 1 13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1l1-13" />
    <path d="M10 11v6M14 11v6" />
  </svg>
);

export const EditIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

export const AlbumIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const ArtistIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="8" r="3.5" />
    <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
  </svg>
);

export const ClockIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3.5 2" />
  </svg>
);

export const UploadIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 16V4M7 9l5-5 5 5" />
    <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
  </svg>
);

// A music note paired with a plus mark — used for the "Add Music" import
// entry point. Distinct from UploadIcon (which reads as the iOS share
// glyph) so the action clearly communicates "add a song" rather than
// "share/export".
export const AddMusicIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="7.4" cy="17.6" r="2.35" fill="currentColor" stroke="none" />
    <path d="M9.7 17.6V6.4l4.6-1.2v3.9" />
    <path d="M18.4 4.6v6.2M15.3 7.7h6.2" />
  </svg>
);

export const AlertIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 3 2 20h20L12 3Z" />
    <path d="M12 10v4" />
    <circle cx="12" cy="17" r="0.6" fill="currentColor" />
  </svg>
);

export const SunIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="4.5" />
    <path d="M12 2.5v2M12 19.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2.5 12h2M19.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" />
  </svg>
);

export const MoonIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.7 6.7 0 0 0 10.5 10.5Z" />
  </svg>
);

export const DeviceIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="7" y="2.5" width="10" height="19" rx="2" />
    <path d="M11 18.5h2" />
  </svg>
);

export const SpeedIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 13 15.5 9.5" />
    <path d="M9 3.5h6" />
  </svg>
);

export const TimerIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="13.5" r="8" />
    <path d="M12 9.5v4l2.5 1.5" />
    <path d="M9.5 2.5h5" />
  </svg>
);

export const DragHandleIcon = (p: IconProps) => (
  <svg {...base(p)} fill="currentColor" stroke="none">
    <circle cx="9" cy="6" r="1.4" />
    <circle cx="15" cy="6" r="1.4" />
    <circle cx="9" cy="12" r="1.4" />
    <circle cx="15" cy="12" r="1.4" />
    <circle cx="9" cy="18" r="1.4" />
    <circle cx="15" cy="18" r="1.4" />
  </svg>
);

export const EqualizerIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M5 21V13" />
    <path d="M5 9V3" />
    <path d="M12 21V15" />
    <path d="M12 11V3" />
    <path d="M19 21V17" />
    <path d="M19 13V3" />
    <path d="M2.5 11h5" />
    <path d="M9.5 13h5" />
    <path d="M16.5 15h5" />
  </svg>
);

export const CrossfadeIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3 8c3 0 4.5 8 7.5 8s4.5-8 7.5-8" opacity="0.45" />
    <path d="M3 16c3 0 4.5-8 7.5-8s4.5 8 7.5 8" />
  </svg>
);

// Three connected nodes — the cross-platform "share" glyph. Deliberately not
// the box-with-up-arrow shape (that's UploadIcon/AddMusicIcon's territory,
// used for importing files into the library); this one reads as "send this
// out to other apps" instead of "bring something in".
export const ShareIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="18" cy="5.5" r="2.6" />
    <circle cx="6" cy="12" r="2.6" />
    <circle cx="18" cy="18.5" r="2.6" />
    <path d="m8.3 10.7 7.4-3.7M8.3 13.3l7.4 3.7" />
  </svg>
);

// Small badge used inside the share card / ownership footer.
export const BadgeCheckIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 3.5 14.3 5l3-.4.9 2.9 2.6 1.6-1.2 2.9 1.2 2.9-2.6 1.6-.9 2.9-3-.4L12 20.5 9.7 19l-3 .4-.9-2.9-2.6-1.6 1.2-2.9-1.2-2.9 2.6-1.6.9-2.9 3 .4Z" />
    <path d="m8.5 12.3 2.3 2.3 4.7-4.7" />
  </svg>
);

export const CopyIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2" />
    <path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8a1.5 1.5 0 0 0 1.5 1.5h2.5" />
  </svg>
);

export const SaveIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3h9.6a1.5 1.5 0 0 1 1.06.44l1.4 1.4A1.5 1.5 0 0 1 19 5.9V19.5A1.5 1.5 0 0 1 17.5 21h-11A1.5 1.5 0 0 1 5 19.5Z" />
    <path d="M8 3v5h7V3M8 21v-6.5a.5.5 0 0 1 .5-.5h7a.5.5 0 0 1 .5.5V21" />
  </svg>
);
