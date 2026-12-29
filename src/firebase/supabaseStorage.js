const SUPABASE_URL = "https://gcwctdnawrbsmzmmbjgk.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Ju74Z7vJw2Ir4TaYfuF2ag_ivZWP-wC";
const SUPABASE_BUCKET = "assets";

function sanitizeFileName(name) {
  return (name || "cutout.png").trim().replace(/[^a-zA-Z0-9_.-]+/g, "_");
}

function buildStoragePath(uid, name) {
  const safeUid = (uid || "shared").replace(/[^a-zA-Z0-9_-]+/g, "_");
  return `${safeUid}/${sanitizeFileName(name)}`;
}

function encodeStoragePath(path) {
  return path.split("/").map(encodeURIComponent).join("/");
}

export function getPublicAssetUrl(storagePath) {
  return `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_BUCKET}/${encodeStoragePath(storagePath)}`;
}

export async function uploadAssetToSupabase(uid, name, blob) {
  const storagePath = buildStoragePath(uid, name);
  const endpoint = `${SUPABASE_URL}/storage/v1/object/${SUPABASE_BUCKET}/${encodeStoragePath(storagePath)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": blob.type || "image/png",
      "x-upsert": "true"
    },
    body: blob
  });

  if (!res.ok) {
    let detail = "";
    try {
      const errJson = await res.json();
      detail = errJson?.message || errJson?.error || "";
    } catch {
      detail = await res.text().catch(() => "");
    }
    throw new Error(detail ? `Supabase upload failed: ${detail}` : `Supabase upload failed (${res.status}). Create public bucket "assets" + policies.`);
  }

  return {
    storagePath,
    publicUrl: getPublicAssetUrl(storagePath)
  };
}

export async function deleteAssetFromSupabase(uid, name, storagePathOverride) {
  const storagePath = storagePathOverride || buildStoragePath(uid, name);
  const endpoint = `${SUPABASE_URL}/storage/v1/object/${SUPABASE_BUCKET}/${encodeStoragePath(storagePath)}`;

  const res = await fetch(endpoint, {
    method: "DELETE",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY
    }
  });

  if (!res.ok && res.status !== 404) {
    // Non-fatal cleanup error
    console.warn("Supabase delete returned", res.status);
  }
}

export async function downloadAssetBlob(publicUrl, versionTag) {
  const sep = publicUrl.includes("?") ? "&" : "?";
  const url = versionTag ? `${publicUrl}${sep}v=${encodeURIComponent(versionTag)}` : publicUrl;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Could not download cutout (${res.status})`);
  }
  return res.blob();
}

export async function uploadAudioToSupabase(uid, videoKey, fileName, blob) {
  const safeUid = (uid || "shared").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const safeKey = (videoKey || "video").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const extMatch = (fileName || "").match(/\.[a-z0-9]{2,5}$/i);
  const ext = extMatch ? extMatch[0].toLowerCase() : ".mp3";
  const storagePath = `${safeUid}/__audio/${safeKey}${ext}`;
  const endpoint = `${SUPABASE_URL}/storage/v1/object/${SUPABASE_BUCKET}/${encodeStoragePath(storagePath)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": blob.type || "audio/mpeg",
      "x-upsert": "true"
    },
    body: blob
  });

  if (!res.ok) {
    let detail = "";
    try {
      const errJson = await res.json();
      detail = errJson?.message || errJson?.error || "";
    } catch {
      detail = await res.text().catch(() => "");
    }
    throw new Error(detail ? `Audio upload failed: ${detail}` : `Audio upload failed (${res.status})`);
  }

  return {
    storagePath,
    publicUrl: getPublicAssetUrl(storagePath)
  };
}

export async function deleteAudioFromSupabase(storagePath) {
  if (!storagePath) return;
  const endpoint = `${SUPABASE_URL}/storage/v1/object/${SUPABASE_BUCKET}/${encodeStoragePath(storagePath)}`;
  const res = await fetch(endpoint, {
    method: "DELETE",
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY }
  });
  if (!res.ok && res.status !== 404) {
    console.warn("Supabase audio delete returned", res.status);
  }
}
