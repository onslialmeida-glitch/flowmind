// FlowMind AI: sugestão de próxima ação + quebra de tarefa em passos
// Usa Lovable AI Gateway (Gemini) — sem chave necessária
import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");

async function callAI(messages: any[], opts: { json?: boolean } = {}) {
  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages,
      ...(opts.json ? { response_format: { type: "json_object" } } : {}),
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`AI error ${res.status}: ${text}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? "";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { action, payload } = await req.json();

    if (action === "breakdown") {
      const { title, type, duration } = payload;
      const content = await callAI(
        [
          {
            role: "system",
            content:
              "Você é um coach de execução. Quebre tarefas em 3 a 5 passos curtos, concretos e acionáveis. Retorne APENAS JSON: {\"steps\":[\"...\",\"...\"]}",
          },
          {
            role: "user",
            content: `Tarefa: ${title}\nTipo: ${type}\nDuração estimada: ${duration} min`,
          },
        ],
        { json: true },
      );
      const parsed = JSON.parse(content);
      return new Response(JSON.stringify(parsed), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "suggest") {
      const { tasks, energy, freeMinutes } = payload;
      const content = await callAI(
        [
          {
            role: "system",
            content:
              "Você decide UMA única próxima ação. Considere prazo, duração, energia disponível e tempo livre. Responda APENAS JSON: {\"taskId\":\"<id>\",\"reason\":\"<motivo curto, 1 frase>\"}",
          },
          {
            role: "user",
            content: JSON.stringify({ tasks, energy, freeMinutes }),
          },
        ],
        { json: true },
      );
      const parsed = JSON.parse(content);
      return new Response(JSON.stringify(parsed), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "unknown action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
