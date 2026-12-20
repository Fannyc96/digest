import { DocIcon, PeopleIcon, TimelineIcon } from './Icons';
import { DOC_URL } from './OptionsMenu';
import type { PageTab } from '../lib/routes';

export type NavTab = PageTab;

interface Props {
  /** 目前所在的頁面（選單裡標成選取、不能再點） */
  current: NavTab;
  onGo: (tab: NavTab) => void;
  onClose: () => void;
}

const ITEMS: { tab: NavTab; label: string; icon: JSX.Element }[] = [
  { tab: 'timeline', label: '時間軸', icon: <TimelineIcon /> },
  { tab: 'factions', label: '國民黨派系', icon: <PeopleIcon /> },
  { tab: 'dpp', label: '民進黨派系', icon: <PeopleIcon /> },
];

/** 派系頁右下角的 ⋯ 選單：切換頁面＋每週分析 */
export function NavMenu({ current, onGo, onClose }: Props) {
  return (
    <>
      <div className="click-away" onClick={onClose} />
      <div role="dialog" aria-label="切換頁面" className="popover menu nav-menu">
        {ITEMS.map(({ tab, label, icon }) => (
          <button
            key={tab}
            className={`menu-row${tab === current ? ' is-current' : ''}`}
            aria-current={tab === current ? 'page' : undefined}
            disabled={tab === current}
            onClick={() => onGo(tab)}
          >
            {icon}
            {label}
          </button>
        ))}
        <a className="menu-row" href={DOC_URL} target="_blank" rel="noopener noreferrer" onClick={onClose}>
          <DocIcon />
          每週分析
        </a>
      </div>
    </>
  );
}
