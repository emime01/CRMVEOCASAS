// Agenda semanal: los vendedores planifican los lunes qué prospectos van a trabajar en la semana
// (asignan fecha de contacto a cada uno). Mika ve todas las agendas consolidadas.
// Se apoya en la propiedad `proximoContacto` de la última gestión de cada inmobiliaria, que ya se
// alimenta cuando se registra una gestión; y además podemos crear "slots" sueltos cuando el vendedor
// quiere agendar un prospecto sin registrar gestión todavía.
import { hoyISO } from "./cuotas";

const diasEntre = (a, b) => {
  const [a1, a2, a3] = a.split("-").map(Number);
  const [b1, b2, b3] = b.split("-").map(Number);
  return Math.round((Date.UTC(b1, b2 - 1, b3) - Date.UTC(a1, a2 - 1, a3)) / 86400000);
};

export const lunesDeLaSemana = (iso = hoyISO()) => {
  const [a, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  const dia = dt.getUTCDay(); // 0 domingo, 1 lunes, …
  const diff = dia === 0 ? -6 : 1 - dia;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
};

export const diasDeLaSemana = (lunes) => {
  const [a, m, d] = lunes.split("-").map(Number);
  return [0, 1, 2, 3, 4, 5, 6].map(i => {
    const dt = new Date(Date.UTC(a, m - 1, d + i));
    return dt.toISOString().slice(0, 10);
  });
};

// Dado un listado de inmobiliarias, devuelve los contactos programados en una semana (lunes a domingo).
// Cada item: { lead, fecha, hora, canal, nota, tipo }.
// Incluye tanto la `proximoContacto` de la última gestión como el array `agenda` (planificación directa).
export const agendaSemana = (leads, lunes, vendedorId = null) => {
  const dias = diasDeLaSemana(lunes);
  const inicio = dias[0];
  const fin = dias[6];
  const items = [];
  for (const l of leads || []) {
    if (vendedorId && l.asignadoA !== vendedorId) continue;
    // Fuente 1: próximo contacto de la última gestión
    const ug = l.ultimaGestion;
    if (ug?.proximoContacto && ug.proximoContacto >= inicio && ug.proximoContacto <= fin) {
      items.push({
        lead: l, fecha: ug.proximoContacto, hora: null,
        canal: ug.canal || "", nota: ug.nota || "", tipo: "proximo_contacto",
        vendedor: l.asignadoA,
      });
    }
    // Fuente 2: slots de planificación directa (array `agenda` dentro del lead)
    for (const slot of l.agenda || []) {
      if (slot.fecha >= inicio && slot.fecha <= fin && !slot.hecho) {
        items.push({
          lead: l, fecha: slot.fecha, hora: slot.hora || null,
          canal: slot.canal || "", nota: slot.nota || "", tipo: "slot",
          vendedor: l.asignadoA, slotId: slot.id,
        });
      }
    }
  }
  items.sort((a, b) => a.fecha.localeCompare(b.fecha) || String(a.hora || "").localeCompare(String(b.hora || "")));
  return items;
};

// Agrupa los items en días (lunes-domingo) para la vista calendario.
export const agruparPorDia = (items, lunes) => {
  const dias = diasDeLaSemana(lunes);
  return dias.map(fecha => ({ fecha, items: items.filter(i => i.fecha === fecha) }));
};

// Agregar o cambiar un slot en la agenda de un lead.
export const agregarSlot = (l, slot) => {
  const limpio = { ...slot, id: slot.id || crypto.randomUUID(), creado: new Date().toISOString() };
  return { agenda: [...(l.agenda || []), limpio] };
};

export const marcarSlotHecho = (l, slotId) => ({
  agenda: (l.agenda || []).map(s => s.id === slotId ? { ...s, hecho: true, hechoEn: new Date().toISOString() } : s),
});

export const borrarSlot = (l, slotId) => ({
  agenda: (l.agenda || []).filter(s => s.id !== slotId),
});

// Guardar el ID del evento creado en Google Calendar (para poder updatearlo/borrarlo después).
export const marcarSlotConGoogle = (l, slotId, googleEventId) => ({
  agenda: (l.agenda || []).map(s => s.id === slotId ? { ...s, googleEventId } : s),
});

// Obtener el slot (y su googleEventId) por id.
export const slotPorId = (l, slotId) => (l.agenda || []).find(s => s.id === slotId);

// Nombre legible del día: "Lunes 2 dic"
export const nombreDia = fecha => {
  const dt = new Date(fecha + "T12:00:00");
  const dias = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
  const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  return `${dias[dt.getDay()]} ${dt.getDate()} ${meses[dt.getMonth()]}`;
};

export const esLunes = (iso = hoyISO()) => new Date(iso + "T12:00:00").getDay() === 1;
