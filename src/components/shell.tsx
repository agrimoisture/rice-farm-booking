"use client";

import { QuietButton, PrimaryButton, RiceMark } from "@/components/bits";
import { useFarm } from "@/components/farm-context";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ROLE_LABEL } from "@/lib/operations";
import type { Screen } from "@/lib/types";
import { cn } from "cn";
import { CalendarDays, ChevronLeft, ClipboardCheck, Menu, Sprout, SunMedium } from "lucide-react";
import { useState } from "react";
import { TextInput } from "@/components/bits";

const ROOTS = new Set<Screen["name"]>(["today", "bookings", "fields", "records", "more", "settings", "gate"]);

function titleOf(screen: Screen): string {
  switch (screen.name) {
    case "gate":
      return "稻田農務";
    case "today":
      return "今日";
    case "bookings":
      return "預約";
    case "booking":
      return screen.id ? "編輯預約" : "新增預約";
    case "fields":
      return "田區";
    case "field":
      return screen.id ? "田區資料" : "新增田區";
    case "clients":
      return "案主";
    case "client":
      return screen.id ? "案主資料" : "新增案主";
    case "records":
      return "完工紀錄";
    case "record":
      return screen.id ? "編輯紀錄" : "完工回報";
    case "schedule":
      return "行程總表";
    case "machines":
      return "機具產能";
    case "history":
      return "修改紀錄";
    case "settings":
      return "設定";
    case "more":
      return "更多";
    default:
      return "稻田農務";
  }
}

export function Shell({ children }: { children: React.ReactNode }) {
  const farm = useFarm();
  const [pinOpen, setPinOpen] = useState(false);
  const [accountId, setAccountId] = useState("");
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const role = farm.account?.role;
  const items: { name: Screen["name"]; label: string; icon: typeof SunMedium }[] =
    role === "client"
      ? [
          { name: "today", label: "今日", icon: SunMedium },
          { name: "bookings", label: "預約", icon: CalendarDays },
          { name: "fields", label: "田區", icon: Sprout },
          { name: "records", label: "紀錄", icon: ClipboardCheck },
          { name: "settings", label: "關於", icon: Menu },
        ]
      : [
          { name: "today", label: "今日", icon: SunMedium },
          { name: "bookings", label: "預約", icon: CalendarDays },
          { name: "fields", label: "田區", icon: Sprout },
          { name: "records", label: "紀錄", icon: ClipboardCheck },
          { name: "more", label: "更多", icon: Menu },
        ];

  if (!farm.ready) {
    return (
      <div className="grid min-h-dvh place-items-center bg-[#d7e4d8]">
        <div className="grid justify-items-center gap-3 text-[#1e4634]">
          <RiceMark className="size-16" />
          <p className="text-lg font-medium">稻田農務</p>
        </div>
      </div>
    );
  }

  if (farm.screen.name === "gate") return children;

  const showBack = farm.canGoBack && !ROOTS.has(farm.screen.name);

  return (
    <div className="min-h-dvh bg-[#d7e4d8] md:p-6">
      <div className="mx-auto flex min-h-dvh w-full max-w-5xl bg-background md:min-h-[calc(100dvh-3rem)] md:overflow-hidden md:rounded-[28px] md:shadow-2xl">
        <aside className="sticky top-6 hidden h-[calc(100dvh-3rem)] w-56 shrink-0 flex-col border-r bg-[#f7f3ea] p-4 md:flex">
          <div className="mb-6 flex items-center gap-2">
            <RiceMark />
            <div>
              <p className="text-sm font-medium">稻田農務</p>
              <p className="text-xs text-muted-foreground">{farm.data?.farmName}</p>
            </div>
          </div>
          <nav className="grid gap-1">
            {items.map((item) => {
              const Icon = item.icon;
              const active = farm.screen.name === item.name;
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => farm.go({ name: item.name })}
                  className={cn(
                    "flex h-11 items-center gap-2 rounded-xl px-3 text-left text-sm",
                    active ? "bg-primary text-primary-foreground" : "hover:bg-white",
                  )}
                >
                  <Icon className="size-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </aside>
        <div className="relative min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur">
            {showBack ? (
              <Button type="button" variant="ghost" size="icon" onClick={farm.back} aria-label="返回">
                <ChevronLeft />
              </Button>
            ) : (
              <RiceMark className="size-8 md:hidden" />
            )}
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-base font-medium">{titleOf(farm.screen)}</h1>
              <p className="truncate text-xs text-muted-foreground">
                {farm.session?.mode === "demo" ? "示範模式" : "雲端硬碟"}
                {farm.data ? `・${farm.data.farmName}` : ""}
              </p>
            </div>
            {farm.account ? (
              <button
                type="button"
                onClick={() => {
                  setAccountId(farm.account?.id ?? "");
                  setPin("");
                  setPinError("");
                  setPinOpen(true);
                }}
                className="rounded-full bg-secondary px-3 py-1 text-xs font-medium"
              >
                {ROLE_LABEL[farm.account.role]} {farm.account.name}
              </button>
            ) : null}
          </header>
          {(farm.offline || farm.pendingCount > 0 || farm.session?.dirty) && (
            <div className="flex items-center justify-between gap-3 bg-[#f8efe8] px-4 py-2 text-sm text-[#7a341f]">
              <p>
                {farm.offline
                  ? "目前沒有網路。完工回報會先留在這台裝置。"
                  : farm.pendingCount > 0
                    ? `${farm.pendingCount} 筆完工回報待同步。`
                    : "有變更還沒寫入雲端硬碟。"}
              </p>
              {!farm.offline ? (
                <button type="button" className="shrink-0 font-medium underline" onClick={() => void farm.syncNow()}>
                  同步
                </button>
              ) : null}
            </div>
          )}
          {farm.busy ? <p className="bg-primary px-4 py-2 text-sm text-primary-foreground">{farm.busy}</p> : null}
          <div className="px-4 pt-4 pb-28 md:pb-10">{children}</div>
          <nav className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 backdrop-blur md:hidden">
            <ul className="mx-auto grid max-w-lg grid-cols-5">
              {items.map((item) => {
                const Icon = item.icon;
                const active = farm.screen.name === item.name;
                return (
                  <li key={item.name}>
                    <button
                      type="button"
                      onClick={() => farm.go({ name: item.name })}
                      className={cn(
                        "flex h-16 w-full flex-col items-center justify-center gap-1 text-xs",
                        active ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      <Icon className="size-5" />
                      {item.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
          {farm.toast ? (
            <div className="fixed right-4 bottom-20 left-4 z-30 mx-auto max-w-lg rounded-2xl bg-[#1e4634] px-4 py-3 text-sm text-[#f7f3ea] shadow-lg md:bottom-8">
              {farm.toast}
            </div>
          ) : null}
        </div>
      </div>
      <Dialog open={pinOpen} onOpenChange={setPinOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>切換身分</DialogTitle>
            <DialogDescription>
              {farm.session?.mode === "demo"
                ? "示範 PIN：老闆 0000、操作員 1111、案主吳田尾 2222。"
                : "輸入這位人員的 4 碼 PIN。雲端硬碟的讀寫權限仍以 Google 共用為準。"}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <select
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
              className="h-11 rounded-lg border bg-card px-3 text-base"
            >
              {farm.data?.accounts.map((item) => (
                <option key={item.id} value={item.id}>
                  {ROLE_LABEL[item.role]}・{item.name}
                </option>
              ))}
            </select>
            <TextInput inputMode="numeric" maxLength={4} value={pin} onChange={(event) => setPin(event.target.value)} placeholder="PIN" />
            {pinError ? <p className="text-sm text-destructive">{pinError}</p> : null}
            <div className="grid grid-cols-2 gap-2">
              <QuietButton onClick={() => setPinOpen(false)}>取消</QuietButton>
              <PrimaryButton
                onClick={() => {
                  const error = farm.switchAccount(accountId, pin);
                  if (error) setPinError(error);
                  else setPinOpen(false);
                }}
              >
                切換
              </PrimaryButton>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
