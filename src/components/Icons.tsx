import React from 'react';

interface IconProps {
  className?: string;
  size?: number;
}

const base = (size = 16, className = '') => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className,
  'aria-hidden': true as const,
});

export const IconLogo: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size, className)}>
    <rect x="8.5" y="9" width="7" height="6" rx="2" />
    <path d="M8.5 12C6 12 6 7 3.5 7" />
    <path d="M8.5 12C6 12 6 17 3.5 17" />
    <path d="M15.5 12C18 12 18 7 20.5 7" />
    <path d="M15.5 12C18 12 18 17 20.5 17" />
    <circle cx="3" cy="7" r="1.2" fill="currentColor" />
    <circle cx="3" cy="17" r="1.2" fill="currentColor" />
    <circle cx="21" cy="7" r="1.2" fill="currentColor" />
    <circle cx="21" cy="17" r="1.2" fill="currentColor" />
  </svg>
);

export const IconFolders: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
  </svg>
);

export const IconPlus: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconSibling: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <rect x="4" y="4" width="12" height="5" rx="1.5" />
    <rect x="4" y="15" width="12" height="5" rx="1.5" />
    <path d="M18 12h4M20 10v4" />
  </svg>
);

export const IconChild: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <rect x="3" y="4" width="8" height="5" rx="1.5" />
    <path d="M7 9v6a2 2 0 0 0 2 2h3" />
    <rect x="12" y="14" width="9" height="6" rx="1.5" />
  </svg>
);

export const IconUndo: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </svg>
);

export const IconRedo: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="m15 14 5-5-5-5" />
    <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
  </svg>
);

export const IconLinkArrow: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="M5 19C5 12 12 12 19 5" strokeDasharray="3 2.5" />
    <path d="M14 5h5v5" />
  </svg>
);

export const IconBoundary: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <rect x="4" y="4" width="16" height="16" rx="3" strokeDasharray="3 2.5" />
    <rect x="8" y="9" width="8" height="6" rx="1.5" />
  </svg>
);

export const IconSearch: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

export const IconOutline: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="M4 6h16M8 12h12M8 18h12" />
    <circle cx="4.5" cy="12" r="1" fill="currentColor" />
    <circle cx="4.5" cy="18" r="1" fill="currentColor" />
  </svg>
);

export const IconSun: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
  </svg>
);

export const IconMoon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
  </svg>
);

export const IconSliders: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4" />
  </svg>
);

export const IconDownload: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <path d="M7 10l5 5 5-5M12 15V3" />
  </svg>
);

export const IconHelp: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2.2-2.4 3.7" />
    <circle cx="12" cy="17" r="0.6" fill="currentColor" />
  </svg>
);

export const IconMinus: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="M5 12h14" />
  </svg>
);

export const IconFit: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </svg>
);

export const IconCrosshair: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <circle cx="12" cy="12" r="7" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" />
  </svg>
);

export const IconFocus: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
    <circle cx="12" cy="12" r="2.5" />
  </svg>
);

export const IconHand: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="M18 11V6a2 2 0 0 0-4 0v4M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8" />
    <path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-5.9-2.5L3.3 15.6a2 2 0 0 1 2.9-2.7L8 14.5" />
  </svg>
);

export const IconCursor: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="m4 4 7 16 2.5-6.5L20 11 4 4Z" />
  </svg>
);

export const IconTrash: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
  </svg>
);

export const IconCopy: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

export const IconClose: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, className)}>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

export const IconChevronRight: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="m9 18 6-6-6-6" />
  </svg>
);

export const IconChevronDown: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const IconNote: React.FC<IconProps> = ({ size = 13, className }) => (
  <svg {...base(size, className)}>
    <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z" />
    <path d="M14 3v6h6M8 13h8M8 17h5" />
  </svg>
);

export const IconExternalLink: React.FC<IconProps> = ({ size = 13, className }) => (
  <svg {...base(size, className)}>
    <path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
  </svg>
);

export const IconCheck: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

export const IconFlag: React.FC<IconProps> = ({ size = 13, className }) => (
  <svg {...base(size, className)}>
    <path d="M4 21V4m0 0h11l-2 4 2 4H4" />
  </svg>
);

export const IconIdea: React.FC<IconProps> = ({ size = 13, className }) => (
  <svg {...base(size, className)}>
    <path d="M9 18h6M10 21h4M12 2a6 6 0 0 0-4 10.5c.7.6 1 1.3 1 2.5h6c0-1.2.3-1.9 1-2.5A6 6 0 0 0 12 2Z" />
  </svg>
);

export const IconStar: React.FC<IconProps> = ({ size = 13, className }) => (
  <svg {...base(size, className)}>
    <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z" />
  </svg>
);

export const IconWarning: React.FC<IconProps> = ({ size = 13, className }) => (
  <svg {...base(size, className)}>
    <path d="m12 3 9 16H3L12 3Z" />
    <path d="M12 9v4M12 16.5v.5" />
  </svg>
);

export const IconMapLayout: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size, className)}>
    <rect x="9" y="9" width="6" height="6" rx="1.5" />
    <path d="M9 12H5m10 0h4M5 12V7H3m2 5v5H3m16-5V7h2m-2 5v5h2" />
  </svg>
);

export const IconLogicLayout: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size, className)}>
    <rect x="3" y="9" width="5" height="6" rx="1.5" />
    <path d="M8 12h4m0 0V6h4m-4 6v6h4" />
    <rect x="16" y="4" width="5" height="4" rx="1" />
    <rect x="16" y="16" width="5" height="4" rx="1" />
  </svg>
);

export const IconOrgLayout: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size, className)}>
    <rect x="9" y="3" width="6" height="5" rx="1.5" />
    <path d="M12 8v4m0 0H6v4m6-4h6v4" />
    <rect x="3.5" y="16" width="5" height="4" rx="1" />
    <rect x="15.5" y="16" width="5" height="4" rx="1" />
  </svg>
);

export const IconInstall: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size, className)}>
    <path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </svg>
);

export const IconArrowUp: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="m12 19V5m0 0-5 5m5-5 5 5" />
  </svg>
);

export const IconArrowDown: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="M12 5v14m0 0 5-5m-5 5-5-5" />
  </svg>
);

export const IconPlay: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <polygon points="6 4 20 12 6 20 6 4" />
  </svg>
);

export const IconPalette: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size, className)}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="9.5" cy="9" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="14.5" cy="9" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="8.5" cy="13.5" r="1.1" fill="currentColor" stroke="none" />
    <path d="M14.5 14a2.2 2.2 0 0 1 2.2 2.2c0 1.3-1.4 2-2.7 1.6-1.1-.4-1.8-1.4-1.4-2.5.3-.8 1-1.3 1.9-1.3Z" />
  </svg>
);

export const IconFilter: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size, className)}>
    <path d="M3 5h18l-7 8v5l-4 2v-7L3 5Z" />
  </svg>
);

export const IconHistory: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size, className)}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
    <path d="M12 7v5l3 2" />
  </svg>
);

export const IconReplace: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size, className)}>
    <path d="M14 4h6v6" />
    <path d="M20 4 11 13" />
    <path d="M10 20H4v-6" />
    <path d="M4 20l5-5" />
  </svg>
);

export const IconTag: React.FC<IconProps> = ({ size = 13, className }) => (
  <svg {...base(size, className)}>
    <path d="M12 2H4a2 2 0 0 0-2 2v8l8.6 8.6a2 2 0 0 0 2.8 0l6.2-6.2a2 2 0 0 0 0-2.8L12 2Z" />
    <circle cx="7" cy="7" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

export const IconKanban: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size, className)}>
    <rect x="3" y="4" width="5" height="14" rx="1.2" />
    <rect x="10" y="4" width="4.5" height="9" rx="1.2" />
    <rect x="16.5" y="4" width="4.5" height="12" rx="1.2" />
  </svg>
);

export const IconImage: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size, className)}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="8.5" cy="9.5" r="1.5" />
    <path d="m21 15-4.5-4.5a1.5 1.5 0 0 0-2.1 0L6 19" />
  </svg>
);

export const IconClock: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size, className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

export const IconFileHtml: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size, className)}>
    <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z" />
    <path d="M14 3v6h6M9 13l-2 2 2 2M15 13l2 2-2 2" />
  </svg>
);

export const IconPaintBrush: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="m14.6 3.4 6 6L9 21H3v-6L14.6 3.4Z" />
    <path d="m12 6 6 6" />
  </svg>
);

export const IconLock: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

export const IconUnlock: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 7.8-1.2" />
  </svg>
);

export const IconBalance: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="M12 4v16M4 8h16" />
    <path d="m4 8-2 6h4l-2-6ZM20 8l-2 6h4l-2-6Z" />
    <path d="M8 20h8" />
  </svg>
);

export const IconInbox: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="M4 13V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7" />
    <path d="M4 13h4l2 3h4l2-3h4v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5Z" />
  </svg>
);

export const IconChart: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
  </svg>
);

export const IconStickyNote: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="M15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9l7-7V5a2 2 0 0 0-2-2Z" />
    <path d="M14 21v-7h7" />
  </svg>
);

export const IconMapLink: React.FC<IconProps> = ({ size = 13, className }) => (
  <svg {...base(size, className)}>
    <path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L11 4.93" />
    <path d="M14 11a5 5 0 0 0-7.07 0L4.81 13.12a5 5 0 0 0 7.07 7.07L13 19.07" />
  </svg>
);

export const IconFishbone: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size, className)}>
    <path d="M3 12h16" />
    <path d="m19 9 3 3-3 3" />
    <path d="m7 6 3 6-3 6" />
    <path d="m12 7 2.5 5-2.5 5" />
  </svg>
);

export const IconCalendar: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <rect x="3" y="4" width="18" height="17" rx="2" />
    <path d="M8 2v4M16 2v4M3 10h18" />
    <path d="M8 14h3M13 14h3M8 17.5h3" />
  </svg>
);

export const IconFocusBranch: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
  </svg>
);

export const IconBrace: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="M8 3c-2 0-2 2-2 4v2c0 1.5-1 3-2.5 3 1.5 0 2.5 1.5 2.5 3v2c0 2 0 4 2 4" />
    <path d="M16 3c2 0 2 2 2 4v2c0 1.5 1 3 2.5 3-1.5 0-2.5 1.5-2.5 3v2c0 2 0 4-2 4" />
  </svg>
);

export const IconGroup: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <rect x="3" y="4" width="18" height="16" rx="2" strokeDasharray="3 2" />
    <rect x="7" y="8" width="4" height="8" rx="1" />
    <rect x="13" y="8" width="4" height="8" rx="1" />
  </svg>
);

export const IconShieldLock: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="M12 3 4 6.5v5.2c0 4.6 3.4 8.7 8 9.8 4.6-1.1 8-5.2 8-9.8V6.5L12 3Z" />
    <path d="M9.5 11.5h5v4h-5z" />
    <path d="M10.5 11.5v-1.2a1.5 1.5 0 0 1 3 0v1.2" />
  </svg>
);

export const IconMic: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <rect x="9" y="2.5" width="6" height="11" rx="3" />
    <path d="M5 10.5a7 7 0 0 0 14 0" />
    <path d="M12 17.5V21M8.5 21h7" />
  </svg>
);

export const IconStop: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
  </svg>
);

export const IconMovePin: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3" />
    <path d="M2 12h20M12 2v20" />
  </svg>
);

export const IconDiff: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="M9 5H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4" />
    <path d="M15 5h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-4" />
    <path d="M12 3v18M6.5 10h2M6.5 14h2M15.5 12h2" />
  </svg>
);

export const IconChecklist: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="m3.5 7 2 2 3.5-3.5" />
    <path d="M12 7h8.5" />
    <path d="m3.5 17 2 2 3.5-3.5" />
    <path d="M12 17h8.5" />
  </svg>
);

export const IconPreset: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="M12 3l1.9 4.2 4.6.6-3.4 3.2.9 4.5L12 13.3l-4 2.2.9-4.5L5.5 7.8l4.6-.6L12 3Z" />
    <path d="M5 20h14" />
  </svg>
);

export const IconPen: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="M12 19l7-7 3 3-7 7-3-3Z" />
    <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5Z" />
    <path d="M2 2l7.586 7.586" />
    <circle cx="11" cy="11" r="1.5" />
  </svg>
);

export const IconHighlighter: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="m9 11-6 6v3h9l3-3" />
    <path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" />
  </svg>
);

export const IconEraser: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" />
    <path d="M22 21H7M5 11l9 9" />
  </svg>
);

export const IconFlashcards: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <rect x="6" y="4" width="14" height="12" rx="2" />
    <path d="M4 8v10a2 2 0 0 0 2 2h10" />
    <path d="M10 9h6M10 12h4" />
  </svg>
);

export const IconNumbered: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size, className)}>
    <path d="M10 6h11M10 12h11M10 18h11" />
    <path d="M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />
  </svg>
);





