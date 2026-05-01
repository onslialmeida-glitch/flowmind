/**
 * Mock do Google Calendar.
 * Gera 2-3 eventos para o dia atual, salvos in-memory por sessão.
 */
import { startOfDay, addHours, setHours, setMinutes } from "date-fns";

export type MockEvent = {
  id: string;
  title: string;
  start_time: string;
  end_time: string;
};

export function getMockTodayEvents(): MockEvent[] {
  const today = startOfDay(new Date());
  return [
    {
      id: "m1",
      title: "Daily Standup",
      start_time: setMinutes(setHours(today, 9), 30).toISOString(),
      end_time: setHours(today, 10).toISOString(),
    },
    {
      id: "m2",
      title: "1:1 com Líder",
      start_time: setHours(today, 14).toISOString(),
      end_time: setMinutes(setHours(today, 14), 30).toISOString(),
    },
    {
      id: "m3",
      title: "Workshop Produto",
      start_time: setHours(today, 16).toISOString(),
      end_time: addHours(setHours(today, 16), 1).toISOString(),
    },
  ];
}
