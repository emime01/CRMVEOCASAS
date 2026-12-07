import { useEffect, useMemo, useState } from "react";
import { C, USERS } from "../constants";
import { Card, Btn, Badge, Field, inp, EmptyState, Modal, ModalHeader, ModalBody, ModalFooter } from "../components/UI";
import { updateItem } from "../firebase";
import { COL_PROSPECTOS, linkWhatsapp, numeroWhatsapp, nombreUsuario, fechaCorta } from "../prospectos";
import { linkCalendario } from "../seguimientos";
import { hoyISO } from "../cuotas";
import { lunesDeLaSemana, agendaSemana, agruparPorDia, agregarSlot, marcarSlotHecho, borrarSlot, marcarSlotConGoogle, slotPorId, nombreDia, esLunes } from "../agenda";
import { tokenValido, crearEvento, actualizarEvento, borrarEvento } from "../google-calendar";
import ConectarGoogle from "../components/ConectarGoogle";

const VENDEDORES = USERS.filter(u => u.role === "vendedor");
const getUser = id => USERS.find(u => u.id === id);

export default function Agenda({ currentUser, prospectos, cargarInmobiliarias, setProspectos }) {
  const esGerente = ["gerente", "gerente_general", "admin"].includes(currentUser.role);
  const esVendedor = currentUser.role === "vendedor";
  const [offset, setOffset] = useState(0); // semanas +/- a partir de hoy
  const [vendedor, setVendedor] = useState(esVendedor ? currentUser.id : "todos");
  const [elegidoSlot, setElegidoSlot] = useState(null); // para agregar nuevo slot

  useEffect(() => { if (!prospectos && cargarInmobiliarias) cargarInmobiliarias(); }, []);

  const lunes = useMemo(() => {
    const base = new Date(lunesDeLaSemana(hoyISO()) + "T12:00:00");
    base.setDate(base.getDate() + offset * 7);
    return base.toISOString().slice(0, 10);
  }, [offset]);

  const items = useMemo(() => {
    if (!prospectos) return [];
    return agendaSemana(prospectos, lunes, vendedor === "todos" ? null : vendedor);
  }, [prospectos, lunes, vendedor]);

  const porDia = agruparPorDia(items, lunes);
  const total = items.length;

  const actualizarLead = async (leadId, cambios) => {
    await updateItem(COL_PROSPECTOS, leadId, cambios);
    if (setProspectos) setProspectos(prev => prev.map(p => p.id === leadId ? { ...p, ...cambios } : p));
  };

  // Sincroniza un slot nuevo a Google Calendar y guarda el eventId en el lead.
  const sincronizarGoogle = async (lead, slot) => {
    if (!tokenValido()) return;
    try {
      const ev = await crearEvento({
        slotId: slot.id,
        fecha: slot.fecha, hora: slot.hora,
        nombreCliente: lead.nombre,
        resumen: `Contactar a ${lead.nombre}${slot.canal ? ` (${slot.canal})` : ""}`,
        descripcion: `${slot.nota || ""}${lead.telefono ? `\nTel: ${lead.telefono}` : ""}${lead.email ? `\nMail: ${lead.email}` : ""}\n\nAgenda Veocasas CRM`,
      });
      if (ev?.id) await actualizarLead(lead.id, marcarSlotConGoogle({ ...lead, agenda: [...(lead.agenda || []), slot] }, slot.id, ev.id));
    } catch (e) { console.warn("No se pudo sincronizar con Google Calendar:", e); }
  };

  const hecho = async (it) => {
    if (it.tipo !== "slot") return;
    await actualizarLead(it.lead.id, marcarSlotHecho(it.lead, it.slotId));
    const slot = slotPorId(it.lead, it.slotId);
    if (slot?.googleEventId && tokenValido()) {
      try { await borrarEvento(slot.googleEventId); } catch (e) { console.warn("No se pudo borrar evento Google:", e); }
    }
  };

  const borrar = async (it) => {
    if (it.tipo !== "slot" || !window.confirm("¿Borrar este slot?")) return;
    const slot = slotPorId(it.lead, it.slotId);
    await actualizarLead(it.lead.id, borrarSlot(it.lead, it.slotId));
    if (slot?.googleEventId && tokenValido()) {
      try { await borrarEvento(slot.googleEventId); } catch (e) { console.warn("No se pudo borrar evento Google:", e); }
    }
  };

  const porVendedorHoy = esGerente ? VENDEDORES.map(v => ({
    vendedor: v,
    cuantos: agendaSemana(prospectos || [], lunes, v.id).length,
  })).filter(x => x.cuantos > 0) : [];

  return (
    <div style={{ padding: "1.5rem", maxWidth: 1100 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 800, color: C.black }}>Agenda semanal</div>
          <div style={{ fontSize: 12, color: C.gray500, marginTop: 2 }}>
            Prospectos a contactar entre lunes {fechaCorta(lunes)} y domingo. {esVendedor ? "Planificá los lunes qué contactos vas a hacer en la semana." : "Mirá la agenda consolidada del equipo."}
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Btn size="sm" onClick={() => setOffset(o => o - 1)}>← semana anterior</Btn>
          <Btn size="sm" variant={offset === 0 ? "primary" : "outline"} onClick={() => setOffset(0)}>Esta semana</Btn>
          <Btn size="sm" onClick={() => setOffset(o => o + 1)}>semana siguiente →</Btn>
        </div>
      </div>

      {esLunes() && esVendedor && offset === 0 && total === 0 && (
        <div style={{ padding: "12px 16px", background: "#FFFBEB", border: "1px solid #F5A623", borderRadius: 10, marginBottom: 14 }}>
          <strong style={{ color: "#6B4800", fontSize: 13 }}>⏰ Es lunes: planificá tu semana</strong>
          <div style={{ fontSize: 11, color: "#92400E", marginTop: 4 }}>
            Entrá a <strong>Inmobiliarias</strong> y agendá qué prospectos vas a contactar cada día. También podés agregar slots sueltos desde acá.
          </div>
        </div>
      )}

      {esGerente && (
        <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.gray500, textTransform: "uppercase", letterSpacing: 0.5 }}>Vendedor:</div>
          <select value={vendedor} onChange={e => setVendedor(e.target.value)} style={{ ...inp, width: "auto" }}>
            <option value="todos">Todos ({items.length})</option>
            {VENDEDORES.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
          {porVendedorHoy.length > 0 && vendedor === "todos" && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {porVendedorHoy.map(x => (
                <button key={x.vendedor.id} onClick={() => setVendedor(x.vendedor.id)} style={{ padding: "3px 10px", borderRadius: 14, border: `1px solid ${C.gray200}`, background: C.gray50, cursor: "pointer", fontSize: 11, fontFamily: "inherit" }}>
                  {x.vendedor.name} <strong style={{ color: C.red }}>{x.cuantos}</strong>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {total === 0 ? (
        <EmptyState icon="📅" title="Sin contactos agendados" desc="Agendá contactos desde las fichas de las inmobiliarias (en 'Volver a contactar el')." />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(260px,100%),1fr))", gap: 10 }}>
          {porDia.map(dia => (
            <Card key={dia.fecha} style={{ background: dia.fecha === hoyISO() ? "#FFFBEB" : "white", border: dia.fecha === hoyISO() ? "2px solid #F5A623" : `1px solid ${C.gray200}` }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: dia.fecha === hoyISO() ? "#92400E" : C.gray600, marginBottom: 8, textTransform: "uppercase", letterSpacing: 0.3 }}>
                {nombreDia(dia.fecha)} {dia.fecha === hoyISO() && "· HOY"}
              </div>
              {dia.items.length === 0 ? (
                <div style={{ fontSize: 11, color: C.gray400, padding: "4px 0" }}>Nada agendado</div>
              ) : dia.items.map((it, i) => <ItemSlot key={i} it={it} currentUser={currentUser} esGerente={esGerente} onHecho={() => hecho(it)} onBorrar={() => borrar(it)} />)}
            </Card>
          ))}
        </div>
      )}

      {elegidoSlot && <ModalNuevoSlot lead={elegidoSlot} onClose={() => setElegidoSlot(null)}
        onGuardar={async slot => {
          const limpio = { ...slot, id: crypto.randomUUID(), creado: new Date().toISOString() };
          await actualizarLead(elegidoSlot.id, agregarSlot(elegidoSlot, limpio));
          await sincronizarGoogle(elegidoSlot, limpio);
          setElegidoSlot(null);
        }} />}

      {/* Sincronización automática con Google Calendar */}
      <div style={{ marginTop: 20, padding: "12px 16px", background: C.gray50, borderRadius: 10, border: `1px solid ${C.gray200}` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div style={{ fontSize: 12, color: C.gray700 }}>
            <strong style={{ color: C.black }}>📅 Sincronización con Google Calendar</strong><br />
            {tokenValido()
              ? <>Al agendar un contacto nuevo se crea el evento en tu Google Calendar automáticamente. Al marcarlo como hecho o borrarlo, el evento se elimina.</>
              : <>Conectá tu cuenta para que los contactos agendados aparezcan automáticamente en tu Google Calendar personal.</>}
          </div>
          <ConectarGoogle />
        </div>
      </div>
    </div>
  );
}

function ItemSlot({ it, currentUser, esGerente, onHecho, onBorrar }) {
  const l = it.lead;
  const wa = numeroWhatsapp({ telefono: l.telefono }) ? linkWhatsapp(l, currentUser.id) : null;
  const calLink = linkCalendario({ nombre: l.nombre, fecha: it.fecha, telefono: l.telefono, nota: it.nota, vendedor: it.vendedor });
  return (
    <div style={{ padding: 10, borderRadius: 8, background: C.gray50, marginBottom: 6, border: `1px solid ${C.gray100}` }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: C.black, marginBottom: 2 }}>{l.nombre || "(sin nombre)"}</div>
      <div style={{ fontSize: 10, color: C.gray500, marginBottom: 6 }}>
        {it.canal && `${it.canal} · `}{esGerente && it.vendedor && `${nombreUsuario(it.vendedor)} · `}
        {it.tipo === "proximo_contacto" ? "próximo contacto" : "plan semanal"}
      </div>
      {it.nota && <div style={{ fontSize: 11, color: C.gray600, fontStyle: "italic", marginBottom: 6 }}>"{it.nota}"</div>}
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
        {wa && <a href={wa} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}><Btn size="sm" variant="success">WA</Btn></a>}
        {l.telefono && <a href={`tel:${String(l.telefono).replace(/[^\d+]/g, "")}`} style={{ textDecoration: "none" }}><Btn size="sm">Llamar</Btn></a>}
        <a href={calLink} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}><Btn size="sm">📅</Btn></a>
        {it.tipo === "slot" && <>
          <Btn size="sm" variant="success" onClick={onHecho}>✓</Btn>
          <Btn size="sm" onClick={onBorrar}>✕</Btn>
        </>}
      </div>
    </div>
  );
}

function ModalNuevoSlot({ lead, onClose, onGuardar }) {
  const [slot, setSlot] = useState({ fecha: hoyISO(), hora: "", canal: "WhatsApp", nota: "" });
  return (
    <Modal onClose={onClose} maxWidth={420}>
      <ModalHeader title={`Agendar contacto`} subtitle={lead.nombre} onClose={onClose} />
      <ModalBody>
        <Field label="Fecha"><input type="date" value={slot.fecha} min={hoyISO()} onChange={e => setSlot(s => ({ ...s, fecha: e.target.value }))} style={inp} /></Field>
        <div style={{ marginTop: 10 }}><Field label="Canal"><select value={slot.canal} onChange={e => setSlot(s => ({ ...s, canal: e.target.value }))} style={inp}>
          {["WhatsApp", "Llamada", "Email", "Visita"].map(c => <option key={c}>{c}</option>)}
        </select></Field></div>
        <div style={{ marginTop: 10 }}><Field label="Nota (opcional)"><input value={slot.nota} onChange={e => setSlot(s => ({ ...s, nota: e.target.value }))} style={inp} /></Field></div>
      </ModalBody>
      <ModalFooter>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" onClick={() => onGuardar(slot)}>Agendar</Btn>
      </ModalFooter>
    </Modal>
  );
}
