// Regenera las contraseñas de las cuentas del CRM que existen en Firebase Auth.
// Usa el Admin SDK con una service account key. NO se pisan los perfiles de usuarios/{uid}; solo cambia
// la contraseña en Auth. El UID se mantiene.
//
// Pasos:
//   1. Descargar la clave de la service account:
//      Firebase Console → ⚙ (Project settings) → Service accounts → Generate new private key
//   2. Guardar el JSON como ./firebase-admin-key.json (está en .gitignore, no se sube).
//   3. npm install firebase-admin
//   4. node scripts/resetear-claves.mjs
//
// Opciones por línea de comandos:
//   --solo=sebastian,mika   → reseta únicamente esas cuentas
//   --crear                  → si una cuenta no existe en Auth, la crea
//
// Resultado: usuarios-iniciales.txt (también en .gitignore) con "nombre  clave".
import { randomInt } from "node:crypto";
import { writeFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const serviceAccount = require("../firebase-admin-key.json");
const { USERS } = await import("../src/constants.js");

const args = process.argv.slice(2);
const flag = n => args.find(a => a.startsWith(`--${n}=`))?.split("=")[1];
const soloSet = flag("solo") ? new Set(flag("solo").split(",").map(s => s.trim())) : null;
const crear = args.includes("--crear");

initializeApp({ credential: cert(serviceAccount) });
const auth = getAuth();

const ALFABETO = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const nuevaClave = () => Array.from({ length: 12 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");
const emailDe = id => `${id}@crm.veocasas.com.uy`;

const lineas = [];
for (const u of USERS.filter(x => x.role !== "inactivo")) {
  if (soloSet && !soloSet.has(u.id)) continue;
  const email = emailDe(u.id);
  const password = nuevaClave();
  try {
    const user = await auth.getUserByEmail(email);
    await auth.updateUser(user.uid, { password });
    lineas.push(`${u.name.padEnd(16)} ${password}`);
    console.log(`✓ ${u.name} (clave nueva)`);
  } catch (e) {
    if (e.code === "auth/user-not-found" && crear) {
      const user = await auth.createUser({ email, password, displayName: u.name });
      // nota: también hay que crear usuarios/{uid} en Firestore desde el otro script; este no toca Firestore.
      lineas.push(`${u.name.padEnd(16)} ${password}  (creado, falta perfil usuarios/${user.uid} en Firestore)`);
      console.log(`✓ ${u.name} (CREADO, revisá perfil)`);
    } else {
      lineas.push(`${u.name.padEnd(16)} (${e.code || e.message})`);
      console.log(`✗ ${u.name}: ${e.code || e.message}`);
    }
  }
}

writeFileSync("usuarios-iniciales.txt", [
  `Contraseñas regeneradas el ${new Date().toISOString().slice(0, 10)}. Entregar a cada uno y borrar este archivo.`,
  "Entran con su nombre (ej. Mika) y la contraseña.", "", ...lineas, "",
].join("\n"));
console.log("\nEscrito en usuarios-iniciales.txt");
process.exit(0);
