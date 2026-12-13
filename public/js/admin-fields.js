// Alan tanımından form öğesi üretir (görsel düzenleyici ve form paneli ortak kullanır).
window.createFields = () => {
  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter(Boolean));
    return node;
  };
  // Kullanıcı yazmadan yapılan değişiklikler (yükleme, silme, sıralama) de "input" olayı üretir
  const changed = (node) => node.dispatchEvent(new Event("input", { bubbles: true }));

  let counter = 0;

  // Her alan { node, read() } döndürür
  function build(field, value) {
    if (field.type === "list") return buildList(field, value);

    const id = `f${++counter}`;
    const label = el("label", { className: "form-label fw-semibold", htmlFor: id, textContent: field.label });
    const wrap = el("div", { className: "mb-3" }, label);
    let input;

    if (field.type === "bool") {
      input = el("input", { type: "checkbox", id, className: "form-check-input me-2", checked: value ?? field.default ?? false });
      label.className = "form-check-label";
      wrap.className = "mb-3 form-check";
      wrap.replaceChildren(input, label);
      return { node: wrap, read: () => input.checked };
    }
    if (field.type === "textarea" || field.type === "lines") {
      input = el("textarea", { id, className: "form-control", rows: field.type === "lines" ? 5 : 3 });
      input.value = field.type === "lines" ? (value || []).join("\n") : value || "";
      wrap.append(input);
      return { node: wrap, read: () => (field.type === "lines" ? input.value.split("\n") : input.value) };
    }
    if (field.type === "select") {
      input = el("select", { id, className: "form-select" }, ...field.options.map(([v, t]) => el("option", { value: v, textContent: t })));
      input.value = value || field.options[0][0];
      wrap.append(input);
    } else if (field.type === "color") {
      input = el("input", { type: "color", id, className: "form-control form-control-color", value: value || field.default || "#1f2a44" });
      wrap.append(input);
    } else {
      input = el("input", { type: "text", id, className: "form-control", value: value || "" });
      if (field.type === "image") wrap.append(imageControls(input));
      else wrap.append(input);
    }
    return { node: wrap, read: () => input.value };
  }

  function imageControls(input) {
    input.setAttribute("list", "images");
    input.placeholder = "Yükle ya da listeden seç; boş bırakırsan görsel kaldırılır";
    const preview = el("img", { className: "preview", alt: "" });
    const show = () => {
      preview.hidden = !input.value;
      if (input.value) preview.src = input.value;
    };
    const file = el("input", { type: "file", accept: "image/*", hidden: true });
    const upload = el("button", { type: "button", className: "btn btn-outline-primary", textContent: "Yükle", onclick: () => file.click() });
    const clear = el("button", { type: "button", className: "btn btn-outline-danger", textContent: "Kaldır" });
    clear.onclick = () => { input.value = ""; changed(input); };
    file.onchange = async () => {
      if (!file.files[0]) return;
      const body = new FormData();
      body.append("image", file.files[0]);
      upload.disabled = true;
      try {
        const res = await fetch("/admin/upload", { method: "POST", headers: { Accept: "application/json" }, body });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error);
        input.value = data.url;
        changed(input);
      } catch (e) {
        alert(`Görsel yüklenemedi: ${e.message || "yalnız resim dosyası, en çok 10 MB"}`);
      }
      upload.disabled = false;
      file.value = "";
    };
    input.addEventListener("input", show);
    show();
    return el("div", {}, el("div", { className: "input-group mb-2" }, input, upload, clear), preview, file);
  }

  function buildList(field, value) {
    const items = [];
    const box = el("div");
    const node = el("div", { className: "mb-4" }, el("div", { className: "form-label fw-semibold", textContent: field.label }), box);

    const render = () => box.replaceChildren(...items.map((i) => i.node));

    const makeItem = (data) => {
      const fields = field.item.map((sub) => [sub.path, build(sub, data[sub.path])]);
      const title = el("span");
      const retitle = () => (title.textContent = String(fields.find(([k]) => k === field.titleKey)?.[1].read() || "(adsız)"));
      const item = {
        read: () => ({ id: data.id, ...Object.fromEntries(fields.map(([k, f]) => [k, f.read()])) }),
      };
      const button = (icon, label, action, style = "secondary") => {
        const b = el("button", { type: "button", className: `btn btn-sm btn-outline-${style}`, title: label }, el("i", { className: `bi bi-${icon}` }));
        b.setAttribute("aria-label", label);
        b.onclick = (e) => { e.preventDefault(); action(); };
        return b;
      };
      const move = (step) => {
        const from = items.indexOf(item);
        const to = from + step;
        if (to < 0 || to >= items.length) return;
        items.splice(to, 0, ...items.splice(from, 1));
        render();
        changed(node);
      };
      const body = el("div", { className: "item-body" }, ...fields.map(([, f]) => f.node));
      item.node = el("details", { className: "item" },
        el("summary", {}, title,
          button("arrow-up", "Yukarı taşı", () => move(-1)),
          button("arrow-down", "Aşağı taşı", () => move(1)),
          button("trash", "Sil", () => {
            if (!confirm(`"${title.textContent}" silinsin mi? (Kaydet'e basınca kalıcı olur)`)) return;
            items.splice(items.indexOf(item), 1);
            render();
            changed(node);
          }, "danger")),
        body);
      body.addEventListener("input", retitle);
      retitle();
      return item;
    };

    items.push(...(value || []).map(makeItem));
    render();

    const add = el("button", { type: "button", className: "btn btn-sm btn-success" }, el("i", { className: "bi bi-plus-lg" }), " Yeni ekle");
    add.onclick = () => {
      const item = makeItem({});
      items.push(item);
      render();
      item.node.open = true;
      changed(node);
    };
    node.append(add);
    return { node, read: () => items.map((i) => i.read()) };
  }

  return { el, build };
};
