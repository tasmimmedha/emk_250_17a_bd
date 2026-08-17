// Loads the static knowledge base once and builds a trimmed context
// for each request (only what is relevant to the selected district).
const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "data");

let cache = null;

function loadData() {
  if (cache) return cache;
  const read = (file) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), "utf8"));
  cache = {
    districts: read("districts.json").districts,
    hospitals: read("hospitals.json").hospitals,
    bloodBanks: read("blood_banks.json").blood_banks,
    pipeline: read("treatment_pipeline.json"),
  };
  return cache;
}

// Trim the knowledge base to what is relevant for the district.
// - National-tier hospitals always stay (they are referral centers).
// - Dhaka voluntary blood organizations stay too (they coordinate nationally).
// - With no district, everything is returned (dataset is small).
function pickContext(district) {
  const { hospitals, bloodBanks, pipeline } = loadData();
  const d = (district || "").trim().toLowerCase();

  const matchHospital = (h) => !d || h.district.toLowerCase() === d || h.tier === "national";
  const matchBank = (b) =>
    !d ||
    b.district.toLowerCase() === d ||
    (b.contactType === "voluntary_org" && b.district.toLowerCase() === "dhaka");

  return {
    hospitals: hospitals.filter(matchHospital),
    bloodBanks: bloodBanks.filter(matchBank),
    pipeline,
  };
}

// Build the user turn: the message plus the trimmed JSON context
// plus an explicit language instruction.
function buildUserMessage(message, district, language, data) {
  const langNote =
    language === "en"
      ? "Please respond in English."
      : "অনুগ্রহ করে বাংলায় উত্তর দিন।";

  return [
    "[User message]",
    message,
    "",
    `[Selected district: ${district || "not provided"}]`,
    "",
    "[Hospitals from knowledge base]",
    JSON.stringify(data.hospitals, null, 1),
    "",
    "[Blood banks from knowledge base]",
    JSON.stringify(data.bloodBanks, null, 1),
    "",
    "[Treatment pipeline]",
    JSON.stringify(data.pipeline, null, 1),
    "",
    langNote,
  ].join("\n");
}

module.exports = { loadData, pickContext, buildUserMessage };
