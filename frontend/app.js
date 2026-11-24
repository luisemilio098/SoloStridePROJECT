"use strict";

const STORAGE_KEY = "solostride-runs-v1";
const WORKOUT_TYPES = ["Easy", "Long Run", "Tempo", "Intervals", "Recovery", "Race"];

const form = document.querySelector("#run-form");
const dateInput = document.querySelector("#run-date");
const distanceInput = document.querySelector("#run-distance");
const hoursInput = document.querySelector("#run-hours");
const minutesInput = document.querySelector("#run-minutes");
const secondsInput = document.querySelector("#run-seconds");
const typeInput = document.querySelector("#run-type");
const notesInput = document.querySelector("#run-notes");
const notesCount = document.querySelector("#notes-count");
const formStatus = document.querySelector("#form-status");
const runList = document.querySelector("#run-list");
const emptyState = document.querySelector("#empty-state");
const runCount = document.querySelector("#run-count");
const weeklyGoal = document.querySelector("#weekly-goal");
const weeklyGoalText = document.querySelector("#weekly-goal-text");
const weeklyGoalFill = document.querySelector("#weekly-goal-fill");
const progressBar = document.querySelector(".progress");
const analysisPanel = document.querySelector("#analysis-panel");
const analysisPlaceholder = document.querySelector("#analysis-placeholder");
const selectedRunDetails = document.querySelector("#selected-run-details");
const analyzeButton = document.querySelector("#analyze-btn");
const analysisOutput = document.querySelector("#analysis-output");

let runs = loadRuns();
let selectedRunId = null;
let storageAvailable = true;

dateInput.value = getLocalDateString(new Date());
render();

form.addEventListener("submit", (event) => {
  event.preventDefault();
  clearErrors();

  const validation = validateForm();
  if (!validation.run) {
    showStatus("Please correct the highlighted fields.", "error");
    return;
  }

  runs.push(validation.run);
  runs.sort(sortRuns);
  selectedRunId = validation.run.id;
  form.reset();
  dateInput.value = getLocalDateString(new Date());
  updateNotesCount();
  render();
  const saved = saveRuns();
  showStatus(
    saved ? "Run saved. Select it below to see the details." : "Run added for this session, but could not be saved in this browser.",
    saved ? "success" : "error"
  );
});

notesInput.addEventListener("input", updateNotesCount);

form.addEventListener("input", clearFieldError);
form.addEventListener("change", clearFieldError);

runList.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;

  const deleteButton = target.closest(".delete-btn");
  if (deleteButton) {
    const row = deleteButton.closest(".run-card");
    if (!row) return;
    const runId = row.dataset.runId;
    runs = runs.filter((run) => run.id !== runId);
    if (selectedRunId === runId) selectedRunId = null;
    render();
    const saved = saveRuns();
    showStatus(saved ? "Run deleted." : "Run deleted for this session, but browser storage could not be updated.", saved ? "success" : "error");
    return;
  }

  const selectButton = target.closest(".run-select");
  if (selectButton) {
    selectedRunId = selectButton.closest(".run-card")?.dataset.runId ?? null;
    render();
  }
});

analyzeButton.addEventListener("click", () => {
  const run = runs.find((item) => item.id === selectedRunId);
  if (!run) return;

  analysisPanel.dataset.state = "done";
  analysisOutput.replaceChildren();

  const paceSeconds = run.durationSeconds / run.distance;
  const paceText = formatPace(paceSeconds);
  let paceDescription = "a relaxed pace";
  if (paceSeconds <= 8 * 60) paceDescription = "a brisk pace";
  else if (paceSeconds <= 11 * 60) paceDescription = "a steady pace";

  const summary = document.createElement("p");
  summary.textContent = `${run.type} run: ${run.distance.toFixed(2)} miles in ${formatDuration(run.durationSeconds)} (${paceText} per mile). That's ${paceDescription}.`;
  analysisOutput.append(summary);

  if (run.notes) {
    const note = document.createElement("p");
    note.textContent = `Your note: “${run.notes}”`;
    analysisOutput.append(note);
  }
});

function validateForm() {
  const errors = {};
  const date = dateInput.value;
  const distance = distanceInput.valueAsNumber;
  const workoutType = typeInput.value;
  const durationParts = [
    { input: hoursInput, max: 24 },
    { input: minutesInput, max: 59 },
    { input: secondsInput, max: 59 }
  ];
  const durationValues = durationParts.map(({ input }) => input.value === "" ? 0 : input.valueAsNumber);
  let durationSeconds = 0;

  if (!date || Number.isNaN(new Date(`${date}T00:00:00`).getTime())) {
    errors.date = "Choose a valid date.";
  }
  if (!Number.isFinite(distance) || distance <= 0) {
    errors.distance = "Enter a distance greater than zero.";
  }
  if (!WORKOUT_TYPES.includes(workoutType)) {
    errors.type = "Choose a workout type.";
  }
  if (durationParts.some(({ input }, index) =>
    input.value !== "" && (!Number.isInteger(durationValues[index]) || durationValues[index] < 0 || durationValues[index] > durationParts[index].max)
  )) {
    errors.time = "Enter whole numbers: hours 0–24, minutes and seconds 0–59.";
  } else {
    durationSeconds = durationValues[0] * 3600 + durationValues[1] * 60 + durationValues[2];
    if (durationSeconds <= 0 || durationSeconds > 24 * 3600) {
      errors.time = "Enter a duration greater than zero and no more than 24 hours.";
    }
  }

  Object.entries(errors).forEach(([field, message]) => {
    const errorElement = document.querySelector(`[data-error-for="${field}"]`);
    if (errorElement) errorElement.textContent = message;
    const controls = field === "time"
      ? [hoursInput, minutesInput, secondsInput]
      : [document.querySelector(`[name="${field}"]`)];
    controls.filter(Boolean).forEach((control) => control.setAttribute("aria-invalid", "true"));
  });

  if (Object.keys(errors).length > 0) return { run: null };
  return {
    run: {
      id: createId(),
      date,
      distance,
      durationSeconds,
      type: workoutType,
      notes: notesInput.value.trim()
    }
  };
}

function render() {
  renderRunList();
  renderWeeklyGoal();
  renderSelectedRun();
}

function renderRunList() {
  runList.replaceChildren();
  const sortedRuns = [...runs].sort(sortRuns);

  sortedRuns.forEach((run) => {
    const item = document.createElement("li");
    item.className = "run-card";
    item.dataset.runId = run.id;
    item.dataset.type = run.type.toLowerCase().replace(/\s+/g, "-");
    item.dataset.selected = String(run.id === selectedRunId);

    const selectButton = document.createElement("button");
    selectButton.type = "button";
    selectButton.className = "run-select";
    selectButton.setAttribute("aria-pressed", String(run.id === selectedRunId));

    const top = document.createElement("span");
    top.className = "run-card-top";
    const date = document.createElement("span");
    date.className = "run-date";
    date.textContent = formatDate(run.date);
    const badge = document.createElement("span");
    badge.className = "type-badge";
    badge.textContent = run.type;
    top.append(date, badge);

    const stats = document.createElement("span");
    stats.className = "run-stats";
    stats.append(
      makeStat("Distance", `${run.distance.toFixed(2)} mi`),
      makeStat("Time", formatDuration(run.durationSeconds)),
      makeStat("Pace", `${formatPace(run.durationSeconds / run.distance)} /mi`)
    );
    selectButton.append(top, stats);

    if (run.notes) {
      const note = document.createElement("p");
      note.className = "run-notes";
      note.textContent = run.notes;
      selectButton.append(note);
    }

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "delete-btn";
    deleteButton.setAttribute("aria-label", `Delete ${formatDate(run.date)} run`);
    deleteButton.textContent = "×";
    item.append(selectButton, deleteButton);
    runList.append(item);
  });

  const count = runs.length;
  runCount.textContent = `${count} ${count === 1 ? "run" : "runs"}`;
  runList.dataset.runCount = String(count);
  emptyState.hidden = count > 0;
}

function renderWeeklyGoal() {
  const goal = Number(weeklyGoal.dataset.goalMiles);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const firstDay = new Date(today);
  firstDay.setDate(today.getDate() - 6);

  const miles = runs.reduce((total, run) => {
    const runDate = new Date(`${run.date}T00:00:00`);
    return runDate >= firstDay && runDate <= today ? total + run.distance : total;
  }, 0);
  const percent = Math.min(100, Math.round((miles / goal) * 100));
  const met = miles >= goal;

  weeklyGoalText.textContent = `${formatMiles(miles)} / ${formatMiles(goal)} mi`;
  weeklyGoalFill.style.width = `${percent}%`;
  weeklyGoal.dataset.met = String(met);
  progressBar.setAttribute("aria-valuenow", String(percent));
  progressBar.setAttribute("aria-valuetext", `${formatMiles(miles)} of ${formatMiles(goal)} miles`);
}

function renderSelectedRun() {
  const run = runs.find((item) => item.id === selectedRunId);
  analyzeButton.disabled = !run;
  analysisOutput.replaceChildren();

  if (!run) {
    selectedRunDetails.hidden = true;
    analysisPlaceholder.hidden = false;
    analysisPanel.dataset.state = "idle";
    return;
  }

  analysisPlaceholder.hidden = true;
  selectedRunDetails.hidden = false;
  analysisPanel.dataset.state = "selected";
  document.querySelector("#detail-date").textContent = formatDate(run.date);
  document.querySelector("#detail-distance").textContent = `${run.distance.toFixed(2)} mi`;
  document.querySelector("#detail-time").textContent = formatDuration(run.durationSeconds);
  document.querySelector("#detail-pace").textContent = `${formatPace(run.durationSeconds / run.distance)} /mi`;
  document.querySelector("#detail-type").textContent = run.type;
}

function makeStat(label, value) {
  const span = document.createElement("span");
  const strong = document.createElement("strong");
  strong.textContent = `${value}`;
  span.append(`${label}: `, strong);
  return span;
}

function loadRuns() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) throw new Error("Stored run list is not an array.");
    return parsed.filter(isValidStoredRun).sort(sortRuns);
  } catch (error) {
    showStatus("Saved runs could not be loaded. New runs will still work in this session.", "error");
    console.error("Could not load saved runs:", error);
    return [];
  }
}

function isValidStoredRun(run) {
  return run && typeof run.id === "string" &&
    typeof run.date === "string" && !Number.isNaN(new Date(`${run.date}T00:00:00`).getTime()) &&
    Number.isFinite(run.distance) && run.distance > 0 &&
    Number.isInteger(run.durationSeconds) && run.durationSeconds > 0 &&
    WORKOUT_TYPES.includes(run.type) && typeof run.notes === "string";
}

function saveRuns() {
  if (!storageAvailable) return false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(runs));
    return true;
  } catch (error) {
    storageAvailable = false;
    console.error("Could not save runs in browser storage:", error);
    return false;
  }
}

function clearErrors(event) {
  if (event && event.target instanceof Element) {
    const control = event.target;
    control.removeAttribute("aria-invalid");
    const field = control.name;
    if (field) {
      const errorElement = document.querySelector(`[data-error-for="${field}"]`);
      if (errorElement) errorElement.textContent = "";
    }
    if (["hours", "minutes", "seconds"].includes(field)) {
      [hoursInput, minutesInput, secondsInput].forEach((input) => input.removeAttribute("aria-invalid"));
      document.querySelector('[data-error-for="time"]').textContent = "";
    }
    if (formStatus.dataset.kind === "error") showStatus("", "");
    return;
  }

  document.querySelectorAll("[data-error-for]").forEach((element) => { element.textContent = ""; });
  form.querySelectorAll("[aria-invalid]").forEach((element) => element.removeAttribute("aria-invalid"));
}

function clearFieldError(event) {
  clearErrors(event);
}

function updateNotesCount() {
  notesCount.textContent = String(notesInput.value.length);
}

function showStatus(message, kind) {
  formStatus.textContent = message;
  formStatus.dataset.kind = kind;
}

function formatDate(dateString) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" })
    .format(new Date(`${dateString}T00:00:00`));
}

function formatDuration(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatPace(secondsPerMile) {
  const roundedSeconds = Math.round(secondsPerMile);
  const minutes = Math.floor(roundedSeconds / 60);
  const seconds = roundedSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatMiles(miles) {
  return Number(miles.toFixed(2)).toString();
}

function sortRuns(first, second) {
  return second.date.localeCompare(first.date);
}

function getLocalDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function createId() {
  return globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}