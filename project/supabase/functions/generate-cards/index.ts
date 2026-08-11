import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { Readability } from "npm:@mozilla/readability@0.5.0";
import { parseHTML } from "npm:linkedom@0.18.10";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

async function tryFetchUrl(url: string): Promise<string> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; StudyBot/1.0; +https://studybot.app)",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      signal: controller.signal,
      redirect: "follow",
    });
    clearTimeout(timer);
    if (!res.ok) return "";
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return "";
    }
    const html = await res.text();
    const dom = parseHTML(html);
    const reader = new Readability(dom.document);
    const article = reader.parse();
    if (article && article.textContent) {
      return article.textContent.trim().substring(0, 12000);
    }
    return "";
  } catch {
    return "";
  }
}

function isValidUrl(str: string): boolean {
  try {
    const u = new URL(str);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const { data: secretRow } = await supabase
      .from("app_secrets")
      .select("value")
      .eq("key", "OPENROUTER_API_KEY")
      .maybeSingle();
    const openRouterKey = secretRow?.value ?? Deno.env.get("OPENROUTER_API_KEY");
    if (!openRouterKey) {
      return new Response(
        JSON.stringify({ error: "La API de IA no está configurada." }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let rawText = "";
    let topicLabel = "";

    if (body.url) {
      topicLabel = body.url;
      if (isValidUrl(body.url)) {
        rawText = await tryFetchUrl(body.url);
      }
    } else if (body.fileContent) {
      rawText = body.fileContent;
    } else if (body.text) {
      rawText = body.text;
    }

    const contentLen = rawText.length;
    const targetCards = contentLen < 500 ? 8 : contentLen < 2000 ? 12 : contentLen < 5000 ? 15 : 20;

    let prompt: string;

    if (rawText.trim().length >= 100) {
      prompt = `Eres un experto en educación y en el método de aprendizaje con tarjetas tipo Anki.
Tu tarea es crear flashcards de alta calidad a partir del siguiente contenido.

Reglas OBLIGATORIAS:
1. Las preguntas deben ser CLARAS y referirse SÓLO al tema del contenido — NUNCA incluyas URLs, dominios ni nombres de sitios web en el texto de la tarjeta.
2. Las respuestas deben ser concisas (1-3 oraciones máximo).
3. Cubre los conceptos más importantes del texto.
4. Genera exactamente ${targetCards} tarjetas.
5. Usa exclusivamente español.
6. Responde SÓLO con JSON válido, sin texto adicional ni bloques de código.

Tipos de tarjetas:
- "basic": pregunta directa con respuesta.
- "cloze": oración con {{c1::término_clave}} para completar; incluye el campo "cloze" con ese texto.

Formato JSON requerido:
{
  "cards": [
    { "front": "¿Pregunta clara sobre el tema?", "back": "Respuesta concisa.", "type": "basic" },
    { "front": "El proceso de X es conocido como {{c1::término}}.", "back": "término", "type": "cloze", "cloze": "El proceso de X es conocido como {{c1::término}}." }
  ]
}

Contenido a procesar:
${rawText.substring(0, 9000)}`;
    } else {
      const topic = topicLabel || rawText || "tema general";
      prompt = `Eres un experto en educación y en el método de aprendizaje con tarjetas tipo Anki.
Un estudiante quiere aprender sobre el siguiente tema: "${topic}"

Tu tarea es crear ${targetCards > 12 ? 12 : targetCards} flashcards de estudio de alta calidad usando tu conocimiento sobre ese tema.

Reglas OBLIGATORIAS:
1. Las preguntas deben ser CLARAS — NUNCA incluyas URLs ni dominios.
2. Las respuestas deben ser concisas (1-3 oraciones máximo).
3. Cubre los conceptos más importantes del tema.
4. Usa exclusivamente español.
5. Responde SÓLO con JSON válido, sin texto adicional ni bloques de código.

Tipos de tarjetas:
- "basic": pregunta directa con respuesta.
- "cloze": oración con {{c1::término_clave}} para completar.

Formato JSON requerido:
{
  "cards": [
    { "front": "¿Pregunta?", "back": "Respuesta.", "type": "basic" }
  ]
}`;
    }

    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    let generatedText = "";
    const maxAttempts = 4;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const apiResponse = await fetch(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${openRouterKey}`,
          },
          body: JSON.stringify({
            model: "deepseek/deepseek-chat",
            messages: [{ role: "user", content: prompt }],
            temperature: 0.6,
            max_tokens: 4096,
            response_format: { type: "json_object" },
          }),
        }
      );

      if (apiResponse.status === 429 && attempt < maxAttempts) {
        await sleep(attempt * 3000);
        continue;
      }

      if (!apiResponse.ok) {
        const errText = await apiResponse.text();
        console.error("OpenRouter/DeepSeek error:", apiResponse.status, errText);
        let msg = "Error al comunicarse con el servicio de IA.";
        try {
          const j = JSON.parse(errText);
          const code = j?.error?.code;
          if (apiResponse.status === 401 || apiResponse.status === 403) msg = "La clave de la API no es válida.";
          else if (apiResponse.status === 429) msg = "La IA está ocupada, inténtalo en unos segundos.";
          else if (apiResponse.status === 404) msg = "El modelo de IA no está disponible.";
          else msg = `Error de IA (${code || apiResponse.status}).`;
        } catch { /* ignore */ }
        return new Response(
          JSON.stringify({ error: msg }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const apiData = await apiResponse.json();
      generatedText = apiData?.choices?.[0]?.message?.content || "";
      break;
    }

    if (!generatedText) {
      return new Response(
        JSON.stringify({ error: "La IA no generó contenido válido." }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let parsed: any;
    try {
      parsed = JSON.parse(generatedText);
    } catch {
      const m = generatedText.match(/\{[\s\S]*\}/);
      if (m) { try { parsed = JSON.parse(m[0]); } catch { parsed = null; } }
    }

    if (!parsed?.cards || !Array.isArray(parsed.cards)) {
      return new Response(
        JSON.stringify({ error: "La IA no generó tarjetas válidas." }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const validCards = parsed.cards
      .filter((c: any) => c.front && c.back)
      .map((c: any) => {
        const type = ["basic", "cloze"].includes(c.type) ? c.type : "basic";
        let front = String(c.front).substring(0, 500);
        let back = String(c.back).substring(0, 500);
        let cloze: string | null = c.cloze ? String(c.cloze).substring(0, 500) : null;

        if (type === "cloze") {
          if (!cloze) {
            if (/\{\{c\d+::.*?\}\}/.test(front)) {
              cloze = front;
            } else if (/\{\{c\d+::.*?\}\}/.test(back)) {
              cloze = back;
            } else {
              const m = front.match(/^(.*?)\s*[_\.\-]{3,}\s*(.*)$/);
              if (m) {
                cloze = `${m[1].trim()} {{c1::${back.trim()}}} ${m[2].trim()}`.trim();
                front = cloze;
              }
            }
          }
          if (cloze) {
            const clozeMatch = cloze.match(/\{\{c(\d+)::(.*?)\}\}/);
            if (clozeMatch) {
              back = clozeMatch[2];
              front = cloze;
            }
          }
        }

        return { front, back, type, cloze, options: null };
      });

    return new Response(
      JSON.stringify({ cards: validCards, count: validCards.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Edge function error:", err);
    return new Response(
      JSON.stringify({ error: "Error interno del servidor." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
