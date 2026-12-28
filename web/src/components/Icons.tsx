import type { JSX } from "preact";

interface IconProps {
  size?: number;
  class?: string;
  filled?: boolean;
}

const base = (size = 20, cls?: string): JSX.SVGAttributes<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  class: cls,
  "aria-hidden": "true",
});

export const SearchIcon = ({ size = 19, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.6-3.6" />
  </svg>
);

export const BarcodeIcon = ({ size = 19, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="M4 7V5a1 1 0 0 1 1-1h2" />
    <path d="M17 4h2a1 1 0 0 1 1 1v2" />
    <path d="M20 17v2a1 1 0 0 1-1 1h-2" />
    <path d="M7 20H5a1 1 0 0 1-1-1v-2" />
    <path d="M7 8v8" />
    <path d="M10 8v8" />
    <path d="M13 8v8" />
    <path d="M17 8v8" />
  </svg>
);

export const MoonIcon = ({ size = 19, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z" />
  </svg>
);

export const SunIcon = ({ size = 19, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </svg>
);

export const SettingsIcon = ({ size = 19, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
  </svg>
);

export const BackIcon = ({ size = 20, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="M19 12H5" />
    <path d="m12 19-7-7 7-7" />
  </svg>
);

export const HeartIcon = ({ size = 19, class: cls, filled }: IconProps) => (
  <svg {...base(size, cls)} fill={filled ? "currentColor" : "none"}>
    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.2l7.8-7.7 1-1.1a5.5 5.5 0 0 0 0-7.8Z" />
  </svg>
);

export const BookmarkIcon = ({ size = 16, class: cls, filled }: IconProps) => (
  <svg {...base(size, cls)} fill={filled ? "currentColor" : "none"}>
    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
  </svg>
);

export const EditIcon = ({ size = 18, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

export const TrashIcon = ({ size = 18, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="M3 6h18" />
    <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
  </svg>
);

export const ShareIcon = ({ size = 18, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <path d="m8.6 13.5 6.8 4" />
    <path d="m15.4 6.5-6.8 4" />
  </svg>
);

export const ListIcon = ({ size = 17, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
  </svg>
);

export const GridIcon = ({ size = 17, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <rect x="3" y="3" width="7" height="7" rx="1.5" />
    <rect x="14" y="3" width="7" height="7" rx="1.5" />
    <rect x="3" y="14" width="7" height="7" rx="1.5" />
    <rect x="14" y="14" width="7" height="7" rx="1.5" />
  </svg>
);

export const BookshelfIcon = ({ size = 17, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="M4 19h16" />
    <rect x="5" y="6" width="3.5" height="10" rx="0.8" />
    <rect x="10.2" y="4.5" width="3.5" height="11.5" rx="0.8" />
    <rect x="15.5" y="7" width="3.5" height="9" rx="0.8" />
  </svg>
);

export const BookOpenIcon = ({ size = 16, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H12v16H4.5A2.5 2.5 0 0 0 2 21.5Z" />
    <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H12v16h7.5a2.5 2.5 0 0 1 2.5 2.5Z" />
  </svg>
);

export const TabletIcon = ({ size = 15, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <rect x="5" y="2.5" width="14" height="19" rx="2.5" />
    <path d="M11 18h2" />
  </svg>
);

export const PhoneIcon = ({ size = 15, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <rect x="7" y="2.5" width="10" height="19" rx="2" />
    <path d="M11 18h2" />
  </svg>
);

export const HeadphonesIcon = ({ size = 15, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="M3 14v-2a9 9 0 0 1 18 0v2" />
    <rect x="3" y="13" width="4" height="7" rx="1.5" />
    <rect x="17" y="13" width="4" height="7" rx="1.5" />
  </svg>
);

export const HistoryIcon = ({ size = 20, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
    <path d="M12 7v5l3 2" />
  </svg>
);

export const PlusIcon = ({ size = 18, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const StarIcon = ({ size = 16, class: cls, filled }: IconProps) => (
  <svg {...base(size, cls)} fill={filled ? "currentColor" : "none"}>
    <polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2" />
  </svg>
);

export const UsersIcon = ({ size = 18, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <circle cx="9" cy="7" r="3" />
    <path d="M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1" />
    <circle cx="17" cy="8" r="2.5" />
    <path d="M16 14.5a4 4 0 0 1 5 3.8V20" />
  </svg>
);

export const DownloadIcon = ({ size = 17, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="M12 3v12" />
    <path d="m7 10 5 5 5-5" />
    <path d="M5 20h14" />
  </svg>
);

export const UploadIcon = ({ size = 17, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="M12 15V3" />
    <path d="m7 8 5-5 5 5" />
    <path d="M5 20h14" />
  </svg>
);

export const PaletteIcon = ({ size = 18, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="8.5" cy="10" r="1" fill="currentColor" />
    <circle cx="12" cy="7.5" r="1" fill="currentColor" />
    <circle cx="15.5" cy="10" r="1" fill="currentColor" />
    <path d="M15 15a2 2 0 0 1 2 2v1" />
  </svg>
);

export const BanIcon = ({ size = 15, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <circle cx="12" cy="12" r="9" />
    <path d="m5.6 5.6 12.8 12.8" />
  </svg>
);

export const CheckIcon = ({ size = 15, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="m5 13 4 4L19 7" />
  </svg>
);

export const RepeatIcon = ({ size = 15, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="m17 2 4 4-4 4" />
    <path d="M3 11V9a4 4 0 0 1 4-4h14" />
    <path d="m7 22-4-4 4-4" />
    <path d="M21 13v2a4 4 0 0 1-4 4H3" />
  </svg>
);

export const CloudIcon = ({ size = 18, class: cls }: IconProps) => (
  <svg {...base(size, cls)}>
    <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
  </svg>
);
