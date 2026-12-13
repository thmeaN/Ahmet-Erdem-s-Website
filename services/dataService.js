const path = require("path");
const { store } = require("./preview");
const github = require("./github");
const fs = require("fs/promises");

const DATA_FILE_PATH = path.join(__dirname, "..", "data", "siteData.json");

let memoryCache = null;

/**
 * Get all site data with fallback
 */
async function getSiteData() {
  const draft = store.getStore()?.data;
  if (draft) return structuredClone(draft);
  try {
    const raw = await fs.readFile(DATA_FILE_PATH, "utf8");
    memoryCache = JSON.parse(raw);
    return memoryCache;
  } catch (error) {
    if (memoryCache) return memoryCache;
    throw error;
  }
}

/**
 * Kaydet: önceki sürüm siteData.yedek.json dosyasında tutulur, yazma atomiktir.
 */
async function saveSiteData(newData) {
  await fs.mkdir(path.dirname(DATA_FILE_PATH), { recursive: true });
  const json = JSON.stringify(newData, null, 2);
  if (github.enabled()) {
    // Önce depo: yazılamazsa panel "kaydedildi" demesin
    await github.put("data/siteData.json", Buffer.from(json), {
      message: "Panelden içerik güncellendi",
      previous: await fs.readFile(DATA_FILE_PATH).catch(() => null),
    });
  }
  await fs.copyFile(DATA_FILE_PATH, DATA_FILE_PATH.replace(/\.json$/, ".yedek.json")).catch(() => {});
  await fs.writeFile(`${DATA_FILE_PATH}.tmp`, json, "utf8");
  await fs.rename(`${DATA_FILE_PATH}.tmp`, DATA_FILE_PATH);
  memoryCache = newData;
  return memoryCache;
}

module.exports = { getSiteData, saveSiteData };
