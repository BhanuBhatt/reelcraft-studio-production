import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  setDoc
} from "firebase/firestore";
import { auth, db, googleProvider } from "./config";
import { dataUrlToBlob, dbDelete, dbGetAll, dbPut } from "../db/storage";
import {
  deleteAssetFromSupabase,
  deleteAudioFromSupabase,
  downloadAssetBlob,
  uploadAssetToSupabase,
  uploadAudioToSupabase
} from "./supabaseStorage";

const MAX_VIDEO_HTML_LEN = 900_000;

function safeAssetDocId(name) {
  return encodeURIComponent((name || "asset.png").trim().toLowerCase()).replace(/\./g, "%2E");
}

function isNetworkFetchError(err) {
  return (
    err instanceof TypeError ||
    /failed to fetch|networkerror|load failed/i.test(err?.message || "")
  );
}

const STORAGE_OFFLINE_MSG =
  "Cloud storage (Supabase) is paused or unreachable — restore it in Supabase Dashboard.";

export function friendlyAuthError(err) {
  const code = err?.code || "";
  if (code === "auth/operation-not-allowed") {
    return "Enable this sign-in method in Firebase Console → Authentication → Sign-in method.";
  }
  if (code === "auth/popup-closed-by-user") {
    return "Sign-in popup closed.";
  }
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Wrong email or password.";
  }
  if (code === "auth/email-already-in-use") {
    return "This email already has an account — switch to Sign In.";
  }
  if (code === "auth/weak-password") {
    return "Password must be at least 6 characters.";
  }
  if (code === "auth/invalid-email") {
    return "Enter a valid email address.";
  }
  if (code === "auth/unauthorized-domain") {
    return "Add this domain under Firebase Console → Authentication → Settings → Authorized domains.";
  }
  if (code === "permission-denied" || err?.message?.includes("insufficient permissions")) {
    return "Cloud database rules blocked access — enable Firestore & deploy rules.";
  }
  return err?.message || "Authentication failed.";
}

export function onAuthChanged(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithEmail(email, password) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signUpWithEmail(name, email, password) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = (name || "").trim();
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName });
  }
  return cred;
}

export async function signOutUser() {
  return signOut(auth);
}

export async function pushVideoToCloud(uid, record) {
  if (!uid || !record?.id) return;
  const html = record.html || "";
  if (html.length > MAX_VIDEO_HTML_LEN) {
    throw new Error(`"${record.name}" is too large for cloud sync.`);
  }
  const ref = doc(db, "users", uid, "videos", String(record.id));
  await setDoc(ref, {
    id: String(record.id),
    name: record.name || "Untitled",
    html,
    updatedAt: Number(record.updatedAt || Date.now()),
    deleted: false
  });
}

export async function deleteVideoFromCloud(uid, videoId) {
  if (!uid || !videoId) return;
  const ref = doc(db, "users", uid, "videos", String(videoId));
  await deleteDoc(ref);
}

// Uploads the exact original lossless PNG/image Blob to Supabase Storage,
// storing only the URL + metadata inside Cloud Firestore (zero quality loss!).
export async function pushAssetToCloud(uid, record) {
  if (!uid || !record?.name || !record?.blob) return;
  const { storagePath, publicUrl } = await uploadAssetToSupabase(uid, record.name, record.blob);
  const ref = doc(db, "users", uid, "assets", safeAssetDocId(record.name));
  await setDoc(ref, {
    name: record.name,
    storagePath,
    url: publicUrl,
    width: record.width || 0,
    height: record.height || 0,
    createdAt: Number(record.createdAt || Date.now()),
    updatedAt: Number(record.updatedAt || record.createdAt || Date.now()),
    deleted: false
  });
}

export async function deleteAssetFromCloud(uid, assetName) {
  if (!uid || !assetName) return;
  await deleteAssetFromSupabase(uid, assetName);
  const ref = doc(db, "users", uid, "assets", safeAssetDocId(assetName));
  await deleteDoc(ref);
}

function safeAudioDocId(videoKey) {
  return encodeURIComponent((videoKey || "video").trim().toLowerCase()).replace(/\./g, "%2E");
}

export async function pushAudioToCloud(uid, record) {
  if (!uid || !record?.key || !record?.blob) return;
  const { storagePath, publicUrl } = await uploadAudioToSupabase(
    uid,
    record.key,
    record.fileName || "voice.mp3",
    record.blob
  );
  const ref = doc(db, "users", uid, "audio", safeAudioDocId(record.key));
  await setDoc(ref, {
    key: record.key,
    fileName: record.fileName || "voice.mp3",
    storagePath,
    url: publicUrl,
    offsetSec: Number(record.offsetSec || 0),
    duration: Number(record.duration || 0),
    updatedAt: Number(record.updatedAt || Date.now()),
    deleted: false
  });
}

export async function deleteAudioFromCloud(uid, videoKey, storagePath) {
  if (!uid || !videoKey) return;
  if (storagePath) {
    await deleteAudioFromSupabase(storagePath);
  }
  const ref = doc(db, "users", uid, "audio", safeAudioDocId(videoKey));
  await deleteDoc(ref);
}

async function resolveCloudAssetBlob(data) {
  if (data?.url) {
    return downloadAssetBlob(data.url, data.updatedAt || data.createdAt || Date.now());
  }
  if (data?.dataUrl) {
    return dataUrlToBlob(data.dataUrl);
  }
  return null;
}

export async function syncAllLocalToCloud(uid) {
  const localVideos = await dbGetAll("videos");
  for (const v of localVideos) {
    if (v?.id && v?.html) {
      await pushVideoToCloud(uid, v);
    }
  }
  const localAssets = await dbGetAll("assets");
  for (const a of localAssets) {
    if (a?.name && a?.blob) {
      await pushAssetToCloud(uid, a);
    }
  }
  const localAudios = await dbGetAll("audio");
  for (const au of localAudios) {
    if (au?.key && au?.blob) {
      await pushAudioToCloud(uid, au);
    }
  }
}

export async function reconcileAndSubscribe(
  uid,
  { onVideosUpdated, onAssetsUpdated, onAudiosUpdated, onSyncState, onError }
) {
  const videosCol = collection(db, "users", uid, "videos");
  const assetsCol = collection(db, "users", uid, "assets");
  const audiosCol = collection(db, "users", uid, "audio");
  let stopped = false;
  const unsubs = [];

  onSyncState?.("syncing");

  try {
    const [cloudVidSnap, cloudAssetSnap, cloudAudioSnap, localVideos, localAssets, localAudios] = await Promise.all([
      getDocs(videosCol),
      getDocs(assetsCol),
      getDocs(audiosCol),
      dbGetAll("videos"),
      dbGetAll("assets"),
      dbGetAll("audio")
    ]);

    if (stopped) return () => {};

    const cloudVidMap = new Map();
    cloudVidSnap.forEach((d) => {
      const data = d.data();
      if (data && data.id && !data.deleted) cloudVidMap.set(data.id, data);
    });

    for (const lv of localVideos) {
      if (!lv?.id) continue;
      const cv = cloudVidMap.get(lv.id);
      if (!cv || Number(lv.updatedAt || 0) > Number(cv.updatedAt || 0)) {
        try {
          await pushVideoToCloud(uid, lv);
        } catch (err) {
          onError?.(err?.message || `Could not sync video "${lv.name}"`);
        }
      }
    }

    for (const [, cv] of cloudVidMap) {
      const localMatch = localVideos.find((v) => v.id === cv.id);
      if (!localMatch || Number(cv.updatedAt || 0) > Number(localMatch.updatedAt || 0)) {
        await dbPut("videos", {
          id: cv.id,
          name: cv.name || "Untitled",
          html: cv.html || "",
          updatedAt: Number(cv.updatedAt || Date.now())
        });
      }
    }

    const cloudAssetMap = new Map();
    cloudAssetSnap.forEach((d) => {
      const data = d.data();
      if (data && data.name && (data.url || data.dataUrl) && !data.deleted) {
        cloudAssetMap.set(data.name.toLowerCase(), data);
      }
    });

    let supabaseOffline = false;
    const reportStorageError = (err, fallback) => {
      if (isNetworkFetchError(err)) {
        if (!supabaseOffline) {
          supabaseOffline = true;
          onError?.(STORAGE_OFFLINE_MSG);
        }
        return;
      }
      onError?.(err?.message || fallback);
    };

    for (const la of localAssets) {
      if (supabaseOffline) break;
      if (!la?.name || !la?.blob) continue;
      const ca = cloudAssetMap.get(la.name.toLowerCase());
      const lTime = Number(la.updatedAt || la.createdAt || 0);
      const cTime = Number(ca?.updatedAt || ca?.createdAt || 0);
      if (!ca || lTime > cTime) {
        try {
          await pushAssetToCloud(uid, la);
        } catch (err) {
          reportStorageError(err, `Could not sync cutout "${la.name}"`);
        }
      }
    }

    for (const [, ca] of cloudAssetMap) {
      if (supabaseOffline) break;
      const localMatch = localAssets.find(
        (a) => a.name.toLowerCase() === ca.name.toLowerCase()
      );
      const lTime = Number(localMatch?.updatedAt || localMatch?.createdAt || 0);
      const cTime = Number(ca.updatedAt || ca.createdAt || 0);
      if (!localMatch || cTime > lTime) {
        try {
          const blob = await resolveCloudAssetBlob(ca);
          if (blob) {
            await dbPut("assets", {
              name: ca.name,
              blob,
              width: ca.width || 0,
              height: ca.height || 0,
              createdAt: Number(ca.createdAt || Date.now()),
              updatedAt: cTime || Date.now()
            });
          }
        } catch (err) {
          reportStorageError(err, `Could not download cutout "${ca.name}"`);
        }
      }
    }

    const cloudAudioMap = new Map();
    cloudAudioSnap.forEach((d) => {
      const data = d.data();
      if (data && data.key && data.url && !data.deleted) {
        cloudAudioMap.set(data.key, data);
      }
    });

    for (const lau of localAudios) {
      if (supabaseOffline) break;
      if (!lau?.key || !lau?.blob) continue;
      const cau = cloudAudioMap.get(lau.key);
      if (!cau || Number(lau.updatedAt || 0) > Number(cau.updatedAt || 0)) {
        try {
          await pushAudioToCloud(uid, lau);
        } catch (err) {
          reportStorageError(err, `Could not sync audio "${lau.fileName}"`);
        }
      }
    }

    for (const [, cau] of cloudAudioMap) {
      if (supabaseOffline) break;
      const localMatch = localAudios.find((a) => a.key === cau.key);
      if (!localMatch || Number(cau.updatedAt || 0) > Number(localMatch.updatedAt || 0)) {
        try {
          const blob = await downloadAssetBlob(cau.url, cau.updatedAt || Date.now());
          await dbPut("audio", {
            key: cau.key,
            fileName: cau.fileName || "voice.mp3",
            storagePath: cau.storagePath || "",
            blob,
            offsetSec: Number(cau.offsetSec || 0),
            duration: Number(cau.duration || 0),
            updatedAt: Number(cau.updatedAt || Date.now())
          });
        } catch (err) {
          reportStorageError(err, `Could not download audio "${cau.fileName}"`);
        }
      }
    }

    const mergedVideos = await dbGetAll("videos");
    mergedVideos.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const mergedAssets = await dbGetAll("assets");
    mergedAssets.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const mergedAudios = await dbGetAll("audio");

    onVideosUpdated?.(mergedVideos);
    onAssetsUpdated?.(mergedAssets);
    onAudiosUpdated?.(mergedAudios);
    onSyncState?.("synced");

    // Real-time listeners for live updates across devices
    let initialVidsDone = false;
    unsubs.push(
      onSnapshot(
        videosCol,
        async (snap) => {
          if (stopped) return;
          if (!initialVidsDone) {
            initialVidsDone = true;
            return;
          }
          let changed = false;
          for (const ch of snap.docChanges()) {
            const data = ch.doc.data();
            if (ch.type === "removed" || data?.deleted) {
              const delId = data?.id || ch.doc.id;
              await dbDelete("videos", delId);
              changed = true;
            } else if (data?.id && data?.html !== undefined) {
              await dbPut("videos", {
                id: data.id,
                name: data.name || "Untitled",
                html: data.html,
                updatedAt: Number(data.updatedAt || Date.now())
              });
              changed = true;
            }
          }
          if (changed) {
            const fresh = await dbGetAll("videos");
            fresh.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
            onVideosUpdated?.(fresh);
            onSyncState?.("synced");
          }
        },
        (err) => {
          onSyncState?.("error");
          onError?.(friendlyAuthError(err));
        }
      )
    );

    let initialAssetsDone = false;
    unsubs.push(
      onSnapshot(
        assetsCol,
        async (snap) => {
          if (stopped) return;
          if (!initialAssetsDone) {
            initialAssetsDone = true;
            return;
          }
          let changed = false;
          for (const ch of snap.docChanges()) {
            const data = ch.doc.data();
            if (ch.type === "removed" || data?.deleted) {
              if (data?.name) {
                await dbDelete("assets", data.name);
                changed = true;
              }
            } else if (data?.name && (data?.url || data?.dataUrl)) {
              try {
                const blob = await resolveCloudAssetBlob(data);
                if (blob) {
                  await dbPut("assets", {
                    name: data.name,
                    blob,
                    width: data.width || 0,
                    height: data.height || 0,
                    createdAt: Number(data.createdAt || Date.now()),
                    updatedAt: Number(data.updatedAt || Date.now())
                  });
                  changed = true;
                }
              } catch (err) {
                reportStorageError(err, `Could not download cutout "${data.name}"`);
              }
            }
          }
          if (changed) {
            const fresh = await dbGetAll("assets");
            fresh.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            onAssetsUpdated?.(fresh);
            onSyncState?.("synced");
          }
        },
        (err) => {
          onSyncState?.("error");
          onError?.(friendlyAuthError(err));
        }
      )
    );

    let initialAudiosDone = false;
    unsubs.push(
      onSnapshot(
        audiosCol,
        async (snap) => {
          if (stopped) return;
          if (!initialAudiosDone) {
            initialAudiosDone = true;
            return;
          }
          let changed = false;
          for (const ch of snap.docChanges()) {
            const data = ch.doc.data();
            if (ch.type === "removed" || data?.deleted) {
              if (data?.key) {
                await dbDelete("audio", data.key);
                changed = true;
              }
            } else if (data?.key && data?.url) {
              try {
                const blob = await downloadAssetBlob(data.url, data.updatedAt || Date.now());
                await dbPut("audio", {
                  key: data.key,
                  fileName: data.fileName || "voice.mp3",
                  storagePath: data.storagePath || "",
                  blob,
                  offsetSec: Number(data.offsetSec || 0),
                  duration: Number(data.duration || 0),
                  updatedAt: Number(data.updatedAt || Date.now())
                });
                changed = true;
              } catch (err) {
                reportStorageError(err, `Could not download audio "${data.fileName || data.key}"`);
              }
            }
          }
          if (changed) {
            onAudiosUpdated?.(await dbGetAll("audio"));
            onSyncState?.("synced");
          }
        },
        (err) => {
          onSyncState?.("error");
          onError?.(friendlyAuthError(err));
        }
      )
    );
  } catch (err) {
    onSyncState?.("error");
    onError?.(friendlyAuthError(err));
  }

  return () => {
    stopped = true;
    unsubs.forEach((u) => {
      try {
        u();
      } catch {
        // Ignore
      }
    });
  };
}
