import React, { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Download, Share, PlusSquare, Smartphone } from 'lucide-react';
import {
  getLoadedDocumentManifestSpace,
  getPwaSpaceConfig,
  getPwaSpaceFromPathname,
  getSpacePwaIconUrl,
  isIosBrowser,
  type PwaSpaceId,
} from '../../config/pwaSpaces';
import { useTranslation } from '../../i18n';
import { ResponsiveOverlay } from '../ui/ResponsiveOverlay';

interface SpacePwaInstallModalProps {
  guideSpaceId: PwaSpaceId | null;
  onCloseGuide: () => void;
  promptSpaceId?: PwaSpaceId;
  canPrompt: boolean;
  activePwaSpace?: PwaSpaceId;
  onInstallSpacePwa: (spaceId: PwaSpaceId) => Promise<string>;
}

export const SpacePwaInstallModal: React.FC<SpacePwaInstallModalProps> = ({
  guideSpaceId,
  onCloseGuide,
  promptSpaceId,
  canPrompt,
  activePwaSpace,
  onInstallSpacePwa,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { language } = useTranslation();
  const ar = language === 'ar';

  const params = new URLSearchParams(location.search);
  const queryInstall = params.get('install') === '1';
  const routeSpace = getPwaSpaceFromPathname(location.pathname);
  const loadedSpace = getLoadedDocumentManifestSpace();

  const targetSpaceId: PwaSpaceId | null =
    guideSpaceId ?? (queryInstall ? loadedSpace ?? routeSpace ?? 'today' : null);

  const space = targetSpaceId ? getPwaSpaceConfig(targetSpaceId) : undefined;
  const open = !!space;

  const clearInstallParam = () => {
    const nextParams = new URLSearchParams(location.search);
    if (!nextParams.has('install')) return;
    nextParams.delete('install');
    const search = nextParams.toString();
    navigate(
      { pathname: location.pathname, search: search ? `?${search}` : '', hash: location.hash },
      { replace: true },
    );
  };

  const handleClose = () => {
    onCloseGuide();
    clearInstallParam();
  };

  // Escape handler cleanup stays handled by ResponsiveOverlay
  useEffect(() => {
    if (!open && queryInstall) {
      clearInstallParam();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, queryInstall]);

  if (!space) return null;

  const isThisSpacePromptReady = canPrompt && promptSpaceId === space.id && loadedSpace === space.id;
  const isAlreadyActiveStandalone = activePwaSpace === space.id;
  const isIos = isIosBrowser();
  const spaceName = ar ? space.nameAr : space.nameEn;
  const spaceShortName = ar ? space.shortNameAr : space.shortNameEn;
  const spaceDesc = ar ? space.descAr : space.descEn;

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={(next) => {
        if (!next) handleClose();
      }}
      title={ar ? `تثبيت مساحة ${spaceShortName}` : `Install ${spaceShortName}`}
      description={ar ? 'ثبّت هذه المساحة كتطبيق مستقل على جهازك' : 'Install this space as a standalone app on your device'}
      dir={ar ? 'rtl' : 'ltr'}
      desktopClassName="max-w-md"
    >
      <div className="space-y-4 pb-2 font-['Tajawal']">
        {/* Space Preview Card */}
        <div
          className="flex items-center gap-3.5 rounded-2xl border border-border-default bg-bg-subtle p-4"
        >
          <img
            src={getSpacePwaIconUrl(space.id, 192)}
            alt={spaceName}
            className="w-16 h-16 rounded-[18px] shadow-md shrink-0 object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-black text-text-primary truncate">{spaceName}</h3>
              {space.optional && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-space-soft border border-space-border text-space-text">
                  {ar ? 'اختياري' : 'Optional'}
                </span>
              )}
            </div>
            <p className="text-xs text-text-muted mt-1 leading-relaxed">{spaceDesc}</p>
          </div>
        </div>

        {/* Status / Action Body */}
        {isAlreadyActiveStandalone ? (
          <div className="flex items-center gap-2.5 rounded-2xl border border-success-border bg-success-soft p-3.5 text-xs font-bold text-success-text">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>
              {ar
                ? 'هذه المساحة مثبّتة وتعمل كتطبيق مستقل بالفعل.'
                : 'This space is already installed and running as a standalone app.'}
            </span>
          </div>
        ) : isThisSpacePromptReady ? (
          <button
            type="button"
            onClick={async () => {
              await onInstallSpacePwa(space.id);
              handleClose();
            }}
            className="w-full min-h-12 flex items-center justify-center gap-2 rounded-2xl bg-space-primary text-space-primary-fg font-bold text-sm hover:bg-space-primary-hover transition-colors cursor-pointer shadow-md"
          >
            <Download className="w-4 h-4" />
            <span>{ar ? `تثبيت مساحة ${spaceShortName} الآن` : `Install ${spaceShortName} now`}</span>
          </button>
        ) : isIos ? (
          <div className="space-y-2.5 rounded-2xl border border-border-default bg-bg-subtle p-4 text-xs text-text-secondary">
            <p className="font-bold text-text-primary">
              {ar ? 'لتثبيت هذه المساحة على iPhone / iPad:' : 'To install on iPhone / iPad:'}
            </p>
            <div className="flex items-center gap-2.5">
              <span className="grid size-7 place-items-center rounded-lg bg-space-soft text-space-text shrink-0">
                <Share className="w-4 h-4" />
              </span>
              <span>
                {ar
                  ? '1. اضغط على زر المشاركة (Share) في شريط Safari.'
                  : '1. Tap the Share button in the Safari toolbar.'}
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="grid size-7 place-items-center rounded-lg bg-space-soft text-space-text shrink-0">
                <PlusSquare className="w-4 h-4" />
              </span>
              <span>
                {ar
                  ? '2. اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).'
                  : '2. Choose "Add to Home Screen".'}
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-2 rounded-2xl border border-border-default bg-bg-subtle p-4 text-xs text-text-secondary leading-relaxed">
            <div className="flex items-center gap-2 font-bold text-text-primary">
              <Smartphone className="w-4 h-4 text-space-text shrink-0" />
              <span>{ar ? 'خطوة أخيرة من المتصفح' : 'One last step from your browser'}</span>
            </div>
            <p>
              {ar
                ? 'اضغط على أيقونة التثبيت في شريط العنوان أو افتح قائمة المتصفح واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». إذا كانت المساحة مثبّتة مسبقاً ستفتح مباشرة كتطبيق.'
                : 'Click the install icon in the address bar or open the browser menu and select "Install app" or "Add to Home screen". If already installed, it will launch directly.'}
            </p>
          </div>
        )}

        <p className="text-[11px] text-text-muted text-center">
          {ar
            ? 'جميع المساحات تشارك نفس الحساب والبيانات المحلية، ويمكنك التنقل بينها في أي وقت.'
            : 'All spaces share the same account and local data, and you can switch between them anytime.'}
        </p>

        <button
          type="button"
          onClick={handleClose}
          className="w-full min-h-11 rounded-2xl border border-border-default bg-bg-surface text-text-secondary hover:text-text-primary font-bold text-xs transition-colors cursor-pointer"
        >
          {ar ? 'إغلاق' : 'Close'}
        </button>
      </div>
    </ResponsiveOverlay>
  );
};
