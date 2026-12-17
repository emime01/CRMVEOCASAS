// Convierte la planilla de ventas del equipo comercial (Google Sheets, hoja "Ventas") al formato de venta del CRM y
// arma el cuerpo para el paso del agente `ventas_planilla` (veocasas-prospector, panel → /api/admin/run).
//
//   node scripts/planilla-ventas.mjs --desde=2026-11-01 > ventas.json
//   node scripts/planilla-ventas.mjs --desde=2026-11-01 --cuotas="Si Punta=6,Costas del Este@2026-11-17=12"
//
// --desde      solo filas con fecha de venta desde ese día (sin esto, todas)
// --cuotas     ventas que se pagan en cuotas: "Nombre=N" o "Nombre@fecha_inicio=N" (la planilla no lo dice)
// --archivo    leer un .xlsx descargado en vez de bajar el Sheet
// --cancelar   ruta a un JSON con [{inmobiliaria, fecha_inicio, motivo}] para anular ventas del CRM
//
// Requiere el paquete xlsx (npm i -D xlsx). El Sheet tiene que estar compartido "cualquiera con el enlace".
import { readFileSync } from "node:fs";
import XLSX from "xlsx";
import { armarDetalle } from "../src/cuotas.js";

export const SHEET_ID = "1UNwEknv_o_5jacRsT5zvT6y4hatUSktsXdyyf-T2yxc";
const arg = n => process.argv.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3);

const VENDEDORES = { seba: "sebastian", sebastian: "sebastian", patricia: "paty", paty: "paty", stefano: "stefano", juanba: "juanba", lucas: "lucas", yo: "mika", mika: "mika" };
const CRMS = ["Tera", "NAI", "Casasweb", "Tokko", "Xintel", "2clics", "Otro CRM", "SIN CRM"];
const CON_COMISION = ["Tera", "NAI", "Casasweb"]; // los CRM a los que el equipo les liquida comisión (10% sin IVA)
const PLANES = { "pack 50": "50", "50": "50", standard: "Standard", premium: "Premium", elite: "Elite", unique: "Unique", "a medida": "A medida" };

const iso = v => {
  if (typeof v === "number") return XLSX.SSF.format("yyyy-mm-dd", v);
  const m = String(v || "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return String(v || "").trim();
  const [, d, mo, a] = m.map(Number);
  const fin = new Date(Date.UTC(a, mo, 0)).getUTCDate(); // "31/09" → último día del mes
  return `${a}-${String(mo).padStart(2, "0")}-${String(Math.min(d, fin)).padStart(2, "0")}`;
};
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

export function filaAVenta(r, fila, cuotas = 1) {
  const crm = CRMS.find(c => norm(c) === norm(r[3])) || (String(r[3]).trim() ? "Otro CRM" : "SIN CRM");
  const subtotal = Math.round(Number(r[15]) || 0);
  const total = Math.round(subtotal * 1.22);
  const plan = String(r[7]).trim();
  const metodo = norm(r[20]);
  const venta = {
    inmobiliaria: String(r[2]).trim(),
    crm,
    fecha_venta: iso(r[4]), fecha_inicio: iso(r[5]), fecha_fin: iso(r[6]),
    plan: PLANES[norm(plan)] || plan,
    propiedades: Number(r[8]) || 0, destacadas_q: Number(r[9]) || 0, superdestacadas_q: Number(r[10]) || 0,
    produccion_q: /^produ/i.test(plan) ? 1 : norm(r[11]) === "si" ? 1 : 0,
    indice: norm(r[12]) === "si", destacadas_home: norm(r[13]) === "si",
    subtotal, total, moneda: "UYU",
    ejecutivo: VENDEDORES[norm(r[19])] || norm(r[19]),
    tipo_pago: cuotas > 1 ? "cuotas" : "contado",
    subtipo_contado: metodo.startsWith("link") ? "link handy" : "transferencia",
    subtipo_cuotas: metodo.startsWith("link") ? "link handy" : "contrato",
    num_cuotas: cuotas,
    metodo_pago: cuotas > 1 ? `${metodo.startsWith("link") ? "link handy" : "contrato"} (${cuotas} cuotas)` : (metodo.startsWith("link") ? "link handy" : "transferencia"),
    facturado: norm(r[21]) === "si" && !!String(r[22]).trim(),
    nro_factura: String(r[22] || "").trim(),
    comision_crm: CON_COMISION.includes(crm), comision_crm_pct: 10,
    detalle: String(r[23] || "").trim(),
    estado: "activa", fila,
  };
  venta.cuotas_detalle = armarDetalle(venta, total, cuotas);
  return venta;
}

async function main() {
  const buf = arg("archivo")
    ? readFileSync(arg("archivo"))
    : Buffer.from(await (await fetch(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=xlsx`)).arrayBuffer());
  const wb = XLSX.read(buf);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets["Ventas"], { header: 1, defval: "" });
  const desde = arg("desde") || "";
  const cuotas = Object.fromEntries((arg("cuotas") || "").split(",").filter(Boolean).map(x => { const [k, n] = x.split("="); return [norm(k), Number(n)]; }));
  const ventas = [];
  rows.forEach((r, i) => {
    if (i === 0 || !String(r[2]).trim() || typeof r[15] !== "number") return;
    const v0 = filaAVenta(r, i + 1);
    if (desde && v0.fecha_venta < desde) return;
    const nc = cuotas[norm(`${v0.inmobiliaria}@${v0.fecha_inicio}`)] || cuotas[norm(v0.inmobiliaria)] || 1;
    ventas.push(nc > 1 ? filaAVenta(r, i + 1, nc) : v0);
  });
  const cancelar = arg("cancelar") ? JSON.parse(readFileSync(arg("cancelar"), "utf8")) : [];
  process.stdout.write(JSON.stringify({ ventas, cancelar }, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) main();
