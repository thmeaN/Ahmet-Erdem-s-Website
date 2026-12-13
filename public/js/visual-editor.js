// Görsel düzenleyici: solda sitenin taslak önizlemesi, sağda tıklanan şeyin alanları.
(() => {
  const { SCHEMA } = window;
  let data = window.DATA;
  let dirty = false;
  let current = null; // sağ panelde açık olan seçim
  let timer;

  const $ = (id) => document.getElementById(id);
  const frame = $("frame");
  const panel = $("panel");
  const fields = SCHEMA.flatMap((s) => s.fields);
  const { el, build } = window.createFields();

  const get = (path) => path.split(".").reduce((o, k) => o?.[k], data);
  const set = (path, value) => {
    const keys = path.split(".");
    const last = keys.pop();
    keys.reduce((o, k) => (o[k] ??= {}), data)[last] = value;
  };

  // "projects.2.name" -> hangi alan, hangi öğe, hangi alt alan
  const resolve = (path) => {
    const exact = fields.find((f) => f.path === path);
    if (exact) return { field: exact };
    const field = fields.find((f) => (f.type === "list" || f.type === "lines") && path.startsWith(`${f.path}.`));
    if (!field) return null;
    const [index, sub] = path.slice(field.path.length + 1).split(".");
    return { field, index: Number(index), sub };
  };

  const itemName = (field, value) =>
    typeof value === "string" ? value : value?.[field.titleKey] || "(adsız)";

  const newItem = (field) => {
    if (field.type === "lines") return "Yeni öğe";
    const item = {};
    if (field.idPrefix) item.id = `${field.idPrefix}-${Math.random().toString(36).slice(2, 10)}`;
    for (const sub of field.item) {
      item[sub.path] = sub.type === "bool" ? Boolean(sub.default) : sub.type === "lines" ? [] : sub.default || "";
    }
    item[field.titleKey] = "Yeni öğe";
    if ("url" in item) item.url = "https://";
    return item;
  };

  // ---------- durum ----------
  const status = (text, error) => {
    $("status").textContent = text;
    $("status").className = `small ${error ? "text-danger" : "text-muted"}`;
  };
  const changed = () => {
    dirty = true;
    $("save").disabled = $("discard").disabled = false;
    status("Kaydedilmemiş değişiklik var. Ziyaretçiler henüz görmüyor.");
    clearTimeout(timer);
    timer = setTimeout(refresh, 350);
  };

  const post = async (url) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(data),
      redirect: "manual",
    });
    const result = await res.json().catch(() => ({ ok: false, error: "Oturum kapanmış olabilir; sayfayı yenileyip giriş yap." }));
    if (!result.ok) throw new Error(result.error);
  };

  // ---------- önizleme ----------
  const pageUrl = () => `${$("page").value}?preview=1`;

  // Sayfayı yeniden yüklemeden içeriği değiştirir; kaydırma konumu korunur
  async function refresh() {
    try {
      await post("/admin/editor/preview");
      const res = await fetch(pageUrl());
      if (!res.ok) return showPage("/");
      const next = new DOMParser().parseFromString(await res.text(), "text/html");
      const doc = frame.contentDocument;
      for (const selector of ["nav.top-static-navbar", "main", "footer.site-footer", "#theme-vars"]) {
        const from = next.querySelector(selector);
        const to = doc.querySelector(selector);
        if (from && to) to.replaceWith(doc.adoptNode(from));
      }
      hideTools();
      mark();
      fillPages();
    } catch (error) {
      status(`Önizleme: ${error.message}`, true);
    }
  }

  const showPage = (path) => {
    $("page").value = path;
    frame.src = pageUrl();
  };

  function fillPages() {
    const selected = $("page").value || "/";
    const pages = [
      ["/", "Giriş"],
      ["/hakkimda", "Hakkımda"],
      ["/projelerim", "Projelerim"],
      ...data.projects.map((p) => [`/projelerim/${encodeURIComponent(p.id)}`, `— ${p.name}`]),
      ["/liderlik", "Liderlik"],
      ["/iletisim", "İletişim"],
    ];
    $("page").replaceChildren(...pages.map(([value, textContent]) => el("option", { value, textContent })));
    $("page").value = pages.some(([v]) => v === selected) ? selected : "/";
  }

  // ---------- önizleme üstündeki düğmeler ----------
  let tools, addButton, hovered;

  const hideTools = () => {
    hovered = null;
    if (tools) tools.hidden = addButton.hidden = true;
  };

  const mark = () => {
    const doc = frame.contentDocument;
    doc.querySelectorAll("[data-edit], [data-item]").forEach((n) => n.classList.toggle("ve-selected", Boolean(current?.node === (n.dataset.item || n.dataset.edit))));
  };

  function setupFrame() {
    const doc = frame.contentDocument;
    doc.head.append(Object.assign(doc.createElement("style"), {
      textContent: `
        [data-edit], [data-item] { cursor: pointer !important; }
        .ve-hover { outline: 2px dashed #ffb703 !important; outline-offset: 2px; }
        .ve-selected { outline: 3px solid #ffb703 !important; outline-offset: 2px; }
        .ve-tools, .ve-add { position: absolute; z-index: 1000; display: flex; gap: 2px; font: 600 13px system-ui; }
        .ve-tools[hidden], .ve-add[hidden] { display: none; }
        .ve-tools button, .ve-add button { border: 0; cursor: pointer; background: #111827; color: #fff; padding: 5px 10px; border-radius: 6px; }
        .ve-add button { background: #ffb703; color: #111827; }
        .intro-photo::before { pointer-events: none; }
        .ve-plus { position: relative; z-index: 5; align-self: center; justify-self: start; width: max-content; margin: 6px 4px; padding: 5px 11px; border: 2px dashed #111827; border-radius: 6px; background: #ffb703; color: #111827; font: 600 13px system-ui; cursor: pointer; text-transform: none; }`,
    }));
    const button = (text, title, action) => {
      const b = Object.assign(doc.createElement("button"), { type: "button", textContent: text, title });
      b.onclick = (e) => { e.stopPropagation(); e.preventDefault(); action(); };
      return b;
    };
    tools = Object.assign(doc.createElement("div"), { className: "ve-tools", hidden: true });
    addButton = Object.assign(doc.createElement("div"), { className: "ve-add", hidden: true });
    tools.append(button("↑", "Öne al", () => move(-1)), button("↓", "Sona al", () => move(1)), button("Sil", "Sil", remove));
    addButton.append(button("+ Ekle", "Bunun arkasına ekle", () => add(hovered.path, hovered.index + 1)));
    doc.body.append(tools, addButton);

    doc.addEventListener("mouseover", (e) => {
      if (e.target.closest(".ve-tools, .ve-add")) return;
      doc.querySelectorAll(".ve-hover").forEach((n) => n.classList.remove("ve-hover"));
      const node = e.target.closest("[data-item], [data-edit]");
      node?.classList.add("ve-hover");
      const item = e.target.closest("[data-item]");
      if (!item) return hideTools();
      const info = resolve(item.dataset.item);
      hovered = { path: info.field.path, index: info.index };
      tools.hidden = addButton.hidden = false;
      const box = item.getBoundingClientRect();
      const y = frame.contentWindow.scrollY;
      const width = doc.documentElement.clientWidth;
      const fixed = item.closest("nav") ? y : 0;
      tools.style.top = `${Math.max(box.top + y - 26, fixed + 2)}px`;
      tools.style.left = `${Math.max(4, Math.min(box.right - tools.offsetWidth, width - tools.offsetWidth - 4))}px`;
      addButton.style.top = `${box.bottom + y - 6}px`;
      addButton.style.left = `${Math.max(4, Math.min(box.left + box.width / 2 - 30, width - 76))}px`;
    });

    // Sitedeki bağlantı ve formlar çalışmaz; tıklamak düzenlemeyi açar
    doc.addEventListener("click", (e) => {
      if (e.target.closest(".ve-tools, .ve-add")) return;
      e.preventDefault();
      e.stopPropagation();
      const plus = e.target.closest("[data-add]");
      if (plus) return add(plus.dataset.add, undefined, plus.dataset.preset);
      const node = e.target.closest("[data-item], [data-edit]");
      if (node) select(node.dataset.item || node.dataset.edit);
      else overview();
      mark();
    }, true);
    doc.addEventListener("submit", (e) => e.preventDefault(), true);
    mark();
  }

  // ---------- liste işlemleri ----------
  function move(step) {
    const list = get(hovered.path);
    const to = hovered.index + step;
    if (to < 0 || to >= list.length) return;
    list.splice(to, 0, ...list.splice(hovered.index, 1));
    hideTools();
    overview();
    changed();
  }

  function remove() {
    const { field } = resolve(`${hovered.path}.0`);
    const list = get(hovered.path);
    const note = field.path === "profile.socials"
      ? "\n\nBu buton bütün sayfalardan silinir. Yalnız alt bilgiden kaldırmak istersen butona tıklayıp 'Alt bilgide de göster' kutusunu kapat."
      : "";
    if (!window.confirm(`"${itemName(field, list[hovered.index])}" silinsin mi? (Kaydet'e basınca kalıcı olur)${note}`)) return;
    list.splice(hovered.index, 1);
    hideTools();
    overview();
    changed();
  }

  function add(path, index, preset) {
    const field = fields.find((f) => f.path === path);
    const list = get(path) || [];
    const at = index ?? list.length;
    const item = newItem(field);
    if (preset) item[preset] = true; // ör. alt bilgiden eklenen buton alt bilgide de görünsün
    list.splice(at, 0, item);
    set(path, list);
    hideTools();
    select(`${path}.${at}`);
    changed();
  }

  // ---------- sağ panel ----------
  const bind = (field, path, onInput) => {
    const built = build(field, get(path));
    const apply = () => {
      // Boş satırlar atılır ki önizlemedeki sıra numaraları verideki ile aynı kalsın
      const value = built.read();
      set(path, field.type === "lines" ? value.map((v) => v.trim()).filter(Boolean) : value);
      onInput?.();
      changed();
    };
    built.node.addEventListener("input", apply);
    built.node.addEventListener("change", apply);
    return built;
  };

  const heading = (text) => el("h2", { className: "h5 mb-3", textContent: text });
  const backButton = () => el("button", { type: "button", className: "btn btn-sm btn-link px-0 mb-2", textContent: "← Genel bakış", onclick: () => { overview(); mark(); } });

  function select(target) {
    const paths = target.split(",");
    const info = resolve(paths[0]);
    if (!info) return overview();
    current = { node: target };

    // Bir listenin nesne öğesi: o öğenin bütün alanları
    if (info.field.type === "list" && info.index !== undefined) {
      const base = `${info.field.path}.${info.index}`;
      const item = get(base);
      if (!item) return overview();
      current.node = target.startsWith(base) && !info.sub ? base : target;
      const title = heading(itemName(info.field, item));
      const built = info.field.item.map((sub) => [sub.path, bind(sub, `${base}.${sub.path}`, () => (title.textContent = itemName(info.field, get(base))))]);
      const extra = info.field.path === "projects"
        ? el("button", { type: "button", className: "btn btn-sm btn-outline-primary mb-3", textContent: "Bu projenin sayfasını aç", onclick: () => showPage(`/projelerim/${encodeURIComponent(item.id)}`) })
        : null;
      panel.replaceChildren(...[backButton(), title, extra, ...built.map(([, b]) => b.node)].filter(Boolean));
      panel.scrollTop = 0;
      built.find(([name]) => name === info.sub)?.[1].node.querySelector("input, textarea, select")?.focus();
      return;
    }

    const built = paths.map((path) => {
      const { field } = resolve(path);
      return bind(field, field.path);
    });
    panel.replaceChildren(backButton(), ...built.map((b) => b.node));
    panel.scrollTop = 0;
    panel.querySelector("input[type=text], textarea")?.focus({ preventScroll: true });
  }

  function section(id) {
    const s = SCHEMA.find((x) => x.id === id);
    current = { node: null };
    panel.replaceChildren(backButton(), heading(`${s.title}: bütün alanlar`), ...s.fields.map((f) => bind(f, f.path).node));
    panel.scrollTop = 0;
  }

  const PAGE_LISTS = {
    "/": [["projects", "Proje"], ["about.skillCategories", "Yetenek grubu"], ["profile.socials", "Sosyal medya butonu"], ["site.nav", "Menü öğesi"]],
    "/hakkimda": [["about.bioParagraphs", "Paragraf"], ["about.focusPoints", "Vurgulu kutu"], ["about.skillCategories", "Yetenek grubu"], ["certificates", "Sertifika"]],
    "/projelerim": [["projects", "Proje"]],
    "/liderlik": [["leadership.stats", "Rakam"], ["leadership.descriptionParagraphs", "Paragraf"], ["leadership.teams", "Takım"], ["leadership.pillars", "Vurgulu kutu"], ["leadership.socials", "Sosyal medya butonu"]],
    "/iletisim": [["profile.socials", "Sosyal medya butonu"]],
  };
  const PAGE_SECTIONS = { "/": ["home"], "/hakkimda": ["about", "certificates"], "/projelerim": ["projects"], "/liderlik": ["leadership"], "/iletisim": ["contact"] };

  function overview() {
    current = null;
    const path = $("page").value.startsWith("/projelerim/") ? "/projelerim" : $("page").value;
    const button = (text, onclick, style) => el("button", { type: "button", className: `btn btn-sm btn-outline-${style} me-2 mb-2`, textContent: text, onclick });
    panel.replaceChildren(
      heading("Nasıl kullanılır?"),
      el("p", { className: "small", textContent: "Soldaki sitede değiştirmek istediğin yazıya, fotoğrafa ya da bölüme tıkla; alanları burada açılır. Bir öğenin üstüne gelince sırala, sil ve ekle düğmeleri çıkar." }),
      el("h3", { className: "h6 mt-4", textContent: "Bu sayfaya ekle" }),
      el("div", {}, ...(PAGE_LISTS[path] || []).map(([p, label]) => button(`+ ${label}`, () => add(p), "success"))),
      el("h3", { className: "h6 mt-4", textContent: "Sayfada görünmeyen ayarlar" }),
      el("div", {}, ...[...(PAGE_SECTIONS[path] || []), "general"].map((id) => button(SCHEMA.find((s) => s.id === id).title, () => section(id), "secondary"))),
    );
  }

  // ---------- düğmeler ----------
  $("page").onchange = () => showPage($("page").value);
  $("phone").onclick = () => { $("stage").classList.toggle("phone"); hideTools(); };
  $("save").onclick = async () => {
    clearTimeout(timer);
    $("save").disabled = true;
    try {
      await post("/admin/editor/save");
      dirty = false;
      $("discard").disabled = true;
      status("Kaydedildi. Site güncellendi.");
    } catch (error) {
      $("save").disabled = false;
      status(`Kaydedilemedi: ${error.message}`, true);
    }
  };
  $("discard").onclick = () => {
    if (!window.confirm("Kaydedilmemiş bütün değişiklikler geri alınsın mı?")) return;
    dirty = false;
    location.reload();
  };
  window.addEventListener("beforeunload", (e) => { if (dirty) e.preventDefault(); });

  frame.addEventListener("load", () => { setupFrame(); overview(); });
  fillPages();
  showPage("/");
})();
