"use strict";

const API_URL = "http://localhost:5000/api/runs";
const AI_URL = "http://localhost:5000/api/ai/parse-run";
const WORKOUT_TYPES = ["Easy", "Long Run", "Tempo", "Intervals", "Recovery", "Race"];
const WEEKLY_GOAL_STORAGE_KEY = "solostride-weekly-goal";
const DEFAULT_WEEKLY_GOAL = 15;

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
const weeklyGoalCelebration = document.querySelector("#weekly-goal-celebration");
const weeklyGoalCelebrationText = document.querySelector("#weekly-goal-celebration-text");
const weeklyGoalEditButton = document.querySelector("#edit-weekly-goal");
const weeklyGoalForm = document.querySelector("#weekly-goal-form");
const weeklyGoalInput = document.querySelector("#weekly-goal-input");
const weeklyGoalError = document.querySelector("#weekly-goal-error");
const weeklyGoalCancelButton = document.querySelector("#cancel-weekly-goal");
const progressBar = document.querySelector(".progress");
const analysisPanel = document.querySelector("#analysis-panel");
const analysisPlaceholder = document.querySelector("#analysis-placeholder");
const selectedRunDetails = document.querySelector("#selected-run-details");
const analyzeButton = document.querySelector("#analyze-btn");
const analysisOutput = document.querySelector("#analysis-output");
const aiText = document.querySelector("#ai-text");
const aiButton = document.querySelector("#ai-btn");
const aiStatus = document.querySelector("#ai-status");
const themeToggle = document.querySelector("#theme-toggle");

let runs = [];
let selectedRunId = null;
let weeklyGoalMiles = readSavedWeeklyGoal();

weeklyGoal.dataset.goalMiles = String(weeklyGoalMiles);

function updateThemeToggle(theme) {
  const nextTheme = theme === "dark" ? "light" : "dark";
  const label = `Switch to ${nextTheme} mode`;
  themeToggle.setAttribute("aria-label", label);
  themeToggle.title = label;
  themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
}

updateThemeToggle(document.documentElement.dataset.theme);
themeToggle.addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  updateThemeToggle(theme);
  try {
    localStorage.setItem("solostride-theme", theme);
  } catch (error) {
    console.error("Could not save the theme preference:", error);
  }
});

weeklyGoalEditButton.addEventListener("click", openWeeklyGoalEditor);
weeklyGoalCancelButton.addEventListener("click", closeWeeklyGoalEditor);
weeklyGoalForm.addEventListener("submit", saveWeeklyGoal);
weeklyGoalInput.addEventListener("input", () => {
  weeklyGoalError.textContent = "";
  weeklyGoalInput.removeAttribute("aria-invalid");
});
weeklyGoalForm.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    closeWeeklyGoalEditor();
  } else if (event.key === "Enter" && event.target === weeklyGoalInput) {
    event.preventDefault();
    weeklyGoalForm.requestSubmit();
  }
});

dateInput.value = getLocalDateString(new Date());
render();
loadRuns();

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearErrors();

  const validation = validateForm();
  if (!validation.run) {
    showStatus("Please correct the highlighted fields.", "error");
    return;
  }

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validation.run)
    });
    const data = await response.json();

    if (response.status === 201) {
      runs.push(data);
      runs.sort(sortRuns);
      selectedRunId = data.id;
      form.reset();
      dateInput.value = getLocalDateString(new Date());
      updateNotesCount();
      render();
      showStatus("Run saved. Select it below to see the details.", "success");
    } else if (response.status === 400) {
      showStatus("Please correct the highlighted fields.", "error");
      showServerErrors(data.fields);
    } else {
      showStatus("The server had a problem saving your run. Please try again.", "error");
    }
  } catch (error) {
    console.error("Could not save run:", error);
    showStatus("Could not reach the server. Is the backend running on localhost:5000?", "error");
  }
});

notesInput.addEventListener("input", updateNotesCount);

form.addEventListener("input", clearFieldError);
form.addEventListener("change", clearFieldError);

runList.addEventListener("click", async (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;

  const deleteButton = target.closest(".delete-btn");
  if (deleteButton) {
    const row = deleteButton.closest(".run-card");
    if (!row) return;
    const runId = Number(row.dataset.runId);

    try {
      const response = await fetch(`${API_URL}/${runId}`, { method: "DELETE" });
      if (response.status === 204 || response.status === 404) {
        runs = runs.filter((run) => run.id !== runId);
        if (selectedRunId === runId) selectedRunId = null;
        render();
        showStatus("Run deleted.", "success");
      } else {
        showStatus("The server could not delete that run.", "error");
      }
    } catch (error) {
      console.error("Could not delete run:", error);
      showStatus("Could not reach the server. Is the backend running on localhost:5000?", "error");
    }
    return;
  }

  const selectButton = target.closest(".run-select");
  if (selectButton) {
    const id = selectButton.closest(".run-card")?.dataset.runId;
    selectedRunId = id === undefined ? null : Number(id);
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

aiButton.addEventListener("click", async () => {
  const text = aiText.value.trim();
  if (text.length < 3) {
    showAiStatus("Describe your run first, e.g. \"easy 5k yesterday in 28 minutes\".", "error");
    return;
  }

  setAiLoading(true);
  showAiStatus("", "");
  try {
    const response = await fetch(AI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text })
    });
    const data = await response.json();

    if (response.ok) {
      fillFormFromRun(data);
      showAiStatus("Form filled by AI. Review it, fix anything wrong, then click Save Run.", "success");
    } else {
      showAiStatus(data.error || "The AI could not process that. Please try again.", "error");
    }
  } catch (error) {
    console.error("AI request failed:", error);
    showAiStatus("Could not reach the server. Is the backend running on localhost:5000?", "error");
  } finally {
    setAiLoading(false);
  }
});

async function loadRuns() {
  try {
    const response = await fetch(API_URL);
    if (!response.ok) throw new Error(`Server returned ${response.status}`);
    runs = (await response.json()).sort(sortRuns);
    render();
  } catch (error) {
    console.error("Could not load runs:", error);
    showStatus("Could not load runs. Is the backend running on localhost:5000?", "error");
  }
}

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
      date,
      distance,
      durationSeconds,
      type: workoutType,
      notes: notesInput.value.trim()
    }
  };
}

function showServerErrors(fields = {}) {
  Object.entries(fields).forEach(([field, message]) => {
    const key = field === "durationSeconds" ? "time" : field;
    const errorElement = document.querySelector(`[data-error-for="${key}"]`);
    if (errorElement) {
      errorElement.textContent = message;
    } else {
      showStatus(message, "error");
    }
    const controls = key === "time"
      ? [hoursInput, minutesInput, secondsInput]
      : [document.querySelector(`[name="${key}"]`)];
    controls.filter(Boolean).forEach((control) => control.setAttribute("aria-invalid", "true"));
  });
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

    const distance = document.createElement("span");
    distance.className = "run-distance";
    const distanceValue = document.createElement("strong");
    distanceValue.textContent = run.distance.toFixed(2);
    const distanceUnit = document.createElement("span");
    distanceUnit.textContent = "mi";
    distance.append(distanceValue, distanceUnit);

    const stats = document.createElement("span");
    stats.className = "run-stats";
    stats.append(
      makeStat("Time", formatDuration(run.durationSeconds)),
      makeStat("Pace", `${formatPace(run.durationSeconds / run.distance)} /mi`)
    );
    selectButton.append(top, distance, stats);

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
  const met = miles >= goal;
  const percent = met ? 100 : Math.min(99, Math.floor((miles / goal) * 100));

  weeklyGoalText.textContent = `${formatMiles(miles)} / ${formatMiles(goal)} mi`;
  weeklyGoalFill.style.width = `${percent}%`;
  weeklyGoal.dataset.met = String(met);
  weeklyGoalCelebration.hidden = !met;
  if (met) {
    weeklyGoalCelebrationText.textContent = `${formatMiles(goal)}-mile goal reached—great work!`;
  }
  progressBar.setAttribute("aria-valuenow", String(percent));
  progressBar.setAttribute("aria-valuetext", `${formatMiles(miles)} of ${formatMiles(goal)} miles`);
}

function readSavedWeeklyGoal() {
  try {
    const savedGoal = localStorage.getItem(WEEKLY_GOAL_STORAGE_KEY);
    if (savedGoal === null) return DEFAULT_WEEKLY_GOAL;

    const goal = Number(savedGoal);
    return isValidWeeklyGoal(goal) ? goal : DEFAULT_WEEKLY_GOAL;
  } catch (error) {
    console.error("Could not read the saved weekly mileage goal:", error);
    return DEFAULT_WEEKLY_GOAL;
  }
}

function isValidWeeklyGoal(goal) {
  return Number.isFinite(goal) && goal > 0 && goal <= 500;
}

function openWeeklyGoalEditor() {
  weeklyGoalInput.value = String(weeklyGoalMiles);
  weeklyGoalError.textContent = "";
  weeklyGoalInput.removeAttribute("aria-invalid");
  weeklyGoalForm.hidden = false;
  weeklyGoalEditButton.setAttribute("aria-expanded", "true");
  weeklyGoalInput.focus();
}

function closeWeeklyGoalEditor() {
  weeklyGoalForm.hidden = true;
  weeklyGoalError.textContent = "";
  weeklyGoalInput.removeAttribute("aria-invalid");
  weeklyGoalEditButton.setAttribute("aria-expanded", "false");
  weeklyGoalEditButton.focus();
}

function saveWeeklyGoal(event) {
  event.preventDefault();
  const goal = weeklyGoalInput.valueAsNumber;
  if (!isValidWeeklyGoal(goal)) {
    weeklyGoalError.textContent = "Enter a weekly goal greater than 0 and no more than 500 miles.";
    weeklyGoalInput.setAttribute("aria-invalid", "true");
    weeklyGoalInput.focus();
    return;
  }

  weeklyGoalMiles = goal;
  weeklyGoal.dataset.goalMiles = String(goal);
  try {
    localStorage.setItem(WEEKLY_GOAL_STORAGE_KEY, String(goal));
  } catch (error) {
    console.error("Could not save the weekly mileage goal:", error);
  }

  renderWeeklyGoal();
  closeWeeklyGoalEditor();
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

function setAiLoading(isLoading) {
  aiButton.disabled = isLoading;
  aiText.disabled = isLoading;
  aiButton.setAttribute("aria-busy", String(isLoading));
  aiButton.textContent = isLoading ? "AI is thinking..." : "Generate";
}

function showAiStatus(message, kind) {
  aiStatus.textContent = message;
  aiStatus.dataset.kind = kind;
}

function fillFormFromRun(run) {
  clearErrors();
  dateInput.value = run.date;
  distanceInput.value = run.distance;
  hoursInput.value = Math.floor(run.durationSeconds / 3600);
  minutesInput.value = Math.floor((run.durationSeconds % 3600) / 60);
  secondsInput.value = run.durationSeconds % 60;
  if (WORKOUT_TYPES.includes(run.type)) typeInput.value = run.type;
  notesInput.value = (run.notes || "").slice(0, 200);
  updateNotesCount();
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
  return second.date.localeCompare(first.date) || second.id - first.id;
}

function getLocalDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}