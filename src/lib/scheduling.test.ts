import assert from "node:assert/strict";
import test from "node:test";
import { formatHa, toHa } from "./area";
import { addDays, diffDays, formatDateTime, taipeiLocalToIso } from "./dates";
import { mergeFarm, parseFarmData, safeHttpUrl } from "./merge";
import { saveBooking, setBookingStatus } from "./mutate";
import { buildSeed } from "./seed";
import { noticesForBooking, noticesForRole, suggestForField } from "./scheduling";
import type { Actor, FarmData } from "./types";

const owner: Actor = { name: "劉代耕", role: "owner" };
const operator: Actor = { name: "阿財", role: "operator" };
const today = "2026-11-26";

test("分換算成公頃", () => {
  assert.equal(toHa(8, "fen"), 0.8);
  assert.equal(formatHa(1.25), "1.25 公頃（12.5 分）");
  assert.equal(diffDays("2026-11-20", "2026-11-26"), 6);
  assert.equal(addDays("2026-11-26", 11), "2026-12-07");
});

test("示範行程會抓到產能、搶機和安全採收期", () => {
  const data = buildSeed(today);
  const lin = data.bookings.find((booking) => booking.id === "bk-lin-harvest");
  assert.ok(lin);
  const linNotices = noticesForBooking(data, lin);
  assert.ok(linNotices.some((notice) => notice.kind === "phi" && notice.level === "warn"));
  assert.ok(linNotices.some((notice) => notice.kind === "over-capacity" && notice.message.includes("2.45")));
  assert.ok(linNotices.some((notice) => notice.kind === "machine-conflict"));
  assert.equal(linNotices.some((notice) => notice.message.includes("9 公頃")), false);

  const south = data.bookings.find((booking) => booking.id === "bk-chen-s-weeder");
  assert.ok(south);
  const southNotices = noticesForBooking(data, south);
  assert.ok(southNotices.some((notice) => notice.kind === "sequence" && notice.level === "warn"));
  assert.equal(southNotices.some((notice) => notice.kind === "machine-conflict"), false);

  const north = data.bookings.find((booking) => booking.id === "bk-chen-n-weeder");
  assert.ok(north);
  assert.equal(noticesForBooking(data, north).some((notice) => notice.level === "warn"), false);
});

test("每塊田會建議下一輪作業", () => {
  const data = buildSeed(today);
  assert.equal(suggestForField(data, "fld-wu", today).operation, "transplant");
  assert.equal(suggestForField(data, "fld-wu", today).tone, "booked");
  assert.equal(suggestForField(data, "fld-chen-n", today).operation, "weeder");
  assert.equal(suggestForField(data, "fld-chen-n", today).tone, "booked");
  assert.equal(suggestForField(data, "fld-chen-s", today).tone, "wait");
  assert.equal(suggestForField(data, "fld-lin", today).operation, "harvest");
  assert.equal(suggestForField(data, "fld-lin", today).tone, "wait");
});

test("鎖定後不能改日期，操作員不能鎖定", () => {
  const data = buildSeed(today);
  const locked = setBookingStatus(data, "bk-wu-transplant", "locked", owner);
  assert.equal(locked.bookings.find((booking) => booking.id === "bk-wu-transplant")?.status, "locked");
  const booking = locked.bookings.find((item) => item.id === "bk-wu-transplant");
  assert.ok(booking);
  assert.throws(
    () =>
      saveBooking(
        locked,
        { ...booking, plannedDate: addDays(today, 3) },
        owner,
      ),
    /解除鎖定/,
  );
  assert.throws(() => setBookingStatus(data, "bk-wu-transplant", "locked", operator), /沒有權限/);
  const unlocked = setBookingStatus(locked, "bk-wu-transplant", "confirmed", owner);
  assert.equal(unlocked.bookings.find((item) => item.id === "bk-wu-transplant")?.status, "confirmed");
  assert.ok(unlocked.history.some((entry) => entry.action === "unlock"));
});

test("合併時較新的刪除紀錄會拿掉舊資料", () => {
  const base = buildSeed(today);
  const remote: FarmData = {
    ...base,
    clients: base.clients.filter((client) => client.id !== "cli-wu"),
    tombstones: [{ id: "cli-wu", entityType: "client", at: "2026-11-27T00:00:00.000Z" }],
    updatedAt: "2026-11-27T00:00:00.000Z",
  };
  const merged = mergeFarm(base, remote);
  assert.equal(merged.clients.some((client) => client.id === "cli-wu"), false);

  const revived = mergeFarm(
    {
      ...base,
      clients: base.clients.map((client) =>
        client.id === "cli-wu" ? { ...client, updatedAt: "2026-11-28T00:00:00.000Z" } : client,
      ),
    },
    remote,
  );
  assert.equal(revived.clients.some((client) => client.id === "cli-wu"), true);
});

test("完工時間依台灣時間換算，案主看不到別人的產能", () => {
  assert.equal(taipeiLocalToIso("2026-11-26T18:10"), "2026-11-26T10:10:00.000Z");
  assert.match(formatDateTime("2026-11-26T10:10:00.000Z"), /18:10/);
  const data = buildSeed(today);
  const lin = data.bookings.find((booking) => booking.id === "bk-lin-harvest");
  assert.ok(lin);
  const notices = noticesForBooking(data, lin);
  assert.equal(noticesForRole(notices, "client").some((notice) => notice.kind === "over-capacity"), false);
  assert.ok(noticesForRole(notices, "client").some((notice) => notice.kind === "phi"));
  assert.ok(noticesForRole(notices, "owner").some((notice) => notice.kind === "over-capacity"));
});

test("只接受 http 連結，並拒絕不明版本", () => {
  assert.equal(safeHttpUrl("javascript:alert(1)"), null);
  assert.equal(safeHttpUrl("https://maps.google.com/?q=23.8,120.4"), "https://maps.google.com/?q=23.8,120.4");
  assert.throws(() => parseFarmData({ version: 2 }), /版本/);
});
