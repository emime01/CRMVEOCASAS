// Inteligencia de competencia: Claude investiga portales (Infocasas, Mercado Libre, Gallito, Casas y Más, El País)
// y devuelve hallazgos. El resultado se puede guardar como informe (colección "inteligencia") para no repetir
// la búsqueda y para que todo el equipo lo vea.
import { addItem, getAll, deleteItem } from "./firebase";
import { llamarIAConBusqueda } from "./ia";

// Portales de referencia del rubro en Uruguay. Por cada uno guardamos las URLs donde se puede extraer
// nombres de inmobiliarias (directorio propio, o páginas de listados que muestran al publicador).
export const PORTALES = [
  {
    id: "infocasas", nombre: "InfoCasas", dominio: "infocasas.com.uy",
    directorio: "https://www.infocasas.com.uy/inmobiliarias",
    // El directorio carga por JS; también se extraen desde las fichas de aviso
    listados: [
      "https://www.infocasas.com.uy/venta/inmuebles/montevideo",
      "https://www.infocasas.com.uy/alquiler/inmuebles/montevideo",
      "https://www.infocasas.com.uy/venta/inmuebles/maldonado",
      "https://www.infocasas.com.uy/venta/inmuebles/canelones",
    ],
  },
  {
    id: "mercadolibre", nombre: "Mercado Libre", dominio: "inmuebles.mercadolibre.com.uy",
    directorio: null, // ML no tiene directorio público; se extraen vendedores de las fichas
    listados: [
      "https://inmuebles.mercadolibre.com.uy/venta/montevideo/",
      "https://inmuebles.mercadolibre.com.uy/alquiler/montevideo/",
      "https://inmuebles.mercadolibre.com.uy/venta/maldonado/",
    ],
  },
  {
    id: "gallito", nombre: "Gallito", dominio: "gallito.com.uy",
    directorio: "https://www.gallito.com.uy/inmobiliarias",
    listados: [
      "https://www.gallito.com.uy/inmuebles/apartamentos/venta/montevideo",
      "https://www.gallito.com.uy/inmuebles/casas/venta/montevideo",
      "https://www.gallito.com.uy/inmuebles/apartamentos/alquiler/montevideo",
      "https://www.gallito.com.uy/inmuebles/venta/maldonado",
    ],
  },
  {
    id: "casasymas", nombre: "Casas y Más", dominio: "casasymas.com.uy",
    directorio: "https://casasymas.com.uy/inmobiliarias", // lista alfabética con ~200 inmobiliarias
    listados: [],
  },
  {
    id: "elpais", nombre: "El País Clasificados", dominio: "clasificados.elpais.com.uy",
    directorio: null,
    listados: [
      "https://clasificados.elpais.com.uy/inmuebles/",
    ],
  },
];

// Investigaciones predefinidas: un atajo para los pedidos más frecuentes que no requieren redactar prompt.
export const INVESTIGACIONES = [
  {
    id: "inmo_portal",
    titulo: "Inmobiliarias publicando en un portal",
    descripcion: "Listado exhaustivo de inmobiliarias que publican en el portal. Se amplía por pasadas: podés seguir buscando por ciudad/letra para traer todas.",
    pideportal: true,
    multipasada: true,
    prompt: p => {
      const urlsExtra = [p.directorio, ...(p.listados || [])].filter(Boolean);
      return `Tu objetivo es extraer TODOS los nombres de inmobiliarias que publican en el portal ${p.nombre} (${p.dominio}) de Uruguay.

Fuentes puntuales donde buscar (usá web_search sobre estas URLs específicas, abrílas y leé el contenido real):
${urlsExtra.map((u, i) => `${i + 1}. ${u}`).join("\n")}

${p.directorio
  ? `IMPORTANTE: La URL ${p.directorio} es el directorio oficial de inmobiliarias del portal. Es TU PRIMERA FUENTE. ${p.id === "casasymas" ? "Es una lista alfabética única con alrededor de 200 inmobiliarias. Extraé TODAS las que aparezcan. No cortes." : "Puede cargar con JavaScript; aun así web_search normalmente la ve. Si no, pasá a los listados de avisos."}`
  : `Este portal no tiene directorio público. Extraé los nombres de las inmobiliarias desde el campo "Publicado por" / "Vendedor" / "Tienda" de cada aviso en las páginas de listados indicadas.`}

Además de las URLs de arriba, podés usar otras consultas de Google tipo:
- site:${p.dominio} inmobiliaria
- "publicado por" site:${p.dominio}
- site:${p.dominio} "inmobiliaria" "Montevideo"

Para cada inmobiliaria encontrada reportá en el texto final:
- Nombre exacto
- Ciudad principal si se puede inferir del aviso
- Cantidad aproximada de avisos si el portal lo muestra

REGLAS:
- NO inventes nombres. Si no encontraste nada en una URL, pasá a la siguiente y decilo claro.
- NO cortes el listado a 20 ni a 50. Traé todo lo que hayas encontrado realmente.
- Si una página carga por JS y no ves contenido en web_search, menciónalo y seguí con las otras URLs.
- Al final decí explícitamente: "Encontré N inmobiliarias en esta pasada" y dónde quedó por profundizar (zonas, letras, tipos de aviso).`;
    },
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
// Para pasadas sucesivas: pasale `yaEncontradas` (array de nombres) y `filtro` (ej: "en Punta del Este", "letra A")
// para que no repita lo mismo.
export const investigar = async (consulta, { yaEncontradas = [], filtro = "" } = {}) => {
  const exclusion = yaEncontradas.length
    ? `\n\nIMPORTANTE: Las siguientes inmobiliarias ya están en nuestra lista, NO las incluyas de nuevo. Buscá OTRAS que no estén acá:\n${yaEncontradas.map(n => "- " + n).join("\n")}`
    : "";
  const foco = filtro ? `\n\nFoco de esta búsqueda: ${filtro}. Priorizá inmobiliarias que cumplan ese criterio.` : "";
  const { texto, fuentes } = await llamarIAConBusqueda({
    prompt: consulta.prompt + foco + exclusion + `

Si tu respuesta incluye una lista de inmobiliarias, al final agregá un bloque JSON con la clave "inmobiliarias_detectadas" conteniendo SOLO los nombres (array de strings). Ejemplo:
\`\`\`json
{"inmobiliarias_detectadas": ["Nombre 1", "Nombre 2"]}
\`\`\`
Si no hay inmobiliarias concretas, no incluyas el bloque.`,
    sistema: "Sos un analista de competencia para Veo Casas, un portal inmobiliario de Uruguay. Investigás portales y noticias, citás siempre las fuentes y sos honesto cuando algo no se pudo verificar. Priorizás listas exhaustivas: no cortes a un número arbitrario de resultados. Si una URL puntual tiene lo que te piden, úsala primero y extraé TODO antes de pasar a otra.",
    maxTokens: 6000,
    maxBusquedas: 10,
  });
  let inmobiliarias = [];
  const m = texto.match(/\{[^{}]*"inmobiliarias_detectadas"[\s\S]*?\}/);
  if (m) {
    try { inmobiliarias = JSON.parse(m[0]).inmobiliarias_detectadas || []; } catch {}
  }
  const textoLimpio = texto.replace(/```json[\s\S]*?```/g, "").replace(/\{[^{}]*"inmobiliarias_detectadas"[\s\S]*?\}/g, "").trim();
  return { texto: textoLimpio, fuentes, inmobiliarias };
};

// Normalización simple para deduplicar listados entre pasadas (ignora acentos, mayúsculas, puntuación).
const clave = s => (s || "")
  .toString().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9]/g, "").trim();

export const fusionarListas = (listas) => {
  const vistos = new Map();
  for (const n of listas.flat()) {
    const k = clave(n);
    if (k && !vistos.has(k)) vistos.set(k, n);
  }
  return [...vistos.values()];
};

// Pistas de pasadas sucesivas para ampliar la búsqueda de inmobiliarias por portal.
export const FILTROS_AMPLIACION = [
  { id: "montevideo",    label: "Montevideo",          texto: "solo Montevideo capital" },
  { id: "canelones",     label: "Canelones / Costa Oro", texto: "en Canelones y Costa de Oro" },
  { id: "maldonado",     label: "Maldonado / Punta",    texto: "en Maldonado, Punta del Este y La Barra" },
  { id: "interior",      label: "Interior",             texto: "en el interior del país (fuera de Montevideo, Canelones y Maldonado)" },
  { id: "boutique",      label: "Boutique / chicas",    texto: "inmobiliarias chicas o boutique, no cadenas" },
  { id: "cadenas",       label: "Cadenas / grandes",    texto: "cadenas o inmobiliarias grandes con oficinas en varias zonas" },
  { id: "a_m",           label: "Letra A-M",            texto: "cuyo nombre empiece entre A y M" },
  { id: "n_z",           label: "Letra N-Z",            texto: "cuyo nombre empiece entre N y Z" },
];

export const guardarInforme = async (datos) => addItem("inteligencia", {
  ...datos,
  creado_el: new Date().toISOString(),
});

export const listarInformes = () => getAll("inteligencia", "creado_el");
export const eliminarInforme = id => deleteItem("inteligencia", id);
