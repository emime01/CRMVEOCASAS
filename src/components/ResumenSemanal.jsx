import { useState } from "react";
import { C } from "../constants";
import { Btn, Modal, ModalHeader, ModalBody, ModalFooter } from "./UI";
import { datosSemana, generarResumen } from "../resumen";

// Convierte Markdown simple (## títulos y - bullets) a JSX. No pretende ser completo: lo justo para mostrar el resumen.
function Markdown({ texto }) {
  const lineas = (texto || "").split("\n");
  const out = [];
  let lista = [];
  const flushLista = () => {
    if (lista.length) {
      out.push(<ul key={"ul" + out.length} style={{ margin: "4px 0 10px", paddingLeft: 20 }}>{lista.map((l, i) => <li key={i} style={{ marginBottom: 4 }}>{l}</li>)}</ul>);
      lista = [];
    }
  };
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    if (/^\s*## /.test(l)) { flushLista(); out.push(<h3 key={i} style={{ fontSize: 14, color: C.red, marginTop: 14, marginBottom: 6, fontWeight: 700 }}>{l.replace(/^\s*## /, "")}</h3>); }
    else if (/^\s*# /.test(l)) { flushLista(); out.push(<h2 key={i} style={{ fontSize: 16, color: C.black, marginTop: 14 }}>{l.replace(/^\s*# /, "")}</h2>); }
    else if (/^\s*[-*] /.test(l)) { lista.push(l.replace(/^\s*[-*] /, "")); }
    else if (l.trim()) { flushLista(); out.push(<p key={i} style={{ margin: "4px 0 8px", fontSize: 13, color: C.gray700, lineHeight: 1.55 }}>{l}</p>); }
    else { flushLista(); }
  }
  flushLista();
  return out;
}

export default function ResumenSemanal({ sales, prospectos, abierto, onClose }) {
  const [resumen, setResumen] = useState("");
  const [contexto, setContexto] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  const generar = async () => {
    setCargando(true); setError(""); setResumen("");
    try {
      const datos = datosSemana({ sales, prospectos: prospectos || [] });
      const txt = await generarResumen(datos, { contexto });
      setResumen(txt);
    } catch (e) { setError(e.message || String(e)); }
    setCargando(false);
  };

  const copiar = async () => {
    try { await navigator.clipboard.writeText(resumen); } catch {}
  };

  if (!abierto) return null;
  return (
    <Modal onClose={onClose} maxWidth={760}>
      <ModalHeader title="Resumen semanal con IA" subtitle="Lo que pasó en los últimos 7 días, en formato ejecutivo." onClose={onClose} />
      <ModalBody>
        {!resumen && !cargando && (
          <>
            <div style={{ fontSize: 13, color: C.gray700, marginBottom: 10 }}>
              La IA va a analizar las ventas, cuotas, renovaciones y gestiones de la semana, y devolver un resumen con prioridades.
            </div>
            <div style={{ fontSize: 12, fontWeight: 600, color: C.gray600, marginBottom: 4 }}>Contexto adicional (opcional)</div>
            <textarea value={contexto} onChange={e => setContexto(e.target.value)} rows={2}
              style={{ width: "100%", padding: "8px 10px", border: "1px solid #E5E5E7", borderRadius: 6, fontSize: 13, fontFamily: "inherit", resize: "vertical" }}
              placeholder="Ej: 'Enfocar en Infocasas, tenemos reunión con ellos el jueves'" />
          </>
        )}
        {cargando && <div style={{ textAlign: "center", padding: 24, color: C.gray500 }}>Generando resumen con IA…</div>}
        {error && <div style={{ color: C.red, padding: "10px 0" }}>{error}</div>}
        {resumen && (
          <div style={{ background: "#FAFAFA", border: "1px solid #E5E5E7", borderRadius: 8, padding: "12px 16px", maxHeight: 420, overflowY: "auto" }}>
            <Markdown texto={resumen} />
          </div>
        )}
      </ModalBody>
      <ModalFooter>
        <Btn onClick={onClose}>Cerrar</Btn>
        {resumen && <Btn onClick={copiar}>📋 Copiar</Btn>}
        {resumen && <Btn onClick={generar}>Regenerar</Btn>}
        {!resumen && <Btn variant="primary" onClick={generar} disabled={cargando}>{cargando ? "Generando…" : "✨ Generar resumen"}</Btn>}
      </ModalFooter>
    </Modal>
  );
}
