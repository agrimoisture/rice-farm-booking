"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useFarm } from "@/components/farm-context";
import { cn } from "cn";
import { OP_CHIP, OPERATIONS, OPERATION_ORDER, STATUS_LABEL } from "@/lib/operations";
import type { BookingStatus, OperationType, PhotoRef } from "@/lib/types";
import type { Notice } from "@/lib/scheduling";
import type { ComponentProps } from "react";

export function FieldBlock({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      {children}
      {hint ? <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function TextInput(props: ComponentProps<typeof Input>) {
  return <Input {...props} className={cn("h-11 bg-card px-3 text-base", props.className)} />;
}

export function AreaInput(props: ComponentProps<"textarea">) {
  return (
    <textarea
      {...props}
      className={cn(
        "min-h-24 w-full rounded-lg border border-input bg-card px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        props.className,
      )}
    />
  );
}

export function SelectInput(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        props.className,
      )}
    />
  );
}

export function PrimaryButton({ className, ...props }: ComponentProps<typeof Button>) {
  return <Button type="button" className={cn("h-11 px-4 text-base", className)} {...props} />;
}

export function QuietButton({ className, ...props }: ComponentProps<typeof Button>) {
  return <Button type="button" variant="outline" className={cn("h-11 bg-card px-4 text-base", className)} {...props} />;
}

export function OpBadge({ operation }: { operation: OperationType }) {
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium", OP_CHIP[operation])}>
      {OPERATIONS[operation].short}
    </span>
  );
}

export function StatusBadge({ status }: { status: BookingStatus }) {
  const tone =
    status === "locked"
      ? "bg-stone-800 text-white"
      : status === "done"
        ? "bg-emerald-100 text-emerald-950"
        : status === "cancelled"
          ? "bg-muted text-muted-foreground line-through"
          : status === "confirmed"
            ? "bg-primary text-primary-foreground"
            : "bg-secondary text-secondary-foreground";
  return <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium", tone)}>{STATUS_LABEL[status]}</span>;
}

export function NoticeList({ notices }: { notices: Notice[] }) {
  if (!notices.length) return null;
  return (
    <ul className="grid gap-2">
      {notices.map((notice) => (
        <li
          key={`${notice.kind}-${notice.message}`}
          className={cn(
            "rounded-xl px-3 py-2 text-sm leading-relaxed",
            notice.level === "warn" ? "bg-[#f8efe8] text-[#7a341f] ring-1 ring-[#e7c3b2]" : "bg-secondary text-secondary-foreground",
          )}
        >
          {notice.message}
        </li>
      ))}
    </ul>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-border px-4 py-8 text-center">
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
}

export function SequenceStrip({ current }: { current?: OperationType }) {
  return (
    <ol className="flex flex-wrap items-center gap-1 text-xs">
      {OPERATION_ORDER.map((operation, index) => (
        <li key={operation} className="flex items-center gap-1">
          <span className={cn("rounded-full px-2 py-0.5", operation === current ? OP_CHIP[operation] : "bg-muted text-muted-foreground")}>
            {OPERATIONS[operation].short}
          </span>
          {index < OPERATION_ORDER.length - 1 ? <span className="text-muted-foreground">→</span> : null}
        </li>
      ))}
    </ol>
  );
}

export function RiceMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-10", className)} aria-hidden>
      <rect width="64" height="64" rx="16" fill="#1e4634" />
      <path d="M32 50V16" stroke="#f4e4bf" strokeWidth="3" strokeLinecap="round" />
      <path d="M32 28c8-2 12-9 14-16-8 2-12 8-14 16z" fill="#e6c27a" />
      <path d="M32 36c-8-1-13-8-15-16 8 1 13 8 15 16z" fill="#f0d7a0" />
      <path d="M32 42c6-1 9-6 11-12-6 1-9 6-11 12z" fill="#d7a85a" />
    </svg>
  );
}

export function PhotoGrid({ photos, onRemove }: { photos: PhotoRef[]; onRemove?: (id: string) => void }) {
  const farm = useFarm();
  if (!photos.length) return <p className="text-sm text-muted-foreground">還沒有照片</p>;
  return (
    <ul className="grid grid-cols-3 gap-2">
      {photos.map((photo) => {
        const url = farm.photoUrl(photo.id);
        return (
          <li key={photo.id} className="relative aspect-square overflow-hidden rounded-xl bg-muted">
            {url ? (
              // Blob URLs from this device cannot go through next/image.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={photo.name} className="size-full object-cover" />
            ) : (
              <span className="block p-2 text-xs leading-relaxed text-muted-foreground">照片在另一台裝置，連線後才會下載</span>
            )}
            {onRemove ? (
              <button type="button" onClick={() => onRemove(photo.id)} className="absolute top-1 right-1 rounded-full bg-black/65 px-2 py-0.5 text-xs text-white">
                移除
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function OauthNote() {
  return (
    <p className="text-xs leading-relaxed text-muted-foreground">
      同意畫面若是「測試中」，只有測試使用者能登入。要讓任何 Google 帳號使用，請把同意畫面發布為正式版。drive.file 是非敏感範圍，不需要受限範圍的資安評估；若要在同意畫面顯示應用程式名稱與標誌，需另外做品牌驗證（首頁、隱私權政策、已驗證網域）。本程式不代送審。
    </p>
  );
}

export function referenceNote() {
  return "地號查詢面積僅供參考，實際作業請以現場為準。本程式沒有連線地政資料。";
}
