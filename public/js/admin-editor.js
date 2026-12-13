// Alan tanımından (config/contentSchema.js) düzenleme formu üretir.
(() => {
  const { SECTION, DATA } = window;
  const root = document.getElementById("editor");
  const status = document.getElementById("status");
  let dirty = false;

  const markDirty = () => {
    dirty = true;
    status.textContent = "Kaydedilmemiş değişiklik var.";
  };
  const getPath = (path) => path.split(".").reduce((o, k) => o?.[k], DATA);

  const { build } = window.createFields();

  const fields = SECTION.fields.map((field) => [field.path, build(field, getPath(field.path))]);
  root.append(...fields.map(([, f]) => f.node));
  root.addEventListener("input", markDirty);
  root.addEventListener("change", markDirty);

  const save = document.getElementById("save");
  save.onclick = async () => {
    save.disabled = true;
    try {
      const res = await fetch(`/admin/content/${SECTION.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(Object.fromEntries(fields.map(([path, f]) => [path, f.read()]))),
        redirect: "manual",
      });
      const data = await res.json().catch(() => ({ ok: false, error: "Oturum kapanmış olabilir; tekrar giriş yap." }));
      if (!data.ok) throw new Error(data.error);
      dirty = false;
      location.href = `/admin?tab=${SECTION.id}&success=Kaydedildi`;
    } catch (e) {
      status.textContent = `Hata: ${e.message}`;
      save.disabled = false;
    }
  };
  window.addEventListener("beforeunload", (e) => { if (dirty) e.preventDefault(); });
})();
