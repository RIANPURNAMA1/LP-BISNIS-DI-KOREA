/**
 * Mengubah dokumen editor (JSON blok BlockNote) menjadi HTML sederhana untuk deskripsi kartu
 * di Task Manager. Semua teks di-escape; Task Manager menyaringnya lagi (sanitize-html).
 * Murni (tanpa DOM) sehingga bisa dijalankan di server.
 */

type Inline = {
  type?: string;
  text?: string;
  href?: string;
  styles?: Record<string, unknown>;
  content?: Inline[];
};
type Blok = {
  type?: string;
  props?: Record<string, unknown>;
  content?: Inline[] | { type?: string; rows?: { cells?: Inline[][] }[] };
  children?: Blok[];
};

const esc = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function jadiAbsolut(url: string, basis: string) {
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/")) return basis.replace(/\/+$/, "") + url;
  return "";
}

function inline(items: Inline[] | undefined, basis: string): string {
  if (!Array.isArray(items)) return "";
  return items
    .map((it) => {
      if (it.type === "link") {
        const href = jadiAbsolut(String(it.href ?? ""), basis);
        const isi = inline(it.content, basis);
        return href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${isi}</a>` : isi;
      }
      let t = esc(it.text ?? "").replace(/\n/g, "<br>");
      const s = it.styles ?? {};
      if (s.code) t = `<code>${t}</code>`;
      if (s.bold) t = `<strong>${t}</strong>`;
      if (s.italic) t = `<em>${t}</em>`;
      if (s.underline) t = `<u>${t}</u>`;
      if (s.strike) t = `<s>${t}</s>`;
      return t;
    })
    .join("");
}

const teksBlok = (b: Blok, basis: string) => (Array.isArray(b.content) ? inline(b.content, basis) : "");

function lampiranBlok(b: Blok, basis: string): string {
  const url = jadiAbsolut(String(b.props?.url ?? ""), basis);
  if (!url) return "";
  const nama = String(b.props?.name ?? "") || String(b.props?.caption ?? "") || url.split("/").pop() || "lampiran";
  const jenis = b.type === "image" ? "Gambar" : b.type === "video" ? "Video" : b.type === "audio" ? "Audio" : "File";
  return `<p>${jenis}: <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(nama)}</a></p>`;
}

function tabel(b: Blok, basis: string): string {
  const c = b.content;
  if (!c || Array.isArray(c) || !Array.isArray(c.rows)) return "";
  const baris = c.rows
    .map((r) => `<tr>${(r.cells ?? []).map((cell) => `<td>${inline(cell, basis)}</td>`).join("")}</tr>`)
    .join("");
  return `<table><tbody>${baris}</tbody></table>`;
}

function blokKeHtml(bloks: Blok[], basis: string): string {
  let out = "";
  let i = 0;
  while (i < bloks.length) {
    const b = bloks[i];
    if (b.type === "bulletListItem" || b.type === "numberedListItem") {
      const tag = b.type === "bulletListItem" ? "ul" : "ol";
      let items = "";
      while (i < bloks.length && bloks[i].type === b.type) {
        const it = bloks[i];
        const anak = it.children?.length ? blokKeHtml(it.children, basis) : "";
        items += `<li>${teksBlok(it, basis)}${anak}</li>`;
        i++;
      }
      out += `<${tag}>${items}</${tag}>`;
      continue;
    }
    i++;
    const anak = b.children?.length ? blokKeHtml(b.children, basis) : "";
    switch (b.type) {
      case "heading": {
        const lv = Math.min(3, Math.max(1, Number(b.props?.level) || 1));
        out += `<h${lv}>${teksBlok(b, basis)}</h${lv}>`;
        break;
      }
      case "checkListItem":
        out += `<p>${b.props?.checked ? "☑" : "☐"} ${teksBlok(b, basis)}</p>`;
        break;
      case "quote":
        out += `<blockquote><p>${teksBlok(b, basis)}</p></blockquote>`;
        break;
      case "codeBlock":
        out += `<pre><code>${teksBlok(b, basis)}</code></pre>`;
        break;
      case "divider":
        out += "<hr>";
        break;
      case "table":
        out += tabel(b, basis);
        break;
      case "image":
      case "video":
      case "audio":
      case "file":
        out += lampiranBlok(b, basis);
        break;
      default: {
        const t = teksBlok(b, basis);
        if (t) out += `<p>${t}</p>`;
      }
    }
    out += anak;
  }
  return out;
}

/** `raw` = isi kolom deskripsi (JSON blok, atau teks biasa untuk data lama). */
export function deskripsiKeHtml(raw: string, basisUrl: string): string {
  try {
    const data = JSON.parse(raw);
    if (Array.isArray(data)) return blokKeHtml(data as Blok[], basisUrl);
  } catch {
    /* teks biasa */
  }
  return raw
    .split("\n")
    .map((l) => (l.trim() ? `<p>${esc(l)}</p>` : ""))
    .join("");
}
