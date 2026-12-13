// cloud storage API — talks to File Browser on the VPS via the /cloud proxy.
const BASE = "/cloud/api";

export interface CloudItem {
  name: string;
  size: number;
  isDir: boolean;
  modified: string;
}

async function req(token: string | null, path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (token) headers.set("X-Auth", token);
  return fetch(BASE + path, { ...init, headers });
}

export async function cloudLogin(password: string): Promise<string> {
  const r = await req(null, "/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "boss", password }),
  });
  if (!r.ok) throw new Error(r.status === 403 ? "password salah" : `login gagal (${r.status})`);
  return (await r.text()).trim();
}

export async function cloudList(token: string): Promise<CloudItem[]> {
  const r = await req(token, "/resources/");
  if (!r.ok) throw new Error(`gagal membaca daftar file (${r.status})`);
  const data = await r.json();
  return (data.items ?? []).map((i: Record<string, unknown>) => ({
    name: String(i.name),
    size: Number(i.size ?? 0),
    isDir: Boolean(i.isDir),
    modified: String(i.modified ?? ""),
  }));
}

export async function cloudCreate(token: string, name: string): Promise<void> {
  const isDir = name.endsWith("/");
  const path = "/resources/" + encodeURIComponent(name.replace(/\/$/, ""));
  const r = await req(token, path, { method: "POST", body: "" });
  if (r.status === 409) throw new Error("file sudah ada");
  if (!r.ok) throw new Error(`gagal membuat file (${r.status})`);
  void isDir;
}

export async function cloudDelete(token: string, name: string): Promise<void> {
  const r = await req(token, "/resources/" + encodeURIComponent(name), { method: "DELETE" });
  if (r.status === 404) throw new Error("file tidak ditemukan");
  if (!r.ok) throw new Error(`gagal menghapus (${r.status})`);
}

export async function cloudRead(token: string, name: string): Promise<string> {
  const r = await req(token, "/raw/" + encodeURIComponent(name));
  if (r.status === 404) throw new Error("file tidak ditemukan");
  if (!r.ok) throw new Error(`gagal membuka file (${r.status})`);
  return r.text();
}

export async function cloudSave(token: string, name: string, content: string): Promise<void> {
  const r = await req(token, "/resources/" + encodeURIComponent(name), {
    method: "PUT",
    body: content,
  });
  if (!r.ok) throw new Error(`gagal menyimpan (${r.status})`);
}

export function cloudRawUrl(token: string, name: string): string {
  return `${BASE}/raw/${encodeURIComponent(name)}?auth=${encodeURIComponent(token)}`;
}

export async function cloudUpload(token: string, file: File): Promise<void> {
  const name = encodeURIComponent(file.name);
  // create empty placeholder first (409 = already exists, fine), then write bytes
  await req(token, "/resources/" + name, { method: "POST", body: "" });
  const r = await req(token, `/resources/${name}?override=true`, {
    method: "PUT",
    body: file,
  });
  if (!r.ok) throw new Error(`upload ${file.name} gagal (${r.status})`);
}

export async function cloudDownload(token: string, name: string): Promise<void> {
  const r = await req(token, "/raw/" + encodeURIComponent(name));
  if (r.status === 404) throw new Error("file tidak ditemukan");
  if (!r.ok) throw new Error(`download gagal (${r.status})`);
  const blob = await r.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
