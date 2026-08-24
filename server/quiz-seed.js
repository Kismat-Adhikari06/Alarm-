// Built-in quiz question bank, seeded on first run (idempotent).
// All correctIndex values are 0 by construction - the client shuffles the
// option order every time a question is shown, so this is not exploitable.

const QUESTIONS = [
  // --- General knowledge ---
  ['general', 'How many continents are there on Earth?', ['7', '5', '6', '8']],
  ['general', 'What is the largest ocean on Earth?', ['Pacific', 'Atlantic', 'Indian', 'Arctic']],
  ['general', 'How many colors are in a rainbow?', ['7', '6', '8', '5']],
  ['general', 'Which language has the most native speakers?', ['Mandarin Chinese', 'English', 'Spanish', 'Hindi']],
  ['general', 'What is the tallest mountain above sea level?', ['Mount Everest', 'K2', 'Kilimanjaro', 'Denali']],
  ['general', 'How many sides does a hexagon have?', ['6', '5', '7', '8']],
  ['general', 'What is the capital of Japan?', ['Tokyo', 'Kyoto', 'Osaka', 'Seoul']],
  ['general', 'Which planet is known as the Red Planet?', ['Mars', 'Venus', 'Jupiter', 'Mercury']],
  ['general', 'How many minutes are there in a full day?', ['1440', '1200', '960', '2880']],
  ['general', 'What is the largest animal on Earth?', ['Blue whale', 'African elephant', 'Giraffe', 'Orca']],
  ['general', 'What is the largest desert in the world?', ['Antarctic Desert', 'Sahara', 'Gobi', 'Arabian Desert']],
  ['general', 'How many strings does a standard guitar have?', ['6', '4', '5', '7']],

  // --- Geography ---
  ['geography', 'What is the capital of Australia?', ['Canberra', 'Sydney', 'Melbourne', 'Perth']],
  ['geography', 'Which country has the largest population?', ['India', 'China', 'USA', 'Indonesia']],
  ['geography', 'The Sahara desert is mainly on which continent?', ['Africa', 'Asia', 'Australia', 'South America']],
  ['geography', 'Which country is home to the kangaroo?', ['Australia', 'New Zealand', 'South Africa', 'Brazil']],
  ['geography', 'What is the smallest country in the world?', ['Vatican City', 'Monaco', 'Malta', 'San Marino']],
  ['geography', 'Which famous river flows through Egypt?', ['The Nile', 'The Euphrates', 'The Danube', 'The Congo']],
  ['geography', 'In which country is Mount Fuji?', ['Japan', 'China', 'South Korea', 'Philippines']],
  ['geography', 'What is the capital of Canada?', ['Ottawa', 'Toronto', 'Vancouver', 'Montreal']],
  ['geography', 'The Bermuda Triangle is in which ocean?', ['Atlantic', 'Pacific', 'Indian', 'Arctic']],
  ['geography', 'Which country spans the most time zones?', ['France', 'Russia', 'USA', 'China']],
  ['geography', 'Lake Baikal, the deepest lake, is in which country?', ['Russia', 'Mongolia', 'Kazakhstan', 'China']],

  // --- Science ---
  ['science', 'Which gas do plants absorb from the air?', ['Carbon dioxide', 'Oxygen', 'Nitrogen', 'Helium']],
  ['science', 'What is H2O better known as?', ['Water', 'Salt', 'Oxygen', 'Hydrogen peroxide']],
  ['science', 'How many bones are in the adult human body?', ['206', '186', '230', '250']],
  ['science', 'Which planet is closest to the Sun?', ['Mercury', 'Venus', 'Earth', 'Mars']],
  ['science', 'Which force keeps us on the ground?', ['Gravity', 'Magnetism', 'Friction', 'Inertia']],
  ['science', 'Which organ pumps blood around the body?', ['The heart', 'The liver', 'The lungs', 'The kidneys']],
  ['science', 'Roughly how fast does light travel?', ['300,000 km/s', '300,000 km/h', '3,000 km/s', '30,000 km/s']],
  ['science', 'Which blood cells fight infection?', ['White blood cells', 'Red blood cells', 'Platelets', 'Plasma cells']],
  ['science', 'What is the chemical symbol for gold?', ['Au', 'Ag', 'Go', 'Gd']],
  ['science', 'How many planets are in the Solar System?', ['8', '9', '7', '10']],
  ['science', 'What does DNA stand for?', ['Deoxyribonucleic acid', 'Dinucleic acid', 'Deoxyribose nucleic acid', 'Dual nucleic acid']],
];

/** Seed the built-in questions (only rows that don't exist yet). */
function seedQuizQuestions(db) {
  const insert = db.prepare(`
    INSERT OR IGNORE INTO quiz_questions (id, question, options, correct_index, category, is_custom)
    VALUES (?, ?, ?, 0, ?, 0)
  `);
  QUESTIONS.forEach(([category, question, options], i) => {
    insert.run(`builtin-q${i + 1}`, question, JSON.stringify(options), category);
  });
}

module.exports = { seedQuizQuestions };
