import type { ReactNode } from 'react';

// Keep the same silhouettes in the full sidebar, collapsed rail and search results.
function navigationIcon(shape: ReactNode) {
  return function NavigationIcon({ size = 18, className }: { size?: number; className?: string }) {
    return (
      <svg
        className={className}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {shape}
      </svg>
    );
  };
}

export const OverviewIcon = navigationIcon(
  <>
    <path d="M3 10 11 3.4a1.6 1.6 0 0 1 2 0L21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
    <path d="M9 21v-8h6v8" fill="currentColor" fillOpacity=".22" />
  </>,
);

export const ProjectsIcon = navigationIcon(
  <>
    <path d="m12 2 9 5-9 5-9-5Z" fill="currentColor" fillOpacity=".2" />
    <path d="M3 7v10l9 5 9-5V7m-9 5v10" />
  </>,
);

export const DeploymentsIcon = navigationIcon(
  <>
    <path d="M2 11 22 3l-8 18-3.2-7Z" />
    <path d="M11 14 22 3l-8 18Z" fill="currentColor" fillOpacity=".2" />
    <path d="m6 16-3 3m6-1-3 3" />
  </>,
);

export const ActivityIcon = navigationIcon(
  <>
    <path d="M2 13h4l3-9 5 16 3.5-10 1.5 3h3" />
    <circle cx="9" cy="4" r="1.1" fill="currentColor" />
  </>,
);

export const MembersIcon = navigationIcon(
  <>
    <circle cx="9" cy="7.5" r="4" fill="currentColor" fillOpacity=".18" />
    <path d="M2 20c0-3.7 2.9-6 7-6s7 2.3 7 6M16 4a3.8 3.8 0 0 1 0 7m2 3c2.6.9 4 3 4 6" />
  </>,
);

export const SettingsIcon = navigationIcon(
  <>
    <path d="M3 7h4m5 0h9M3 17h10m5 0h3" />
    <g fill="currentColor" fillOpacity=".2">
      <circle cx="9.5" cy="7" r="2.6" />
      <circle cx="15.5" cy="17" r="2.6" />
    </g>
  </>,
);

export const DocumentationIcon = navigationIcon(
  <>
    <path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14" />
    <path d="M5.5 9q1.3-.4 3 .2M5.5 13q1.3-.4 3 .2" />
  </>,
);
