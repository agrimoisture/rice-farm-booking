"use client";

import { FarmProvider, useFarm } from "@/components/farm-context";
import { Shell } from "@/components/shell";
import { BookingFormScreen, BookingsScreen } from "@/components/screens/bookings";
import { ClientFormScreen, ClientsScreen, HistoryScreen, MachinesScreen, MoreScreen, SettingsScreen } from "@/components/screens/manage";
import { FieldFormScreen, FieldsScreen } from "@/components/screens/fields";
import { GateScreen } from "@/components/screens/gate";
import { RecordFormScreen, RecordsScreen } from "@/components/screens/records";
import { ScheduleScreen } from "@/components/screens/schedule";
import { TodayScreen } from "@/components/screens/today";

function Router() {
  const farm = useFarm();
  const screen = farm.screen;
  let body = <TodayScreen />;
  if (screen.name === "gate") body = <GateScreen />;
  else if (screen.name === "today") body = <TodayScreen />;
  else if (screen.name === "bookings") body = <BookingsScreen />;
  else if (screen.name === "booking") body = <BookingFormScreen id={screen.id} />;
  else if (screen.name === "fields") body = <FieldsScreen />;
  else if (screen.name === "field") body = <FieldFormScreen id={screen.id} />;
  else if (screen.name === "clients") body = <ClientsScreen />;
  else if (screen.name === "client") body = <ClientFormScreen id={screen.id} />;
  else if (screen.name === "records") body = <RecordsScreen />;
  else if (screen.name === "record") body = <RecordFormScreen id={screen.id} bookingId={screen.bookingId} />;
  else if (screen.name === "schedule") body = <ScheduleScreen />;
  else if (screen.name === "machines") body = <MachinesScreen />;
  else if (screen.name === "history") body = <HistoryScreen />;
  else if (screen.name === "settings") body = <SettingsScreen />;
  else if (screen.name === "more") body = <MoreScreen />;
  return <Shell>{body}</Shell>;
}

export function App() {
  return (
    <FarmProvider>
      <Router />
    </FarmProvider>
  );
}
