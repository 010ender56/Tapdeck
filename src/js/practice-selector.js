import {
  loadTheme,
  initState,
  getState,
  saveFullState,
  updateState,
  generateNavbar,
  notification,
} from "./lib.js";
import { whitespaceOnly } from "./utils.js";
import { distance } from "./utils.js";
import Chart from "chart.js/auto";
import ChartDataLabels from "chartjs-plugin-datalabels";

const nav = generateNavbar();
document.body.prepend(nav);

let state;
let set;
let setID;

const cramAction = document.getElementById("cram-btn");
const studyAction = document.getElementById("study-btn");
const reviewAction = document.getElementById("review-btn");
const practiceTestAction = document.getElementById("take-btn");
const playAction = document.getElementById("play-btn");
const analyticsContainer = document.querySelector(".analytics");
const tabSwitchGroup = document.querySelector(".toggle-group");
const toOverviewBtn = document.getElementById("overview-toggle-btn");
const toConfidenceBtn = document.getElementById("confidence-toggle-btn");
const toCardListBtn = document.getElementById("card-list-toggle-btn");
const toPracticeQuizBtn = document.getElementById("practice-quiz-toggle-btn");
const resetPracticeQuizSettings = document.getElementById("reset-pq-settings");
const practiceQuizOrder = document.getElementById("pq-order");
const practiceQuizOrderSwap = document.getElementById("pq-reverse-order");

const cardSearchFilter = document.getElementById("card-filter");
const cardSearchEl = document.getElementById("card-search");
const cardClearBtn = document.getElementById("card-clear");
const cardResults = document.querySelector(".card-list");
const noResultsText = document.getElementById("no-card-results");

async function initApp() {
  // Load practice quiz config from state and set form fields
  if (!setID) setID = new URLSearchParams(window.location.search).get("set");
  if (setID) {
    await loadPracticeConfig();
  }
  state = await getState();

  if (state) {
    loadTheme(state.userPrefs.theme);

    setID = new URLSearchParams(window.location.search).get("set");
    if (setID) {
      set = state.sets[setID];
    }

    // calculate analytics data
    const progress = state.flashcardsProgress?.[setID] || {};
    const totalCards = set?.questions?.length || 0;

    let rating1Count = 0;
    let rating5Count = 0;
    let notAttemptedCount = 0;

    set?.questions?.forEach((card) => {
      const cardProgress = progress[card.id];
      if (!cardProgress || !cardProgress.history || cardProgress.history.length === 0) {
        notAttemptedCount++;
      } else {
        const lastRating = cardProgress.history[cardProgress.history.length - 1];
        if (lastRating === 1) {
          rating1Count++;
        } else if (lastRating === 5) {
          rating5Count++;
        }
      }
    });

    // chart.js register plugins
    Chart.register(ChartDataLabels);

    document.getElementById("analytics-count").textContent = `${totalCards} total flashcards`;
    document.getElementById("analytics-rating1").textContent =
      `${rating1Count} flashcards to study`;
    document.getElementById("analytics-rating5").textContent =
      `${rating5Count} flashcards mastered`;
    document.getElementById("analytics-notAttempted").textContent =
      `${notAttemptedCount} cards which haven't been practiced`;

    // load the confidence chart with the cram data
    const confidenceData = {
      labels: ["I know", "I don't know", "Not attempted yet"],
      datasets: [
        {
          data: [rating5Count, totalCards - rating5Count - notAttemptedCount, notAttemptedCount],
          backgroundColor: ["#10B981", "#EF4444", "#808080"], // green for know, red for don't know, gray for haven't attempted
        },
      ],
    };

    new Chart(document.getElementById("confidence-chart"), {
      type: "pie",
      data: confidenceData,
      options: {
        plugins: {
          datalabels: {
            formatter: (value, context) => {
              return context.chart.data.labels[context.dataIndex] + ": " + value;
            },
            color: "#fff",
          },
        },
      },
    });

    // pre-load the card list
    displayCards(set.questions);
  }
}

// helper functions
function changeActiveButton(id) {
  // first, remove the active state from all other buttons
  for (let i = 0; i < tabSwitchGroup.children.length; i++) {
    tabSwitchGroup.children[i].classList.remove("active");
  }

  // then, add the active state to the specified button
  document.getElementById(id).classList.add("active");

  // finally, call switchToTab()
  const tabList = {
    "overview-toggle-btn": "overview-tab",
    "confidence-toggle-btn": "confidence-tab",
    "card-list-toggle-btn": "card-list-tab",
    "practice-quiz-toggle-btn": "practice-quiz-tab"
  };

  switchToTab(tabList[id]);
}

function switchToTab(tab) {
  if (!tab) throw new Error("Supply the tab ID first");

  // first, hide the wrong tabs
  for (let i = 0; i < analyticsContainer.children.length; i++) {
    analyticsContainer.children[i].classList.add("hidden");
  }

  // then, show the right tab
  document.getElementById(tab).classList.remove("hidden");
}

function displayCards(cards, filterBy = "all") {
  cardResults.innerHTML = ""; // clear

  if (cards.length === 0) {
    noResultsText.classList.remove("hidden");
    return;
  }

  cards.forEach((card) => {
    cardResults.innerHTML += `
      <div class="card">
        <h3>${whitespaceOnly(card.text, "<i>Empty - No text provided</i>") || card.text}</h3>
        <p>${whitespaceOnly(card.expectedAnswer, "<i>Empty - No text provided</i>") || card.expectedAnswer}</p>
      </div>
    `;
  });

  noResultsText.classList.add("hidden");
}

function getCardFilterStatus(card, progress) {
  const cardProgress = progress[card.id];
  if (!cardProgress || !cardProgress.history || cardProgress.history.length === 0) {
    return "not-practiced";
  }
  const lastRating = cardProgress.history[cardProgress.history.length - 1];
  if (lastRating === 1) {
    return "learning";
  } else if (lastRating === 5) {
    return "mastered";
  }
  return "all";
}

function fuzzySearchCards(query, cards, progress) {
  const threshold = 3;
  const lowerQuery = query.toLowerCase();

  return cards.filter((card) => {
    const cardText = card.text.toLowerCase();
    const cardAnswer = card.expectedAnswer.toLowerCase();

    if (cardText.includes(lowerQuery) || cardAnswer.includes(lowerQuery)) {
      return true;
    }

    const textDistance = distance(cardText, lowerQuery);
    const answerDistance = distance(cardAnswer, lowerQuery);

    if (textDistance <= threshold || answerDistance <= threshold) {
      return true;
    }

    return false;
  });
}

async function loadPracticeConfig() {
  const state = await getState();
  const config = state.userPrefs.practiceConfig?.[setID] || {};
  document.getElementById("pq-answers").value = config.numAnswers ?? 4;
  document.getElementById("pq-can-change").checked = config.canChange ?? false;
  document.getElementById("pq-order").value = config.order ?? "random";
  document.querySelector("#pq-reverse-order span").textContent = `(Currently ${config.sortTopBottom ? "Top → Bottom" : "Bottom → Top"})`

  // load question types
  const types = config.questionTypes ?? ["multiple", "short", "long"];
  document.getElementById("pq-type-mc").checked = types.includes("multiple");
  document.getElementById("pq-type-short").checked = types.includes("short");
  document.getElementById("pq-type-long").checked = types.includes("long");

  if (config.sortTopBottom) {
    practiceQuizOrderSwap.classList.add("btn");
    practiceQuizOrderSwap.classList.remove("cta");
  } else {
    practiceQuizOrderSwap.classList.remove("btn");
    practiceQuizOrderSwap.classList.add("cta");
  }
}

function savePracticeConfig() {
  const config = {
    numAnswers: Number(document.getElementById("pq-answers").value),
    canChange: document.getElementById("pq-can-change").checked,
    order: document.getElementById("pq-order").value,
    sortTopBottom: !practiceQuizOrderSwap.classList.contains("cta")
  };
  
  // save question types
  const questionTypes = [];
  if (document.getElementById("pq-type-mc").checked) questionTypes.push("multiple");
  if (document.getElementById("pq-type-short").checked) questionTypes.push("short");
  if (document.getElementById("pq-type-long").checked) questionTypes.push("long");
  config.questionTypes = questionTypes;
  updateState(`userPrefs.practiceConfig.${setID}`, config);
}

["pq-answers", "pq-can-change", "pq-order", "pq-reverse-order", "pq-type-mc", "pq-type-short", "pq-type-long"].forEach(id => {
  document.getElementById(id).addEventListener("change", savePracticeConfig);
});

resetPracticeQuizSettings.addEventListener("click", () => {
  document.getElementById("pq-answers").value = 4;
  document.getElementById("pq-can-change").checked = false;
  document.getElementById("pq-order").value = "random";
  document.querySelector("#pq-reverse-order span").textContent = "(Currently Top → Bottom)";
  savePracticeConfig();
});

// event listeners
cramAction.addEventListener("click", () => {
  window.location.href = `./flashcards.html?set=${setID}&mode=cram`;
});

studyAction.addEventListener("click", () => {
  window.location.href = `./flashcards.html?set=${setID}&mode=srs`;
});

reviewAction.addEventListener("click", () => {
  window.location.href = `./flashcards.html?set=${setID}&mode=review`;
});

practiceTestAction.addEventListener("click", async () => {
  // generate a practice quiz set, then redirect to quiz.html
  const state = await getState();
  const attachedSet = state.sets[setID];
  const studySetID = Date.now();

  let cardMap = {};
  for (const card of attachedSet.questions) {
    cardMap[card.text] = card.expectedAnswer;
  }

  const pqConfig = state.userPrefs.practiceConfig?.[setID] || {};
  const configAnswers = pqConfig.numAnswers ?? 4;
  const configCanChange = pqConfig.canChange ?? false;
  const configOrder = pqConfig.order ?? "random";
  const configSortedTopBottom = pqConfig.sortTopBottom ?? true;
  const configTypes = pqConfig.questionTypes ?? ["multiple", "short", "long"];

  const { generatePracticeQuiz } = await import("./flashcards-utils.js");
  let studySet = generatePracticeQuiz(cardMap, { numAnswers: configAnswers, canChange: configCanChange, order: configOrder, sortTopBottom: configSortedTopBottom, questionTypes: configTypes });

  await updateState(`sets.${studySetID}`, {
    name: `${attachedSet.name} (Quiz)`,
    description: `Practice quiz for ${attachedSet.name}.`,
    type: "quiz",
    image: false,
    oneWay: true,
    questions: studySet,
    attachedTo: setID
  });

  state.currentSet = studySetID;
  window.location.href = `./quiz.html?set=${studySetID}`;
});

playAction.addEventListener("click", () => {});

toOverviewBtn.addEventListener("click", (e) => {
  changeActiveButton(e.target.id);
});
toConfidenceBtn.addEventListener("click", (e) => {
  changeActiveButton(e.target.id);
});
toCardListBtn.addEventListener("click", (e) => {
  changeActiveButton(e.target.id);
});
toPracticeQuizBtn.addEventListener("click", (e) => {
  changeActiveButton(e.target.id);
});

cardClearBtn.addEventListener("click", () => {
  cardSearchEl.value = "";
});

resetPracticeQuizSettings.addEventListener("click", () => {
  document.getElementById("pq-answers").value = 4;
  document.getElementById("pq-can-change").checked = false;
  document.getElementById("pq-order").value = "random";
  practiceQuizOrderSwap.classList.remove("cta");
  practiceQuizOrderSwap.classList.add("btn");
  document.querySelector("#pq-reverse-order span").textContent = "(Currently Top → Bottom)"
  
});

practiceQuizOrderSwap.addEventListener("click", () => {
  const label = document.querySelector("#pq-reverse-order span");
  practiceQuizOrderSwap.classList.toggle("cta");
  practiceQuizOrderSwap.classList.toggle("btn");
  label.textContent = `(Currently ${practiceQuizOrderSwap.classList.contains("cta") ? "Top → Bottom" : "Bottom → Top"})`
});

cardSearchFilter.addEventListener("change", (e) => {
  const selectedFilter = e.target.value;

  // re-eval
  const searchQuery = cardSearchEl.value.toLowerCase();
  const progress = state.flashcardsProgress?.[setID] || {};
  let searchQueryCards = [];

  if (searchQuery) {
    searchQueryCards = fuzzySearchCards(searchQuery, set.questions, progress);
  } else {
    searchQueryCards = set.questions;
  }

  const filteredCards = searchQueryCards.filter((card) => {
    const cardStatus = getCardFilterStatus(card, progress);
    return selectedFilter === "all" || cardStatus === selectedFilter;
  });

  displayCards(filteredCards, selectedFilter);
});

cardSearchEl.addEventListener("input", (e) => {
  const searchQuery = e.target.value.toLowerCase();
  const progress = state.flashcardsProgress?.[setID] || {};
  let filteredCards = [];

  if (searchQuery) {
    filteredCards = fuzzySearchCards(searchQuery, set.questions, progress);
  } else {
    filteredCards = set.questions;
  }

  const selectedFilter = cardSearchFilter.value;
  const finalCards = filteredCards.filter((card) => {
    const cardStatus = getCardFilterStatus(card, progress);
    return selectedFilter === "all" || cardStatus === selectedFilter;
  });

  displayCards(finalCards, selectedFilter);
});

await initApp();
