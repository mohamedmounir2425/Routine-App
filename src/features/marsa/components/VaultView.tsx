import { useMemo, useState, type FormEvent } from 'react';
import { Clock, Plus, Shuffle, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import {
  MARSA_VAULT_CONTEXT_LABELS,
  MARSA_VAULT_DURATION_LABELS,
  MARSA_VAULT_MOOD_LABELS,
  filterVaultItems,
  type MarsaMemoryStamp,
  type MarsaMood,
  type MarsaVaultContext,
  type MarsaVaultDuration,
  type MarsaVaultItem,
  type MarsaVaultKind,
  type MarsaVaultMood,
  type MarsaVaultStatus,
} from '../marsaModel';
import {
  deleteVaultItem,
  promoteInboxItemToReady,
  returnVaultItemToReady,
  updateVaultItemStamp,
  upsertVaultItem,
} from '../marsaRepository';
import { CinemaTicketCard } from './CinemaTicketCard';
import { MemoryTicketShelf } from './MemoryTicketShelf';
import { TwoCardDuelModal } from './TwoCardDuelModal';

export interface VaultViewProps {
  items: readonly MarsaVaultItem[];
  mood?: MarsaMood;
  soundEnabled: boolean;
  onStartTicketRest: (item: MarsaVaultItem) => void;
  onOpenFreeRest: () => void;
  onLoadDemo: () => Promise<void> | void;
  initialDuelOpen?: boolean;
  onInitialDuelConsumed?: () => void;
  hideShelfTab?: boolean;
  onOpenDuelExternal?: () => void;
}

const CONTEXT_FILTERS: Array<{ id: MarsaVaultContext | 'all'; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'solo', label: MARSA_VAULT_CONTEXT_LABELS.solo },
  { id: 'couple', label: MARSA_VAULT_CONTEXT_LABELS.couple },
  { id: 'friends', label: MARSA_VAULT_CONTEXT_LABELS.friends },
];

const MOOD_FILTERS: Array<{ id: MarsaVaultMood | 'all'; label: string }> = [
  { id: 'all', label: 'كل المودات' },
  { id: 'adventure_hope', label: MARSA_VAULT_MOOD_LABELS.adventure_hope },
  { id: 'laugh_unplug', label: MARSA_VAULT_MOOD_LABELS.laugh_unplug },
  { id: 'calm_cozy', label: MARSA_VAULT_MOOD_LABELS.calm_cozy },
  { id: 'play_challenge', label: MARSA_VAULT_MOOD_LABELS.play_challenge },
];

const DURATION_FILTERS: Array<{ id: MarsaVaultDuration | 'all'; label: string }> = [
  { id: 'all', label: 'أي وقت' },
  { id: 'short', label: MARSA_VAULT_DURATION_LABELS.short },
  { id: 'session', label: MARSA_VAULT_DURATION_LABELS.session },
  { id: 'open', label: MARSA_VAULT_DURATION_LABELS.open },
];

export function VaultView({
  items,
  mood,
  soundEnabled,
  onStartTicketRest,
  onOpenFreeRest,
  onLoadDemo,
  initialDuelOpen = false,
  onInitialDuelConsumed,
  hideShelfTab = false,
  onOpenDuelExternal,
}: VaultViewProps) {
  const [tab, setTab] = useState<MarsaVaultStatus>('ready');
  const [contextFilter, setContextFilter] = useState<MarsaVaultContext | 'all'>('all');
  const [moodFilter, setMoodFilter] = useState<MarsaVaultMood | 'all'>('all');
  const [durationFilter, setDurationFilter] = useState<MarsaVaultDuration | 'all'>('all');

  // 3-second quick add
  const [quickTitle, setQuickTitle] = useState('');
  const [quickLink, setQuickLink] = useState('');
  const [quickNote, setQuickNote] = useState('');
  const [showExtras, setShowExtras] = useState(false);
  const [savingQuick, setSavingQuick] = useState(false);

  const [duelOpen, setDuelOpen] = useState(initialDuelOpen);

  if (initialDuelOpen && onInitialDuelConsumed) {
    queueMicrotask(onInitialDuelConsumed);
  }

  const counts = useMemo(() => {
    let ready = 0;
    let inbox = 0;
    let completed = 0;
    for (const item of items) {
      if (item.status === 'ready') ready++;
      else if (item.status === 'inbox') inbox++;
      else completed++;
    }
    return { ready, inbox, completed };
  }, [items]);

  const filteredReady = useMemo(
    () =>
      filterVaultItems(items, {
        status: 'ready',
        context: contextFilter,
        mood: moodFilter,
        duration: durationFilter,
      }),
    [items, contextFilter, moodFilter, durationFilter]
  );

  const inboxItems = useMemo(
    () => filterVaultItems(items, { status: 'inbox' }),
    [items]
  );

  const completedItems = useMemo(
    () =>
      filterVaultItems(items, { status: 'completed' }).sort((a, b) =>
        (b.completedAt || b.updatedAt).localeCompare(a.completedAt || a.updatedAt)
      ),
    [items]
  );

  const hasActiveFilters =
    contextFilter !== 'all' || moodFilter !== 'all' || durationFilter !== 'all';

  const resetFilters = () => {
    setContextFilter('all');
    setMoodFilter('all');
    setDurationFilter('all');
  };

  const handleQuickAdd = async (e: FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    setSavingQuick(true);
    try {
      await upsertVaultItem({
        title,
        kind: 'movie',
        context: 'solo',
        mood: 'calm_cozy',
        duration: 'session',
        status: 'inbox',
        link: quickLink.trim() || null,
        note: quickNote.trim() || null,
      });
      setQuickTitle('');
      setQuickLink('');
      setQuickNote('');
      setShowExtras(false);
      setTab('inbox');
      toast('اتحفظ في «سمعت عنه» — صنّفه وقت ما تحب');
    } finally {
      setSavingQuick(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteVaultItem(id);
    toast('اتمسح بهدوء');
  };

  const handlePromote = async (
    id: string,
    patch: {
      kind: MarsaVaultKind;
      context: MarsaVaultContext;
      mood: MarsaVaultMood;
      duration: MarsaVaultDuration;
      link?: string | null;
      note?: string | null;
    }
  ) => {
    await promoteInboxItemToReady(id, patch);
    setTab('ready');
    toast('جاهز دلوقتي في «جاهز للفصلان»');
  };

  const handleChangeStamp = async (id: string, stamp: MarsaMemoryStamp) => {
    await updateVaultItemStamp(id, stamp);
    toast('تم تحديث ختم الذكرى');
  };

  const handleReturnToReady = async (id: string) => {
    await returnVaultItemToReady(id);
    toast('رجّعناه لـ «جاهز للفصلان»');
  };

  return (
    <div className="space-y-5">
      {/* Header + Primary Duel & Free Rest Actions */}
      <div
        className="rounded-[28px] p-5 sm:p-6 space-y-4"
        style={{
          background:
            'linear-gradient(155deg, var(--marsa-door-unplug) 0%, var(--marsa-surface) 60%)',
          border: '1px solid var(--marsa-border-strong)',
          backdropFilter: 'blur(14px)',
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold" style={{ color: 'var(--marsa-ink)' }}>
              خزنة الفصلان
            </h2>
            <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--marsa-ink-muted)' }}>
              اختار تذكرة جاهزة أو خلّي «ده ولا ده؟» تختارلك بدل التدوير.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={onOpenFreeRest}
              className="min-h-11 inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--marsa-surface-soft)',
                border: '1px solid var(--marsa-border-strong)',
                color: 'var(--marsa-ink)',
              }}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>رخصة راحة حرة</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab('ready');
                if (onOpenDuelExternal) onOpenDuelExternal();
                else setDuelOpen(true);
              }}
              className="min-h-11 inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-semibold cursor-pointer transition-all active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--marsa-accent)',
                color: '#fffdf9',
              }}
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>اختارلي دلوقتي</span>
            </button>
          </div>
        </div>

        {/* 3-Second Quick Add */}
        <form onSubmit={(e) => void handleQuickAdd(e)} className="space-y-2.5 pt-2">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="إضافة في ٣ ثواني… فيلم، مسلسل، أنمي، لعبة أو فيديو"
              className="flex-1 min-w-0 min-h-11 rounded-2xl px-4 text-base sm:text-sm focus:outline-none"
              style={{
                backgroundColor: 'var(--marsa-surface-elevated)',
                border: '1px solid var(--marsa-border-strong)',
                color: 'var(--marsa-ink)',
              }}
            />
            <button
              type="submit"
              disabled={!quickTitle.trim() || savingQuick}
              aria-label="إضافة سريعة لـ سمعت عنه"
              className="min-h-11 px-4 rounded-2xl inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer shrink-0 disabled:opacity-45 transition-all active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--marsa-accent-soft)',
                border: '1px solid var(--marsa-border-strong)',
                color: 'var(--marsa-ink)',
              }}
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">أضف</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowExtras((prev) => !prev)}
              className="text-[11px] font-medium cursor-pointer opacity-80 hover:opacity-100"
              style={{ color: 'var(--marsa-ink-muted)' }}
            >
              {showExtras ? 'إخفاء الرابط والملاحظة' : '+ رابط أو ملاحظة اختيارية'}
            </button>
            <span className="text-[11px]" style={{ color: 'var(--marsa-ink-muted)' }}>
              تتحفظ في «سمعت عنه» وتصنّفها براحتك
            </span>
          </div>

          {showExtras && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <input
                type="url"
                dir="ltr"
                value={quickLink}
                onChange={(e) => setQuickLink(e.target.value)}
                placeholder="https://..."
                className="min-h-10 rounded-xl px-3.5 text-base sm:text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--marsa-surface-elevated)',
                  border: '1px solid var(--marsa-border)',
                  color: 'var(--marsa-ink)',
                }}
              />
              <input
                type="text"
                value={quickNote}
                onChange={(e) => setQuickNote(e.target.value)}
                placeholder="مين رشّحه أو مناسب إمتى؟"
                className="min-h-10 rounded-xl px-3.5 text-base sm:text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--marsa-surface-elevated)',
                  border: '1px solid var(--marsa-border)',
                  color: 'var(--marsa-ink)',
                }}
              />
            </div>
          )}
        </form>
      </div>

      {/* Empty DB Helper (Load Demo Data CTA) */}
      {items.length === 0 && (
        <div
          className="rounded-[24px] p-6 text-center space-y-3"
          style={{
            backgroundColor: 'var(--marsa-surface)',
            border: '1px dashed var(--marsa-border-strong)',
          }}
        >
          <p className="text-sm font-medium" style={{ color: 'var(--marsa-ink)' }}>
            خزنتك فاضية حالياً
          </p>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--marsa-ink-muted)' }}>
            تقدر تبدأ تضيف بنفسك من فوق، أو تحمّل أمثلة جاهزة تجرّب بيها التذاكر ومباراة الاختيار فوراً.
          </p>
          <button
            type="button"
            onClick={() => void onLoadDemo()}
            className="min-h-11 inline-flex items-center gap-1.5 rounded-full px-5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--marsa-accent)',
              color: '#fffdf9',
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>حمّل بيانات تجريبية</span>
          </button>
        </div>
      )}

      {/* Calm Segmented Tabs */}
      <div
        role="tablist"
        aria-label="أقسام خزنة الفصلان"
        className={`grid ${hideShelfTab ? 'grid-cols-2' : 'grid-cols-3'} gap-1.5 rounded-2xl p-1.5`}
        style={{
          backgroundColor: 'var(--marsa-surface)',
          border: '1px solid var(--marsa-border)',
        }}
      >
        {(
          (hideShelfTab
            ? [
                { id: 'ready', label: 'جاهز للفصلان', count: counts.ready },
                { id: 'inbox', label: 'سمعت عنه', count: counts.inbox },
              ]
            : [
                { id: 'ready', label: 'جاهز للفصلان', count: counts.ready },
                { id: 'inbox', label: 'سمعت عنه', count: counts.inbox },
                { id: 'completed', label: 'رف الذكريات', count: counts.completed },
              ]) as ReadonlyArray<{ id: MarsaVaultStatus; label: string; count: number }>
        ).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className="min-h-11 rounded-xl px-2 text-xs font-semibold cursor-pointer transition-all flex items-center justify-center gap-1.5"
              style={{
                backgroundColor: active ? 'var(--marsa-accent-soft)' : 'transparent',
                color: active ? 'var(--marsa-ink)' : 'var(--marsa-ink-muted)',
                border: active
                  ? '1px solid var(--marsa-border-strong)'
                  : '1px solid transparent',
              }}
            >
              <span className="truncate">{t.label}</span>
              <span className="text-[11px] tabular-nums opacity-70">{t.count}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Ready */}
      {tab === 'ready' && (
        <div className="space-y-4">
          {/* Calm Filters */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {CONTEXT_FILTERS.map((f) => {
                const active = contextFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setContextFilter(f.id)}
                    className="min-h-9 shrink-0 rounded-full px-3.5 text-xs cursor-pointer transition-colors"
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

              <span className="w-px h-4 shrink-0 mx-1" style={{ backgroundColor: 'var(--marsa-border-strong)' }} />

              {MOOD_FILTERS.map((f) => {
                const active = moodFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setMoodFilter(f.id)}
                    className="min-h-9 shrink-0 rounded-full px-3.5 text-xs cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--marsa-accent-soft)' : 'var(--marsa-surface)',
                      color: active ? 'var(--marsa-ink)' : 'var(--marsa-ink-muted)',
                      border: `1px solid ${active ? 'var(--marsa-border-strong)' : 'var(--marsa-border)'}`,
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                {DURATION_FILTERS.map((f) => {
                  const active = durationFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setDurationFilter(f.id)}
                      className="min-h-8 rounded-full px-3 text-[11px] cursor-pointer transition-colors"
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

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-[11px] underline underline-offset-4 cursor-pointer"
                  style={{ color: 'var(--marsa-ink-muted)' }}
                >
                  مسح الفلتر
                </button>
              )}
            </div>
          </div>

          {filteredReady.length === 0 ? (
            <div
              className="rounded-[24px] p-8 text-center space-y-2.5"
              style={{
                backgroundColor: 'var(--marsa-surface)',
                border: '1px dashed var(--marsa-border-strong)',
              }}
            >
              <p className="text-sm font-medium" style={{ color: 'var(--marsa-ink)' }}>
                {hasActiveFilters ? 'مفيش تذاكر بالفلتر ده' : 'لسه مفيش تذاكر جاهزة'}
              </p>
              <p className="text-xs" style={{ color: 'var(--marsa-ink-muted)' }}>
                {hasActiveFilters
                  ? 'جرّب توسّع الفلتر أو تضيف اختيار جديد.'
                  : 'صنّف عنصر من «سمعت عنه» وهيتنقل هنا فوراً.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-10 rounded-full px-4 text-xs font-medium cursor-pointer mt-1"
                  style={{
                    backgroundColor: 'var(--marsa-surface-soft)',
                    border: '1px solid var(--marsa-border-strong)',
                    color: 'var(--marsa-ink)',
                  }}
                >
                  عرض الكل
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
              {filteredReady.map((item) => (
                <CinemaTicketCard
                  key={item.id}
                  item={item}
                  layout="poster"
                  soundEnabled={soundEnabled}
                  onStartRest={onStartTicketRest}
                  onDelete={(id) => void handleDelete(id)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Inbox («سمعت عنه») */}
      {tab === 'inbox' && (
        <div className="space-y-3.5">
          {inboxItems.length === 0 ? (
            <div
              className="rounded-[24px] p-8 text-center space-y-2"
              style={{
                backgroundColor: 'var(--marsa-surface)',
                border: '1px dashed var(--marsa-border-strong)',
              }}
            >
              <p className="text-sm font-medium" style={{ color: 'var(--marsa-ink)' }}>
                صندوق «سمعت عنه» رايق وفاضي
              </p>
              <p className="text-xs" style={{ color: 'var(--marsa-ink-muted)' }}>
                أي ترشيح تسمعه اكتبه في الشريط فوق عشان ما تنساهوش.
              </p>
            </div>
          ) : (
            inboxItems.map((item) => (
              <CinemaTicketCard
                key={item.id}
                item={item}
                soundEnabled={soundEnabled}
                onStartRest={onStartTicketRest}
                onPromoteInbox={handlePromote}
                onDelete={(id) => void handleDelete(id)}
              />
            ))
          )}
        </div>
      )}

      {/* Tab 3: Memory Ticket Shelf */}
      {tab === 'completed' && (
        <MemoryTicketShelf
          items={completedItems}
          soundEnabled={soundEnabled}
          onChangeStamp={handleChangeStamp}
          onReturnToReady={handleReturnToReady}
        />
      )}

      {/* Two-Card Duel Modal */}
      <TwoCardDuelModal
        open={duelOpen}
        mood={mood}
        items={filteredReady}
        soundEnabled={soundEnabled}
        onClose={() => setDuelOpen(false)}
        onResetFilters={resetFilters}
        onStartWinner={(winner) => {
          setDuelOpen(false);
          onStartTicketRest(winner);
        }}
      />
    </div>
  );
}
