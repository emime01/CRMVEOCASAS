// Subida de imágenes sin Firebase Storage: comprime a JPEG y guarda base64 en Firestore.
// Un screenshot de WhatsApp queda por debajo de 200KB con estos parámetros, muy por debajo del límite
// de 1MB por documento de Firestore.

const MAX_LADO = 1400;
const CALIDAD = 0.72;

// Lee un archivo (de <input type="file">), lo redimensiona y devuelve base64 JPEG + metadatos.
export const comprimirImagen = (file) => new Promise((resolve, reject) => {
  if (!file) return reject(new Error("No hay archivo"));
  if (!file.type.startsWith("image/")) return reject(new Error("El archivo no es una imagen"));
  const reader = new FileReader();
  reader.onerror = () => reject(reader.error || new Error("Error leyendo archivo"));
  reader.onload = () => {
    const img = new Image();
    img.onerror = () => reject(new Error("No se pudo decodificar la imagen"));
    img.onload = () => {
      try {
        let { width, height } = img;
        const lado = Math.max(width, height);
        if (lado > MAX_LADO) {
          const r = MAX_LADO / lado;
          width = Math.round(width * r);
          height = Math.round(height * r);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", CALIDAD);
        const kb = Math.round(dataUrl.length * 0.75 / 1024);
        resolve({ dataUrl, width, height, kb, nombre: file.name });
      } catch (e) { reject(e); }
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});

// Igual que comprimirImagen pero acepta PDFs y otros archivos y los guarda tal cual en base64 sin tocar.
// Pensado para documentos de reuniones. Límite de 900KB para no acercarse al tope de Firestore.
export const leerArchivoBase64 = (file) => new Promise((resolve, reject) => {
  if (!file) return reject(new Error("No hay archivo"));
  if (file.size > 900 * 1024) return reject(new Error("El archivo supera 900 KB. Reducilo o convertilo a PDF comprimido."));
  const reader = new FileReader();
  reader.onerror = () => reject(reader.error || new Error("Error leyendo archivo"));
  reader.onload = () => resolve({
    dataUrl: reader.result,
    nombre: file.name,
    tipo: file.type,
    kb: Math.round(file.size / 1024),
  });
  reader.readAsDataURL(file);
});
