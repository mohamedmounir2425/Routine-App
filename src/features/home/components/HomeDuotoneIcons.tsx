import React from 'react';

export type MealIconType = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'sandwich';
export type MaintenanceIconCategory =
  | 'ac'
  | 'plumbing'
  | 'electrical'
  | 'appliances'
  | 'furniture'
  | 'general';
export type RecipeTraitType = 'favorites' | 'quick' | 'light' | 'available';

interface IconProps {
  size?: number;
  className?: string;
}

/**
 * Multi-color duotone SVG icons for meal types so they read warmly like emojis
 * while staying crisp and consistent across OS/browsers and light/dark themes.
 */
export const MealDuotoneIcon: React.FC<IconProps & { type: MealIconType }> = ({
  type,
  size = 18,
  className = '',
}) => {
  switch (type) {
    case 'breakfast':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <circle cx="12" cy="12" r="5" fill="#FBBF24" />
          <circle cx="12" cy="12" r="3" fill="#FDE68A" />
          <path
            d="M12 2.5V5M12 19v2.5M4.5 12H2M22 12h-2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"
            stroke="#F59E0B"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'lunch':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <path
            d="M4 11.5h16v2.2A7.3 7.3 0 0 1 12.7 21h-1.4A7.3 7.3 0 0 1 4 13.7v-2.2Z"
            fill="#F97316"
          />
          <path d="M5.5 11.5h13a6.5 6.5 0 0 0-13 0Z" fill="#FDBA74" />
          <path
            d="M3 11.5h18"
            stroke="#EA580C"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M9 5.5c0-1 .8-1.5.8-2.5M12.5 6c0-1 .8-1.6.8-2.7M16 5.5c0-1 .8-1.5.8-2.5"
            stroke="#FB923C"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'dinner':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <path
            d="M19.5 14.7A8.2 8.2 0 0 1 9.3 4.5a.6.6 0 0 0-.7-.8A9 9 0 1 0 20.3 15.4a.6.6 0 0 0-.8-.7Z"
            fill="#6366F1"
          />
          <path
            d="M18.6 15.7A7 7 0 0 1 8.5 5.4 7.5 7.5 0 0 0 18.6 15.7Z"
            fill="#A5B4FC"
            opacity="0.7"
          />
          <circle cx="17.5" cy="5.5" r="1.4" fill="#FDE047" />
          <circle cx="20.5" cy="9" r="0.9" fill="#FEF08A" />
        </svg>
      );
    case 'snack':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <circle cx="12" cy="12" r="9" fill="#D97706" />
          <circle cx="12" cy="12" r="7.2" fill="#FBBF24" />
          <circle cx="9.2" cy="9.4" r="1.25" fill="#78350F" />
          <circle cx="14.8" cy="10.2" r="1.1" fill="#78350F" />
          <circle cx="11.2" cy="14.2" r="1.2" fill="#78350F" />
          <circle cx="15.2" cy="14.8" r="1" fill="#78350F" />
        </svg>
      );
    case 'sandwich':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <path d="M3 16.5h18l-1.5 3.5h-15L3 16.5Z" fill="#D97706" />
          <path d="M3 13.2h18v2.2H3v-2.2Z" fill="#FDE047" />
          <path d="M2.5 11.4c1.5-1.2 3 1.2 4.5 0s3 1.2 4.5 0 3 1.2 4.5 0 3 1.2 4.5 0l.5 2H2l.5-2Z" fill="#22C55E" />
          <path d="M3 10.2 12 4l9 6.2H3Z" fill="#F59E0B" />
          <path d="M5.2 9.5 12 5.2l6.8 4.3H5.2Z" fill="#FCD34D" />
        </svg>
      );
  }
};

/**
 * Multi-color duotone SVG icons for Home Maintenance categories.
 */
export const MaintenanceDuotoneIcon: React.FC<IconProps & { category: MaintenanceIconCategory }> = ({
  category,
  size = 18,
  className = '',
}) => {
  switch (category) {
    case 'ac':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          <rect x="2.5" y="4.5" width="19" height="9" rx="3" fill="#38BDF8" />
          <rect x="4" y="6" width="16" height="6" rx="2" fill="#BAE6FD" />
          <path d="M6.5 10.5h11" stroke="#0284C7" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M8 16.2c-.5 1.2-.5 2.3 0 3.3M12 16c-.5 1.3-.5 2.5 0 3.6M16 16.2c-.5 1.2-.5 2.3 0 3.3" stroke="#0EA5E9" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'plumbing':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          <path d="M12 3.5C12 3.5 5.5 10.7 5.5 15a6.5 6.5 0 0 0 13 0c0-4.3-6.5-11.5-6.5-11.5Z" fill="#0EA5E9" />
          <path d="M9.6 15.2a2.6 2.6 0 0 0 2.6 2.6" stroke="#E0F2FE" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="9.2" cy="12" r="1.2" fill="#BAE6FD" />
        </svg>
      );
    case 'electrical':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          <path d="M13.5 2.5 5 13h6l-1.5 8.5L19 10.5h-6l.5-8Z" fill="#F59E0B" />
          <path d="M12.6 5.5 7.2 12h4.6l-.8 5.2 5.4-5.7h-4.6l.8-6Z" fill="#FEF08A" />
        </svg>
      );
    case 'appliances':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          <rect x="4" y="2.8" width="16" height="18.4" rx="3" fill="#6366F1" />
          <rect x="6" y="4.8" width="12" height="14.4" rx="2" fill="#C7D2FE" />
          <path d="M6 9.5h12" stroke="#4F46E5" strokeWidth="1.6" />
          <circle cx="15.5" cy="7.2" r="1" fill="#4338CA" />
          <circle cx="12" cy="14.4" r="3.2" fill="#818CF8" />
          <circle cx="12" cy="14.4" r="1.7" fill="#E0E7FF" />
        </svg>
      );
    case 'furniture':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          <rect x="4" y="6.5" width="16" height="7" rx="2.5" fill="#F59E0B" />
          <rect x="3" y="10.5" width="18" height="6" rx="2" fill="#D97706" />
          <path d="M6 16.5V20M18 16.5V20" stroke="#92400E" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'general':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          <path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9l-5 5a1.8 1.8 0 1 0 2.5 2.5l5-5a4.5 4.5 0 0 0 5.9-5.9l-2.6 2.6-2.5-.6-.6-2.5 3.2-2Z" fill="#64748B" />
          <circle cx="15.5" cy="8.5" r="1.5" fill="#CBD5E1" />
        </svg>
      );
  }
};

/**
 * Multi-color duotone SVG icons for recipe traits (favorites, quick, light, available).
 */
export const RecipeTraitIcon: React.FC<IconProps & { trait: RecipeTraitType }> = ({
  trait,
  size = 15,
  className = '',
}) => {
  switch (trait) {
    case 'favorites':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          <path
            d="M12 20.5S4 15.2 4 9.2A4.7 4.7 0 0 1 8.8 4.5c1.5 0 2.6.8 3.2 1.8.6-1 1.7-1.8 3.2-1.8A4.7 4.7 0 0 1 20 9.2c0 6-8 11.3-8 11.3Z"
            fill="#F43F5E"
          />
          <path d="M8.5 7.2a2.2 2.2 0 0 0-2 2.1" stroke="#FECDD3" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'quick':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          <path d="M13.5 2.5 5 13h6l-1.5 8.5L19 10.5h-6l.5-8Z" fill="#F59E0B" />
          <path d="M12.6 5.5 7.2 12h4.6l-.8 5.2 5.4-5.7h-4.6l.8-6Z" fill="#FEF08A" />
        </svg>
      );
    case 'light':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          <path d="M19.5 4.5C12.5 4.5 6 8.3 5 15.5c-.2 1.3.7 2.5 2 2.5 7.2-.8 12.5-6.5 12.5-13.5Z" fill="#10B981" />
          <path d="M5.5 19.5c2.2-3.5 6-7 11-9.5" stroke="#D1FAE5" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'available':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          <rect x="3.5" y="4.5" width="17" height="15" rx="3.5" fill="#10B981" />
          <path d="M7.5 12.2 10.6 15.3l6-6.2" stroke="#ECFDF5" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};

/**
 * Clean brand mark for the global Navbar instead of raw star emoji.
 */
export const AppBrandIcon: React.FC<IconProps> = ({ size = 20, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <circle cx="12" cy="12" r="5" fill="#34D399" />
    <circle cx="12" cy="12" r="2.8" fill="#CCFBF1" />
    <path
      d="M12 2.8v2.4M12 18.8v2.4M5.2 12H2.8M21.2 12h-2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"
      stroke="#2DD4BF"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);
