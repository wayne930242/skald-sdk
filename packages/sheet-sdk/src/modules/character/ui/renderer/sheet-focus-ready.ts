"use client";

import { createContext } from "react";

/** A mounted sheet can accept a focus request unless its host is hidden or still showing an inert preview. */
export const SheetFocusReady = createContext(true);
