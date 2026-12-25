"use client";

import * as React from "react";
import { Select, SelectItem, SelectTrigger } from "./select";
import { cn } from "@skald/sheet-sdk/lib/utils";

// Prefix real values too, so a player-authored option can never collide with the empty item.
const encode = (value: string | number) => `:${value}`;

type FieldProps = Omit<
  React.ComponentProps<typeof Select>,
  "value" | "defaultValue"
> & {
  value?: string | number;
  defaultValue?: string | number;
};

/** A Select for fields that allow an explicit empty choice and may post native form data. */
export function FieldSelect({
  value,
  defaultValue = "",
  onValueChange,
  name,
  required,
  disabled,
  children,
  ...props
}: FieldProps) {
  const [local, setLocal] = React.useState(defaultValue);
  const current = String(value ?? local);
  return (
    <>
      {name && (
        <input type="hidden" name={name} form={props.form} disabled={disabled} value={current} />
      )}
      <Select
        {...props}
        required={required}
        disabled={disabled}
        value={required && !current ? "" : encode(current)}
        onValueChange={(encoded) => {
          const next = encoded.slice(1);
          if (value === undefined) setLocal(next);
          onValueChange?.(next);
        }}
      >
        {children}
      </Select>
      {required && (
        // The Radix item for the empty choice has a nonempty encoded value.
        // Validate the domain value, and return focus to the visible control.
        <input
          aria-hidden="true"
          className="sr-only"
          tabIndex={-1}
          required
          disabled={disabled}
          form={props.form}
          value={current}
          onChange={() => {}}
          onInvalid={(event) => {
            event.preventDefault();
            let trigger = event.currentTarget.previousElementSibling;
            if (trigger?.tagName === "SELECT") trigger = trigger.previousElementSibling;
            if (trigger instanceof HTMLElement) trigger.focus();
          }}
        />
      )}
    </>
  );
}

export function FieldSelectTrigger({
  className,
  ...props
}: React.ComponentProps<typeof SelectTrigger>) {
  return (
    <SelectTrigger
      {...props}
      className={cn(className, "flex max-sm:min-h-11")}
    />
  );
}

export function FieldSelectItem({
  value,
  ...props
}: Omit<React.ComponentProps<typeof SelectItem>, "value"> & {
  value: string | number;
}) {
  return (
    <SelectItem {...props} data-field-value={value} value={encode(value)} />
  );
}
