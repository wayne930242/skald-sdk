"use client";

import { ImageOff } from "lucide-react";
import { useState } from "react";
import { cn } from "@skald/sheet-sdk/lib/utils";

export function CardImage({ src, className, alt = "" }: { src: string; className: string; alt?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === src) return <span className={cn(className, "grid place-items-center bg-muted text-muted-foreground")}>
    <ImageOff aria-hidden="true" className="size-5" />
  </span>;
  // eslint-disable-next-line @next/next/no-img-element -- the host supplies the asset URL
  return <img src={src} alt={alt} loading="lazy" className={className} onError={() => setFailed(src)} />;
}
