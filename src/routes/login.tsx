import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/" });
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION")) {
        navigate({ to: "/" });
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [navigate]);

  const friendlyError = (msg: string): string => {
    const m = (msg || "").toLowerCase();
    if (m.includes("invalid login") || m.includes("invalid credentials") || m.includes("invalid_grant")) return "Email ou senha incorretos";
    if (m.includes("user already registered") || m.includes("already been registered") || m.includes("already registered")) return "Este email já está cadastrado. Faça login.";
    if (m.includes("weak password") || m.includes("password should be at least")) return "Senha muito fraca. Use pelo menos 6 caracteres.";
    if (m.includes("password")) return "Senha inválida. Use pelo menos 6 caracteres.";
    if (m.includes("email not confirmed")) return "Email ainda não confirmado.";
    if (m.includes("invalid email") || m.includes("unable to validate email")) return "Email inválido";
    if (m.includes("rate limit") || m.includes("too many") || m.includes("over_request_rate_limit")) return "Muitas tentativas. Aguarde um momento.";
    if (m.includes("network") || m.includes("failed to fetch") || m.includes("fetch")) return "Erro de conexão. Verifique sua internet.";
    if (m.includes("signup") && m.includes("disabled")) return "Cadastros estão desativados.";
    return msg || "Erro ao autenticar";
  };

  const isValidEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Preencha email e senha");
      return;
    }
    if (!isValidEmail(email)) {
      toast.error("Email inválido");
      return;
    }
    if (password.length < 6) {
      toast.error("A senha deve ter pelo menos 6 caracteres");
      return;
    }
    setLoading(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (data.session) {
          toast.success("Conta criada! Redirecionando...");
          navigate({ to: "/" });
          return;
        }
        // Auto-confirm enabled, but no session — sign in immediately
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        toast.success("Conta criada! Redirecionando...");
        navigate({ to: "/" });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Bem-vindo de volta!");
        navigate({ to: "/" });
      }
    } catch (err: any) {
      toast.error(friendlyError(err?.message ?? ""));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6 bg-background">
      <div className="w-full max-w-sm">
        <div className="mb-12 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary text-primary-foreground mb-6 text-display text-xl">
            ◐
          </div>
          <h1 className="text-display text-3xl font-semibold">FlowMind</h1>
          <p className="mt-2 text-muted-foreground text-sm">Decida em segundos. Aja agora.</p>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <Input
            type="email"
            placeholder="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="h-12 rounded-xl bg-surface"
          />
          <Input
            type="password"
            placeholder="senha"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            className="h-12 rounded-xl bg-surface"
          />
          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading ? "..." : mode === "signin" ? "Entrar" : "Criar conta"}
          </Button>
        </form>

        <button
          onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
          className="mt-6 w-full text-sm text-muted-foreground hover:text-foreground transition"
        >
          {mode === "signin" ? "Não tenho conta — criar" : "Já tenho conta — entrar"}
        </button>
      </div>
    </main>
  );
}
