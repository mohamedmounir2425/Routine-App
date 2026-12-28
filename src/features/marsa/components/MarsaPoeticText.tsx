import type { ReactNode } from 'react';
import { cn } from '../../../lib/utils';

export interface MarsaPoeticTextProps {
  children: ReactNode;
  className?: string;
  as?: 'p' | 'blockquote' | 'span';
}

/**
 * Dual typography voice reserved strictly for the 3 poetic moments in «مِرسى»:
 * 1) Ayah / Dua / serene meaning
 * 2) Good-Day Letter body
 * 3) "ليه بدأت؟" line
 */
export function MarsaPoeticText({
  children,
  className,
  as = 'p',
}: MarsaPoeticTextProps) {
  const Tag = as;
  return (
    <Tag
      className={cn(
        "font-['Amiri','Traditional_Arabic','Geeza_Pro',Georgia,serif] leading-[2.05] tracking-[0.005em] [font-feature-settings:'cv01','cv02','calt','liga']",
        className
      )}
    >
      {children}
    </Tag>
  );
}
