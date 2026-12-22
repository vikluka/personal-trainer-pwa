import type { BadgeDefinition } from '../data/achievements';

interface BadgeIconProps {
  icon: BadgeDefinition['icon'];
  accent: BadgeDefinition['accent'];
  unlocked: boolean;
}

export function BadgeIcon({ icon, accent, unlocked }: BadgeIconProps) {
  const color = !unlocked
    ? 'var(--ink-muted)'
    : accent === 'sky'
      ? 'var(--sky)'
      : accent === 'success'
        ? 'var(--success)'
        : 'var(--gold)';

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      stroke={color}
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="badge-svg"
      aria-hidden="true"
    >
      <circle cx="18" cy="18" r="15.5" strokeOpacity={unlocked ? 0.38 : 0.2} />
      {icon === 'star' && <path d="M18 9l2.6 5.4 5.9.8-4.3 4.1 1 5.8L18 22.4 12.8 25l1-5.8-4.3-4.1 5.9-.8L18 9z" />}
      {icon === 'flame' && <path d="M18 9c3.5 3.6 5.5 6.8 5.5 10a5.5 5.5 0 11-11 0c0-2 .8-3.8 2.2-5.4.1 1.7 1.1 2.5 2 2.5-.2-2.4.1-4.8 1.3-7.1z" />}
      {icon === 'calendar' && (<><rect x="10" y="12" width="16" height="14" rx="2.5" /><path d="M14 9.5v4M22 9.5v4M10 16.5h16M15 21l2 2 4-4" /></>)}
      {icon === 'award' && (<><circle cx="18" cy="15" r="5.5" /><path d="M14.5 19.5L13 27l5-2.6L23 27l-1.5-7.5" /></>)}
      {icon === 'trophy' && (<><path d="M12 10h12v5a6 6 0 01-12 0v-5z" /><path d="M12 12H9.5a2.5 2.5 0 002.5 4M24 12h2.5a2.5 2.5 0 01-2.5 4M18 21v4M13.5 25h9" /></>)}
      {icon === 'month' && (<><rect x="10" y="11.5" width="16" height="15" rx="2.5" /><path d="M10 16h16M14 9.5v3.5M22 9.5v3.5" /><circle cx="15" cy="20.5" r="1" fill={color} /><circle cx="18" cy="20.5" r="1" fill={color} /><circle cx="21" cy="20.5" r="1" fill={color} /></>)}
      {icon === 'crown' && <path d="M9.5 23l1.5-10 4.5 4.2L18 11l2.5 6.2L25 13l1.5 10h-17z" />}
      {icon === 'up' && (<><path d="M18 25V11" /><path d="M12.5 16.5L18 11l5.5 5.5" /></>)}
      {icon === 'bolt' && <path d="M19.5 9.5L11.5 19h6l-1 7.5 8-9.5h-6l1-7.5z" />}
      {icon === 'heart' && <path d="M18 25.5s-7.5-4.5-7.5-9.5a4.2 4.2 0 017.5-2.6 4.2 4.2 0 017.5 2.6c0 5-7.5 9.5-7.5 9.5z" />}
      {icon === 'return' && (<><path d="M11 18a7 7 0 101.8-4.7L11 15" /><path d="M11 10.5V15h4.5" /></>)}
      {icon === 'shield' && (<><path d="M18 9.5l7.5 3v5.5c0 4.5-3.2 7.8-7.5 9-4.3-1.2-7.5-4.5-7.5-9v-5.5l7.5-3z" /><path d="M14.8 18.2l2.2 2.2 4.3-4.3" /></>)}
      {icon === 'medal' && (<><path d="M13.5 9.5L18 15l4.5-5.5" /><circle cx="18" cy="20.5" r="5.5" /><path d="M18 18v2.5l1.8 1" /></>)}
      {icon === 'compass' && (<><circle cx="18" cy="18" r="8" /><path d="M21.5 14.5l-2 5-5 2 2-5 5-2z" /></>)}
      {icon === 'mountain' && <path d="M8.5 24.5l6.5-11 3.5 5.5 2.5-3.5 6.5 9h-19z" />}
    </svg>
  );
}
