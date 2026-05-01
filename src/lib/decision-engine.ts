import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type Task = Database["public"]["Tables"]["tasks"]["Row"];
export type EnergyLevel = "high" | "medium" | "low";

/**
 * Decision engine: pontua tarefas e escolhe a melhor agora.
 * Critérios: prazo (urgência), duração vs tempo livre, casamento de energia, tipo.
 */
export function scoreTask(task: Task, opts: { energy: EnergyLevel; freeMinutes: number }) {
  let score = 0;
  // Urgência por deadline
  if (task.deadline) {
    const hoursLeft = (new Date(task.deadline).getTime() - Date.now()) / 36e5;
    if (hoursLeft < 0) score += 100; // atrasada
    else if (hoursLeft < 4) score += 60;
    else if (hoursLeft < 24) score += 35;
    else if (hoursLeft < 72) score += 15;
  }
  // Casa duração com janela disponível
  const dur = task.duration_minutes ?? 25;
  if (dur <= opts.freeMinutes) score += 20;
  else score -= 10;

  // Casa energia
  const energyMap: Record<string, number> = { high: 3, medium: 2, low: 1 };
  const need = energyMap[task.required_energy ?? "medium"];
  const have = energyMap[opts.energy];
  if (have >= need) score += 15;
  else score -= 20;

  // Tipo
  if (task.type === "quick" && opts.freeMinutes < 20) score += 10;
  if (task.type === "deep" && opts.freeMinutes >= 45 && opts.energy === "high") score += 25;

  return score;
}

export function pickNextAction(tasks: Task[], energy: EnergyLevel, freeMinutes: number) {
  const candidates = tasks.filter((t) => t.status === "pending" || t.status === "in_progress");
  if (candidates.length === 0) return null;
  const scored = candidates
    .map((t) => ({ task: t, score: scoreTask(t, { energy, freeMinutes }) }))
    .sort((a, b) => b.score - a.score);
  return scored[0].task;
}

export function topRecommendations(tasks: Task[], energy: EnergyLevel, freeMinutes: number, n = 3) {
  const candidates = tasks.filter((t) => t.status === "pending" || t.status === "in_progress");
  return candidates
    .map((t) => ({ task: t, score: scoreTask(t, { energy, freeMinutes }) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((s) => s.task);
}

/** Calcula o próximo "tempo livre" em minutos baseado nos eventos do calendário. */
export function nextFreeMinutes(
  events: Array<{ start_time: string; end_time: string }>,
  now: Date = new Date(),
) {
  const upcoming = events
    .filter((e) => new Date(e.end_time) > now)
    .sort((a, b) => +new Date(a.start_time) - +new Date(b.start_time));
  // Próximo evento que começa depois de "now"
  const next = upcoming.find((e) => new Date(e.start_time) > now);
  if (!next) return 120; // padrão: 2h livres
  const diff = (new Date(next.start_time).getTime() - now.getTime()) / 60000;
  return Math.max(5, Math.floor(diff));
}

export async function callAI(action: "breakdown" | "suggest", payload: any) {
  const { data, error } = await supabase.functions.invoke("flowmind-ai", {
    body: { action, payload },
  });
  if (error) throw error;
  return data;
}
