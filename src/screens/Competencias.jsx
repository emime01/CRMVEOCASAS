import { useEffect, useState } from "react";
import { C, USERS } from "../constants";
import { fmtMoneda } from "../moneda";
import { Card, Btn, Badge, Field, Grid2, Modal, ModalHeader, ModalBody, ModalFooter, EmptyState, inp } from "../components/UI";
import { getAll } from "../firebase";
import { COMPETIDORES, CATEGORIAS, nuevoRegistro, guardarCompetencia, eliminarCompetencia, extraerConIA } from "../competencias";
import { iaConfigurada } from "../ia";

const nombre = id => USERS.find(u => u.id === id)?.name || id;

export default function Competencias({ currentUser }) {
  const [lista, setLista] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [form, setForm] = useState(null);
  const [filtro, setFiltro] = useState("todos");
  const [iaOk, setIaOk] = useState(false);

  useEffect(() => { (async () => {
    const [items, ok] = await Promise.all([getAll("competencias", "fecha"), iaConfigurada()]);
    setLista(items || []);
    setIaOk(ok);
    setCargando(false);
  })(); }, []);

  const puedeEditar = ["gerente", "marketing"].includes(currentUser.role);
  const filtradas = lista.filter(r => filtro === "todos" || r.competidor === filtro).sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));

  const eliminar = async id => {
    if (!window.confirm("¿Eliminar este registro?")) return;
    await eliminarCompetencia(id);
    setLista(l => l.filter(x => x.id !== id));
  };

  const abrirManual = () => setForm({ ...nuevoRegistro(currentUser.id), modo: "manual" });
  const abrirIA = () => setForm({ ...nuevoRegistro(currentUser.id), modo: "ia" });

  const guardar = async datos => {
    const { modo, ...limpio } = datos;
    const guardado = await guardarCompetencia(limpio);
    if (guardado) setLista(l => [guardado, ...l]);
    setForm(null);
  };

  return (
    <div style={{ padding: "1.5rem", maxWidth: 1000 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 800, color: C.black }}>Competencias</div>
          <div style={{ fontSize: 12, color: C.gray500, marginTop: 2 }}>
            Qué está ofreciendo la competencia: planes, precios y productos. Lo usamos para ajustar propuesta y comunicar diferenciales.
          </div>
        </div>
        {puedeEditar && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Btn onClick={abrirManual}>+ Agregar</Btn>
            <Btn variant="primary" onClick={abrirIA} title={iaOk ? "Pegá un texto y la IA lo estructura" : "Primero hay que cargar la API key en Configuración IA"}>
              ✨ Agregar con IA
            </Btn>
          </div>
        )}
      </div>

      {!iaOk && puedeEditar && (
        <div style={{ padding: "10px 14px", background: "#FFF8E1", border: "1px solid #F5A623", borderRadius: 8, fontSize: 12, color: "#6B4800", marginBottom: 14 }}>
          IA no configurada. El botón "Agregar con IA" te va a pedir que admin cargue la API key de Anthropic en <strong>Configuración IA</strong>.
        </div>
      )}

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
        <Btn size="sm" variant={filtro === "todos" ? "primary" : "outline"} onClick={() => setFiltro("todos")}>Todos ({lista.length})</Btn>
        {COMPETIDORES.map(c => {
          const n = lista.filter(r => r.competidor === c).length;
          if (!n) return null;
          return <Btn key={c} size="sm" variant={filtro === c ? "primary" : "outline"} onClick={() => setFiltro(c)}>{c} ({n})</Btn>;
        })}
      </div>

      {cargando ? <div style={{ color: C.gray500 }}>Cargando…</div>
        : !filtradas.length ? <EmptyState icon="🔍" title="Sin registros" desc="Agregá el primero con “+ Agregar” o pegá un texto y usá la IA." />
          : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(300px,100%),1fr))", gap: 12 }}>
              {filtradas.map(r => (
                <Card key={r.id}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <Badge color="red">{r.competidor}</Badge>
                      <Badge color="gray">{r.categoria}</Badge>
                      {r.extraido_por_ia && <span title="Estructurado por IA" style={{ fontSize: 11 }}>✨</span>}
                    </div>
                    <div style={{ fontSize: 11, color: C.gray500 }}>{r.fecha}</div>
                  </div>
                  <div style={{ fontWeight: 700, color: C.black, fontSize: 14, marginBottom: 4 }}>{r.producto || "—"}</div>
                  {r.precio > 0 && <div style={{ fontWeight: 700, color: C.red, fontSize: 15, marginBottom: 6 }}>{fmtMoneda(r.precio, r.moneda || "UYU")}</div>}
                  {r.detalle && <div style={{ fontSize: 12, color: C.gray700, marginBottom: 6 }}>{r.detalle}</div>}
                  {r.notas && <div style={{ fontSize: 11, color: C.gray500, fontStyle: "italic", marginBottom: 6 }}>{r.notas}</div>}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, fontSize: 10, color: C.gray400 }}>
                    <span>Por {nombre(r.creado_por)}</span>
                    {r.fuente_url && <a href={r.fuente_url} target="_blank" rel="noreferrer" style={{ color: C.red }}>fuente ↗</a>}
                    {puedeEditar && <button onClick={() => eliminar(r.id)} style={{ background: "none", border: "none", color: C.gray400, cursor: "pointer", fontSize: 13 }}>🗑</button>}
                  </div>
                </Card>
              ))}
            </div>
          )}

      {form && (form.modo === "ia"
        ? <ModalIA form={form} setForm={setForm} onGuardar={guardar} onClose={() => setForm(null)} />
        : <ModalManual form={form} setForm={setForm} onGuardar={guardar} onClose={() => setForm(null)} />)}
    </div>
  );
}

function ModalManual({ form, setForm, onGuardar, onClose }) {
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));
  const [guardando, setGuardando] = useState(false);
  return (
    <Modal onClose={onClose} maxWidth={560}>
      <ModalHeader title="Agregar competencia" subtitle="Ingresá los datos del producto o plan observado" onClose={onClose} />
      <ModalBody>
        <Grid2>
          <Field label="Competidor">
            <select value={form.competidor} onChange={set("competidor")} style={inp}>{COMPETIDORES.map(c => <option key={c}>{c}</option>)}</select>
          </Field>
          <Field label="Categoría">
            <select value={form.categoria} onChange={set("categoria")} style={inp}>{CATEGORIAS.map(c => <option key={c}>{c}</option>)}</select>
          </Field>
          <Field label="Producto / Plan"><input value={form.producto} onChange={set("producto")} style={inp} placeholder="Ej: Plan Plus"/></Field>
          <Field label="Fecha"><input type="date" value={form.fecha} onChange={set("fecha")} style={inp} /></Field>
          <Field label="Precio">
            <input type="text" inputMode="numeric" value={form.precio} onChange={e => setForm(f => ({ ...f, precio: e.target.value.replace(/[^\d.]/g, "") }))} style={inp} placeholder="0" />
          </Field>
          <Field label="Moneda">
            <select value={form.moneda} onChange={set("moneda")} style={inp}><option value="UYU">UYU</option><option value="USD">USD</option></select>
          </Field>
        </Grid2>
        <div style={{ marginTop: 10 }}>
          <Field label="Detalle"><textarea value={form.detalle} onChange={set("detalle")} rows={2} style={{ ...inp, resize: "vertical" }} placeholder="Qué incluye, cantidad, duración…" /></Field>
        </div>
        <div style={{ marginTop: 10 }}>
          <Field label="Fuente (URL opcional)"><input value={form.fuente_url} onChange={set("fuente_url")} style={inp} placeholder="https://…" /></Field>
        </div>
        <div style={{ marginTop: 10 }}>
          <Field label="Notas"><textarea value={form.notas} onChange={set("notas")} rows={2} style={{ ...inp, resize: "vertical" }} placeholder="Observaciones…" /></Field>
        </div>
      </ModalBody>
      <ModalFooter>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" disabled={guardando || !form.producto} onClick={async () => { setGuardando(true); await onGuardar(form); }}>Guardar</Btn>
      </ModalFooter>
    </Modal>
  );
}

function ModalIA({ form, setForm, onGuardar, onClose }) {
  const [paso, setPaso] = useState("texto"); // texto → preview
  const [texto, setTexto] = useState("");
  const [url, setUrl] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  const extraer = async () => {
    if (!texto.trim()) return;
    setCargando(true); setError("");
    try {
      const datos = await extraerConIA(texto, url);
      setForm(f => ({ ...f, ...datos, fuente_url: url || f.fuente_url, fuente_texto: texto.slice(0, 2000), extraido_por_ia: true }));
      setPaso("preview");
    } catch (e) { setError(e.message || String(e)); }
    setCargando(false);
  };

  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));
  const [guardando, setGuardando] = useState(false);

  return (
    <Modal onClose={onClose} maxWidth={620}>
      <ModalHeader title={paso === "texto" ? "Agregar con IA" : "Revisar y guardar"}
        subtitle={paso === "texto" ? "Pegá el texto o descripción de la oferta; la IA la estructura." : "Revisá antes de guardar"} onClose={onClose} />
      <ModalBody>
        {paso === "texto" ? (
          <>
            <Field label="URL de la fuente (opcional)">
              <input value={url} onChange={e => setUrl(e.target.value)} style={inp} placeholder="https://infocasas.com.uy/…" />
            </Field>
            <div style={{ marginTop: 12 }}>
              <Field label="Texto a analizar" hint="Pegá el contenido copiado del sitio, captura de pantalla con OCR, email o anuncio.">
                <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={8} style={{ ...inp, resize: "vertical" }} placeholder="Ej: &quot;Plan Plus de Infocasas: $1.500 por mes, 10 publicaciones destacadas, estadísticas premium…&quot;" />
              </Field>
            </div>
            {error && <div style={{ marginTop: 10, color: C.red, fontSize: 12 }}>{error}</div>}
          </>
        ) : (
          <>
            <Grid2>
              <Field label="Competidor"><select value={form.competidor} onChange={set("competidor")} style={inp}>{COMPETIDORES.map(c => <option key={c}>{c}</option>)}</select></Field>
              <Field label="Categoría"><select value={form.categoria} onChange={set("categoria")} style={inp}>{CATEGORIAS.map(c => <option key={c}>{c}</option>)}</select></Field>
              <Field label="Producto / Plan"><input value={form.producto} onChange={set("producto")} style={inp} /></Field>
              <Field label="Fecha"><input type="date" value={form.fecha} onChange={set("fecha")} style={inp} /></Field>
              <Field label="Precio">
                <input type="text" inputMode="numeric" value={form.precio} onChange={e => setForm(f => ({ ...f, precio: e.target.value.replace(/[^\d.]/g, "") }))} style={inp} />
              </Field>
              <Field label="Moneda"><select value={form.moneda} onChange={set("moneda")} style={inp}><option value="UYU">UYU</option><option value="USD">USD</option></select></Field>
            </Grid2>
            <div style={{ marginTop: 10 }}>
              <Field label="Detalle"><textarea value={form.detalle} onChange={set("detalle")} rows={2} style={{ ...inp, resize: "vertical" }} /></Field>
            </div>
            <div style={{ marginTop: 10 }}>
              <Field label="Notas"><textarea value={form.notas} onChange={set("notas")} rows={2} style={{ ...inp, resize: "vertical" }} /></Field>
            </div>
            <div style={{ marginTop: 8, fontSize: 11, color: C.gray500 }}>✨ Extraído por IA — revisá antes de guardar.</div>
          </>
        )}
      </ModalBody>
      <ModalFooter>
        <Btn onClick={onClose}>Cancelar</Btn>
        {paso === "texto"
          ? <Btn variant="primary" disabled={cargando || !texto.trim()} onClick={extraer}>{cargando ? "Procesando…" : "Analizar con IA"}</Btn>
          : <Btn variant="primary" disabled={guardando || !form.producto} onClick={async () => { setGuardando(true); await onGuardar(form); }}>Guardar</Btn>}
      </ModalFooter>
    </Modal>
  );
}
