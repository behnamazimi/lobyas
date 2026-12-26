"use client";

import { useState, useTransition } from "react";
import { askAboutProAction } from "@/app/(site)/pricing/actions";
import { Button, LinkButton } from "@/components/ui/button";
import { appendNextParam } from "@/lib/auth/safe-next-path";
import { PRICING_PATH } from "@/lib/site";

/** The page is cached, so both versions are in it and `signed-in:` picks one. */
export function ProInterest() {
  return (
    <div className="native-app:hidden">
      <div className="signed-in:hidden">
        <LinkButton
          href={appendNextParam("/login", PRICING_PATH)}
          prefetch={false}
          variant="outline"
        >
          Log in to hear when it&apos;s ready
        </LinkButton>
      </div>
      <div className="hidden signed-in:block">
        <AskButton />
      </div>
    </div>
  );
}

function AskButton() {
  const [asked, setAsked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function ask() {
    startTransition(async () => {
      const result = await askAboutProAction().catch(() => ({
        error: "Couldn't save that. Try again.",
      }));
      setError(result.error ?? null);
      setAsked(!result.error);
    });
  }

  return (
    <>
      {asked ? null : (
        <Button onPress={ask} isDisabled={isPending}>
          Tell me when it&apos;s ready
        </Button>
      )}
      <p role="status" className="m-0 text-base">
        {asked ? "We'll email you once, when Pro is ready." : null}
      </p>
      {error ? (
        <p role="alert" className="mt-2 mb-0 text-sm text-error">
          {error}
        </p>
      ) : null}
    </>
  );
}
