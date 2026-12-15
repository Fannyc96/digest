const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  viewBox: '0 0 24 24',
};

export const ChevronLeft = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} strokeWidth={2} {...base}>
    <path d="M15 18l-6-6 6-6" />
  </svg>
);
export const ChevronRight = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} strokeWidth={2} {...base}>
    <path d="M9 18l6-6-6-6" />
  </svg>
);
export const ChevronDown = () => (
  <svg width={14} height={14} strokeWidth={2.4} {...base}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);
export const Inbox = () => (
  <svg width={20} height={20} strokeWidth={2} {...base}>
    <path d="M4 13h4l2 3h4l2-3h4" />
    <path d="M5 5h14l1 8v6H4v-6z" />
  </svg>
);
export const Dots = () => (
  <svg width={20} height={20} strokeWidth={2} {...base}>
    <circle cx="5" cy="12" r="1.3" />
    <circle cx="12" cy="12" r="1.3" />
    <circle cx="19" cy="12" r="1.3" />
  </svg>
);
export const Close = () => (
  <svg width={20} height={20} strokeWidth={2} {...base}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
export const Plus = () => (
  <svg width={22} height={22} strokeWidth={2.4} {...base}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
/** 時間軸：三條錯開的橫條（甘特圖） */
export const TimelineIcon = () => (
  <svg width={22} height={22} strokeWidth={2.2} {...base}>
    <path d="M4 6h9M8 12h12M4 18h7" />
  </svg>
);
export const SearchIcon = () => (
  <svg width={20} height={20} strokeWidth={2} {...base}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M20 20l-4.2-4.2" />
  </svg>
);
/** 只看重要事件（篩選漏斗）：開啟時實心 */
export const FilterIcon = ({ filled = false }: { filled?: boolean }) => (
  <svg width={20} height={20} strokeWidth={2} {...base} fill={filled ? 'currentColor' : 'none'}>
    <path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />
  </svg>
);
/** 派系：三個人 */
export const PeopleIcon = () => (
  <svg width={18} height={18} strokeWidth={2} {...base}>
    <circle cx="12" cy="7" r="3" />
    <circle cx="5" cy="10" r="2.2" />
    <circle cx="19" cy="10" r="2.2" />
    <path d="M7 20a5 5 0 0 1 10 0M1.5 19a3.5 3.5 0 0 1 5-3.2M22.5 19a3.5 3.5 0 0 0-5-3.2" />
  </svg>
);
export const DocIcon = () => (
  <svg width={18} height={18} strokeWidth={2} {...base}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5M9 13h6M9 17h6" />
  </svg>
);
