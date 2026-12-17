// Producciones: una venta con produccion_q = N genera un documento en "producciones" con N sesiones, cada una con su
// propia fecha, hora, ciudad y comentario, y Marketing confirma cada una. Los campos de arriba del documento
// (fecha, ciudad, comentario, confirmado) quedan como resumen para lo que ya los leía.
import { updateItem } from "./firebase";

const vacia = n => ({ n, fecha: "", hora: "", ciudad: "", comentario: "", confirmado: false });

export const cantidadDe = p => Math.max(1, parseInt(p.produccion_q) || 1);

// Producciones cargadas antes de las sesiones: la primera hereda la fecha y los datos que tenía. Si ya estaba
// confirmada, se toma como hecha entera.
export const sesionesDe = p => {
  const q = cantidadDe(p);
  if (Array.isArray(p.sesiones) && p.sesiones.length) {
    const s = p.sesiones.slice(0, q).map((x, i) => ({ ...vacia(i + 1), ...x, n: i + 1 }));
    while (s.length < q) s.push(vacia(s.length + 1));
    return s;
  }
  const base = { fecha: p.fecha || "", hora: "", ciudad: p.ciudad || "", comentario: p.comentario || "", confirmado: !!p.confirmado };
  return Array.from({ length: q }, (_, i) => (i === 0 || p.confirmado ? { ...base, n: i + 1 } : vacia(i + 1)));
};

export const resumenSesiones = sesiones => {
  const conFecha = sesiones.filter(s => s.fecha).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const primera = conFecha[0] || sesiones[0] || {};
  return {
    fecha: primera.fecha || "",
    ciudad: primera.ciudad || "",
    comentario: primera.comentario || "",
    confirmado: sesiones.length > 0 && sesiones.every(s => s.confirmado && s.fecha),
  };
};

export const guardarSesiones = async (p, sesiones) => {
  const cambios = { sesiones, ...resumenSesiones(sesiones) };
  await updateItem("producciones", p.id, cambios);
  return cambios;
};

// Todas las sesiones en una lista plana, cada una con su producción.
export const todasLasSesiones = producciones =>
  producciones.flatMap(p => sesionesDe(p).map((s, i) => ({ p, s, i, q: cantidadDe(p) })));
