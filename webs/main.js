// Lliuraments — DOM code: fetches /api/data, renders the board and
// manages students (add / delete) through the API.
// All data comes from the server; nothing is hardcoded here.

import {
  cellStatus,
  findDelivery,
  formatDate,
  removeStudent,
  statusLabel,
} from "./lliuraments.js";

const scrollWrap = document.querySelector(".taula-scroll");
const statusMessage = document.getElementById("estat");
const headRow = document.getElementById("capcalera-practiques");
const tableBody = document.getElementById("cossos-estudiants");
const studentForm = document.getElementById("form-alumne");
const nameInput = document.getElementById("alumne-nom");
const groupInput = document.getElementById("alumne-grup");

const ERROR_MESSAGE = "No s'han pogut carregar les dades.";
const WRITE_ERROR_MESSAGE = "No s'ha pogut desar el canvi. Torneu-ho a provar.";

// The last data received from the server, kept so a failed write can be
// rolled back without refetching.
let lastData = null;

/** Show the error message and hide the (possibly empty) table. */
function showError() {
  statusMessage.textContent = ERROR_MESSAGE;
  statusMessage.classList.add("is-error");
  statusMessage.hidden = false;
  scrollWrap.hidden = true;
}

/** Show a write error without hiding the table that is still on screen. */
function showWriteError() {
  statusMessage.textContent = WRITE_ERROR_MESSAGE;
  statusMessage.classList.add("is-error");
  statusMessage.hidden = false;
}

/** Hide the status message after a successful render. */
function hideMessage() {
  statusMessage.hidden = true;
  statusMessage.classList.remove("is-error");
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

/** Build the "Elimina" button of one student row. */
function createDeleteCell(student) {
  const cell = document.createElement("td");
  cell.className = "cell cell-accions";
  cell.dataset.label = "Accions";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "botó botó--eliminar";
  button.textContent = "Elimina";
  button.addEventListener("click", () => {
    deleteStudent(student);
  });
  cell.append(button);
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

    // Last cell of every row: the delete button for this student.
    row.append(createDeleteCell(student));

    tableBody.append(row);
  }

  hideMessage();
  scrollWrap.hidden = false;
}

/**
 * Delete one student after a native confirm. The board is updated
 * optimistically with removeStudent (student + their deliveries) and
 * re-rendered from the server response; on failure the previous board
 * is restored and a visible error message is shown.
 */
async function deleteStudent(student) {
  const confirmed = window.confirm(
    `Segur que vols eliminar l'alumne ${student.name}?`,
  );
  if (!confirmed) return;

  const previousData = lastData;
  if (previousData) {
    renderBoard(removeStudent(previousData, student.id));
  }

  try {
    const response = await fetch(`/api/students/${student.id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      throw new Error(`DELETE failed with status ${response.status}`);
    }
    const data = await response.json();
    lastData = data;
    renderBoard(data);
  } catch {
    // Server error or no response: restore the board and show the error.
    if (previousData) {
      renderBoard(previousData);
    }
    showWriteError();
  }
}

/** Add a student from the form and re-render from the server response. */
async function addStudent(event) {
  event.preventDefault();
  const name = nameInput.value.trim();
  const group = groupInput.value.trim();
  if (name === "" || group === "") return;

  try {
    const response = await fetch("/api/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, group }),
    });
    if (!response.ok) {
      throw new Error(`POST failed with status ${response.status}`);
    }
    const data = await response.json();
    lastData = data;
    renderBoard(data);
    studentForm.reset();
    nameInput.focus();
  } catch {
    // Server error or no response: visible message, the page never goes blank.
    showWriteError();
  }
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
    lastData = data;
    renderBoard(data);
  } catch {
    // Network failure or malformed answer: never leave a blank page.
    showError();
  }
}

studentForm.addEventListener("submit", addStudent);
loadBoard();