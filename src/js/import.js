import {
  loadTheme,
  createSetTemplate,
  getState,
  saveFullState,
  updateState,
  generateNavbar,
  messageDialog,
} from "./lib.js";

import Papa from "papaparse";

const nav = generateNavbar();
document.body.prepend(nav);

let state;

async function initApp() {
  state = await getState();
  if (state) {
    loadTheme(state.userPrefs.theme);
  }
}

const SEPARATOR_OPTIONS = {
  tab: "\t",
  comma: ",",
  semicolon: ";",
  pipe: "|",
};

function parseCSV(text, separator) {
  if (!text || !text.trim()) return [];

  const normalizedText = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  const result = Papa.parse(normalizedText, {
    delimiter: separator || undefined,
    header: false,
    skipEmptyLines: true,
    dynamicTyping: false,
  });

  // Convert to array of { term, def } pairs
  const rows = result.data.filter(row => row.length >= 2);
  return rows.map(row => ({
    term: row[0] ? String(row[0]).trim() : "",
    def: row[1] ? String(row[1]).trim() : "",
  })).filter(item => item.term && item.def);
}

function parseFlashcards(text, userSeparator) {
  const separator = userSeparator || null;
  return parseCSV(text, separator);
}

async function handleImport() {
  let text = "";
  let file;
  const method = document.getElementById("paste-section").classList.contains("active") ? "paste" : "file";
  const selectedSeparator = document.querySelector("input[name='separator']:checked");
  const userSeparator = selectedSeparator ? SEPARATOR_OPTIONS[selectedSeparator.value] : null;

  if (method === "paste") {
    text = document.getElementById("import-text").value;
  } else {
    const fileInput = document.getElementById("file-input");
    file = fileInput.files[0];
    
    if (!file) {
      messageDialog("Please select a file first.", { title: "Notice" });
      return;
    }
    text = await file.text();
  }

  const cards = parseFlashcards(text, userSeparator);

  if (cards.length === 0) {
    messageDialog("No valid flashcards found. Please check the format.\nTip: are you using the correct separator?", { title: "Notice" });
    return;
  }

  const newSetId = `i${Date.now()}`;
  const newSet = createSetTemplate("flashcards");
  newSet.name = file.name.replace(/\.(?:txt|csv|md|json)\b/gmi, ""); // remove file extension
  
  newSet.questions = cards.map(card => ({
    id: crypto.randomUUID(),
    text: card.term.trim(),
    type: "flashcard",
    options: [],
    expectedAnswer: card.def.trim(),
    image: null
  }));

  const currentState = await getState();
  currentState.sets[newSetId] = newSet;
  
  await saveFullState(currentState);
  window.location.href = "./index.html";
}

const methodPaste = document.getElementById("method-paste");
const methodFile = document.getElementById("method-file");
const pasteSection = document.getElementById("paste-section");
const fileSection = document.getElementById("file-section");

methodPaste.addEventListener("click", () => {
  methodPaste.classList.add("active");
  methodFile.classList.remove("active");
  pasteSection.classList.add("active");
  fileSection.classList.remove("active");
});

methodFile.addEventListener("click", () => {
  methodFile.classList.add("active");
  methodPaste.classList.remove("active");
  fileSection.classList.add("active");
  pasteSection.classList.remove("active");
});

const browseBtn = document.getElementById("browse-btn");
const fileInput = document.getElementById("file-input");
const dropZone = document.getElementById("drop-zone");

browseBtn.addEventListener("click", () => fileInput.click());

["dragenter", "dragover", "dragleave", "drop"].forEach(eventName => {
  dropZone.addEventListener(eventName, (e) => {
    e.preventDefault();
    e.stopPropagation();
  }, false);
});

dropZone.addEventListener("dragover", () => dropZone.classList.add("drag-over"));
dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));

dropZone.addEventListener("drop", (e) => {
  dropZone.classList.remove("drag-over");
  const files = e.dataTransfer.files;
  if (files.length > 0) {
    fileInput.files = files;
    dropZone.querySelector("p").textContent = `Selected: ${files[0].name}`;
  }
});

fileInput.addEventListener("change", () => {
  if (fileInput.files.length > 0) {
    const file = fileInput.files[0];
    const extension = file.name.toLowerCase().split(".").pop();
    
    // automatically select the ; separator for CSV
    if (extension === "csv") {
      const separatorRadio = document.querySelector(`input[name="separator"][value="semicolon"]`);
      if (separatorRadio) {
        separatorRadio.checked = true;
      }
    }
    
    dropZone.querySelector("p").textContent = `Selected: ${file.name}`;
  }
});

await initApp();

document.getElementById("import-btn").addEventListener("click", handleImport);
