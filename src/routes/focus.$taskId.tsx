import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Pause, Play, X, Check } from "lucide-react";

export const Route = createFileRoute("/focus/$taskId")({
  component: FocusPage,
});

const TOTAL = 25 * 60;

function FocusPage() {
  const { taskId } = Route.useParams();
  const navigate = useNavigate();
  const [task, setTask] = useState<any>(null);
  const [steps, setSteps] = useState<any[]>([]);
  const [seconds, setSeconds] = useState(TOTAL);
  const [running, setRunning] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const ref = useRef<number | null>(null);

  useEffect(() => {
    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        setRunning(false);
        navigate({ to: "/login" });
        return;
      }

      const { data: t } = await supabase.from("tasks").select("*").eq("id", taskId).single();
      setTask(t);
      const { data: s } = await supabase.from("task_steps").select("*").eq("task_id", taskId).order("position");
      setSteps(s ?? []);
      await supabase.from("tasks").update({ status: "in_progress" }).eq("id", taskId);
      setRunning(true);
      setCheckingAuth(false);
    })();
  }, [navigate, taskId]);

  useEffect(() => {
    if (!running) return;
    ref.current = window.setInterval(() => {
      setSeconds((s) => {
        if (s <= 1) {
          window.clearInterval(ref.current!);
          setRunning(false);
          toast("Tempo concluído", { description: "Marque como feito ou continue." });
          if ("vibrate" in navigator) navigator.vibrate(200);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => { if (ref.current) window.clearInterval(ref.current); };
  }, [running]);

  const toggleStep = async (id: string, done: boolean) => {
    await supabase.from("task_steps").update({ done: !done }).eq("id", id);
    setSteps(steps.map(s => s.id === id ? { ...s, done: !done } : s));
  };

  const complete = async () => {
    await supabase.from("tasks").update({ status: "done" }).eq("id", taskId);
    const today = new Date().toISOString().slice(0, 10);
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) {
      navigate({ to: "/login" });
      return;
    }
    const { data: log } = await supabase.from("daily_logs").select("*").eq("user_id", u.user.id).eq("date", today).maybeSingle();
    if (log) {
      await supabase.from("daily_logs").update({ completed_tasks: log.completed_tasks + 1 }).eq("id", log.id);
    } else {
      await supabase.from("daily_logs").insert({ user_id: u.user.id, date: today, completed_tasks: 1 });
    }
    toast.success("Concluída");
    navigate({ to: "/" });
  };

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  const progress = 1 - seconds / TOTAL;

  if (checkingAuth) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">...</div>;
  }

  return (
    <main className="min-h-screen bg-gradient-focus text-primary-foreground flex flex-col">
      <header className="px-6 pt-12 pb-4 flex items-center justify-between">
        <Link to="/" className="opacity-60 hover:opacity-100" aria-label="Sair">
          <X className="w-5 h-5" />
        </Link>
        <p className="text-xs uppercase tracking-widest opacity-50">Foco</p>
        <div className="w-5" />
      </header>

      <div className="flex-1 flex flex-col items-center justify-center px-6">
        <p className="text-center text-sm opacity-60 mb-2 max-w-xs">
          {task?.title ?? "..."}
        </p>

        <div className="relative w-64 h-64 my-8">
          <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
            <circle cx="50" cy="50" r="46" stroke="currentColor" strokeOpacity="0.1" strokeWidth="2" fill="none" />
            <circle
              cx="50" cy="50" r="46"
              stroke="currentColor" strokeWidth="2" fill="none"
              strokeDasharray={`${2 * Math.PI * 46}`}
              strokeDashoffset={`${2 * Math.PI * 46 * (1 - progress)}`}
              strokeLinecap="round"
              className="transition-all duration-1000"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-display text-6xl font-light tabular-nums tracking-tight">
              {mm}:{ss}
            </span>
          </div>
        </div>

        {steps.length > 0 && (
          <div className="w-full max-w-sm space-y-1.5 mt-4">
            {steps.map((s) => (
              <button
                key={s.id}
                onClick={() => toggleStep(s.id, s.done)}
                className="w-full text-left flex items-start gap-3 p-2 rounded-lg hover:bg-white/5 transition"
              >
                <div className={`w-4 h-4 rounded border mt-0.5 flex items-center justify-center shrink-0 ${
                  s.done ? "bg-accent border-accent" : "border-white/30"
                }`}>
                  {s.done && <Check className="w-3 h-3" />}
                </div>
                <span className={`text-sm ${s.done ? "opacity-40 line-through" : "opacity-90"}`}>
                  {s.description}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="px-6 pb-12 space-y-3">
        <Button
          onClick={() => setRunning(!running)}
          variant="outline"
          size="lg"
          className="w-full bg-white/5 border-white/15 text-primary-foreground hover:bg-white/10"
        >
          {running ? (<><Pause className="w-4 h-4" /> Pausar</>) : (<><Play className="w-4 h-4" /> Continuar</>)}
        </Button>
        <Button onClick={complete} variant="action" size="lg" className="w-full">
          Concluir <Check className="w-4 h-4" />
        </Button>
      </div>
    </main>
  );
}
