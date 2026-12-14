// Grab the elements we need from the page
const form = document.getElementById("taskForm");
const input = document.getElementById("taskInput");
const list = document.getElementById("taskList");
const emptyMessage = document.getElementById("emptyMessage");
const counter = document.getElementById("counter");
const clearCompletedButton = document.getElementById("clearCompletedButton");
const filterButtons = document.querySelectorAll(".filterButton");

// Load saved tasks (or start with an empty list)
let tasks = JSON.parse(localStorage.getItem("tasks")) || [];

// Which filter is selected: "all", "active" or "done" (remembered between visits)
let currentFilter = localStorage.getItem("filter") || "all";

// Should this task be shown with the current filter?
function matchesFilter(task) {
    if (currentFilter === "active") return !task.done;
    if (currentFilter === "done") return task.done;
    return true; // "all"
}

// Which task is being dragged right now (null = none)
let draggedIndex = null;

function saveTasks() {
    localStorage.setItem("tasks", JSON.stringify(tasks));
}

// Redraw the whole list from the `tasks` array
function renderTasks() {
    list.innerHTML = "";

    // Reordering only makes sense when every task is visible
    const canReorder = currentFilter === "all";
    let shownCount = 0;

    tasks.forEach((task, index) => {
        if (!matchesFilter(task)) return; // skip this task (return = "next one, please")
        shownCount++;

        const li = document.createElement("li");
        if (task.done) li.classList.add("done");

        // ----- Drag and drop -----
        li.draggable = canReorder;

        li.addEventListener("dragstart", (event) => {
            draggedIndex = index;
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", String(index)); // Firefox needs this
            li.classList.add("dragging");
        });

        li.addEventListener("dragover", (event) => {
            if (draggedIndex === null) return;
            event.preventDefault(); // says "yes, you may drop here"
            clearDropMarkers();
            li.classList.add(isLowerHalf(event, li) ? "drop-below" : "drop-above");
        });

        li.addEventListener("drop", (event) => {
            event.preventDefault();
            if (draggedIndex === null) return;
            const insertAt = isLowerHalf(event, li) ? index + 1 : index;
            moveTaskTo(draggedIndex, insertAt);
        });

        li.addEventListener("dragend", () => {
            draggedIndex = null;
            li.classList.remove("dragging");
            clearDropMarkers();
        });

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = task.done;
        checkbox.addEventListener("change", () => toggleTask(index));

        const text = document.createElement("span");
        text.className = "text";
        text.textContent = task.text; // textContent = safe, no HTML injection
        text.title = "Double-click to edit";
        text.addEventListener("dblclick", () => startEditing(li, text, index));

        const deleteButton = document.createElement("button");
        deleteButton.className = "deleteButton";
        deleteButton.textContent = "🗑️";
        deleteButton.title = "Delete task";
        deleteButton.addEventListener("click", () => {
            askConfirm({
                emoji: "🗑️",
                message: `Delete "${task.text}"?`,
                yesText: "Yes, delete",
                noText: "Keep it",
                onYes: () => deleteTask(index), // remembers WHICH task
            });
        });

        // Up / down buttons, stacked in a little column
        const upButton = document.createElement("button");
        upButton.className = "moveButton";
        upButton.textContent = "▲";
        upButton.title = "Move up";
        upButton.disabled = index === 0;                  // first task can't go up
        upButton.addEventListener("click", () => moveTask(index, -1));

        const downButton = document.createElement("button");
        downButton.className = "moveButton";
        downButton.textContent = "▼";
        downButton.title = "Move down";
        downButton.disabled = index === tasks.length - 1; // last task can't go down
        downButton.addEventListener("click", () => moveTask(index, 1));

        const moveButtons = document.createElement("div");
        moveButtons.className = "moveButtons";
        moveButtons.append(upButton, downButton);

        li.append(checkbox, text);
        if (canReorder) li.append(moveButtons); // hide ▲▼ when filtered
        li.append(deleteButton);
        list.appendChild(li);
    });

    const remaining = tasks.filter(t => !t.done).length;

    // Empty message: different words depending on WHY the list is empty
    if (tasks.length === 0) {
        emptyMessage.textContent = "Nothing to do yet... add something sweet! 🍓";
    } else if (currentFilter === "active") {
        emptyMessage.textContent = "Nothing left to do! Time for a treat 🧁";
    } else {
        emptyMessage.textContent = "Nothing finished yet... you've got this! 💪";
    }
    emptyMessage.style.display = shownCount === 0 ? "block" : "none";

    // Highlight the selected filter button
    filterButtons.forEach((button) => {
        const isSelected = button.dataset.filter === currentFilter;
        button.classList.toggle("selected", isSelected);
        button.setAttribute("aria-pressed", isSelected); // tells screen readers
    });

    counter.textContent = tasks.length === 0 ? "" :
        remaining === 0 ? "All done! You're amazing 💖" :
        `${remaining} task${remaining === 1 ? "" : "s"} left 🎀`;

    // Only show "Clear completed" when at least one task is done
    const completed = tasks.length - remaining;
    clearCompletedButton.style.display = completed > 0 ? "block" : "none";
}

function addTask(text) {
    tasks.push({ text: text, done: false });
    saveTasks();
    renderTasks();
}

function toggleTask(index) {
    tasks[index].done = !tasks[index].done;
    saveTasks();
    renderTasks();
}

function deleteTask(index) {
    tasks.splice(index, 1);
    saveTasks();
    renderTasks();
}

// ---------- Drag and drop helpers ----------

// Is the mouse in the bottom half of this task?
function isLowerHalf(event, element) {
    const box = element.getBoundingClientRect();
    return event.clientY > box.top + box.height / 2;
}

// Remove the pink "drop here" lines from every task
function clearDropMarkers() {
    list.querySelectorAll(".drop-above, .drop-below").forEach((el) => {
        el.classList.remove("drop-above", "drop-below");
    });
}

// Take the task at `from` out and put it back in at position `to`
function moveTaskTo(from, to) {
    draggedIndex = null;
    if (to > from) to--;      // removing it first shifts later positions back by 1
    if (to === from) {        // dropped where it already was
        renderTasks();
        return;
    }

    const [movedTask] = tasks.splice(from, 1); // take it out
    tasks.splice(to, 0, movedTask);           // put it back in

    saveTasks();
    renderTasks();
}

// Move a task up (direction = -1) or down (direction = 1)
function moveTask(index, direction) {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= tasks.length) return; // off the ends: do nothing

    // Swap the two tasks
    const temp = tasks[index];
    tasks[index] = tasks[newIndex];
    tasks[newIndex] = temp;

    saveTasks();
    renderTasks();
}

// Swap the task's text for an input box so it can be edited
function startEditing(li, textSpan, index) {
    const editInput = document.createElement("input");
    editInput.type = "text";
    editInput.className = "editInput";
    editInput.value = tasks[index].text;

    li.replaceChild(editInput, textSpan); // put the input where the text was
    li.draggable = false;                 // so selecting text doesn't start a drag
    editInput.focus();
    editInput.select();                   // highlight the old text

    let finished = false; // makes sure we only finish once

    function finishEditing(save) {
        if (finished) return;
        finished = true;

        const newText = editInput.value.trim();
        if (save && newText !== "") {     // empty edits keep the old text
            tasks[index].text = newText;
            saveTasks();
        }
        renderTasks();                    // swaps the input back to text
    }

    editInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") finishEditing(true);   // save
        if (event.key === "Escape") finishEditing(false); // cancel
    });

    // Clicking somewhere else also saves
    editInput.addEventListener("blur", () => finishEditing(true));
}

// Keep only the tasks that are NOT done
function clearCompleted() {
    tasks = tasks.filter(task => !task.done);
    saveTasks();
    renderTasks();
}

// ---------- Custom pink "Are you sure?" pop-up ----------
const confirmDialog = document.getElementById("confirmDialog");
const confirmEmoji = document.getElementById("confirmEmoji");
const confirmMessage = document.getElementById("confirmMessage");
const confirmButton = document.getElementById("confirmButton");
const cancelButton = document.getElementById("cancelButton");

// Remembers what to do if the user clicks "yes"
let pendingAction = null;

// One reusable pop-up: fill in the words, remember the action, open it
function askConfirm({ emoji, message, yesText, noText, onYes }) {
    confirmEmoji.textContent = emoji;
    confirmMessage.textContent = message;
    confirmButton.textContent = yesText;
    cancelButton.textContent = noText;
    pendingAction = onYes;
    confirmDialog.showModal();
}

// "Yes": run whatever action was saved, then close
confirmButton.addEventListener("click", () => {
    if (pendingAction) pendingAction();
    confirmDialog.close();
});

// "No": just close
cancelButton.addEventListener("click", () => confirmDialog.close());

// Clicking the dim background (outside the pink box) also cancels
confirmDialog.addEventListener("click", (event) => {
    if (event.target === confirmDialog) confirmDialog.close();
});

// However the pop-up closes, forget the saved action
confirmDialog.addEventListener("close", () => {
    pendingAction = null;
});

// "Clear completed" button
clearCompletedButton.addEventListener("click", () => {
    const completed = tasks.filter(task => task.done).length;
    askConfirm({
        emoji: "🧹",
        message: `Clear ${completed} completed task${completed === 1 ? "" : "s"}?`,
        yesText: "Yes, clear!",
        noText: "Keep them",
        onYes: clearCompleted,
    });
});

// ---------- Filters ----------
filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
        currentFilter = button.dataset.filter;      // "all", "active" or "done"
        localStorage.setItem("filter", currentFilter);
        renderTasks();
    });
});

// ---------- Dark mode ----------
const themeToggle = document.getElementById("themeToggle");

// Show the right icon: 🌙 = "switch to dark", ☀️ = "switch to light"
function updateThemeButton() {
    const isDark = document.documentElement.classList.contains("dark");
    themeToggle.textContent = isDark ? "☀️" : "🌙";
    themeToggle.title = isDark ? "Switch to light mode" : "Switch to dark mode";
    themeToggle.setAttribute("aria-label", themeToggle.title);
}

themeToggle.addEventListener("click", () => {
    const isDark = document.documentElement.classList.toggle("dark"); // flip it
    localStorage.setItem("theme", isDark ? "dark" : "light");         // remember it
    updateThemeButton();
});

updateThemeButton();

// Submitting the form (button click OR pressing Enter)
form.addEventListener("submit", (event) => {
    event.preventDefault(); // stop the page from reloading
    const text = input.value.trim();
    if (text === "") return; // ignore empty tasks
    addTask(text);
    input.value = "";
    input.focus();
});

renderTasks();
