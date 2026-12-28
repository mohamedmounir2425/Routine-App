import React from 'react';
import { Link } from 'react-router-dom';
import { Archive, ChefHat, Eye, FolderKanban, Home, ListChecks, Lock, ShoppingBasket } from 'lucide-react';
import { useSharedHome, type SharedSectionKey } from './SharedHomeContext';

const SECTION_META: Record<SharedSectionKey, { label: string; to: string; icon: React.ReactNode }> = {
  shopping: { label: 'المشتريات', to: '/home/shopping', icon: <ShoppingBasket size={15} /> },
  kitchen_inventory: { label: 'خزين البيت', to: '/home/inventory', icon: <Archive size={15} /> },
  recipes: { label: 'أكلات البيت', to: '/home/recipes', icon: <ChefHat size={15} /> },
  home_tasks: { label: 'المهام المنزلية', to: '/home/tasks', icon: <ListChecks size={15} /> },
  home_projects: { label: 'مشاريع المنزل', to: '/home/projects', icon: <FolderKanban size={15} /> },
};

interface SharedSectionGateProps {
  section: SharedSectionKey | 'personal_only';
  title?: string;
  children: React.ReactNode;
}

/**
 * Prevents blank/confusing views when viewing a shared home where a section
 * is not shared ('none') or is strictly personal (e.g., Projects).
 */
export const SharedSectionGate: React.FC<SharedSectionGateProps> = ({
  section,
  title,
  children,
}) => {
  const { isViewingShared, sharedData, availableSharedHomes, activeSharedOwnerId, sectionPermission, setActiveSharedOwnerId } =
    useSharedHome();

  if (!isViewingShared) return <>{children}</>;

  const activeHome = availableSharedHomes.find(h => h.ownerUserId === activeSharedOwnerId);
  const ownerName = sharedData?.ownerDisplayName || activeHome?.ownerDisplayName || 'الشريك';
  const perms = sharedData?.permissions ?? activeHome?.permissions;

  const isLocked = section === 'personal_only' || sectionPermission(section) === 'none';
  if (!isLocked) return <>{children}</>;

  const availableLinks = (Object.keys(SECTION_META) as SharedSectionKey[]).filter(
    key => perms && perms[key] !== 'none'
  );

  const heading =
    section === 'personal_only'
      ? `${title || 'هذا القسم'} خاص ببيتك الشخصي`
      : `${title || SECTION_META[section].label} غير متشارك معك`;

  const description =
    section === 'personal_only'
      ? `لا تُشارك المشاريع الشخصية بين الحسابات. يمكنك العودة إلى بيتك الشخصي أو تصفح الأقسام المتاحة في منزل ${ownerName}.`
      : `شارك معك ${ownerName} أقساماً محددة فقط داخل منزله. إذا كنت تحتاج هذا القسم يمكنك طلب إضافته.`;

  return (
    <div
      dir="rtl"
      className="home-card-shadow flex flex-col items-center gap-4 rounded-2xl border border-home-border bg-home-panel px-6 py-14 text-center"
    >
      <span className="grid size-14 place-items-center rounded-2xl bg-home-raised text-home-muted">
        <Lock size={26} strokeWidth={2} />
      </span>

      <div className="max-w-md space-y-1.5">
        <h2 className="text-base font-black text-home-text">{heading}</h2>
        <p className="text-xs leading-relaxed text-home-muted">{description}</p>
      </div>

      {availableLinks.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <span className="w-full text-[11px] font-bold text-home-muted">
            الأقسام المتاحة في منزل {ownerName}:
          </span>
          {availableLinks.map(key => {
            const meta = SECTION_META[key];
            return (
              <Link
                key={key}
                to={meta.to}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-home-border bg-home-raised px-3.5 text-xs font-bold text-home-text no-underline transition-colors hover:border-home-accent hover:text-home-accent"
              >
                {meta.icon}
                <span>{meta.label}</span>
              </Link>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={() => setActiveSharedOwnerId(null)}
        className="mt-1 inline-flex h-9.5 items-center gap-1.5 rounded-xl bg-home-button px-5 text-xs font-extrabold text-home-button-text shadow-xs transition-all hover:bg-home-button-hover"
      >
        <Home size={15} />
        <span>الرجوع إلى بيتي</span>
      </button>
    </div>
  );
};

/**
 * Calm inline notice shown when a user opens a shared section with read-only ('view') permission.
 */
export const ReadOnlyBanner: React.FC<{ sectionLabel: string }> = ({ sectionLabel }) => {
  const { isViewingShared, sharedData, availableSharedHomes, activeSharedOwnerId } = useSharedHome();
  if (!isViewingShared) return null;
  const ownerName =
    sharedData?.ownerDisplayName ||
    availableSharedHomes.find(h => h.ownerUserId === activeSharedOwnerId)?.ownerDisplayName ||
    'صاحب البيت';

  return (
    <div
      dir="rtl"
      className="flex items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-800 dark:text-amber-200"
    >
      <Eye size={14} className="shrink-0" />
      <span>
        وضع مشاهدة فقط: يمكنك تصفح {sectionLabel} في منزل {ownerName} دون تعديل أو حذف.
      </span>
    </div>
  );
};
