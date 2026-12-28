import { useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Feather,
  Heart,
  Sparkles,
  Wallet,
} from 'lucide-react';
import {
  buildPreviewProofMirrorData,
  shouldOfferProofPreview,
  type ProofMirrorSnapshot,
  type ProofWinItem,
} from '../marsaModel';

export interface ProofMirrorViewProps {
  snapshot: ProofMirrorSnapshot;
  sealedLettersCount: number;
  revealAmounts: boolean;
  onToggleRevealAmounts: () => void;
  onOpenLetters: () => void;
}

const WIN_KIND_LABEL: Record<ProofWinItem['kind'], string> = {
  plan: 'خطة اكتملت',
  milestone: 'مرحلة عدّيتها',
  task: 'خطوة منجزة',
};

/**
 * «مرآة الإثبات» (Door 2):
 * Surfaces ONLY real calm evidence of progress from Plans, Finance & Worship.
 * Strictly zero broken streaks, zero missed counts, and Finance amounts hidden by default.
 */
export function ProofMirrorView({
  snapshot,
  sealedLettersCount,
  revealAmounts,
  onToggleRevealAmounts,
  onOpenLetters,
}: ProofMirrorViewProps) {
  const [showFinanceTitles, setShowFinanceTitles] = useState(true);
  const [previewMode, setPreviewMode] = useState(false);

  const canOfferPreview = shouldOfferProofPreview(snapshot);
  const activeSnapshot =
    previewMode
      ? buildPreviewProofMirrorData({ revealAmounts })
      : snapshot;

  return (
    <div className="space-y-5">
      {/* Calm Header */}
      <section
        className="rounded-[28px] p-6 sm:p-7 space-y-3"
        style={{
          background:
            'linear-gradient(155deg, var(--marsa-door-comparison) 0%, var(--marsa-surface) 66%)',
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
              <Compass className="w-5 h-5" strokeWidth={1.65} />
            </span>
            <div>
              <h2 className="text-xl font-bold" style={{ color: 'var(--marsa-ink)' }}>
                مرآة الإثبات
              </h2>
              <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--marsa-ink-muted)' }}>
                ده الحلو اللي عملته فعلاً — من غير مقارنات ولا أرقام ضغط.
              </p>
            </div>
          </div>

          {(canOfferPreview || previewMode) && (
            <button
              type="button"
              onClick={() => setPreviewMode((prev) => !prev)}
              className="min-h-10 inline-flex items-center gap-1.5 rounded-full px-3.5 text-xs font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: previewMode
                  ? 'var(--marsa-accent-soft)'
                  : 'var(--marsa-surface-soft)',
                border: '1px solid var(--marsa-border-strong)',
                color: 'var(--marsa-ink)',
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{previewMode ? 'العودة لبياناتي الحقيقية' : 'معاينة بأمثلة'}</span>
            </button>
          )}
        </div>

        {previewMode && (
          <div
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium"
            style={{
              backgroundColor: 'var(--marsa-accent-soft)',
              border: '1px solid var(--marsa-border-strong)',
              color: 'var(--marsa-ink)',
            }}
          >
            <span>أمثلة للمعاينة — بدون لمس بيانات الخطط أو الماليات أو العبادة</span>
          </div>
        )}
      </section>

      {/* Proof Grid */}
      <div className="space-y-4">
        {/* 1) Plans & Tasks Recent Wins */}
        <article
          className="rounded-[24px] p-5 sm:p-6 space-y-4"
          style={{
            backgroundColor: 'var(--marsa-surface)',
            border: '1px solid var(--marsa-border-strong)',
            backdropFilter: 'blur(12px)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2
                className="w-4 h-4 shrink-0"
                style={{ color: 'var(--marsa-mood-accent, var(--marsa-accent))' }}
              />
              <h3 className="text-sm font-bold" style={{ color: 'var(--marsa-ink)' }}>
                من خططك ومهامك
              </h3>
            </div>
            {activeSnapshot.plans.hasData && (
              <span
                className="text-[11px] rounded-full px-2.5 py-0.5 tabular-nums"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  color: 'var(--marsa-ink-muted)',
                }}
              >
                {activeSnapshot.plans.totalCompletedCount} خطوة مكتملة
              </span>
            )}
          </div>

          {!activeSnapshot.plans.hasData ? (
            <p className="text-xs leading-relaxed" style={{ color: 'var(--marsa-ink-muted)' }}>
              لسه مفيش إنجازات مسجلة هنا، وده عادي تماماً. أول ما تخلّص خطوة صغيرة هتظهر هنا بهدوء.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {activeSnapshot.plans.recentWins.map((win) => (
                <li
                  key={win.id}
                  className="rounded-2xl px-4 py-3 flex items-start justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--marsa-surface-soft)',
                    border: '1px solid var(--marsa-border)',
                  }}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-semibold leading-snug break-words" style={{ color: 'var(--marsa-ink)' }}>
                      {win.title}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--marsa-ink-muted)' }}>
                      {WIN_KIND_LABEL[win.kind]}
                    </div>
                  </div>
                  {win.dateLabel && (
                    <span className="text-[11px] tabular-nums shrink-0" style={{ color: 'var(--marsa-ink-muted)' }}>
                      {win.dateLabel}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </article>

        {/* 2) Finance Calm Proofs (Privacy-First: amounts hidden by default) */}
        <article
          className="rounded-[24px] p-5 sm:p-6 space-y-4"
          style={{
            backgroundColor: 'var(--marsa-surface)',
            border: '1px solid var(--marsa-border-strong)',
            backdropFilter: 'blur(12px)',
          }}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Wallet
                className="w-4 h-4 shrink-0"
                style={{ color: 'var(--marsa-mood-accent, var(--marsa-accent))' }}
              />
              <h3 className="text-sm font-bold" style={{ color: 'var(--marsa-ink)' }}>
                من توازنك المالي
              </h3>
            </div>

            {activeSnapshot.finance.skippedWishlistCount > 0 && (
              <button
                type="button"
                onClick={onToggleRevealAmounts}
                className="min-h-9 inline-flex items-center gap-1.5 rounded-full px-3 text-[11px] cursor-pointer"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  border: '1px solid var(--marsa-border)',
                  color: 'var(--marsa-ink-secondary)',
                }}
              >
                {revealAmounts ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{revealAmounts ? 'إخفاء الأرقام' : 'إظهار المبلغ الموفّر'}</span>
              </button>
            )}
          </div>

          {!activeSnapshot.finance.hasData ? (
            <p className="text-xs leading-relaxed" style={{ color: 'var(--marsa-ink-muted)' }}>
              مفيش التزامات مسددة أو مشتريات مؤجلة مسجلة لسه. لما تسجل خطوة هادية هناك هتظهر هنا.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  className="rounded-2xl p-4 space-y-1"
                  style={{
                    backgroundColor: 'var(--marsa-surface-soft)',
                    border: '1px solid var(--marsa-border)',
                  }}
                >
                  <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--marsa-ink)' }}>
                    {activeSnapshot.finance.paidCyclesTotal}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--marsa-ink-muted)' }}>
                    دفعة التزام اتقفلت وانت مطمّن ({activeSnapshot.finance.paidCommitmentsCount} بند)
                  </div>
                </div>

                <div
                  className="rounded-2xl p-4 space-y-1"
                  style={{
                    backgroundColor: 'var(--marsa-surface-soft)',
                    border: '1px solid var(--marsa-border)',
                  }}
                >
                  <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--marsa-ink)' }}>
                    {activeSnapshot.finance.skippedWishlistCount}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--marsa-ink-muted)' }}>
                    حاجة قررت تصرف نظر عنها بوعي
                    {revealAmounts && activeSnapshot.finance.skippedSavedAmount !== null && (
                      <span className="block mt-1 font-semibold tabular-nums" style={{ color: 'var(--marsa-ink)' }}>
                        وفّرت {activeSnapshot.finance.skippedSavedAmount.toLocaleString('ar-EG')} {activeSnapshot.finance.currency}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {(activeSnapshot.finance.paidTitles.length > 0 || activeSnapshot.finance.skippedTitles.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowFinanceTitles((prev) => !prev)}
                    className="text-[11px] underline underline-offset-4 cursor-pointer ms-1"
                    style={{ color: 'var(--marsa-ink-muted)' }}
                  >
                    {showFinanceTitles ? 'إخفاء العناوين' : 'عرض العناوين'}
                  </button>
                  {showFinanceTitles &&
                    [...activeSnapshot.finance.paidTitles, ...activeSnapshot.finance.skippedTitles].map((t, idx) => (
                      <span
                        key={`${t}-${idx}`}
                        className="text-[11px] rounded-full px-2.5 py-1"
                        style={{
                          backgroundColor: 'var(--marsa-surface-soft)',
                          border: '1px solid var(--marsa-border)',
                          color: 'var(--marsa-ink-secondary)',
                        }}
                      >
                        {t}
                      </span>
                    ))}
                </div>
              )}
            </div>
          )}
        </article>

        {/* 3) Worship Steady Moments */}
        <article
          className="rounded-[24px] p-5 sm:p-6 space-y-4"
          style={{
            backgroundColor: 'var(--marsa-surface)',
            border: '1px solid var(--marsa-border-strong)',
            backdropFilter: 'blur(12px)',
          }}
        >
          <div className="flex items-center gap-2">
            <Heart
              className="w-4 h-4 shrink-0"
              style={{ color: 'var(--marsa-mood-accent, var(--marsa-accent))' }}
            />
            <h3 className="text-sm font-bold" style={{ color: 'var(--marsa-ink)' }}>
              من ثباتك الهادئ في العبادة
            </h3>
          </div>

          {!activeSnapshot.worship.hasData ? (
            <p className="text-xs leading-relaxed" style={{ color: 'var(--marsa-ink-muted)' }}>
              لسه مفيش أيام مسجلة هنا، وكل خطوة بسيطة في وقتها محفوظة ليك.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div
                className="rounded-2xl p-3.5 text-center space-y-1"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  border: '1px solid var(--marsa-border)',
                }}
              >
                <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--marsa-ink)' }}>
                  {activeSnapshot.worship.steadyDaysCount}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--marsa-ink-muted)' }}>
                  يوم فيه ثبات
                </div>
              </div>

              <div
                className="rounded-2xl p-3.5 text-center space-y-1"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  border: '1px solid var(--marsa-border)',
                }}
              >
                <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--marsa-ink)' }}>
                  {activeSnapshot.worship.azkarSessionsCount}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--marsa-ink-muted)' }}>
                  جلسة أذكار
                </div>
              </div>

              <div
                className="rounded-2xl p-3.5 text-center space-y-1"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  border: '1px solid var(--marsa-border)',
                }}
              >
                <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--marsa-ink)' }}>
                  {activeSnapshot.worship.quranSessionsCount}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--marsa-ink-muted)' }}>
                  موقف مع القرآن
                </div>
              </div>

              <div
                className="rounded-2xl p-3.5 text-center space-y-1"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  border: '1px solid var(--marsa-border)',
                }}
              >
                <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--marsa-ink)' }}>
                  {activeSnapshot.worship.charityMomentsCount}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--marsa-ink-muted)' }}>
                  موقف صدقة وخير
                </div>
              </div>
            </div>
          )}
        </article>
      </div>

      {/* Gentle bridge to Good-Day Letters */}
      <div
        className="rounded-[24px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style={{
          backgroundColor: 'var(--marsa-surface)',
          border: '1px solid var(--marsa-border)',
        }}
      >
        <div className="space-y-0.5">
          <p className="text-sm font-semibold" style={{ color: 'var(--marsa-ink)' }}>
            عايز توثّق موقف حلو بنفسك؟
          </p>
          <p className="text-xs" style={{ color: 'var(--marsa-ink-muted)' }}>
            عندك {sealedLettersCount}{' '}
            {sealedLettersCount === 1 ? 'جواب مختوم' : 'جوابات مختومة'} في «جوابات الأيام الحلوة».
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenLetters}
          className="min-h-11 inline-flex items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold cursor-pointer shrink-0"
          style={{
            backgroundColor: 'var(--marsa-accent-soft)',
            border: '1px solid var(--marsa-border-strong)',
            color: 'var(--marsa-ink)',
          }}
        >
          <Feather className="w-3.5 h-3.5" />
          <span>افتح جوابات الأيام الحلوة</span>
        </button>
      </div>
    </div>
  );
}
