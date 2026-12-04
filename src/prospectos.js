import { updateItem } from "./firebase";
import { MENSAJE_WHATSAPP, USERS } from "./constants";

// Prospectos = inmobiliarias que encontró el agente de prospección (colección prospeccion_leads, mismo Firebase).
// El agente escribe por email y clasifica respuestas; desde acá la gerente asigna y los vendedores gestionan.
export const COL_PROSPECTOS = "prospeccion_leads";

// estados del agente que, al asignar, pasan a contacto humano (el agente deja de escribirles)
const A_MANUAL = ["nuevo","listo","sin_email","sin_respuesta","no_interesado","ex_cliente","rebotado"];

export const fechaCorta = v => {
  if(!v) return "";
  // "2026-11-23" sola se toma como fecha local (new Date la lee en UTC y en Uruguay daría el día anterior)
  const d = typeof v.toDate === "function" ? v.toDate() : /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00`) : new Date(v);
  return isNaN(d) ? "" : d.toLocaleDateString("es-UY",{day:"numeric",month:"short"});
};
export const hoyISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }; // fecha local
export const nombreUsuario = id => USERS.find(u=>u.id===id)?.name || id || "";

// WhatsApp: el número guardado o un celular uruguayo del teléfono (09X XXX XXX)
export const numeroWhatsapp = l => {
  if(l.whatsapp) return String(l.whatsapp).replace(/\D/g,"");
  const d = String(l.telefono||"").replace(/\D/g,"").replace(/^598/,"").replace(/^0/,"");
  return /^9\d{7}$/.test(d) ? `598${d}` : null;
};
export const linkWhatsapp = (l, vendedorId) => {
  const n = numeroWhatsapp(l);
  if(!n) return null;
  const texto = MENSAJE_WHATSAPP.replace("{nombre}", l.nombre||"").replace("{vendedor}", nombreUsuario(vendedorId));
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
};

// Asignar o quitar vendedor. Devuelve los cambios aplicados para actualizar el estado local.
export const asignar = async (l, vendedorId, porId) => {
  const cambios = vendedorId
    ? {
        asignadoA: vendedorId, asignadoPor: porId, asignadoEn: new Date().toISOString(),
        ...(A_MANUAL.includes(l.estado) ? { estado:"manual", estadoPrevio:l.estado, reintentarEn:null } : {}),
      }
    : {
        asignadoA: null, asignadoPor: porId, asignadoEn: null,
        ...(l.estado==="manual" && l.estadoPrevio ? { estado:l.estadoPrevio, estadoPrevio:null } : {}),
      };
  await updateItem(COL_PROSPECTOS, l.id, cambios);
  // Si se asigna a un nuevo vendedor (distinto al que ya tenía), notificarle vía ticket automático.
  if (vendedorId && vendedorId !== l.asignadoA && vendedorId !== porId) {
    try {
      const { addItem } = await import("./firebase");
      await addItem("tickets", {
        titulo: `Te asignaron a ${l.nombre || "una inmobiliaria"}`,
        descripcion: `Te asignaron la inmobiliaria ${l.nombre || "(sin nombre)"}${l.telefono ? ` · Tel: ${l.telefono}` : ""}${l.email ? ` · Mail: ${l.email}` : ""}. Entrá a Inmobiliarias para arrancar la gestión.`,
        de: porId, para: vendedorId, estado: "pendiente", tipo: "asignacion",
        lead_id: l.id,
      });
    } catch (e) { console.warn("No se pudo crear ticket de asignación:", e); }
  }
  return cambios;
};

// Gestión de un vendedor (WhatsApp, llamada, reunión…). Queda en el historial de la inmobiliaria y alimenta los KPIs.
// "No interesada" la marca así; cualquier otra gestión posterior la vuelve a prospecto.
export const registrarGestion = async (l, gestion) => {
  const g = { ...gestion, fecha: new Date().toISOString() };
  const cambios = { gestiones: [...(l.gestiones||[]), g], ultimaGestion: g };
  if(g.resultado==="no_interesada") Object.assign(cambios, { estado:"no_interesado", reintentarEn:null });
  else if(l.estado==="no_interesado") Object.assign(cambios, { estado:"manual" });
  await updateItem(COL_PROSPECTOS, l.id, cambios);
  return cambios;
};

// Al crear una venta desde un prospecto, pasa a cliente del vendedor que la cerró
export const marcarCliente = async (leadId, venta) => {
  const cambios = {
    estado:"cliente", asignadoA: venta.ejecutivo, proximoEnvio:null, reintentarEn:null,
    crm:{ cliente:true, activo:true, ejecutivo:venta.ejecutivo, nombreCRM:venta.inmobiliaria, desdeProspecto:true },
  };
  await updateItem(COL_PROSPECTOS, leadId, cambios);
  return cambios;
};
