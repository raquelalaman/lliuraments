// Lliuraments — DOM code: fetches /api/data and renders the board.
// All data comes from the server; nothing is hardcoded here.

import {
  cellStatus,
  findDelivery,
  formatDate,
  statusLabel,
} from "./lliuraments.js";

const scrollWrap = document.querySelector(".taula-scroll");
const statusMessage = document.getElementById("estat");
const headRow = document.getElementById("capcalera-practiques");
const tableBody = document.getElementById("cossos-estudiants");

const ERROR_MESSAGE = "No s'han pogut carregar les dades.";

/** Show the error message and hide the (possibly empty) table. */
function showError() {
  statusMessage.textContent = ERROR_MESSAGE;
  statusMessage.classList.add("is-error");
  statusMessage.hidden = false;
  scrollWrap.hidden = true;
}

/** Build one status cell: a badge-like td with a class and an aria-label. */
function createStatusCell(status, columnTitle) {
  const cell = document.createElement("td");
  cell.className = `cell estat estat--${status}`;
  const label = statusLabel(status);
  // The status is never conveyed by colour alone: the text is always there
  // and the aria-label repeats it for assistive technology.
  cell.setAttribute("aria-label", label);
  cell.dataset.label = columnTitle;
  cell.textContent = label;
  return cell;
}

/** Render the whole board: one row per student, one column per practice. */
function renderBoard({ practices, students, deliveries }) {
  headRow.replaceChildren();
  tableBody.replaceChildren();

  const corner = document.createElement("th");
  corner.scope = "col";
  corner.textContent = "Alumne";
  headRow.append(corner);

  for (const practice of practices) {
    const head = document.createElement("th");
    head.scope = "col";
    // Header cell: practice title plus its due date as DD/MM/YYYY.
    head.textContent = `${practice.title} — ${formatDate(practice.dueDate)}`;
    headRow.append(head);
  }

  for (const student of students) {
    const row = document.createElement("tr");

    const nameCell = document.createElement("th");
    nameCell.scope = "row";
    nameCell.textContent = student.name;
    row.append(nameCell);

    for (const practice of practices) {
      const delivery = findDelivery(deliveries, student.id, practice.id);
      const status = cellStatus(delivery, practice);
      row.append(
        createStatusCell(status, `${practice.title} — ${formatDate(practice.dueDate)}`),
      );
    }

    tableBody.append(row);
  }

  statusMessage.hidden = true;
  scrollWrap.hidden = false;
}

async function loadBoard() {
  statusMessage.textContent = "Carregant les dades…";
  statusMessage.hidden = false;
  try {
    const response = await fetch("/api/data", { cache: "no-store" });
    if (!response.ok) {
      showError();
      return;
    }
    const data = await response.json();
    renderBoard(data);
  } catch {
    // Network failure or malformed answer: never leave a blank page.
    showError();
  }
}

loadBoard();
