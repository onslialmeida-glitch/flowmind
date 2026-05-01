import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useCallback } from "react";
import { format, startOfDay, endOfDay, isAfter } from "date-fns";
import { ptBR } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { pickNextAction, topRecommendations, nextFreeMinutes, callAI, type EnergyLevel, type Task } from "@/lib/decision-engine";
import { getMockTodayEvents } from "@/lib/mock-calendar";
import { toast } from "sonner";
import { ArrowRight, Plus, Zap, Calendar, LogOut, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/")({
  component: HomePage,
});

const energyOptions: { v: EnergyLevel; label: string }[] = [
  { v: "high", label: "Alta" },
  { v: "medium", label: "Média" },
  { v: "low", label: "Baixa" },
];

function HomePage() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [energy, setEnergy] = useState<EnergyLevel>("medium");
  const [loading, setLoading] = useState(true);
  const [planning, setPlanning] = useState(false);
  const events = useMemo(() => getMockTodayEvents(), []);
  const freeMinutes = useMemo(() => nextFreeMinutes(events), [events]);

  const load = useCallback(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      navigate({ to: "/login" });
      return;
    }

    const { data } = await supabase
      .from("tasks")
      .select("*")
      .neq("status", "done")
      .neq("status", "archived")
      .order("created_at", { ascending: false });
    setTasks(data ?? []);
    setLoading(false);
  }, [navigate]);

  useEffect(() => { load(); }, [load]);

  const nextAction = useMemo(() => pickNextAction(tasks, energy, freeMinutes), [tasks, energy, freeMinutes]);
  const recs = useMemo(() => topRecommendations(tasks, energy, freeMinutes, 3), [tasks, energy, freeMinutes]);

  const startNow = (task: Task) => {
    navigate({ to: "/focus/$taskId", params: { taskId: task.id } });
  };

  const whatNow = async () => {
    if (!nextAction) {
      toast.info("Sem tarefas pendentes. Capture algo primeiro.");
      return;
    }
    try {
      const data = await callAI("suggest", {
        tasks: tasks.map((t) => ({
          id: t.id, title: t.title, type: t.type, duration: t.duration_minutes,
          deadline: t.deadline, required_energy: t.required_energy,
        })),
        energy, freeMinutes,
      });
      const t = tasks.find((x) => x.id === data.taskId) ?? nextAction;
      toast(t.title, { description: data.reason });
      startNow(t);
    } catch {
      startNow(nextAction);
    }
  };

  const startMyDay = async () => {
    setPlanning(true);
    try {
      const today = startOfDay(new Date());
      // Limpa blocos de hoje
      await supabase.from("schedule_blocks").delete().gte("start_time", today.toISOString()).lte("start_time", endOfDay(today).toISOString());

      // Constrói janelas livres entre eventos
      const sorted = [...events].sort((a, b) => +new Date(a.start_time) - +new Date(b.start_time));
      let cursor = new Date(Math.max(Date.now(), today.setHours(8, 0, 0, 0)));
      const endOfWork = new Date(); endOfWork.setHours(18, 0, 0, 0);
      const queue = [...recs, ...tasks.filter(t => !recs.includes(t))].slice(0, 6);
      const blocks: any[] = [];
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user!.id;

      for (const ev of sorted) {
        const evStart = new Date(ev.start_time);
        while (queue.length && (evStart.getTime() - cursor.getTime()) / 60000 >= (queue[0].duration_minutes ?? 25)) {
          const t = queue.shift()!;
          const end = new Date(cursor.getTime() + (t.duration_minutes ?? 25) * 60000);
          blocks.push({ user_id: uid, task_id: t.id, label: t.title, start_time: cursor.toISOString(), end_time: end.toISOString() });
          cursor = new Date(end.getTime() + 5 * 60000);
        }
        if (isAfter(new Date(ev.end_time), cursor)) cursor = new Date(ev.end_time);
      }
      while (queue.length && cursor < endOfWork) {
        const t = queue.shift()!;
        const end = new Date(cursor.getTime() + (t.duration_minutes ?? 25) * 60000);
        if (end > endOfWork) break;
        blocks.push({ user_id: uid, task_id: t.id, label: t.title, start_time: cursor.toISOString(), end_time: end.toISOString() });
        cursor = new Date(end.getTime() + 5 * 60000);
      }

      if (blocks.length) await supabase.from("schedule_blocks").insert(blocks);
      toast.success("Plano do dia gerado");
      load();
    } catch (e: any) {
      toast.error("Não consegui planejar agora");
    } finally {
      setPlanning(false);
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/login" });
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">...</div>;
  }

  return (
    <main className="min-h-screen pb-32 bg-background">
      {/* Header */}
      <header className="px-6 pt-12 pb-6 flex items-baseline justify-between">
        <div>
          <p className="text-sm text-muted-foreground capitalize">
            {format(new Date(), "EEEE, d 'de' MMMM", { locale: ptBR })}
          </p>
          <h1 className="text-display text-3xl font-semibold mt-1">Hoje</h1>
        </div>
        <button onClick={logout} className="text-muted-foreground hover:text-foreground" aria-label="Sair">
          <LogOut className="w-4 h-4" />
        </button>
      </header>

      {/* Energy selector */}
      <section className="px-6 mb-6">
        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-1.5">
          <Zap className="w-3 h-3" /> Sua energia
        </p>
        <div className="flex gap-2">
          {energyOptions.map((o) => (
            <button
              key={o.v}
              onClick={() => setEnergy(o.v)}
              className={`flex-1 h-10 rounded-xl text-sm font-medium transition ${
                energy === o.v
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-secondary"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </section>

      {/* Próxima ação — DESTAQUE */}
      <section className="px-6 mb-8">
        {nextAction ? (
          <div className="rounded-3xl bg-gradient-focus text-primary-foreground p-6 shadow-deep">
            <p className="text-xs uppercase tracking-widest opacity-60 mb-3">Próxima ação</p>
            <h2 className="text-display text-2xl font-semibold leading-tight">{nextAction.title}</h2>
            <div className="mt-2 text-sm opacity-70 flex gap-3">
              <span>{nextAction.duration_minutes ?? 25} min</span>
              <span>·</span>
              <span className="capitalize">
                {nextAction.type === "deep" ? "foco profundo" : nextAction.type === "quick" ? "rápida" : "leve"}
              </span>
            </div>
            <Button
              variant="action"
              size="lg"
              className="w-full mt-6"
              onClick={() => startNow(nextAction)}
            >
              Começar agora <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        ) : (
          <div className="rounded-3xl border-2 border-dashed border-border p-8 text-center">
            <p className="text-muted-foreground text-sm">Nada pendente.</p>
            <Link to="/capture" className="mt-3 inline-flex items-center gap-1.5 text-foreground font-medium">
              <Plus className="w-4 h-4" /> Capturar tarefa
            </Link>
          </div>
        )}
      </section>

      {/* Recomendadas */}
      {recs.length > 1 && (
        <section className="px-6 mb-8">
          <p className="text-xs uppercase tracking-widest text-muted-foreground mb-3">Também sugeridas</p>
          <div className="space-y-2">
            {recs.slice(1).map((t) => (
              <button
                key={t.id}
                onClick={() => startNow(t)}
                className="w-full text-left bg-surface rounded-2xl p-4 shadow-soft flex items-center justify-between hover:shadow-deep transition"
              >
                <div className="min-w-0">
                  <p className="font-medium truncate">{t.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t.duration_minutes ?? 25} min · {t.type}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0 ml-3" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Agenda */}
      <section className="px-6 mb-8">
        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-1.5">
          <Calendar className="w-3 h-3" /> Agenda
        </p>
        <div className="space-y-1.5">
          {events.map((e) => (
            <div key={e.id} className="flex items-center gap-3 py-2">
              <div className="text-xs tabular-nums text-muted-foreground w-12">
                {format(new Date(e.start_time), "HH:mm")}
              </div>
              <div className="w-1 h-6 rounded-full bg-accent/60" />
              <div className="text-sm">{e.title}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Ações principais */}
      <section className="px-6 space-y-2">
        <Button onClick={startMyDay} disabled={planning} variant="outline" size="lg" className="w-full justify-between">
          {planning ? "Planejando..." : "Começar meu dia"}
          <CheckCircle2 className="w-4 h-4" />
        </Button>
        <Button onClick={whatNow} variant="soft" size="lg" className="w-full justify-between">
          O que faço agora
          <Zap className="w-4 h-4" />
        </Button>
      </section>

      {/* FAB capturar */}
      <Link
        to="/capture"
        className="fixed bottom-6 right-6 w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-deep flex items-center justify-center active:scale-95 transition"
        aria-label="Capturar tarefa"
      >
        <Plus className="w-6 h-6" />
      </Link>
    </main>
  );
}
