import { useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, Feather, Shuffle } from 'lucide-react';
import { toast } from 'sonner';
import {
  pickRandomGoodDayLetter,
  type MarsaGoodDayLetter,
} from '../marsaModel';
import {
  deleteGoodDayLetter,
  openGoodDayLetter,
  resealGoodDayLetter,
  upsertGoodDayLetter,
} from '../marsaRepository';
import { WaxSealLetterCard } from './WaxSealLetterCard';

export interface GoodDayLettersViewProps {
  letters: readonly MarsaGoodDayLetter[];
  todayStr: string;
  soundEnabled: boolean;
  onBack?: () => void;
}

/**
 * إدارة وكتابة جوابات الأيام الحلوة المختومة بالشمع.
 */
export function GoodDayLettersView({
  letters,
  todayStr,
  soundEnabled,
  onBack,
}: GoodDayLettersViewProps) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [writing, setWriting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [lastRandomId, setLastRandomId] = useState<string | null>(null);

  const sortedLetters = useMemo(() => {
    return [...letters].sort((a, b) => {
      if (a.isSealed !== b.isSealed) return a.isSealed ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [letters]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const cleanBody = body.trim();
    if (!cleanBody) return;
    setSaving(true);
    try {
      const saved = await upsertGoodDayLetter({
        title: title.trim() || null,
        body: cleanBody,
        writtenDate: todayStr,
        isSealed: true,
      });
      setTitle('');
      setBody('');
      setWriting(false);
      setHighlightId(saved.id);
      toast('اتختم الجواب واتحفظ لوقت التعب');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenRandom = async () => {
    const pick = pickRandomGoodDayLetter(letters, {
      preferSealed: true,
      excludeId: lastRandomId,
      seed: Date.now(),
    });
    if (!pick) return;
    setLastRandomId(pick.id);
    setHighlightId(pick.id);
    if (pick.isSealed) {
      await openGoodDayLetter(pick.id);
      toast('فتحنا جواباً من أيامك الحلوة');
    } else {
      toast('رجّعنالك جواب من أيامك الحلوة');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div
        className="rounded-[28px] p-5 sm:p-6 space-y-4"
        style={{
          background:
            'linear-gradient(155deg, var(--marsa-door-spark) 0%, var(--marsa-surface) 64%)',
          border: '1px solid var(--marsa-border-strong)',
          backdropFilter: 'blur(14px)',
        }}
      >
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="space-y-1">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="min-h-9 inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer mb-1 opacity-80 hover:opacity-100"
                style={{ color: 'var(--marsa-ink-secondary)' }}
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>رجوع</span>
              </button>
            )}
            <h2 className="text-xl font-bold" style={{ color: 'var(--marsa-ink)' }}>
              جوابات الأيام الحلوة
            </h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--marsa-ink-muted)' }}>
              كلماتك في الأيام الرايقة مختومة بالشمع، ترجعلها لما اليوم يتقل عليك.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {letters.length > 0 && (
              <button
                type="button"
                onClick={() => void handleOpenRandom()}
                className="min-h-11 inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  border: '1px solid var(--marsa-border-strong)',
                  color: 'var(--marsa-ink)',
                }}
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>افتح جواب عشوائي</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setWriting((prev) => !prev)}
              className="min-h-11 inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--marsa-accent)',
                color: '#fffdf9',
              }}
            >
              <Feather className="w-3.5 h-3.5" />
              <span>{writing ? 'إخفاء' : 'اكتب جواب جديد'}</span>
            </button>
          </div>
        </div>

        {/* Calm Compose Form */}
        {writing && (
          <form onSubmit={(e) => void handleSave(e)} className="space-y-3 pt-2 border-t border-dashed" style={{ borderColor: 'var(--marsa-border-strong)' }}>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="عنوان قصير اختياري (مثلاً: لو المقارنة تعبتك تاني)"
              className="w-full min-h-11 rounded-2xl px-4 text-base sm:text-sm focus:outline-none"
              style={{
                backgroundColor: 'var(--marsa-surface-elevated)',
                border: '1px solid var(--marsa-border)',
                color: 'var(--marsa-ink)',
              }}
            />
            <textarea
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="اكتب سطرين عن موقف فرّحك أو عدّيته، أو رسالة صادقة لنفسك…"
              className="w-full rounded-2xl p-4 text-base sm:text-sm focus:outline-none resize-none leading-relaxed"
              style={{
                backgroundColor: 'var(--marsa-surface-elevated)',
                border: '1px solid var(--marsa-border-strong)',
                color: 'var(--marsa-ink)',
              }}
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setWriting(false);
                  setTitle('');
                  setBody('');
                }}
                className="min-h-10 rounded-full px-4 text-xs cursor-pointer"
                style={{ color: 'var(--marsa-ink-muted)' }}
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={!body.trim() || saving}
                className="min-h-11 rounded-full px-5 text-xs font-semibold cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--marsa-wax-seal)',
                  color: '#fffaf0',
                }}
              >
                {saving ? 'بيتختم…' : 'اختمه بالشمع واحفظه'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Letters Grid */}
      {sortedLetters.length === 0 ? (
        <div
          className="rounded-[24px] p-8 text-center space-y-2.5"
          style={{
            backgroundColor: 'var(--marsa-surface)',
            border: '1px dashed var(--marsa-border-strong)',
          }}
        >
          <p className="text-sm font-medium" style={{ color: 'var(--marsa-ink)' }}>
            لسه مفيش جوابات مختومة
          </p>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--marsa-ink-muted)' }}>
            في أول لحظة رايقة، اكتب لنفسك سطرين واختمهم هنا لوقت التعب.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sortedLetters.map((letter) => (
            <WaxSealLetterCard
              key={letter.id}
              letter={letter}
              soundEnabled={soundEnabled}
              highlight={highlightId === letter.id}
              onOpenLetter={async (id) => {
                await openGoodDayLetter(id);
                setHighlightId(id);
              }}
              onResealLetter={async (id) => {
                await resealGoodDayLetter(id);
                toast('اتختم تاني بهدوء');
              }}
              onDeleteLetter={async (id) => {
                await deleteGoodDayLetter(id);
                toast('اتمسح الجواب');
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
