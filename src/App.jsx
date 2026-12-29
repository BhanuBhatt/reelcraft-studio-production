import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Header from "./components/Header";
import HomePage from "./components/HomePage";

const Sidebar = lazy(() => import("./components/Sidebar"));
const StagePlayer = lazy(() => import("./components/StagePlayer"));
const CodeEditor = lazy(() => import("./components/CodeEditor"));
const AssetsPage = lazy(() => import("./components/AssetsPage"));
const TemplatesPage = lazy(() => import("./components/TemplatesPage"));
const AboutPage = lazy(() => import("./components/AboutPage"));
const ExportModal = lazy(() => import("./components/ExportModal"));
const NewVideoModal = lazy(() => import("./components/NewVideoModal"));
const AccountModal = lazy(() => import("./components/AccountModal"));
import {
  deleteAssetFromCloud,
  deleteAudioFromCloud,
  deleteVideoFromCloud,
  friendlyAuthError,
  onAuthChanged,
  pushAssetToCloud,
  pushAudioToCloud,
  pushVideoToCloud,
  reconcileAndSubscribe,
  syncAllLocalToCloud
} from "./firebase/sync";
import {
  blobToDataUrl,
  dataUrlToBlob,
  dbClear,
  dbDelete,
  dbGetAll,
  dbPut
} from "./db/storage";
import {
  buildNewVideoPlaceholderHtml,
  prepareHtmlForSrcdoc,
  wrapSceneConfigIfNeeded
} from "./utils/sceneWrapper";

const ROUTE_TO_TAB = {
  "/": "home",
  "/home": "home",
  "/studio": "studio",
  "/cutouts": "assets",
  "/assets": "assets",
  "/templates": "templates",
  "/prompts": "templates",
  "/backup": "about",
  "/about": "about"
};

const TAB_TO_ROUTE = {
  home: "/",
  studio: "/studio",
  assets: "/cutouts",
  templates: "/templates",
  about: "/about"
};

function getTabFromPath(pathname) {
  const clean = (pathname || "/").replace(/\/+$/, "") || "/";
  return ROUTE_TO_TAB[clean] || "home";
}

export default function App() {
  const playerRef = useRef(null);
  const blobUrlsRef = useRef([]);
  const toastTimerRef = useRef(null);
  const countdownTimerRef = useRef(null);

  const [activeTab, setActiveTab] = useState(() =>
    typeof window !== "undefined" ? getTabFromPath(window.location.pathname) : "home"
  );
  const [visitedTabs, setVisitedTabs] = useState(() => {
    const initial = typeof window !== "undefined" ? getTabFromPath(window.location.pathname) : "home";
    return { [initial]: true };
  });
  useEffect(() => {
    setVisitedTabs((prev) => (prev[activeTab] ? prev : { ...prev, [activeTab]: true }));
  }, [activeTab]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === "undefined" || window.innerWidth <= 760) return true;
    const saved = localStorage.getItem("studio_sidebar_collapsed");
    if (saved === "1") return true;
    return getTabFromPath(window.location.pathname) !== "studio";
  });

  const [builtinVideos, setBuiltinVideos] = useState([]);
  const [builtinAssets, setBuiltinAssets] = useState([]);
  const [customVideos, setCustomVideos] = useState([]);
  const [customAssets, setCustomAssets] = useState([]);
  const [customAudios, setCustomAudios] = useState([]);
  const audioCaptureNodeRef = useRef(null);

  const [activeKey, setActiveKey] = useState("");
  const [source, setSource] = useState({ type: "url", value: "/videos/Welcome.html" });

  const [editorOpen, setEditorOpen] = useState(false);
  const editorOpenRef = useRef(false);
  editorOpenRef.current = editorOpen;
  const [editingVideoId, setEditingVideoId] = useState(null);
  const [isDraftingNew, setIsDraftingNew] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftCode, setDraftCode] = useState("");
  const [aiRequest, setAiRequest] = useState(null);

  const [cleanMode, setCleanMode] = useState(false);
  const cleanModeRef = useRef(false);
  cleanModeRef.current = cleanMode;
  const cleanHistoryPushedRef = useRef(false);
  const [newVideoModalOpen, setNewVideoModalOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [syncState, setSyncState] = useState("idle"); // "idle" | "syncing" | "synced" | "error"
  const userRef = useRef(null);
  userRef.current = user;
  const syncUnsubRef = useRef(null);
  const [scrollToBackupSeq, setScrollToBackupSeq] = useState(0);
  const [exportOpen, setExportOpen] = useState(false);
  const [countdownVal, setCountdownVal] = useState(null); // null or 5..1
  const [toastMsg, setToastMsg] = useState("");
  const [toastVisible, setToastVisible] = useState(false);

  const [apiKey, setApiKey] = useState(() => localStorage.getItem("rc_gemini_key") || "");
  const [aiModel, setAiModel] = useState(
    () => localStorage.getItem("rc_gemini_model") || "gemini-2.5-flash"
  );

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setToastVisible(true);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastVisible(false), 2400);
  }, []);

  const handleSaveApiKey = useCallback((nextKey) => {
    const clean = (nextKey || "").replace(/[\r\n\t\s]+/g, "");
    if (clean && /[^\x21-\x7E]/.test(clean)) {
      showToast("Invalid API Key — paste a valid AIza... key");
      return;
    }
    setApiKey(clean);
    if (clean) localStorage.setItem("rc_gemini_key", clean);
    else localStorage.removeItem("rc_gemini_key");
  }, [showToast]);

  const handleChangeAiModel = useCallback((nextModel) => {
    setAiModel(nextModel);
    localStorage.setItem("rc_gemini_model", nextModel);
  }, []);

  const availableAssets = useMemo(() => {
    const names = new Set([
      ...builtinAssets,
      ...customAssets.map((a) => a.name)
    ]);
    return Array.from(names);
  }, [builtinAssets, customAssets]);

  const applyHtmlToStage = useCallback(
    (rawHtml, assetsOverride = customAssets) => {
      const prepared = prepareHtmlForSrcdoc(
        rawHtml,
        assetsOverride,
        blobUrlsRef.current
      );
      blobUrlsRef.current = prepared.blobUrls;
      setSource({ type: "html", value: prepared.html });
    },
    [customAssets]
  );

  const loadVideoKey = useCallback(
    async (
      key,
      {
        videosList = customVideos,
        builtInList = builtinVideos,
        assetsList = customAssets
      } = {}
    ) => {
      let targetKey = key;

      if (targetKey.startsWith("custom:")) {
        const id = targetKey.slice("custom:".length);
        const vid = videosList.find((v) => v.id === id);
        if (vid) {
          setIsDraftingNew(false);
          setActiveKey(targetKey);
          localStorage.setItem("studio_active_item", targetKey);
          const wrapped = wrapSceneConfigIfNeeded(vid.html, vid.name);
          applyHtmlToStage(wrapped, assetsList);
          return;
        }
        targetKey = builtInList[0] ? `builtin:${builtInList[0]}` : "builtin:Welcome.html";
      }

      let file = targetKey.replace(/^builtin:/, "");
      if (builtInList.length > 0 && !builtInList.includes(file)) {
        file = builtInList[0];
        targetKey = `builtin:${file}`;
      } else if (!file) {
        file = "Welcome.html";
        targetKey = `builtin:${file}`;
      }

      setIsDraftingNew(false);
      setActiveKey(targetKey);
      localStorage.setItem("studio_active_item", targetKey);

      if (assetsList.length > 0) {
        try {
          const res = await fetch(`/videos/${file}?v=${Date.now()}`, { cache: "no-store" });
          const html = await res.text();
          applyHtmlToStage(html, assetsList);
          return;
        } catch {
          // Fall through to URL load
        }
      }
      setSource({ type: "url", value: `/videos/${file}` });
    },
    [customVideos, builtinVideos, customAssets, applyHtmlToStage]
  );

  const fetchBuiltinsAndInit = useCallback(async () => {
    let videos = [];
    let assets = [];
    const isLocalHost =
      typeof window !== "undefined" &&
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
    if (isLocalHost) {
      try {
        const res = await fetch("/__list_builtin", { cache: "no-store" });
        if (res.ok) {
          const d = await res.json();
          videos = Array.isArray(d.videos) ? d.videos : [];
          assets = Array.isArray(d.assets) ? d.assets : [];
        }
      } catch {
        // Not local dev server
      }
    }

    if (videos.length === 0) {
      try {
        const res = await fetch(`/studio-manifest.json?v=${Date.now()}`, { cache: "no-store" });
        if (res.ok) {
          const m = await res.json();
          videos = Array.isArray(m.videos) ? m.videos : [];
          assets = Array.isArray(m.assets) ? m.assets : [];
        }
      } catch {
        // Fallback default
      }
    }

    if (videos.length === 0) videos = ["Welcome.html", "wasp-journal.html", "template-paste-here.html"];
    if (assets.length === 0) assets = ["wasp.png", "magnifier.png"];

    let savedVideos = [];
    let savedAssets = [];
    let savedAudios = [];
    try {
      savedVideos = await dbGetAll("videos");
      savedVideos.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      savedAssets = await dbGetAll("assets");
      savedAssets.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      savedAudios = await dbGetAll("audio");
    } catch {
      // IndexedDB unavailable
    }

    setBuiltinVideos(videos);
    setBuiltinAssets(assets);
    setCustomVideos(savedVideos);
    setCustomAssets(savedAssets);
    setCustomAudios(savedAudios);

    const savedActive = localStorage.getItem("studio_active_item") || "";
    const initialKey = savedActive || `builtin:${videos[0]}`;
    await loadVideoKey(initialKey, {
      videosList: savedVideos,
      builtInList: videos,
      assetsList: savedAssets
    });
  }, [loadVideoKey]);

  useEffect(() => {
    fetchBuiltinsAndInit();
    const unsubAuth = onAuthChanged(async (nextUser) => {
      if (syncUnsubRef.current) {
        syncUnsubRef.current();
        syncUnsubRef.current = null;
      }
      setUser(nextUser);
      if (!nextUser) {
        setSyncState("idle");
        return;
      }
      const unsub = await reconcileAndSubscribe(nextUser.uid, {
        onVideosUpdated: (vids) => setCustomVideos(vids),
        onAssetsUpdated: (assets) => setCustomAssets(assets),
        onAudiosUpdated: (audios) => setCustomAudios(audios),
        onSyncState: (st) => setSyncState(st),
        onError: (msg) => showToast(msg)
      });
      syncUnsubRef.current = unsub;
    });
    return () => {
      unsubAuth();
      if (syncUnsubRef.current) syncUnsubRef.current();
      blobUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      clearInterval(countdownTimerRef.current);
      clearTimeout(toastTimerRef.current);
    };
    // Run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleManualSync() {
    const uid = userRef.current?.uid;
    if (!uid) return;
    setSyncState("syncing");
    try {
      await syncAllLocalToCloud(uid);
      setSyncState("synced");
      showToast("All videos & cutouts synced!");
    } catch (err) {
      setSyncState("error");
      showToast(friendlyAuthError(err));
    }
  }

  const updateCleanMode = useCallback((nextVal) => {
    const target = typeof nextVal === "boolean" ? nextVal : !cleanModeRef.current;
    if (target === cleanModeRef.current) return;
    cleanModeRef.current = target;
    setCleanMode(target);
    if (typeof window === "undefined") return;
    if (target) {
      if (!window.history.state?.cleanMode) {
        window.history.pushState({ tab: "studio", cleanMode: true }, "", TAB_TO_ROUTE.studio);
        cleanHistoryPushedRef.current = true;
      }
    } else if (cleanHistoryPushedRef.current && window.history.state?.cleanMode) {
      cleanHistoryPushedRef.current = false;
      window.history.back();
    } else if (window.history.state?.cleanMode) {
      cleanHistoryPushedRef.current = false;
      window.history.replaceState({ tab: getTabFromPath(window.location.pathname) }, "", window.location.pathname);
    }
  }, []);

  const navigateTab = useCallback((nextTab, { replace = false, keepSidebar = false } = {}) => {
    if (nextTab !== "studio") {
      cleanModeRef.current = false;
      setCleanMode(false);
      cleanHistoryPushedRef.current = false;
    }
    setActiveTab(nextTab);
    if (
      nextTab === "studio" &&
      !keepSidebar &&
      !editorOpenRef.current &&
      typeof window !== "undefined" &&
      window.innerWidth > 760
    ) {
      setSidebarCollapsed(false);
    }
    const targetPath = TAB_TO_ROUTE[nextTab] || "/";
    if (window.location.pathname !== targetPath) {
      const fn = replace || (nextTab !== "studio" && window.history.state?.cleanMode) ? "replaceState" : "pushState";
      window.history[fn]({ tab: nextTab }, "", targetPath);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
        setCountdownVal(null);
      }
      cleanHistoryPushedRef.current = false;
      cleanModeRef.current = false;
      setCleanMode(false);
      setActiveTab(getTabFromPath(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    if (window.location.pathname === "/assets") {
      window.history.replaceState({ tab: "assets" }, "", "/cutouts");
    } else if (window.location.pathname === "/prompts") {
      window.history.replaceState({ tab: "templates" }, "", "/templates");
    } else if (window.location.pathname === "/backup") {
      setScrollToBackupSeq(Date.now());
      window.history.replaceState({ tab: "about" }, "", "/about");
    }
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (activeTab === "studio") {
      requestAnimationFrame(() => playerRef.current?.resize());
      const t = setTimeout(() => playerRef.current?.resize(), 60);
      return () => clearTimeout(t);
    }
  }, [activeTab, sidebarCollapsed, editorOpen, cleanMode]);

  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName || "";
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.key.toLowerCase() === "b" && !cleanMode) {
        setSidebarCollapsed((prev) => {
          const next = !prev;
          localStorage.setItem("studio_sidebar_collapsed", next ? "1" : "0");
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cleanMode]);

  function handleToggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("studio_sidebar_collapsed", next ? "1" : "0");
      return next;
    });
  }

  function handleSelectVideoFromSidebar(key) {
    setEditorOpen(false);
    setIsDraftingNew(false);
    setEditingVideoId(null);
    loadVideoKey(key);
    if (window.innerWidth <= 760) {
      setSidebarCollapsed(true);
    }
  }

  async function handleEditVideo(key) {
    navigateTab("studio", { keepSidebar: true });
    setSidebarCollapsed(true);

    if (key && key.startsWith("custom:")) {
      const id = key.slice("custom:".length);
      const vid = customVideos.find((v) => v.id === id);
      if (!vid) return;
      if (activeKey !== key || isDraftingNew) {
        await loadVideoKey(key);
      }
      setIsDraftingNew(false);
      setEditingVideoId(vid.id);
      setDraftTitle(vid.name);
      setDraftCode(vid.html);
      setEditorOpen(true);
      return;
    }

    const targetKey = key || activeKey || `builtin:${builtinVideos[0] || "Welcome.html"}`;
    const file = targetKey.replace(/^builtin:/, "");
    try {
      const res = await fetch(`/videos/${file}?v=${Date.now()}`, { cache: "no-store" });
      const txt = await res.text();
      setIsDraftingNew(false);
      setEditingVideoId(null);
      setDraftTitle(`${file.replace(/\.html$/i, "")}-copy`);
      setDraftCode(txt);
      setEditorOpen(true);
    } catch {
      showToast("Failed to load template code");
    }
  }

  function handleNewVideo() {
    setNewVideoModalOpen(true);
  }

  function handleOpenManualEditor(chosenName) {
    setNewVideoModalOpen(false);
    navigateTab("studio", { keepSidebar: true });
    setSidebarCollapsed(true);
    const defaultTitle = (chosenName || "").trim() || `short-${customVideos.length + 1}`;
    setIsDraftingNew(true);
    setEditingVideoId(null);
    setDraftTitle(defaultTitle);
    setDraftCode("");
    setEditorOpen(true);
    setAiRequest(null);
    applyHtmlToStage(buildNewVideoPlaceholderHtml(defaultTitle));
  }

  async function handleApplyPastedCode({ name, code, autoSave }) {
    setNewVideoModalOpen(false);
    navigateTab("studio", { keepSidebar: true });
    if (autoSave) {
      const id = `vid_${Date.now()}`;
      const record = { id, name, html: code, updatedAt: Date.now() };
      await dbPut("videos", record);
      if (userRef.current?.uid) {
        setSyncState("syncing");
        pushVideoToCloud(userRef.current.uid, record)
          .then(() => setSyncState("synced"))
          .catch((err) => {
            setSyncState("error");
            showToast(friendlyAuthError(err));
          });
      }
      const nextVideos = await dbGetAll("videos");
      nextVideos.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      setCustomVideos(nextVideos);
      setIsDraftingNew(false);
      setEditingVideoId(id);
      setEditorOpen(false);
      await loadVideoKey(`custom:${id}`, { videosList: nextVideos });
      showToast(`Saved & playing "${name}"`);
      return;
    }
    setSidebarCollapsed(true);
    setIsDraftingNew(true);
    setEditingVideoId(null);
    setDraftTitle(name);
    setDraftCode(code);
    setEditorOpen(true);
    const wrapped = wrapSceneConfigIfNeeded(code, name);
    applyHtmlToStage(wrapped);
  }

  function handleOpenTemplateInStudio({ title, code }) {
    navigateTab("studio", { keepSidebar: true });
    setSidebarCollapsed(true);
    setIsDraftingNew(true);
    setEditingVideoId(null);
    setDraftTitle(title || `short-${customVideos.length + 1}`);
    setDraftCode(code);
    setEditorOpen(true);
    setAiRequest(null);
    const wrapped = wrapSceneConfigIfNeeded(code, title || "Template Preview");
    applyHtmlToStage(wrapped);
  }
  function handleQuickCreateAi(topic) {
    navigateTab("studio", { keepSidebar: true });
    setSidebarCollapsed(true);
    const cleanSlug = (topic || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 26);
    const defaultTitle = cleanSlug || `short-${customVideos.length + 1}`;
    setIsDraftingNew(true);
    setEditingVideoId(null);
    setDraftTitle(defaultTitle);
    setDraftCode("");
    setEditorOpen(true);
    setAiRequest({ seq: Date.now(), topic: (topic || "").trim(), autoRun: Boolean((topic || "").trim()) });
    applyHtmlToStage(buildNewVideoPlaceholderHtml(defaultTitle));
  }

  function handlePreviewDraft(overrideCode) {
    const raw = (overrideCode !== undefined ? overrideCode : draftCode).trim();
    if (!raw) {
      showToast("Paste HTML or SCENE_CONFIG code first");
      return;
    }
    const wrapped = wrapSceneConfigIfNeeded(raw, draftTitle.trim() || "Preview");
    applyHtmlToStage(wrapped);
    showToast("Preview updated");
  }

  async function handleSaveDraft() {
    const raw = draftCode.trim();
    if (!raw) {
      showToast("Paste HTML or SCENE_CONFIG code first");
      return;
    }
    const name = draftTitle.trim() || `short-${customVideos.length + 1}`;
    const id = editingVideoId || `vid_${Date.now()}`;
    const record = { id, name, html: raw, updatedAt: Date.now() };

    await dbPut("videos", record);
    if (userRef.current?.uid) {
      setSyncState("syncing");
      pushVideoToCloud(userRef.current.uid, record)
        .then(() => setSyncState("synced"))
        .catch((err) => {
          setSyncState("error");
          showToast(friendlyAuthError(err));
        });
    }
    const nextVideos = await dbGetAll("videos");
    nextVideos.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    setCustomVideos(nextVideos);

    setIsDraftingNew(false);
    setEditingVideoId(id);
    setEditorOpen(false);
    await loadVideoKey(`custom:${id}`, { videosList: nextVideos });
    showToast(`Saved "${name}"`);
  }

  async function handleDeleteEditingVideo() {
    if (!editingVideoId) return;
    await dbDelete("videos", editingVideoId);
    if (userRef.current?.uid) {
      deleteVideoFromCloud(userRef.current.uid, editingVideoId).catch((err) =>
        showToast(friendlyAuthError(err))
      );
    }
    const nextVideos = await dbGetAll("videos");
    nextVideos.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    setCustomVideos(nextVideos);
    setEditorOpen(false);
    setEditingVideoId(null);

    const fallbackKey =
      nextVideos.length > 0
        ? `custom:${nextVideos[0].id}`
        : `builtin:${builtinVideos[0] || "Welcome.html"}`;
    await loadVideoKey(fallbackKey, { videosList: nextVideos });
    showToast("Video deleted");
  }

  async function handleDeleteVideoByKey(key, title) {
    if (!key || !key.startsWith("custom:")) return;
    if (!window.confirm(`Delete "${title || "this video"}"?`)) return;
    const vidId = key.slice("custom:".length);

    await dbDelete("videos", vidId);
    const linkedAudio = customAudios.find((a) => a.key === key);
    if (linkedAudio) {
      await dbDelete("audio", key);
      setCustomAudios(await dbGetAll("audio"));
      if (userRef.current?.uid) {
        deleteAudioFromCloud(userRef.current.uid, key, linkedAudio.storagePath || "").catch(() => {});
      }
    }
    if (userRef.current?.uid) {
      deleteVideoFromCloud(userRef.current.uid, vidId).catch((err) =>
        showToast(friendlyAuthError(err))
      );
    }

    const nextVideos = await dbGetAll("videos");
    nextVideos.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    setCustomVideos(nextVideos);

    if (editingVideoId === vidId) {
      setEditorOpen(false);
      setEditingVideoId(null);
    }
    if (activeKey === key) {
      const fallbackKey =
        nextVideos.length > 0
          ? `custom:${nextVideos[0].id}`
          : `builtin:${builtinVideos[0] || "Welcome.html"}`;
      await loadVideoKey(fallbackKey, { videosList: nextVideos });
    }
    showToast("Video deleted");
  }

  async function handleDownloadHtml() {
    const raw = draftCode.trim();
    if (!raw) {
      showToast("Nothing to download yet");
      return;
    }
    const name = (draftTitle.trim() || "reelcraft-short").replace(/[^a-zA-Z0-9_-]+/g, "-");
    const wrapped = wrapSceneConfigIfNeeded(raw, name);
    const blob = new Blob([wrapped], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Downloaded ${name}.html`);
  }

  function handleCloseEditor() {
    setEditorOpen(false);
    if (isDraftingNew) {
      setIsDraftingNew(false);
      loadVideoKey(activeKey || `builtin:${builtinVideos[0] || "Welcome.html"}`);
    }
  }

  async function handleSaveAsset(record) {
    const stamped = { ...record, updatedAt: Date.now() };
    await dbPut("assets", stamped);
    if (userRef.current?.uid) {
      setSyncState("syncing");
      pushAssetToCloud(userRef.current.uid, stamped)
        .then(() => setSyncState("synced"))
        .catch((err) => {
          setSyncState("error");
          showToast(friendlyAuthError(err));
        });
    }
    const nextAssets = await dbGetAll("assets");
    nextAssets.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    setCustomAssets(nextAssets);
  }

  async function handleDeleteAsset(name) {
    await dbDelete("assets", name);
    if (userRef.current?.uid) {
      deleteAssetFromCloud(userRef.current.uid, name).catch((err) =>
        showToast(friendlyAuthError(err))
      );
    }
    const nextAssets = await dbGetAll("assets");
    nextAssets.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    setCustomAssets(nextAssets);
    showToast(`Deleted ${name}`);
  }

  function readAudioDuration(file) {
    return new Promise((resolve) => {
      const tmpUrl = URL.createObjectURL(file);
      const a = new Audio();
      a.preload = "metadata";
      a.onloadedmetadata = () => {
        const dur = Number.isFinite(a.duration) ? a.duration : 0;
        URL.revokeObjectURL(tmpUrl);
        resolve(dur);
      };
      a.onerror = () => {
        URL.revokeObjectURL(tmpUrl);
        resolve(0);
      };
      a.src = tmpUrl;
    });
  }

  async function handleUploadAudio(file) {
    const key = activeKey || `builtin:${builtinVideos[0] || "Welcome.html"}`;
    const duration = await readAudioDuration(file);
    const existing = customAudios.find((a) => a.key === key);
    const record = {
      key,
      fileName: file.name || "voice.mp3",
      storagePath: existing?.storagePath || "",
      blob: file,
      offsetSec: existing?.offsetSec || 0,
      duration,
      updatedAt: Date.now()
    };
    await dbPut("audio", record);
    setCustomAudios(await dbGetAll("audio"));
    showToast(`Added audio: ${record.fileName}${duration ? ` (${duration.toFixed(1)}s)` : ""}`);
    if (userRef.current?.uid) {
      setSyncState("syncing");
      pushAudioToCloud(userRef.current.uid, record)
        .then(() => setSyncState("synced"))
        .catch((err) => {
          setSyncState("error");
          showToast(friendlyAuthError(err));
        });
    }
  }

  async function handleUpdateAudioOffset(nextOffset) {
    const key = activeKey || `builtin:${builtinVideos[0] || "Welcome.html"}`;
    const existing = customAudios.find((a) => a.key === key);
    if (!existing) return;
    const record = { ...existing, offsetSec: nextOffset, updatedAt: Date.now() };
    await dbPut("audio", record);
    setCustomAudios(await dbGetAll("audio"));
    if (userRef.current?.uid) {
      pushAudioToCloud(userRef.current.uid, record).catch(() => {});
    }
  }

  async function handleRemoveAudio() {
    const key = activeKey || `builtin:${builtinVideos[0] || "Welcome.html"}`;
    const existing = customAudios.find((a) => a.key === key);
    await dbDelete("audio", key);
    setCustomAudios(await dbGetAll("audio"));
    showToast("Audio removed");
    if (userRef.current?.uid) {
      deleteAudioFromCloud(userRef.current.uid, key, existing?.storagePath || "").catch(() => {});
    }
  }

  async function handleExportBackup() {
    const exportedAssets = [];
    for (const a of customAssets) {
      exportedAssets.push({
        name: a.name,
        width: a.width,
        height: a.height,
        createdAt: a.createdAt,
        dataUrl: await blobToDataUrl(a.blob)
      });
    }
    const payload = {
      app: "ReelCraft Studio",
      version: 1,
      exportedAt: new Date().toISOString(),
      videos: customVideos,
      assets: exportedAssets
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reelcraft-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Backup downloaded!");
  }

  async function handleImportBackup(file) {
    try {
      const data = JSON.parse(await file.text());
      let vCount = 0;
      let aCount = 0;
      if (Array.isArray(data.videos)) {
        for (const v of data.videos) {
          if (v && v.id && v.html) {
            await dbPut("videos", v);
            vCount++;
          }
        }
      }
      if (Array.isArray(data.assets)) {
        for (const a of data.assets) {
          if (a && a.name && a.dataUrl) {
            await dbPut("assets", {
              name: a.name,
              blob: dataUrlToBlob(a.dataUrl),
              width: a.width || 0,
              height: a.height || 0,
              createdAt: a.createdAt || Date.now()
            });
            aCount++;
          }
        }
      }
      const nextVideos = await dbGetAll("videos");
      nextVideos.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const nextAssets = await dbGetAll("assets");
      nextAssets.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setCustomVideos(nextVideos);
      setCustomAssets(nextAssets);
      showToast(`Imported ${vCount} videos & ${aCount} PNGs`);
    } catch {
      showToast("Invalid backup JSON file");
    }
  }

  async function handleClearLocal() {
    if (!window.confirm("Delete all browser-saved custom videos and PNG cutouts?")) return;
    await dbClear("videos");
    await dbClear("assets");
    setCustomVideos([]);
    setCustomAssets([]);
    localStorage.removeItem("studio_active_item");
    await loadVideoKey(`builtin:${builtinVideos[0] || "Welcome.html"}`, {
      videosList: [],
      assetsList: []
    });
    showToast("Local workspace cleared");
  }

  function handleOpenExport() {
    if (isDraftingNew) {
      showToast("Save your new video first before exporting");
      return;
    }
    setExportOpen(true);
  }

  function cancelCountdownRecord(exitClean = true) {
    clearInterval(countdownTimerRef.current);
    countdownTimerRef.current = null;
    setCountdownVal(null);
    if (exitClean) updateCleanMode(false);
  }

  function handleStartCountdownRecord() {
    setExportOpen(false);
    clearInterval(countdownTimerRef.current);
    navigateTab("studio");
    updateCleanMode(true);
    setCountdownVal(5);
    playerRef.current?.holdAtZero();

    let count = 5;
    countdownTimerRef.current = setInterval(() => {
      count -= 1;
      if (count <= 0) {
        clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
        setCountdownVal(null);
        playerRef.current?.playFromZero();
      } else {
        setCountdownVal(count);
      }
    }, 1000);
  }

  async function handleStartBrowserRecord(shouldCaptureAudio = false) {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      showToast("Use Screen Record Mode on this browser");
      return;
    }
    setExportOpen(false);
    navigateTab("studio");
    setSidebarCollapsed(true);

    let stream = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 3840 },
          height: { ideal: 2160 },
          frameRate: { ideal: 60 }
        },
        audio: false,
        preferCurrentTab: true
      });
    } catch {
      showToast("Export cancelled");
      return;
    }

    // Enter fullscreen & clean mode BEFORE locking CropTarget so Chrome captures at max pixel density
    playerRef.current?.holdAtZero();
    updateCleanMode(true);
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fallback gracefully to 100vh clean mode if fullscreen was blocked
    }
    await new Promise((r) => setTimeout(r, 340));
    playerRef.current?.resize();

    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack && window.CropTarget && typeof videoTrack.cropTo === "function") {
      const stageEl = playerRef.current?.getStageElement();
      if (stageEl) {
        try {
          const target = await window.CropTarget.fromElement(stageEl);
          await videoTrack.cropTo(target);
          await new Promise((r) => setTimeout(r, 160));
        } catch {
          // Fallback to full tab if region crop isn't allowed
        }
      }
    }

    let recordStream = stream;
    if (shouldCaptureAudio) {
      const audioEl = playerRef.current?.getAudioElement();
      if (audioEl && typeof AudioContext !== "undefined") {
        try {
          let node = audioCaptureNodeRef.current;
          if (!node || node.el !== audioEl) {
            const ctx = new AudioContext();
            const src = ctx.createMediaElementSource(audioEl);
            const dest = ctx.createMediaStreamDestination();
            src.connect(ctx.destination);
            src.connect(dest);
            node = { el: audioEl, ctx, dest };
            audioCaptureNodeRef.current = node;
          }
          if (node.ctx.state === "suspended") await node.ctx.resume();
          const aTrack = node.dest.stream.getAudioTracks()[0];
          if (aTrack) {
            recordStream = new MediaStream([...stream.getVideoTracks(), aTrack]);
          }
        } catch {
          // Fallback to video-only capture
        }
      }
    }

    const mimeCandidates = [
      "video/mp4;codecs=avc1.640032",
      "video/mp4;codecs=avc1.4D4032",
      "video/mp4;codecs=avc1",
      "video/webm;codecs=vp9",
      "video/mp4",
      "video/webm"
    ];
    const mimeType =
      typeof MediaRecorder !== "undefined"
        ? mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || ""
        : "";

    const chunks = [];
    const recorder = mimeType
      ? new MediaRecorder(recordStream, { mimeType, videoBitsPerSecond: 35000000 })
      : new MediaRecorder(recordStream, { videoBitsPerSecond: 35000000 });

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const cleanupUi = () => {
      stream.getTracks().forEach((t) => t.stop());
      updateCleanMode(false);
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    };

    let pollId = null;
    const stopAll = () => {
      clearInterval(pollId);
      if (recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          cleanupUi();
        }
      } else {
        cleanupUi();
      }
    };

    recorder.onstop = () => {
      clearInterval(pollId);
      cleanupUi();
      if (!chunks.length) return;
      const usedMime = recorder.mimeType || mimeType || "video/webm";
      const ext = usedMime.includes("mp4") ? "mp4" : "webm";
      const fileLabel = (activeKey.split(":").pop() || "reelcraft-video").replace(/\.html$/i, "");
      const blob = new Blob(chunks, { type: usedMime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${fileLabel}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(`Exported ${fileLabel}.${ext}`);
    };

    if (videoTrack) {
      videoTrack.addEventListener("ended", stopAll, { once: true });
    }

    recorder.start();
    await new Promise((r) => setTimeout(r, 120));
    playerRef.current?.playFromZero();

    pollId = setInterval(() => {
      const prog = playerRef.current?.getTimelineProgress();
      if (prog && prog.duration > 0.2 && prog.current >= prog.duration - 0.04) {
        setTimeout(stopAll, 280);
        clearInterval(pollId);
      }
    }, 120);
  }

  const isCleanActive = cleanMode && activeTab === "studio";

  const shellClasses = [
    "studio-shell",
    isCleanActive ? "clean-mode" : "",
    editorOpen && activeTab === "studio" ? "editor-open" : "",
    !sidebarCollapsed ? "sidebar-open" : "",
    countdownVal !== null ? "recording-countdown" : ""
  ]
    .filter(Boolean)
    .join(" ");

  const activeVideoLabel = useMemo(() => {
    if (isDraftingNew) return draftTitle || "Draft";
    if (activeKey.startsWith("custom:")) {
      const id = activeKey.slice("custom:".length);
      return customVideos.find((v) => v.id === id)?.name || "Custom Reel";
    }
    return (activeKey.replace(/^builtin:/, "") || "Welcome.html").replace(/\.html$/i, "");
  }, [activeKey, customVideos, isDraftingNew, draftTitle]);

  const activeAudio = useMemo(() => {
    const key = activeKey || `builtin:${builtinVideos[0] || "Welcome.html"}`;
    return customAudios.find((a) => a.key === key) || null;
  }, [activeKey, builtinVideos, customAudios]);

  return (
    <div className={shellClasses}>
      <Header
        activeTab={activeTab}
        hideNewVideo={activeTab === "studio" && (editorOpen || isDraftingNew)}
        hideExport={isDraftingNew}
        hideEditCode={editorOpen || isDraftingNew}
        user={user}
        syncState={syncState}
        onSelectTab={navigateTab}
        onEditActive={() => handleEditVideo(activeKey)}
        onNewVideo={handleNewVideo}
        onOpenExport={handleOpenExport}
        onOpenAccount={() => setAccountModalOpen(true)}
      />

      {activeTab === "home" && (
        <HomePage
          onQuickCreateAi={handleQuickCreateAi}
          onOpenStudio={() => navigateTab("studio")}
          onOpenTemplates={() => navigateTab("templates")}
        />
      )}

      {visitedTabs.studio && (
        <main
          id="view-studio"
          className="studio-view studio-split"
          style={activeTab === "studio" ? undefined : { display: "none" }}
        >
          <Suspense fallback={null}>
            <Sidebar
              collapsed={sidebarCollapsed}
              customVideos={customVideos}
              builtinVideos={builtinVideos}
              activeKey={activeKey}
              isDraftingNew={isDraftingNew}
              onSelectVideo={handleSelectVideoFromSidebar}
              onEditVideo={handleEditVideo}
              onDeleteVideo={handleDeleteVideoByKey}
              onNewVideo={handleNewVideo}
              onToggleSidebar={handleToggleSidebar}
            />

            <StagePlayer
              ref={playerRef}
              source={source}
              isActive={activeTab === "studio"}
              activeVideoLabel={activeVideoLabel}
              activeAudio={activeAudio}
              cleanMode={isCleanActive}
              countdownActive={countdownVal !== null}
              sidebarCollapsed={sidebarCollapsed}
              onToggleSidebar={handleToggleSidebar}
              onToggleCleanMode={updateCleanMode}
              onOpenEdit={() => handleEditVideo(activeKey)}
              onUploadAudio={handleUploadAudio}
              onUpdateAudioOffset={handleUpdateAudioOffset}
              onRemoveAudio={handleRemoveAudio}
              onStageError={showToast}
            />

            {editorOpen && (
              <CodeEditor
                open={editorOpen}
                title={draftTitle}
                code={draftCode}
                isCustomVideo={Boolean(editingVideoId)}
                availableAssets={availableAssets}
                apiKey={apiKey}
                aiModel={aiModel}
                aiRequest={aiRequest}
                onChangeTitle={setDraftTitle}
                onChangeCode={setDraftCode}
                onPreview={handlePreviewDraft}
                onSave={handleSaveDraft}
                onDownloadHtml={handleDownloadHtml}
                onDelete={handleDeleteEditingVideo}
                onClose={handleCloseEditor}
                onSaveApiKey={handleSaveApiKey}
                onChangeAiModel={handleChangeAiModel}
                showToast={showToast}
              />
            )}
          </Suspense>
        </main>
      )}

      {visitedTabs.assets && (
        <div
          className="studio-view"
          style={activeTab === "assets" ? undefined : { display: "none" }}
        >
          <Suspense fallback={null}>
            <AssetsPage
              builtinAssets={builtinAssets}
              customAssets={customAssets}
              onSaveAsset={handleSaveAsset}
              onDeleteAsset={handleDeleteAsset}
              showToast={showToast}
            />
          </Suspense>
        </div>
      )}

      {activeTab === "templates" && (
        <Suspense fallback={null}>
          <TemplatesPage
            active={activeTab === "templates"}
            apiKey={apiKey}
            aiModel={aiModel}
            availableAssets={availableAssets}
            onChangeAiModel={handleChangeAiModel}
            onSaveApiKey={handleSaveApiKey}
            onOpenTemplateInStudio={handleOpenTemplateInStudio}
            showToast={showToast}
          />
        </Suspense>
      )}

      {activeTab === "about" && (
        <Suspense fallback={null}>
          <AboutPage
            apiKey={apiKey}
            aiModel={aiModel}
            user={user}
            syncState={syncState}
            scrollToBackupSeq={scrollToBackupSeq}
            onSaveApiKey={handleSaveApiKey}
            onChangeAiModel={handleChangeAiModel}
            onOpenAccount={() => setAccountModalOpen(true)}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onClearLocal={handleClearLocal}
            showToast={showToast}
          />
        </Suspense>
      )}

      {accountModalOpen && (
        <Suspense fallback={null}>
          <AccountModal
            open={accountModalOpen}
            user={user}
            syncState={syncState}
            videosCount={customVideos.length}
            assetsCount={customAssets.length}
            onClose={() => setAccountModalOpen(false)}
            onManualSync={handleManualSync}
            showToast={showToast}
          />
        </Suspense>
      )}

      {newVideoModalOpen && (
        <Suspense fallback={null}>
          <NewVideoModal
            open={newVideoModalOpen}
            defaultName={`short-${customVideos.length + 1}`}
            apiKey={apiKey}
            aiModel={aiModel}
            availableAssets={availableAssets}
            onClose={() => setNewVideoModalOpen(false)}
            onSaveApiKey={handleSaveApiKey}
            onBrowseTemplates={() => {
              setNewVideoModalOpen(false);
              navigateTab("templates");
            }}
            onApplyPastedCode={handleApplyPastedCode}
            onOpenManualEditor={handleOpenManualEditor}
            showToast={showToast}
          />
        </Suspense>
      )}

      {exportOpen && (
        <Suspense fallback={null}>
          <ExportModal
            open={exportOpen}
            activeKey={activeKey}
            activeAudio={activeAudio}
            customVideos={customVideos}
            customAssets={customAssets}
            onClose={() => setExportOpen(false)}
            onStartCountdownRecord={handleStartCountdownRecord}
            onStartBrowserRecord={handleStartBrowserRecord}
            showToast={showToast}
          />
        </Suspense>
      )}

      {countdownVal !== null && (
        <div id="record-countdown-overlay" aria-live="assertive">
          <div className="rcd-card">
            <div className="rcd-number">{countdownVal}</div>
            <div className="rcd-title">Start your Screen Recorder now!</div>
            <div className="rcd-sub">
              Video starts cleanly from 0.0s in fullscreen. Press H after finishing.
            </div>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => cancelCountdownRecord(true)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div
        id="studio-toast"
        className={toastVisible ? "show" : ""}
        role="status"
        aria-live="polite"
      >
        {toastMsg}
      </div>
    </div>
  );
}
