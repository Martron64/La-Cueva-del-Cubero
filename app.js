
// ======================================================
// CONFIGURACIÓN Y VARIABLES GLOBALES
// ======================================================

let FILAS_VISIBLES = 5;
const e = Math.E;

const CARPETAS = {
  algoritmos: "algoritmos/",
  geometria: "Geometria/",
  descripciones: "descripcion/"
};

let TablaCubos = [];
let ConjuntoAlgoritmos = [];
let CubosCargados = [];

let cuboActivo = null;
let ordenAscendente = true;
let precision = 2;

let solicitudDescripcion = 0;


// ======================================================
// INICIO DE LA PÁGINA
// ======================================================

document.addEventListener("DOMContentLoaded", () => {

  document.querySelectorAll(".toggle").forEach(btn => {
    btn.addEventListener("click", () => {

      document.querySelectorAll(".contenido").forEach(contenido => {
        if (contenido !== btn.nextElementSibling) {
          contenido.classList.add("oculto");
        }
      });

      btn.nextElementSibling.classList.toggle("oculto");
    });
  });

  document.getElementById("buscador")
    .addEventListener("input", actualizarTabla);

  document.getElementById("Tipo")
    .addEventListener("change", actualizarTabla);

  document.getElementById("btnOrden")
    .addEventListener("click", () => {

      ordenAscendente = !ordenAscendente;

      document.getElementById("btnOrden").textContent =
        ordenAscendente ? "Ascendente-⬆" : "Descendente-⬇";

      actualizarTabla();
    });

  cargarDatosIniciales();
});


// ======================================================
// OBTENER NOMBRE DEL ARCHIVO
// ======================================================

function obtenerArchivo(cubo) {

  // Nueva estructura.
  if (cubo.archivo) {
    return cubo.archivo;
  }

  // Compatibilidad temporal con el DataCubos anterior.
  if (cubo.direccion) {
    return cubo.direccion.split("/").pop();
  }

  throw new Error(
    `El cubo ${cubo.cubo} no tiene definido el archivo.`
  );
}


// ======================================================
// CONSTRUIR RUTAS
// ======================================================

function obtenerRutas(cubo) {

  const archivo = obtenerArchivo(cubo);

  return {
    algoritmos: CARPETAS.algoritmos + archivo,
    geometria: CARPETAS.geometria + archivo,
    descripcion: CARPETAS.descripciones + archivo
  };
}


// ======================================================
// CARGA INICIAL
// ======================================================

async function cargarDatosIniciales() {

  const estado = document.getElementById("estadoCarga");

  try {

    const respuesta = await fetch("DataCubos.json");

    if (!respuesta.ok) {
      throw new Error("No se pudo cargar DataCubos.json");
    }

    const datos = await respuesta.json();

    const totalCubos = datos.length;

    let intentosTerminados = 0;
    let cubosExitosos = 0;

    estado.textContent = `Cubos cargados: 0/${totalCubos}`;

    const promesas = datos.map(async cubo => {

      try {

        const rutas = obtenerRutas(cubo);

        const [respuestaAlgoritmos, respuestaGeometria] =
          await Promise.all([
            fetch(rutas.algoritmos),
            fetch(rutas.geometria)
          ]);

        if (!respuestaAlgoritmos.ok) {
          throw new Error(
            `No se pudieron cargar los algoritmos de ${cubo.cubo}`
          );
        }

        if (!respuestaGeometria.ok) {
          throw new Error(
            `No se pudo cargar la geometría de ${cubo.cubo}`
          );
        }

        const [algoritmos, geometria] = await Promise.all([
          respuestaAlgoritmos.json(),
          respuestaGeometria.json()
        ]);

        // Preparar el reconocimiento de movimientos.
        const indiceMovimientos = crearIndiceMovimientos(geometria);

        // Verificar que los movimientos de los algoritmos
        // existan en la geometría.
        verificarAlgoritmos(
          cubo,
          algoritmos,
          indiceMovimientos
        );

        cubosExitosos++;

        return {
          cubo,
          algoritmos,
          geometria,
          indiceMovimientos
        };

      } catch (error) {

        console.error(
          `Error al cargar ${cubo.cubo}:`,
          error
        );

        return null;

      } finally {

        intentosTerminados++;

        estado.textContent =
          `Cubos cargados: ${cubosExitosos}/${totalCubos}`;
      }

    });

    const resultados = await Promise.allSettled(promesas);

    CubosCargados = resultados
      .filter(resultado => resultado.status === "fulfilled")
      .map(resultado => resultado.value)
      .filter(elemento => elemento !== null);

    actualizarTabla();

    document.getElementById("buscador").disabled = false;
    document.getElementById("Tipo").disabled = false;
    document.getElementById("btnOrden").disabled = false;

    estado.hidden = true;

    if (cubosExitosos < totalCubos) {
      console.warn(
        `Se cargaron ${cubosExitosos} de ${totalCubos} cubos.`
      );
    }

  } catch (error) {

    console.error("Error durante la carga inicial:", error);

    estado.textContent =
      "No se pudieron cargar los datos. Recargá la página.";

    estado.classList.add("error-carga");
  }
}


// ======================================================
// ÍNDICE DE MOVIMIENTOS GEOMÉTRICOS
// ======================================================


function crearIndiceMovimientos(geometria) {

  // Un archivo [] significa que todavía no se definió
  // la geometría de este rompecabezas.
  // Lo interpretamos como una geometría sin ejes.
  let ejes;

  if (Array.isArray(geometria)) {

    if (geometria.length === 0) {
      ejes = [];
    } else {
      throw new Error(
        "La geometría tiene un formato incorrecto."
      );
    }

  } else if (geometria && Array.isArray(geometria.ejes)) {

    ejes = geometria.ejes;

  } else {

    throw new Error(
      "La geometría no contiene un array de ejes."
    );
  }

  const indice = new Map();

  let totalMovimientos = 0;

  ejes.forEach((eje, indiceEje) => {

    if (!Array.isArray(eje.movimientos)) {
      throw new Error(
        `El eje ${eje.id ?? indiceEje + 1} no tiene movimientos.`
      );
    }

    eje.movimientos.forEach((movimiento, indiceMovimiento) => {

      const id = `${indiceEje}:${indiceMovimiento}`;

      const entrada = {
        id,
        eje: indiceEje,
        ejeId: eje.id ?? indiceEje + 1,
        sentido: movimiento.sentido,
        capa: movimiento.capa,
        magnitud: movimiento.magnitud,
        nombre: movimiento.nombre,
        nombreAlternativo: movimiento.nombreAlternativo
      };

      if (!["D", "I", "S"].includes(entrada.sentido)) {
        throw new Error(
          `Sentido inválido en el movimiento ${movimiento.nombre}.`
        );
      }

      if (typeof entrada.nombre !== "string") {
        throw new Error("Hay un movimiento sin nombre.");
      }

      agregarNombreMovimiento(
        indice,
        entrada.nombre,
        entrada
      );

      if (
        entrada.nombreAlternativo &&
        entrada.nombreAlternativo !== entrada.nombre
      ) {
        agregarNombreMovimiento(
          indice,
          entrada.nombreAlternativo,
          entrada
        );
      }

      totalMovimientos++;
    });
  });

  return {
    movimientos: indice,
    totalMovimientos,
    cantidadEjes: ejes.length,
    cantidadesPorEje: ejes.map(
      eje => eje.movimientos.length
    )
  };
}



function agregarNombreMovimiento(indice, nombre, entrada) {

  if (indice.has(nombre)) {

    const existente = indice.get(nombre);

    if (existente.id !== entrada.id) {
      throw new Error(
        `La notación "${nombre}" identifica dos movimientos diferentes.`
      );
    }

    return;
  }

  indice.set(nombre, entrada);
}


// ======================================================
// VERIFICAR ALGORITMOS CONTRA LA GEOMETRÍA
// ======================================================

function verificarAlgoritmos(cubo, algoritmos, indice) {

  const faltantes = new Set();

  for (const algoritmo of algoritmos) {

    if (!Array.isArray(algoritmo.pasos)) {
      continue;
    }

    for (const paso of algoritmo.pasos) {

      if (!indice.movimientos.has(paso)) {
        faltantes.add(paso);
      }
    }
  }

  if (faltantes.size > 0) {

    console.error(
      `Movimientos no encontrados en la geometría de ${cubo.cubo}:`,
      [...faltantes]
    );

    throw new Error(
      `Hay movimientos de algoritmos que no están definidos en la geometría.`
    );
  }
}


// ======================================================
// ACTUALIZAR, FILTRAR Y ORDENAR TABLA
// ======================================================

function actualizarTabla() {

  const buscador = document.getElementById("buscador");
  const tipoOrden = document.getElementById("Tipo").value;

  const texto = buscador.value.trim().toLowerCase();

  let cubosVisibles = CubosCargados.filter(elemento => {

    return elemento.cubo.cubo
      .toLowerCase()
      .includes(texto);

  });

  cubosVisibles.sort((A, B) => {

    const valorA = asignar(A, tipoOrden);
    const valorB = asignar(B, tipoOrden);

    if (valorA === valorB) {
      return 0;
    }

    let resultado;

    if (typeof valorA === "string") {
      resultado = valorA.localeCompare(valorB);
    } else {
      resultado = valorA - valorB;
    }

    return ordenAscendente ? resultado : -resultado;
  });

  const datos = cubosVisibles.map(elemento => elemento.cubo);
  const algoritmos = cubosVisibles.map(elemento => elemento.algoritmos);

  const geometria = cubosVisibles.map(elemento => elemento.geometria);

  const indices = cubosVisibles.map(
    elemento => elemento.indiceMovimientos
  );

  ImprimirTabla(datos, algoritmos, geometria, indices);
}


// ======================================================
// OBTENER VALOR PARA ORDENAR
// ======================================================

function asignar(elemento, tipo) {

  const cubo = elemento.cubo;
  const algoritmos = elemento.algoritmos;
  const indice = elemento.indiceMovimientos;

  if (tipo === "DifTot") {
    return calcularDificultadTotal(cubo, algoritmos, indice);
  }

  else if (tipo === "DifAlg") {
    return dificultadAlgoritmicaTotal(algoritmos, indice);
  }

  else if (tipo === "DifBlock") {
    return Number(cubo.difBlock);
  }

  else if (tipo === "DifDeform") {
    return Number(cubo.difDeform);
  }

  else if (tipo === "DifParid") {
    return obtenerCantidadParidades(cubo);
  }

  else if (tipo === "CantPiezas") {
    return Number(cubo.cantPiezas);
  }

  else if (tipo === "CantGiros") {
    return Number(cubo.cantGiros);
  }

  else if (tipo === "CantAlg") {
    return algoritmos.length;
  }

  else if (tipo === "Nombre") {
    return cubo.cubo.toLowerCase();
  }

  return 0;
}


// ======================================================
// OBTENER CANTIDAD DE PARIDADES
// ======================================================

function obtenerCantidadParidades(cubo) {

  return Number(cubo.difParid?.parid ?? 0);
}


// ======================================================
// IMPRIMIR TABLA
// ======================================================

function ImprimirTabla(data, algoritmos, geometria, indices) {

  TablaCubos = data;
  ConjuntoAlgoritmos = algoritmos;

  // Se conservan también los datos geométricos
  // por si se necesitan en los detalles.
  window.GeometriaCubos = geometria;
  window.IndicesMovimientos = indices;

  const tabla = document.getElementById("cuerpoTabla");

  tabla.innerHTML = "";

  for (let x = 0; x < data.length; x++) {

    const cubo = data[x];
    const algs = algoritmos[x];
    const indice = indices[x];

    const fila = tabla.insertRow();

    fila.insertCell().textContent = cubo.cubo;
    fila.insertCell().textContent = cubo.cantPiezas;
    fila.insertCell().textContent = cubo.tipoPiezas;
    fila.insertCell().textContent = cubo.cantGiros;
    fila.insertCell().textContent = cubo.tipoGiros;
    fila.insertCell().textContent = cubo.pasosMin;
    fila.insertCell().textContent = algs.length;

    const promedio = dificultadAlgoritmicaPromedio(algs, indice);

    fila.insertCell().textContent =
      setPrecision(promedio) + " gands";

    const totalAlgoritmica =
      dificultadAlgoritmicaTotal(algs, indice);

    fila.insertCell().textContent =
      setPrecision(totalAlgoritmica) + " gands";

    fila.insertCell().textContent =
      setPrecision(cubo.difBlock);

    fila.insertCell().textContent =
      setPrecision(cubo.difDeform);

    fila.insertCell().textContent =
      setPrecision(obtenerCantidadParidades(cubo));

    const total =
      calcularDificultadTotal(cubo, algs, indice);

    fila.insertCell().textContent =
      setPrecision(total) + " gands";

    const celdaBtn = fila.insertCell();

    const btn = document.createElement("button");

    btn.textContent = "Ver cubo";
    btn.dataset.index = x;

    btn.addEventListener("click", verCubo);

    celdaBtn.appendChild(btn);
  }

  const contenedor = document.getElementById("contenedorTabla");

  contenedor.style.overflowY =
    data.length <= FILAS_VISIBLES ? "hidden" : "auto";

  if (cuboActivo !== null) {
    cerrarDetalle();
  }
}


// ======================================================
// REDONDEO
// ======================================================

function setPrecision(x) {

  const numero = Number(x);

  if (!Number.isFinite(numero)) {
    return "0";
  }

  return numero.toLocaleString("es-AR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: precision,
    useGrouping: true
  }).replace(/\./g, " ").replace(/,/g, ",");
}



// ======================================================
// DIFICULTAD ALGORÍTMICA V3
// ======================================================

function calculoDifAlgoritmica(algoritmo, indice) {

  const pasos = algoritmo.pasos;

  if (!Array.isArray(pasos) || pasos.length === 0) {
    return 1;
  }

  const movimientos = pasos.map(paso => {

    const movimiento = indice.movimientos.get(paso);

    if (!movimiento) {
      throw new Error(`Movimiento no reconocido: ${paso}`);
    }

    return movimiento;
  });

  const L = pasos.length;

  // --------------------------------------------------
  // 1. FRECUENCIAS DE MOVIMIENTOS
  // --------------------------------------------------

  const frecuencias = new Map();

  movimientos.forEach(movimiento => {

    frecuencias.set(
      movimiento.id,
      (frecuencias.get(movimiento.id) ?? 0) + 1
    );

  });

  // --------------------------------------------------
  // 2. ENTROPÍA PONDERADA H*(M)
  // --------------------------------------------------

  let H_ponderada = 0;

  for (const [id, cantidad] of frecuencias) {

    const h = cantidad / L;

    const movimiento = movimientos.find(
      elemento => elemento.id === id
    );

    // Los movimientos S reciben peso 2/3.
    // Los movimientos D e I reciben peso 1.
    const peso = movimiento.sentido === "S" ? 2 / 3 : 1;

    H_ponderada -= peso * h * Math.log(h);
  }

  // --------------------------------------------------
  // 3. DISTRIBUCIÓN ENTRE EJES
  // --------------------------------------------------

  const frecuenciasEjes = new Array(
    indice.cantidadEjes
  ).fill(0);

  movimientos.forEach(movimiento => {
    frecuenciasEjes[movimiento.eje]++;
  });

  let H_E = 0;

  for (const cantidad of frecuenciasEjes) {

    if (cantidad === 0) {
      continue;
    }

    const p = cantidad / L;

    H_E -= p * Math.log(p);
  }

  // --------------------------------------------------
  // 4. COEFICIENTE ALFA
  // --------------------------------------------------

  const m = indice.totalMovimientos;
  const k = indice.cantidadEjes;

  let alfa = 0;

  if (k > 1 && m > 0) {

    let H_estructura = 0;

    for (const cantidad of indice.cantidadesPorEje) {

      if (cantidad === 0) {
        continue;
      }

      const q = cantidad / m;

      H_estructura -= q * Math.log(q);
    }

    alfa = H_estructura / Math.log(k);
  }

  // --------------------------------------------------
  // 5. COMPRESIÓN GRAMATICAL G(X)
  // --------------------------------------------------

  // Cada transformación geométrica se representa
  // mediante un símbolo terminal único.
  const secuencia = movimientos.map(
    movimiento => movimiento.id
  );

  const GX = calcularG(secuencia);

  // --------------------------------------------------
  // 6. FÓRMULA FINAL
  // --------------------------------------------------

  const factorCompresion = Math.min(1, GX / L);

  const dificultad =
    L *
    Math.exp(H_ponderada + alfa * H_E) *
    factorCompresion;

  return Math.max(1, dificultad);
}


// ======================================================
// COMPRESIÓN GRAMATICAL
// ======================================================

function calcularG(secuencia) {

  if (!Array.isArray(secuencia) || secuencia.length === 0) {
    return 1;
  }

  const gramatica = {
    S: [...secuencia]
  };

  let contadorReglas = 0;

  // Límite preventivo para evitar ciclos ante
  // secuencias patológicas o errores de implementación.
  const limite = Math.max(1000, secuencia.length * secuencia.length * 4);

  let iteraciones = 0;

  while (iteraciones < limite) {

    iteraciones++;

    const duplicado = buscarDigramasDuplicados(gramatica);

    if (!duplicado) {
      break;
    }

    const { primero, segundo, digrama } = duplicado;

    let nombreRegla = buscarReglaExistente(
      gramatica,
      digrama
    );

    if (!nombreRegla) {

      nombreRegla = `R${++contadorReglas}`;

      gramatica[nombreRegla] = [...digrama];
    }

    reemplazarDigramas(
      gramatica,
      primero,
      segundo,
      nombreRegla
    );

    aplicarUtilidadReglas(gramatica);
  }

  aplicarUtilidadReglas(gramatica);

  // G(X): suma de las longitudes de los RHS
  // de todas las reglas, incluida la inicial.
  let G = 0;

  for (const regla of Object.values(gramatica)) {
    G += regla.length;
  }

  return G;
}


// ======================================================
// BUSCAR DÍGRAMAS REPETIDOS
// ======================================================

function buscarDigramasDuplicados(gramatica) {

  const encontrados = new Map();

  for (const nombreRegla of Object.keys(gramatica)) {

    const regla = gramatica[nombreRegla];

    for (let i = 0; i < regla.length - 1; i++) {

      const digrama = [
        regla[i],
        regla[i + 1]
      ];

      const clave = JSON.stringify(digrama);

      if (encontrados.has(clave)) {

        const anterior = encontrados.get(clave);

        // No se permiten coincidencias solapadas
        // dentro de una misma regla.
        if (
          anterior.nombreRegla === nombreRegla &&
          anterior.indice + 1 === i
        ) {
          continue;
        }

        return {
          primero: anterior,
          segundo: {
            nombreRegla,
            indice: i
          },
          digrama
        };
      }

      encontrados.set(clave, {
        nombreRegla,
        indice: i
      });
    }
  }

  return null;
}


// ======================================================
// BUSCAR SI YA EXISTE UNA REGLA CON ESE DÍGRAMA
// ======================================================

function buscarReglaExistente(gramatica, digrama) {

  for (const nombreRegla of Object.keys(gramatica)) {

    if (nombreRegla === "S") {
      continue;
    }

    const regla = gramatica[nombreRegla];

    if (
      regla.length === digrama.length &&
      regla.every((simbolo, i) => simbolo === digrama[i])
    ) {
      return nombreRegla;
    }
  }

  return null;
}


// ======================================================
// REEMPLAZAR DÍGRAMAS
// ======================================================

function reemplazarDigramas(
  gramatica,
  primero,
  segundo,
  nombreRegla
) {

  const ubicaciones = [primero, segundo];

  // Orden descendente para que los índices
  // no cambien al reemplazar dentro de una regla.
  ubicaciones.sort((a, b) => {

    if (a.nombreRegla !== b.nombreRegla) {
      return a.nombreRegla.localeCompare(b.nombreRegla);
    }

    return b.indice - a.indice;
  });

  for (const ubicacion of ubicaciones) {

    const regla = gramatica[ubicacion.nombreRegla];

    regla.splice(
      ubicacion.indice,
      2,
      nombreRegla
    );
  }
}


// ======================================================
// UTILIDAD DE REGLAS
// ======================================================

function aplicarUtilidadReglas(gramatica) {

  let cambio = true;

  while (cambio) {

    cambio = false;

    for (const nombreRegla of Object.keys(gramatica)) {

      if (nombreRegla === "S") {
        continue;
      }

      let apariciones = 0;
      let ubicacion = null;

      for (const nombrePadre of Object.keys(gramatica)) {

        const reglaPadre = gramatica[nombrePadre];

        for (let i = 0; i < reglaPadre.length; i++) {

          if (reglaPadre[i] === nombreRegla) {

            apariciones++;

            ubicacion = {
              nombrePadre,
              indice: i
            };
          }
        }
      }

      // Si una regla se usa una sola vez,
      // se sustituye por su contenido.
      if (apariciones === 1) {

        const reglaPadre = gramatica[ubicacion.nombrePadre];

        reglaPadre.splice(
          ubicacion.indice,
          1,
          ...gramatica[nombreRegla]
        );

        delete gramatica[nombreRegla];

        cambio = true;

        break;
      }

      // Si no se utiliza, se elimina.
      if (apariciones === 0) {

        delete gramatica[nombreRegla];

        cambio = true;

        break;
      }
    }
  }
}


// ======================================================
// DIFICULTAD ALGORÍTMICA PROMEDIO
// ======================================================

function dificultadAlgoritmicaPromedio(algoritmos, indice) {

  if (!Array.isArray(algoritmos) || algoritmos.length === 0) {
    return 1;
  }

  let suma = 0;

  for (const algoritmo of algoritmos) {

    suma += calculoDifAlgoritmica(algoritmo, indice);
  }

  return Math.max(1, suma / algoritmos.length);
}


// ======================================================
// DIFICULTAD ALGORÍTMICA TOTAL
// ======================================================

function dificultadAlgoritmicaTotal(algoritmos, indice) {

  let sumaOriginales = 0;
  let sumaEspejos = 0;

  for (const algoritmo of algoritmos) {

    const dificultad =
      calculoDifAlgoritmica(algoritmo, indice);

    if (algoritmo.tipo === "original") {

      sumaOriginales += dificultad;

    } else if (algoritmo.tipo === "espejo") {

      sumaEspejos += dificultad;
    }
  }

  const total = sumaOriginales + sumaEspejos / 2;

  return Math.max(1, total);
}


// ======================================================
// DIFICULTAD TOTAL DEL CUBO
// ======================================================

function calcularDificultadTotal(cubo, algoritmos, indice) {

  const DA = dificultadAlgoritmicaTotal(
    algoritmos,
    indice
  );

  const DAP = dificultadAlgoritmicaPromedio(
    algoritmos,
    indice
  );

  const AB = e ** Number(cubo.difBlock);
  const AD = e ** Number(cubo.difDeform);

  const NP = obtenerCantidadParidades(cubo);

  // Se conserva la estructura de agregación anterior.
  // La dificultad algorítmica individual ya se calcula con V3.
  return DA * AB * AD + NP * DAP;
}


// ======================================================
// VER DETALLES DE UN CUBO
// ======================================================

function verCubo(event) {

  const boton = event.target.closest("button");

  if (!boton) {
    return;
  }

  const index = Number(boton.dataset.index);

  if (cuboActivo === index) {

    cerrarDetalle();

  } else {

    cuboActivo = index;

    mostrarSoloFila(index);

    mostrarDetalle(index);
  }
}


// ======================================================
// MOSTRAR SOLAMENTE LA FILA SELECCIONADA
// ======================================================

function mostrarSoloFila(index) {

  const filas = document.getElementById("cuerpoTabla").rows;

  for (let i = 0; i < filas.length; i++) {

    filas[i].style.display = (i === index) ? "" : "none";
  }
}


// ======================================================
// RESTAURAR TABLA
// ======================================================

function restaurarTabla() {

  const filas = document.getElementById("cuerpoTabla").rows;

  for (let i = 0; i < filas.length; i++) {
    filas[i].style.display = "";
  }
}


// ======================================================
// MOSTRAR DETALLE DEL CUBO
// ======================================================

function mostrarDetalle(i) {

  const cont = document.getElementById("detalleCubo");

  cont.hidden = false;

  const cubo = TablaCubos[i];
  const algs = ConjuntoAlgoritmos[i];
  const indice = window.IndicesMovimientos[i];

  const dificultadTotal =
    calcularDificultadTotal(cubo, algs, indice);

  document.getElementById("detalleHeader").innerHTML = `
    <h2>${cubo.cubo}</h2>
    <p>Piezas: ${cubo.cantPiezas}</p>
    <p>Dificultad total: ${setPrecision(dificultadTotal)} gands</p>
  `;

  document.getElementById("detalleContenido").textContent =
    "Cargando descripción...";

  document.getElementById("detalleFooter").innerHTML = "";

  const botonCerrar = document.createElement("button");

  botonCerrar.textContent = "Cerrar";
  botonCerrar.addEventListener("click", cerrarDetalle);

  document.getElementById("detalleFooter").appendChild(botonCerrar);

  cargarDescripcion(i);
}


// ======================================================
// CERRAR DETALLE
// ======================================================

function cerrarDetalle() {

  solicitudDescripcion++;

  document.getElementById("detalleCubo").hidden = true;

  document.getElementById("detalleHeader").innerHTML = "";
  document.getElementById("detalleContenido").innerHTML = "";
  document.getElementById("detalleFooter").innerHTML = "";

  restaurarTabla();

  cuboActivo = null;
}


// ======================================================
// CARGAR DESCRIPCIÓN
// ======================================================

async function cargarDescripcion(cuboId) {

  const cubo = TablaCubos[cuboId];

  const cont = document.getElementById("detalleContenido");

  const solicitudActual = ++solicitudDescripcion;

  try {

    const rutas = obtenerRutas(cubo);

    const respuesta = await fetch(rutas.descripcion);

    if (!respuesta.ok) {
      throw new Error("No se pudo cargar la descripción.");
    }

    const elementos = await respuesta.json();

    if (solicitudActual !== solicitudDescripcion) {
      return;
    }

    cont.innerHTML = "";

    let ultimoFueInline = false;
    let ultimoParrafo = null;
    let ultimoLi = null;
    let filaImagenes = null;

    for (const elemento of elementos) {

      if (elemento.tipo === "imagen") {

        if (!filaImagenes) {

          filaImagenes = document.createElement("div");
          filaImagenes.className = "fila-imagenes";

          cont.appendChild(filaImagenes);
        }

        const img = document.createElement("img");

        img.src = elemento.contenido;
        img.alt = `Imagen de ${cubo.cubo}`;

        ultimoParrafo = null;
        ultimoLi = null;
        ultimoFueInline = false;

        filaImagenes.appendChild(img);
      }

      else if (elemento.tipo === "texto") {

        if (ultimoFueInline && ultimoParrafo) {

          ultimoParrafo.append(
            document.createTextNode(elemento.contenido)
          );

        } else if (ultimoFueInline && ultimoLi) {

          ultimoLi.append(
            document.createTextNode(elemento.contenido)
          );

        } else {

          const p = document.createElement("p");

          p.textContent = elemento.contenido;

          cont.appendChild(p);

          ultimoParrafo = p;
          ultimoLi = null;
        }

        ultimoFueInline = false;
      }

      else if (elemento.tipo === "titulo") {

        const h = document.createElement("h3");

        h.textContent = elemento.contenido;

        ultimoParrafo = null;
        ultimoLi = null;
        ultimoFueInline = false;

        cont.appendChild(h);
      }

      else if (elemento.tipo === "formula") {

        const div = document.createElement("div");

        div.className = "formula";
        div.textContent = `\\[${elemento.contenido}\\]`;

        ultimoParrafo = null;
        ultimoLi = null;
        ultimoFueInline = false;

        cont.appendChild(div);
      }

      else if (elemento.tipo === "formulaInline") {

        const span = document.createElement("span");

        span.className = "ExplicacionFormulas";
        span.textContent = `\\(${elemento.contenido}\\)`;

        if (ultimoParrafo) {
          ultimoParrafo.appendChild(span);
        } else if (ultimoLi) {
          ultimoLi.appendChild(span);
        } else {
          cont.appendChild(span);
        }

        ultimoFueInline = true;
      }

      else if (elemento.tipo === "lista") {

        const ul = document.createElement("ul");

        for (const item of elemento.contenido) {

          const li = document.createElement("li");

          li.textContent = item;

          ul.appendChild(li);

          ultimoLi = li;
        }

        ultimoParrafo = null;
        ultimoFueInline = false;

        cont.appendChild(ul);
      }

      if (elemento.tipo !== "imagen") {
        filaImagenes = null;
      }
    }

    if (window.MathJax && MathJax.typesetPromise) {
      await MathJax.typesetPromise([cont]);
    }

  } catch (error) {

    console.error(
      `Error al cargar la descripción de ${cubo.cubo}:`,
      error
    );

    if (solicitudActual === solicitudDescripcion) {

      cont.textContent =
        "No se pudo cargar la descripción de este cubo.";
    }
  }
}
