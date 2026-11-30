// Cliente de IA (Anthropic Claude) para llamadas desde el navegador.
// La API key se guarda en Firestore: config/ia = { apiKey, model }. Solo gerente/admin la pueden editar.
// Uso interno: el CRM corre en pocos navegadores confiables; si la clave se expone, se rota desde la pantalla de admin.
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "./firebase";

export const MODELO_DEFECTO = "claude-sonnet-4-5";

let cacheCfg = null;

export const getConfigIA = async () => {
  if (cacheCfg) return cacheCfg;
  try {
    const s = await getDoc(doc(db, "config", "ia"));
    cacheCfg = s.exists() ? s.data() : { apiKey: "", model: MODELO_DEFECTO };
  } catch {
    cacheCfg = { apiKey: "", model: MODELO_DEFECTO };
  }
  return cacheCfg;
};

export const setConfigIA = async cfg => {
  await setDoc(doc(db, "config", "ia"), cfg, { merge: true });
  cacheCfg = { ...(cacheCfg || {}), ...cfg };
};

export const iaConfigurada = async () => !!(await getConfigIA()).apiKey;

// Llamada genérica. Devuelve el texto que respondió Claude. Lanza error si no hay API key o si la API falla.
export const llamarIA = async ({ prompt, sistema = "", maxTokens = 1500 }) => {
  const cfg = await getConfigIA();
  if (!cfg.apiKey) throw new Error("IA no configurada. Pedile a admin/gerente que cargue la API key en Configuración IA.");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": cfg.apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: cfg.model || MODELO_DEFECTO,
      max_tokens: maxTokens,
      system: sistema || undefined,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Error IA (${res.status}): ${txt.slice(0, 200)}`);
  }
  const data = await res.json();
  const bloque = (data.content || []).find(b => b.type === "text");
  return (bloque?.text || "").trim();
};

// Pide a Claude que devuelva JSON y lo parsea. Si vuelve con texto alrededor, extrae el primer bloque { … }.
export const llamarIAJSON = async args => {
  const txt = await llamarIA(args);
  const m = txt.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("La IA no devolvió JSON válido.");
  try { return JSON.parse(m[0]); }
  catch (e) { throw new Error("JSON inválido de la IA: " + e.message); }
};
