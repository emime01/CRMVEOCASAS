// Universo de competencia: base precargada de inmobiliarias detectadas en cada portal de Uruguay.
// Los JSON se extraen con un script de Playwright por fuera del navegador (scripts/extraer-portales.mjs)
// y quedan embebidos en el bundle. El equipo puede comparar al toque contra nuestros prospectos sin
// gastar en IA en cada mirada.
import infocasas from "./data-infocasas.json";
import gallito from "./data-gallito.json";

export const UNIVERSO = {
  infocasas: { ...infocasas, color: "#F50000", url: "https://www.infocasas.com.uy/inmobiliarias" },
  gallito:   { ...gallito,   color: "#0066B3", url: "https://www.gallito.com.uy/inmobiliarias" },
};

export const portalesUniverso = () => Object.entries(UNIVERSO).map(([id, d]) => ({ id, ...d }));

// Normaliza un nombre para matching: minúsculas, sin acentos, sin palabras genéricas, sin puntuación.
export const normalizar = s => (s || "")
  .toString().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/\b(propiedades|inmobiliaria|negocios?|inmuebles|group|grupo|s\.?a\.?|s\.?r\.?l\.?|ltda\.?|cia\.?|bienes raices?|real estate|re\/max|administraciones?)\b/g, "")
  .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

// Dado nuestros prospectos, marca cada inmobiliaria del universo como cliente/no cliente.
export const cruzarConClientes = (portal, nuestrasInmobiliarias) => {
  const indice = new Map();
  for (const l of nuestrasInmobiliarias || []) {
    const n = normalizar(l.nombre || l.razon_social || l.inmobiliaria);
    if (n) indice.set(n, l);
  }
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
    return { ...inm, cliente: !!m, matchCon: m };
  });
};

// Resumen global: para cada portal, cuántas son clientes y cuántas son potenciales leads.
export const resumenUniverso = (nuestrasInmobiliarias) => {
  const portales = portalesUniverso();
  return portales.map(p => {
    const cruce = cruzarConClientes(p, nuestrasInmobiliarias);
    return {
      id: p.id, nombre: p.nombre, color: p.color, url: p.url,
      total: cruce.length,
      clientes: cruce.filter(x => x.cliente).length,
      leads: cruce.filter(x => !x.cliente).length,
      fecha_extraccion: p.fecha_extraccion,
    };
  });
};
