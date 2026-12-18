import React from 'react';
import {
  Cuboid,
  FileText,
  History,
  Home,
  Layers,
  Settings,
  Shield,
  UserCheck,
  Users,
} from 'lucide-react';

export type NavIconName =
  | 'home'
  | 'premise'
  | 'agreements'
  | 'tenants'
  | 'templates'
  | 'property'
  | 'team'
  | 'activity'
  | 'settings';

interface NavIconProps {
  name: NavIconName;
  filled?: boolean;
  className?: string;
}

export const NavIcon: React.FC<NavIconProps> = ({
  name,
  filled = false,
  className = 'w-4 h-4',
}) => {
  if (!filled) {
    switch (name) {
      case 'home':
        return <Home className={className} />;
      case 'premise':
        return <Cuboid className={className} />;
      case 'agreements':
        return <FileText className={className} />;
      case 'tenants':
        return <Users className={className} />;
      case 'templates':
        return <Layers className={className} />;
      case 'property':
        return <Shield className={className} />;
      case 'team':
        return <UserCheck className={className} />;
      case 'activity':
        return <History className={className} />;
      case 'settings':
        return <Settings className={className} />;
    }
  }

  switch (name) {
    case 'home':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="currentColor"
            fillRule="evenodd"
            clipRule="evenodd"
            d="M11.37 2.75a1 1 0 0 1 1.26 0l8 6.4A1 1 0 0 1 21 9.93V19.5A1.5 1.5 0 0 1 19.5 21H4.5A1.5 1.5 0 0 1 3 19.5V9.93a1 1 0 0 1 .37-.78l8-6.4ZM9.75 21v-6.75A1.25 1.25 0 0 1 11 13h2a1.25 1.25 0 0 1 1.25 1.25V21h-4.5Z"
          />
        </svg>
      );

    case 'premise':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="currentColor"
            fillOpacity="0.42"
            d="M12 2.4 20.5 7.1 12 11.8 3.5 7.1 12 2.4Z"
          />
          <path
            fill="currentColor"
            fillOpacity="0.72"
            d="M3.5 7.8 11.5 12.2V21.5L3.5 17.1V7.8Z"
          />
          <path
            fill="currentColor"
            d="M20.5 7.8 12.5 12.2V21.5L20.5 17.1V7.8Z"
          />
        </svg>
      );

    case 'agreements':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="currentColor"
            fillRule="evenodd"
            clipRule="evenodd"
            d="M6.5 2.5h7.4v4.7c0 .72.58 1.3 1.3 1.3h4.3V20a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V4.5a2 2 0 0 1 2-2ZM8 12a.75.75 0 0 0 0 1.5h8a.75.75 0 0 0 0-1.5H8Zm0 3.6a.75.75 0 0 0 0 1.5h5.5a.75.75 0 0 0 0-1.5H8Z"
          />
          <path
            fill="currentColor"
            fillOpacity="0.45"
            d="M15.1 2.7 19.3 7.3h-4.2V2.7Z"
          />
        </svg>
      );

    case 'tenants':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="9.2" cy="7.5" r="3.4" fill="currentColor" />
          <path
            fill="currentColor"
            d="M2.5 19.6c0-3.3 2.95-5.6 6.7-5.6s6.7 2.3 6.7 5.6c0 .77-.63 1.4-1.4 1.4H3.9a1.4 1.4 0 0 1-1.4-1.4Z"
          />
          <circle cx="16.8" cy="8.7" r="2.6" fill="currentColor" fillOpacity="0.72" />
          <path
            fill="currentColor"
            fillOpacity="0.72"
            d="M16.1 14.3c2.95.3 5.4 2.35 5.4 5.3 0 .77-.63 1.4-1.4 1.4h-2.95c.2-2-.25-4.45-1.05-6.7Z"
          />
        </svg>
      );

    case 'templates':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 2.5 21.4 7.4 12 12.3 2.6 7.4 12 2.5Z"
          />
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m3.2 12.5 8.8 4.6 8.8-4.6M3.2 16.9l8.8 4.6 8.8-4.6"
          />
        </svg>
      );

    case 'property':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="currentColor"
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 2.3 4.3 5.4a1.2 1.2 0 0 0-.8 1.13v4.9c0 5 3.65 9.1 8.18 10.35.21.06.43.06.64 0C16.85 20.53 20.5 16.43 20.5 11.43V6.53a1.2 1.2 0 0 0-.8-1.13L12 2.3Zm-1.1 12.45L7.95 11.8l1.2-1.2 1.75 1.75 4.05-4.05 1.2 1.2-5.25 5.25Z"
          />
        </svg>
      );

    case 'team':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="9.3" cy="7.5" r="3.5" fill="currentColor" />
          <path
            fill="currentColor"
            d="M2.5 19.6c0-3.35 3-5.6 6.8-5.6s6.8 2.25 6.8 5.6c0 .77-.63 1.4-1.4 1.4H3.9a1.4 1.4 0 0 1-1.4-1.4Z"
          />
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m16.3 11.2 1.9 1.9 3.6-3.8"
          />
        </svg>
      );

    case 'activity':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12.5" cy="12" r="8" fill="currentColor" fillOpacity="0.22" />
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4.5 12a8 8 0 1 1 2.35 5.66M4.5 12V8.2M4.5 12h3.8M12.5 7.8v4.3l3 1.8"
          />
        </svg>
      );

    case 'settings':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="currentColor"
            fillRule="evenodd"
            clipRule="evenodd"
            d="M10.6 2.7h2.8l.5 2.3a7.6 7.6 0 0 1 1.7.7l2-1.3 2 2-1.3 2a7.6 7.6 0 0 1 .7 1.7l2.3.5v2.8l-2.3.5a7.6 7.6 0 0 1-.7 1.7l1.3 2-2 2-2-1.3a7.6 7.6 0 0 1-1.7.7l-.5 2.3h-2.8l-.5-2.3a7.6 7.6 0 0 1-1.7-.7l-2 1.3-2-2 1.3-2a7.6 7.6 0 0 1-.7-1.7l-2.3-.5v-2.8l2.3-.5a7.6 7.6 0 0 1 .7-1.7l-1.3-2 2-2 2 1.3a7.6 7.6 0 0 1 1.7-.7l.5-2.3ZM12 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Z"
          />
        </svg>
      );
  }
};
