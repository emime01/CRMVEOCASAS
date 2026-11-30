// Inteligencia de competencia: Claude investiga portales (Infocasas, Mercado Libre, Gallito, Casas y Más, El País)
// y devuelve hallazgos. El resultado se puede guardar como informe (colección "inteligencia") para no repetir
// la búsqueda y para que todo el equipo lo vea.
import { addItem, getAll, deleteItem } from "./firebase";
import { llamarIAConBusqueda } from "./ia";

// Portales de referencia del rubro en Uruguay. Se usan para el prompt y para distinguir fuentes.
export const PORTALES = [
  { id: "infocasas",     nombre: "InfoCasas",         dominio: "infocasas.com.uy" },
  { id: "mercadolibre",  nombre: "Mercado Libre",     dominio: "inmuebles.mercadolibre.com.uy" },
  { id: "gallito",       nombre: "Gallito",           dominio: "gallito.com.uy" },
  { id: "casasymas",     nombre: "Casas y Más",       dominio: "casasymas.uy" },
  { id: "elpais",        nombre: "El País",           dominio: "clasificados.elpais.com.uy" },
];

// Investigaciones predefinidas: un atajo para los pedidos más frecuentes que no requieren redactar prompt.
export const INVESTIGACIONES = [
  {
    id: "inmo_portal",
    titulo: "Inmobiliarias publicando en un portal",
    descripcion: "Listado de inmobiliarias que publican actualmente en el portal elegido, con cuántos avisos tienen cada una.",
    pideportal: true,
    prompt: p => `Buscá en ${p.nombre} (${p.dominio}) qué inmobiliarias están publicando propiedades en este momento en Uruguay.
Devolveme una lista estructurada con:
- Nombre de la inmobiliaria tal como figura en el portal
- Cantidad aproximada de avisos activos (si el portal lo muestra)
- Ciudad principal
Si hay más de 25, dame las 25 principales por cantidad de avisos. No inventes: si un dato no está, dejalo en blanco.
Al final, sumá cuántas inmobiliarias detectaste en total.`,
  },
  {
    id: "novedades_portal",
    titulo: "Novedades y features de un portal",
    descripcion: "Nuevas funcionalidades, cambios de precios, planes nuevos, cambios de interfaz o políticas en los últimos meses.",
    pideportal: true,
    prompt: p => `Investigá en ${p.nombre} (${p.dominio}) y en noticias del rubro inmobiliario uruguayo:
- Novedades y funcionalidades nuevas del portal en los últimos 3-6 meses
- Cambios en planes y precios para inmobiliarias
- Anuncios oficiales o cambios de política
Dame un resumen en bullets con fecha aproximada de cada cambio. Si no encontrás nada relevante, decilo claro.`,
  },
  {
    id: "planes_precios",
    titulo: "Planes y precios actuales de los portales",
    descripcion: "Comparación de los planes que ofrecen hoy los portales a las inmobiliarias.",
    pideportal: false,
    prompt: () => `Investigá qué planes y precios ofrecen HOY a las inmobiliarias los siguientes portales de Uruguay:
${PORTALES.map(p => `- ${p.nombre} (${p.dominio})`).join("\n")}
Para cada uno devolveme:
- Nombre del plan
- Precio mensual aproximado (en UYU o USD)
- Qué incluye (nº publicaciones, destacadas, estadísticas)
Si un portal no publica precios abiertamente, decilo. No inventes: usá solo lo que encuentres citado.`,
  },
  {
    id: "noticias_rubro",
    titulo: "Noticias del rubro inmobiliario Uruguay",
    descripcion: "Noticias relevantes de las últimas semanas sobre portales inmobiliarios y mercado en Uruguay.",
    pideportal: false,
    prompt: () => `Buscá las noticias más relevantes de las últimas 4-6 semanas sobre:
- Portales inmobiliarios en Uruguay (InfoCasas, Mercado Libre, Gallito, Casas y Más)
- Mercado inmobiliario uruguayo (ventas, alquileres, precios)
- Cambios regulatorios o impositivos que afecten al rubro
Dame bullets con título, fecha aproximada, portal/medio y por qué nos importa.`,
  },
  {
    id: "libre",
    titulo: "Consulta libre",
    descripcion: "Escribí una pregunta o pedido en lenguaje natural y la IA investiga.",
    pideportal: false,
    pideTexto: true,
    prompt: p => p.texto || "",
  },
];

// Normaliza un nombre de inmobiliaria para comparar: minúsculas, sin acentos, sin palabras genéricas ni puntuación.
const normalizar = s => (s || "")
  .toString().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/\b(propiedades|inmobiliaria|negocios?|inmuebles|group|grupo|s\.?a\.?|s\.?r\.?l\.?|ltda\.?|cia\.?)\b/g, "")
  .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

// Dado un listado de nombres de inmobiliarias detectadas y nuestras propias inmobiliarias (prospectos),
// devuelve cuáles son clientes nuestros y cuáles NO, para que sean leads a prospectar.
export const compararConClientes = (nombresDetectados, nuestrasInmobiliarias) => {
  const indice = new Map();
  for (const l of nuestrasInmobiliarias || []) {
    const n = normalizar(l.nombre || l.razon_social || l.inmobiliaria);
    if (n) indice.set(n, l);
  }
  const resultados = [];
  for (const nombre of nombresDetectados) {
    const n = normalizar(nombre);
    if (!n) continue;
    // match exacto o por substring (una de las dos contiene a la otra)
    let match = indice.get(n) || null;
    if (!match) {
      for (const [k, v] of indice) {
        if ((n.length >= 4 && k.includes(n)) || (k.length >= 4 && n.includes(k))) { match = v; break; }
      }
    }
    resultados.push({ nombre, cliente: !!match, match });
  }
  return resultados;
};

// Pide a Claude que investigue. Devuelve texto (markdown), fuentes y, si pudo, una lista de inmobiliarias detectadas.
export const investigar = async (consulta) => {
  const { texto, fuentes } = await llamarIAConBusqueda({
    prompt: consulta.prompt + `

Si tu respuesta incluye una lista de inmobiliarias, al final agregá un bloque JSON con la clave "inmobiliarias_detectadas" conteniendo SOLO los nombres (array de strings). Ejemplo:
\`\`\`json
{"inmobiliarias_detectadas": ["Nombre 1", "Nombre 2"]}
\`\`\`
Si no hay inmobiliarias concretas, no incluyas el bloque.`,
    sistema: "Sos un analista de competencia para Veo Casas, un portal inmobiliario de Uruguay. Investigás portales y noticias, citás siempre las fuentes y sos honesto cuando algo no se pudo verificar.",
    maxTokens: 3500,
    maxBusquedas: 6,
  });
  // Intentar extraer la lista de inmobiliarias si Claude la incluyó
  let inmobiliarias = [];
  const m = texto.match(/\{[^{}]*"inmobiliarias_detectadas"[\s\S]*?\}/);
  if (m) {
    try { inmobiliarias = JSON.parse(m[0]).inmobiliarias_detectadas || []; } catch {}
  }
  // El texto final que mostramos no incluye el JSON técnico
  const textoLimpio = texto.replace(/```json[\s\S]*?```/g, "").replace(/\{[^{}]*"inmobiliarias_detectadas"[\s\S]*?\}/g, "").trim();
  return { texto: textoLimpio, fuentes, inmobiliarias };
};

export const guardarInforme = async (datos) => addItem("inteligencia", {
  ...datos,
  creado_el: new Date().toISOString(),
});

export const listarInformes = () => getAll("inteligencia", "creado_el");
export const eliminarInforme = id => deleteItem("inteligencia", id);
