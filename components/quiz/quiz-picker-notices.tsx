import { CreditGateNotice } from "@/components/ai-credits/credit-gate-notice";
import { FeedbackNote, Pill } from "@/components/kit";
import { largestQuizCount } from "@/lib/ai-credits/costs";
import { creditGate, isExhausted } from "@/lib/ai-credits/gate";
import { AI_CREDITS_LOW_THRESHOLD, type AiAccessView, type CreditUse } from "@/lib/llm/types";
import { moreQuestionsHint } from "@/lib/plan/ai-allowance";
import type { QuizQuestionStyle } from "@/lib/quiz/types";

/** Says how much is left only when it is running low. */
function lowHint(ai: AiAccessView) {
  if (ai.kind !== "credits" || ai.remaining > AI_CREDITS_LOW_THRESHOLD) return null;
  return moreQuestionsHint(ai.remaining, ai.costs);
}

/** Simple quizzes keep the line's space (hidden) so switching style doesn't move the page. */
export function QuizPickerFooterHint({
  questionStyle,
  ai,
  overBalance,
}: {
  questionStyle: QuizQuestionStyle;
  ai: AiAccessView;
  overBalance: boolean;
}) {
  const hint = overBalance ? null : lowHint(ai);
  if (questionStyle === "simple" && hint) return <span className="invisible">{hint}</span>;
  return hint;
}

/** AI quizzes are off for this account. Running out of credits is a different
 *  case, handled by `QuizPickerCreditGate`. */
function QuizPickerAiOffAlert() {
  return (
    <FeedbackNote kind="wrong" title="AI quizzes aren’t available" className="mt-3">
      Choose simple mode.
    </FeedbackNote>
  );
}

/** Out of credits needs no note: a simple quiz is free, and picking AI shows
 *  the credit gate. */
function QuizPickerFallbackNotice({ ai }: { ai: AiAccessView }) {
  if (isExhausted(ai)) return null;
  return (
    <p className="m-0 mt-3 text-[13px] font-semibold text-muted">
      AI quizzes aren&apos;t available right now, so we switched to a simple quiz.
    </p>
  );
}

export function QuizPickerAiNotices({
  ai,
  aiFellBack,
  aiRequiresSetup,
  questionStyle,
}: {
  ai: AiAccessView;
  aiFellBack: boolean;
  aiRequiresSetup: boolean;
  questionStyle: QuizQuestionStyle;
}) {
  if (aiRequiresSetup) return isExhausted(ai) ? null : <QuizPickerAiOffAlert />;
  if (aiFellBack && questionStyle === "simple") return <QuizPickerFallbackNotice ai={ai} />;
  return null;
}

/** The AI quiz can't be paid for: no credits left, or fewer than it costs. The
 *  free top-up is the footer's main button, so this explains and offers the
 *  other ways forward. */
export function QuizPickerCreditGate({
  ai,
  use,
  questionCount,
  onFit,
  onUseSimple,
}: {
  ai: AiAccessView;
  use: CreditUse;
  questionCount: number;
  onFit: (count: number) => void;
  onUseSimple: () => void;
}) {
  const { credits } = use;
  const gate = creditGate(ai.topUp);
  const fitCount = credits ? largestQuizCount(questionCount, credits.remaining, credits.costs) : 0;

  const summary = credits ? (
    <>
      Not enough AI left for <span className="tabular-nums">{questionCount}</span>{" "}
      {questionCount === 1 ? "question" : "questions"}.
    </>
  ) : (
    <>You&apos;ve used your AI for now.</>
  );

  return (
    <CreditGateNotice gate={gate} summary={summary}>
      {fitCount >= 1 ? (
        <Pill variant="secondary" onClick={() => onFit(fitCount)}>
          Make it {fitCount} {fitCount === 1 ? "question" : "questions"}
        </Pill>
      ) : null}
      {gate.kind !== "top-up" ? (
        <Pill variant="ghost" onClick={onUseSimple}>
          Use a simple quiz instead
        </Pill>
      ) : null}
    </CreditGateNotice>
  );
}
