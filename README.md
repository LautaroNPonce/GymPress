<div align="center">

# 🏋️ GymPress

**Registro personal de entrenamientos de gimnasio.**
Web app instalable, en español, que funciona sin internet.

![PWA](https://img.shields.io/badge/PWA-instalable-e23b3b?style=flat-square)
![Vanilla JS](https://img.shields.io/badge/JavaScript-vanilla-f7df1e?style=flat-square&logo=javascript&logoColor=black)
![Dependencias](https://img.shields.io/badge/dependencias-0-2ea043?style=flat-square)
![Build](https://img.shields.io/badge/build-no%20requiere-2ea043?style=flat-square)
![Ejercicios](https://img.shields.io/badge/ejercicios-1.324-3b82f6?style=flat-square)

</div>

<!--
  ↓ CAPTURA DE PANTALLA ↓
  Cuando tengas una captura linda de la app:
    1. Creá la carpeta  docs/  en la raíz del proyecto.
    2. Guardá ahí la imagen como  captura.png
    3. Borrá esta línea de comentario y la de abajo para que se vea.

<div align="center">
  <img src="docs/captura.png" alt="Pantalla de inicio de GymPress" width="380">
</div>
-->

---

## Qué es

Una app para llevar el registro de lo que levantás en el gimnasio: armás tus rutinas,
las entrenás con un toque y vas anotando peso y repeticiones serie por serie.

Es de **uso personal y sin cuentas**: no hay servidor, no hay login y los datos no salen
de tu dispositivo.

### Funciona

| | |
|---|---|
| 🔍 **1.324 ejercicios** | Con GIF, músculos e instrucciones paso a paso, todo en español. Búsqueda sin tildes: *"jalon"* encuentra *"jalón"*. |
| 📋 **Rutinas** | Crear, reordenar, agrupar por músculo y agregar un ejercicio a **varias rutinas a la vez**. |
| 🔗 **Rutina ↔ entrenamiento vinculados** | Si editás la rutina mientras entrenás, el entrenamiento en curso se actualiza solo, sin perder lo que ya marcaste. |
| ⏱ **Temporizador de descanso** | Arranca al marcar una serie ✓. Vibra y suena al terminar. Cuenta por hora de fin: no se desfasa con la pantalla apagada. |
| 🏆 **Records personales** | Detecta cuando superás tu mejor marca y te lo festeja con la marca vieja y la nueva. |
| 🔥 **Racha semanal** | Semanas seguidas entrenando. No se corta porque todavía no entrenaste *esta* semana. |
| 🔁 **Ejercicios similares** | Sugiere alternativas que cumplen el mismo rol (mismo patrón de movimiento) pero con otro equipamiento. |
| 🏋️ **Discos por lado** | Dibuja qué discos poner en cada lado de la barra, con modo *total* / *por lado*. |
| 📈 **Progreso** | Historial editable, mejores marcas por ejercicio y gráficos de evolución. |
| 📴 **Offline** | Service worker: una vez cargada, anda sin internet. |
| 📱 **Instalable** | Se instala como app nativa en Android y iPhone, con su ícono. |

---

## Stack y decisiones

**HTML + CSS + JavaScript vanilla. Nada más.**

Sin frameworks, sin `npm install`, sin paso de compilación. Se abre el archivo y anda.

<details>
<summary><b>Por qué</b> (clic para abrir)</summary>

<br>

- **Sin build** → editás `app.js`, guardás y ves el cambio. Sin esperar a que compile,
  sin `node_modules`, sin que se rompa por una versión de una librería.
- **Sin backend** → nada que pagar, nada que mantener, nada que se caiga. Hosting estático
  gratis en cualquier lado.
- **Sin cuentas** → no hay contraseñas que perder ni datos personales en un servidor ajeno.
- **Vanilla** → el código se lee entero de arriba abajo. Dentro de un año lo vas a entender
  igual, sin depender de que la moda del framework siga viva.

Se evaluó React Native + Expo y se descartó por ahora. Para llegar a Google Play, el camino
previsto es empaquetar esta misma PWA con Capacitor.

</details>

---

## Estructura

```
gympress-proyecto/
├── index.html              5 vistas, nav, modal, temporizador, toast
├── styles.css              todo el diseño (el responsive va al final)
├── app.js                  toda la lógica, en secciones comentadas en español
├── sw.js                   service worker: caché offline + versionado
├── manifest.webmanifest    configuración de la PWA
│
├── data/
│   └── exercises.es.json   los 1.324 ejercicios (versión liviana, traducida)
│
├── tools/
│   ├── build_data.py       regenera data/ desde el dataset original
│   └── traducir_nombres.py genera los nombres en español (name_es)
│
├── icon.svg                ícono vectorial
├── icon-192.png            \
├── icon-512.png             |  íconos PWA
├── icon-maskable-192.png    |  (los maskable son para Android)
└── icon-maskable-512.png   /
```

> **Nota:** `app.js` está dividido en secciones con comentarios (`/* ===== rutinas ===== */`).
> Para moverte, buscá con `Ctrl + F`: *utilidades, estado, datos, navegación, vista: inicio,
> sheet, entrenamiento activo, temporizador, rutinas, progreso, respaldo y menú, init*.

---

## Desarrollo

**Requisitos:** VS Code y la extensión [Live Server](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer). Nada más.

1. Abrí la carpeta `gympress-proyecto` en VS Code.
2. Clic derecho en `index.html` → **Open with Live Server** (o el botón **Go Live** abajo a la derecha).
3. Editá, guardá con `Ctrl + S` y la página se recarga sola.

| Para | Hacé |
|---|---|
| Ver la vista de celular | `F12` → `Ctrl + Shift + M` → elegí un teléfono |
| Probar en tu celu real | Misma WiFi → `http://IP-DE-TU-PC:5500` |
| Forzar recarga sin caché | `Ctrl + Shift + R` |

### ⚠️ Al tocar archivos cacheados

`sw.js` guarda la app en caché. Si cambiás `index.html`, `styles.css`, `app.js` o los datos,
**subí el número de versión** o vas a seguir viendo lo viejo:

```js
// sw.js, primera línea
const VERSION = 'gympress-v15';   // ← v16, v17, v18...
```

Después recargá con `Ctrl + Shift + R`.

---

## Publicar

Es un sitio **100% estático**: sirve cualquier hosting sin configuración.

1. Subí el repo a GitHub.
2. En [Vercel](https://vercel.com): **Add New → Project** → importá el repo.
   - Framework Preset: `Other`
   - Build Command, Output Directory, Install Command: **vacíos**
3. Deploy. Listo.

Cada `push` a GitHub republica solo. Con la URL en HTTPS aparece el botón **⬇ Instalar app**.

> Guía detallada paso a paso: [`PUBLICAR.md`](PUBLICAR.md)

---

## Datos del usuario

Todo se guarda en el **`localStorage` del navegador**, bajo la clave `gympress.v1`.

Eso implica dos cosas importantes:

- **Cada dispositivo tiene sus propios datos.** La compu y el celular no se sincronizan.
- **Cada dirección tiene sus propios datos.** `localhost:5500` y `tu-app.vercel.app` son
  distintas para el navegador: al abrir la versión online por primera vez la vas a ver vacía.

Para mover tus datos: **menú ⋮ → Exportar respaldo** genera un `.json`, y
**menú ⋮ → Importar respaldo** lo restaura en el otro dispositivo.

> ### 🚨 Nunca cambies la clave `gympress.v1`
> Vive en `app.js` (`const STORE_KEY`). Es invisible para el usuario, pero es donde están
> **todas** las rutinas y entrenamientos. Si la renombrás, la app arranca vacía y los datos
> viejos quedan inaccesibles. Se queda así aunque la app cambie de nombre.

<details>
<summary>Forma de los datos guardados</summary>

<br>

```js
{
  routines: [ { id, name, items: [{ exId }] } ],
  logs:     [ { id, date, routineName, entries: [{ exId, sets: [{ w, r }] }] } ],
  active:   { startedAt, routineName, routineId, entries: [...] },
  settings: { barWeight: 20, restSec: 90 }
}
```

Los pesos (`w`) son **siempre kilos totales**, incluida la barra. El modo *"por lado"* es
solo una conversión en pantalla.

</details>

---

## Mantenimiento

<details>
<summary><b>Regenerar el dataset de ejercicios</b></summary>

<br>

```bash
python tools/build_data.py        # descarga el dataset y arma data/exercises.es.json
python tools/traducir_nombres.py  # genera los nombres en español (name_es)
```

Si encontrás una traducción mal hecha, editá el diccionario de `traducir_nombres.py`
y volvé a correrlo. Después subí `VERSION` en `sw.js`.

</details>

<details>
<summary><b>Si el repo del dataset desaparece</b></summary>

<br>

Los GIFs se cargan por CDN, con fallback automático a GitHub. Si el repo original se cae,
subí tu copia de respaldo a tu propio GitHub y cambiá estas dos constantes en `app.js`:

```js
const CDN_BASE = 'https://cdn.jsdelivr.net/gh/TU-USUARIO/TU-REPO@main/';
const RAW_BASE = 'https://raw.githubusercontent.com/TU-USUARIO/TU-REPO/main/';
```

</details>

<details>
<summary><b>Cambiar los íconos</b></summary>

<br>

Reemplazá `icon.svg` y regenerá los cuatro PNG en los mismos tamaños y nombres.
Los `maskable` necesitan **zona de seguridad**: el dibujo tiene que entrar en el
círculo central (~80% del lienzo), porque Android le recorta los bordes.

Si agregás o quitás archivos de ícono, actualizá también la lista `SHELL` de `sw.js`
y el array `icons` de `manifest.webmanifest`.

> ⚠️ `sw.js` usa `cache.addAll()`, que es **todo o nada**: si un solo archivo de la lista
> da 404, el service worker no se instala y se pierden el modo offline y la instalación.

</details>

---

## Roadmap

- [ ] Notas por ejercicio
- [ ] Empaquetado para Google Play con Capacitor
- [ ] Correcciones puntuales de traducciones

---

## Créditos

Los ejercicios vienen del dataset público
[**hasaneyldrm/exercises-dataset**](https://github.com/hasaneyldrm/exercises-dataset).

**GIFs e imágenes © [Gym visual](https://gymvisual.com/)** — atribución obligatoria,
incluida dentro de la app.

El código es de uso personal.

<div align="center">
<br>
<sub>Hecho para no volver a olvidarme cuánto levanté la semana pasada.</sub>
</div>
