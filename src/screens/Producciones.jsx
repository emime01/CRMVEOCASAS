import { useState } from "react";
import { deleteItem } from "../firebase";
import { cerrarAutomaticas } from "../tareas";
import { C, USERS, CIUDADES } from "../constants";
import { Card, Btn, Badge, EmptyState, inp, Modal, ModalHeader, ModalBody } from "../components/UI";
import { sesionesDe, guardarSesiones, todasLasSesiones } from "../producciones";
import { tokenValido, crearEvento, actualizarEvento, borrarEvento } from "../google-calendar";
import ConectarGoogle from "../components/ConectarGoogle";

const getUser = id => USERS.find(u => u.id === id);
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const fechaLinda = iso => iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("es-UY", { weekday: "short", day: "numeric", month: "short" }) : "";

export default function Producciones({ currentUser, productions, setProductions }) {
  const [detalle, setDetalle] = useState(null);
  const [mes, setMes] = useState(() => { const d = new Date(); return { anio: d.getFullYear(), mes: d.getMonth() }; });
  const [sincronizando, setSincronizando] = useState(false);
  const esMarketing = currentUser.role === "marketing";
  const puedeEditar = esMarketing || currentUser.role === "vendedor";

  const list = currentUser.role === "vendedor" ? productions.filter(p => p.ejecutivo === currentUser.id) : productions;
  const sesiones = todasLasSesiones(list);
  const pendientes = sesiones.filter(x => !x.s.confirmado || !x.s.fecha)
    .sort((a, b) => (a.s.fecha || "9999").localeCompare(b.s.fecha || "9999") || String(a.p.cliente).localeCompare(String(b.p.cliente)));
  const coordinadas = sesiones.filter(x => x.s.confirmado && x.s.fecha).sort((a, b) => b.s.fecha.localeCompare(a.s.fecha));
  const sinFecha = pendientes.filter(x => !x.s.fecha).length;

  // Google Calendar: los eventos son de Marketing (quien coordina). Cada sesión guarda el id del evento y quién lo
  // creó; solo esa persona lo actualiza o lo borra.
  const sincronizar = async (p, s, i, q) => {
    if (!esMarketing || !tokenValido()) return s;
    if (s.googleEventId && s.googleEventPor !== currentUser.id) return s;
    try {
      if (!s.fecha) {
        if (s.googleEventId) await borrarEvento(s.googleEventId).catch(() => {});
        return { ...s, googleEventId: null, googleEventPor: null };
      }
      const vendedor = getUser(p.ejecutivo)?.name;
      const item = {
        fecha: s.fecha, hora: s.hora || null,
        resumen: `🎬 Producción ${p.cliente}${q > 1 ? ` (${i + 1}/${q})` : ""}`,
        descripcion: [s.ciudad && `Ciudad: ${s.ciudad}`, vendedor && `Vendedor: ${vendedor}`, s.comentario, s.confirmado ? "Confirmada" : "A confirmar", "", "Producciones — Veocasas CRM"].filter(x => x !== undefined && x !== false && x !== null).join("\n"),
      };
      if (s.googleEventId) { await actualizarEvento(s.googleEventId, item); return s; }
      const ev = await crearEvento(item);
      return { ...s, googleEventId: ev.id, googleEventPor: currentUser.id };
    } catch (e) {
      console.warn("Google Calendar:", e);
      return s;
    }
  };

  const cambiarSesion = async (p, i, cambios, { sync = true } = {}) => {
    const actual = productions.find(x => x.id === p.id) || p;
    const ses = sesionesDe(actual);
    const q = ses.length;
    let nueva = { ...ses[i], ...cambios };
    setProductions(prev => prev.map(x => x.id === p.id ? { ...x, sesiones: ses.map((s, k) => k === i ? nueva : s) } : x));
    if (sync) nueva = await sincronizar(actual, nueva, i, q);
    const lista = ses.map((s, k) => k === i ? nueva : s);
    const guardado = await guardarSesiones(actual, lista);
    setProductions(prev => prev.map(x => x.id === p.id ? { ...x, ...guardado } : x));
    if (guardado.confirmado && !actual.confirmado) cerrarAutomaticas("produccion", p.id, currentUser.id, "Producción confirmada").catch(console.error);
  };

  const borrar = async p => {
    const q = sesionesDe(p).length;
    if (!window.confirm(`¿Borrar ${q > 1 ? `las ${q} producciones` : "la producción"} de ${p.cliente}? No se puede deshacer; la venta no cambia.`)) return;
    for (const s of sesionesDe(p)) if (s.googleEventId && s.googleEventPor === currentUser.id && tokenValido()) await borrarEvento(s.googleEventId).catch(() => {});
    if (await deleteItem("producciones", p.id)) {
      setProductions(prev => prev.filter(x => x.id !== p.id));
      cerrarAutomaticas("produccion", p.id, currentUser.id, "Producción borrada").catch(console.error);
    } else window.alert("No se pudo borrar. Revisá la conexión y probá de nuevo.");
  };
  const puedeBorrar = p => ["marketing", "gerente"].includes(currentUser.role) || p.ejecutivo === currentUser.id;

  // Manda a Google las sesiones con fecha que todavía no tienen evento (por ejemplo, las coordinadas antes de conectar).
  const sincronizarTodo = async () => {
    setSincronizando(true);
    for (const { p, s, i } of sesiones) if (s.fecha && !s.googleEventId) await cambiarSesion(p, i, {});
    setSincronizando(false);
  };
  const sinEvento = esMarketing ? sesiones.filter(x => x.s.fecha && !x.s.googleEventId).length : 0;

  const titulo = esMarketing ? "Producciones" : currentUser.role === "vendedor" ? "Mis producciones" : "Producciones";

  return (
    <div style={{ padding: "1.5rem", maxWidth: 1000 }}>
      {detalle && <ModalDetalle x={detalle} onClose={() => setDetalle(null)} />}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 800, color: C.black }}>{titulo}</div>
          <div style={{ fontSize: 12, color: C.gray500, marginTop: 2 }}>
            Cada producción vendida tiene su propia fecha. {esMarketing ? "Asigná fecha a cada una y confirmala cuando quede coordinada." : "Marketing las confirma."}
          </div>
        </div>
        {esMarketing && (
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <ConectarGoogle compacto />
            {tokenValido() && sinEvento > 0 && <Btn size="sm" disabled={sincronizando} onClick={sincronizarTodo}>{sincronizando ? "Sincronizando…" : `Pasar ${sinEvento} a mi calendar`}</Btn>}
          </div>
        )}
      </div>

      {/* PENDIENTES */}
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 10 }}>
        <div style={{ fontWeight: 700, fontSize: 15, color: C.black }}>Pendientes de coordinar ({pendientes.length})</div>
        {sinFecha > 0 && <span style={{ fontSize: 12, color: C.red, fontWeight: 600 }}>{sinFecha} sin fecha</span>}
      </div>
      {!pendientes.length
        ? <EmptyState icon="✅" title="Nada pendiente" desc="Todas las producciones tienen fecha y están confirmadas." />
        : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 24 }}>
            {pendientes.map(x => (
              <FilaSesion key={`${x.p.id}_${x.i}`} x={x} puedeEditar={puedeEditar} esMarketing={esMarketing}
                onCambiar={(c, o) => cambiarSesion(x.p, x.i, c, o)} onBorrar={puedeBorrar(x.p) ? () => borrar(x.p) : null} />
            ))}
          </div>
        )}

      {/* CALENDARIO */}
      <Calendario sesiones={sesiones} mes={mes} setMes={setMes} onClick={setDetalle} />

      {/* COORDINADAS */}
      {coordinadas.length > 0 && (
        <details style={{ marginTop: 24 }}>
          <summary style={{ cursor: "pointer", fontWeight: 700, fontSize: 15, color: C.black }}>Coordinadas ({coordinadas.length})</summary>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 10 }}>
            {coordinadas.map(x => (
              <div key={`${x.p.id}_${x.i}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "8px 12px", background: C.greenLight, border: `1px solid ${C.green}`, borderRadius: 8, fontSize: 12 }}>
                <div>
                  <strong>{x.p.cliente}</strong>{x.q > 1 && <span style={{ color: C.gray500 }}> · {x.i + 1}/{x.q}</span>}
                  <span style={{ color: C.gray600 }}> · {fechaLinda(x.s.fecha)}{x.s.hora && ` ${x.s.hora}`}{x.s.ciudad && ` · 📍 ${x.s.ciudad}`}{x.s.comentario && ` · ${x.s.comentario}`}</span>
                  <span style={{ color: C.gray400 }}> · {getUser(x.p.ejecutivo)?.name}</span>
                  {x.s.googleEventId && <span title="En Google Calendar"> · 📅</span>}
                </div>
                {esMarketing && <button onClick={() => x.p && cambiarSesion(x.p, x.i, { confirmado: false }, { sync: true })} style={btnChico(C.blue)}>Reabrir</button>}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

const btnChico = color => ({ fontSize: 11, color, background: "none", border: `1px solid ${color}`, borderRadius: 6, cursor: "pointer", padding: "4px 9px", fontFamily: "inherit" });

function FilaSesion({ x, puedeEditar, esMarketing, onCambiar, onBorrar }) {
  const { p, s, i, q } = x;
  const [coment, setComent] = useState(s.comentario || "");
  const vend = getUser(p.ejecutivo)?.name;
  return (
    <Card style={{ border: `1px solid ${s.fecha ? C.amber : C.red}`, padding: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: puedeEditar ? 8 : 0 }}>
        <div>
          <span style={{ fontWeight: 700, fontSize: 13, color: C.black }}>{p.cliente}</span>
          {q > 1 && <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 700, color: C.red, background: C.redLight, padding: "2px 8px", borderRadius: 10 }}>Producción {i + 1} de {q}</span>}
          <div style={{ fontSize: 11, color: C.gray500, marginTop: 2 }}>{vend}{s.fecha ? ` · ${fechaLinda(s.fecha)}${s.hora ? ` ${s.hora}` : ""}` : " · sin fecha"}{s.googleEventId ? " · 📅 en calendar" : ""}</div>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <Badge color={s.fecha ? "amber" : "red"}>{s.fecha ? "A confirmar" : "Sin fecha"}</Badge>
          {esMarketing && <Btn size="sm" variant="primary" disabled={!s.fecha} onClick={() => onCambiar({ confirmado: true })}>Confirmar</Btn>}
          {onBorrar && i === 0 && <button onClick={onBorrar} title={q > 1 ? `Borra las ${q} producciones de ${p.cliente}` : "Borrar producción"} style={btnChico(C.red)}>Borrar</button>}
        </div>
      </div>
      {puedeEditar && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", borderTop: `1px solid ${C.gray100}`, paddingTop: 8 }}>
          <input type="date" value={s.fecha || ""} onChange={e => onCambiar({ fecha: e.target.value })} style={{ ...inp, width: 150, padding: "6px 10px", fontSize: 12 }} />
          <input type="time" value={s.hora || ""} onChange={e => onCambiar({ hora: e.target.value })} style={{ ...inp, width: 110, padding: "6px 10px", fontSize: 12 }} title="Hora (opcional)" />
          <select value={s.ciudad || ""} onChange={e => onCambiar({ ciudad: e.target.value }, { sync: !!s.fecha })} style={{ ...inp, width: "auto", padding: "6px 8px", fontSize: 12 }}>
            <option value="">Ciudad…</option>
            {CIUDADES.map(c => <option key={c}>{c}</option>)}
          </select>
          <input value={coment} onChange={e => setComent(e.target.value)} onBlur={() => coment !== (s.comentario || "") && onCambiar({ comentario: coment }, { sync: !!s.fecha })}
            style={{ ...inp, flex: 1, minWidth: 140, padding: "6px 10px", fontSize: 12 }} placeholder="Comentario (dirección, contacto, propiedades…)" />
        </div>
      )}
    </Card>
  );
}

function Calendario({ sesiones, mes, setMes, onClick }) {
  const { anio, mes: m } = mes;
  const diasMes = new Date(anio, m + 1, 0).getDate();
  const primer = new Date(anio, m, 1).getDay();
  const offset = primer === 0 ? 6 : primer - 1;
  const hoy = new Date();
  const clave = d => `${anio}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const mover = n => setMes(({ anio, mes }) => { const d = new Date(anio, mes + n, 1); return { anio: d.getFullYear(), mes: d.getMonth() }; });
  const delMes = sesiones.filter(x => x.s.fecha && x.s.fecha.startsWith(clave(1).slice(0, 7)));
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
        <div style={{ fontWeight: 700, fontSize: 15, color: C.black }}>Calendario — {MESES[m]} {anio}</div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <span style={{ fontSize: 11, color: C.gray500 }}>{delMes.filter(x => x.s.confirmado).length} confirmadas · {delMes.filter(x => !x.s.confirmado).length} a confirmar</span>
          <Btn size="sm" onClick={() => mover(-1)}>←</Btn>
          <Btn size="sm" onClick={() => mover(1)}>→</Btn>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 3 }}>
        {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => <div key={i} style={{ textAlign: "center", fontSize: 10, color: C.gray400, padding: "4px 0", fontWeight: 600 }}>{d}</div>)}
        {Array.from({ length: offset }, (_, i) => <div key={"e" + i} />)}
        {Array.from({ length: diasMes }, (_, i) => {
          const d = i + 1;
          const items = delMes.filter(x => x.s.fecha === clave(d));
          const esHoy = hoy.getFullYear() === anio && hoy.getMonth() === m && hoy.getDate() === d;
          return (
            <div key={d} style={{ minHeight: 64, borderRadius: 6, padding: 4, background: esHoy ? "#FEF3C7" : C.gray50, border: `1px solid ${esHoy ? "#F5A623" : C.gray100}`, overflow: "hidden" }}>
              <div style={{ fontSize: 11, fontWeight: esHoy ? 700 : 500, color: C.gray600, marginBottom: 2 }}>{d}</div>
              {items.slice(0, 3).map(x => (
                <div key={`${x.p.id}_${x.i}`} onClick={() => onClick(x)} title={`${x.p.cliente}${x.q > 1 ? ` (${x.i + 1}/${x.q})` : ""}`}
                  style={{ fontSize: 9, fontWeight: 600, marginBottom: 2, padding: "2px 4px", borderRadius: 4, cursor: "pointer", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                    background: x.s.confirmado ? C.red : C.white, color: x.s.confirmado ? C.white : C.red, border: `1px solid ${C.red}` }}>
                  {x.s.hora && `${x.s.hora} `}{x.p.cliente}
                </div>
              ))}
              {items.length > 3 && <div style={{ fontSize: 9, color: C.gray500 }}>+{items.length - 3}</div>}
            </div>
          );
        })}
      </div>
      <div style={{ fontSize: 10, color: C.gray500, marginTop: 6 }}>Rojo = confirmada · Borde rojo = con fecha, a confirmar</div>
    </div>
  );
}

function ModalDetalle({ x, onClose }) {
  const { p, s, i, q } = x;
  return (
    <Modal onClose={onClose} maxWidth={460}>
      <ModalHeader title={p.cliente} subtitle={q > 1 ? `Producción ${i + 1} de ${q}` : "Producción"} onClose={onClose} />
      <ModalBody>
        {[["Vendedor", getUser(p.ejecutivo)?.name], ["Fecha", fechaLinda(s.fecha)], ["Hora", s.hora || "—"], ["Ciudad", s.ciudad || "—"], ["Comentario", s.comentario || "—"], ["Estado", s.confirmado ? "Confirmada" : "A confirmar"], ["Google Calendar", s.googleEventId ? "Sí" : "No"]].map(([k, v]) => (
          <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "6px 0", borderBottom: `1px solid ${C.gray100}`, fontSize: 13 }}>
            <span style={{ color: C.gray500 }}>{k}</span>
            <span style={{ fontWeight: 600, color: C.black, textAlign: "right" }}>{v}</span>
          </div>
        ))}
      </ModalBody>
    </Modal>
  );
}
