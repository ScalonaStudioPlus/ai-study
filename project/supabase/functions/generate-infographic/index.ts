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

async function getSecrets() {
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const { data: openRouterRow } = await supabase
    .from("app_secrets")
    .select("value")
    .eq("key", "OPENROUTER_API_KEY")
    .maybeSingle();
  const openRouterKey = openRouterRow?.value ?? Deno.env.get("OPENROUTER_API_KEY") ?? "";

  const { data: hfRow } = await supabase
    .from("app_secrets")
    .select("value")
    .eq("key", "HUGGINGFACE_API_KEY")
    .maybeSingle();
  const hfKey = hfRow?.value ?? Deno.env.get("HUGGINGFACE_API_KEY") ?? "";

  const { data: geminiRow } = await supabase
    .from("app_secrets")
    .select("value")
    .eq("key", "GEMINI_API_KEY")
    .maybeSingle();
  const geminiKey = geminiRow?.value ?? Deno.env.get("GEMINI_API_KEY") ?? "";

  const { data: groqRow } = await supabase
    .from("app_secrets")
    .select("value")
    .eq("key", "GROQ_API_KEY")
    .maybeSingle();
  const groqKey = groqRow?.value ?? Deno.env.get("GROQ_API_KEY") ?? "";

  return { openRouterKey, hfKey, geminiKey, groqKey };
}

function parseJson(text: string): any {
  try { return JSON.parse(text); } catch {
    const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
    try { return JSON.parse(cleaned); } catch {
      const match = cleaned.match(/\{[\s\S]*\}/);
      if (!match) return null;
      try { return JSON.parse(match[0]); } catch { return null; }
    }
  }
}

async function generateWithGemini(prompt: string, geminiKey: string): Promise<string> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.6,
          responseMimeType: "application/json",
        },
      }),
    },
  );

  if (!response.ok) {
    const detail = await response.text();
    console.error("Gemini error:", response.status, detail);
    throw new Error("El servicio alternativo de IA no está disponible.");
  }

  const data = await response.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
}

async function generateEducational(
  rawText: string,
  topic: string,
  openRouterKey: string,
  geminiKey: string
): Promise<Response> {
  let prompt: string;
  if (rawText.trim().length >= 100) {
    prompt = `Eres un experto en diseño educativo. Analiza el siguiente contenido y crea una infografía educativa estructurada (solo texto e iconos emoji).

Genera un JSON con esta estructura exacta:
{
  "title": "Título principal del tema",
  "subtitle": "Subtítulo o descripción breve",
  "colorTheme": "purple|blue|green|orange|red|teal",
  "sections": [
    {
      "icon": "emoji representativo",
      "title": "Título de la sección",
      "items": ["punto clave 1", "punto clave 2", "punto clave 3"],
      "highlight": "dato importante (opcional)"
    }
  ],
  "keyStats": [
    { "value": "número o dato corto", "label": "descripción del dato" }
  ],
  "summary": "Resumen final en una oración"
}

Reglas:
1. Genera entre 4 y 6 secciones principales.
2. Cada sección debe tener 2-4 puntos clave concisos.
3. Incluye 2-4 estadísticas o datos destacados si son relevantes.
4. Usa emojis apropiados para los iconos de cada sección.
5. Todo el texto debe estar en español.
6. Responde SÓLO con JSON válido, sin texto adicional ni bloques de código.
7. El colorTheme debe ser uno de: purple, blue, green, orange, red, teal.

Contenido a procesar:
${rawText.substring(0, 6000)}`;
  } else {
    prompt = `Eres un experto en diseño educativo. Crea una infografía estructurada sobre: "${topic}"

Genera un JSON con esta estructura exacta:
{
  "title": "Título principal del tema",
  "subtitle": "Subtítulo o descripción breve",
  "colorTheme": "purple|blue|green|orange|red|teal",
  "sections": [
    {
      "icon": "emoji representativo",
      "title": "Título de la sección",
      "items": ["punto clave 1", "punto clave 2", "punto clave 3"],
      "highlight": "dato importante (opcional)"
    }
  ],
  "keyStats": [
    { "value": "número o dato corto", "label": "descripción del dato" }
  ],
  "summary": "Resumen final en una oración"
}

Reglas:
1. Genera entre 4 y 6 secciones principales con los conceptos más importantes.
2. Cada sección debe tener 2-4 puntos clave concisos.
3. Incluye 2-4 estadísticas o datos destacados relevantes al tema.
4. Usa emojis apropiados para los iconos de cada sección.
5. Todo el texto debe estar en español.
6. Responde SÓLO con JSON válido, sin texto adicional ni bloques de código.
7. El colorTheme debe ser uno de: purple, blue, green, orange, red, teal.`;
  }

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
        temperature: 0.7,
        max_tokens: 4096,
        response_format: { type: "json_object" },
      }),
    }
  );

  let generatedText = "";
  if (apiResponse.ok) {
    const apiData = await apiResponse.json();
    generatedText = apiData?.choices?.[0]?.message?.content || "";
  } else {
    const errText = await apiResponse.text();
    console.error("OpenRouter error:", apiResponse.status, errText);
    if ((apiResponse.status === 429 || apiResponse.status === 401 || apiResponse.status === 403) && geminiKey) {
      generatedText = await generateWithGemini(prompt, geminiKey);
    } else {
      let msg = "Error al comunicarse con el servicio de IA.";
      if (apiResponse.status === 401 || apiResponse.status === 403) msg = "La clave de la API no es válida.";
      else if (apiResponse.status === 429) msg = "La IA está ocupada, inténtalo en unos segundos.";
      else if (apiResponse.status === 404) msg = "El modelo de IA no está disponible.";
      else msg = `Error de IA (${apiResponse.status}).`;
      return new Response(
        JSON.stringify({ error: msg }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  }

  if (!generatedText) {
    return new Response(
      JSON.stringify({ error: "La IA no generó contenido válido." }),
      { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const parsed = parseJson(generatedText);

  if (!parsed?.title || !parsed?.sections) {
    return new Response(
      JSON.stringify({ error: "La IA no generó una infografía válida." }),
      { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  return new Response(
    JSON.stringify({ type: "educational", infographic: parsed }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
}

async function generateWithGroq(prompt: string, groqKey: string, jsonMode = false): Promise<string> {
  const body: any = {
    model: "qwen/qwen3-32b",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.6,
    max_tokens: 8192,
  };
  if (jsonMode) body.response_format = { type: "json_object" };

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${groqKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const detail = await response.text();
    console.error("Groq error:", response.status, detail);
    throw new Error(`Groq API error (${response.status})`);
  }

  const data = await response.json();
  return data?.choices?.[0]?.message?.content || "";
}

function extractSvg(text: string): string {
  const match = text.match(/<svg[\s\S]*<\/svg>/i);
  return match ? match[0] : "";
}

async function generateImageInfographic(
  rawText: string,
  topic: string,
  hfKey: string,
  openRouterKey: string,
  geminiKey: string,
  groqKey: string
): Promise<Response> {
  // Use Groq + Qwen to generate a complete SVG infographic.
  // This replaces the old FLUX image-generation approach which was unreliable.

  if (!groqKey && !openRouterKey && !geminiKey) {
    return new Response(
      JSON.stringify({ error: "No hay ninguna API de IA configurada para generar la infografía." }),
      { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  let summaryPrompt: string;
  if (rawText.trim().length >= 100) {
    summaryPrompt = `Analiza el siguiente contenido y crea un resumen visual estructurado para una infografía.

Devuelve un JSON con esta estructura:
{
  "title": "Título corto del tema (max 5 palabras)",
  "sections": [
    { "heading": "Título de sección (max 4 palabras)", "points": ["punto 1 (max 8 palabras)", "punto 2", "punto 3"] }
  ],
  "keyData": ["dato destacado 1", "dato destacado 2"]
}

Reglas:
1. Genera exactamente 3 secciones.
2. Cada sección con 2-3 puntos clave muy concisos.
3. Máximo 5 palabras por título, 8 palabras por punto.
4. Todo en español.
5. Responde SÓLO con JSON válido.

Contenido:
${rawText.substring(0, 4000)}`;
  } else {
    summaryPrompt = `Crea un resumen visual estructurado sobre: "${topic}"

Devuelve un JSON con esta estructura:
{
  "title": "Título corto (max 5 palabras)",
  "sections": [
    { "heading": "Título de sección (max 4 palabras)", "points": ["punto 1 (max 8 palabras)", "punto 2", "punto 3"] }
  ],
  "keyData": ["dato destacado 1", "dato destacado 2"]
}

Reglas:
1. Genera exactamente 3 secciones con los conceptos más importantes.
2. Cada sección con 2-3 puntos clave muy concisos.
3. Máximo 5 palabras por título, 8 palabras por punto.
4. Todo en español.
5. Responde SÓLO con JSON válido.`;
  }

  let summaryText = "";
  try {
    if (groqKey) {
      summaryText = await generateWithGroq(summaryPrompt, groqKey, true);
    } else if (openRouterKey) {
      const summaryResponse = await fetch(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${openRouterKey}`,
          },
          body: JSON.stringify({
            model: "deepseek/deepseek-chat",
            messages: [{ role: "user", content: summaryPrompt }],
            temperature: 0.5,
            max_tokens: 2048,
            response_format: { type: "json_object" },
          }),
        }
      );
      if (summaryResponse.ok) {
        const sd = await summaryResponse.json();
        summaryText = sd?.choices?.[0]?.message?.content || "";
      } else if (geminiKey) {
        summaryText = await generateWithGemini(summaryPrompt, geminiKey);
      }
    } else if (geminiKey) {
      summaryText = await generateWithGemini(summaryPrompt, geminiKey);
    }
  } catch (e: any) {
    console.error("Summary generation error:", e?.message);
  }

  if (!summaryText) {
    return new Response(
      JSON.stringify({ error: "Error al generar el resumen para la infografía." }),
      { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const summary = parseJson(summaryText);

  if (!summary?.title) {
    return new Response(
      JSON.stringify({ error: "No se pudo generar el resumen para la imagen." }),
      { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Step 2: Build a prompt asking the LLM to generate a complete SVG infographic.
  const sectionLines = (summary.sections || [])
    .map((sec: any, i: number) => {
      const pts = (sec.points || []).join("; ");
      return `Sección ${i + 1}: "${sec.heading}" — ${pts}`;
    })
    .join("\n");

  const keyDataLines = (summary.keyData || [])
    .map((d: string) => `• ${d}`)
    .join("\n");

  const svgPrompt = `Eres un diseñador experto en infografías SVG. Genera una infografía educativa completa como un único documento SVG válido.

TEMA: ${summary.title}

CONTENIDO:
${sectionLines}

DATOS CLAVE:
${keyDataLines}

REQUISITOS DEL SVG:
1. El SVG debe tener viewBox="0 0 800 1130" (proporción vertical A4).
2. Usa un fondo claro (#F8F9FC o blanco) con tarjetas de secciones con esquinas redondeadas (rx=12).
3. Usa una paleta moderna: azul #1CB0F6, verde #58CC02, naranja #FF9600, púrpura #6C4FEE.
4. Incluye un encabezado grande con el título "${summary.title}" en la parte superior.
5. Cada sección debe ser una tarjeta con:
   - Un círculo de color con un número (1, 2, 3) o icono simple.
   - El título de la sección en negrita (font-weight 700, font-size 18).
   - Los puntos clave como texto más pequeño (font-size 13, fill #4A5568), cada uno con una viñeta.
6. Los datos clave deben aparecer como tarjetas pequeñas en una fila horizontal.
7. Usa font-family="system-ui, -apple-system, sans-serif".
8. TODO el texto debe estar en español.
9. NO uses etiquetas <image> ni referencias externas. Todo debe ser nativo SVG (rect, circle, text, line, path).
10. El SVG debe ser autocontenido y renderizable directamente en un navegador.
11. Responde SÓLO con el código SVG, sin texto adicional, sin markdown, sin explicaciones. Empieza con <svg y termina con </svg>.`;

  // Step 3: Generate the SVG using Groq+Qwen (preferred), or fallbacks.
  let svgText = "";
  let genError = "";

  try {
    if (groqKey) {
      const raw = await generateWithGroq(svgPrompt, groqKey, false);
      svgText = extractSvg(raw);
    }
  } catch (e: any) {
    genError = `Groq: ${e?.message}`;
    console.error(genError);
  }

  if (!svgText && openRouterKey) {
    try {
      const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${openRouterKey}` },
        body: JSON.stringify({
          model: "deepseek/deepseek-chat",
          messages: [{ role: "user", content: svgPrompt }],
          temperature: 0.5,
          max_tokens: 8192,
        }),
      });
      if (resp.ok) {
        const d = await resp.json();
        svgText = extractSvg(d?.choices?.[0]?.message?.content || "");
      }
    } catch (e: any) {
      console.error("OpenRouter SVG fallback error:", e?.message);
    }
  }

  if (!svgText && geminiKey) {
    try {
      const raw = await generateWithGemini(svgPrompt, geminiKey);
      svgText = extractSvg(raw);
    } catch (e: any) {
      console.error("Gemini SVG fallback error:", e?.message);
    }
  }

  if (!svgText) {
    return new Response(
      JSON.stringify({ error: "No se pudo generar la infografía visual. " + genError }),
      { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Encode the SVG as a data URI that can be rendered directly in an <Image> tag.
  const encoded = encodeURIComponent(svgText)
    .replace(/'/g, "%27")
    .replace(/"/g, "%22");
  const dataUri = `data:image/svg+xml;charset=utf-8,${encoded}`;

  return new Response(
    JSON.stringify({
      type: "image",
      infographic: {
        title: summary.title,
        imageBase64: dataUri,
        svg: svgText,
        prompt: svgPrompt.substring(0, 200),
      },
    }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const infoType = body.type || "educational"; // "educational" or "image"

    const { openRouterKey, hfKey, geminiKey, groqKey } = await getSecrets();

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

    const topic = topicLabel || "tema general";

    if (infoType === "image") {
      if (!groqKey && !openRouterKey && !geminiKey) {
        return new Response(
          JSON.stringify({ error: "No hay ninguna API de IA configurada." }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      return await generateImageInfographic(rawText, topic, hfKey, openRouterKey, geminiKey, groqKey);
    }

    // Default: educational
    if (!openRouterKey && !geminiKey) {
      return new Response(
        JSON.stringify({ error: "La API de IA no está configurada." }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (!openRouterKey) {
      const prompt = rawText.trim().length >= 100
        ? `Analiza este contenido y crea una infografía educativa en JSON válido, en español, con title, subtitle, colorTheme, sections (icon, title, items, highlight), keyStats (value, label) y summary. Genera 4-6 secciones con 2-4 puntos cada una. Contenido: ${rawText.substring(0, 6000)}`
        : `Crea una infografía educativa en JSON válido, en español, sobre: ${topic}. Incluye title, subtitle, colorTheme, 4-6 sections (icon, title, items, highlight), keyStats y summary.`;
      const fallbackText = await generateWithGemini(prompt, geminiKey);
      let fallbackData: any;
      try { fallbackData = JSON.parse(fallbackText); } catch { fallbackData = null; }
      if (!fallbackData?.title || !Array.isArray(fallbackData.sections)) {
        return new Response(JSON.stringify({ error: "La IA no generó una infografía válida." }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      return new Response(JSON.stringify({ type: "educational", infographic: fallbackData }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    return await generateEducational(rawText, topic, openRouterKey, geminiKey);
  } catch (err) {
    console.error("generate-infographic error:", err);
    return new Response(
      JSON.stringify({ error: "Error interno del servidor." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
