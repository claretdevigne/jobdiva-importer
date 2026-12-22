let stopRequested = false;

function setupGlobalSidePanel() {
  chrome.sidePanel.setOptions({
    path: "sidepanel.html",
    enabled: true
  }).catch(() => {});

  chrome.sidePanel.setPanelBehavior({
    openPanelOnActionClick: true
  }).catch(() => {});
}

chrome.runtime.onInstalled.addListener(setupGlobalSidePanel);
chrome.runtime.onStartup.addListener(setupGlobalSidePanel);
setupGlobalSidePanel();

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function sanitizeAscii(str) {
  return String(str || "").replace(/[^\x21-\x7E]/g, "").trim();
}

async function reportStep(stepText, isRunning = true) {
  chrome.storage.local.set({ statusText: stepText, isRunning });
}

async function bringTabToFront(tab) {
  if (!tab) return;
  await chrome.windows.update(tab.windowId, { focused: true });
  await chrome.tabs.update(tab.id, { active: true });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "START_BATCH") {
    stopRequested = false;
    runBatch(msg.config);
  } else if (msg.action === "STOP_BATCH") {
    stopRequested = true;
    reportStep("⏹ Proceso detenido por el usuario.", false);
  } else if (msg.action === "IMPORT_SINGLE_PROFILE") {
    chrome.storage.local.get(["openaiKey", "openaiModel", "sheetUrl"], (stored) => {
      const openaiKey = sanitizeAscii(stored.openaiKey);
      const openaiModel = sanitizeAscii(stored.openaiModel) || "gpt-6-luna";
      const sheetUrl = sanitizeAscii(stored.sheetUrl);

      if (!openaiKey || !openaiKey.startsWith("sk-")) {
        reportStep("❌ Configura tu OpenAI API Key en el panel antes de usar 'Agregar a JD'.", false);
        sendResponse({ started: false });
        return;
      }

      sendResponse({ started: true });
      runSingleProfileImport(sender.tab?.id, msg.url, openaiKey, openaiModel, sheetUrl);
    });
    return true;
  }
});

// Detecta si JobDiva pide login (input[type="password"] o URL de login) y espera hasta que el usuario inicie sesión
async function waitForJobDivaLoginIfNeeded(jdTab) {
  for (let i = 0; i < 90; i++) { // Hasta 3 minutos (90 * 2s)
    if (stopRequested) return false;

    const results = await chrome.scripting
      .executeScript({
        target: { tabId: jdTab.id, allFrames: true },
        func: () => {
          const hasPasswordField = Boolean(
            document.querySelector('input[type="password"]')
          );
          const isLoginUrl = /login|signin/i.test(window.location.href);
          return hasPasswordField || isLoginUrl;
        }
      })
      .catch(() => []);

    const needsLogin = results.some((r) => r && r.result === true);
    if (!needsLogin) return true;

    await bringTabToFront(jdTab);
    await reportStep(
      "🔐 JobDiva cerró sesión. Inicia sesión en la pestaña de JobDiva; la extensión continuará automáticamente...",
      true
    );
    await sleep(2000);
  }

  await reportStep("⏱ Tiempo de espera agotado para iniciar sesión en JobDiva.", false);
  return false;
}

// Importa únicamente el perfil de LinkedIn donde pulsaste "Agregar a JD" y actualiza Google Sheets
async function runSingleProfileImport(liTabId, url, openaiKey, openaiModel, sheetUrl) {
  try {
    await reportStep("⏳ Extrayendo perfil actual de LinkedIn...", true);

    const [{ result: liData }] = await chrome.scripting.executeScript({
      target: { tabId: liTabId },
      files: ["content_linkedin.js"]
    });

    if (!liData || !liData.ok) {
      await reportStep("⚠️ No se pudo extraer este perfil de LinkedIn.", false);
      return;
    }

    await reportStep(`⏳ Analizando perfil con ${openaiModel}...`, true);
    const parsedCandidate = await parseWithOpenAI(
      openaiKey,
      openaiModel,
      url,
      liData.headerText || "",
      liData.experienceText || "",
      liData.contactText || ""
    );
    parsedCandidate.linkedinUrl = url;

    const fullName = `${parsedCandidate.firstName} ${parsedCandidate.lastName}`.trim();
    const targetWindow = await getTargetBrowserWindow();
    const jdTab = await findOrOpenMainJobDivaTab(targetWindow.id);
    await bringTabToFront(jdTab);
    await waitForTabLoad(jdTab.id);

    const loggedIn = await waitForJobDivaLoginIfNeeded(jdTab);
    if (!loggedIn) return;

    await sleep(600);
    await chrome.scripting.executeScript({
      target: { tabId: jdTab.id, allFrames: true },
      files: ["content_jobdiva.js"]
    });

    const clickResults = await chrome.scripting.executeScript({
      target: { tabId: jdTab.id, allFrames: true },
      func: () => window.__openNewCandidatePage()
    });

    if (clickResults.some((r) => r.result && r.result.clicked)) {
      await reportStep(`⏳ Abriendo New Candidate para ${fullName}...`, true);
      await sleep(3200);
      await chrome.scripting.executeScript({
        target: { tabId: jdTab.id, allFrames: true },
        files: ["content_jobdiva.js"]
      });
    }

    await reportStep(`⏳ Rellenando y guardando ${fullName} en JobDiva...`, true);
    const frameResults = await chrome.scripting.executeScript({
      target: { tabId: jdTab.id, allFrames: true },
      func: (cand) => window.__fillJobDivaForm(cand),
      args: [parsedCandidate]
    });

    const formFrame = frameResults.map((r) => r.result).find((res) => res && res.foundInThisFrame);
    if (!formFrame || !formFrame.ok) {
      await reportStep(`❌ Error en JobDiva: ${formFrame?.error || "No se encontró el formulario."}`, false);
      return;
    }

    await sleep(2500);
    await closeCreatedCandidateTabs();
    await bringTabToFront(jdTab);

    // Actualizar o agregar la fila en Google Sheets y mostrar el resultado real
    let sheetMsg = "";
    if (sheetUrl && sheetUrl.startsWith("https://")) {
      const sheetResult = await markUrlInSheet(sheetUrl, url, "Cargado", fullName);
      sheetMsg = sheetResult.ok
        ? ` | Sheet: ${sheetResult.mode}${sheetResult.row ? " (fila " + sheetResult.row + ")" : ""}`
        : ` | Error Sheet: ${sheetResult.error}`;
    } else {
      sheetMsg = " | Sin URL de Sheet configurada.";
    }

    await reportStep(
      `✅ Perfil agregado desde LinkedIn: ${fullName} (${parsedCandidate.country} - ${parsedCandidate.state})${sheetMsg}`,
      false
    );
  } catch (err) {
    await reportStep(`❌ Error importando perfil: ${err.message}`, false);
  }
}

async function markUrlInSheet(sheetUrl, url, status, name) {
  try {
    const resp = await fetch(sheetUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ url, status, name })
    });
    const text = await resp.text();
    return JSON.parse(text);
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function runBatch(config) {
  const sheetUrl = sanitizeAscii(config.sheetUrl);
  const openaiKey = sanitizeAscii(config.openaiKey);
  const openaiModel = sanitizeAscii(config.openaiModel) || "gpt-6-luna";
  const batchLimit = parseInt(config.batchLimit, 10) || 3;
  const pauseAfterFill = Boolean(config.pauseAfterFill);
  let processedCount = 0;

  if (!sheetUrl.startsWith("https://")) {
    await reportStep("❌ Error: La URL de Google Apps Script no es válida.", false);
    return;
  }
  if (!openaiKey.startsWith("sk-")) {
    await reportStep("❌ Error: La OpenAI API Key debe empezar con sk- (sin comillas).", false);
    return;
  }

  try {
    while (!stopRequested && processedCount < batchLimit) {
      const currentNum = processedCount + 1;

      // PASO 1: Consultar Google Sheets
      await reportStep(`[${currentNum}/${batchLimit}] Paso 1/6: Buscando candidato #${currentNum} en Google Sheets...`, true);
      const sheetResp = await fetch(sheetUrl);
      const nextItem = await sheetResp.json();

      if (!nextItem.ok) {
        await reportStep(`✅ ${nextItem.message || "No hay más candidatos pendientes."}`, false);
        break;
      }

      const { row, url } = nextItem;

      // PASO 2: Abrir LinkedIn en primer plano
      await reportStep(`[${currentNum}/${batchLimit}] Paso 2/6 (Fila ${row}): Abriendo LinkedIn en primer plano...`, true);
      const targetWindow = await getTargetBrowserWindow();
      const liTab = await chrome.tabs.create({
        windowId: targetWindow.id,
        url,
        active: true
      });
      await bringTabToFront(liTab);
      await waitForTabLoad(liTab.id);
      await sleep(2500);

      // PASO 3: Extraer datos en LinkedIn
      await reportStep(`[${currentNum}/${batchLimit}] Paso 3/6 (Fila ${row}): Extrayendo cabecera, contacto y experiencia...`, true);
      const [{ result: liData }] = await chrome.scripting.executeScript({
        target: { tabId: liTab.id },
        files: ["content_linkedin.js"]
      });

      await chrome.tabs.remove(liTab.id);

      if (!liData || !liData.ok) {
        await markRowInSheet(sheetUrl, row, "Error LinkedIn", "");
        await reportStep(`⚠️ Fila ${row}: No se pudo leer LinkedIn. Saltando al siguiente...`, true);
        continue;
      }

      // PASO 4: Analizar con OpenAI usando el modelo seleccionado
      await reportStep(`[${currentNum}/${batchLimit}] Paso 4/6 (Fila ${row}): Analizando datos con ${openaiModel}...`, true);
      const parsedCandidate = await parseWithOpenAI(
        openaiKey,
        openaiModel,
        url,
        liData.headerText || "",
        liData.experienceText || "",
        liData.contactText || ""
      );
      parsedCandidate.linkedinUrl = url;

      // PASO 5: Traer pestaña principal de JobDiva al frente y verificar sesión
      const fullName = `${parsedCandidate.firstName} ${parsedCandidate.lastName}`.trim();
      await reportStep(`[${currentNum}/${batchLimit}] Paso 5/6: Trayendo JobDiva al frente para ${fullName}...`, true);
      const jdTab = await findOrOpenMainJobDivaTab(targetWindow.id);
      await bringTabToFront(jdTab);
      await waitForTabLoad(jdTab.id);

      const loggedIn = await waitForJobDivaLoginIfNeeded(jdTab);
      if (!loggedIn) break;

      await sleep(600);

      // PASO 6A: Hacer clic en "New Candidate" si está en el menú principal
      await chrome.scripting.executeScript({
        target: { tabId: jdTab.id, allFrames: true },
        files: ["content_jobdiva.js"]
      });

      const clickResults = await chrome.scripting.executeScript({
        target: { tabId: jdTab.id, allFrames: true },
        func: () => window.__openNewCandidatePage()
      });

      const didClickNewCandidate = clickResults.some((r) => r.result && r.result.clicked);
      if (didClickNewCandidate) {
        await reportStep(`[${currentNum}/${batchLimit}] Paso 6/6: Abriendo formulario New Candidate...`, true);
        await sleep(3200);
        await chrome.scripting.executeScript({
          target: { tabId: jdTab.id, allFrames: true },
          files: ["content_jobdiva.js"]
        });
      }

      // PASO 6B: Rellenar formulario y guardar
      await reportStep(`[${currentNum}/${batchLimit}] Paso 6/6: Rellenando y guardando ${fullName}...`, true);
      const frameResults = await chrome.scripting.executeScript({
        target: { tabId: jdTab.id, allFrames: true },
        func: (cand) => window.__fillJobDivaForm(cand),
        args: [parsedCandidate]
      });

      const formFrame = frameResults.map((r) => r.result).find((res) => res && res.foundInThisFrame);

      if (!formFrame) {
        await reportStep("❌ No encontré el formulario 'New Candidate'. Ábrelo en JobDiva y pulsa Iniciar.", false);
        break;
      }

      if (!formFrame.ok) {
        await reportStep(`❌ Error llenando JobDiva: ${formFrame.error}`, false);
        break;
      }

      // Esperar 2.5s por si JobDiva abrió pestaña de perfil creado (viewcandidate) y cerrarla
      await sleep(2500);
      await closeCreatedCandidateTabs();
      await bringTabToFront(jdTab);

      // Marcar fila en Google Sheets
      await markRowInSheet(sheetUrl, row, "Cargado", fullName);
      processedCount++;

      if (pauseAfterFill) {
        await reportStep(
          `✅ Candidato #${processedCount} guardado (${fullName} — ${parsedCandidate.country} / ${parsedCandidate.state}).\nPulsa "Iniciar" para continuar.`,
          false
        );
        break;
      }

      await reportStep(
        `✅ Guardado ${fullName} (${processedCount}/${batchLimit}) [${parsedCandidate.country} - ${parsedCandidate.state}].\nContinuando con el siguiente...`,
        true
      );
      await sleep(3000 + Math.random() * 2500);
    }

    if (!pauseAfterFill && !stopRequested && processedCount > 0) {
      await reportStep(`🎉 Lote completado: ${processedCount} de ${batchLimit} candidatos creados en JobDiva.`, false);
    }
  } catch (err) {
    await reportStep(`❌ Error inesperado: ${err.message}`, false);
  }
}

function inferCountryFromSubdomain(linkedinUrl) {
  const match = linkedinUrl.match(/^https?:\/\/([a-z]{2})\.linkedin\.com/i);
  if (!match) return "";
  const code = match[1].toLowerCase();
  const map = {
    ar: "Argentina",
    co: "Colombia",
    mx: "Mexico",
    cl: "Chile",
    pe: "Peru",
    uy: "Uruguay",
    ec: "Ecuador",
    ve: "Venezuela",
    cr: "Costa Rica",
    pa: "Panama",
    gt: "Guatemala",
    sv: "El Salvador",
    hn: "Honduras",
    ni: "Nicaragua",
    do: "Dominican Republic",
    bo: "Bolivia",
    py: "Paraguay",
    es: "Spain",
    br: "Brazil",
    ca: "Canada",
    uk: "United Kingdom"
  };
  return map[code] || "";
}

async function parseWithOpenAI(cleanApiKey, modelName, linkedinUrl, headerText, experienceText, contactText) {
  const slugMatch = linkedinUrl.match(/linkedin\.com\/in\/([^/?#]+)/i);
  const slug = slugMatch ? slugMatch[1].toLowerCase().replace(/[^a-z0-9-]/g, "") : `candidate-${Date.now()}`;
  const fallbackEmail = `${slug}@noemail.linkedin.com`;
  const subdomainCountry = inferCountryFromSubdomain(linkedinUrl);

  const prompt = `Extrae y normaliza los datos reales de este perfil de LinkedIn para ingresarlos en un formulario ATS (JobDiva).
Fecha actual de referencia: December 2026.
URL: ${linkedinUrl}
País detectado por subdominio de URL: ${subdomainCountry || "No especificado (www)"}

--- CABECERA DEL PERFIL ---
${headerText}

--- SECCIÓN EXPERIENCIA ---
${experienceText}

--- INFORMACIÓN DE CONTACTO ---
${contactText}

Reglas estrictas:
1. Devuelve ÚNICAMENTE un objeto JSON válido con las claves: "firstName", "lastName", "email", "phone", "city", "state", "zipCode", "country", "jobTitle", "company", "startMonth", "startYear", "endMonth", "endYear", "summary".
2. EMAIL (MUY IMPORTANTE): Revisa con lupa "--- INFORMACIÓN DE CONTACTO ---" y "--- CABECERA DEL PERFIL ---". Si aparece CUALQUIER correo electrónico real (con @, ej. gmail, hotmail, outlook, corporativo), úsalo tal cual. SOLO si NO existe absolutamente ningún correo real en el texto, usa: "${fallbackEmail}".
3. TELÉFONO (MUY IMPORTANTE): Revisa "--- INFORMACIÓN DE CONTACTO ---". Si aparece un número de teléfono real, extrae sus dígitos (sin signos + ni guiones); SOLO si NO existe ningún teléfono real en el texto, usa: "0000000000".
4. UBICACIÓN DEL CANDIDATO ("country", "state", "city", "zipCode"):
  - Usa EXCLUSIVAMENTE la ubicación del candidato en "--- CABECERA DEL PERFIL ---" (NO uses el país de la empresa en "--- SECCIÓN EXPERIENCIA ---").
  - Si "--- CABECERA DEL PERFIL ---" menciona una ubicación (por ejemplo "Estados Unidos", "Miami, Florida, Estados Unidos", "Buenos Aires, Argentina"), ese es el país real del candidato ("United States", "Argentina", etc.).
  - Si "--- CABECERA DEL PERFIL ---" NO muestra país o es ambiguo, usa el "País detectado por subdominio de URL" (${subdomainCountry || "United States"}).
  - "country" siempre en inglés estándar de JobDiva: "United States", "Argentina", "Colombia", "Mexico", "Spain", "Chile", "Peru", "Uruguay", "Brazil", "Canada".
  - "city" y "state" NUNCA pueden quedar vacíos ni contener el nombre del país. Si solo aparece el país sin ciudad ni estado/provincia, usa la capital/ciudad principal y un estado/provincia válido en JobDiva:
    - United States -> city: "Miami", state: "Florida", zipCode: "33101"
    - Argentina -> city: "Buenos Aires", state: "Buenos Aires", zipCode: "1000"
    - Colombia -> city: "Bogotá", state: "Cundinamarca", zipCode: "110111"
    - Mexico -> city: "Ciudad de México", state: "Ciudad de México", zipCode: "01000"
    - Peru -> city: "Lima", state: "Lima", zipCode: "15001"
    - Chile -> city: "Santiago", state: "Región Metropolitana", zipCode: "8320000"
    - Spain -> city: "Madrid", state: "Madrid", zipCode: "28001"
5. "jobTitle" y "company": extrae el cargo y la empresa del PRIMER puesto (el más reciente) que aparece en "--- SECCIÓN EXPERIENCIA ---". No inventes cargos.
6. FECHAS DE EXPERIENCIA (PROHIBIDO INVENTAR):
  - Lee la fecha exacta del primer puesto en "--- SECCIÓN EXPERIENCIA ---" (por ejemplo: "ago. de 2026 - actualidad" -> startMonth: "Aug", startYear: "2026", endMonth: "Dec", endYear: "2026").
  - "startMonth" y "endMonth" deben ser abreviaturas de 3 letras en inglés ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec").
  - Si el puesto actual dice "actualidad" o "Present", pon "endMonth": "Dec" y "endYear": "2026".
  - Si no se encontró ninguna fecha en el texto, devuelve "" (cadena vacía) en startMonth, startYear, endMonth y endYear. NUNCA inventes una fecha falsa.
7. "summary": descripción breve del puesto o perfil profesional (máximo 250 caracteres).`;

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${cleanApiKey}`
    },
    body: JSON.stringify({
      model: modelName,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Eres un extractor de datos exacto para reclutamiento. Jamás inventas fechas, correos ni teléfonos si existen en el texto. Respondes solo con JSON." },
        { role: "user", content: prompt }
      ]
    })
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`OpenAI API error (${response.status}): ${errText.slice(0, 180)}`);
  }

  const data = await response.json();
  return JSON.parse(data.choices[0].message.content);
}

async function closeCreatedCandidateTabs() {
  const createdTabs = await chrome.tabs.query({ url: "*://*.jobdiva.com/*viewcandidate*" });
  for (const tab of createdTabs) {
    try {
      await chrome.tabs.remove(tab.id);
    } catch (_) {}
  }
}

async function findOrOpenMainJobDivaTab(defaultWindowId) {
  const tabs = await chrome.tabs.query({ url: "*://*.jobdiva.com/*" });
  const mainTab = tabs.find((t) => !(t.url || "").toLowerCase().includes("viewcandidate"));
  if (mainTab) return mainTab;

  return await chrome.tabs.create({
    windowId: defaultWindowId,
    url: "https://www1.jobdiva.com/",
    active: true
  });
}

async function markRowInSheet(sheetUrl, row, status, name) {
  await fetch(sheetUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ row, status, name })
  });
}

async function getTargetBrowserWindow() {
  try {
    const lastFocused = await chrome.windows.getLastFocused({ windowTypes: ["normal"] });
    if (lastFocused) return lastFocused;
  } catch (_) {}
  const windows = await chrome.windows.getAll({ windowTypes: ["normal"] });
  return windows[0] || (await chrome.windows.create({ url: "about:blank" }));
}

function waitForTabLoad(tabId) {
  return new Promise((resolve) => {
    chrome.tabs.get(tabId, (tab) => {
      if (tab && tab.status === "complete") {
        resolve();
        return;
      }
      const listener = (id, info) => {
        if (id === tabId && info.status === "complete") {
          chrome.tabs.onUpdated.removeListener(listener);
          resolve();
        }
      };
      chrome.tabs.onUpdated.addListener(listener);
    });
  });
}