"use client";

import { useState, type ComponentProps } from "react";
import { CreditRatingSettingsModal } from "./credit-rating-settings-modal";
import { useCreditRatingLocked } from "./use-credit-rating-locked";

type Props = Omit<ComponentProps<typeof CreditRatingSettingsModal>, "readOnly">;

/** The dialog as a table copy shows it: read-only for a viewer the table's setup locks. */
function LockAwareModal(props: Props) {
  return <CreditRatingSettingsModal {...props} readOnly={useCreditRatingLocked()} />;
}

/**
 * The credit rating dialog, which reads the table's setup only once it is first opened, so a sheet
 * whose dialog stays closed costs no setup read.
 */
export function TableCreditRatingSettingsModal(props: Props) {
  const [opened, setOpened] = useState(props.open);
  if (props.open && !opened) setOpened(true);
  return opened ? <LockAwareModal {...props} /> : <CreditRatingSettingsModal {...props} />;
}
