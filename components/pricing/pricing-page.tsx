import { Check } from "lucide-react";
import { pageContainerClass } from "@/components/page-container";
import { ClosingCta } from "@/components/public/closing-cta";
import { SectionHeading } from "@/components/public/section-heading";
import type { PlanAllowances } from "@/lib/plan/plan-allowances";
import { cn } from "@/lib/utils";

const QUESTIONS: { question: string; answer: string }[] = [
  {
    question: "What counts as AI?",
    answer:
      "Stories, making a story's audio, and AI quizzes. Read, Review, simple quizzes and hearing a term don't.",
  },
  {
    question: "What if I use it all?",
    answer:
      "Everything else keeps working. More AI arrives on the first of the month, and what you didn't use that month doesn't carry over.",
  },
  {
    question: "What if I stop having Pro?",
    answer:
      "Your terms, collections and progress stay exactly as they are. You go back to Free's monthly amount of AI.",
  },
];

function monthlyAi(label: string, allowance: string | null): string {
  return allowance ? `${label}: ${allowance}` : label;
}

function PlanCard({ name, price, features }: { name: string; price: string; features: string[] }) {
  return (
    <section className="card border border-base-300 bg-base-100">
      <div className="card-body gap-5 p-6 sm:p-8">
        <div>
          <h2 className="m-0 text-3xl font-medium tracking-tight">{name}</h2>
          <p className="mt-1 mb-0 text-base text-base-content/70">{price}</p>
        </div>
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {features.map((feature) => (
            <li key={feature} className="flex gap-3 text-base leading-relaxed">
              <Check
                aria-hidden
                className="mt-1 size-4 shrink-0 text-primary-text"
                strokeWidth={2.5}
              />
              {feature}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function PricingPage({ allowances }: { allowances: PlanAllowances }) {
  return (
    <div className={cn(pageContainerClass, "landing-enter flex-1 py-10 pb-24 sm:py-16 lg:py-20")}>
      <h1 className="m-0 text-balance text-[clamp(2.5rem,4vw+1rem,4rem)] font-medium leading-[1.05] tracking-tight">
        Plans
      </h1>
      <p className="mt-6 m-0 max-w-[44ch] text-lg leading-relaxed text-base-content/85">
        Studying is free. Pro adds more AI.
      </p>

      <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
        <PlanCard
          name="Free"
          price="€0"
          features={[
            "Read, Review and simple quizzes, as much as you like",
            "Your own collections, and shared ones to add",
            "Terms read aloud",
            monthlyAi("Some AI every month", allowances.free),
          ]}
        />
        <PlanCard
          name="Pro"
          price="Not on sale yet"
          features={["Everything in Free", monthlyAi("Much more AI every month", allowances.pro)]}
        />
      </div>

      <section className="mt-16 max-w-[62ch] sm:mt-24">
        <SectionHeading>Good to know</SectionHeading>
        <dl className="m-0 mt-6 flex flex-col gap-6">
          {QUESTIONS.map(({ question, answer }) => (
            <div key={question}>
              <dt className="text-lg font-medium">{question}</dt>
              <dd className="m-0 mt-1 text-base leading-relaxed text-base-content/80">{answer}</dd>
            </div>
          ))}
        </dl>
      </section>

      <ClosingCta />
    </div>
  );
}
