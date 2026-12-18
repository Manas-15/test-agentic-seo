"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * An on/off switch that runs a server action with the new value. With `confirm`, a window asks first.
 * The switch shows the new value at once and goes back if the action fails.
 */
export function AdminSwitch({
  checked,
  run,
  label,
  confirm,
  disabled,
}: {
  checked: boolean;
  run: (next: boolean) => Promise<void>;
  label: string;
  /** Questions to ask before switching on or off. Leave one out to switch without asking. */
  confirm?: { on?: string; off?: string };
  disabled?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [value, setValue] = useState(checked);
  const [asking, setAsking] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [lastProp, setLastProp] = useState(checked);
  if (checked !== lastProp) {
    setLastProp(checked);
    setValue(checked);
  }

  const apply = (next: boolean) => {
    setAsking(null);
    setError("");
    setValue(next);
    start(async () => {
      try {
        await run(next);
        router.refresh();
      } catch (e) {
        setValue(!next);
        setError((e as Error).message || "Something went wrong.");
      }
    });
  };
  const onChange = (next: boolean) => {
    if (next ? confirm?.on : confirm?.off) setAsking(next);
    else apply(next);
  };

  return (
    <div className="space-y-1">
      <Switch checked={value} onCheckedChange={onChange} disabled={disabled || pending} aria-label={label} />
      {error && <div className="text-xs text-red-700">{error}</div>}
      <Dialog open={asking !== null} onOpenChange={(o) => !o && setAsking(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Are you sure?</DialogTitle>
            <DialogDescription>{asking === null ? "" : asking ? confirm?.on : confirm?.off}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setAsking(null)}>
              Cancel
            </Button>
            <Button type="button" onClick={() => asking !== null && apply(asking)}>
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Adds (or removes, with a minus sign) a number of credits for one account. */
export function GrantCredits({ run }: { run: (amount: number) => Promise<void> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const n = Math.trunc(Number(amount));
  const valid = Number.isFinite(n) && n !== 0 && Math.abs(n) <= 10000;
  return (
    <div>
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return setError("Enter a whole number, for example 50 or -20.");
          setError("");
          start(async () => {
            try {
              await run(n);
              setAmount("");
              router.refresh();
            } catch (err) {
              setError((err as Error).message || "Something went wrong.");
            }
          });
        }}
      >
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="numeric"
          placeholder="± credits"
          aria-label="Credits to add or remove"
          className="h-7 w-24 rounded-md border border-input bg-background px-2 text-xs"
        />
        <Button type="submit" variant="outline" size="sm" className="h-7 px-2.5 text-xs" disabled={pending || !amount}>
          {pending ? "..." : "Apply"}
        </Button>
      </form>
      {error && <div className="mt-1 text-xs text-red-700">{error}</div>}
    </div>
  );
}

/** Picks a plan from a list. A window asks before the change is saved. */
export function PlanPicker({ current, plans, run, questions }: { current: string; plans: { id: string; label: string }[]; run: (plan: string) => Promise<void>; /** The question to ask for each plan the account could move to. */ questions: Record<string, string> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState("");
  const apply = (plan: string) => {
    setAsking(null);
    setError("");
    start(async () => {
      try {
        await run(plan);
        router.refresh();
      } catch (e) {
        setError((e as Error).message || "Something went wrong.");
      }
    });
  };
  return (
    <div>
      <select
        value={current}
        disabled={pending}
        onChange={(e) => e.target.value !== current && setAsking(e.target.value)}
        aria-label="Plan"
        className="h-7 rounded-md border border-input bg-background px-2 text-xs"
      >
        {plans.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>
      {error && <div className="mt-1 text-xs text-red-700">{error}</div>}
      <Dialog open={asking !== null} onOpenChange={(o) => !o && setAsking(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change the plan?</DialogTitle>
            <DialogDescription>{asking ? (questions[asking] ?? "") : ""}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setAsking(null)}>
              Cancel
            </Button>
            <Button type="button" onClick={() => asking && apply(asking)}>
              Change plan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
