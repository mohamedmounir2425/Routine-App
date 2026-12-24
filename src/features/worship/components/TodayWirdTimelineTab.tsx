import React, { useMemo, useState } from 'react';
import { Button, Input, InputNumber, Progress, Select, Tag, Tooltip, message } from 'antd';
import {
  BookOpen,
  Check,
  Clock,
  Eye,
  EyeOff,
  Flame,
  Heart,
  Home,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import type {
  AzkarLog,
  LearningItem,
  LearningLog,
  PrayerCode,
  PrayerDailyLog,
  WirdKind,
  WirdLog,
  WirdTarget,
  WirdTimeSlot,
  WorshipSeason,
  WorshipSettings,
} from '../types';
import {
  SUNNAH_12_SLOTS,
  calcSunnah12Progress,
  getActiveWirdsForSeason,
  getWirdTimeSlotMeta,
  type WorshipThreeRingsResult,
} from '../data/worshipCalc';
import { IslamicCornerOrnament, TasbeehIcon } from './WorshipIcons';
import { WorshipBottomSheet } from './WorshipBottomSheet';

interface TodayWirdTimelineTabProps {
  todayStr: string;
  settings: WorshipSettings;
  activeSeason: WorshipSeason | null;
  rings: WorshipThreeRingsResult;
  streakDays: number;
  prayerLogs: PrayerDailyLog[];
  azkarLogs: AzkarLog[];
  wirdTargets: WirdTarget[];
  wirdLogs: WirdLog[];
  learningItems: LearningItem[];
  learningLogs: LearningLog[];
  onTogglePrayer: (code: PrayerCode) => Promise<void>;
  onOpenAzkarSession: (categoryKey: string) => void;
  onOpenTasbeehForWird: (wirdId: string) => void;
  onToggleWird: (target: WirdTarget, extra?: { charityAmount?: number | null; note?: string | null }) => Promise<void>;
  onToggleHideCharity: () => Promise<void>;
  onAddWird: (input: {
    title: string;
    kind: WirdKind;
    timeSlot: WirdTimeSlot;
    targetCount: number;
    minTarget: number;
    seasonId?: string | null;
  }) => Promise<void>;
  onDeleteWird: (id: string) => Promise<void>;
}

const NAWAFIL_CHIPS: Array<{ code: PrayerCode; label: string; ramadanOnly?: boolean }> = [
  { code: 'duha', label: 'الضحى' },
  { code: 'witr', label: 'الوتر' },
  { code: 'qiyam', label: 'قيام الليل' },
  { code: 'taraweeh', label: 'التراويح', ramadanOnly: true },
];

const SUNNAH_SHORT_LABELS: Record<string, { top: string; sub: string }> = {
  sunnah_fajr: { top: 'الفجر', sub: '2 قبلها' },
  sunnah_dhuhr: { top: 'الظهر', sub: '4 قبلها' },
  sunnah_dhuhr_after: { top: 'الظهر', sub: '2 بعدها' },
  sunnah_maghrib: { top: 'المغرب', sub: '2 بعدها' },
  sunnah_isha: { top: 'العشاء', sub: '2 بعدها' },
};

function renderSlotIcon(slot: WirdTimeSlot) {
  switch (slot) {
    case 'fajr_morning':
      return <Sunrise size={14} />;
    case 'daytime':
      return <Sun size={14} />;
    case 'before_maghrib':
      return <Sunset size={14} />;
    case 'evening_night':
      return <Moon size={14} />;
    default:
      return <Clock size={14} />;
  }
}

export const TodayWirdTimelineTab: React.FC<TodayWirdTimelineTabProps> = ({
  todayStr,
  settings,
  activeSeason,
  rings,
  streakDays,
  prayerLogs,
  azkarLogs,
  wirdTargets,
  wirdLogs,
  onTogglePrayer,
  onOpenAzkarSession,
  onOpenTasbeehForWird,
  onToggleWird,
  onToggleHideCharity,
  onAddWird,
  onDeleteWird,
}) => {
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState<WirdKind>('tasbeeh');
  const [newSlot, setNewSlot] = useState<WirdTimeSlot>('fajr_morning');
  const [newTarget, setNewTarget] = useState(100);
  const [newSeasonalOnly, setNewSeasonalOnly] = useState(false);

  const [charitySheetWird, setCharitySheetWird] = useState<WirdTarget | null>(null);
  const [charityAmountInput, setCharityAmountInput] = useState<number | null>(null);
  const [charityNoteInput, setCharityNoteInput] = useState('');

  const sunnah12 = useMemo(
    () => calcSunnah12Progress(prayerLogs, todayStr),
    [prayerLogs, todayStr]
  );

  const visibleWirds = useMemo(
    () => getActiveWirdsForSeason(wirdTargets, activeSeason),
    [wirdTargets, activeSeason]
  );

  const groupedWirds = useMemo(() => {
    const groups = new Map<WirdTimeSlot, WirdTarget[]>();
    for (const w of visibleWirds) {
      const list = groups.get(w.timeSlot) ?? [];
      list.push(w);
      groups.set(w.timeSlot, list);
    }
    return Array.from(groups.entries()).sort(
      ([a], [b]) => getWirdTimeSlotMeta(a).order - getWirdTimeSlotMeta(b).order
    );
  }, [visibleWirds]);

  const getWirdTodayProgress = (target: WirdTarget) => {
    const todayWirdLogs = wirdLogs.filter((l) => l.logDate === todayStr && l.wirdId === target.id);
    const totalCount = todayWirdLogs.reduce((sum, l) => sum + l.completedCount, 0);
    const charityTotal = todayWirdLogs.reduce((sum, l) => sum + (l.charityAmount ?? 0), 0);

    if (target.kind === 'azkar_pack') {
      const azkarDone = azkarLogs.some(
        (a) => a.date === todayStr && a.categoryKey === target.codeOrKey && a.isFullyCompleted
      );
      return {
        completed: azkarDone || totalCount >= 1 ? 1 : 0,
        done: azkarDone || totalCount >= 1,
        minDone: false,
        charityTotal: 0,
      };
    }

    return {
      completed: totalCount,
      done: totalCount >= target.targetCount,
      minDone: totalCount >= target.minTarget && totalCount < target.targetCount,
      charityTotal,
    };
  };

  const handleToggleSunnah = async (code: PrayerCode, rakaat: number) => {
    const wasComplete = sunnah12.isComplete;
    const wasDone = sunnah12.completedCodes.has(code);
    await onTogglePrayer(code);
    if (!wasDone && !wasComplete && sunnah12.completedRakaat + rakaat >= 12) {
      try {
        confetti({ particleCount: 50, spread: 55, origin: { y: 0.65 } });
      } catch {
        // ignore
      }
      message.success('أتممت الـ 12 ركعة السنة اليوم — بُني لك بيت في الجنة بإذن الله');
    }
  };

  const handleCreateWird = async () => {
    if (!newTitle.trim()) return;
    const count = newKind === 'tasbeeh' ? Math.max(1, newTarget) : 1;
    await onAddWird({
      title: newTitle.trim(),
      kind: newKind,
      timeSlot: newSlot,
      targetCount: count,
      minTarget: newKind === 'tasbeeh' ? Math.min(count, 33) : 1,
      seasonId: newSeasonalOnly && activeSeason ? activeSeason.id : null,
    });
    setNewTitle('');
    setAddSheetOpen(false);
    message.success('تمت إضافة الورد بنجاح');
  };

  const handleConfirmCharity = async () => {
    if (!charitySheetWird) return;
    await onToggleWird(charitySheetWird, {
      charityAmount: charityAmountInput && charityAmountInput > 0 ? charityAmountInput : null,
      note: charityNoteInput.trim() || null,
    });
    setCharitySheetWird(null);
    setCharityAmountInput(null);
    setCharityNoteInput('');
    message.success('تقبّل الله منك صدقتك وعملك الصالح');
  };

  const outerC = 2 * Math.PI * 34;
  const midC = 2 * Math.PI * 25;
  const innerC = 2 * Math.PI * 16;
  const sunnahAndWirdPct = Math.min(
    100,
    Math.round(
      (sunnah12.completedRakaat / 12) * 50 +
        (rings.wirdsTotal > 0 ? (rings.wirdsDone / rings.wirdsTotal) * 50 : 50)
    )
  );
  const overallPct = Math.round((sunnahAndWirdPct + rings.quranPct + rings.learningAndCharityPct) / 3);

  return (
    <div className="space-y-4">
      {/* 1. Compact 3 Rings + Protected Streak */}
      <div className="worship-card relative overflow-hidden rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <IslamicCornerOrnament className="w-16 h-16 absolute -bottom-3 -left-3 pointer-events-none opacity-25" />

        <div className="flex items-center gap-4 relative z-10">
          <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
            <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
              <circle cx="40" cy="40" r="34" fill="none" stroke="var(--w-ring-track)" strokeWidth="5.5" />
              <circle
                cx="40"
                cy="40"
                r="34"
                fill="none"
                stroke="var(--w-emerald)"
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeDasharray={outerC}
                strokeDashoffset={outerC * (1 - sunnahAndWirdPct / 100)}
                className="transition-all duration-500"
              />
              <circle cx="40" cy="40" r="25" fill="none" stroke="var(--w-ring-track)" strokeWidth="5.5" />
              <circle
                cx="40"
                cy="40"
                r="25"
                fill="none"
                stroke="var(--w-gold)"
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeDasharray={midC}
                strokeDashoffset={midC * (1 - rings.quranPct / 100)}
                className="transition-all duration-500"
              />
              <circle cx="40" cy="40" r="16" fill="none" stroke="var(--w-ring-track)" strokeWidth="5.5" />
              <circle
                cx="40"
                cy="40"
                r="16"
                fill="none"
                stroke="var(--w-indigo)"
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeDasharray={innerC}
                strokeDashoffset={innerC * (1 - rings.learningAndCharityPct / 100)}
                className="transition-all duration-500"
              />
            </svg>
            <span className="absolute text-xs font-black font-mono" style={{ color: 'var(--w-text)' }}>
              {overallPct}%
            </span>
          </div>

          <div className="space-y-1 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: 'var(--w-emerald)' }} />
              <span style={{ color: 'var(--w-text-secondary)' }}>
                السنن والأوراد:{' '}
                <strong style={{ color: 'var(--w-text)' }}>
                  {sunnah12.completedRakaat}/12 ركعة · {rings.wirdsDone}/{rings.wirdsTotal}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: 'var(--w-gold)' }} />
              <span style={{ color: 'var(--w-text-secondary)' }}>
                القرآن الكريم:{' '}
                <strong style={{ color: 'var(--w-text)' }}>
                  {rings.quranPagesToday}/{rings.quranTargetToday} صفحة
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: 'var(--w-indigo)' }} />
              <span style={{ color: 'var(--w-text-secondary)' }}>
                العلم والخير:{' '}
                <strong style={{ color: 'var(--w-text)' }}>
                  {rings.learningLoggedToday ? 'علم تم' : 'علم'} · {rings.charityDoneToday ? 'صدقة تمت' : 'صدقة'}
                </strong>
              </span>
            </div>
          </div>
        </div>

        <div className="worship-inset rounded-2xl px-3.5 py-2.5 flex items-center gap-3 shrink-0 relative z-10">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'var(--w-gold-soft)', color: 'var(--w-gold)' }}
          >
            <Flame size={18} />
          </div>
          <div className="text-xs">
            <div className="font-black text-sm" style={{ color: 'var(--w-text)' }}>
              {streakDays} {streakDays === 1 ? 'يوم' : 'أيام'} استمرارية
            </div>
            <div className="flex items-center gap-1" style={{ color: 'var(--w-text-muted)' }}>
              <ShieldCheck size={13} className="shrink-0" style={{ color: 'var(--w-emerald)' }} />
              <span>محمية بالحد الأدنى</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Bait fil-Jannah — 12 Rakaat Sunnah (Single clean row on mobile!) */}
      <div
        className="worship-card rounded-3xl p-4 sm:p-5 space-y-3"
        style={{ borderColor: sunnah12.isComplete ? 'var(--w-emerald-border)' : 'var(--w-border)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background: sunnah12.isComplete ? 'var(--w-emerald-soft)' : 'var(--w-gold-soft)',
                color: sunnah12.isComplete ? 'var(--w-emerald)' : 'var(--w-gold)',
              }}
            >
              <Home size={17} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black m-0 truncate" style={{ color: 'var(--w-text)' }}>
                بيت في الجنة — السنن الرواتب
              </h2>
              <p className="text-[11px] m-0 truncate" style={{ color: 'var(--w-text-muted)' }}>
                12 ركعة في اليوم والليلة
              </p>
            </div>
          </div>

          <Tag
            color={sunnah12.isComplete ? 'success' : 'gold'}
            className="m-0 font-mono font-bold rounded-lg px-2 py-0.5 shrink-0"
          >
            {sunnah12.completedRakaat}/12
          </Tag>
        </div>

        <Progress
          percent={Math.round((sunnah12.completedRakaat / 12) * 100)}
          showInfo={false}
          strokeColor={sunnah12.isComplete ? 'var(--w-emerald)' : 'var(--w-gold)'}
          railColor="var(--w-ring-track)"
          size="small"
        />

        {/* STRICTLY 1 SINGLE ROW ON MOBILE & DESKTOP */}
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {SUNNAH_12_SLOTS.map((slot) => {
            const done = sunnah12.completedCodes.has(slot.code);
            const info = SUNNAH_SHORT_LABELS[slot.code] ?? { top: slot.label, sub: `${slot.rakaat}` };
            return (
              <button
                key={slot.code}
                type="button"
                onClick={() => handleToggleSunnah(slot.code, slot.rakaat)}
                className="min-h-[54px] rounded-2xl px-1 py-2 flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-95"
                style={{
                  background: done ? 'var(--w-emerald-soft)' : 'var(--w-surface-inset)',
                  border: `1px solid ${done ? 'var(--w-emerald-border)' : 'var(--w-border)'}`,
                  color: done ? 'var(--w-emerald-ink)' : 'var(--w-text-secondary)',
                }}
              >
                <span className="text-[11px] sm:text-xs font-black leading-tight whitespace-nowrap">
                  {info.top}
                </span>
                <span className="text-[10px] sm:text-[11px] font-semibold opacity-90 flex items-center gap-0.5 whitespace-nowrap">
                  {done && <Check size={10} strokeWidth={3} />}
                  <span>{info.sub}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Optional Nawafil Row */}
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[11px] font-bold" style={{ color: 'var(--w-text-muted)' }}>
            نوافل:
          </span>
          {NAWAFIL_CHIPS.filter((n) => !n.ramadanOnly || activeSeason?.seasonType === 'ramadan').map((nafl) => {
            const done = sunnah12.completedCodes.has(nafl.code);
            return (
              <button
                key={nafl.code}
                type="button"
                onClick={() => onTogglePrayer(nafl.code)}
                className="min-h-[32px] px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1"
                style={{
                  background: done ? 'var(--w-gold-soft)' : 'var(--w-surface-inset)',
                  border: `1px solid ${done ? 'var(--w-gold-border)' : 'var(--w-border)'}`,
                  color: done ? 'var(--w-gold-ink)' : 'var(--w-text-muted)',
                }}
              >
                {done ? <Check size={11} strokeWidth={2.5} /> : <Plus size={11} />}
                <span>{nafl.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Time-Grouped Daily Wirds */}
      <div className="worship-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black m-0" style={{ color: 'var(--w-text)' }}>
              أوراد وأعمال اليوم
            </h2>
            <p className="text-[11px] m-0" style={{ color: 'var(--w-text-muted)' }}>
              علّم مباشرة بضغطة على الدائرة أو افتح السبحة الإلكترونية
            </p>
          </div>

          <Button
            size="small"
            icon={settings.hideCharityAmounts ? <EyeOff size={14} /> : <Eye size={14} />}
            onClick={onToggleHideCharity}
          >
            {settings.hideCharityAmounts ? 'المبالغ مخفية' : 'المبالغ ظاهرة'}
          </Button>
        </div>

        <div className="space-y-4">
          {groupedWirds.map(([slot, items]) => {
            const slotMeta = getWirdTimeSlotMeta(slot);
            return (
              <div key={slot} className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold px-1" style={{ color: 'var(--w-text-muted)' }}>
                  {renderSlotIcon(slot)}
                  <span>{slotMeta.label}</span>
                </div>

                <div className="space-y-2">
                  {items.map((w) => {
                    const prog = getWirdTodayProgress(w);
                    const isCustom = !w.id.startsWith('wird_morning') && !w.id.startsWith('wird_evening');

                    return (
                      <div
                        key={w.id}
                        className="worship-inset rounded-2xl p-3 sm:p-3.5 flex items-center justify-between gap-3 transition-colors"
                        style={{
                          borderColor: prog.done
                            ? 'var(--w-emerald-border)'
                            : prog.minDone
                              ? 'var(--w-gold-border)'
                              : 'var(--w-border)',
                        }}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <Tooltip title={prog.done ? 'إلغاء التعليم' : 'تحديد كمُنجز'}>
                            <button
                              type="button"
                              onClick={() => {
                                if (w.kind === 'charity' && !prog.done) {
                                  setCharitySheetWird(w);
                                } else {
                                  void onToggleWird(w);
                                }
                              }}
                              className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-90"
                              style={{
                                background: prog.done
                                  ? 'var(--w-emerald)'
                                  : prog.minDone
                                    ? 'var(--w-gold)'
                                    : 'transparent',
                                border: `2px solid ${
                                  prog.done
                                    ? 'var(--w-emerald)'
                                    : prog.minDone
                                      ? 'var(--w-gold)'
                                      : 'var(--w-border-strong)'
                                }`,
                                color: 'var(--text-on-accent)',
                              }}
                              aria-label={`تعليم ${w.title}`}
                            >
                              {(prog.done || prog.minDone) && <Check size={14} strokeWidth={3} />}
                            </button>
                          </Tooltip>

                          <div
                            className="min-w-0 flex-1 cursor-pointer"
                            onClick={() => {
                              if (w.kind === 'azkar_pack') {
                                onOpenAzkarSession(w.codeOrKey);
                              } else if (w.kind === 'charity' && !prog.done) {
                                setCharitySheetWird(w);
                              } else {
                                void onToggleWird(w);
                              }
                            }}
                          >
                            <div
                              className={`text-xs sm:text-sm font-bold truncate ${prog.done ? 'line-through opacity-60' : ''}`}
                              style={{ color: 'var(--w-text)' }}
                            >
                              {w.title}
                            </div>
                            <div className="text-[11px] flex items-center gap-2 flex-wrap mt-0.5" style={{ color: 'var(--w-text-muted)' }}>
                              {w.kind === 'tasbeeh' && (
                                <span className="font-mono">
                                  {prog.completed}/{w.targetCount}
                                  {prog.minDone ? ' (الحد الأدنى)' : ''}
                                </span>
                              )}
                              {w.kind === 'azkar_pack' && <span>قراءة بوضع التركيز</span>}
                              {w.kind === 'charity' && <span>صدقة أو عمل خير</span>}
                              {w.kind === 'fasting' && <span>صيام تطوع</span>}
                              {w.seasonId && (
                                <Tag color="gold" className="m-0 text-[10px] leading-4 px-1.5">
                                  موسمي
                                </Tag>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {w.kind === 'charity' && prog.charityTotal > 0 && (
                            <Tag className="m-0 font-mono text-[11px]">
                              {settings.hideCharityAmounts ? '••• مخفي' : `${prog.charityTotal} ج.م`}
                            </Tag>
                          )}

                          {w.kind === 'tasbeeh' && (
                            <Button
                              size="small"
                              icon={<TasbeehIcon size={14} />}
                              onClick={() => onOpenTasbeehForWird(w.id)}
                            >
                              سبّح
                            </Button>
                          )}

                          {w.kind === 'azkar_pack' && (
                            <Button
                              size="small"
                              type="primary"
                              ghost
                              icon={<BookOpen size={13} />}
                              onClick={() => onOpenAzkarSession(w.codeOrKey)}
                            >
                              اقرأ
                            </Button>
                          )}

                          {isCustom && (
                            <Button
                              type="text"
                              size="small"
                              danger
                              icon={<Trash2 size={14} />}
                              onClick={() => onDeleteWird(w.id)}
                              aria-label={`حذف ${w.title}`}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Thumb-zone bottom action button */}
        <Button
          type="dashed"
          block
          size="large"
          icon={<Plus size={16} />}
          onClick={() => setAddSheetOpen(true)}
          className="rounded-2xl font-bold"
        >
          إضافة ورد يومي جديد
        </Button>
      </div>

      {/* Add Wird Bottom Sheet (Blur mask + autoFocus + Enter submit) */}
      <WorshipBottomSheet
        open={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        title="إضافة ورد يومي جديد"
        footer={
          <>
            <Button onClick={() => setAddSheetOpen(false)}>إلغاء</Button>
            <Button type="primary" onClick={handleCreateWird}>
              حفظ الورد
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              اسم الورد أو الذكر
            </label>
            <Input
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onPressEnter={handleCreateWird}
              placeholder="مثال: لا حول ولا قوة إلا بالله، صلة رحم..."
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
                النوع
              </label>
              <Select
                className="w-full"
                value={newKind}
                onChange={setNewKind}
                options={[
                  { value: 'tasbeeh', label: 'ذكر / سبحة' },
                  { value: 'charity', label: 'صدقة' },
                  { value: 'good_deed', label: 'عمل خير' },
                  { value: 'fasting', label: 'صيام تطوع' },
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
                الوقت المناسب
              </label>
              <Select
                className="w-full"
                value={newSlot}
                onChange={setNewSlot}
                options={[
                  { value: 'fajr_morning', label: 'الصباح والفجر' },
                  { value: 'daytime', label: 'النهار' },
                  { value: 'before_maghrib', label: 'قبل المغرب' },
                  { value: 'evening_night', label: 'الليل والقيام' },
                  { value: 'anytime', label: 'في أي وقت' },
                ]}
              />
            </div>
          </div>

          {newKind === 'tasbeeh' && (
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
                الهدف اليومي
              </label>
              <InputNumber
                className="w-full"
                min={1}
                max={10000}
                value={newTarget}
                onChange={(v) => setNewTarget(v || 100)}
                onPressEnter={handleCreateWird}
              />
            </div>
          )}

          {activeSeason && (
            <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={newSeasonalOnly}
                onChange={(e) => setNewSeasonalOnly(e.target.checked)}
              />
              <span>إظهار هذا الورد خلال «{activeSeason.name}» فقط</span>
            </label>
          )}
        </div>
      </WorshipBottomSheet>

      {/* Charity Bottom Sheet */}
      <WorshipBottomSheet
        open={Boolean(charitySheetWird)}
        onClose={() => setCharitySheetWird(null)}
        title={
          <span className="flex items-center gap-2">
            <Heart size={16} style={{ color: 'var(--w-emerald)' }} />
            <span>تسجيل {charitySheetWird?.title}</span>
          </span>
        }
        footer={
          <>
            <Button onClick={() => setCharitySheetWird(null)}>إلغاء</Button>
            <Button type="primary" onClick={handleConfirmCharity}>
              تسجيل الصدقة
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              عمل الخير أو ملاحظة (اختياري)
            </label>
            <Input
              autoFocus
              value={charityNoteInput}
              onChange={(e) => setCharityNoteInput(e.target.value)}
              onPressEnter={handleConfirmCharity}
              placeholder="مثال: صدقة إلكترونية، إطعام، جبر خاطر..."
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              المبلغ (اختياري — يُخفى تلقائياً)
            </label>
            <InputNumber
              className="w-full"
              min={0}
              value={charityAmountInput}
              onChange={setCharityAmountInput}
              onPressEnter={handleConfirmCharity}
              placeholder="0"
            />
          </div>
        </div>
      </WorshipBottomSheet>
    </div>
  );
};
