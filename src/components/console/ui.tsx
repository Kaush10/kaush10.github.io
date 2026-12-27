"use client";

import { useEffect, useState, useTransition, type ComponentProps, type ReactNode, type Ref } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "./icons";
import styles from "./console.module.css";

export type Tone = "green" | "amber" | "red" | "off";
export const cx = (...names: (string | undefined)[]) => names.filter(Boolean).join(" ");
export const scope = styles.scope;

type Look = { variant?: "primary" | "ghost" | "danger"; square?: boolean };
const look = ({ variant, square }: Look) => ({ "data-variant": variant, "data-square": square || undefined });

type ButtonProps = ComponentProps<"button"> & Look & {
  /** Runs on press, and shows as pending until it settles. */
  action?: () => Promise<unknown>;
};

/** A submit button also shows as pending while its form's action runs. */
export function Button({ variant, square, action, type = "button", onClick, className, children, ...props }: ButtonProps) {
  const [acting, start] = useTransition();
  const { pending: submitting } = useFormStatus();
  const pending = acting || (type === "submit" && submitting);
  return <button {...props} {...look({ variant, square })} type={type} className={cx(styles.button, className)}
    // Still focusable while pending, so the keyboard doesn't lose its place.
    aria-disabled={pending || undefined} data-pending={pending || undefined}
    onClick={event => {
      if (pending) event.preventDefault();
      else if (action) start(async () => { await action(); });
      else onClick?.(event);
    }}><span>{children}</span></button>;
}

export function ButtonLink({ variant, square, className, children, ...props }: ComponentProps<"a"> & Look) {
  return <a {...props} {...look({ variant, square })} className={cx(styles.button, className)}><span>{children}</span></a>;
}

const DISARM_MS = 4000;

/** Asks once more, in place. It disarms by itself when left alone. */
export function ConfirmButton({ confirm, action, children, ...props }: ButtonProps & { confirm: string; action: () => Promise<unknown> }) {
  const [armed, arm] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => arm(false), DISARM_MS);
    return () => clearTimeout(timer);
  }, [armed]);
  return <Button variant="danger" {...props} data-armed={armed || undefined} onBlur={() => arm(false)}
    onClick={() => arm(true)}
    action={armed ? () => { arm(false); return action(); } : undefined}>{armed ? confirm : children}</Button>;
}

const COPIED_MS = 1600;

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  return <Button square variant="ghost" aria-label={copied ? "Copied" : label} title={label}
    onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}><Icon name={copied ? "check" : "copy"} /></Button>;
}

/** A row of pills, for a filter or a preset. Pressing one takes effect at once. */
export function Choices({ label, children }: { label: string; children: ReactNode }) {
  return <div role="group" aria-label={label} className={styles.choices}>{children}</div>;
}

export function Choice({ pressed, ...props }: ComponentProps<"button"> & { pressed: boolean }) {
  return <button {...props} type="button" aria-pressed={pressed} className={styles.choice} />;
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input {...props} className={cx(styles.input, className)} />;
}

/** Narrows a list that is already here. Clearing it leaves the keyboard where it was. */
export function Search({ label, value, onChange, ref }: { label: string; value: string; onChange(value: string): void; ref?: Ref<HTMLInputElement> }) {
  return <span className={styles.search} data-search>
    <Icon name="search" />
    <Input ref={ref} type="search" aria-label={label} placeholder={label} value={value} onChange={event => onChange(event.target.value)} />
    {value && <button type="button" aria-label="Clear filter" onClick={event => {
      (event.currentTarget.previousElementSibling as HTMLInputElement).focus();
      onChange("");
    }}><Icon name="close" /></button>}
  </span>;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea {...props} className={cx(styles.input, className)} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select {...props} className={cx(styles.input, className)} />;
}

export function Field({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return <label className={cx(styles.field, className)}><span>{label}</span>{children}</label>;
}

export function Status({ tone, children, ...props }: ComponentProps<"span"> & { tone: Tone }) {
  return <span {...props} className={cx(styles.status, props.className)}><i className={styles.dot} data-tone={tone} aria-hidden />{children}</span>;
}

export function Badge({ children }: { children: ReactNode }) {
  return <span className={styles.badge}>{children}</span>;
}

/** How many are in a list, and how many of them a filter left. */
export function Count({ found, of }: { found: number; of: number }) {
  return <span role="status" className={styles.count}><Badge>{found === of ? of : `${found} of ${of}`}</Badge></span>;
}

export function Switch({ checked, label, onChange, disabled, readOnly }: {
  checked: boolean; label: string; onChange?(): void;
  /** Can't be used right now. */
  disabled?: boolean;
  /** Shows the state, which is changed somewhere else. */
  readOnly?: boolean;
}) {
  return <button type="button" role="switch" className={styles.switch} aria-checked={checked} aria-label={label}
    disabled={disabled} aria-readonly={readOnly || undefined} onClick={readOnly ? undefined : onChange} />;
}

export function Card({ title, note, aside, children, ...props }: Omit<ComponentProps<"section">, "title"> & {
  title: ReactNode; note?: ReactNode; aside?: ReactNode;
}) {
  return <section {...props} className={cx(styles.card, props.className)}>
    <div className={styles.cardHead}>
      <div><h2>{title}</h2>{note && <p>{note}</p>}</div>
      {aside && <div>{aside}</div>}
    </div>
    {children}
  </section>;
}
