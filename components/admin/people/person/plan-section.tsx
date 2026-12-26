"use client";

import { useState, type FormEvent } from "react";
import { endPro, givePro } from "@/app/(private)/admin/people/[id]/actions";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { useAdminAction } from "@/hooks/use-admin-action";
import { formatAdminDate } from "@/lib/admin/format";
import type { AdminPerson, PersonPro } from "@/lib/admin/people/person";

type PlanPerson = Pick<AdminPerson, "id" | "email" | "pro">;

function describePro(pro: PersonPro): string {
  const end = pro.endsAt ? `until ${formatAdminDate(pro.endsAt)}` : "with no end date";
  return `Pro since ${formatAdminDate(pro.startsAt)}, ${end}.${pro.note ? ` Note: ${pro.note}` : ""}`;
}

function CurrentPro({ person, pro }: { person: PlanPerson; pro: PersonPro }) {
  const [ending, setEnding] = useState(false);
  const { run, isPending, error } = useAdminAction();

  return (
    <>
      <p className="m-0 text-sm text-base-content/65">{describePro(pro)}</p>
      <div>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={isPending}
          onClick={() => setEnding(true)}
        >
          {isPending ? "Ending…" : "End Pro"}
        </button>
      </div>
      {error ? (
        <p role="alert" className="m-0 text-sm text-error">
          {error}
        </p>
      ) : null}
      <ConfirmDialog
        isOpen={ending}
        onOpenChange={setEnding}
        title="End Pro?"
        description={`${person.email} goes back to Free now. Credits they already got stay until the end of the month.`}
        confirmLabel="End Pro"
        onConfirm={() => void run(() => endPro(person.id), { successMessage: "Pro ended." })}
      />
    </>
  );
}

function GiveProForm({ person }: { person: PlanPerson }) {
  const [endsOn, setEndsOn] = useState("");
  const [note, setNote] = useState("");
  const { run, isPending, error } = useAdminAction();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void run(() => givePro({ userId: person.id, note, endsOn }), {
      successMessage: "They have Pro.",
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-2">
      <p className="m-0 w-full text-sm text-base-content/65">
        On Free. Giving Pro adds this month&apos;s Pro credits, unless they already got them this
        month.
      </p>
      <label className="flex flex-col gap-1">
        <span className="text-sm">Ends on (optional)</span>
        <input
          type="date"
          className="input input-bordered"
          min={new Date().toISOString().slice(0, 10)}
          value={endsOn}
          onChange={(event) => setEndsOn(event.target.value)}
        />
      </label>
      <label className="flex min-w-40 flex-1 flex-col gap-1">
        <span className="text-sm">Note (optional)</span>
        <input
          type="text"
          maxLength={200}
          className="input input-bordered w-full"
          placeholder="Why, for your own records"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <button type="submit" className="btn btn-outline" disabled={isPending}>
        {isPending ? "Giving…" : "Give Pro"}
      </button>
      {error ? (
        <p role="alert" className="m-0 w-full text-sm text-error">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export function PlanSection({ person }: { person: PlanPerson }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-base-300 px-4 py-4">
      {person.pro ? (
        <CurrentPro person={person} pro={person.pro} />
      ) : (
        <GiveProForm person={person} />
      )}
    </div>
  );
}
