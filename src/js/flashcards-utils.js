import { shuffle } from "./utils.js";

/**
 * Generates distractors by pulling random definitions from other cards
 * @param {string} correctAnswer - The correct answer to generate distractors against.
 * @param {Array<string>} otherDefinitions - Array of existing definition strings to draw from. If empty or undefined, will use all other answers available in the quiz object.
 * @param {number} numDistractors - The number of distractor options to generate (default is 3). Cannot be higher than total unique definitions minus one.
 * @returns {Array<string>} An array containing distractors plus the correct answer
 */
export function randomDistractors(correctAnswer, otherDefinitions = [], numDistractors = 3) {
  if (!correctAnswer) {
    throw new Error("A correct answer is required");
  }

  // remove correct answer and duplicate defs
  const uniqueWrongAnswers = [...new Set(otherDefinitions)].filter(
    (def) => def && def !== correctAnswer,
  );

  if (uniqueWrongAnswers.length < numDistractors) {
    throw new Error(
      `Not enough unique definitions to output ${numDistractors} distractors (recieved ${uniqueWrongAnswers.length})`,
    );
  }

  const choices = shuffle(uniqueWrongAnswers).slice(0, numDistractors);
  choices.push(correctAnswer);

  return shuffle(choices);
}

/**
 * Generates a single question based on the provided algorithm and config.
 * @param {[string, string]} question - [term, correctAnswer] tuple.
 * @param {Array<string>} otherDefs - Array of all definitions to draw distractors from.
 * @param {Object} config - Configuration object.
 * @returns {Object} A question object.
 */
export function generateOneQuestion(question, otherDefs = [], config = {}) {
  const defaultConfig = {
    algorithm: "multiple-choice",
    numAnswers: 4,
    required: true,
    canChange: false,
  };
  config = { ...defaultConfig, ...config };

  const [term, correct] = question;

  if (config.algorithm === "multiple-choice") {
    const distractors = randomDistractors(correct, otherDefs, config.numAnswers - 1);

    const options = distractors.map((d) => ({
      text: d,
      correct: d === correct,
    }));

    return {
      text: term,
      options,
      type: "multiple-choice",
      id: crypto.randomUUID(),
      required: config.required,
      changeable: config.canChange,
    };
  } else if (config.algorithm === "short-answer") {
    return {
      text: term,
      type: "short-answer",
      expectedAnswer: correct.trim(),
      id: crypto.randomUUID(),
      required: config.required,
      changeable: config.canChange,
    };
  } else if (config.algorithm === "long-answer") {
    return {
      text: term,
      type: "long-answer",
      expectedAnswer: correct.trim(),
      id: crypto.randomUUID(),
      required: config.required,
      changeable: config.canChange,
    };
  }

  // fallback
  const distractors = randomDistractors(correct, otherDefs, config.numAnswers - 1);
  const options = distractors.map((d) => ({
    text: d,
    correct: d === correct,
  }));
  return {
    text: term,
    options,
    type: "multiple-choice",
    id: crypto.randomUUID(),
    required: config.required,
    changeable: config.canChange,
  };
}

/**
 * map a short type key to the algorithm name used internally.
 */
const typeToAlgorithm = {
  multiple: "multiple-choice",
  short: "short-answer",
  long: "long-answer",
};

function mapTypeToAlgorithm(type) {
  return typeToAlgorithm[type] || "multiple-choice";
}

/**
 * Generates a practice quiz with distractors.
 * @param {Object.<string, string>} questions - Map of { term: definition }
 * @param {Object} config - Configuration object containing:
 *   - numAnswers: number of answer options per question (for multiple-choice)
 *   - algorithm: question type ("multiple-choice", "short-answer", "long-answer")
 *   - canChange: whether each question can be changed after submission
 *   - order: "original" | "random" | "difficulty"
 *   - sortTopBottom: boolean, true means Top → Bottom
 *   - questionTypes: array of question types to include (e.g., ["multiple","short","long"])
 * @returns {Array} An array of question objects.
 */
export function generatePracticeQuiz(questions, config = {}) {
  const defaultConfig = {
    numAnswers: 4,
    algorithm: "multiple-choice",
    order: "original",
    sortTopBottom: true,
    questionTypes: [],
    canChange: false,
  };

  const merged = { ...defaultConfig, ...config };
  const { numAnswers, algorithm, order, sortTopBottom, questionTypes, canChange } = merged;

  const otherDefs = Object.values(questions);
  const entries = Object.entries(questions);

  // determine the list of types to generate from
  const typesToUse = questionTypes.length > 0 ? questionTypes : ["multiple"];

  const quiz = [];

  entries.forEach(([term, correct], idx) => {
    let alg = algorithm;
    if (!config.algorithm) {
      const chosenType = typesToUse[idx % typesToUse.length];
      alg = mapTypeToAlgorithm(chosenType);
    }
    quiz.push(
      generateOneQuestion([term, correct], otherDefs, {
        algorithm: alg,
        numAnswers,
        canChange,
        required: true,
      })
    );
  });

  const allowedTypes = new Set();
  if (questionTypes.includes("multiple")) allowedTypes.add("multiple-choice");
  if (questionTypes.includes("short")) allowedTypes.add("short-answer");
  if (questionTypes.includes("long")) allowedTypes.add("long-answer");
  const filteredQuiz = allowedTypes.size > 0 ? quiz.filter((q) => allowedTypes.has(q.type)) : quiz;

  if (order === "random") {
    filteredQuiz = shuffle(filteredQuiz);
  } else if (order === "difficulty") {
    // todo: add difficulty metadata
  }

  // apply direction
  if (!sortTopBottom) {
    filteredQuiz.reverse();
  }

  return filteredQuiz;
}
