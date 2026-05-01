import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { callAI } from "@/lib/decision-engine";
import { toast } from "sonner";
import { ArrowLeft, Sparkles } from "lucide-react";

export const Route = createFileRoute("/capture")({
  component: CapturePage,
});

const types = [
  { v: "quick", label: "Rápida", hint: "< 15 min" },
  { v: "light", label: "Leve", hint: "15-30 min" },
  { v: "deep", label: "Profunda", hint: "45+ min" },
] as const;

function CapturePage() {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [type, setType] = useState<"quick" | "light" | "deep">("light");
  const [duration, setDuration] = useState(25);
  const [saving, setSaving] = useState(false);
  const [withAI, setWithAI] = useState(true);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        navigate({ to: "/login" });
        return;
      }
      setCheckingAuth(false);
    });
  }, [navigate]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        navigate({ to: "/login" });
        return;
      }
      const { data: task, error } = await supabase
        .from("tasks")
        .insert({
          user_id: u.user.id,
          title: title.trim(),
          type,
          duration_minutes: duration,
          required_energy: type === "deep" ? "high" : type === "quick" ? "low" : "medium",
        })
        .select()
        .single();
      if (error) throw error;

      if (withAI) {
        try {
          const ai = await callAI("breakdown", { title, type, duration });
          if (ai?.steps?.length) {
            await supabase.from("task_steps").insert(
              ai.steps.map((s: string, i: number) => ({
                task_id: task.id,
                user_id: u.user.id,
                description: s,
                position: i,
              })),
            );
          }
        } catch { /* IA é bônus */ }
      }

      toast.success("Capturado");
      navigate({ to: "/" });
    } catch (err: any) {
      toast.error(err.message ?? "Erro");
    } finally {
      setSaving(false);
    }
  };

  if (checkingAuth) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">...</div>;
  }

  return (
    <main className="min-h-screen bg-background pb-12">
      <header className="px-6 pt-12 pb-6 flex items-center justify-between">
        <Link to="/" className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <p className="text-sm text-muted-foreground">Capturar</p>
        <div className="w-5" />
      </header>

      <form onSubmit={save} className="px-6 space-y-8">
        <div>
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="O que precisa ser feito?"
            className="w-full bg-transparent text-2xl text-display font-medium placeholder:text-muted-foreground/50 focus:outline-none py-4"
          />
        </div>

        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground mb-3">Tipo</p>
          <div className="grid grid-cols-3 gap-2">
            {types.map((t) => (
              <button
                key={t.v}
                type="button"
                onClick={() => {
                  setType(t.v);
                  setDuration(t.v === "quick" ? 10 : t.v === "deep" ? 60 : 25);
                }}
                className={`rounded-2xl p-4 text-left transition ${
                  type === t.v
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-foreground hover:bg-secondary"
                }`}
              >
                <p className="font-medium">{t.label}</p>
                <p className={`text-xs mt-0.5 ${type === t.v ? "opacity-70" : "text-muted-foreground"}`}>{t.hint}</p>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between mb-3">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">Duração</p>
            <p className="text-sm tabular-nums">{duration} min</p>
          </div>
          <input
            type="range"
            min={5}
            max={120}
            step={5}
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="w-full accent-foreground"
          />
        </div>

        <button
          type="button"
          onClick={() => setWithAI(!withAI)}
          className={`w-full flex items-center justify-between p-4 rounded-2xl transition ${
            withAI ? "bg-accent/10 text-foreground" : "bg-muted text-muted-foreground"
          }`}
        >
          <span className="flex items-center gap-2 text-sm">
            <Sparkles className="w-4 h-4" /> Quebrar em passos com IA
          </span>
          <span className={`w-10 h-6 rounded-full p-0.5 transition ${withAI ? "bg-accent" : "bg-border"}`}>
            <span className={`block w-5 h-5 rounded-full bg-white transition ${withAI ? "translate-x-4" : ""}`} />
          </span>
        </button>

        <Button type="submit" size="lg" className="w-full" disabled={saving || !title.trim()}>
          {saving ? "..." : "Salvar"}
        </Button>
      </form>
    </main>
  );
}
