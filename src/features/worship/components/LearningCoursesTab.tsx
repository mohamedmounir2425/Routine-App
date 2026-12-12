import React, { useMemo, useState } from 'react';
import { Button, Input, InputNumber, Progress, Segmented, Select, Tag, Tooltip, message } from 'antd';
import { AlertCircle, BookOpen, Check, GraduationCap, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { LearningItem, LearningItemType, LearningUnitLabel } from '../types';
import { computeLearningForecast, getUnitLabelAr } from '../data/worshipCalc';
import { WorshipBottomSheet } from './WorshipBottomSheet';

interface LearningCoursesTabProps {
  todayStr: string;
  learningItems: LearningItem[];
  onCreateItem: (input: {
    itemType: LearningItemType;
    title: string;
    authorOrTeacher?: string;
    totalUnits: number;
    unitLabel: LearningUnitLabel;
    targetDailyUnits: number;
  }) => Promise<void>;
  onLogProgress: (input: {
    learningItemId: string;
    unitsCompleted: number;
    reflectionNote?: string;
  }) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
}

const STARTER_SUGGESTIONS: Array<{
  itemType: LearningItemType;
  title: string;
  authorOrTeacher: string;
  totalUnits: number;
  unitLabel: LearningUnitLabel;
  targetDailyUnits: number;
}> = [
  {
    itemType: 'course',
    title: 'تدبر أسماء الله الحسنى',
    authorOrTeacher: 'دورة إيمانية',
    totalUnits: 30,
    unitLabel: 'lesson',
    targetDailyUnits: 1,
  },
  {
    itemType: 'course',
    title: 'تدبر سور من القرآن الكريم',
    authorOrTeacher: 'تفسير وتدبر',
    totalUnits: 20,
    unitLabel: 'lesson',
    targetDailyUnits: 1,
  },
  {
    itemType: 'course',
    title: 'السيرة النبوية وتطبيقاتها',
    authorOrTeacher: 'دورة السيرة',
    totalUnits: 24,
    unitLabel: 'lecture',
    targetDailyUnits: 1,
  },
  {
    itemType: 'book',
    title: 'الداء والدواء (الجواب الكافي)',
    authorOrTeacher: 'ابن القيم',
    totalUnits: 280,
    unitLabel: 'page',
    targetDailyUnits: 10,
  },
];

export const LearningCoursesTab: React.FC<LearningCoursesTabProps> = ({
  todayStr,
  learningItems,
  onCreateItem,
  onLogProgress,
  onDeleteItem,
}) => {
  const [filter, setFilter] = useState<'all' | 'course' | 'book' | 'completed'>('all');
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [itemType, setItemType] = useState<LearningItemType>('course');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [totalUnits, setTotalUnits] = useState(30);
  const [unitLabel, setUnitLabel] = useState<LearningUnitLabel>('lesson');
  const [targetDaily, setTargetDaily] = useState(1);

  const [loggingItemId, setLoggingItemId] = useState<string | null>(null);
  const [reflectionText, setReflectionText] = useState('');

  const filteredItems = useMemo(() => {
    return learningItems
      .filter((item) => {
        if (filter === 'completed') return item.status === 'completed';
        if (filter === 'course') return item.itemType === 'course' && item.status !== 'archived';
        if (filter === 'book') return item.itemType === 'book' && item.status !== 'archived';
        return item.status !== 'archived';
      })
      .sort((a, b) => {
        if (a.status === 'completed' && b.status !== 'completed') return 1;
        if (a.status !== 'completed' && b.status === 'completed') return -1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [learningItems, filter]);

  const handleSubmitNew = async () => {
    if (!title.trim()) return;
    await onCreateItem({
      itemType,
      title: title.trim(),
      authorOrTeacher: author.trim() || undefined,
      totalUnits: Math.max(1, totalUnits),
      unitLabel,
      targetDailyUnits: Math.max(1, targetDaily),
    });
    setTitle('');
    setAuthor('');
    setAddSheetOpen(false);
    message.success('تمت الإضافة بنجاح');
  };

  const handleQuickLog = async (item: LearningItem, withNote?: string) => {
    const step = item.unitLabel === 'page' ? Math.max(1, item.targetDailyUnits || 10) : 1;
    await onLogProgress({
      learningItemId: item.id,
      unitsCompleted: step,
      reflectionNote: withNote?.trim() || undefined,
    });
    setLoggingItemId(null);
    setReflectionText('');
    message.success('تم تسجيل إنجازك وتحديث التقدم');
  };

  return (
    <div className="space-y-4">
      {/* Clean Filter Bar */}
      <div className="worship-card rounded-3xl p-3.5">
        <Segmented
          block
          value={filter}
          onChange={(v) => setFilter(v as typeof filter)}
          options={[
            { value: 'all', label: 'الكل' },
            { value: 'course', label: 'دورات' },
            { value: 'book', label: 'كتب' },
            { value: 'completed', label: 'مكتمل' },
          ]}
        />
      </div>

      {/* Items List or Empty State */}
      {filteredItems.length === 0 ? (
        <div className="worship-card rounded-3xl p-6 sm:p-8 text-center space-y-4">
          <div
            className="w-12 h-12 mx-auto rounded-2xl flex items-center justify-center"
            style={{ background: 'var(--w-emerald-soft)', color: 'var(--w-emerald)' }}
          >
            <GraduationCap size={24} />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm sm:text-base font-black m-0" style={{ color: 'var(--w-text)' }}>
              ابدأ بمتابعة دوراتك وكتبك الشرعية
            </h3>
            <p className="text-xs max-w-md mx-auto leading-relaxed m-0" style={{ color: 'var(--w-text-muted)' }}>
              أضف الدورات التي تتابعها الآن أو كتاباً تقرأه ليتوقع النظام موعد ختمها ويذكرك بلطف عند الانقطاع.
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {STARTER_SUGGESTIONS.map((s) => (
              <Button
                key={s.title}
                onClick={async () => {
                  await onCreateItem(s);
                  message.success(`تمت إضافة «${s.title}»`);
                }}
              >
                + {s.title}
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const forecast = computeLearningForecast(item, todayStr);
            const unitAr = getUnitLabelAr(item.unitLabel);
            const stepLabel =
              item.unitLabel === 'page'
                ? `+ أنجزت ${item.targetDailyUnits || 10} صفحات`
                : `+ أنجزت ${unitAr}`;
            const isLoggingThis = loggingItemId === item.id;

            return (
              <div
                key={item.id}
                className="worship-card rounded-3xl p-4 sm:p-5 space-y-3"
                style={{
                  borderColor: forecast.needsGentleNudge ? 'var(--w-gold-border)' : 'var(--w-border)',
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Tag
                        color={item.itemType === 'course' ? 'geekblue' : 'green'}
                        className="m-0 inline-flex items-center gap-1"
                      >
                        {item.itemType === 'course' ? <GraduationCap size={12} /> : <BookOpen size={12} />}
                        <span>{item.itemType === 'course' ? 'دورة شرعية' : 'كتاب'}</span>
                      </Tag>

                      {item.authorOrTeacher && (
                        <span className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                          {item.authorOrTeacher}
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm sm:text-base font-black m-0" style={{ color: 'var(--w-text)' }}>
                      {item.title}
                    </h3>

                    <p
                      className="text-xs flex items-center gap-1.5 leading-relaxed m-0"
                      style={{ color: forecast.needsGentleNudge ? 'var(--w-gold-ink)' : 'var(--w-text-muted)' }}
                    >
                      {forecast.needsGentleNudge && <AlertCircle size={14} className="shrink-0" />}
                      <span>{forecast.forecastLabel}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.status !== 'completed' && (
                      <Button
                        type="primary"
                        onClick={() => {
                          setReflectionText('');
                          setLoggingItemId(isLoggingThis ? null : item.id);
                        }}
                      >
                        {stepLabel}
                      </Button>
                    )}
                    <Tooltip title="حذف">
                      <Button
                        type="text"
                        danger
                        icon={<Trash2 size={15} />}
                        onClick={() => onDeleteItem(item.id)}
                      />
                    </Tooltip>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono font-bold">
                    <span style={{ color: 'var(--w-text-secondary)' }}>
                      {item.completedUnits} / {item.totalUnits} {unitAr}
                    </span>
                    <span style={{ color: 'var(--w-emerald-ink)' }}>{forecast.percent}%</span>
                  </div>
                  <Progress
                    percent={forecast.percent}
                    showInfo={false}
                    strokeColor="var(--w-emerald)"
                    railColor="var(--w-ring-track)"
                    size="small"
                  />
                </div>

                {/* Auto-focused Quick Note Input (Enter saves immediately, Esc cancels) */}
                {isLoggingThis && (
                  <div className="worship-inset rounded-2xl p-3 space-y-2.5 animate-in fade-in duration-150">
                    <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--w-emerald-ink)' }}>
                      <Sparkles size={13} />
                      <span>دوّن فائدة سريعة (اختياري) واضغط Enter للتأكيد فوراً</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        autoFocus
                        value={reflectionText}
                        onChange={(e) => setReflectionText(e.target.value)}
                        onPressEnter={() => void handleQuickLog(item, reflectionText)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setLoggingItemId(null);
                            setReflectionText('');
                          }
                        }}
                        placeholder="اكتب فائدة أو اضغط Enter مباشرة..."
                      />
                      <Button
                        type="primary"
                        icon={<Check size={14} />}
                        onClick={() => void handleQuickLog(item, reflectionText)}
                      >
                        تأكيد
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Thumb-Zone Bottom Add Button */}
      <Button
        type="primary"
        block
        size="large"
        icon={<Plus size={16} />}
        onClick={() => setAddSheetOpen(true)}
        className="rounded-2xl font-bold"
      >
        إضافة دورة أو كتاب جديد
      </Button>

      {/* Add Course/Book Bottom Sheet */}
      <WorshipBottomSheet
        open={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        title="إضافة دورة شرعية أو كتاب"
        footer={
          <>
            <Button onClick={() => setAddSheetOpen(false)}>إلغاء</Button>
            <Button type="primary" onClick={handleSubmitNew}>
              إضافة للمسار
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div className="flex flex-wrap gap-1.5">
            {STARTER_SUGGESTIONS.map((s) => (
              <Button
                key={s.title}
                size="small"
                type="dashed"
                onClick={() => {
                  setItemType(s.itemType);
                  setTitle(s.title);
                  setAuthor(s.authorOrTeacher);
                  setTotalUnits(s.totalUnits);
                  setUnitLabel(s.unitLabel);
                  setTargetDaily(s.targetDailyUnits);
                }}
              >
                + {s.title}
              </Button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              اسم الدورة أو الكتاب
            </label>
            <Input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onPressEnter={handleSubmitNew}
              placeholder="مثال: تدبر أسماء الله الحسنى"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              الشيخ / المؤلف (اختياري)
            </label>
            <Input
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              onPressEnter={handleSubmitNew}
              placeholder="مثال: ابن القيم"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
                النوع
              </label>
              <Select
                className="w-full"
                value={itemType}
                onChange={(nextType: LearningItemType) => {
                  setItemType(nextType);
                  setUnitLabel(nextType === 'book' ? 'page' : 'lesson');
                  setTotalUnits(nextType === 'book' ? 200 : 24);
                  setTargetDaily(nextType === 'book' ? 10 : 1);
                }}
                options={[
                  { value: 'course', label: 'دورة شرعية' },
                  { value: 'book', label: 'كتاب' },
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
                وحدة القياس
              </label>
              <Select
                className="w-full"
                value={unitLabel}
                onChange={setUnitLabel}
                options={[
                  { value: 'lesson', label: 'درس' },
                  { value: 'lecture', label: 'محاضرة' },
                  { value: 'page', label: 'صفحة' },
                  { value: 'chapter', label: 'فصل' },
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
                الإجمالي
              </label>
              <InputNumber
                className="w-full"
                min={1}
                value={totalUnits}
                onChange={(v) => setTotalUnits(v || 1)}
                onPressEnter={handleSubmitNew}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
                الهدف اليومي
              </label>
              <InputNumber
                className="w-full"
                min={1}
                value={targetDaily}
                onChange={(v) => setTargetDaily(v || 1)}
                onPressEnter={handleSubmitNew}
              />
            </div>
          </div>
        </div>
      </WorshipBottomSheet>
    </div>
  );
};
