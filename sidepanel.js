const sheetUrlInput = document.getElementById("sheetUrl");
const openaiKeyInput = document.getElementById("openaiKey");
const openaiModelInput = document.getElementById("openaiModel");
const startRowInput = document.getElementById("startRow");
const endRowInput = document.getElementById("endRow");
const pauseAfterFillInput = document.getElementById("pauseAfterFill");
const btnSave = document.getElementById("btnSave");
const btnStart = document.getElementById("btnStart");
const btnStop = document.getElementById("btnStop");
const statusBox = document.getElementById("statusBox");
const tabButtons = document.querySelectorAll(".tab-btn");
const tabPanels = document.querySelectorAll(".tab-panel");

function cleanAscii(val) {
  return String(val || "").replace(/[^\x21-\x7E]/g, "").trim();
}

function setRunningUI(isRunning) {
  btnStart.disabled = isRunning;
  btnStop.disabled = !isRunning;
}

function switchTab(tabId) {
  tabButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabId);
  });
  tabPanels.forEach((panel) => {
    panel.classList.toggle("active", panel.id === tabId);
  });
}

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

chrome.storage.local.get(
  ["sheetUrl", "openaiKey", "openaiModel", "startRow", "endRow", "pauseAfterFill", "statusText", "isRunning"],
  (data) => {
    if (data.sheetUrl) sheetUrlInput.value = cleanAscii(data.sheetUrl);
    if (data.openaiKey) openaiKeyInput.value = cleanAscii(data.openaiKey);
    openaiModelInput.value = cleanAscii(data.openaiModel) || "gpt-6-luna";
    if (data.startRow) startRowInput.value = data.startRow;
    if (data.endRow) endRowInput.value = data.endRow;
    if (typeof data.pauseAfterFill === "boolean") {
      pauseAfterFillInput.checked = data.pauseAfterFill;
    }
    if (data.statusText) {
      statusBox.textContent = data.statusText;
    }
    setRunningUI(Boolean(data.isRunning));
  }
);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.statusText) {
    statusBox.textContent = changes.statusText.newValue;
  }
  if (changes.isRunning) {
    setRunningUI(Boolean(changes.isRunning.newValue));
  }
});

btnSave.addEventListener("click", () => {
  const cleanSheetUrl = cleanAscii(sheetUrlInput.value);
  const cleanOpenaiKey = cleanAscii(openaiKeyInput.value);
  const cleanOpenaiModel = cleanAscii(openaiModelInput.value) || "gpt-6-luna";

  sheetUrlInput.value = cleanSheetUrl;
  openaiKeyInput.value = cleanOpenaiKey;
  openaiModelInput.value = cleanOpenaiModel;

  chrome.storage.local.set(
    {
      sheetUrl: cleanSheetUrl,
      openaiKey: cleanOpenaiKey,
      openaiModel: cleanOpenaiModel
    },
    () => {
      statusBox.textContent = `✅ Configuración guardada (Modelo: ${cleanOpenaiModel}).`;
      switchTab("runTab");
    }
  );
});

btnStart.addEventListener("click", () => {
  const sheetUrl = cleanAscii(sheetUrlInput.value);
  const openaiKey = cleanAscii(openaiKeyInput.value);
  const openaiModel = cleanAscii(openaiModelInput.value) || "gpt-6-luna";
  const startRow = parseInt(startRowInput.value, 10) || 2;
  const endRow = parseInt(endRowInput.value, 10) || startRow;
  const pauseAfterFill = pauseAfterFillInput.checked;

  if (!sheetUrl || !openaiKey) {
    statusBox.textContent = "⚠️ Configura la URL de Google Sheets y tu OpenAI API Key en la pestaña 'Configuración'.";
    switchTab("configTab");
    return;
  }

  if (startRow < 2 || endRow < startRow) {
    statusBox.textContent = "⚠️ Revisa el rango: la fila inicio debe ser ≥ 2 y la fila final ≥ fila inicio.";
    return;
  }

  chrome.storage.local.set(
    {
      startRow,
      endRow,
      pauseAfterFill,
      isRunning: true,
      statusText: `⏳ Iniciando lote (filas ${startRow} a ${endRow}) con ${openaiModel}...`
    },
    () => {
      chrome.runtime.sendMessage({
        action: "START_BATCH",
        config: { sheetUrl, openaiKey, openaiModel, startRow, endRow, pauseAfterFill }
      });
    }
  );
});

btnStop.addEventListener("click", () => {
  chrome.runtime.sendMessage({ action: "STOP_BATCH" });
  statusBox.textContent = "⏹ Deteniendo proceso...";
  setRunningUI(false);
});