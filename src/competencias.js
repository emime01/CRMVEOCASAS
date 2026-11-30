// Competencias: registros de lo que ofrece la competencia (Infocasas, Gallito, Mercado Libre, otros).
// Cada registro guarda qué producto/plan se vio, a qué precio, en qué fuente y cuándo.
// La IA toma un texto pegado por marketing y lo transforma en un registro estructurado.
import { addItem, deleteItem, updateItem } from "./firebase";
import { llamarIAJSON } from "./ia";

export const COMPETIDORES = ["Infocasas", "Gallito", "Mercado Libre", "El País Clasificados", "Otro"];
export const CATEGORIAS = ["Plan mensual", "Destacada", "Superdestacada", "Producción", "Home", "Otro"];

export const nuevoRegistro = creadoPor => ({
  fecha: new Date().toISOString().slice(0, 10),
  competidor: "Infocasas",
  categoria: "Plan mensual",
  producto: "",
  precio: "",
  moneda: "UYU",
  detalle: "",
  fuente_url: "",
  fuente_texto: "",
  notas: "",
  creado_por: creadoPor,
  creado_el: new Date().toISOString(),
  extraido_por_ia: false,
});

export const guardarCompetencia = async datos => {
  const limpio = { ...datos, precio: Number(datos.precio) || 0 };
  return addItem("competencias", limpio);
};

export const eliminarCompetencia = id => deleteItem("competencias", id);
export const actualizarCompetencia = (id, cambios) => updateItem("competencias", id, cambios);

// Extractor IA: toma el texto que pegó el usuario (una captura de página, una publicación, un email, un anuncio)
// y devuelve los campos estructurados que llenan el formulario. El usuario revisa antes de guardar.
export const extraerConIA = async (texto, urlOpcional = "") => {
  const prompt = `Extraé de este texto los datos de una oferta de la competencia de un portal inmobiliario en Uruguay.
Devolvé SOLO un objeto JSON con estas claves (cadenas, salvo precio que es número):
- competidor: una de [${COMPETIDORES.join(", ")}] (elegí la que mejor aplique por el texto o el dominio del link)
- categoria: una de [${CATEGORIAS.join(", ")}]
- producto: el nombre del plan/producto (ej: "Plan Plus", "Destacada 7 días")
- precio: número en la moneda detectada (sin símbolos), 0 si no se sabe
- moneda: "UYU" o "USD"
- detalle: 1-2 frases sobre lo que incluye (features, cantidad, duración)
- notas: cualquier observación útil para marketing (ej: "oferta vence 30/11", "incluye video")

URL fuente (puede ayudar a identificar al competidor): ${urlOpcional || "(no provisto)"}
---
TEXTO:
${texto}
---
Respondé solo el JSON, sin comentarios.`;
  const datos = await llamarIAJSON({
    prompt,
    sistema: "Sos un asistente que estructura información de competencia del mercado inmobiliario uruguayo. Devolvés JSON estricto.",
    maxTokens: 800,
  });
  return {
    competidor: COMPETIDORES.includes(datos.competidor) ? datos.competidor : "Otro",
    categoria: CATEGORIAS.includes(datos.categoria) ? datos.categoria : "Otro",
    producto: String(datos.producto || "").slice(0, 120),
    precio: Number(datos.precio) || 0,
    moneda: datos.moneda === "USD" ? "USD" : "UYU",
    detalle: String(datos.detalle || "").slice(0, 400),
    notas: String(datos.notas || "").slice(0, 400),
  };
};
