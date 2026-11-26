"use client";

import { AreaInput, EmptyState, FieldBlock, PhotoGrid, PrimaryButton, QuietButton, SelectInput, TextInput, referenceNote } from "@/components/bits";
import { Checkbox } from "@/components/ui/checkbox";
import { useFarm } from "@/components/farm-context";
import { formatArea, formatHa, round2, toHa } from "@/lib/area";
import { CONDITION_FIELDS } from "@/lib/operations";
import { can } from "@/lib/permissions";
import { safeHttpUrl } from "@/lib/merge";
import type { AreaUnit, FieldConditions, PhotoRef } from "@/lib/types";
import { clientName, fieldLabel, visibleClients, visibleFields } from "@/lib/view";
import { suggestForField } from "@/lib/scheduling";
import { taipeiToday } from "@/lib/dates";
import { useState } from "react";

const emptyConditions = (): FieldConditions => ({
  waterDepth: false,
  leveled: false,
  bund: false,
  roadNear: false,
  appleSnail: false,
});

export function FieldsScreen() {
  const farm = useFarm();
  const [query, setQuery] = useState("");
  if (!farm.data || !farm.account) return null;
  const fields = visibleFields(farm.data, farm.account).filter((field) => {
    const text = `${clientName(farm.data!, field.clientId)} ${field.nickname} ${field.section} ${field.lotNumber}`.toLowerCase();
    return text.includes(query.trim().toLowerCase());
  });
  return (
    <div className="grid gap-3">
      <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜尋案主、地段、地號" />
      {can(farm.account.role, "editField") ? (
        <PrimaryButton onClick={() => farm.push({ name: "field" })}>新增田區</PrimaryButton>
      ) : null}
      {fields.length === 0 ? (
        <EmptyState title="沒有符合的田" body="先建立案主，再把地段、地號和作業面積記下來。" />
      ) : (
        fields.map((field) => {
          const suggestion = suggestForField(farm.data!, field.id, taipeiToday());
          const far = !field.conditions.roadNear;
          return (
            <button
              key={field.id}
              type="button"
              onClick={() => farm.push({ name: "field", id: field.id })}
              className="rounded-2xl bg-card p-3 text-left ring-1 ring-foreground/10"
            >
              <p className="text-xs text-muted-foreground">{clientName(farm.data!, field.clientId)}</p>
              <p className="font-medium">{fieldLabel(farm.data!, field.id)}</p>
              <p className="text-sm text-muted-foreground">作業 {formatArea(field.workArea, field.workUnit)}</p>
              <p className="mt-1 text-sm">{suggestion.title}</p>
              <div className="mt-2 flex flex-wrap gap-1 text-xs">
                {CONDITION_FIELDS.filter((item) => field.conditions[item.key]).map((item) => (
                  <span key={item.key} className="rounded-full bg-secondary px-2 py-0.5">
                    {item.label}
                  </span>
                ))}
                {far ? <span className="rounded-full bg-[#f8efe8] px-2 py-0.5 text-[#7a341f]">道路較遠</span> : null}
              </div>
            </button>
          );
        })
      )}
    </div>
  );
}

export function FieldFormScreen({ id }: { id?: string }) {
  const farm = useFarm();
  const data = farm.data;
  const account = farm.account;
  const existing = data?.fields.find((field) => field.id === id);
  const clients = data && account ? visibleClients(data, account) : [];
  const [clientId, setClientId] = useState(existing?.clientId ?? clients[0]?.id ?? "");
  const [nickname, setNickname] = useState(existing?.nickname ?? "");
  const [section, setSection] = useState(existing?.section ?? "");
  const [lotNumber, setLotNumber] = useState(existing?.lotNumber ?? "");
  const [reference, setReference] = useState(existing?.referenceArea ? String(existing.referenceArea) : "");
  const [referenceUnit, setReferenceUnit] = useState<AreaUnit>(existing?.referenceUnit ?? "fen");
  const [work, setWork] = useState(existing ? String(existing.workArea) : "");
  const [workUnit, setWorkUnit] = useState<AreaUnit>(existing?.workUnit ?? "ha");
  const [mapsUrl, setMapsUrl] = useState(existing?.mapsUrl ?? "");
  const [conditions, setConditions] = useState<FieldConditions>(existing?.conditions ?? emptyConditions());
  const [conditionNote, setConditionNote] = useState(existing?.conditionNote ?? "");
  const [photos, setPhotos] = useState<PhotoRef[]>(existing?.photos ?? []);
  const [error, setError] = useState("");
  if (!data || !account) return null;
  const readOnly = !can(account.role, "editField");
  const mapLink = safeHttpUrl(mapsUrl);

  async function save() {
    setError("");
    if (mapsUrl.trim() && !safeHttpUrl(mapsUrl)) {
      setError("地圖連結請貼 http 或 https 網址");
      return;
    }
    try {
      await farm.saveField({
        id: existing?.id,
        clientId,
        nickname,
        section,
        lotNumber,
        referenceArea: reference.trim() ? Number(reference) : null,
        referenceUnit,
        workArea: Number(work),
        workUnit,
        mapsUrl: mapsUrl.trim(),
        photos,
        conditions,
        conditionNote,
      });
      farm.notify("已儲存田區");
      farm.back();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "儲存失敗");
    }
  }

  return (
    <div className="grid gap-4">
      <p className="rounded-xl bg-[#f8efe8] px-3 py-2 text-sm leading-relaxed text-[#7a341f]">{referenceNote()}</p>
      <FieldBlock label="案主">
        <SelectInput disabled={readOnly} value={clientId} onChange={(event) => setClientId(event.target.value)}>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}
            </option>
          ))}
        </SelectInput>
      </FieldBlock>
      <FieldBlock label="田區暱稱" hint="可留白。例如北片、大坵。">
        <TextInput disabled={readOnly} value={nickname} onChange={(event) => setNickname(event.target.value)} />
      </FieldBlock>
      <div className="grid grid-cols-2 gap-2">
        <FieldBlock label="地段">
          <TextInput disabled={readOnly} value={section} onChange={(event) => setSection(event.target.value)} />
        </FieldBlock>
        <FieldBlock label="地號">
          <TextInput disabled={readOnly} value={lotNumber} onChange={(event) => setLotNumber(event.target.value)} />
        </FieldBlock>
      </div>
      <div className="grid grid-cols-[1fr_6rem] gap-2">
        <FieldBlock label="地號參考面積" hint="沒有就留白">
          <TextInput disabled={readOnly} inputMode="decimal" value={reference} onChange={(event) => setReference(event.target.value)} />
        </FieldBlock>
        <FieldBlock label="單位">
          <SelectInput disabled={readOnly} value={referenceUnit} onChange={(event) => setReferenceUnit(event.target.value as AreaUnit)}>
            <option value="fen">分</option>
            <option value="ha">公頃</option>
          </SelectInput>
        </FieldBlock>
      </div>
      <div className="grid grid-cols-[1fr_6rem] gap-2">
        <FieldBlock label="實際作業面積" hint={Number(work) > 0 ? formatHa(toHa(Number(work), workUnit)) : "現場丈量或代耕習慣的面積"}>
          <TextInput disabled={readOnly} inputMode="decimal" value={work} onChange={(event) => setWork(event.target.value)} />
        </FieldBlock>
        <FieldBlock label="單位">
          <SelectInput disabled={readOnly} value={workUnit} onChange={(event) => setWorkUnit(event.target.value as AreaUnit)}>
            <option value="ha">公頃</option>
            <option value="fen">分</option>
          </SelectInput>
        </FieldBlock>
      </div>
      <FieldBlock label="Google 地圖連結" hint="選填。只會開外部連結，這裡不顯示地圖。">
        <TextInput disabled={readOnly} value={mapsUrl} onChange={(event) => setMapsUrl(event.target.value)} placeholder="https://maps.google.com/..." />
      </FieldBlock>
      {mapLink ? (
        <a className="text-sm font-medium text-primary underline" href={mapLink} target="_blank" rel="noreferrer">
          在 Google 地圖開啟
        </a>
      ) : null}
      <div className="grid gap-2">
        <p className="text-sm font-medium">田間條件</p>
        {CONDITION_FIELDS.map((item) => (
          <div
            key={item.key}
            role="checkbox"
            aria-checked={conditions[item.key]}
            tabIndex={0}
            onClick={() => {
              if (!readOnly) setConditions((prev) => ({ ...prev, [item.key]: !prev[item.key] }));
            }}
            onKeyDown={(event) => {
              if (readOnly || (event.key !== "Enter" && event.key !== " ")) return;
              event.preventDefault();
              setConditions((prev) => ({ ...prev, [item.key]: !prev[item.key] }));
            }}
            className="flex items-start gap-3 rounded-xl border bg-card p-3 text-left"
          >
            <Checkbox className="pointer-events-none mt-0.5 size-5" checked={conditions[item.key]} />
            <span>
              <span className="block text-sm font-medium">{item.label}</span>
              <span className="block text-xs leading-relaxed text-muted-foreground">{item.hint}</span>
            </span>
          </div>
        ))}
      </div>
      <FieldBlock label="條件備註">
        <AreaInput disabled={readOnly} value={conditionNote} onChange={(event) => setConditionNote(event.target.value)} />
      </FieldBlock>
      <div className="grid gap-2">
        <p className="text-sm font-medium">照片</p>
        <PhotoGrid photos={photos} onRemove={readOnly ? undefined : (photoId) => setPhotos((prev) => prev.filter((photo) => photo.id !== photoId))} />
        {!readOnly ? (
          <TextInput
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            className="h-auto py-2"
            onChange={(event) => {
              void farm.addPhotos(event.target.files).then((refs) => setPhotos((prev) => [...prev, ...refs]));
              event.target.value = "";
            }}
          />
        ) : null}
      </div>
      {existing ? (
        <p className="text-sm text-muted-foreground">
          參考 {existing.referenceArea ? formatArea(existing.referenceArea, existing.referenceUnit) : "未填"}・作業{" "}
          {Number(work) > 0 ? formatHa(toHa(Number(work), workUnit)) : "未填"}（{round2(toHa(Number(work) || 0, workUnit) * 10)} 分）
        </p>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {!readOnly ? <PrimaryButton onClick={() => void save()}>儲存田區</PrimaryButton> : null}
      {existing && can(account.role, "manageFarm") ? (
        <QuietButton
          className="text-destructive"
          onClick={() => {
            void farm.deleteField(existing.id).then(() => {
              farm.notify("已刪除田區");
              farm.back();
            }).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "無法刪除"));
          }}
        >
          刪除田區
        </QuietButton>
      ) : null}
    </div>
  );
}
