// Universo de competencia: base precargada de inmobiliarias detectadas en cada portal de Uruguay.
// Los JSON se extraen con un script de Playwright por fuera del navegador (scripts/extraer-portales/)
// y quedan embebidos en el bundle. El equipo puede comparar al toque contra nuestros prospectos sin
// gastar en IA en cada mirada.
//
// Cada inmobiliaria del universo se clasifica cruzando contra prospeccion_leads Y ventas:
//   - cliente        → tiene venta vigente en el CRM (es cliente activo)
//   - ex_cliente     → tuvo venta, hoy no está vigente
//   - prospecto      → está en la base pero sin ventas (lead en gestión)
//   - lead_externo   → no está en nuestra base (potencial a prospectar)
import infocasas from "./data-infocasas.json";
import gallito from "./data-gallito.json";
import { indexarVentas, ventasDe, estadoComercial } from "./inmobiliarias";

export const UNIVERSO = {
  infocasas: { ...infocasas, color: "#F50000", url: "https://www.infocasas.com.uy/inmobiliarias" },
  gallito:   { ...gallito,   color: "#0066B3", url: "https://www.gallito.com.uy/inmobiliarias" },
};

export const portalesUniverso = () => Object.entries(UNIVERSO).map(([id, d]) => ({ id, ...d }));

export const ESTADOS_UNIVERSO = {
  cliente:      { label: "Cliente activo",   color: "#10B981", bg: "#ECFDF5", chip: "CLIENTE" },
  ex_cliente:   { label: "Ex cliente",       color: "#D97706", bg: "#FEF3C7", chip: "EX CLIENTE" },
  prospecto:    { label: "Prospecto",        color: "#2563EB", bg: "#EFF6FF", chip: "PROSPECTO" },
  no_interesada:{ label: "No interesada",    color: "#6B7280", bg: "#F3F4F6", chip: "NO INTERESADA" },
  lead_externo: { label: "Lead externo",     color: "#C0001A", bg: "#FEE5E8", chip: "LEAD" },
};

// Normaliza un nombre para matching: minúsculas, sin acentos, sin palabras genéricas, sin puntuación.
export const normalizar = s => (s || "")
  .toString().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/\b(propiedades|inmobiliaria|negocios?|inmuebles|group|grupo|s\.?a\.?|s\.?r\.?l\.?|ltda\.?|cia\.?|bienes raices?|real estate|re\/max|administraciones?)\b/g, "")
  .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

// Dado nuestros prospectos Y nuestras ventas, marca cada inmobiliaria del universo con su estado real.
export const cruzarConClientes = (portal, nuestrasInmobiliarias, sales = []) => {
  const indice = new Map();
  for (const l of nuestrasInmobiliarias || []) {
    const n = normalizar(l.nombre || l.razon_social || l.inmobiliaria);
    if (n) indice.set(n, l);
  }
  const idxVentas = indexarVentas(sales || []);
  const match = nombre => {
    const n = normalizar(nombre);
    if (!n) return null;
    if (indice.has(n)) return indice.get(n);
    for (const [k, v] of indice) {
      if (n.length >= 4 && k.length >= 4) {
        if (k.includes(n) || n.includes(k)) return v;
      }
    }
    return null;
  };
  return (portal.inmobiliarias || []).map(inm => {
    const m = match(inm.nombre);
    if (!m) return { ...inm, estado: "lead_externo", matchCon: null };
    const ventas = ventasDe(m, idxVentas);
    const estado = estadoComercial(m, ventas);
    return { ...inm, estado, matchCon: m, ventasCount: ventas.length };
  });
};

// Resumen global: para cada portal, cuántas inmobiliarias y de qué estado comercial.
export const resumenUniverso = (nuestrasInmobiliarias, sales = []) => {
  const portales = portalesUniverso();
  return portales.map(p => {
    const cruce = cruzarConClientes(p, nuestrasInmobiliarias, sales);
    const contar = e => cruce.filter(x => x.estado === e).length;
    return {
      id: p.id, nombre: p.nombre, color: p.color, url: p.url,
      total: cruce.length,
      clientes: contar("cliente"),
      ex_clientes: contar("ex_cliente"),
      prospectos: contar("prospecto"),
      no_interesadas: contar("no_interesada"),
      leads: contar("lead_externo"),
      fecha_extraccion: p.fecha_extraccion,
    };
  });
};
