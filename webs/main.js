// Lliuraments — DOM code: fetches /api/data, renders the board and
// manages students (add / delete), practices (add / edit / delete) and
// deliveries (mark / undo) through the API.
// All data comes from the server; nothing is hardcoded here.

import {
  cellStatus,
  clearDelivery,
  columnTotals,
  filterStudentsByName,
  findDelivery,
  formatDate,
  removePractice,
  removeStudent,
  rowTotals,
  setDelivery,
  statusLabel,
} from "./lliuraments.js";

const scrollWrap = document.querySelector(".taula-scroll");
const statusMessage = document.getElementById("estat");
const headRow = document.getElementById("capcalera-practiques");
const tableBody = document.getElementById("cossos-estudiants");
const filterInput = document.getElementById("filtre-nom");
const studentForm = document.getElementById("form-alumne");
const nameInput = document.getElementById("alumne-nom");
const groupInput = document.getElementById("alumne-grup");
const practiceForm = document.getElementById("form-practica");
const practiceTitleInput = document.getElementById("practica-titol");
const practiceDateInput = document.getElementById("practica-data-limite");
const practiceSubmitButton = document.getElementById("boton-practica");

const ADD_PRACTICE_LABEL = "Afegeix pràctica";
const SAVE_PRACTICE_LABEL = "Desa";

// The id of the practice being edited, or null when the form adds a
// new practice. Drives the submit button label and the POST/PUT choice.
let editingPracticeId = null;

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

/**
 * Build one pending cell: the "Pendent" badge plus a date input that
 * marks the delivery when a date is picked. The input's aria-label names
 * the student and the practice.
 */
function createPendingCell(student, practice, columnTitle) {
  const cell = document.createElement("td");
  cell.className = "cell estat estat--pending";
  cell.setAttribute("aria-label", statusLabel("pending"));
  cell.dataset.label = columnTitle;

  const badge = document.createElement("span");
  badge.className = "estat-etiqueta";
  badge.textContent = statusLabel("pending");

  const input = document.createElement("input");
  input.type = "date";
  input.className = "cell-data";
  input.setAttribute(
    "aria-label",
    `Data de lliurament de ${student.name} per ${practice.title}`,
  );
  input.addEventListener("change", () => {
    markDelivery(student, practice, input.value);
  });

  cell.append(badge, input);
  return cell;
}

/**
 * Build one marked cell (Lliurat or Tard): the status badge, the delivery
 * date as DD/MM/YYYY and the "Desfer" button, the only way to change the
 * cell. The cell is locked: clicking it does nothing.
 */
function createMarkedCell(status, delivery, student, practice, columnTitle) {
  const cell = document.createElement("td");
  cell.className = `cell estat estat--${status}`;
  cell.setAttribute("aria-label", statusLabel(status));
  cell.dataset.label = columnTitle;

  const badge = document.createElement("span");
  badge.className = "estat-etiqueta";
  badge.textContent = statusLabel(status);

  const date = document.createElement("span");
  date.className = "cell-data";
  date.textContent = formatDate(delivery.date);

  const undoButton = document.createElement("button");
  undoButton.type = "button";
  undoButton.className = "botó botó--text";
  undoButton.textContent = "Desfer";
  undoButton.addEventListener("click", () => {
    undoDelivery(student, practice);
  });

  cell.append(badge, date, undoButton);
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

/**
 * Build the summary cell of one student row: the three counts with the
 * labels Lliurat, Tard and Pendent (e.g. "Lliurat 2 · Tard 1 · Pendent 3").
 * It is the last cell of the row.
 */
function createRowSummaryCell(student, practices, deliveries) {
  const totals = rowTotals(deliveries, student.id, practices);
  const cell = document.createElement("td");
  cell.className = "cell cell-resum";
  cell.dataset.label = "Resum";
  cell.textContent = [
    `${statusLabel("delivered")} ${totals.delivered}`,
    `${statusLabel("late")} ${totals.late}`,
    `${statusLabel("pending")} ${totals.pending}`,
  ].join(" · ");
  return cell;
}

/** The current date as YYYY-MM-DD, for the days-remaining computation. */
function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Build one practice column header: the title, the due date as
 * DD/MM/YYYY, the "Edita" / "Elimina" action buttons and, as the last
 * line of the column, the summary cell with the delivery percentage and
 * the days remaining.
 */
function createPracticeHeader(practice, students, deliveries) {
  const head = document.createElement("th");
  head.scope = "col";
  head.className = "capcalera-practica";

  const title = document.createElement("span");
  title.className = "practica-titol";
  title.textContent = practice.title;

  const meta = document.createElement("span");
  meta.className = "practica-meta";

  const date = document.createElement("span");
  date.className = "practica-data";
  date.textContent = formatDate(practice.dueDate);

  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.className = "botó botó--text";
  editButton.textContent = "Edita";
  editButton.addEventListener("click", () => {
    startEditPractice(practice);
  });

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "botó botó--text botó--text--perill";
  deleteButton.textContent = "Elimina";
  deleteButton.addEventListener("click", () => {
    deletePractice(practice);
  });

  meta.append(date, editButton, deleteButton);
  head.append(title, meta, createColumnSummary(practice, students, deliveries));
  return head;
}

/**
 * Build the summary of one practice column: the delivery percentage and
 * the days remaining (e.g. "75% · 5 dies restants", or "0% · vencuda"
 * when the due date has passed). It is the last line of the column.
 */
function createColumnSummary(practice, students, deliveries) {
  const { percentage, daysRemaining, overdue } = columnTotals(
    deliveries,
    practice,
    students,
    todayIso(),
  );
  const summary = document.createElement("span");
  summary.className = "practica-resum";
  const days = overdue
    ? "vencuda"
    : `${daysRemaining} ${daysRemaining === 1 ? "dia restant" : "dies restants"}`;
  summary.textContent = `${percentage}% · ${days}`;
  return summary;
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
    headRow.append(createPracticeHeader(practice, students, deliveries));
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
      const columnTitle = `${practice.title} — ${formatDate(practice.dueDate)}`;
      if (status === "pending") {
        row.append(createPendingCell(student, practice, columnTitle));
      } else {
        row.append(
          createMarkedCell(status, delivery, student, practice, columnTitle),
        );
      }
    }

    // Last cell of every row: the delete button for this student.
    row.append(createDeleteCell(student));

    // Last cell of every row: the row summary (Lliurat / Tard / Pendent
    // counts) for this student.
    row.append(createRowSummaryCell(student, practices, deliveries));

    tableBody.append(row);
  }

  hideMessage();
  scrollWrap.hidden = false;
}

/**
 * Re-render the board from the last data received, narrowed by the
 * name filter: only the students whose name matches the filter field
 * are shown (the same filtered list drives the table and the mobile
 * card layout). No refetch: the filter is pure client-side logic.
 */
function renderFiltered() {
  if (!lastData) return;
  renderBoard({
    ...lastData,
    students: filterStudentsByName(lastData.students, filterInput.value),
  });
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

/**
 * Mark the delivery of one (student, practice) pair with the picked date:
 * PUT the date and re-render the board from the server response. On
 * failure the previous board is restored and a visible error message is
 * shown; the page never goes blank.
 */
async function markDelivery(student, practice, date) {
  if (date === "") return;

  const previousData = lastData;
  if (previousData) {
    renderBoard(setDelivery(previousData, student.id, practice.id, date));
  }

  try {
    const response = await fetch(
      `/api/deliveries/${student.id}/${practice.id}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date }),
      },
    );
    if (!response.ok) {
      throw new Error(`PUT failed with status ${response.status}`);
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

/**
 * Undo the delivery of one (student, practice) pair after a native
 * confirm: DELETE the delivery and re-render the board from the server
 * response. On failure the previous board is restored and a visible error
 * message is shown; the page never goes blank.
 */
async function undoDelivery(student, practice) {
  const confirmed = window.confirm(
    `Segur que vols desfer el lliurament de ${student.name} per ${practice.title}?`,
  );
  if (!confirmed) return;

  const previousData = lastData;
  if (previousData) {
    renderBoard(clearDelivery(previousData, student.id, practice.id));
  }

  try {
    const response = await fetch(
      `/api/deliveries/${student.id}/${practice.id}`,
      { method: "DELETE" },
    );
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

/**
 * Fill the practices form with one practice and switch the submit
 * button to "Desa": the next submit updates this practice (PUT).
 */
function startEditPractice(practice) {
  editingPracticeId = practice.id;
  practiceTitleInput.value = practice.title;
  practiceDateInput.value = practice.dueDate;
  practiceSubmitButton.textContent = SAVE_PRACTICE_LABEL;
  practiceTitleInput.focus();
}

/** Reset the practices form to the "add" mode. */
function resetPracticeForm() {
  editingPracticeId = null;
  practiceForm.reset();
  practiceSubmitButton.textContent = ADD_PRACTICE_LABEL;
}

/**
 * Submit the practices form: POST a new practice or PUT the one being
 * edited, then re-render from the server response. On failure a visible
 * error message is shown and the page never goes blank.
 */
async function submitPractice(event) {
  event.preventDefault();
  const title = practiceTitleInput.value.trim();
  const dueDate = practiceDateInput.value;
  if (title === "" || dueDate === "") return;

  const isEdit = editingPracticeId !== null;
  const url = isEdit ? `/api/practices/${editingPracticeId}` : "/api/practices";

  try {
    const response = await fetch(url, {
      method: isEdit ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, dueDate }),
    });
    if (!response.ok) {
      throw new Error(`${isEdit ? "PUT" : "POST"} failed with status ${response.status}`);
    }
    const data = await response.json();
    lastData = data;
    renderBoard(data);
    resetPracticeForm();
    practiceTitleInput.focus();
  } catch {
    // Server error or no response: visible message, the page never goes blank.
    showWriteError();
  }
}

/**
 * Delete one practice after a native confirm. The board is updated
 * optimistically with removePractice (practice + its deliveries) and
 * re-rendered from the server response; on failure the previous board
 * is restored and a visible error message is shown.
 */
async function deletePractice(practice) {
  const confirmed = window.confirm(
    `Segur que vols eliminar la pràctica ${practice.title}?`,
  );
  if (!confirmed) return;

  const previousData = lastData;
  if (previousData) {
    renderBoard(removePractice(previousData, practice.id));
  }

  try {
    const response = await fetch(`/api/practices/${practice.id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      throw new Error(`DELETE failed with status ${response.status}`);
    }
    const data = await response.json();
    lastData = data;
    // If the deleted practice was the one being edited, leave edit mode.
    if (editingPracticeId === practice.id) {
      resetPracticeForm();
    }
    renderBoard(data);
  } catch {
    // Server error or no response: restore the board and show the error.
    if (previousData) {
      renderBoard(previousData);
    }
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
practiceForm.addEventListener("submit", submitPractice);
filterInput.addEventListener("input", renderFiltered);
loadBoard();