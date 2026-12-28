import { useMemo, useState, type FormEvent } from 'react';
import {
  Bookmark,
  BookOpen,
  Edit3,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { playMarsaCue } from '../marsaAudio';
import {
  MARSA_QUOTE_MOOD_LABELS,
  MARSA_QUOTE_SOURCE_LABELS,
  computeMoodDeckProgress,
  drawNextQuote,
  getQuotesPool,
  type MarsaCustomQuote,
  type MarsaQuoteItem,
  type MarsaQuoteMood,
  type MarsaQuoteSourceKind,
  type QuoteLibrarySourceFilter,
} from '../marsaModel';
import {
  deleteCustomQuote,
  recordQuoteDrawn,
  resetQuotesDeckForIds,
  toggleFavoriteQuote,
  upsertCustomQuote,
} from '../marsaRepository';
import { MarsaPoeticText } from './MarsaPoeticText';

export interface QuotesVaultViewProps {
  recentQuoteIds: readonly string[];
  favoriteQuoteIds: readonly string[];
  customQuotes: readonly MarsaCustomQuote[];
  soundEnabled: boolean;
  initialMood?: MarsaQuoteMood | 'all';
}

const MOOD_FILTERS: ReadonlyArray<{ id: MarsaQuoteMood | 'all'; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'pressure', label: 'ضغط' },
  { id: 'comparison', label: 'مقارنة' },
  { id: 'hope', label: 'أمل' },
  { id: 'unwind', label: 'سهرة' },
];

const SOURCE_FILTERS: ReadonlyArray<{ id: QuoteLibrarySourceFilter; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'spiritual', label: 'آيات وأدعية' },
  { id: 'reflection', label: 'خواطر' },
  { id: 'story_wisdom', label: 'روح الرحلة' },
  { id: 'favorites', label: 'المفضلة' },
  { id: 'custom', label: 'إضافاتي' },
];

function badgeLabel(quote: MarsaQuoteItem): string {
  if (quote.isCustom) {
    return quote.attribution ? `من إضافتك · ${quote.attribution}` : 'من إضافتك';
  }
  const kind = MARSA_QUOTE_SOURCE_LABELS[quote.sourceKind];
  return quote.attribution ? `${kind} · ${quote.attribution}` : kind;
}

export function QuotesVaultView({
  recentQuoteIds,
  favoriteQuoteIds,
  customQuotes,
  soundEnabled,
  initialMood = 'all',
}: QuotesVaultViewProps) {
  const [mood, setMood] = useState<MarsaQuoteMood | 'all'>(initialMood);
  const [sourceFilter, setSourceFilter] = useState<QuoteLibrarySourceFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [favoriteOnlyDraw, setFavoriteOnlyDraw] = useState(false);

  // Add/edit custom quote
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');
  const [draftMood, setDraftMood] = useState<MarsaQuoteMood>('hope');
  const [draftKind, setDraftKind] = useState<MarsaQuoteSourceKind>('reflection');
  const [draftAttr, setDraftAttr] = useState('');
  const [saving, setSaving] = useState(false);

  const moodPoolAll = useMemo(
    () => getQuotesPool(mood, customQuotes),
    [mood, customQuotes]
  );

  const filteredPool = useMemo(
    () =>
      getQuotesPool(mood, customQuotes, {
        sourceFilter,
        favoriteIds: favoriteQuoteIds,
        searchQuery,
      }),
    [mood, customQuotes, sourceFilter, favoriteQuoteIds, searchQuery]
  );

  const drawPool = useMemo(
    () =>
      favoriteOnlyDraw
        ? moodPoolAll.filter((q) => favoriteQuoteIds.includes(q.id))
        : moodPoolAll,
    [favoriteOnlyDraw, moodPoolAll, favoriteQuoteIds]
  );

  const deckProgress = useMemo(
    () => computeMoodDeckProgress(moodPoolAll, recentQuoteIds),
    [moodPoolAll, recentQuoteIds]
  );

  const [spotlightId, setSpotlightId] = useState<string | null>(null);
  const [animKey, setAnimKey] = useState(0);

  const spotlightQuote = useMemo(() => {
    if (spotlightId) {
      const match = drawPool.find((q) => q.id === spotlightId);
      if (match) return match;
    }
    return drawPool[0] ?? null;
  }, [spotlightId, drawPool]);

  const favSet = useMemo(() => new Set(favoriteQuoteIds), [favoriteQuoteIds]);

  const handleDrawNext = async () => {
    if (drawPool.length === 0) {
      toast('لسه ما حفظتش رسايل في المفضلة للمود ده');
      return;
    }
    const result = drawNextQuote(drawPool, recentQuoteIds, {
      favoriteOnly: favoriteOnlyDraw,
      favoriteIds: favoriteQuoteIds,
      lastShownId: spotlightQuote?.id ?? null,
      seed: Date.now(),
    });
    if (!result.quote) return;
    setSpotlightId(result.quote.id);
    setAnimKey((k) => k + 1);
    playMarsaCue('quoteDraw', soundEnabled);
    await recordQuoteDrawn(
      result.quote.id,
      result.deckReset ? drawPool.map((q) => q.id) : undefined
    );
    if (result.deckReset) {
      toast('خلصت اللفة كلها — بدأنا دورة جديدة بهدوء');
    }
  };

  const handleResetDeck = async () => {
    await resetQuotesDeckForIds(moodPoolAll.map((q) => q.id));
    setSpotlightId(null);
    toast('بدأنا لفة جديدة في المود ده');
  };

  const handleToggleFav = async (quoteId: string) => {
    const saved = await toggleFavoriteQuote(quoteId);
    playMarsaCue('bookmarkToggle', soundEnabled);
    toast(saved ? 'اتحفظت في مفضلتك' : 'اتشالت من المفضلة');
  };

  const startEdit = (q: MarsaCustomQuote) => {
    setEditingId(q.id);
    setDraftText(q.text);
    setDraftMood(q.mood);
    setDraftKind(q.sourceKind);
    setDraftAttr(q.attribution ?? '');
    setShowForm(true);
  };

  const handleSaveCustom = async (e: FormEvent) => {
    e.preventDefault();
    if (!draftText.trim()) return;
    setSaving(true);
    try {
      const saved = await upsertCustomQuote({
        id: editingId ?? undefined,
        mood: draftMood,
        sourceKind: draftKind,
        text: draftText,
        attribution: draftAttr.trim() || null,
      });
      setSpotlightId(saved.id);
      setDraftText('');
      setDraftAttr('');
      setEditingId(null);
      setShowForm(false);
      toast(editingId ? 'اتعدّل الاقتباس بهدوء' : 'اتضاف الاقتباس لخزنتك ودخل اللفة فوراً');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCustom = async (id: string) => {
    await deleteCustomQuote(id);
    if (spotlightId === id) setSpotlightId(null);
    toast('اتمسح الاقتباس');
  };

  return (
    <div className="space-y-5">
      {/* Header + Calm Progress + Quick Add */}
      <section
        className="rounded-[28px] p-5 sm:p-6 space-y-4"
        style={{
          background:
            'linear-gradient(155deg, var(--marsa-door-pressure) 0%, var(--marsa-surface) 64%)',
          border: '1px solid var(--marsa-border-strong)',
          backdropFilter: 'blur(14px)',
        }}
      >
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <span
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--marsa-surface-elevated)',
                border: '1px solid var(--marsa-border-strong)',
                color: 'var(--marsa-mood-accent, var(--marsa-accent))',
              }}
            >
              <BookOpen className="w-5 h-5" strokeWidth={1.65} />
            </span>
            <div>
              <h2 className="text-xl font-bold" style={{ color: 'var(--marsa-ink)' }}>
                بنك الكلمات والخواطر
              </h2>
              <p className="text-xs mt-0.5 tabular-nums" style={{ color: 'var(--marsa-ink-muted)' }}>
                شفت {deckProgress.seenCount} من {deckProgress.totalCount} رسالة في{' '}
                {mood === 'all' ? 'المكتبة كلها' : `مود «${MARSA_QUOTE_MOOD_LABELS[mood]}»`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {deckProgress.seenCount > 0 && (
              <button
                type="button"
                onClick={() => void handleResetDeck()}
                className="min-h-10 inline-flex items-center gap-1.5 rounded-full px-3.5 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  border: '1px solid var(--marsa-border)',
                  color: 'var(--marsa-ink-secondary)',
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ابدأ لفة جديدة</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setDraftText('');
                setDraftAttr('');
                setDraftMood(mood === 'all' ? 'hope' : mood);
                setShowForm((prev) => !prev);
              }}
              className="min-h-10 inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--marsa-accent)',
                color: '#fffdf9',
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showForm ? 'إخفاء' : 'أضف اقتباس من عندك'}</span>
            </button>
          </div>
        </div>

        {/* 3-Second Custom Quote Form */}
        {showForm && (
          <form
            onSubmit={(e) => void handleSaveCustom(e)}
            className="space-y-3 pt-3 border-t border-dashed"
            style={{ borderColor: 'var(--marsa-border-strong)' }}
          >
            <textarea
              rows={2}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="اكتب جملة أو دعاء أو معنى لمسك…"
              className="w-full rounded-2xl p-3.5 text-base sm:text-sm focus:outline-none resize-none leading-relaxed"
              style={{
                backgroundColor: 'var(--marsa-surface-elevated)',
                border: '1px solid var(--marsa-border-strong)',
                color: 'var(--marsa-ink)',
              }}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={draftMood}
                onChange={(e) => setDraftMood(e.target.value as MarsaQuoteMood)}
                aria-label="المود"
                className="min-h-10 rounded-xl px-3 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--marsa-surface-elevated)',
                  border: '1px solid var(--marsa-border)',
                  color: 'var(--marsa-ink)',
                }}
              >
                {Object.entries(MARSA_QUOTE_MOOD_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>

              <select
                value={draftKind}
                onChange={(e) => setDraftKind(e.target.value as MarsaQuoteSourceKind)}
                aria-label="النوع"
                className="min-h-10 rounded-xl px-3 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--marsa-surface-elevated)',
                  border: '1px solid var(--marsa-border)',
                  color: 'var(--marsa-ink)',
                }}
              >
                {Object.entries(MARSA_QUOTE_SOURCE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={draftAttr}
                onChange={(e) => setDraftAttr(e.target.value)}
                placeholder="مصدر / كتاب / فيلم (اختياري)"
                className="min-h-10 rounded-xl px-3 text-base sm:text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--marsa-surface-elevated)',
                  border: '1px solid var(--marsa-border)',
                  color: 'var(--marsa-ink)',
                }}
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="min-h-10 rounded-full px-4 text-xs cursor-pointer"
                style={{ color: 'var(--marsa-ink-muted)' }}
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={!draftText.trim() || saving}
                className="min-h-10 rounded-full px-5 text-xs font-semibold cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: 'var(--marsa-accent)', color: '#fffdf9' }}
              >
                {saving ? 'بيتحفظ…' : editingId ? 'حفظ التعديل' : 'احفظ في الخزنة'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Spotlight Shuffle Deck Card */}
      <section
        aria-label="رسالة مسحوبة"
        className="rounded-[28px] p-6 sm:p-8 text-center space-y-5"
        style={{
          backgroundColor: 'var(--marsa-surface)',
          border: '1px solid var(--marsa-border-strong)',
          backdropFilter: 'blur(14px)',
        }}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setFavoriteOnlyDraw((prev) => !prev);
              setSpotlightId(null);
            }}
            aria-pressed={favoriteOnlyDraw}
            className="min-h-9 inline-flex items-center gap-1.5 rounded-full px-3 text-[11px] font-medium cursor-pointer"
            style={{
              backgroundColor: favoriteOnlyDraw
                ? 'var(--marsa-accent-soft)'
                : 'var(--marsa-surface-soft)',
              border: `1px solid ${favoriteOnlyDraw ? 'var(--marsa-border-strong)' : 'var(--marsa-border)'}`,
              color: favoriteOnlyDraw ? 'var(--marsa-ink)' : 'var(--marsa-ink-muted)',
            }}
          >
            <Bookmark className={`w-3.5 h-3.5 ${favoriteOnlyDraw ? 'fill-current' : ''}`} />
            <span>اسحب من المفضلة بس</span>
          </button>

          {spotlightQuote && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleToggleFav(spotlightQuote.id)}
                aria-label="حفظ في المفضلة"
                className="min-w-10 min-h-10 rounded-full flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: favSet.has(spotlightQuote.id)
                    ? 'var(--marsa-accent-soft)'
                    : 'var(--marsa-surface-soft)',
                  border: '1px solid var(--marsa-border)',
                  color: favSet.has(spotlightQuote.id)
                    ? 'var(--marsa-mood-accent, var(--marsa-accent))'
                    : 'var(--marsa-ink-muted)',
                }}
              >
                <Bookmark
                  className={`w-4 h-4 ${favSet.has(spotlightQuote.id) ? 'fill-current' : ''}`}
                />
              </button>

              <button
                type="button"
                onClick={() => void handleDrawNext()}
                className="min-h-10 inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--marsa-accent)', color: '#fffdf9' }}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>معنى تاني</span>
              </button>
            </div>
          )}
        </div>

        {spotlightQuote ? (
          <div key={`${spotlightQuote.id}-${animKey}`} className="marsa-quote-enter space-y-2.5 max-w-2xl mx-auto">
            <MarsaPoeticText as="blockquote" className="text-[21px] sm:text-[25px]">
              <span style={{ color: 'var(--marsa-ink)' }}>{spotlightQuote.text}</span>
            </MarsaPoeticText>
            <div className="text-xs" style={{ color: 'var(--marsa-ink-muted)' }}>
              {badgeLabel(spotlightQuote)}
            </div>
          </div>
        ) : (
          <p className="text-xs py-4" style={{ color: 'var(--marsa-ink-muted)' }}>
            {favoriteOnlyDraw
              ? 'لسه ما حفظتش رسايل في المفضلة للمود ده — اضغط علامة الحفظ على أي رسالة تلمسك.'
              : 'مفيش رسايل مطابقة حالياً.'}
          </p>
        )}
      </section>

      {/* Search & Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none opacity-60"
            style={{ color: 'var(--marsa-ink-muted)' }}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="دور في الكلمات أو المصادر بهدوء…"
            className="w-full min-h-11 rounded-2xl ps-10 pe-4 text-base sm:text-sm focus:outline-none"
            style={{
              backgroundColor: 'var(--marsa-surface)',
              border: '1px solid var(--marsa-border)',
              color: 'var(--marsa-ink)',
            }}
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {MOOD_FILTERS.map((f) => {
            const active = mood === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setMood(f.id);
                  setSpotlightId(null);
                }}
                className="min-h-9 shrink-0 rounded-full px-3.5 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--marsa-accent)' : 'var(--marsa-surface)',
                  color: active ? '#fffdf9' : 'var(--marsa-ink-secondary)',
                  border: '1px solid var(--marsa-border)',
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {SOURCE_FILTERS.map((f) => {
            const active = sourceFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSourceFilter(f.id)}
                className="min-h-8 shrink-0 rounded-full px-3 text-[11px] font-medium cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--marsa-accent-soft)' : 'transparent',
                  color: active ? 'var(--marsa-ink)' : 'var(--marsa-ink-muted)',
                  border: `1px solid ${active ? 'var(--marsa-border-strong)' : 'var(--marsa-border)'}`,
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Browse List */}
      {filteredPool.length === 0 ? (
        <div
          className="rounded-[24px] p-8 text-center text-xs"
          style={{
            backgroundColor: 'var(--marsa-surface)',
            border: '1px dashed var(--marsa-border-strong)',
            color: 'var(--marsa-ink-muted)',
          }}
        >
          مفيش نصوص مطابقة للبحث أو الفلتر ده حالياً.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPool.map((q) => {
            const isFav = favSet.has(q.id);
            const isSeen = recentQuoteIds.includes(q.id);
            const customSource = q.isCustom
              ? customQuotes.find((c) => c.id === q.id)
              : undefined;

            return (
              <article
                key={q.id}
                className="rounded-[22px] p-5 space-y-3"
                style={{
                  backgroundColor: 'var(--marsa-surface)',
                  border: `1px solid ${isFav ? 'var(--marsa-border-strong)' : 'var(--marsa-border)'}`,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className="text-[10px] font-medium rounded-full px-2.5 py-0.5"
                      style={{
                        backgroundColor: 'var(--marsa-surface-soft)',
                        color: 'var(--marsa-ink-secondary)',
                      }}
                    >
                      {badgeLabel(q)}
                    </span>
                    <span
                      className="text-[10px] rounded-full px-2 py-0.5"
                      style={{
                        backgroundColor: 'var(--marsa-surface-soft)',
                        color: 'var(--marsa-ink-muted)',
                      }}
                    >
                      {MARSA_QUOTE_MOOD_LABELS[q.mood]}
                    </span>
                    {isSeen && (
                      <span className="text-[10px] opacity-60" style={{ color: 'var(--marsa-ink-muted)' }}>
                        · شفتها
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {customSource && (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(customSource)}
                          aria-label="تعديل الاقتباس"
                          className="min-w-9 min-h-9 rounded-full flex items-center justify-center cursor-pointer opacity-70 hover:opacity-100"
                          style={{ color: 'var(--marsa-ink-muted)' }}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCustom(q.id)}
                          aria-label="حذف الاقتباس"
                          className="min-w-9 min-h-9 rounded-full flex items-center justify-center cursor-pointer opacity-70 hover:opacity-100"
                          style={{ color: 'var(--marsa-ink-muted)' }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleToggleFav(q.id)}
                      aria-label={isFav ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                      className="min-w-9 min-h-9 rounded-full flex items-center justify-center cursor-pointer"
                      style={{
                        color: isFav
                          ? 'var(--marsa-mood-accent, var(--marsa-accent))'
                          : 'var(--marsa-ink-muted)',
                      }}
                    >
                      <Bookmark className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </div>

                <MarsaPoeticText as="p" className="text-[18px] sm:text-[19px]">
                  <span style={{ color: 'var(--marsa-ink)' }}>{q.text}</span>
                </MarsaPoeticText>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
