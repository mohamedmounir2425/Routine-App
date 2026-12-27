import { HomeButton } from '../components/HomeButton';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import { useEffect, useMemo, useRef, useState, type ClipboardEvent } from 'react';
import { liveQuery } from 'dexie';
import { db } from '../../../db/database';
import { useAuth } from '../../../context/AuthContext';
import type { HouseholdItem } from '../inventory/householdItemModel';
import { HomeModal } from '../components/HomeModal';
import { ConfirmOverlay } from '../../../components/ui/ResponsiveOverlay';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Heart,
  ImagePlus,
  Leaf,
  Link2,
  ListOrdered,
  Loader2,
  Minus,
  Plus,
  Sparkles,
  StickyNote,
  Trash2,
  Upload,
  Users,
  UtensilsCrossed,
  Video,
  X,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import {
  CreatableChipPicker,
  DurationPickerField,
  HomeFieldLabel,
  HomeFocusSection,
  HomeSectionLauncher,
  HomeSelectPicker,
  HomeSummaryPill,
  HomeTogglePill,
  StepperPresetField,
  useFormFocusSection,
} from '../components/HomeFormPrimitives';
import {
  addCustomMealSlot,
  addCustomUnit,
  getOrderedMealSlots,
  getUnitMeta,
  getVisibleUnits,
  suggestUnitsForItem,
  useHomePreferences,
} from '../homePreferences';
import { getMealSlotMeta } from '../homeMealPlan';
import {
  emptyRecipe,
  extractYouTubeVideoId,
  getVideoSourceLabel,
  getYouTubeThumbnailUrl,
  isExpiringSocialImageUrl,
  normalizeFoodText,
  safeMediaUrl,
  type Recipe,
  type RecipeDraft,
  type SharedRecipePayload,
} from './recipeModel';
import { fetchRecipeLinkPreview, fetchYouTubeTitle, uploadRecipeImage } from './recipeMediaService';
import { deleteRecipe, saveRecipe } from './recipeRepository';

const CULINARY_EXTRA_UNITS = [
  'كوب',
  'ملعقة كبيرة',
  'ملعقة صغيرة',
  'فص',
  'رشة',
  'حبة',
  'حزمة',
] as const;

function normalizeNumericToken(token: string): string {
  return token
    .trim()
    .replace(/[٠-٩]/g, ch => String(ch.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, ch => String(ch.charCodeAt(0) - 1776))
    .replace(/[٫,]/g, '.');
}

function parseIngredientQuantity(raw: string): { qty: string; unit: string } {
  const text = raw.trim();
  if (!text) return { qty: '', unit: '' };

  const fractionMap: Array<[RegExp, string]> = [
    [/^(?:ثلاثة|تلات)\s*(?:أرباع|اربع|تربع)\s*(.*)$/, '0.75'],
    [/^(?:نصف|نص)\s*(.*)$/, '0.5'],
    [/^(?:ربع)\s*(.*)$/, '0.25'],
  ];
  for (const [re, qty] of fractionMap) {
    const m = text.match(re);
    if (m) return { qty, unit: (m[1] ?? '').trim() };
  }

  const numMatch = text.match(/^([0-9٠-٩۰-۹]+(?:[.٫,][0-9٠-٩۰-۹]+)?)\s*(.*)$/);
  if (numMatch) {
    return {
      qty: normalizeNumericToken(numMatch[1]),
      unit: (numMatch[2] ?? '').trim(),
    };
  }

  return { qty: '', unit: text };
}

function composeIngredientQuantity(qty: string, unit: string): string {
  const q = qty.trim();
  const u = unit.trim();
  if (q && u) return `${q} ${u}`;
  return q || u;
}

export function RecipeDialog({
  recipe,
  creating,
  initialEditing,
  initialShare,
  onClose,
  onSaved,
}: {
  recipe?: Recipe;
  creating: boolean;
  initialEditing?: boolean;
  initialShare?: SharedRecipePayload | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { user } = useAuth();
  const prefs = useHomePreferences();
  const orderedMealSlots = getOrderedMealSlots(prefs);
  const ingredientUnits = useMemo(() => {
    const base = getVisibleUnits(prefs).map(u => u.label);
    return [...new Set([...base, ...CULINARY_EXTRA_UNITS])];
  }, [prefs]);
  const [editing, setEditing] = useState(initialEditing ?? creating);
  const [draft, setDraft] = useState<RecipeDraft>(() => {
    if (recipe) {
      return { ...recipe, ingredients: recipe.ingredients.map(item => ({ ...item })), steps: [...recipe.steps] };
    }
    const base = emptyRecipe();
    if (creating && initialShare) {
      return {
        ...base,
        title: initialShare.title,
        videoUrl: initialShare.videoUrl,
        notes: initialShare.notes,
      };
    }
    return base;
  });
  const [stepsText, setStepsText] = useState(recipe?.steps.join('\n') ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState<'discard' | 'delete' | null>(null);
  const [failedImage, setFailedImage] = useState(false);
  const [catalog, setCatalog] = useState<HouseholdItem[]>([]);
  const [mediaLinkOpen, setMediaLinkOpen] = useState(() =>
    Boolean(recipe?.videoUrl?.trim() || (creating && initialShare?.videoUrl?.trim()))
  );
  const [directImgUrlOpen, setDirectImgUrlOpen] = useState(false);
  const focus = useFormFocusSection<'meals' | 'ingredients' | 'time' | 'steps' | 'notes'>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [fetchingVideoMeta, setFetchingVideoMeta] = useState(false);
  const [mediaNotice, setMediaNotice] = useState('');
  const [mediaError, setMediaError] = useState('');
  const autoThumbFromYoutubeRef = useRef<string>('');
  const latestVideoUrlRef = useRef<string>(recipe?.videoUrl ?? (creating ? initialShare?.videoUrl ?? '' : ''));
  const sharePreviewFetchedRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMediaLinkOpen(Boolean(recipe?.videoUrl?.trim() || (creating && initialShare?.videoUrl?.trim())));
    setDirectImgUrlOpen(false);
    focus.resetFocus(null);
    setMediaNotice('');
    setMediaError('');
    setUploadingImage(false);
    setFetchingVideoMeta(false);
    autoThumbFromYoutubeRef.current = '';
    latestVideoUrlRef.current = recipe?.videoUrl ?? (creating ? initialShare?.videoUrl ?? '' : '');
    sharePreviewFetchedRef.current = false;
  }, [recipe?.id, creating, initialShare?.sourceUrl]);

  const stepLineCount = useMemo(
    () => stepsText.split('\n').map(l => l.trim()).filter(Boolean).length,
    [stepsText]
  );

  useEffect(() => {
    const sub = liveQuery(() => db.householdItems.toArray()).subscribe({ next: setCatalog });
    return () => sub.unsubscribe();
  }, []);
  const initial = recipe ?? emptyRecipe();
  const dirty = editing && (JSON.stringify({ ...draft, steps: stepsText.split('\n') }) !== JSON.stringify({ ...initial, steps: initial.steps.length ? initial.steps : [''] }));
  const close = () => { if (busy) return; if (dirty) setConfirm('discard'); else onClose(); };
  const update = <K extends keyof RecipeDraft>(key: K, value: RecipeDraft[K]) => setDraft(current => ({ ...current, [key]: value }));

  const runLinkPreview = async (targetUrl: string) => {
    const cleaned = targetUrl.trim();
    if (!cleaned || fetchingVideoMeta) return;
    setMediaError('');
    const ytId = extractYouTubeVideoId(cleaned);
    if (ytId) {
      const thumb = getYouTubeThumbnailUrl(ytId);
      setDraft(current => {
        const shouldFillThumb = !current.imageUrl.trim() || current.imageUrl === autoThumbFromYoutubeRef.current;
        if (shouldFillThumb) {
          autoThumbFromYoutubeRef.current = thumb;
          return { ...current, imageUrl: thumb };
        }
        return current;
      });
      setMediaNotice('تم جلب صورة الفيديو من YouTube ✓');
      setFetchingVideoMeta(true);
      try {
        const ytTitle = await fetchYouTubeTitle(cleaned);
        if (ytTitle) {
          setDraft(current => (current.title.trim() ? current : { ...current, title: ytTitle }));
          setMediaNotice('تم جلب صورة وعنوان الفيديو ✓');
        }
      } finally {
        setFetchingVideoMeta(false);
      }
      return;
    }

    setFetchingVideoMeta(true);
    setMediaNotice('جارٍ جلب صورة وعنوان الرابط…');
    try {
      const preview = await fetchRecipeLinkPreview(cleaned);
      if (!preview) {
        setMediaNotice('تم قبول الرابط — لم نجد صورة تلقائية، يمكنك رفع صورة أو المتابعة');
        return;
      }
      let gotAny = false;
      if (preview.title) {
        gotAny = true;
        setDraft(current => (current.title.trim() ? current : { ...current, title: preview.title }));
      }
      if (preview.imageUrl) {
        gotAny = true;
        autoThumbFromYoutubeRef.current = '';
        setDraft(current => (current.imageUrl.trim() ? current : { ...current, imageUrl: preview.imageUrl }));
      }
      if (preview.mirrored && preview.imageUrl) {
        setMediaNotice('تم جلب بيانات الرابط وحفظ الصورة ✓');
      } else if (preview.blockedByLogin && !gotAny) {
        setMediaNotice('تم قبول الرابط — البوست خاص، يمكنك رفع صورة يدوياً أو المتابعة بدونه');
      } else if (gotAny) {
        setMediaNotice('تم جلب بيانات الرابط ✓');
      } else {
        setMediaNotice('تم قبول الرابط — لم نجد صورة تلقائية، يمكنك رفع صورة أو المتابعة');
      }
    } finally {
      setFetchingVideoMeta(false);
    }
  };

  useEffect(() => {
    if (!creating || !initialShare?.sourceUrl || sharePreviewFetchedRef.current) return;
    sharePreviewFetchedRef.current = true;
    void runLinkPreview(initialShare.sourceUrl);
  }, [creating, initialShare?.sourceUrl]);

  const handleVideoUrlChange = (nextUrl: string) => {
    latestVideoUrlRef.current = nextUrl;
    setMediaError('');
    const videoId = extractYouTubeVideoId(nextUrl);
    if (videoId) {
      const thumb = getYouTubeThumbnailUrl(videoId);
      setDraft(current => {
        const shouldFillThumb =
          !current.imageUrl.trim() || current.imageUrl === autoThumbFromYoutubeRef.current;
        if (shouldFillThumb) {
          autoThumbFromYoutubeRef.current = thumb;
          return { ...current, videoUrl: nextUrl, imageUrl: thumb };
        }
        return { ...current, videoUrl: nextUrl };
      });
      setMediaNotice('تم جلب صورة الفيديو من YouTube ✓');

      if (!draft.title.trim()) {
        setFetchingVideoMeta(true);
        void fetchYouTubeTitle(nextUrl)
          .then(ytTitle => {
            if (!ytTitle || latestVideoUrlRef.current !== nextUrl) return;
            setDraft(current =>
              current.title.trim() ? current : { ...current, title: ytTitle }
            );
            setMediaNotice('تم جلب صورة وعنوان الفيديو ✓');
          })
          .finally(() => {
            if (latestVideoUrlRef.current === nextUrl) {
              setFetchingVideoMeta(false);
            }
          });
      }
    } else {
      setFetchingVideoMeta(false);
      update('videoUrl', nextUrl);
    }
  };

  const handleImageFile = async (file: Blob) => {
    if (uploadingImage) return;
    setUploadingImage(true);
    setMediaError('');
    setMediaNotice('');
    try {
      const { publicUrl } = await uploadRecipeImage(file, user?.id);
      autoThumbFromYoutubeRef.current = '';
      setDraft(current => ({ ...current, imageUrl: publicUrl }));
      setMediaNotice('تم رفع الصورة بنجاح ✓');
    } catch (reason) {
      setMediaError(reason instanceof Error ? reason.message : 'تعذر رفع الصورة.');
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFormPaste = (event: ClipboardEvent<HTMLFormElement>) => {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          void handleImageFile(file);
        }
        return;
      }
    }
  };

  const isExpiringImage = isExpiringSocialImageUrl(draft.imageUrl);
  const submit = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { await saveRecipe({ ...draft, steps: stepsText.split('\n') }, recipe); onSaved(recipe ? 'تم حفظ تغييرات الوصفة.' : 'تمت إضافة الوصفة.'); onClose(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر الحفظ. حاول تاني.'); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!recipe || busy) return;
    setBusy(true); setError('');
    try { await deleteRecipe(recipe); onSaved('تم حذف الوصفة.'); onClose(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر الحذف.'); setConfirm(null); }
    finally { setBusy(false); }
  };
  let image = '', video = '', draftImage = '';
  try { image = safeMediaUrl(recipe?.imageUrl ?? ''); } catch { /* Invalid legacy links are never rendered. */ }
  try { video = safeMediaUrl(recipe?.videoUrl ?? '', true); } catch { /* Invalid legacy links are never rendered. */ }
  try { draftImage = safeMediaUrl(draft.imageUrl); } catch { draftImage = ''; }
  return <>
      <HomeModal open={true} onClose={close} title={creating ? 'إضافة وصفة' : editing ? 'تعديل الوصفة' : recipe?.title ?? 'الوصفة'} width={760} className="recipe-dialog [--recipe-ink:var(--home-text)] [--recipe-muted:var(--home-muted)] [--recipe-border:var(--home-border)] [--recipe-accent:var(--home-accent)] text-[var(--recipe-ink)] font-[inherit] text-[14px] leading-[1.6] [color-scheme:inherit] bg-home-panel border border-solid border-home-border [box-shadow:0_24px_60px_rgba(0,_0,_0,_0.25)] flex flex-col overflow-hidden [&_button]:cursor-pointer [&_button]:touch-manipulation [&_button]:font-[inherit] [&_button:disabled]:opacity-[.55] [&_button:disabled]:cursor-wait [&_:focus-visible]:[outline:2px_solid_var(--home-accent)] [&_:focus-visible]:[outline-offset:2px] [&_fieldset]:[border:0] [&_fieldset]:p-0 [&_legend]:font-bold [&_legend]:text-[13px] [&_legend]:mb-1.5 [&_legend]:w-full" onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && editing) { event.preventDefault(); void submit(); } }}>
        <header className="recipe-dialog-header [.home-theme_&]:!bg-home-panel [.home-theme_&]:!shadow-none flex justify-between items-start gap-3 p-[16px_20px] border-b border-solid border-b-home-border shrink-0 [&_h2]:text-[18px] [&_h2]:font-extrabold [&_h2]:m-0 [&_p]:text-[12px] [&_p]:text-[var(--recipe-muted)] [&_p]:m-[2px_0_0]">
          <div><h2>{creating ? 'إضافة وصفة' : editing ? 'تعديل الوصفة' : recipe?.title}</h2><p>{editing ? 'الاسم يكفي للحفظ. باقي التفاصيل اختيارية.' : 'المكونات وطريقة التحضير والتفاصيل المحفوظة.'}</p></div>
          <HomeButton icon={<X size={20} />} type="button" onClick={close} disabled={busy} className="recipe-icon-button size-10 min-h-10 min-w-10 inline-flex items-center justify-center border border-solid border-border-default rounded-[10px] bg-home-input text-[var(--recipe-ink)] [transition:all_.15s_ease] hover:border-home-accent hover:text-home-accent" aria-label="إغلاق"></HomeButton>
        </header>
        {editing ? <form id="recipe-form" onPaste={handleFormPaste} className="recipe-dialog-body min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain p-4 sm:p-5 flex flex-col gap-4 [&>*]:shrink-0 [&_h3]:text-[15px] [&_h3]:font-extrabold [&_h3]:m-[0_0_8px] [&_h3]:text-[var(--recipe-ink)]" onSubmit={event => { event.preventDefault(); void submit(); }}>
          {/* Hidden reusable image picker */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={event => {
              const file = event.target.files?.[0];
              if (file) void handleImageFile(file);
            }}
          />

          {/* SECTION 1: Required Title + Smart Contextual Media */}
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5 text-xs font-bold text-text-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span>اسم الوصفة</span>
                <span className="font-bold text-danger-base" aria-hidden="true">*</span>
                <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
              </span>
              <Input
                autoFocus={creating}
                required
                maxLength={160}
                value={draft.title}
                onChange={event => update('title', event.target.value)}
                placeholder="مثلاً: سندوتش فراخ بالفلفل"
              />
            </label>

            {/* Upload progress */}
            {uploadingImage && (
              <div className="flex items-center gap-2 rounded-xl border border-space-border bg-space-soft px-3.5 py-2.5 text-xs font-bold text-space-text">
                <Loader2 className="size-4 animate-spin shrink-0" />
                <span>جارٍ تحسين ورفع الصورة…</span>
              </div>
            )}

            {/* Cover Preview Card when image exists */}
            {draftImage && !uploadingImage && (
              <div className="relative overflow-hidden rounded-2xl border border-border-default bg-bg-subtle">
                <img
                  src={draftImage}
                  alt="معاينة صورة الوصفة"
                  referrerPolicy="no-referrer"
                  className="h-36 sm:h-44 w-full object-cover"
                  onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/35 to-transparent" />
                <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                    <ImagePlus className="size-3.5" />
                    <span>
                      {extractYouTubeVideoId(draft.videoUrl) && draftImage === autoThumbFromYoutubeRef.current
                        ? 'غلاف YouTube'
                        : 'صورة الوصفة'}
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex h-8 items-center gap-1 rounded-full bg-white/92 px-2.5 text-[11px] font-bold text-slate-900 shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
                    >
                      <Upload className="size-3" />
                      <span>تغيير الصورة</span>
                    </button>
                    <button
                      type="button"
                      aria-label="إزالة الصورة"
                      onClick={() => {
                        autoThumbFromYoutubeRef.current = '';
                        update('imageUrl', '');
                        setMediaNotice('');
                      }}
                      className="grid size-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-rose-600 cursor-pointer"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Quick 2-Button Media Bar when empty */}
            {!draftImage && !uploadingImage && !mediaLinkOpen && !draft.videoUrl.trim() && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMediaLinkOpen(true)}
                  className="inline-flex min-h-9.5 items-center gap-1.5 rounded-xl border border-dashed border-border-strong bg-bg-subtle/60 px-3 text-xs font-bold text-text-secondary transition-colors hover:border-space-border hover:bg-space-soft/50 hover:text-space-text cursor-pointer"
                >
                  <Video className="size-3.5 text-space-text" />
                  <span>لصق رابط فيديو</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-9.5 items-center gap-1.5 rounded-xl border border-dashed border-border-strong bg-bg-subtle/60 px-3 text-xs font-bold text-text-secondary transition-colors hover:border-space-border hover:bg-space-soft/50 hover:text-space-text cursor-pointer"
                >
                  <ImagePlus className="size-3.5 text-space-text" />
                  <span>إضافة صورة</span>
                </button>
                <span className="hidden text-[11px] font-medium text-text-muted md:inline">
                  أو الصق صورة بـ Ctrl+V
                </span>
              </div>
            )}

            {/* Video Link Box (expanded on click or when link exists) */}
            {(mediaLinkOpen || draft.videoUrl.trim()) && (
              <div className="flex flex-col gap-2.5 rounded-2xl border border-border-default bg-bg-subtle/50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-text-primary">
                    <Video className="size-3.5 text-space-text" />
                    <span>رابط الفيديو</span>
                    {fetchingVideoMeta && <Loader2 className="size-3.5 animate-spin text-space-text" />}
                  </span>
                  <button
                    type="button"
                    aria-label="إغلاق رابط الفيديو"
                    onClick={() => {
                      if (draft.videoUrl.trim()) {
                        latestVideoUrlRef.current = '';
                        update('videoUrl', '');
                        setMediaNotice('');
                        setMediaError('');
                      }
                      setMediaLinkOpen(false);
                      setDirectImgUrlOpen(false);
                    }}
                    className="grid size-7 place-items-center rounded-lg text-text-muted hover:bg-bg-surface hover:text-text-primary cursor-pointer"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <Input
                    dir="ltr"
                    type="url"
                    inputMode="url"
                    maxLength={2048}
                    value={draft.videoUrl}
                    onChange={event => handleVideoUrlChange(event.target.value)}
                    onPaste={event => {
                      const pasted = event.clipboardData?.getData('text')?.trim();
                      if (pasted && /^https?:\/\//i.test(pasted) && !extractYouTubeVideoId(pasted)) {
                        setTimeout(() => void runLinkPreview(pasted), 60);
                      }
                    }}
                    placeholder="https://youtu.be/… أو رابط Reels / TikTok"
                    className="h-10 min-w-0 flex-1 text-xs"
                  />
                  {draft.videoUrl.trim() && !extractYouTubeVideoId(draft.videoUrl) && (
                    <button
                      type="button"
                      disabled={fetchingVideoMeta}
                      onClick={() => void runLinkPreview(draft.videoUrl)}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-space-border bg-space-soft px-3 text-xs font-bold text-space-text transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      {fetchingVideoMeta ? (
                        <Loader2 className="size-3.5 animate-spin shrink-0" />
                      ) : (
                        <Sparkles className="size-3.5 shrink-0" />
                      )}
                      <span>{fetchingVideoMeta ? 'جلب…' : 'جلب المعاينة'}</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {!draftImage ? (
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 text-[11px] font-bold text-space-text hover:underline cursor-pointer"
                    >
                      <Upload className="size-3" />
                      <span>رفع صورة من الجهاز</span>
                    </button>
                  ) : <span />}

                  <button
                    type="button"
                    onClick={() => setDirectImgUrlOpen(v => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-text-muted hover:text-text-primary cursor-pointer"
                  >
                    <Link2 className="size-3" />
                    <span>{directImgUrlOpen ? 'إخفاء رابط الصورة' : 'رابط صورة مباشر'}</span>
                  </button>
                </div>

                {directImgUrlOpen && (
                  <Input
                    dir="ltr"
                    type="url"
                    inputMode="url"
                    maxLength={2048}
                    value={draft.imageUrl}
                    onChange={event => {
                      autoThumbFromYoutubeRef.current = '';
                      setMediaNotice('');
                      setMediaError('');
                      update('imageUrl', event.target.value);
                    }}
                    placeholder="https://example.com/photo.jpg"
                    className="h-9 text-xs"
                  />
                )}
              </div>
            )}

            {/* Clear Media Status Messages */}
            {isExpiringImage && (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 rounded-xl border border-warning-border bg-warning-soft px-3 py-2 text-xs font-semibold text-warning-text"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>الصورة قد تختفي لاحقاً — ارفعها من جهازك لحفظ دائم</span>
                </div>
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => fileInputRef.current?.click()}
                  className="shrink-0 rounded-lg border border-warning-border bg-bg-surface px-2.5 py-1 text-[11px] font-bold text-warning-text hover:opacity-90 cursor-pointer"
                >
                  رفع صورة
                </button>
              </div>
            )}

            {mediaNotice && !mediaError && (
              <div className="flex items-center gap-2 rounded-xl border border-success-border bg-success-soft px-3 py-2 text-xs font-semibold text-success-text">
                <CheckCircle2 className="size-4 shrink-0" />
                <span>{mediaNotice}</span>
              </div>
            )}

            {mediaError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-xs font-semibold text-danger-text"
              >
                <AlertCircle className="size-4 shrink-0" />
                <span>{mediaError}</span>
              </div>
            )}
          </div>

          {/* SECTION 2: Focus-Card Form Sections */}
          {(() => {
            const filledIngredients = draft.ingredients.filter(i => i.name.trim());
            const hasMeals = Boolean(draft.mealTypes.length || draft.isFavorite || draft.isLight);
            const hasTime = draft.durationMinutes !== null || draft.servings !== null;
            const hasSteps = Boolean(stepsText.trim());
            const hasNotes = Boolean(draft.notes.trim());

            const showTime = hasTime || focus.activeSection === 'time';
            const showSteps = hasSteps || focus.activeSection === 'steps';
            const showNotes = hasNotes || focus.activeSection === 'notes';

            return (
              <>
                {/* Primary Card: Meal Types + Quick Traits */}
                <HomeFocusSection
                  title="نوع الوجبة والصفات"
                  icon={<UtensilsCrossed />}
                  open={focus.isOpen('meals')}
                  onOpen={() => focus.openSection('meals')}
                  onDone={() => focus.closeSection('meals')}
                  onClear={
                    hasMeals
                      ? () => {
                          update('mealTypes', []);
                          update('isFavorite', false);
                          update('isLight', false);
                        }
                      : undefined
                  }
                  emptySummary="بدون تصنيف"
                  summary={
                    hasMeals ? (
                      <>
                        {draft.mealTypes.map(typeId => {
                          const meta = getMealSlotMeta(typeId, prefs);
                          return (
                            <HomeSummaryPill key={typeId} tone="primary">
                              {meta.emoji} {meta.label}
                            </HomeSummaryPill>
                          );
                        })}
                        {draft.isFavorite && (
                          <HomeSummaryPill tone="danger">في المفضلة</HomeSummaryPill>
                        )}
                        {draft.isLight && (
                          <HomeSummaryPill tone="success">خفيفة</HomeSummaryPill>
                        )}
                      </>
                    ) : undefined
                  }
                >
                  <div className="flex flex-col gap-2">
                    <HomeFieldLabel hint="يمكن اختيار أكثر من وجبة أو تركها دون تصنيف">
                      نوع الوجبة
                    </HomeFieldLabel>
                    <CreatableChipPicker
                      multiple
                      options={orderedMealSlots.map(slot => ({
                        value: slot.id,
                        label: slot.label,
                        icon: <span>{slot.emoji}</span>,
                      }))}
                      value={draft.mealTypes}
                      onChange={next => {
                        if (Array.isArray(next)) update('mealTypes', next);
                      }}
                      onCreateNew={raw => {
                        const created = addCustomMealSlot(raw, '🍽️', true);
                        return created?.id ?? null;
                      }}
                      createLabel="وجبة جديدة"
                      createPlaceholder="مثال: سحور، لانش بوكس، تحلية…"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <HomeTogglePill
                      checked={draft.isFavorite}
                      onChange={next => update('isFavorite', next)}
                      label="في المفضلة"
                      icon={<Heart />}
                      tone="danger"
                    />
                    <HomeTogglePill
                      checked={draft.isLight}
                      onChange={next => update('isLight', next)}
                      label="وصفة خفيفة"
                      icon={<Leaf />}
                      tone="success"
                    />
                  </div>
                </HomeFocusSection>

                {/* Primary Card: Ingredients */}
                <HomeFocusSection
                  title="المكونات"
                  icon={<Sparkles />}
                  badge={filledIngredients.length > 0 ? filledIngredients.length : undefined}
                  hint="اربطها بكتالوج الخزين لمعرفة المتوفر تلقائياً"
                  desktopMaxWidth="max-w-lg"
                  open={focus.isOpen('ingredients')}
                  onOpen={() => focus.openSection('ingredients')}
                  onDone={() => focus.closeSection('ingredients')}
                  emptySummary="لم تُضف مكونات بعد"
                  summary={
                    filledIngredients.length > 0 ? (
                      <>
                        <HomeSummaryPill tone="primary">
                          {filledIngredients.length} مكونات
                        </HomeSummaryPill>
                        {filledIngredients.slice(0, 2).map((ing, i) => (
                          <HomeSummaryPill key={i}>{ing.name.trim()}</HomeSummaryPill>
                        ))}
                        {filledIngredients.length > 2 && (
                          <HomeSummaryPill>+{filledIngredients.length - 2}</HomeSummaryPill>
                        )}
                      </>
                    ) : undefined
                  }
                >

            <datalist id="recipe-catalog-list">
              {catalog.map(c => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>

            {draft.ingredients.length === 0 ? (
              <div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed border-border-strong bg-bg-surface p-4 text-center">
                <p className="m-0 text-xs text-text-muted leading-relaxed">
                  لم تُضف مكونات بعد — أضف المكونات لتظهر لك نسبة توفرها في خزين البيت.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    update('ingredients', [{ name: '', quantity: '', isEssential: true }]);
                    requestAnimationFrame(() => document.getElementById('ingredient-0')?.focus());
                  }}
                  className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-space-border bg-space-soft px-4 text-xs font-bold text-space-text transition-opacity hover:opacity-90 cursor-pointer"
                >
                  <Plus className="size-3.5" />
                  <span>إضافة أول مكون</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {draft.ingredients.map((ingredient, index) => {
                  const parsed = parseIngredientQuantity(ingredient.quantity);
                  const isEssential = ingredient.isEssential !== false;
                  const unitStep = getUnitMeta(parsed.unit, prefs).step;
                  const unitChoices = parsed.unit && !ingredientUnits.includes(parsed.unit)
                    ? [parsed.unit, ...ingredientUnits]
                    : ingredientUnits;
                  const unitSuggest = suggestUnitsForItem(ingredient.name, unitChoices, 'recipe');
                  const allUnitChoices = [...new Set([...unitSuggest.suggested, ...unitChoices])];
                  const adjustIngQty = (delta: -1 | 1) => {
                    const base = Number(normalizeNumericToken(parsed.qty)) || 0;
                    const next = Math.max(0, Math.round((base + delta * unitStep) * 1000) / 1000);
                    update(
                      'ingredients',
                      draft.ingredients.map((item, i) =>
                        i === index
                          ? { ...item, quantity: composeIngredientQuantity(next > 0 ? String(next) : '', parsed.unit) }
                          : item
                      )
                    );
                  };

                  return (
                    <div
                      key={index}
                      data-focus-card
                      className="flex flex-col gap-2 rounded-xl border border-border-default bg-bg-surface p-2.5"
                      onKeyDown={event => {
                        if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && draft.ingredients.length < 100) {
                          event.preventDefault();
                          update('ingredients', [...draft.ingredients, { name: '', quantity: '', isEssential: true }]);
                          requestAnimationFrame(() => document.getElementById('ingredient-' + draft.ingredients.length)?.focus());
                        }
                      }}
                    >
                      {/* Row 1: Name + Essential pill + Delete */}
                      <div className="flex items-center gap-2">
                        <Input
                          id={'ingredient-' + index}
                          list="recipe-catalog-list"
                          className="h-10 min-w-0 flex-1 text-sm"
                          aria-label={'المكون ' + (index + 1)}
                          value={ingredient.name}
                          placeholder="اسم المكون (بانيه، لبن، بيض…)"
                          onChange={event => {
                            const text = event.target.value;
                            const matched = catalog.find(c => c.normalizedName === normalizeFoodText(text));
                            update(
                              'ingredients',
                              draft.ingredients.map((item, i) =>
                                i === index ? { ...item, name: text, householdItemId: matched?.id ?? null } : item
                              )
                            );
                          }}
                        />
                        <button
                          type="button"
                          aria-pressed={isEssential}
                          onClick={() =>
                            update(
                              'ingredients',
                              draft.ingredients.map((item, i) =>
                                i === index ? { ...item, isEssential: !isEssential } : item
                              )
                            )
                          }
                          className={cn(
                            'inline-flex h-8 shrink-0 items-center rounded-full border px-2.5 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap',
                            isEssential
                              ? 'border-space-border bg-space-soft text-space-text'
                              : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
                          )}
                        >
                          {isEssential ? 'أساسي' : 'اختياري'}
                        </button>
                        <button
                          type="button"
                          aria-label={'حذف المكون ' + (index + 1)}
                          onClick={() => update('ingredients', draft.ingredients.filter((_, i) => i !== index))}
                          className="grid size-9 shrink-0 place-items-center rounded-lg border border-transparent text-text-muted transition-colors hover:border-danger-border hover:bg-danger-soft hover:text-danger-text cursor-pointer"
                        >
                          <X className="size-4" />
                        </button>
                      </div>

                      {/* Row 2: Separated Quantity Stepper + Unit Selector */}
                      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] gap-2">
                        <div className="flex h-9 items-center gap-1 rounded-xl border border-border-default bg-bg-subtle/60 px-1 focus-within:border-space-primary focus-within:ring-2 focus-within:ring-space-primary/15">
                          <button
                            type="button"
                            onClick={() => adjustIngQty(-1)}
                            aria-label="إنقاص كمية المكون"
                            className="grid size-7 shrink-0 place-items-center rounded-lg bg-rose-500/12 text-rose-600 transition-colors hover:bg-rose-500/20 dark:text-rose-400 cursor-pointer"
                          >
                            <Minus className="size-3.5" strokeWidth={2.4} />
                          </button>
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={'كمية المكون ' + (index + 1)}
                            value={parsed.qty}
                            placeholder="الكمية"
                            onChange={event =>
                              update(
                                'ingredients',
                                draft.ingredients.map((item, i) =>
                                  i === index
                                    ? { ...item, quantity: composeIngredientQuantity(event.target.value, parsed.unit) }
                                    : item
                                )
                              )
                            }
                            className="input-bare min-w-0 flex-1 bg-transparent text-center text-sm font-bold tabular-nums text-text-primary placeholder:text-xs placeholder:font-medium placeholder:text-text-muted"
                          />
                          <button
                            type="button"
                            onClick={() => adjustIngQty(1)}
                            aria-label="زيادة كمية المكون"
                            className="grid size-7 shrink-0 place-items-center rounded-lg bg-emerald-500/14 text-emerald-700 transition-colors hover:bg-emerald-500/22 dark:text-emerald-400 cursor-pointer"
                          >
                            <Plus className="size-3.5" strokeWidth={2.4} />
                          </button>
                        </div>

                        <HomeSelectPicker
                          ariaLabel={'وحدة المكون ' + (index + 1)}
                          title="وحدة المكون"
                          emptyLabel="بدون وحدة"
                          value={parsed.unit}
                          options={allUnitChoices.map(u => ({ value: u, label: u }))}
                          suggestedValues={unitSuggest.matched ? unitSuggest.suggested : undefined}
                          suggestedHint={
                            unitSuggest.matched && ingredient.name.trim()
                              ? `مقترح لـ «${ingredient.name.trim()}»`
                              : undefined
                          }
                          onChange={nextUnit =>
                            update(
                              'ingredients',
                              draft.ingredients.map((item, i) =>
                                i === index
                                  ? { ...item, quantity: composeIngredientQuantity(parsed.qty, nextUnit) }
                                  : item
                              )
                            )
                          }
                          onCreateNew={raw => addCustomUnit(raw, 1)?.label ?? raw}
                          createPlaceholder="وحدة جديدة (مثل: باكو، ربطة)…"
                        />
                      </div>
                    </div>
                  );
                })}

                <button
                  type="button"
                  disabled={draft.ingredients.length >= 100}
                  onClick={() => {
                    update('ingredients', [...draft.ingredients, { name: '', quantity: '', isEssential: true }]);
                    requestAnimationFrame(() => document.getElementById('ingredient-' + draft.ingredients.length)?.focus());
                  }}
                  className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-strong bg-bg-surface/60 text-xs font-bold text-space-text transition-colors hover:bg-space-soft/60 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="size-4" />
                  <span>إضافة مكون</span>
                </button>
              </div>
            )}
                </HomeFocusSection>

                {/* Optional Card: Time & Servings */}
                {showTime && (
                  <HomeFocusSection
                    title="المدة وعدد الأفراد"
                    icon={<Clock3 />}
                    desktopMaxWidth="max-w-lg"
                    open={focus.isOpen('time')}
                    onOpen={() => focus.openSection('time')}
                    onDone={() => focus.closeSection('time')}
                    onClear={() => {
                      update('durationMinutes', null);
                      update('servings', null);
                    }}
                    isEmptyOptional={!hasTime}
                    summary={
                      <>
                        {draft.durationMinutes !== null && (
                          <HomeSummaryPill tone="primary">
                            {draft.durationMinutes} د
                          </HomeSummaryPill>
                        )}
                        {draft.servings !== null && (
                          <HomeSummaryPill>{draft.servings} أفراد</HomeSummaryPill>
                        )}
                      </>
                    }
                  >
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <DurationPickerField
                        label="مدة التحضير"
                        variant="recipe"
                        icon={<Clock3 />}
                        value={draft.durationMinutes}
                        onChange={val => update('durationMinutes', val)}
                      />
                      <StepperPresetField
                        label="عدد الأفراد"
                        value={draft.servings}
                        onChange={val => update('servings', val !== null ? Math.max(1, Math.min(100, Math.round(val))) : null)}
                        presets={[1, 2, 4, 6, 8]}
                        min={1}
                        max={100}
                        extraChip={{
                          label: `الأسرة (${prefs.smartDefaults.defaultServings})`,
                          value: prefs.smartDefaults.defaultServings,
                        }}
                        hint="الافتراضي من تخصيص المساحة"
                      />
                    </div>
                  </HomeFocusSection>
                )}

                {/* Optional Card: Steps */}
                {showSteps && (
                  <HomeFocusSection
                    title="طريقة التحضير"
                    icon={<ListOrdered />}
                    badge={stepLineCount > 0 ? stepLineCount : undefined}
                    hint="كل خطوة في سطر منفصل"
                    open={focus.isOpen('steps')}
                    onOpen={() => focus.openSection('steps')}
                    onDone={() => focus.closeSection('steps')}
                    onClear={() => setStepsText('')}
                    isEmptyOptional={!hasSteps}
                    summary={
                      <>
                        <HomeSummaryPill tone="primary">{stepLineCount} خطوات</HomeSummaryPill>
                        {stepsText.split('\n').map(l => l.trim()).find(Boolean) && (
                          <HomeSummaryPill className="max-w-[180px]">
                            {stepsText.split('\n').map(l => l.trim()).find(Boolean)}
                          </HomeSummaryPill>
                        )}
                      </>
                    }
                  >
                    <Textarea
                      rows={4}
                      maxLength={400000}
                      value={stepsText}
                      onChange={event => setStepsText(event.target.value)}
                      placeholder={'نتبل الفراخ.\nنشوح الفلفل ونضيف الفراخ.\nنجهز السندوتشات.'}
                    />
                  </HomeFocusSection>
                )}

                {/* Optional Card: Notes */}
                {showNotes && (
                  <HomeFocusSection
                    title="ملاحظات وبدائل"
                    icon={<StickyNote />}
                    open={focus.isOpen('notes')}
                    onOpen={() => focus.openSection('notes')}
                    onDone={() => focus.closeSection('notes')}
                    onClear={() => update('notes', '')}
                    isEmptyOptional={!hasNotes}
                    summary={
                      <HomeSummaryPill className="max-w-[220px]">
                        {draft.notes.trim()}
                      </HomeSummaryPill>
                    }
                  >
                    <Textarea
                      rows={2}
                      maxLength={8000}
                      value={draft.notes}
                      onChange={event => update('notes', event.target.value)}
                      placeholder="بدائل، تجهيز من بليل، أو تعديل جربتوه…"
                    />
                  </HomeFocusSection>
                )}

                <HomeSectionLauncher
                  title="إضافة تفاصيل للوصفة:"
                  items={[
                    ...(!showTime
                      ? [{ key: 'time', label: 'المدة وعدد الأفراد', onOpen: () => focus.openSection('time') }]
                      : []),
                    ...(!showSteps
                      ? [{ key: 'steps', label: 'طريقة التحضير', onOpen: () => focus.openSection('steps') }]
                      : []),
                    ...(!showNotes
                      ? [{ key: 'notes', label: 'ملاحظات وبدائل', onOpen: () => focus.openSection('notes') }]
                      : []),
                  ]}
                />
              </>
            );
          })()}
        </form> : <div className="recipe-dialog-body min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain p-4 sm:p-5 flex flex-col gap-4 [&>*]:shrink-0 [&_h3]:text-[15px] [&_h3]:font-extrabold [&_h3]:m-[0_0_8px] [&_h3]:text-[var(--recipe-ink)]">
          {image && !failedImage && <img className="recipe-detail-image w-full h-50 object-cover rounded-home-panel" src={image} alt={recipe?.title} referrerPolicy="no-referrer" onError={() => setFailedImage(true)} />}
          <div className="recipe-chips flex items-center gap-[5px] flex-wrap mb-1.5">{(recipe?.mealTypes ?? []).map(typeId => { const meta = getMealSlotMeta(typeId, prefs); return <span className="recipe-tag text-[10.5px] font-bold p-[2px_7px] rounded-[6px] bg-home-green-bg text-home-green-text border border-solid border-home-green-border" key={typeId}>{meta.emoji} {meta.label}</span>; })}{recipe?.isLight && <span className="recipe-tag text-[10.5px] font-bold p-[2px_7px] rounded-[6px] bg-home-green-bg text-home-green-text border border-solid border-home-green-border">🌿 خفيفة</span>}</div>
          <div className="recipe-meta flex items-center gap-3 text-[var(--recipe-muted)] text-[11px] font-semibold mt-auto border-t border-solid border-t-home-border pt-2 [&_span]:inline-flex [&_span]:items-center [&_span]:gap-1">{recipe?.durationMinutes && <span><Clock3 size={16} /> {recipe.durationMinutes} دقيقة</span>}{recipe?.servings && <span><Users size={16} /> {recipe.servings} أفراد</span>}</div>
          <section><h3>المكونات</h3>{recipe?.ingredients.length ? <ul className="recipe-detail-ingredients list-none p-0 m-0 grid grid-cols-[repeat(auto-fill,_minmax(200px,_1fr))] gap-1.5 [&_li]:flex [&_li]:justify-between [&_li]:gap-2 [&_li]:p-[6px_10px] [&_li]:bg-home-input [&_li]:border [&_li]:border-solid [&_li]:border-home-border [&_li]:rounded-[8px] [&_li]:text-[12.5px] [&_strong]:text-[var(--recipe-accent)] [&_strong]:font-bold">{recipe.ingredients.map((item, i) => <li key={i}><span>{item.name}</span><strong>{item.quantity || 'حسب الحاجة'}</strong></li>)}</ul> : <p className="recipe-muted text-[var(--recipe-muted)] text-[13px]">لم تُضف المكونات بعد.</p>}</section>
          <section><h3>طريقة التحضير</h3>{recipe?.steps.length ? <ol className="recipe-steps list-none p-0 m-0 flex flex-col gap-2.5 [&_li]:flex [&_li]:gap-2.5 [&_li]:items-start [&_li_>_span]:w-6 [&_li_>_span]:h-6 [&_li_>_span]:shrink-0 [&_li_>_span]:rounded-full [&_li_>_span]:bg-home-green-bg [&_li_>_span]:text-home-green-text [&_li_>_span]:border [&_li_>_span]:border-solid [&_li_>_span]:border-home-green-border [&_li_>_span]:grid [&_li_>_span]:place-items-center [&_li_>_span]:text-[11.5px] [&_li_>_span]:font-extrabold [&_p]:m-[2px_0_0] [&_p]:text-[13px] [&_p]:leading-[1.5]">{recipe.steps.map((step, i) => <li key={i}><span>{i + 1}</span><p>{step}</p></li>)}</ol> : <p className="recipe-muted text-[var(--recipe-muted)] text-[13px]">ممكن تضيف الطريقة من تعديل الوصفة.</p>}</section>
          {recipe?.notes && <section className="recipe-note bg-home-raised rounded-home-control p-[12px_14px] text-[12.5px]"><h3>ملاحظات</h3><p className="whitespace-pre-wrap">{recipe.notes}</p></section>}
          {video && <a href={video} target="_blank" rel="noopener noreferrer" className="recipe-secondary rounded-home-control p-[8px_16px] min-h-10 inline-flex items-center justify-center gap-2 font-bold text-[13px] no-underline border border-solid whitespace-nowrap [transition:all_.15s_ease] border-[var(--recipe-border)] bg-home-panel text-[var(--recipe-ink)] [&:hover:not(:disabled)]:bg-home-raised [&:hover:not(:disabled)]:border-home-accent [&.is-active-filter]:bg-home-raised [&.is-active-filter]:border-home-accent"><ExternalLink size={16} /> مشاهدة الفيديو على {getVideoSourceLabel(video)}</a>}
        </div>}
        <footer className="recipe-dialog-footer border-t border-solid border-t-home-border p-[12px_20px] bg-home-panel shrink-0">
          {error && (
            <div
              role="alert"
              className="mb-2.5 flex items-center gap-2 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs font-bold text-danger-text"
            >
              <AlertCircle className="size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <div className="recipe-footer-actions flex gap-2.5 items-center">
            {editing ? <><HomeButton variant="primary" key="save-recipe" type="submit" form="recipe-form" disabled={busy} className="recipe-primary rounded-home-control p-[8px_16px] min-h-10 inline-flex items-center justify-center gap-2 font-bold text-[13px] no-underline border border-solid border-transparent whitespace-nowrap [transition:all_.15s_ease] bg-home-button text-home-button-text [box-shadow:0_1px_3px_rgba(0,0,0,0.06)] [&:hover:not(:disabled)]:bg-home-button-hover [&:hover:not(:disabled)]:[transform:translateY(-1px)] max-[600.01px]:p-[7px_12px] max-[600.01px]:text-[12px] max-[600.01px]:min-h-10">{busy ? 'جاري الحفظ…' : 'حفظ الوصفة'}</HomeButton><span className="recipe-shortcut hidden text-[11px] opacity-[.8] md:inline">Ctrl + Enter للحفظ</span><HomeButton variant="secondary" type="button" disabled={busy} className="recipe-secondary rounded-home-control p-[8px_16px] min-h-10 inline-flex items-center justify-center gap-2 font-bold text-[13px] no-underline border border-solid whitespace-nowrap [transition:all_.15s_ease] border-[var(--recipe-border)] bg-home-panel text-[var(--recipe-ink)] [&:hover:not(:disabled)]:bg-home-raised [&:hover:not(:disabled)]:border-home-accent [&.is-active-filter]:bg-home-raised [&.is-active-filter]:border-home-accent" onClick={close}>إلغاء</HomeButton></> : <><HomeButton variant="primary" key="edit-recipe" autoFocus type="button" className="recipe-primary rounded-home-control p-[8px_16px] min-h-10 inline-flex items-center justify-center gap-2 font-bold text-[13px] no-underline border border-solid border-transparent whitespace-nowrap [transition:all_.15s_ease] bg-home-button text-home-button-text [box-shadow:0_1px_3px_rgba(0,0,0,0.06)] [&:hover:not(:disabled)]:bg-home-button-hover [&:hover:not(:disabled)]:[transform:translateY(-1px)] max-[600.01px]:p-[7px_12px] max-[600.01px]:text-[12px] max-[600.01px]:min-h-10" onClick={event => { event.preventDefault(); setEditing(true); }}>تعديل الوصفة</HomeButton><HomeButton icon={<Trash2 size={19} />} type="button" className="recipe-icon-button recipe-delete size-10 min-h-10 min-w-10 inline-flex items-center justify-center border border-solid border-border-default rounded-[10px] bg-home-input text-danger-text [transition:all_.15s_ease] hover:border-danger-border hover:bg-danger-soft [.recipe-footer-actions_&]:ms-auto" aria-label="حذف الوصفة" onClick={() => setConfirm('delete')}></HomeButton></>}
          </div>
        </footer>
      </HomeModal>
      <ConfirmOverlay
        open={Boolean(confirm)}
        busy={busy}
        tone={confirm === 'delete' ? 'danger' : 'warning'}
        title={confirm === 'delete' ? 'حذف هذه الوصفة؟' : 'تغييرات غير محفوظة'}
        description={
          confirm === 'delete'
            ? 'سيتم حذف الوصفة ومكوناتها نهائياً من مكتبة البيت.'
            : 'لديك تعديلات لم تُحفظ بعد على هذه الوصفة. هل تريد تجاهلها وإغلاق النافذة؟'
        }
        confirmLabel={confirm === 'delete' ? 'تأكيد الحذف' : 'تجاهل وإغلاق'}
        cancelLabel={confirm === 'delete' ? 'تراجع' : 'متابعة التعديل'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm === 'delete') {
            void remove();
          } else {
            setConfirm(null);
            onClose();
          }
        }}
      />
    </>;
}
