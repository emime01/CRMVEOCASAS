// Integración con Google Calendar vía Google Identity Services (GIS) desde el navegador.
// Tokens de acceso de 1 hora, guardados en localStorage por usuario. Cuando expiran se re-pide (silencioso
// si el usuario ya autorizó alguna vez, con popup si no).
//
// Config del OAuth client (tipo "Web application") va en Firestore: config/google = { clientId }.
// Lo configura admin/gerente desde Configuración Google. Las credenciales se setean una sola vez por
// proyecto de Google Cloud (ya existe el de Movimagen, solo hace falta pegar el Client ID acá).
//
// Alcances que pedimos: solo calendar.events (crear/editar/borrar nuestros eventos, no leer agenda completa).
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "./firebase";

const SCOPES = "https://www.googleapis.com/auth/calendar.events";
const CLAVE_TOKEN = "crmvc_gcal_token";
const GSI_SRC = "https://accounts.google.com/gsi/client";

let cacheCfg = null;
let gsiCargada = false;

// --- Config Firestore ---
export const getConfigGoogle = async () => {
  if (cacheCfg) return cacheCfg;
  try {
    const s = await getDoc(doc(db, "config", "google"));
    cacheCfg = s.exists() ? s.data() : { clientId: "", calendarId: "primary" };
  } catch {
    cacheCfg = { clientId: "", calendarId: "primary" };
  }
  return cacheCfg;
};
export const setConfigGoogle = async cfg => {
  await setDoc(doc(db, "config", "google"), cfg, { merge: true });
  cacheCfg = { ...(cacheCfg || {}), ...cfg };
};

// --- Carga de scripts ---
const cargarGSI = () => new Promise((resolve, reject) => {
  if (gsiCargada && window.google?.accounts?.oauth2) return resolve();
  const existente = document.querySelector(`script[src="${GSI_SRC}"]`);
  if (existente) {
    existente.addEventListener("load", () => { gsiCargada = true; resolve(); });
    existente.addEventListener("error", reject);
    if (window.google?.accounts?.oauth2) { gsiCargada = true; resolve(); }
    return;
  }
  const s = document.createElement("script");
  s.src = GSI_SRC; s.async = true; s.defer = true;
  s.onload = () => { gsiCargada = true; resolve(); };
  s.onerror = reject;
  document.head.appendChild(s);
});

// --- Token en localStorage ---
const leerToken = () => {
  try { return JSON.parse(localStorage.getItem(CLAVE_TOKEN) || "null"); } catch { return null; }
};
const guardarToken = (t) => localStorage.setItem(CLAVE_TOKEN, JSON.stringify(t));
const borrarToken = () => localStorage.removeItem(CLAVE_TOKEN);

// Token válido = existe y no vencido (con 60s de margen).
export const tokenValido = () => {
  const t = leerToken();
  return !!(t && t.access_token && t.expires_at > Date.now() + 60_000);
};
export const emailConectado = () => leerToken()?.email || null;

// --- OAuth ---
// Pide un access_token. prompt: "consent" fuerza el popup la primera vez; "" intenta silencioso si el usuario
// ya autorizó alguna vez a este Client ID y sigue logeado en Google.
const pedirToken = (prompt = "") => new Promise(async (resolve, reject) => {
  const cfg = await getConfigGoogle();
  if (!cfg.clientId) return reject(new Error("Falta Client ID de Google. Pedile a admin que lo cargue en Configuración Google."));
  await cargarGSI();
  const tc = window.google.accounts.oauth2.initTokenClient({
    client_id: cfg.clientId,
    scope: SCOPES,
    prompt,
    callback: (resp) => {
      if (resp.error) return reject(new Error(resp.error_description || resp.error));
      const expires_at = Date.now() + (resp.expires_in || 3600) * 1000;
      const anterior = leerToken() || {};
      const nuevo = { ...anterior, access_token: resp.access_token, expires_at, scope: resp.scope };
      guardarToken(nuevo);
      resolve(nuevo);
    },
    error_callback: (err) => reject(new Error(err.message || err.type || "Error autorizando con Google")),
  });
  tc.requestAccessToken({ prompt });
});

// Conectar: popup con consentimiento. Guardamos también el email para mostrarlo en la UI.
export const conectar = async () => {
  const t = await pedirToken("consent");
  try {
    const perfil = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${t.access_token}` },
    }).then(r => r.ok ? r.json() : null);
    if (perfil?.email) {
      const con = { ...t, email: perfil.email };
      guardarToken(con);
      return con;
    }
  } catch {}
  return t;
};

export const desconectar = async () => {
  const t = leerToken();
  borrarToken();
  if (t?.access_token) {
    try { await fetch(`https://oauth2.googleapis.com/revoke?token=${t.access_token}`, { method: "POST" }); } catch {}
  }
};

// Devuelve un access_token válido: usa el guardado o lo renueva silenciosamente.
export const tokenActual = async () => {
  if (tokenValido()) return leerToken().access_token;
  // Intento silencioso primero; si falla, excepción para que la UI pida reconectar.
  try {
    const t = await pedirToken("");
    return t.access_token;
  } catch (e) {
    throw new Error("Expiró la conexión con Google. Reconectate en Agenda → Conectar Google Calendar.");
  }
};

// --- Calendar API ---
const API = "https://www.googleapis.com/calendar/v3";
const api = async (path, { metodo = "GET", cuerpo = null } = {}) => {
  const token = await tokenActual();
  const cfg = await getConfigGoogle();
  const calId = encodeURIComponent(cfg.calendarId || "primary");
  const res = await fetch(`${API}/calendars/${calId}${path}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Calendar API ${res.status}: ${txt.slice(0, 200)}`);
  }
  return res.status === 204 ? null : res.json();
};

// --- Eventos ---
// Convierte un item de nuestra agenda a un recurso de Google Calendar.
export const itemComoEventoGoogle = (item) => {
  const resumen = item.resumen || `Contactar a ${item.nombreCliente || "inmobiliaria"}`;
  // Si hay hora, hacemos un evento de 30min; si no, día completo.
  if (item.hora) {
    const [h, m] = item.hora.split(":").map(Number);
    const p2 = n => String(n).padStart(2, "0");
    const inicio = `${item.fecha}T${p2(h)}:${p2(m || 0)}:00`;
    // Fin = inicio + duración, calculado como hora local (sin pasar por UTC, que corría el evento 3 horas)
    const [a, mm, d] = item.fecha.split("-").map(Number);
    const f = new Date(Date.UTC(a, mm - 1, d, h, (m || 0) + (item.duracionMin || 30)));
    const fin = `${f.getUTCFullYear()}-${p2(f.getUTCMonth() + 1)}-${p2(f.getUTCDate())}T${p2(f.getUTCHours())}:${p2(f.getUTCMinutes())}:00`;
    return {
      summary: resumen,
      description: item.descripcion || "",
      start: { dateTime: inicio, timeZone: "America/Montevideo" },
      end: { dateTime: fin, timeZone: "America/Montevideo" },
      extendedProperties: { private: { crmVeocasas: "1", crmSlotId: item.slotId || "" } },
    };
  }
  // Día completo: Google toma el fin como exclusivo, así que va el día siguiente.
  const [a, mm, d] = item.fecha.split("-").map(Number);
  const siguiente = new Date(Date.UTC(a, mm - 1, d + 1)).toISOString().slice(0, 10);
  return {
    summary: resumen,
    description: item.descripcion || "",
    start: { date: item.fecha },
    end: { date: siguiente },
    extendedProperties: { private: { crmVeocasas: "1", crmSlotId: item.slotId || "" } },
  };
};

export const crearEvento = (item) => api("/events", { metodo: "POST", cuerpo: itemComoEventoGoogle(item) });
export const actualizarEvento = (eventId, item) => api(`/events/${eventId}`, { metodo: "PATCH", cuerpo: itemComoEventoGoogle(item) });
export const borrarEvento = (eventId) => api(`/events/${eventId}`, { metodo: "DELETE" });
