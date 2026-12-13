const { randomUUID } = require("crypto");

// Admin panelinden gelen değeri alan tanımına göre temizler. Tanımda olmayan hiçbir şey kaydedilmez.
const SAFE_URL = /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i;

class InvalidField extends Error {}

const text = (v) => String(v ?? "").replace(/\r\n/g, "\n").trim();

function clean(field, value) {
  switch (field.type) {
    case "bool":
      return value === true;
    case "lines":
      return (Array.isArray(value) ? value : []).map(text).filter(Boolean);
    case "url":
    case "image": {
      const url = text(value);
      if (url && !SAFE_URL.test(url)) {
        throw new InvalidField(`"${field.label}": adres https://, mailto:, / ya da # ile başlamalı.`);
      }
      return url;
    }
    case "color": {
      const color = text(value);
      return /^#[0-9a-f]{6}$/i.test(color) ? color : field.default || "#1f2a44";
    }
    case "icon":
      return text(value).replace(/^bi-/, "").replace(/[^a-z0-9-]/gi, "");
    case "select":
      return field.options.some(([key]) => key === value) ? value : field.options[0][0];
    case "list":
      return cleanList(field, value);
    default:
      return text(value);
  }
}

function cleanList(field, value) {
  const used = new Set();
  return (Array.isArray(value) ? value : []).map((raw) => {
    const item = {};
    if (field.idPrefix) {
      // Mevcut kimlik korunur (proje adresleri değişmesin), yeni öğeye kimlik verilir
      let id = text(raw?.id);
      if (!/^[\w-]+$/.test(id) || used.has(id)) id = `${field.idPrefix}-${randomUUID().slice(0, 8)}`;
      used.add(id);
      item.id = id;
    }
    for (const sub of field.item) item[sub.path] = clean(sub, raw?.[sub.path]);
    return item;
  });
}

function setPath(target, path, value) {
  const keys = path.split(".");
  const last = keys.pop();
  let node = target;
  for (const key of keys) node = node[key] ??= {};
  node[last] = value;
}

/** Bir sekmenin alanlarını veriye uygular. Gönderilmeyen alan olduğu gibi kalır. */
function applySection(data, section, values) {
  const next = structuredClone(data);
  for (const field of section.fields) {
    if (Object.hasOwn(values, field.path)) setPath(next, field.path, clean(field, values[field.path]));
  }
  return next;
}

module.exports = { applySection, InvalidField };
