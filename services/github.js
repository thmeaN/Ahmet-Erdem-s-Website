// Panelden yapılan değişiklikleri GitHub deposuna işler. Render diski her yayında sıfırlandığı
// için kalıcı kopya depodur. GITHUB_TOKEN yoksa (yerel çalışma) hiçbir şey yapmaz.
const { createHash } = require("crypto");

class SaveError extends Error {}

const config = () => ({
  token: process.env.GITHUB_TOKEN,
  repo: process.env.GITHUB_REPO || process.env.RENDER_GIT_REPO_SLUG || "thmeaN/Ahmet-Erdem-s-Website",
  branch: process.env.GITHUB_BRANCH || process.env.RENDER_GIT_BRANCH || "master",
  api: process.env.GITHUB_API_URL || "https://api.github.com",
});

const enabled = () => Boolean(config().token);

// Git'in dosya kimliği; depodaki sürümün bu sunucudakiyle aynı olup olmadığını anlamak için
const blobSha = (buffer) => createHash("sha1").update(`blob ${buffer.length}\0`).update(buffer).digest("hex");

async function request(file, method = "GET", body) {
  const { token, repo, branch, api } = config();
  const url = `${api}/repos/${repo}/contents/${file.split("/").map(encodeURIComponent).join("/")}`;
  let res;
  try {
    res = await fetch(method === "GET" ? `${url}?ref=${encodeURIComponent(branch)}` : url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "portfolio-admin",
      },
      body: body && JSON.stringify({ ...body, branch }),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new SaveError("GitHub'a ulaşılamadı, birazdan tekrar dene.");
  }
  if (res.ok) return res.json();
  if (res.status === 404 && method === "GET") return null;
  console.error(`GitHub ${method} ${file}: ${res.status}`);
  if ([401, 403, 404].includes(res.status)) {
    throw new SaveError("GitHub anahtarı geçersiz, süresi dolmuş ya da yazma izni yok (GITHUB_TOKEN).");
  }
  throw new SaveError(`GitHub kaydı başarısız (${res.status}).`);
}

/**
 * Dosyayı depoya yazar. `previous` verilirse depodaki sürüm bununla aynı değilse yazmaz
 * (bilgisayardan yapılan bir push'un üzerine eski içerikle yazılmasın).
 * `deploy: false` Render'ın yeniden yayınlamasını atlar.
 */
async function put(file, content, { message, previous, deploy = true }) {
  const remote = await request(file);
  if (remote?.sha === blobSha(content)) return;
  if (previous && remote && remote.sha !== blobSha(previous)) {
    throw new SaveError("Depodaki içerik daha yeni. Site birkaç dakika içinde güncellenecek; sonra sayfayı yenileyip tekrar dene.");
  }
  await request(file, "PUT", {
    message: deploy ? message : `[skip render] ${message}`,
    content: content.toString("base64"),
    sha: remote?.sha,
  });
}

async function remove(file, { message }) {
  const remote = await request(file);
  if (remote) await request(file, "DELETE", { message: `[skip render] ${message}`, sha: remote.sha });
}

module.exports = { enabled, put, remove, SaveError };
