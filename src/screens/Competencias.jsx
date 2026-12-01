import { useEffect, useState } from "react";
import { C, USERS } from "../constants";
import { fmtMoneda } from "../moneda";
import { Card, Btn, Badge, Field, Grid2, Modal, ModalHeader, ModalBody, ModalFooter, EmptyState, inp } from "../components/UI";
import { getAll } from "../firebase";
import { COMPETIDORES, CATEGORIAS, nuevoRegistro, guardarCompetencia, eliminarCompetencia, extraerConIA } from "../competencias";
import { PORTALES, INVESTIGACIONES, FILTROS_AMPLIACION, investigar, compararConClientes, guardarInforme, listarInformes, eliminarInforme, fusionarListas } from "../inteligencia";
import { portalesUniverso, cruzarConClientes, resumenUniverso, ESTADOS_UNIVERSO } from "../universo-competencia";
import { exportarPDF } from "../exportar-informe";
import { iaConfigurada } from "../ia";

const nombre = id => USERS.find(u => u.id === id)?.name || id;

// Render de Markdown simple (##, ###, -, *, 1.) para el detalle del informe.
function MarkdownSimple({ texto }) {
  const lineas = (texto || "").split("\n");
  const out = [];
  let lista = [], tipoLista = null;
  const flush = () => {
    if (!lista.length) return;
    const Tag = tipoLista === "ol" ? "ol" : "ul";
    out.push(<Tag key={"l" + out.length} style={{ margin: "4px 0 10px", paddingLeft: 22 }}>
      {lista.map((l, i) => <li key={i} style={{ marginBottom: 3 }} dangerouslySetInnerHTML={{ __html: l.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>") }} />)}
    </Tag>);
    lista = []; tipoLista = null;
  };
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    if (/^\s*### /.test(l))      { flush(); out.push(<div key={i} style={{ fontSize: 12, fontWeight: 700, color: C.red, textTransform: "uppercase", letterSpacing: 0.5, marginTop: 12, marginBottom: 4 }}>{l.replace(/^\s*### /, "")}</div>); }
    else if (/^\s*## /.test(l))  { flush(); out.push(<div key={i} style={{ fontSize: 14, fontWeight: 700, color: C.black, marginTop: 14, marginBottom: 6, borderBottom: `1px solid ${C.gray200}`, paddingBottom: 4 }}>{l.replace(/^\s*## /, "")}</div>); }
    else if (/^\s*# /.test(l))   { flush(); out.push(<div key={i} style={{ fontSize: 15, fontWeight: 800, color: C.black, marginTop: 14, marginBottom: 6 }}>{l.replace(/^\s*# /, "")}</div>); }
    else if (/^\s*\d+[.)] /.test(l)) { if (tipoLista && tipoLista !== "ol") flush(); tipoLista = "ol"; lista.push(l.replace(/^\s*\d+[.)] /, "")); }
    else if (/^\s*[-*] /.test(l))    { if (tipoLista && tipoLista !== "ul") flush(); tipoLista = "ul"; lista.push(l.replace(/^\s*[-*] /, "")); }
    else if (l.trim())           { flush(); out.push(<p key={i} style={{ margin: "4px 0 8px" }} dangerouslySetInnerHTML={{ __html: l.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>") }} />); }
    else                         { flush(); }
  }
  flush();
  return <>{out}</>;
}

export default function Competencias({ currentUser, prospectos, cargarInmobiliarias, sales }) {
  const [tab, setTab] = useState("universo");
  const [iaOk, setIaOk] = useState(false);
  useEffect(() => { iaConfigurada().then(setIaOk); }, []);
  useEffect(() => { if (!prospectos && cargarInmobiliarias) cargarInmobiliarias(); }, []);

  return (
    <div style={{ padding: "1.5rem", maxWidth: 1000 }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: C.black }}>Competencia</div>
        <div style={{ fontSize: 12, color: C.gray500, marginTop: 2 }}>
          Inteligencia sobre portales e inmobiliarias de Uruguay: InfoCasas, Mercado Libre, Gallito, Casas y Más, El País.
        </div>
      </div>

      <div style={{ display: "flex", gap: 2, borderBottom: `1px solid ${C.gray200}`, marginBottom: 18, flexWrap: "wrap" }}>
        {[
          { id: "universo",   label: "🌐 Universo de portales" },
          { id: "investigar", label: "✨ Investigar con IA" },
          { id: "informes",   label: "Informes guardados" },
          { id: "registros",  label: "Registros manuales" },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            style={{ padding: "10px 16px", border: "none", background: "none", fontSize: 13, fontWeight: tab === t.id ? 700 : 500, color: tab === t.id ? C.red : C.gray500, borderBottom: `2px solid ${tab === t.id ? C.red : "transparent"}`, cursor: "pointer" }}>
            {t.label}
          </button>
        ))}
      </div>

      {!iaOk && tab !== "registros" && (
        <div style={{ padding: "10px 14px", background: "#FFF8E1", border: "1px solid #F5A623", borderRadius: 8, fontSize: 12, color: "#6B4800", marginBottom: 14 }}>
          IA no configurada. Pedile a admin/gerencia que cargue la API key en <strong>Configuración IA</strong> para poder investigar.
        </div>
      )}

      {tab === "universo" && <Universo prospectos={prospectos || []} sales={sales || []} />}
      {tab === "investigar" && <Investigar currentUser={currentUser} prospectos={prospectos || []} iaOk={iaOk} />}
      {tab === "informes" && <Informes currentUser={currentUser} prospectos={prospectos || []} />}
      {tab === "registros" && <Registros currentUser={currentUser} />}
    </div>
  );
}

// ─── UNIVERSO DE PORTALES (datos precargados) ────────────────────────
function Universo({ prospectos, sales }) {
  const [portalId, setPortalId] = useState("infocasas");
  const [filtro, setFiltro] = useState("todos");
  const [busqueda, setBusqueda] = useState("");
  const resumen = resumenUniverso(prospectos, sales);
  const portales = portalesUniverso();
  const portal = portales.find(p => p.id === portalId) || portales[0];
  const cruce = cruzarConClientes(portal, prospectos, sales);
  const filtrada = cruce.filter(c => {
    if (filtro !== "todos" && c.estado !== filtro) return false;
    if (busqueda && !c.nombre.toLowerCase().includes(busqueda.toLowerCase())) return false;
    return true;
  });

  const cuentaPorEstado = e => cruce.filter(c => c.estado === e).length;
  const ordenEstados = ["cliente", "ex_cliente", "prospecto", "no_interesada", "lead_externo"];

  const exportarUniverso = () => {
    const leads = cruce.filter(c => c.estado === "lead_externo");
    const data = {
      titulo: `Universo de ${portal.nombre} — ${cruce.length} inmobiliarias`,
      inmobiliariasUnicas: cruce.map(c => c.nombre),
      comparadas: cruce.map(c => ({ nombre: c.nombre, cliente: c.estado === "cliente", matchCon: c.matchCon })),
      ultimoTexto: `**${cruce.length}** inmobiliarias detectadas en ${portal.nombre}.

${ordenEstados.map(e => `- **${ESTADOS_UNIVERSO[e].label}**: ${cuentaPorEstado(e)}`).join("\n")}

Fuente: ${portal.url}
Extraído el ${new Date(portal.fecha_extraccion).toLocaleDateString("es-UY", { day: "numeric", month: "long", year: "numeric" })}.`,
      fuentes: [{ url: portal.url, titulo: `${portal.nombre} — Directorio de inmobiliarias` }],
      creado_el: new Date().toISOString(),
    };
    exportarPDF(data);
  };

  return (
    <div>
      {/* Cards por portal */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(240px,100%),1fr))", gap: 10, marginBottom: 18 }}>
        {resumen.map(r => (
          <button key={r.id} onClick={() => setPortalId(r.id)}
            style={{
              textAlign: "left", padding: 14, borderRadius: 10, cursor: "pointer",
              border: `2px solid ${portalId === r.id ? C.red : C.gray200}`,
              background: portalId === r.id ? "#FFF6F7" : "white",
              fontFamily: "inherit",
            }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: r.color, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 }}>{r.nombre}</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: C.black }}>{r.total}</div>
            <div style={{ fontSize: 11, color: C.gray500, marginBottom: 6 }}>inmobiliarias detectadas</div>
            <div style={{ fontSize: 11, lineHeight: 1.5 }}>
              <div><span style={{ color: ESTADOS_UNIVERSO.lead_externo.color, fontWeight: 700 }}>{r.leads}</span> <span style={{ color: C.gray500 }}>leads a prospectar</span></div>
              <div><span style={{ color: ESTADOS_UNIVERSO.cliente.color, fontWeight: 700 }}>{r.clientes}</span> <span style={{ color: C.gray500 }}>clientes activos</span> · <span style={{ color: ESTADOS_UNIVERSO.prospecto.color, fontWeight: 700 }}>{r.prospectos}</span> <span style={{ color: C.gray500 }}>prospectos</span></div>
              {r.ex_clientes > 0 && <div><span style={{ color: ESTADOS_UNIVERSO.ex_cliente.color, fontWeight: 700 }}>{r.ex_clientes}</span> <span style={{ color: C.gray500 }}>ex clientes</span></div>}
            </div>
          </button>
        ))}
      </div>

      {/* Nota sobre clasificación */}
      <div style={{ padding: "10px 14px", background: "#F0F9FF", border: "1px solid #60A5FA", borderRadius: 8, fontSize: 11, color: "#0369A1", marginBottom: 14, lineHeight: 1.5 }}>
        Base del directorio público de <strong>{portal.nombre}</strong> extraída el {new Date(portal.fecha_extraccion).toLocaleDateString("es-UY", { day: "numeric", month: "long" })}. Cruzada contra tus prospectos y ventas: <strong>Cliente</strong> = venta vigente; <strong>Ex cliente</strong> = venta vencida; <strong>Prospecto</strong> = está en tu base pero sin venta; <strong>Lead</strong> = no está en tu base.
      </div>

      {/* Toolbar */}
      <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap", alignItems: "center" }}>
        <input placeholder="Buscar por nombre…" value={busqueda} onChange={e => setBusqueda(e.target.value)} style={{ ...inp, width: 220 }} />
        <Btn size="sm" variant={filtro === "todos" ? "primary" : "outline"} onClick={() => setFiltro("todos")}>Todos ({cruce.length})</Btn>
        {ordenEstados.map(e => {
          const n = cuentaPorEstado(e);
          if (!n) return null;
          const cfg = ESTADOS_UNIVERSO[e];
          return (
            <button key={e} onClick={() => setFiltro(e)}
              style={{
                padding: "5px 12px", borderRadius: 16, fontSize: 11, fontWeight: 600,
                background: filtro === e ? cfg.color : cfg.bg,
                color: filtro === e ? "white" : cfg.color,
                border: `1px solid ${cfg.color}`,
                cursor: "pointer", fontFamily: "inherit",
              }}>
              {cfg.chip} ({n})
            </button>
          );
        })}
        <div style={{ flex: 1 }} />
        <Btn size="sm" onClick={exportarUniverso}>📄 PDF</Btn>
      </div>

      {/* Lista */}
      <div style={{ background: C.white, border: `1px solid ${C.gray200}`, borderRadius: 10, overflow: "hidden" }}>
        <div style={{ maxHeight: 520, overflowY: "auto" }}>
          {filtrada.length === 0
            ? <div style={{ padding: 24, textAlign: "center", color: C.gray500 }}>Sin resultados</div>
            : filtrada.map((c, i) => {
              const cfg = ESTADOS_UNIVERSO[c.estado];
              return (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", borderBottom: i < filtrada.length - 1 ? `1px solid ${C.gray100}` : "none", background: cfg.bg }}>
                  <span style={{ flex: 1, fontSize: 13, color: C.black, fontWeight: c.estado === "lead_externo" ? 600 : 500 }}>{c.nombre}</span>
                  {c.ventasCount > 0 && <span style={{ fontSize: 10, color: C.gray500 }}>{c.ventasCount} venta{c.ventasCount !== 1 ? "s" : ""}</span>}
                  <span style={{ fontSize: 10, color: cfg.color, fontWeight: 700, padding: "2px 10px", borderRadius: 10, background: "white", border: `1px solid ${cfg.color}` }}>
                    {cfg.chip}
                  </span>
                  {c.url && <a href={c.url} target="_blank" rel="noreferrer" style={{ color: C.gray400, textDecoration: "none", fontSize: 12 }}>↗</a>}
                </div>
              );
            })}
        </div>
      </div>
      {cruce.length > 0 && (
        <div style={{ marginTop: 10, fontSize: 11, color: C.gray500, textAlign: "right" }}>
          Mostrando {filtrada.length} de {cruce.length} · fuente: <a href={portal.url} target="_blank" rel="noreferrer" style={{ color: C.red }}>{portal.url}</a>
        </div>
      )}
    </div>
  );
}

// ─── INVESTIGAR ─────────────────────────────────────────────────────
function Investigar({ currentUser, prospectos, iaOk }) {
  const [elegida, setElegida] = useState(INVESTIGACIONES[0]);
  const [portalId, setPortalId] = useState("infocasas");
  const [textoLibre, setTextoLibre] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [sesion, setSesion] = useState(null); // {titulo, pasadas[], inmobiliariasUnicas[], fuentes[], ultimoTexto, filtroUsado}
  const [guardado, setGuardado] = useState(false);
  const [filtroActivo, setFiltroActivo] = useState("");

  const portal = PORTALES.find(p => p.id === portalId) || PORTALES[0];

  const nuevaSesion = () => { setSesion(null); setGuardado(false); setFiltroActivo(""); setError(""); };

  const correr = async ({ ampliar = false, filtro = "" } = {}) => {
    setCargando(true); setError(""); setGuardado(false);
    try {
      const yaEncontradas = ampliar ? (sesion?.inmobiliariasUnicas || []) : [];
      const prompt = elegida.prompt(elegida.pideTexto ? { texto: textoLibre } : portal);
      if (!prompt.trim()) throw new Error("Escribí tu consulta.");
      const r = await investigar({ prompt }, { yaEncontradas, filtro });
      setSesion(prev => {
        const pasadas = [...(prev?.pasadas || []), { filtro: filtro || "primera pasada", texto: r.texto, fuentes: r.fuentes, nuevas: r.inmobiliarias.length, timestamp: new Date().toISOString() }];
        const todasLasListas = pasadas.map(p => []).concat([prev?.inmobiliariasUnicas || [], r.inmobiliarias]);
        const unicas = fusionarListas([prev?.inmobiliariasUnicas || [], r.inmobiliarias]);
        const todasFuentes = [...(prev?.fuentes || []), ...(r.fuentes || [])];
        // dedup fuentes por URL
        const vistosFu = new Set();
        const fuentesUnicas = todasFuentes.filter(f => { if (vistosFu.has(f.url)) return false; vistosFu.add(f.url); return true; });
        return {
          titulo: prev?.titulo || `${elegida.titulo}${elegida.pideportal ? ` — ${portal.nombre}` : ""}`,
          pasadas,
          inmobiliariasUnicas: unicas,
          fuentes: fuentesUnicas,
          ultimoTexto: r.texto,
        };
      });
    } catch (e) { setError(e.message || String(e)); }
    setCargando(false);
  };

  const comparadas = sesion ? compararConClientes(sesion.inmobiliariasUnicas, prospectos) : [];

  const guardar = async () => {
    if (!sesion) return;
    const limpio = {
      titulo: sesion.titulo,
      investigacion: elegida.id,
      portal: elegida.pideportal ? portal.id : null,
      consulta: elegida.pideTexto ? textoLibre : null,
      pasadas: sesion.pasadas,
      texto: sesion.ultimoTexto,
      fuentes: sesion.fuentes,
      inmobiliarias: sesion.inmobiliariasUnicas,
      comparadas,
      creado_por: currentUser.id,
    };
    await guardarInforme(limpio);
    setGuardado(true);
  };

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(260px,100%),1fr))", gap: 10, marginBottom: 16 }}>
        {INVESTIGACIONES.map(inv => (
          <button key={inv.id} onClick={() => setElegida(inv)}
            style={{
              textAlign: "left", padding: 14, borderRadius: 10, cursor: "pointer",
              border: `2px solid ${elegida.id === inv.id ? C.red : C.gray200}`,
              background: elegida.id === inv.id ? "#FFF6F7" : "white",
              fontFamily: "inherit",
            }}>
            <div style={{ fontWeight: 700, color: C.black, fontSize: 13, marginBottom: 4 }}>{inv.titulo}</div>
            <div style={{ fontSize: 11, color: C.gray500, lineHeight: 1.4 }}>{inv.descripcion}</div>
          </button>
        ))}
      </div>

      <Card style={{ marginBottom: 16 }}>
        {elegida.pideportal && (
          <Field label="Portal">
            <select value={portalId} onChange={e => { setPortalId(e.target.value); nuevaSesion(); }} style={inp} disabled={!!sesion}>
              {PORTALES.map(p => <option key={p.id} value={p.id}>{p.nombre} · {p.dominio}</option>)}
            </select>
          </Field>
        )}
        {elegida.pideTexto && (
          <Field label="Tu pregunta" hint="En lenguaje natural. Ej: '¿Qué funcionalidades nuevas lanzó InfoCasas este año?'">
            <textarea value={textoLibre} onChange={e => setTextoLibre(e.target.value)} rows={3}
              style={{ ...inp, resize: "vertical" }} placeholder="Ej: ¿qué planes premium tienen las inmobiliarias boutique en Gallito?" disabled={!!sesion} />
          </Field>
        )}
        <div style={{ marginTop: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
          {!sesion && <Btn variant="primary" disabled={!iaOk || cargando || (elegida.pideTexto && !textoLibre.trim())} onClick={() => correr()}>
            {cargando ? "Investigando… (puede tardar 20-60s)" : "🔎 Investigar"}
          </Btn>}
          {sesion && <Btn onClick={nuevaSesion}>Nueva búsqueda</Btn>}
        </div>
        {error && <div style={{ marginTop: 10, color: C.red, fontSize: 12 }}>{error}</div>}
      </Card>

      {sesion && (
        <>
          <ResultadoAcumulado sesion={sesion} comparadas={comparadas} guardar={guardar} guardado={guardado} />
          {elegida.multipasada && (
            <Card style={{ marginTop: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.black, marginBottom: 4 }}>Ampliar búsqueda</div>
              <div style={{ fontSize: 11, color: C.gray500, marginBottom: 10 }}>
                Hacé pasadas sucesivas para traer más inmobiliarias. Cada pasada excluye las ya encontradas y suma lo nuevo.
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
                <Btn size="sm" variant="primary" disabled={cargando || !iaOk} onClick={() => correr({ ampliar: true, filtro: "inmobiliarias no listadas antes, cualquier zona" })}>
                  {cargando ? "Buscando…" : "🔄 Buscar más (sin filtro)"}
                </Btn>
                {FILTROS_AMPLIACION.map(f => (
                  <Btn key={f.id} size="sm" disabled={cargando || !iaOk} onClick={() => { setFiltroActivo(f.id); correr({ ampliar: true, filtro: f.texto }); }}>
                    {filtroActivo === f.id && cargando ? "…" : f.label}
                  </Btn>
                ))}
              </div>
              <Field label="Foco personalizado (opcional)" hint="Ej: 'barrio Pocitos', 'inmobiliarias que solo alquilan temporarios', 'letra B'">
                <input placeholder="Pasá un criterio y hacé una pasada focal" style={inp}
                  onKeyDown={e => { if (e.key === "Enter" && e.currentTarget.value.trim()) { correr({ ampliar: true, filtro: e.currentTarget.value.trim() }); e.currentTarget.value = ""; } }} />
              </Field>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function ResultadoAcumulado({ sesion, comparadas, guardar, guardado }) {
  const noClientes = comparadas.filter(c => !c.cliente);
  const clientes = comparadas.filter(c => c.cliente);
  const totalPasadas = sesion.pasadas.length;
  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: 15, color: C.black }}>{sesion.titulo}</div>
          <div style={{ fontSize: 11, color: C.gray500 }}>
            {totalPasadas} pasada{totalPasadas !== 1 ? "s" : ""} · <strong>{sesion.inmobiliariasUnicas.length}</strong> inmobiliarias únicas acumuladas
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Btn size="sm" onClick={() => exportarPDF({ titulo: sesion.titulo, inmobiliariasUnicas: sesion.inmobiliariasUnicas, ultimoTexto: sesion.ultimoTexto, fuentes: sesion.fuentes, pasadas: sesion.pasadas, comparadas })}>📄 PDF</Btn>
          {guardar && (guardado
            ? <Badge color="green">Guardado ✓</Badge>
            : <Btn size="sm" onClick={guardar}>💾 Guardar informe</Btn>)}
        </div>
      </div>

      {comparadas.length > 0 && (
        <div style={{ marginBottom: 14, padding: "10px 14px", background: C.gray50, borderRadius: 8 }}>
          <div style={{ fontWeight: 700, fontSize: 13, color: C.black, marginBottom: 8 }}>
            {comparadas.length} detectadas · <span style={{ color: C.red }}>{noClientes.length} NO son clientes</span> · <span style={{ color: "#10B981" }}>{clientes.length} ya son clientes</span>
          </div>
          {noClientes.length > 0 && (
            <>
              <div style={{ fontSize: 11, fontWeight: 600, color: C.red, marginTop: 6, marginBottom: 4 }}>POTENCIALES LEADS (no están en tu base)</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 6 }}>
                {noClientes.map((c, i) => (
                  <span key={i} style={{ padding: "3px 10px", borderRadius: 14, fontSize: 11, background: "#FEE5E8", border: `1px solid ${C.red}`, color: C.red, fontWeight: 600 }}>{c.nombre}</span>
                ))}
              </div>
            </>
          )}
          {clientes.length > 0 && (
            <>
              <div style={{ fontSize: 11, fontWeight: 600, color: "#10B981", marginTop: 8, marginBottom: 4 }}>YA SON CLIENTES/PROSPECTOS</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {clientes.map((c, i) => (
                  <span key={i} style={{ padding: "3px 10px", borderRadius: 14, fontSize: 11, background: "#E8F5E9", border: `1px solid #10B981`, color: "#10B981", fontWeight: 600 }}>{c.nombre} ✓</span>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div style={{ fontSize: 12, color: C.gray500, marginBottom: 6, fontWeight: 600 }}>DETALLE DE LA ÚLTIMA PASADA</div>
      <div style={{ fontSize: 13, color: C.gray700, lineHeight: 1.7, background: C.gray50, padding: "14px 18px", borderRadius: 8, borderLeft: `3px solid ${C.red}` }}>
        <MarkdownSimple texto={sesion.ultimoTexto} />
      </div>

      {sesion.pasadas.length > 1 && (
        <details style={{ marginTop: 12 }}>
          <summary style={{ cursor: "pointer", fontSize: 12, color: C.gray600, fontWeight: 600 }}>
            Historial de pasadas ({sesion.pasadas.length})
          </summary>
          <ol style={{ margin: "8px 0 0", paddingLeft: 20, fontSize: 11, color: C.gray600 }}>
            {sesion.pasadas.map((p, i) => (
              <li key={i} style={{ marginBottom: 4 }}>
                <strong>{p.filtro}</strong> — +{p.nuevas} inmobiliarias · {new Date(p.timestamp).toLocaleTimeString("es-UY", { hour: "2-digit", minute: "2-digit" })}
              </li>
            ))}
          </ol>
        </details>
      )}

      {(sesion.fuentes || []).length > 0 && (
        <div style={{ marginTop: 14, paddingTop: 10, borderTop: `1px solid ${C.gray200}` }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.gray600, marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.5 }}>Fuentes citadas ({sesion.fuentes.length})</div>
          <ol style={{ margin: 0, paddingLeft: 20, fontSize: 11, maxHeight: 140, overflowY: "auto" }}>
            {sesion.fuentes.map((f, i) => (
              <li key={i} style={{ marginBottom: 3 }}>
                <a href={f.url} target="_blank" rel="noreferrer" style={{ color: C.red }}>{f.titulo}</a>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Card>
  );
}

// ─── RESULTADO ──────────────────────────────────────────────────────
function Resultado({ titulo, resultado, prospectos, guardar, guardado }) {
  const noClientes = (resultado.comparadas || []).filter(c => !c.cliente);
  const clientes = (resultado.comparadas || []).filter(c => c.cliente);
  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
        <div style={{ fontWeight: 800, fontSize: 15, color: C.black }}>{titulo}</div>
        {guardar && (guardado
          ? <Badge color="green">Guardado ✓</Badge>
          : <Btn size="sm" onClick={guardar}>💾 Guardar informe</Btn>)}
      </div>

      {resultado.comparadas && resultado.comparadas.length > 0 && (
        <div style={{ marginBottom: 14, padding: "10px 14px", background: C.gray50, borderRadius: 8 }}>
          <div style={{ fontWeight: 700, fontSize: 13, color: C.black, marginBottom: 8 }}>
            Inmobiliarias detectadas: {resultado.comparadas.length} · <span style={{ color: C.red }}>{noClientes.length} NO son clientes</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 6 }}>
            {noClientes.map((c, i) => (
              <span key={i} title="Potencial lead — no está en Inmobiliarias" style={{ padding: "3px 10px", borderRadius: 14, fontSize: 11, background: "#FEE5E8", border: `1px solid ${C.red}`, color: C.red, fontWeight: 600 }}>
                {c.nombre}
              </span>
            ))}
          </div>
          {clientes.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
              {clientes.map((c, i) => (
                <span key={i} title="Ya es cliente/prospecto nuestro" style={{ padding: "3px 10px", borderRadius: 14, fontSize: 11, background: "#E8F5E9", border: `1px solid #10B981`, color: "#10B981", fontWeight: 600 }}>
                  {c.nombre} ✓
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div style={{ fontSize: 13, color: C.gray700, lineHeight: 1.7, background: C.gray50, padding: "14px 18px", borderRadius: 8, borderLeft: `3px solid ${C.red}` }}>
        <MarkdownSimple texto={resultado.texto} />
      </div>

      {(resultado.fuentes || []).length > 0 && (
        <div style={{ marginTop: 14, paddingTop: 10, borderTop: `1px solid ${C.gray200}` }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.gray600, marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.5 }}>Fuentes citadas</div>
          <ol style={{ margin: 0, paddingLeft: 20, fontSize: 11 }}>
            {resultado.fuentes.map((f, i) => (
              <li key={i} style={{ marginBottom: 3 }}>
                <a href={f.url} target="_blank" rel="noreferrer" style={{ color: C.red }}>{f.titulo}</a>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Card>
  );
}

// ─── INFORMES GUARDADOS ─────────────────────────────────────────────
function Informes({ currentUser, prospectos }) {
  const [lista, setLista] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [abierto, setAbierto] = useState(null);

  useEffect(() => { (async () => { setLista(await listarInformes() || []); setCargando(false); })(); }, []);
  const puedeEditar = ["gerente", "marketing"].includes(currentUser.role);

  const eliminar = async id => {
    if (!window.confirm("¿Eliminar este informe?")) return;
    await eliminarInforme(id);
    setLista(l => l.filter(x => x.id !== id));
  };

  if (cargando) return <div style={{ color: C.gray500 }}>Cargando…</div>;
  if (!lista.length) return <EmptyState icon="📄" title="Sin informes" desc="Correr una investigación en la pestaña anterior y guardarla." />;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {lista.map(inf => (
        <Card key={inf.id} style={{ cursor: "pointer" }}>
          <div onClick={() => setAbierto(abierto === inf.id ? null : inf.id)}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, color: C.black }}>{inf.titulo || "Informe"}</div>
                <div style={{ fontSize: 11, color: C.gray500, marginTop: 2 }}>
                  {new Date(inf.creado_el).toLocaleDateString("es-UY", { day: "numeric", month: "long", year: "numeric" })} · {nombre(inf.creado_por)}
                  {inf.inmobiliarias?.length > 0 && ` · ${inf.inmobiliarias.length} inmobiliarias detectadas`}
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                {inf.comparadas && <Badge color="red">{inf.comparadas.filter(c => !c.cliente).length} no clientes</Badge>}
                <button onClick={e => { e.stopPropagation(); exportarPDF(inf); }} title="Exportar a PDF" style={{ background: "none", border: `1px solid ${C.gray200}`, borderRadius: 6, padding: "3px 10px", fontSize: 11, color: C.gray700, cursor: "pointer" }}>📄 PDF</button>
                {puedeEditar && <button onClick={e => { e.stopPropagation(); eliminar(inf.id); }} style={{ background: "none", border: "none", color: C.gray400, cursor: "pointer" }}>🗑</button>}
              </div>
            </div>
          </div>
          {abierto === inf.id && (
            <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${C.gray200}` }}>
              <Resultado titulo={inf.titulo} resultado={{ texto: inf.texto, fuentes: inf.fuentes || [], comparadas: inf.comparadas || [] }} prospectos={prospectos} guardar={null} />
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

// ─── REGISTROS MANUALES (lo que ya teníamos) ────────────────────────
function Registros({ currentUser }) {
  const [lista, setLista] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [form, setForm] = useState(null);
  const [filtro, setFiltro] = useState("todos");
  const [iaOk, setIaOk] = useState(false);

  useEffect(() => { (async () => {
    const [items, ok] = await Promise.all([getAll("competencias", "fecha"), iaConfigurada()]);
    setLista(items || []); setIaOk(ok); setCargando(false);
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
    const g = await guardarCompetencia(limpio);
    if (g) setLista(l => [g, ...l]);
    setForm(null);
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
        <div style={{ fontSize: 13, color: C.gray500 }}>Registros puntuales de ofertas o anuncios que ves a mano.</div>
        {puedeEditar && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Btn size="sm" onClick={abrirManual}>+ Agregar</Btn>
            <Btn size="sm" variant="primary" onClick={abrirIA} disabled={!iaOk}>✨ Con IA desde texto</Btn>
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
        <Btn size="sm" variant={filtro === "todos" ? "primary" : "outline"} onClick={() => setFiltro("todos")}>Todos ({lista.length})</Btn>
        {COMPETIDORES.map(c => {
          const n = lista.filter(r => r.competidor === c).length;
          if (!n) return null;
          return <Btn key={c} size="sm" variant={filtro === c ? "primary" : "outline"} onClick={() => setFiltro(c)}>{c} ({n})</Btn>;
        })}
      </div>

      {cargando ? <div style={{ color: C.gray500 }}>Cargando…</div>
        : !filtradas.length ? <EmptyState icon="📝" title="Sin registros" desc="Agregá el primero con '+ Agregar' o con IA desde texto pegado." />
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
          <Field label="Competidor"><select value={form.competidor} onChange={set("competidor")} style={inp}>{COMPETIDORES.map(c => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Categoría"><select value={form.categoria} onChange={set("categoria")} style={inp}>{CATEGORIAS.map(c => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Producto / Plan"><input value={form.producto} onChange={set("producto")} style={inp} placeholder="Ej: Plan Plus"/></Field>
          <Field label="Fecha"><input type="date" value={form.fecha} onChange={set("fecha")} style={inp} /></Field>
          <Field label="Precio"><input type="text" inputMode="numeric" value={form.precio} onChange={e => setForm(f => ({ ...f, precio: e.target.value.replace(/[^\d.]/g, "") }))} style={inp} placeholder="0" /></Field>
          <Field label="Moneda"><select value={form.moneda} onChange={set("moneda")} style={inp}><option value="UYU">UYU</option><option value="USD">USD</option></select></Field>
        </Grid2>
        <div style={{ marginTop: 10 }}><Field label="Detalle"><textarea value={form.detalle} onChange={set("detalle")} rows={2} style={{ ...inp, resize: "vertical" }} placeholder="Qué incluye, cantidad, duración…" /></Field></div>
        <div style={{ marginTop: 10 }}><Field label="Fuente (URL opcional)"><input value={form.fuente_url} onChange={set("fuente_url")} style={inp} placeholder="https://…" /></Field></div>
        <div style={{ marginTop: 10 }}><Field label="Notas"><textarea value={form.notas} onChange={set("notas")} rows={2} style={{ ...inp, resize: "vertical" }} placeholder="Observaciones…" /></Field></div>
      </ModalBody>
      <ModalFooter>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" disabled={guardando || !form.producto} onClick={async () => { setGuardando(true); await onGuardar(form); }}>Guardar</Btn>
      </ModalFooter>
    </Modal>
  );
}

function ModalIA({ form, setForm, onGuardar, onClose }) {
  const [paso, setPaso] = useState("texto");
  const [texto, setTexto] = useState("");
  const [url, setUrl] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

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

  return (
    <Modal onClose={onClose} maxWidth={620}>
      <ModalHeader title={paso === "texto" ? "Agregar con IA" : "Revisar y guardar"}
        subtitle={paso === "texto" ? "Pegá el texto o descripción de la oferta; la IA la estructura." : "Revisá antes de guardar"} onClose={onClose} />
      <ModalBody>
        {paso === "texto" ? (
          <>
            <Field label="URL de la fuente (opcional)"><input value={url} onChange={e => setUrl(e.target.value)} style={inp} placeholder="https://infocasas.com.uy/…" /></Field>
            <div style={{ marginTop: 12 }}>
              <Field label="Texto a analizar" hint="Pegá el contenido copiado del sitio, captura de pantalla con OCR, email o anuncio.">
                <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={8} style={{ ...inp, resize: "vertical" }} placeholder="Ej: &quot;Plan Plus de InfoCasas: $1.500 por mes, 10 publicaciones destacadas…&quot;" />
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
              <Field label="Precio"><input type="text" inputMode="numeric" value={form.precio} onChange={e => setForm(f => ({ ...f, precio: e.target.value.replace(/[^\d.]/g, "") }))} style={inp} /></Field>
              <Field label="Moneda"><select value={form.moneda} onChange={set("moneda")} style={inp}><option value="UYU">UYU</option><option value="USD">USD</option></select></Field>
            </Grid2>
            <div style={{ marginTop: 10 }}><Field label="Detalle"><textarea value={form.detalle} onChange={set("detalle")} rows={2} style={{ ...inp, resize: "vertical" }} /></Field></div>
            <div style={{ marginTop: 10 }}><Field label="Notas"><textarea value={form.notas} onChange={set("notas")} rows={2} style={{ ...inp, resize: "vertical" }} /></Field></div>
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
