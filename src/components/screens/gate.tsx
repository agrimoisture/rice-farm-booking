"use client";

import { OauthNote, PrimaryButton, QuietButton, RiceMark, TextInput } from "@/components/bits";
import { useFarm } from "@/components/farm-context";
import { MISSING_CLIENT_MESSAGE } from "@/lib/drive";
import { useState } from "react";

export function GateScreen() {
  const farm = useFarm();
  const [clientId, setClientId] = useState(farm.google.clientId);
  const [error, setError] = useState("");

  return (
    <div className="min-h-dvh bg-[#1e4634] text-[#f7f3ea]">
      <div className="mx-auto grid min-h-dvh w-full max-w-lg content-between px-5 py-8">
        <div>
          <RiceMark className="size-14" />
          <p className="mt-6 text-sm tracking-widest text-[#e6c27a]">代耕預約</p>
          <h1 className="mt-2 text-4xl leading-tight font-medium">稻田農務</h1>
          <p className="mt-4 text-base leading-relaxed text-[#e7efe6]">
            插秧、機器水鴨、灑藥、收割。資料放在你自己的 Google 雲端硬碟，不經過我們的伺服器。
          </p>
        </div>
        <div className="grid gap-3">
          <section className="rounded-3xl bg-[#f7f3ea] p-4 text-[#1e4634]">
            <h2 className="text-lg font-medium">先看示範農班</h2>
            <p className="mt-1 text-sm leading-relaxed text-[#4d6156]">
              西螺稻作代耕班已排好今天的收割、後天的水鴨。不需要 Google 帳號。
            </p>
            <PrimaryButton className="mt-4 w-full" onClick={() => void farm.enterDemo()}>
              進入示範（不需登入）
            </PrimaryButton>
            <p className="mt-3 text-xs leading-relaxed text-[#4d6156]">切換身分 PIN：老闆 0000、操作員 1111、案主吳田尾 2222。</p>
          </section>
          <section className="rounded-3xl border border-white/15 p-4">
            <h2 className="text-lg font-medium">用自己的雲端硬碟</h2>
            <p className="mt-1 text-sm leading-relaxed text-[#e7efe6]">
              選填。沒有 OAuth 用戶端 ID 時，上面的示範一樣能用。只要求 drive.file，只碰這個 App 建立或你選擇的檔案。
            </p>
            <label className="mt-3 grid gap-1 text-sm">
              OAuth 用戶端 ID
              <TextInput
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
                placeholder="xxxx.apps.googleusercontent.com"
                className="bg-white text-[#1e4634]"
              />
            </label>
            {!clientId.trim() ? <p className="mt-2 text-xs leading-relaxed text-[#f0d7a0]">{MISSING_CLIENT_MESSAGE}</p> : null}
            {error ? <p className="mt-2 text-sm text-[#f0d7a0]">{error}</p> : null}
            <QuietButton
              className="mt-3 w-full border-white/20 bg-transparent text-[#f7f3ea] hover:bg-white/10"
              onClick={() => {
                void (async () => {
                  setError("");
                  try {
                    await farm.setGoogle({ clientId: clientId.trim(), apiKey: farm.google.apiKey });
                    await farm.connectDrive(false);
                  } catch (caught) {
                    setError(caught instanceof Error ? caught.message : "連結失敗");
                  }
                })();
              }}
            >
              用 Google 連結雲端硬碟
            </QuietButton>
            <div className="mt-3 text-[#d5e0d8]">
              <OauthNote />
            </div>
          </section>
          <p className="text-center text-xs text-[#d5e0d8]">補農務 e 把抓沒有的預約。不做請款，不做 LINE 推播。</p>
        </div>
      </div>
    </div>
  );
}
