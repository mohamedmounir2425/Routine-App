import { HomeButton } from '../components/HomeButton';
import { AutoComplete, Checkbox as HomeCheckbox } from 'antd';
import { HomeInput as HomeTextField, HomeTextArea } from '../components/HomeInputs';
import { useEffect, useRef, useState, type ClipboardEvent } from 'react';
import { liveQuery } from 'dexie';
import { db } from '../../../db/database';
import { useAuth } from '../../../context/AuthContext';
import type { HouseholdItem } from '../inventory/householdItemModel';
import { HomeModal } from '../components/HomeModal';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock3,
  ExternalLink,
  ImagePlus,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import {
  MEAL_TYPES,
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
  const [showExtra, setShowExtra] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [fetchingVideoMeta, setFetchingVideoMeta] = useState(false);
  const [mediaNotice, setMediaNotice] = useState('');
  const [mediaError, setMediaError] = useState('');
  const autoThumbFromYoutubeRef = useRef<string>('');
  const latestVideoUrlRef = useRef<string>(recipe?.videoUrl ?? (creating ? initialShare?.videoUrl ?? '' : ''));
  const sharePreviewFetchedRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setShowExtra(false);
    setMediaNotice('');
    setMediaError('');
    setUploadingImage(false);
    setFetchingVideoMeta(false);
    autoThumbFromYoutubeRef.current = '';
    latestVideoUrlRef.current = recipe?.videoUrl ?? (creating ? initialShare?.videoUrl ?? '' : '');
    sharePreviewFetchedRef.current = false;
  }, [recipe?.id, creating, initialShare?.sourceUrl]);

  const optionalFilledCount = [
    stepsText.trim(),
    draft.durationMinutes !== null ? String(draft.durationMinutes) : '',
    draft.servings !== null ? String(draft.servings) : '',
    draft.imageUrl?.trim(),
    draft.videoUrl?.trim(),
    draft.notes?.trim(),
    draft.isFavorite ? '1' : '',
    draft.isLight ? '1' : '',
  ].filter(Boolean).length;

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
      setMediaNotice('تم جلب صورة الفيديو من YouTube تلقائياً ✓');
      setFetchingVideoMeta(true);
      try {
        const ytTitle = await fetchYouTubeTitle(cleaned);
        if (ytTitle) {
          setDraft(current => (current.title.trim() ? current : { ...current, title: ytTitle }));
          setMediaNotice('تم جلب الصورة والعنوان من YouTube تلقائياً ✓');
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
        setMediaNotice('الرابط محفوظ — لو البوست خاص أو المعاينة غير مفعّلة تقدر تضيف صورة أو سكرين شوت.');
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
        setMediaNotice('تم جلب الصورة والعنوان وحفظ الصورة دائماً في حسابك ✓');
      } else if (preview.blockedByLogin && !gotAny) {
        setMediaNotice('البوست يطلب تسجيل دخول — الرابط محفوظ، تقدر ترفع صورة أو تلصق سكرين شوت (Ctrl+V).');
      } else if (gotAny) {
        setMediaNotice('تم جلب بيانات الرابط تلقائياً ✓');
      } else {
        setMediaNotice('الرابط محفوظ — لم نجد صورة متاحة، تقدر ترفع صورة أو تلصق سكرين شوت.');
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
      setMediaNotice('تم جلب صورة الفيديو من YouTube تلقائياً ✓');

      if (!draft.title.trim()) {
        setFetchingVideoMeta(true);
        void fetchYouTubeTitle(nextUrl)
          .then(ytTitle => {
            if (!ytTitle || latestVideoUrlRef.current !== nextUrl) return;
            setDraft(current =>
              current.title.trim() ? current : { ...current, title: ytTitle }
            );
            setMediaNotice('تم جلب الصورة والعنوان من YouTube تلقائياً ✓');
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
      const { publicUrl, sizeKb } = await uploadRecipeImage(file, user?.id);
      autoThumbFromYoutubeRef.current = '';
      setDraft(current => ({ ...current, imageUrl: publicUrl }));
      setMediaNotice(`تم ضغط الصورة (${sizeKb} KB) ورفعها بنجاح ✓`);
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
      <HomeModal open={true} onClose={close} title={creating ? 'إضافة وصفة' : editing ? 'تعديل الوصفة' : recipe?.title ?? 'الوصفة'} width={760} className="recipe-dialog [--recipe-ink:var(--home-text)] [--recipe-muted:var(--home-muted)] [--recipe-border:var(--home-border)] [--recipe-accent:var(--home-accent)] text-[var(--recipe-ink)] font-[inherit] text-[14px] leading-[1.6] [color-scheme:inherit] bg-home-panel border border-solid border-home-border [box-shadow:0_24px_60px_rgba(0,_0,_0,_0.25)] flex flex-col overflow-hidden [&_button]:cursor-pointer [&_button]:touch-manipulation [&_button]:font-[inherit] [&_button:disabled]:opacity-[.55] [&_button:disabled]:cursor-wait [&_:focus-visible]:[outline:2px_solid_var(--home-accent)] [&_:focus-visible]:[outline-offset:2px] [&_fieldset]:[border:0] [&_fieldset]:p-0 [&_fieldset]:m-0 [&_legend]:font-bold [&_legend]:text-[13px] [&_legend]:mb-1.5 [&_legend]:w-full" onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && editing) { event.preventDefault(); void submit(); } }}>
        <header className="recipe-dialog-header [.home-theme_&]:!bg-home-panel [.home-theme_&]:!shadow-none flex justify-between items-start gap-3 p-[16px_20px] border-b border-solid border-b-home-border shrink-0 [&_h2]:text-[18px] [&_h2]:font-extrabold [&_h2]:m-0 [&_p]:text-[12px] [&_p]:text-[var(--recipe-muted)] [&_p]:m-[2px_0_0]">
          <div><h2>{creating ? 'إضافة وصفة' : editing ? 'تعديل الوصفة' : recipe?.title}</h2><p>{editing ? 'الاسم يكفي للحفظ. باقي التفاصيل اختيارية.' : 'المكونات وطريقة التحضير والتفاصيل المحفوظة.'}</p></div>
          <HomeButton icon={<X size={20} />} type="button" onClick={close} disabled={busy} className="recipe-icon-button size-10 min-h-10 min-w-10 inline-flex items-center justify-center border border-solid border-border-default rounded-[10px] bg-home-input text-[var(--recipe-ink)] [transition:all_.15s_ease] hover:border-home-accent hover:text-home-accent" aria-label="إغلاق"></HomeButton>
        </header>
        {editing ? <form id="recipe-form" onPaste={handleFormPaste} className="recipe-dialog-body min-h-0 flex-1 overflow-y-auto overscroll-contain p-[18px_20px] space-y-4 [&_h3]:text-[15px] [&_h3]:font-extrabold [&_h3]:m-[0_0_8px] [&_h3]:text-[var(--recipe-ink)]" onSubmit={event => { event.preventDefault(); void submit(); }}>
          <label className="recipe-field flex flex-col gap-[5px] font-bold text-[13px] [&_small]:text-[11px] [&_small]:font-normal [&_small]:text-[var(--recipe-muted)]"><span className="inline-flex items-center gap-1.5"><span>اسم الوصفة</span><span className="font-bold text-danger-base" aria-hidden="true">*</span><span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span></span><HomeTextField autoFocus required maxLength={160} value={draft.title} onChange={event => update('title', event.target.value)} placeholder="مثلاً: سندوتش فراخ بالفلفل" /></label>
          {!showExtra && (uploadingImage || draftImage || mediaNotice || mediaError || isExpiringImage) && (
            <div className="flex flex-col gap-2">
              {uploadingImage && (
                <div className="flex items-center gap-2 rounded-xl border border-space-border bg-space-soft px-3 py-2 text-xs font-semibold text-space-text">
                  <Loader2 className="size-4 animate-spin shrink-0" />
                  <span>جارٍ ضغط الصورة (WebP) ورفعها…</span>
                </div>
              )}
              {draftImage && !uploadingImage && (
                <div className="flex items-center justify-between gap-2.5 rounded-xl border border-border-default bg-bg-subtle px-3 py-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={draftImage}
                      alt="معاينة"
                      className="h-11 w-14 rounded-lg object-cover border border-border-default shrink-0"
                      onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                    />
                    <span className="truncate text-xs font-semibold text-text-secondary">
                      {mediaNotice || 'صورة الوصفة مرفقة'}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="إزالة الصورة"
                    onClick={() => {
                      autoThumbFromYoutubeRef.current = '';
                      update('imageUrl', '');
                      setMediaNotice('');
                    }}
                    className="grid size-8 shrink-0 place-items-center rounded-lg text-text-muted hover:bg-danger-soft hover:text-danger-text cursor-pointer"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              )}
              {isExpiringImage && (
                <div className="flex items-start gap-2 rounded-xl border border-warning-border bg-warning-soft px-3 py-2 text-xs font-semibold text-warning-text">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>تنبيه: روابط صور فيسبوك وإنستجرام المباشرة بتنتهي صلاحيتها بعد أيام. الأفضل ترفع الصورة أو تلصقها (Ctrl+V).</span>
                </div>
              )}
              {mediaError && (
                <div className="flex items-center gap-2 rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-xs font-semibold text-danger-text">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{mediaError}</span>
                </div>
              )}
            </div>
          )}
          <fieldset className="space-y-2">
            <legend className="text-[13px] font-bold text-text-primary">
              نوع الوجبة <small className="font-normal text-[11px] text-text-muted">يمكن اختيار أكثر من وجبة أو تركها دون تصنيف</small>
            </legend>
            <div className="flex flex-wrap items-center gap-1.5">
              {MEAL_TYPES.map(type => {
                const active = draft.mealTypes.includes(type.id);
                return (
                  <button
                    key={type.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => update('mealTypes', active ? draft.mealTypes.filter(item => item !== type.id) : [...draft.mealTypes, type.id])}
                    className={cn(
                      'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer',
                      active
                        ? 'border-space-border bg-space-soft text-space-text shadow-2xs'
                        : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
                    )}
                  >
                    <span>{type.icon}</span>
                    <span>{type.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="rounded-2xl border border-border-default bg-bg-subtle/45 p-3.5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <legend className="m-0 mb-0 flex items-center gap-2 text-[13px] font-bold text-text-primary">
                  <span>المكونات</span>
                  {draft.ingredients.length > 0 && (
                    <span className="rounded-full bg-space-soft px-2 py-0.5 text-[10px] font-bold text-space-text tabular-nums">
                      {draft.ingredients.length}
                    </span>
                  )}
                </legend>
                <p className="m-0 mt-0.5 text-[11px] font-normal text-text-muted">
                  اربطها بكتالوج الخزين لمعرفة المتوفر تلقائياً
                </p>
              </div>
              {draft.ingredients.length > 0 && (
                <button
                  type="button"
                  disabled={draft.ingredients.length >= 100}
                  onClick={() => {
                    update('ingredients', [...draft.ingredients, { name: '', quantity: '', isEssential: true }]);
                    requestAnimationFrame(() => document.getElementById('ingredient-' + draft.ingredients.length)?.focus());
                  }}
                  className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl border border-space-border bg-space-soft px-3 text-xs font-bold text-space-text transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="size-3.5" />
                  <span>إضافة مكون</span>
                </button>
              )}
            </div>

            {draft.ingredients.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border-strong bg-bg-surface p-4 text-center space-y-2.5">
                <p className="m-0 text-xs text-text-muted leading-relaxed">
                  لم تُضف مكونات بعد — أضف المكونات لتظهر لك نسبة توفرها في خزين البيت.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    update('ingredients', [{ name: '', quantity: '', isEssential: true }]);
                    requestAnimationFrame(() => document.getElementById('ingredient-0')?.focus());
                  }}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-space-border bg-space-soft px-4 text-xs font-bold text-space-text transition-opacity hover:opacity-90 cursor-pointer"
                >
                  <Plus className="size-4" />
                  <span>إضافة أول مكون</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-[minmax(0,_1.3fr)_minmax(0,_0.9fr)_auto_40px] gap-2 rounded-lg border border-border-subtle bg-bg-surface/80 px-2.5 py-1.5 text-[11px] font-bold text-text-muted">
                  <span>المكون</span>
                  <span>الكمية / الوحدة</span>
                  <span className="text-center">أساسي</span>
                  <span aria-hidden="true" />
                </div>

                {draft.ingredients.map((ingredient, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-[minmax(0,_1.3fr)_minmax(0,_0.9fr)_auto_40px] items-center gap-2 rounded-xl border border-border-default bg-bg-surface p-2"
                    onKeyDown={event => {
                      if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && draft.ingredients.length < 100) {
                        event.preventDefault();
                        update('ingredients', [...draft.ingredients, { name: '', quantity: '', isEssential: true }]);
                        requestAnimationFrame(() => document.getElementById('ingredient-' + draft.ingredients.length)?.focus());
                      }
                    }}
                  >
                    <AutoComplete
                      id={'ingredient-' + index}
                      className="w-full"
                      aria-label={'المكون ' + (index + 1)}
                      value={ingredient.name}
                      placeholder="بانيه، لبن، بيض…"
                      options={catalog.map(c => ({ value: c.name, label: c.name }))}
                      filterOption={(input, opt) => normalizeFoodText(String(opt?.value ?? '')).includes(normalizeFoodText(input ?? ''))}
                      onChange={val => {
                        const text = typeof val === 'string' ? val : '';
                        const matched = catalog.find(c => c.normalizedName === normalizeFoodText(text));
                        update('ingredients', draft.ingredients.map((item, i) => i === index ? { ...item, name: text, householdItemId: matched?.id ?? null } : item));
                      }}
                    />
                    <HomeTextField
                      aria-label={'كمية المكون ' + (index + 1)}
                      maxLength={120}
                      value={ingredient.quantity}
                      placeholder="نصف كيلو"
                      onChange={event => update('ingredients', draft.ingredients.map((item, i) => i === index ? { ...item, quantity: event.target.value } : item))}
                    />
                    <div className="flex items-center justify-center px-1">
                      <HomeCheckbox
                        checked={ingredient.isEssential !== false}
                        onChange={e => update('ingredients', draft.ingredients.map((item, i) => i === index ? { ...item, isEssential: e.target.checked } : item))}
                        title="مكون أساسي في الوصفة"
                      />
                    </div>
                    <HomeButton
                      icon={<X size={16} />}
                      type="button"
                      className="recipe-icon-button size-10 min-h-10 min-w-10 inline-flex items-center justify-center border border-solid border-border-default rounded-[10px] bg-home-input text-danger-text [transition:all_.15s_ease] hover:border-danger-border hover:bg-danger-soft"
                      aria-label={'حذف المكون ' + (index + 1)}
                      onClick={() => update('ingredients', draft.ingredients.filter((_, i) => i !== index))}
                    />
                  </div>
                ))}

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
                  <span>إضافة مكون آخر (أو اضغط Enter)</span>
                </button>
              </div>
            )}
          </fieldset>
          <div className="overflow-hidden rounded-2xl border border-border-default bg-bg-subtle/50">
            <button
              type="button"
              onClick={() => setShowExtra(v => !v)}
              aria-expanded={showExtra}
              className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-start text-xs font-bold text-text-primary transition-colors hover:bg-bg-subtle cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <span>تفاصيل إضافية (اختياري)</span>
                {optionalFilledCount > 0 && (
                  <span className="rounded-full bg-space-soft px-2 py-0.5 text-[10px] font-bold text-space-text tabular-nums">
                    {optionalFilledCount}
                  </span>
                )}
              </span>
              <ChevronDown
                className={cn(
                  'size-4 text-text-muted transition-transform duration-200',
                  showExtra && 'rotate-180'
                )}
              />
            </button>
            {showExtra && (
              <div className="flex flex-col gap-3.5 border-t border-border-default p-4">
                <div className="grid grid-cols-2 gap-3">
                  <label className="recipe-field flex flex-col gap-[5px] font-bold text-[13px]">
                    <span>المدة بالدقائق</span>
                    <HomeTextField inputMode="numeric" type="number" min={1} max={1440} step={1} value={draft.durationMinutes ?? ''} onChange={event => update('durationMinutes', event.target.value === '' ? null : Number(event.target.value))} placeholder="مثال: 30" />
                  </label>
                  <label className="recipe-field flex flex-col gap-[5px] font-bold text-[13px]">
                    <span>عدد الأفراد</span>
                    <HomeTextField inputMode="numeric" type="number" min={1} max={100} step={1} value={draft.servings ?? ''} onChange={event => update('servings', event.target.value === '' ? null : Number(event.target.value))} placeholder="مثال: 4" />
                  </label>
                </div>
                <label className="recipe-field flex flex-col gap-[5px] font-bold text-[13px] [&_small]:text-[11px] [&_small]:font-normal [&_small]:text-[var(--recipe-muted)]">
                  <span>طريقة التحضير <small>كل خطوة في سطر منفصل</small></span>
                  <HomeTextArea rows={4} maxLength={400000} value={stepsText} onChange={event => setStepsText(event.target.value)} placeholder={'نتبل الفراخ.\nنشوح الفلفل ونضيف الفراخ.\nنجهز السندوتشات.'} />
                </label>
                {/* Smart Media Section: Video Auto-Import + Compressed WebP Image Upload */}
                <div className="flex flex-col gap-3 rounded-xl border border-border-default bg-bg-surface p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-text-primary">
                      <ImagePlus className="size-4 text-space-text" />
                      <span>صورة وفيديو الوصفة</span>
                    </span>
                    <span className="text-[10.5px] font-medium text-text-muted">
                      Ctrl+V للصق صورة مباشرة
                    </span>
                  </div>

                  {/* Video URL (YouTube / Facebook / Instagram / TikTok) */}
                  <label className="recipe-field flex flex-col gap-1.5 text-xs font-bold text-text-primary">
                    <span className="inline-flex items-center gap-1.5">
                      <Video className="size-3.5 text-text-muted" />
                      <span>رابط فيديو (YouTube / Facebook / Instagram / TikTok)</span>
                      {fetchingVideoMeta && <Loader2 className="size-3.5 animate-spin text-space-text" />}
                    </span>
                    <HomeTextField
                      dir="ltr"
                      type="url"
                      inputMode="url"
                      maxLength={2048}
                      value={draft.videoUrl}
                      onChange={event => handleVideoUrlChange(event.target.value)}
                      placeholder="https://youtu.be/… أو رابط Facebook / TikTok"
                    />
                  </label>
                  {draft.videoUrl.trim() && !extractYouTubeVideoId(draft.videoUrl) && (
                    <button
                      type="button"
                      disabled={fetchingVideoMeta}
                      onClick={() => void runLinkPreview(draft.videoUrl)}
                      className="inline-flex min-h-9 self-start items-center gap-1.5 rounded-xl border border-border-default bg-bg-subtle px-3 text-xs font-bold text-text-secondary transition-colors hover:border-space-border hover:text-space-text disabled:opacity-60 cursor-pointer"
                    >
                      {fetchingVideoMeta ? (
                        <Loader2 className="size-3.5 animate-spin shrink-0" />
                      ) : (
                        <Sparkles className="size-3.5 shrink-0 text-space-text" />
                      )}
                      <span>{fetchingVideoMeta ? 'جارٍ الجلب…' : 'جلب الصورة والعنوان تلقائياً'}</span>
                    </button>
                  )}

                  {/* Upload Compressed WebP Button + Hidden File Input */}
                  <div className="flex flex-wrap items-center gap-2">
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
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-space-border bg-space-soft px-3.5 text-xs font-bold text-space-text transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
                    >
                      {uploadingImage ? (
                        <Loader2 className="size-4 animate-spin shrink-0" />
                      ) : (
                        <Upload className="size-4 shrink-0" />
                      )}
                      <span>{uploadingImage ? 'جارٍ الضغط والرفع…' : 'رفع صورة (ضغط WebP تلقائي)'}</span>
                    </button>
                    {draftImage && (
                      <button
                        type="button"
                        onClick={() => {
                          autoThumbFromYoutubeRef.current = '';
                          update('imageUrl', '');
                          setMediaNotice('');
                        }}
                        className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-danger-border bg-danger-soft px-3 text-xs font-bold text-danger-text hover:opacity-90 cursor-pointer"
                      >
                        <X className="size-3.5" />
                        <span>إزالة</span>
                      </button>
                    )}
                  </div>

                  {draftImage && (
                    <div className="flex items-center gap-3 rounded-xl border border-border-default bg-bg-subtle p-2">
                      <img
                        src={draftImage}
                        alt="معاينة"
                        className="h-16 w-24 rounded-lg object-cover border border-border-default shrink-0"
                        onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                      />
                      <div className="min-w-0 flex-1 text-[11px] text-text-secondary">
                        <p className="m-0 font-bold text-text-primary">معاينة الصورة</p>
                        <p className="m-0 mt-0.5 truncate" dir="ltr">{draftImage}</p>
                      </div>
                    </div>
                  )}

                  {/* Optional Direct Image URL */}
                  <label className="recipe-field flex flex-col gap-1.5 text-xs font-bold text-text-primary">
                    <span>أو رابط صورة مباشر (HTTPS)</span>
                    <HomeTextField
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
                      placeholder="https://…"
                    />
                  </label>

                  {isExpiringImage && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-warning-border bg-warning-soft px-3 py-2 text-xs font-semibold text-warning-text"
                    >
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                      <span>
                        روابط صور فيسبوك وإنستجرام المباشرة بتنتهي صلاحيتها بعد أيام وتتكسر. استخدم «رفع صورة» أو Ctrl+V للاحتفاظ بها دائماً.
                      </span>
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
                <label className="recipe-field flex flex-col gap-[5px] font-bold text-[13px]">
                  <span>ملاحظات</span>
                  <HomeTextArea rows={2} maxLength={8000} value={draft.notes} onChange={event => update('notes', event.target.value)} placeholder="بدائل، تجهيز من بليل، أو تعديل جربتوه…" />
                </label>
                <div className="recipe-checks flex flex-wrap gap-4 text-[13px] font-semibold [&_label]:inline-flex [&_label]:items-center [&_label]:gap-1.5 [&_label]:cursor-pointer">
                  <label><HomeCheckbox checked={draft.isFavorite} onChange={event => update('isFavorite', event.target.checked)} /> إضافة إلى المفضلة</label>
                  <label><HomeCheckbox checked={draft.isLight} onChange={event => update('isLight', event.target.checked)} /> وصفة خفيفة حسب اختيارك</label>
                </div>
              </div>
            )}
          </div>
        </form> : <div className="recipe-dialog-body min-h-0 flex-1 overflow-y-auto overscroll-contain p-[18px_20px] space-y-4 [&_h3]:text-[15px] [&_h3]:font-extrabold [&_h3]:m-[0_0_8px] [&_h3]:text-[var(--recipe-ink)]">
          {image && !failedImage && <img className="recipe-detail-image w-full h-50 object-cover rounded-home-panel" src={image} alt={recipe?.title} referrerPolicy="no-referrer" onError={() => setFailedImage(true)} />}
          <div className="recipe-chips flex items-center gap-[5px] flex-wrap mb-1.5">{MEAL_TYPES.filter(type => recipe?.mealTypes.includes(type.id)).map(type => <span className="recipe-tag text-[10.5px] font-bold p-[2px_7px] rounded-[6px] bg-home-green-bg text-home-green-text border border-solid border-home-green-border" key={type.id}>{type.icon} {type.label}</span>)}{recipe?.isLight && <span className="recipe-tag text-[10.5px] font-bold p-[2px_7px] rounded-[6px] bg-home-green-bg text-home-green-text border border-solid border-home-green-border">🌿 خفيفة</span>}</div>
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
          {confirm ? (
            <div
              role="alert"
              className="recipe-confirm flex flex-col gap-3 rounded-2xl border border-danger-border bg-danger-soft p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2 text-danger-text">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <p className="m-0 text-xs sm:text-[13px] font-bold leading-relaxed text-text-primary">
                  {confirm === 'delete'
                    ? 'هل تريد حذف هذه الوصفة؟'
                    : 'لديك تغييرات غير محفوظة. هل تريد تجاهلها؟'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
                <HomeButton
                  variant="danger"
                  disabled={busy}
                  type="button"
                  className="recipe-danger w-full sm:w-auto min-h-10 justify-center rounded-home-control px-4 text-xs font-bold bg-danger-base text-text-on-accent border border-transparent hover:bg-danger-base/90"
                  onClick={() => (confirm === 'delete' ? void remove() : onClose())}
                >
                  {confirm === 'delete' ? 'تأكيد الحذف' : 'تجاهل التعديلات'}
                </HomeButton>
                <HomeButton
                  variant="secondary"
                  type="button"
                  disabled={busy}
                  className="recipe-secondary w-full sm:w-auto min-h-10 justify-center rounded-home-control px-4 text-xs font-bold border border-border-default bg-bg-surface text-text-primary hover:bg-bg-subtle"
                  onClick={() => setConfirm(null)}
                >
                  رجوع
                </HomeButton>
              </div>
            </div>
          ) : <div className="recipe-footer-actions flex gap-2.5 items-center">
            {editing ? <><HomeButton variant="primary" key="save-recipe" type="submit" form="recipe-form" disabled={busy} className="recipe-primary rounded-home-control p-[8px_16px] min-h-10 inline-flex items-center justify-center gap-2 font-bold text-[13px] no-underline border border-solid border-transparent whitespace-nowrap [transition:all_.15s_ease] bg-home-button text-home-button-text [box-shadow:0_1px_3px_rgba(0,0,0,0.06)] [&:hover:not(:disabled)]:bg-home-button-hover [&:hover:not(:disabled)]:[transform:translateY(-1px)] max-[600.01px]:p-[7px_12px] max-[600.01px]:text-[12px] max-[600.01px]:min-h-10">{busy ? 'جاري الحفظ…' : 'حفظ الوصفة'}</HomeButton><span className="recipe-shortcut text-[11px] opacity-[.8]">Ctrl + Enter للحفظ</span><HomeButton variant="secondary" type="button" disabled={busy} className="recipe-secondary rounded-home-control p-[8px_16px] min-h-10 inline-flex items-center justify-center gap-2 font-bold text-[13px] no-underline border border-solid whitespace-nowrap [transition:all_.15s_ease] border-[var(--recipe-border)] bg-home-panel text-[var(--recipe-ink)] [&:hover:not(:disabled)]:bg-home-raised [&:hover:not(:disabled)]:border-home-accent [&.is-active-filter]:bg-home-raised [&.is-active-filter]:border-home-accent" onClick={close}>إلغاء</HomeButton></> : <><HomeButton variant="primary" key="edit-recipe" autoFocus type="button" className="recipe-primary rounded-home-control p-[8px_16px] min-h-10 inline-flex items-center justify-center gap-2 font-bold text-[13px] no-underline border border-solid border-transparent whitespace-nowrap [transition:all_.15s_ease] bg-home-button text-home-button-text [box-shadow:0_1px_3px_rgba(0,0,0,0.06)] [&:hover:not(:disabled)]:bg-home-button-hover [&:hover:not(:disabled)]:[transform:translateY(-1px)] max-[600.01px]:p-[7px_12px] max-[600.01px]:text-[12px] max-[600.01px]:min-h-10" onClick={event => { event.preventDefault(); setEditing(true); }}>تعديل الوصفة</HomeButton><HomeButton icon={<Trash2 size={19} />} type="button" className="recipe-icon-button recipe-delete size-10 min-h-10 min-w-10 inline-flex items-center justify-center border border-solid border-border-default rounded-[10px] bg-home-input text-danger-text [transition:all_.15s_ease] hover:border-danger-border hover:bg-danger-soft [.recipe-footer-actions_&]:ms-auto" aria-label="حذف الوصفة" onClick={() => setConfirm('delete')}></HomeButton></>}
          </div>}
        </footer>
      </HomeModal></>;
}
