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
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) return "";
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
    const apiKey = secretRow?.value ?? Deno.env.get("OPENROUTER_API_KEY");
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "La API de IA no está configurada." }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let rawText = "";
    let topicLabel = body.rootLabel || "";

    if (body.url) {
      if (!topicLabel) topicLabel = body.url;
      if (isValidUrl(body.url)) {
        rawText = await tryFetchUrl(body.url);
      }
    } else if (body.text) {
      rawText = body.text;
      if (!topicLabel) topicLabel = rawText.substring(0, 80);
    }

    let prompt: string;

    if (rawText.trim().length >= 100) {
      prompt = `Eres un experto en mapas mentales para estudio. Analiza el siguiente texto y genera un mapa mental jerárquico usando la sintaxis mindmap de Mermaid.js.

Reglas:
1. El nodo raíz debe resumir el tema principal en 2-4 palabras.
2. Genera entre 5 y 8 ramas principales con los conceptos clave.
3. Cada rama puede tener 2-4 subtemas.
4. Los textos deben ser cortos: 2-5 palabras por nodo.
5. Usa indentación con espacios (2 por nivel) para la jerarquía.
6. Usa solo español.
7. Responde ÚNICAMENTE con el código Mermaid, sin explicaciones ni bloques de código markdown.

Ejemplo de formato:
mindmap
  root((Tema Principal))
    Rama Uno
      Subtema A
      Subtema B
    Rama Dos
      Subtema C

Texto a analizar:
${rawText.substring(0, 8000)}`;
    } else {
      const topic = topicLabel || "tema general";
      prompt = `Eres un experto en mapas mentales para estudio. Genera un mapa mental completo y educativo sobre: "${topic}"

Usa la sintaxis mindmap de Mermaid.js.

Reglas:
1. El nodo raíz debe resumir el tema en 2-4 palabras.
2. Genera entre 5 y 8 ramas principales con los conceptos más importantes.
3. Cada rama debe tener 2-4 subtemas con detalles específicos.
4. Los textos deben ser cortos: 2-5 palabras por nodo.
5. Usa indentación con espacios (2 por nivel) para la jerarquía.
6. Usa solo español.
7. Responde ÚNICAMENTE con el código Mermaid, sin explicaciones ni bloques de código markdown.

Ejemplo de formato:
mindmap
  root((Tema Principal))
    Rama Uno
      Subtema A
      Subtema B
    Rama Dos
      Subtema C`;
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
            "Authorization": `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: "deepseek/deepseek-chat",
            messages: [{ role: "user", content: prompt }],
            temperature: 0.5,
            max_tokens: 2048,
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

    let mermaidCode = generatedText.trim();
    mermaidCode = mermaidCode.replace(/^```mermaid\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/i, "").trim();
    if (!mermaidCode.startsWith("mindmap")) {
      const idx = mermaidCode.indexOf("mindmap");
      if (idx >= 0) mermaidCode = mermaidCode.substring(idx);
    }

    return new Response(
      JSON.stringify({ mermaid: mermaidCode }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("generate-mindmap error:", err);
    return new Response(
      JSON.stringify({ error: "Error interno del servidor." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
