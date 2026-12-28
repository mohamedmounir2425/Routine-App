import { useEffect, useState } from 'react';
import { ArrowLeft, Edit3, Feather, Sunrise } from 'lucide-react';
import type { MarsaVaultItem, StartCapsuleData } from '../marsaModel';
import { MarsaPoeticText } from './MarsaPoeticText';
import { WaxSealLetterCard } from './WaxSealLetterCard';
import { CinemaTicketCard } from './CinemaTicketCard';

export interface StartCapsuleViewProps {
  data: StartCapsuleData;
  rawWhyIStarted: string;
  soundEnabled: boolean;
  onSaveWhyIStarted: (text: string) => Promise<void>;
  onOpenLetter: (id: string) => Promise<void>;
  onResealLetter: (id: string) => Promise<void>;
  onOpenAllLetters: () => void;
  onStartTicketRest: (item: MarsaVaultItem) => void;
  onOpenVault: () => void;
}

/**
 * «كبسولة البداية» (Door 3):
 * Combines 3 gentle spark-renewing pieces:
 * 1) "ليه بدأت؟" line in poetic serif (editable)
 * 2) One featured sealed Good-Day Letter (playable Wax-Seal animation)
 * 3) One ready adventure_hope ticket from the Vault
 */
export function StartCapsuleView({
  data,
  rawWhyIStarted,
  soundEnabled,
  onSaveWhyIStarted,
  onOpenLetter,
  onResealLetter,
  onOpenAllLetters,
  onStartTicketRest,
  onOpenVault,
}: StartCapsuleViewProps) {
  const [editingWhy, setEditingWhy] = useState(false);
  const [draft, setDraft] = useState(rawWhyIStarted);

  useEffect(() => {
    setDraft(rawWhyIStarted);
  }, [rawWhyIStarted]);

  const handleSave = async () => {
    await onSaveWhyIStarted(draft.trim());
    setEditingWhy(false);
  };

  return (
    <div className="space-y-5">
      {/* 1) "ليه بدأت؟" */}
      <section
        className="rounded-[28px] p-6 sm:p-8 text-center space-y-5"
        style={{
          background:
            'linear-gradient(155deg, var(--marsa-door-spark) 0%, var(--marsa-surface) 68%)',
          border: '1px solid var(--marsa-border-strong)',
          backdropFilter: 'blur(14px)',
        }}
      >
        <div
          className="mx-auto w-12 h-12 rounded-2xl flex items-center justify-center"
          style={{
            backgroundColor: 'var(--marsa-surface-elevated)',
            border: '1px solid var(--marsa-border-strong)',
            color: 'var(--marsa-mood-accent, var(--marsa-accent))',
          }}
        >
          <Sunrise className="w-5 h-5" strokeWidth={1.65} />
        </div>

        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold" style={{ color: 'var(--marsa-ink)' }}>
            كبسولة البداية
          </h2>
          <p className="text-xs" style={{ color: 'var(--marsa-ink-muted)' }}>
            مش مطلوب تشعل الحماس فجأة… بس تفتكر السبب الحقيقي وتاخد نفس دافي.
          </p>
        </div>

        <div
          className="max-w-lg mx-auto rounded-2xl px-5 py-4 space-y-2.5"
          style={{
            backgroundColor: 'var(--marsa-surface-soft)',
            border: '1px solid var(--marsa-border)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium" style={{ color: 'var(--marsa-ink-muted)' }}>
              ليه بدأت؟
              {data.whySource === 'plan' ? ' (من أقرب خطة نشطة)' : ''}
            </span>
            <button
              type="button"
              onClick={() => setEditingWhy((prev) => !prev)}
              className="text-[11px] inline-flex items-center gap-1 cursor-pointer opacity-75 hover:opacity-100"
              style={{ color: 'var(--marsa-ink-muted)' }}
            >
              <Edit3 className="w-3 h-3" />
              <span>{editingWhy ? 'إلغاء' : 'عدّل'}</span>
            </button>
          </div>

          {!editingWhy ? (
            <MarsaPoeticText className="text-lg sm:text-xl">
              <span style={{ color: 'var(--marsa-ink)' }}>{data.whyLine}</span>
            </MarsaPoeticText>
          ) : (
            <div className="space-y-2 text-start">
              <textarea
                rows={2}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="اكتب جملة بسيطة تفكّرك ليه بدأت…"
                className="w-full rounded-xl p-3 text-base sm:text-sm focus:outline-none resize-none"
                style={{
                  backgroundColor: 'var(--marsa-surface-elevated)',
                  border: '1px solid var(--marsa-border-strong)',
                  color: 'var(--marsa-ink)',
                }}
              />
              <button
                type="button"
                onClick={() => void handleSave()}
                className="min-h-10 rounded-full px-4 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--marsa-accent)',
                  color: '#fffdf9',
                }}
              >
                حفظ السطر
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2) Featured Sealed Good-Day Letter */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-xs font-medium" style={{ color: 'var(--marsa-ink-muted)' }}>
            رسالة من يوم حلو ليك
          </span>
          <button
            type="button"
            onClick={onOpenAllLetters}
            className="min-h-9 inline-flex items-center gap-1.5 rounded-full px-3 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--marsa-surface)',
              border: '1px solid var(--marsa-border)',
              color: 'var(--marsa-ink-secondary)',
            }}
          >
            <Feather className="w-3.5 h-3.5" />
            <span>كل الجوابات ({data.totalLettersCount})</span>
          </button>
        </div>

        {data.featuredLetter ? (
          <WaxSealLetterCard
            letter={data.featuredLetter}
            soundEnabled={soundEnabled}
            onOpenLetter={onOpenLetter}
            onResealLetter={onResealLetter}
          />
        ) : (
          <div
            className="rounded-[24px] p-6 text-center space-y-3"
            style={{
              backgroundColor: 'var(--marsa-surface)',
              border: '1px dashed var(--marsa-border-strong)',
            }}
          >
            <p className="text-xs leading-relaxed" style={{ color: 'var(--marsa-ink-muted)' }}>
              لسه ما كتبتش جوابات من أيامك الحلوة. لما تكتب أول جواب هتلاقيه هنا وقت اللزوم.
            </p>
            <button
              type="button"
              onClick={onOpenAllLetters}
              className="min-h-10 inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--marsa-accent-soft)',
                border: '1px solid var(--marsa-border-strong)',
                color: 'var(--marsa-ink)',
              }}
            >
              <Feather className="w-3.5 h-3.5" />
              <span>اكتب أول جواب</span>
            </button>
          </div>
        )}
      </div>

      {/* 3) Suggested Adventure & Hope Ticket */}
      <div className="space-y-3">
        <span className="block text-xs font-medium px-1" style={{ color: 'var(--marsa-ink-muted)' }}>
          ترشيح دافي يرجّعلك نفس المغامرة:
        </span>

        {data.suggestedTicket ? (
          <CinemaTicketCard
            item={data.suggestedTicket}
            soundEnabled={soundEnabled}
            onStartRest={onStartTicketRest}
          />
        ) : (
          <button
            type="button"
            onClick={onOpenVault}
            className="w-full min-h-12 rounded-[22px] px-5 py-4 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--marsa-surface)',
              border: '1px dashed var(--marsa-border-strong)',
              color: 'var(--marsa-ink-secondary)',
            }}
          >
            <span>ضيف فيلم أو قصة بمود «مغامرة وأمل» في خزنة الفصلان</span>
            <ArrowLeft className="w-4 h-4 shrink-0" />
          </button>
        )}
      </div>
    </div>
  );
}
