/* ==============================
   1. 기본 설정 및 상태
============================== */

const STORAGE_KEY = "jerrychu_schedules";
const NOTICE_KEY = "jerrychu_notices";
const APPLY_KEY = "jerrychu_applications";
const INQUIRY_KEY = "jerrychu_inquiries";
const FANART_KEY = "jerrychu_fanarts";
const FANART_LIKED_KEY = "jerrychu_fanart_liked";
const LIVE_KEY = "jerrychu_live_status";
const SOOP_ROLES_KEY = "jerrychu_soop_roles";
const COMMENT_KEY = "jerrychu_comments";
const OWNER_VIEW_MODE_KEY = "jerrychu_owner_view_mode";
const KARMA_CONFIG_KEY = "jerrychu_karma_config";
const KARMA_REQUESTS_KEY = "jerrychu_karma_requests";
const MIGRATION_BACKUP_KEY = "jerrychu_pending_migration_v1";
const OWNER_SOOP_IDS = new Set(["rariruro", "ninhyuk2007"]);
const OWNER_SOOP_NICKS = new Set(["제리츄", "kain2", "[츄앙]kain2"]);
const urlParams = new URLSearchParams(window.location.search);
const popupParam = urlParams.get("popup");
const isPopupWindow = popupParam === "1" || popupParam === "login" || popupParam === "admin";
const embedParam = (urlParams.get("embed") || "").trim().toLowerCase();
const isEmbedMode = Boolean(embedParam && embedParam !== "0" && embedParam !== "false");
const isEmbedScheduleOnly = embedParam === "schedule";

const CONFIG = window.JERRYCHU_CONFIG || {};
const today = new Date();
today.setHours(0, 0, 0, 0);

let currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
let currentWeek = new Date(today);
let topScheduleView = "month"; // "month" | "week"
let scheduleFilter = "all"; // "all" | "broadcast" | "rest" | "none"

let editingDate = null;
let editingNoticeId = null;

let supabaseClient = null;
let isSupabaseConnected = false;
let isAdmin = false;
let isOwner = false;
let isRealOwner = false;
let currentMember = null; // { id, nickname, profileImage, role: "pending" | "member" | "admin" | "owner" }

function isOwnerSoopId(id) {
    return OWNER_SOOP_IDS.has(String(id || "").trim().toLowerCase());
}

function isOwnerSoopAccount(user = {}) {
    const id = String(user?.id || "").trim().toLowerCase();
    if (id) {
        return OWNER_SOOP_IDS.has(id);
    }
    const nick = String(user?.nickname || "").trim().toLowerCase();
    const subNick = String(user?.subNick || user?.sub_nick || "").trim().toLowerCase();
    return Boolean((nick && OWNER_SOOP_NICKS.has(nick)) || (subNick && OWNER_SOOP_NICKS.has(subNick)));
}

/* 기존 11월 일정 데이터 보존 + 첫 실행 시 현재 월(12월) 기본 표시용 시드 */
const defaultSchedules = {
    "2026-11-02": { type: "rest", text: "휴방" },
    "2026-11-03": { type: "broadcast", text: "방송" },
    "2026-11-04": { type: "broadcast", text: "방송" },
    "2026-11-05": { type: "rest", text: "휴방" },
    "2026-11-06": { type: "broadcast", text: "방송" },
    "2026-11-07": { type: "broadcast", text: "방송" },
    "2026-11-09": { type: "broadcast", text: "방송" },
    "2026-11-10": { type: "broadcast", text: "방송" },
    "2026-11-11": { type: "rest", text: "휴방" },
    "2026-11-12": { type: "broadcast", text: "방송" },
    "2026-11-13": { type: "broadcast", text: "방송" },
    "2026-11-14": { type: "broadcast", text: "방송" },
    "2026-11-16": { type: "broadcast", text: "방송" },
    "2026-11-17": { type: "broadcast", text: "방송" },
    "2026-11-18": { type: "rest", text: "휴방" },
    "2026-11-19": { type: "broadcast", text: "방송" },
    "2026-11-20": { type: "broadcast", text: "방송" },
    "2026-11-21": { type: "broadcast", text: "방송" },
    "2026-11-23": { type: "broadcast", text: "방송" },
    "2026-11-24": { type: "broadcast", text: "방송" },
    "2026-11-25": { type: "rest", text: "휴방" },
    "2026-11-26": { type: "broadcast", text: "방송" },
    "2026-11-27": { type: "broadcast", text: "방송" },
    "2026-11-28": { type: "broadcast", text: "방송" },
    "2026-12-01": { type: "broadcast", text: "20:00 방송" },
    "2026-12-02": { type: "rest", text: "휴방" },
    "2026-12-03": { type: "broadcast", text: "20:00 방송" },
    "2026-12-04": { type: "broadcast", text: "21:00 게임" },
    "2026-12-05": { type: "broadcast", text: "20:00 노래" },
    "2026-12-06": { type: "rest", text: "휴방" }
};

const defaultNotices = [
    {
        id: 1,
        title: "제리츄 11월 방송 일정이 공개되었어요!",
        date: "11.22",
        content: "11월 방송 일정표가 업데이트되었어요!\n일정표에서 방송 날짜와 휴방일을 미리 확인해 주세요 ♡",
        isPinned: true,
        createdAt: "2026-11-22T12:00:00Z"
    },
    {
        id: 2,
        title: "팬카페 이벤트 안내! 🎉",
        date: "11.20",
        content: "항상 응원해 주시는 팬분들을 위해 작은 이벤트를 준비했어요.\n자세한 내용은 방송과 공지사항에서 함께 확인해 주세요!",
        isPinned: false,
        createdAt: "2026-11-20T12:00:00Z"
    },
    {
        id: 3,
        title: "항상 고마워요! ♡",
        date: "11.18",
        content: "언제나 제리츄와 함께해 주셔서 진심으로 감사해요!\n오늘도 따뜻하고 행복한 하루 보내세요 ♡",
        isPinned: false,
        createdAt: "2026-11-18T12:00:00Z"
    }
];

const DEFAULT_SOOP_BJ_ID = "rariruro";
const defaultLiveConfig = {
    mode: "auto",
    status: "preparing",
    headline: "방송 준비 중이에요!",
    message: "조금만 기다려주세요! ♡",
    soopBjId: CONFIG.SOOP_BJ_ID || DEFAULT_SOOP_BJ_ID,
    stationUrl: CONFIG.SOOP_STATION_URL || `https://ch.sooplive.com/${CONFIG.SOOP_BJ_ID || DEFAULT_SOOP_BJ_ID}`,
    previewUrl: ""
};

const defaultFanarts = [
    {
        id: 1,
        author: "제리츄 팬덤",
        title: "구름 베개 위 포근한 제리츄 ♡",
        imageUrl: "assets/jerrychu-character.png",
        note: "몽환적인 보라빛 구름 위에서 잠든 제리츄 마스코트입니다!",
        likes: 12,
        date: "12.01"
    },
    {
        id: 2,
        author: "제리츄 스튜디오",
        title: "별빛 아래 제리츄",
        imageUrl: "assets/79121791738145771.png",
        note: "언제나, 제리츄와 함께해요! ♡",
        likes: 18,
        date: "12.01"
    }
];

let schedules = loadData(STORAGE_KEY, { ...defaultSchedules });
let notices = normalizeNotices(loadData(NOTICE_KEY, defaultNotices));
let applications = loadData(APPLY_KEY, []);
let inquiries = loadData(INQUIRY_KEY, []);
let fanarts = loadData(FANART_KEY, defaultFanarts);
let likedFanartIds = new Set(loadData(FANART_LIKED_KEY, []));
let commentsMap = loadData(COMMENT_KEY, {});
const storedLiveConfig = loadData(LIVE_KEY, {});

const defaultKarmaConfig = (() => {
    const raw = (typeof window !== "undefined" && window.JERRYCHU_KARMA_CONFIG) ? window.JERRYCHU_KARMA_CONFIG : {};
    const hairItems = Array.isArray(raw.hairItems) && raw.hairItems.length
        ? raw.hairItems.map((item) => ({ id: String(item.id || "").trim(), label: String(item.label || item.id || "").trim() })).filter((item) => item.id)
        : [
            { id: "1", label: "1" },
            { id: "2", label: "2" },
            { id: "3", label: "3" },
            { id: "4", label: "4" }
        ];
    const outfitItems = Array.isArray(raw.outfitItems) && raw.outfitItems.length
        ? raw.outfitItems.map((item) => ({ id: String(item.id || "").trim(), label: String(item.label || item.id || "").trim() })).filter((item) => item.id)
        : [
            { id: "A", label: "A. 귀엽츄" },
            { id: "B", label: "B. 섹시츄" },
            { id: "C", label: "C. 코트츄" },
            { id: "D", label: "D. 프릴츄" },
            { id: "D2", label: "D. 눈나츄" }
        ];
    return {
        hairImage: String(raw.hairImage || "assets/karma-hair.png").trim() || "assets/karma-hair.png",
        outfitImage: String(raw.outfitImage || "assets/karma-outfit.png").trim() || "assets/karma-outfit.png",
        hairItems,
        outfitItems
    };
})();

function normalizeKarmaItemsList(list, fallback) {
    if (!Array.isArray(list) || !list.length) {
        return fallback.map((item) => ({ ...item }));
    }
    const normalized = list
        .map((item, idx) => {
            if (typeof item === "string") {
                const text = item.trim();
                return text ? { id: String(idx + 1), label: text } : null;
            }
            const id = String(item?.id || "").trim() || String(idx + 1);
            const label = String(item?.label || item?.name || id).trim();
            return label ? { id, label } : null;
        })
        .filter(Boolean);
    return normalized.length ? normalized : fallback.map((item) => ({ ...item }));
}

function normalizeKarmaConfig(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
        hairImage: String(src.hairImage || src.hair_image || defaultKarmaConfig.hairImage).trim() || defaultKarmaConfig.hairImage,
        outfitImage: String(src.outfitImage || src.outfit_image || defaultKarmaConfig.outfitImage).trim() || defaultKarmaConfig.outfitImage,
        hairItems: normalizeKarmaItemsList(src.hairItems || src.hair_items, defaultKarmaConfig.hairItems),
        outfitItems: normalizeKarmaItemsList(src.outfitItems || src.outfit_items, defaultKarmaConfig.outfitItems)
    };
}

let karmaConfig = normalizeKarmaConfig(loadData(KARMA_CONFIG_KEY, defaultKarmaConfig));
let karmaRequests = loadData(KARMA_REQUESTS_KEY, []);
if (!Array.isArray(karmaRequests)) karmaRequests = [];
let selectedKarmaHairId = "";
let selectedKarmaOutfitId = "";
let karmaStatusFilter = "all"; // "all" | "pending" | "done"
let karmaSearchQuery = "";
let liveConfig = { ...defaultLiveConfig, ...storedLiveConfig };
const rawSavedBjId = String(liveConfig.soopBjId || "").trim().toLowerCase();
if (!rawSavedBjId || rawSavedBjId === "jerrychu") {
    liveConfig.soopBjId = CONFIG.SOOP_BJ_ID || DEFAULT_SOOP_BJ_ID;
}
if (!liveConfig.stationUrl || liveConfig.stationUrl === "https://www.sooplive.co.kr/" || liveConfig.stationUrl.includes("/jerrychu") || liveConfig.stationUrl === "https://ch.sooplive.co.kr/rariruro") {
    liveConfig.stationUrl = `https://ch.sooplive.com/${encodeURIComponent(liveConfig.soopBjId)}`;
}
if (!storedLiveConfig?.manualModeLocked) {
    liveConfig.mode = "auto";
}

/* ==============================
   2. 로컬 저장소 및 유틸리티
============================== */

function loadData(key, fallback) {
    try {
        const saved = localStorage.getItem(key);
        return saved ? JSON.parse(saved) : fallback;
    } catch (error) {
        console.error("데이터 불러오기 오류:", error);
        return fallback;
    }
}

function saveLocal(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
        console.error("로컬 저장 오류:", error);
    }
}

function readRawLocalJson(key) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

function capturePendingMigrationBackup() {
    try {
        if (localStorage.getItem(MIGRATION_BACKUP_KEY)) return;
        const rawSchedules = readRawLocalJson(STORAGE_KEY);
        const rawNotices = readRawLocalJson(NOTICE_KEY);
        const rawApps = readRawLocalJson(APPLY_KEY);
        const rawInquiries = readRawLocalJson(INQUIRY_KEY);
        const rawFanarts = readRawLocalJson(FANART_KEY);
        const rawLive = readRawLocalJson(LIVE_KEY);
        const rawRoles = readRawLocalJson(SOOP_ROLES_KEY);

        const hasAny = Boolean(
            (rawSchedules && Object.keys(rawSchedules).length > 0) ||
            (Array.isArray(rawNotices) && rawNotices.length > 0) ||
            (Array.isArray(rawApps) && rawApps.length > 0) ||
            (Array.isArray(rawInquiries) && rawInquiries.length > 0) ||
            (Array.isArray(rawFanarts) && rawFanarts.length > 0) ||
            (Array.isArray(rawRoles) && rawRoles.length > 0)
        );
        if (!hasAny) return;

        localStorage.setItem(MIGRATION_BACKUP_KEY, JSON.stringify({
            schedules: rawSchedules && typeof rawSchedules === "object" ? rawSchedules : {},
            notices: Array.isArray(rawNotices) ? rawNotices : [],
            applications: Array.isArray(rawApps) ? rawApps : [],
            inquiries: Array.isArray(rawInquiries) ? rawInquiries : [],
            fanarts: Array.isArray(rawFanarts) ? rawFanarts : [],
            liveConfig: rawLive && typeof rawLive === "object" ? rawLive : null,
            soopRoles: Array.isArray(rawRoles) ? rawRoles : [],
            capturedAt: new Date().toISOString()
        }));
    } catch (error) {
        console.warn("로컬 데이터 백업 스냅샷 생략:", error);
    }
}

function normalizeNotices(list) {
    if (!Array.isArray(list)) return [];
    return list.map((item, idx) => ({
        id: item.id ?? Date.now() + idx,
        title: item.title || "공지사항",
        date: item.date || item.display_date || formatShortDate(today),
        content: item.content || `${item.title || "공지사항"}\n\n제리츄 팬페이지 공지사항입니다. ♡`,
        isPinned: Boolean(item.isPinned ?? item.is_pinned),
        createdAt: item.createdAt || item.created_at || new Date(Date.now() - idx * 1000).toISOString()
    }));
}

function showToast(message) {
    const container = document.getElementById("toastContainer");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = "0";
        toast.style.transform = "translateY(8px)";
        toast.style.transition = "all 0.25s ease";
        setTimeout(() => toast.remove(), 260);
    }, 2600);
}

/* ==============================
   3. 날짜 헬퍼
============================== */

function dateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function parseDateKey(key) {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d);
}

function formatDate(date) {
    return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

function formatFullKoreanDate(key) {
    const d = parseDateKey(key);
    const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
    return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${weekdays[d.getDay()]})`;
}

function formatShortDate(date) {
    if (!date) return "";
    const parsed = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(parsed.getTime())) return "";
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${m}.${d}`;
}

function getMonday(date) {
    const result = new Date(date);
    const day = result.getDay();
    result.setDate(result.getDate() + (day === 0 ? -6 : 1 - day));
    result.setHours(0, 0, 0, 0);
    return result;
}

function getWeekRangeLabel(monday) {
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return `${monday.getMonth() + 1}.${monday.getDate()} ~ ${sunday.getMonth() + 1}.${sunday.getDate()}`;
}

function getScheduleLabel(schedule) {
    if (!schedule) return "일정 미정";
    if (schedule.type === "rest") return schedule.text || "휴방";
    if (schedule.type === "none") return schedule.text || "일정 없음";
    return schedule.text || "방송";
}

function getScheduleTypeName(type) {
    if (type === "broadcast") return "방송";
    if (type === "rest") return "휴방";
    if (type === "none") return "일정 없음";
    return "미정";
}

/* ==============================
   4. Supabase 연동 & 실시간 동기화
============================== */

function hasValidSupabaseConfig() {
    return Boolean(
        CONFIG.SUPABASE_URL &&
        CONFIG.SUPABASE_ANON_KEY &&
        CONFIG.SUPABASE_URL.startsWith("http") &&
        window.supabase &&
        typeof window.supabase.createClient === "function"
    );
}

async function initDataLayer() {
    if (hasValidSupabaseConfig()) {
        try {
            supabaseClient = window.supabase.createClient(
                CONFIG.SUPABASE_URL,
                CONFIG.SUPABASE_ANON_KEY
            );
            isSupabaseConnected = true;

            await fetchAllFromSupabase();
            subscribeSupabaseRealtime();
        } catch (error) {
            console.error("Supabase 초기화 오류:", error);
            isSupabaseConnected = false;
        }
    } else {
        isSupabaseConnected = false;
    }

    syncAuthStateFromSoopUser();
    applySoopUserUI();
    renderAllSchedules();
    renderNotices();
    renderFanarts();
    renderKarmaPage();
    await refreshLiveStatus();
}

function getMemberDisplayNickname(member) {
    if (!member) return "";
    const subNick = String(member.subNick || member.sub_nick || "").trim();
    const isSub = Boolean(member.isSubscribedRariruro || member.is_subscribed_rariruro);
    if (isSub && subNick) {
        return subNick;
    }
    const nick = String(member.nickname || "").trim();
    if (nick && nick !== "SOOP 회원") return nick;
    return nick || String(member.id || "").trim();
}

function getStoredSoopRoles() {
    const list = loadData(SOOP_ROLES_KEY, []);
    return Array.isArray(list) ? list : [];
}

function findStoredRoleRecord(rolesList, id, nickname) {
    const normId = String(id || "").trim().toLowerCase();
    const normNick = String(nickname || "").trim().toLowerCase();
    return rolesList.find((r) => {
        const rId = String(r.id || "").trim().toLowerCase();
        const rNick = String(r.nickname || "").trim().toLowerCase();
        const rSubNick = String(r.subNick || "").trim().toLowerCase();
        const rKey = String(r.key || "").trim().toLowerCase();
        if (normId && (rId === normId || rKey === normId)) return true;
        if (normNick && (rNick === normNick || rSubNick === normNick || rKey === normNick)) return true;
        return false;
    }) || null;
}

function getOwnerViewMode() {
    return localStorage.getItem(OWNER_VIEW_MODE_KEY) === "member" ? "member" : "owner";
}

function setOwnerViewMode(mode) {
    if (!isRealOwner) {
        showToast("운영자 계정에서만 역할을 전환할 수 있습니다.");
        return;
    }
    const nextMode = mode === "member" ? "member" : "owner";
    if (nextMode === "member") {
        localStorage.setItem(OWNER_VIEW_MODE_KEY, "member");
    } else {
        localStorage.removeItem(OWNER_VIEW_MODE_KEY);
    }
    applySoopUserUI();
    showToast(nextMode === "member" ? "👤 일반회원 모드로 전환되었습니다." : "👑 운영자 모드로 돌아왔습니다.");
}

function syncAuthStateFromSoopUser() {
    if (!soopUser || (!soopUser.id && !soopUser.nickname)) {
        currentMember = null;
        isRealOwner = false;
        isOwner = false;
        isAdmin = false;
        return;
    }

    const userId = String(soopUser.id || "").trim();
    const userNick = String(soopUser.nickname || userId || "SOOP 회원").trim();
    const userImg = String(soopUser.profileImage || "").trim();
    const rolesList = getStoredSoopRoles();
    let matched = findStoredRoleRecord(rolesList, userId, userNick);

    let resolvedSubNick = String(soopUser.subNick || soopUser.sub_nick || matched?.subNick || "").trim();
    let resolvedSubActive = typeof soopUser.isSubscribedRariruro === "boolean"
        ? soopUser.isSubscribedRariruro
        : Boolean(matched?.isSubscribedRariruro);
    if (resolvedSubActive && !resolvedSubNick) {
        resolvedSubActive = false;
    }

    isRealOwner = isOwnerSoopAccount({ id: userId, nickname: userNick, subNick: resolvedSubNick });
    let resolvedRole = "member";
    if (isRealOwner) {
        resolvedRole = getOwnerViewMode() === "member" ? "member" : "owner";
    } else if (matched) {
        if (matched.role === "admin") {
            resolvedRole = "admin";
        }
        const nextSubNick = resolvedSubNick || matched.subNick || "";
        const nextSubActive = resolvedSubActive && Boolean(nextSubNick);
        if (
            (userId && !matched.id) ||
            (userNick && matched.nickname !== userNick) ||
            (userImg && matched.profileImage !== userImg) ||
            matched.subNick !== nextSubNick ||
            Boolean(matched.isSubscribedRariruro) !== nextSubActive
        ) {
            matched.id = userId || matched.id || "";
            matched.nickname = userNick;
            matched.profileImage = userImg || matched.profileImage || "";
            matched.subNick = nextSubNick;
            matched.isSubscribedRariruro = nextSubActive;
            saveLocal(SOOP_ROLES_KEY, rolesList);
        }
    } else {
        const key = (userId || userNick).toLowerCase();
        matched = {
            key,
            id: userId,
            nickname: userNick,
            subNick: resolvedSubNick,
            isSubscribedRariruro: resolvedSubActive && Boolean(resolvedSubNick),
            profileImage: userImg,
            role: "member",
            updatedAt: new Date().toISOString()
        };
        rolesList.unshift(matched);
        saveLocal(SOOP_ROLES_KEY, rolesList);
    }

    const displayName = (resolvedSubActive && resolvedSubNick) ? resolvedSubNick : userNick;
    currentMember = {
        id: userId,
        nickname: userNick,
        subNick: resolvedSubNick,
        isSubscribedRariruro: resolvedSubActive && Boolean(resolvedSubNick),
        displayName,
        profileImage: userImg,
        role: resolvedRole
    };
    isOwner = resolvedRole === "owner";
    isAdmin = resolvedRole === "admin" || resolvedRole === "owner";
}

async function fetchSoopRolesFromSupabase() {
    if (!supabaseClient) return;
    try {
        const { data, error } = await supabaseClient
            .from("soop_roles")
            .select("*")
            .order("updated_at", { ascending: false });
        if (!error && Array.isArray(data)) {
            const mapped = data.map((row) => ({
                key: row.role_key,
                id: row.soop_id || "",
                nickname: row.nickname || "",
                subNick: row.sub_nick || "",
                isSubscribedRariruro: Boolean(row.is_subscribed_rariruro),
                profileImage: row.profile_image || "",
                role: row.role === "admin" ? "admin" : "member",
                requestMessage: row.request_message || "",
                requestedAt: row.requested_at || "",
                updatedAt: row.updated_at || ""
            }));
            saveLocal(SOOP_ROLES_KEY, mapped);
            applySoopUserUI();
        }
    } catch (error) {
        console.warn("SOOP 회원 목록 동기화 생략:", error);
    }
}

async function syncSoopRoleToSupabase(record) {
    if (!isSupabaseConnected || !supabaseClient || !record) return { ok: false };
    const roleKey = String(record.key || record.id || record.nickname || "").trim().toLowerCase();
    if (!roleKey) return { ok: false };
    try {
        const { error } = await supabaseClient.from("soop_roles").upsert({
            role_key: roleKey,
            soop_id: record.id || "",
            nickname: record.nickname || "",
            sub_nick: record.subNick || "",
            is_subscribed_rariruro: Boolean(record.isSubscribedRariruro),
            profile_image: record.profileImage || "",
            role: record.role === "admin" ? "admin" : "member",
            request_message: record.requestMessage || "",
            requested_at: record.requestedAt || null,
            updated_at: new Date().toISOString()
        }, { onConflict: "role_key" });
        if (error) {
            console.warn("SOOP 회원 상태 저장 오류:", error);
            showToast("관리자 권한 서버 저장 중 오류가 발생했습니다.");
            return { ok: false, error };
        }
        return { ok: true };
    } catch (error) {
        console.warn("SOOP 회원 상태 저장 오류:", error);
        return { ok: false, error };
    }
}

async function deleteSoopRoleFromSupabase(removedRecords = []) {
    if (!isSupabaseConnected || !supabaseClient || !Array.isArray(removedRecords) || removedRecords.length === 0) return;
    const keys = removedRecords
        .map((r) => String(r.key || r.id || r.nickname || "").trim().toLowerCase())
        .filter(Boolean);
    if (keys.length === 0) return;
    try {
        const { error } = await supabaseClient.from("soop_roles").delete().in("role_key", keys);
        if (error) {
            console.warn("SOOP 회원 삭제 동기화 오류:", error);
            showToast("회원 삭제 서버 반영 중 오류가 발생했습니다.");
        }
    } catch (error) {
        console.warn("SOOP 회원 삭제 동기화 오류:", error);
    }
}

async function fetchAllFromSupabase() {
    if (!supabaseClient) return;

    try {
        const [schedRes, noticeRes, liveRes, fanartRes] = await Promise.all([
            supabaseClient.from("schedules").select("*"),
            supabaseClient.from("notices").select("*").order("is_pinned", { ascending: false }).order("created_at", { ascending: false }),
            supabaseClient.from("broadcast_status").select("*").eq("id", 1).maybeSingle(),
            supabaseClient.from("fanarts").select("*").order("created_at", { ascending: false })
        ]);

        if (!schedRes.error && Array.isArray(schedRes.data)) {
            const mapped = {};
            schedRes.data.forEach((row) => {
                mapped[row.date_key] = { type: row.type, text: row.text || "" };
            });
            schedules = mapped;
            saveLocal(STORAGE_KEY, schedules);
        } else if (schedRes.error) {
            console.warn("Supabase 일정 조회 오류:", schedRes.error);
        }

        if (!noticeRes.error && Array.isArray(noticeRes.data)) {
            notices = normalizeNotices(noticeRes.data);
            saveLocal(NOTICE_KEY, notices);
        } else if (noticeRes.error) {
            console.warn("Supabase 공지 조회 오류:", noticeRes.error);
        }

        if (!liveRes.error && liveRes.data) {
            const dbBjId = String(liveRes.data.soop_bj_id || "").trim();
            const dbStation = String(liveRes.data.station_url || "").trim();
            const resolvedBjId = (dbBjId && dbBjId.toLowerCase() !== "jerrychu")
                ? dbBjId
                : (CONFIG.SOOP_BJ_ID || DEFAULT_SOOP_BJ_ID);
            const resolvedStation = (dbStation && dbStation !== "https://www.sooplive.co.kr/" && !dbStation.includes("/jerrychu"))
                ? dbStation
                : `https://ch.sooplive.com/${encodeURIComponent(resolvedBjId)}`;
            const resolvedMode = (!dbBjId && liveRes.data.mode === "manual")
                ? "auto"
                : (liveRes.data.mode || "auto");
            liveConfig = {
                mode: resolvedMode,
                status: liveRes.data.status || "preparing",
                headline: liveRes.data.headline || defaultLiveConfig.headline,
                message: liveRes.data.message || defaultLiveConfig.message,
                soopBjId: resolvedBjId,
                stationUrl: resolvedStation,
                previewUrl: liveRes.data.preview_url || ""
            };
            saveLocal(LIVE_KEY, liveConfig);
        }

        if (!fanartRes.error && Array.isArray(fanartRes.data)) {
            fanarts = fanartRes.data.map((row) => ({
                id: row.id,
                author: row.author,
                authorId: row.author_soop_id || "",
                authorProfileImage: row.author_profile_image || "",
                title: row.title,
                imageUrl: row.image_url,
                note: row.note || "",
                likes: row.likes || 0,
                date: row.display_date || formatShortDate(new Date(row.created_at))
            }));
            saveLocal(FANART_KEY, fanarts);
        } else if (fanartRes.error) {
            console.warn("Supabase 팬아트 조회 오류:", fanartRes.error);
        }

        await fetchSoopRolesFromSupabase();
        syncAuthStateFromSoopUser();

        await fetchApplicationsFromSupabase();
        await fetchAllCommentsFromSupabase();
        await fetchKarmaFromSupabase();
        if (isAdmin) {
            await fetchInquiriesFromSupabase();
        }
    } catch (error) {
        console.error("Supabase 데이터 조회 오류:", error);
    }
}

async function fetchInquiriesFromSupabase() {
    if (!supabaseClient || !isAdmin) return;
    const { data, error } = await supabaseClient
        .from("inquiries")
        .select("*")
        .order("created_at", { ascending: false });

    if (!error && Array.isArray(data)) {
        inquiries = data.map((row) => ({
            id: row.id,
            name: row.name,
            contact: row.contact || "",
            title: row.title,
            content: row.content,
            date: new Date(row.created_at).toLocaleString("ko-KR")
        }));
        saveLocal(INQUIRY_KEY, inquiries);
        renderInquiries();
    }
}

async function fetchApplicationsFromSupabase() {
    if (!supabaseClient) return;
    const { data, error } = await supabaseClient
        .from("applications")
        .select("*")
        .order("created_at", { ascending: false });

    if (!error && Array.isArray(data)) {
        applications = data.map((row) => ({
            id: row.id,
            name: row.name,
            category: row.category || "제이봤",
            title: row.title,
            content: row.content,
            contentHtml: row.content_html || "",
            authorId: row.author_soop_id || row.author_id || "",
            authorProfileImage: row.author_profile_image || "",
            date: new Date(row.created_at).toLocaleString("ko-KR")
        }));
        saveLocal(APPLY_KEY, applications);
        renderApplications();
    } else if (error) {
        console.warn("Supabase 제이봤 조회 오류:", error);
    }
}

function subscribeSupabaseRealtime() {
    if (!supabaseClient) return;
    try {
        supabaseClient
            .channel("jerrychu-public-sync")
            .on("postgres_changes", { event: "*", schema: "public", table: "schedules" }, async () => {
                await fetchAllFromSupabase();
                renderAllSchedules();
            })
            .on("postgres_changes", { event: "*", schema: "public", table: "notices" }, async () => {
                await fetchAllFromSupabase();
                renderNotices();
            })
            .on("postgres_changes", { event: "*", schema: "public", table: "broadcast_status" }, async () => {
                await fetchAllFromSupabase();
                await refreshLiveStatus();
            })
            .on("postgres_changes", { event: "*", schema: "public", table: "applications" }, async () => {
                await fetchApplicationsFromSupabase();
            })
            .on("postgres_changes", { event: "*", schema: "public", table: "inquiries" }, async () => {
                if (isAdmin) await fetchInquiriesFromSupabase();
            })
            .on("postgres_changes", { event: "*", schema: "public", table: "fanarts" }, async () => {
                await fetchAllFromSupabase();
                renderFanarts();
            })
            .on("postgres_changes", { event: "*", schema: "public", table: "comments" }, async () => {
                await fetchAllCommentsFromSupabase();
                renderApplications();
                renderFanarts();
                refreshOpenDetailComments();
            })
            .on("postgres_changes", { event: "*", schema: "public", table: "soop_roles" }, async () => {
                await fetchSoopRolesFromSupabase();
                await fetchApplicationsFromSupabase();
                if (isAdmin) await fetchInquiriesFromSupabase();
            })
            .on("postgres_changes", { event: "*", schema: "public", table: "karma_config" }, async () => {
                await fetchKarmaFromSupabase();
                renderKarmaPage();
            })
            .on("postgres_changes", { event: "*", schema: "public", table: "karma_requests" }, async () => {
                await fetchKarmaFromSupabase();
                renderKarmaRequests();
            })
            .subscribe();
    } catch (error) {
        console.warn("Realtime 구독 생략:", error);
    }
}

/* ==============================
   5. 관리자 인증 UI 및 제어
============================== */

function isMemberLoggedIn() {
    return Boolean(currentMember);
}

function updateGateCardCopy({ iconId, titleId, descId, btnId, defaultIcon, defaultTitle, defaultDesc }) {
    const iconEl = document.getElementById(iconId);
    const titleEl = document.getElementById(titleId);
    const descEl = document.getElementById(descId);
    const btnEl = document.getElementById(btnId);

    if (iconEl) iconEl.textContent = defaultIcon;
    if (titleEl) titleEl.textContent = defaultTitle;
    if (descEl) descEl.textContent = defaultDesc;
    if (btnEl) btnEl.textContent = "💙 SOOP 로그인하기";
}

let applyPageMode = "list"; // "list" | "write"
let activeJbPostDetailIdx = -1;

function setApplyPageMode(mode) {
    applyPageMode = mode === "write" ? "write" : "list";
    syncApplyPageVisibility();
    if (applyPageMode === "write") prefillSoopNickname();
}

function syncApplyPageVisibility() {
    const approved = isMemberLoggedIn();
    const applyGate = document.getElementById("applyLoginGate");
    const applyBoard = document.getElementById("applyBoardSection");
    const applyArea = document.getElementById("applyMemberArea");
    const writeBtn = document.getElementById("jbToggleWriteBtn");

    const isWrite = applyPageMode === "write";
    if (applyBoard) applyBoard.hidden = isWrite;
    if (applyArea) applyArea.hidden = !(isWrite && approved);
    if (applyGate) applyGate.hidden = !(isWrite && !approved);

    if (writeBtn) {
        writeBtn.hidden = false;
        writeBtn.textContent = isWrite ? "← 목록으로" : "✏️ 글쓰기";
        writeBtn.className = isWrite ? "secondary-button" : "primary-button";
    }
}

function updateMemberAccessUI() {
    const approved = isMemberLoggedIn();

    updateGateCardCopy({
        iconId: "applyGateIcon",
        titleId: "applyGateTitle",
        descId: "applyGateDesc",
        btnId: "applyGateLoginBtn",
        defaultIcon: "🔒",
        defaultTitle: "SOOP 로그인 후 제이봤에 글을 쓸 수 있어요",
        defaultDesc: "SOOP 계정으로 로그인하면 제이봤에 바로 글을 작성할 수 있어요. 목록 읽기는 누구나 가능합니다 ♡"
    });

    updateGateCardCopy({
        iconId: "fanartGateIcon",
        titleId: "fanartGateTitle",
        descId: "fanartGateDesc",
        btnId: "fanartGateLoginBtn",
        defaultIcon: "🎨",
        defaultTitle: "SOOP 로그인 후 팬아트를 올릴 수 있어요",
        defaultDesc: "SOOP 계정으로 로그인하면 팬아트 업로드와 좋아요를 바로 이용할 수 있어요 ♡"
    });

    updateGateCardCopy({
        iconId: "inquiryGateIcon",
        titleId: "inquiryGateTitle",
        descId: "inquiryGateDesc",
        btnId: "inquiryGoLoginBtn",
        defaultIcon: "🔒",
        defaultTitle: "SOOP 로그인 후 문의를 남길 수 있어요",
        defaultDesc: "SOOP 계정으로 로그인하면 운영진에게 바로 문의를 보내실 수 있어요 ♡"
    });

    const fanartGate = document.getElementById("fanartLoginGate");
    const fanartArea = document.getElementById("fanartMemberArea");
    const fanartGuestBtn = document.getElementById("fanartGuestUploadBtn");
    if (fanartGate) fanartGate.hidden = true;
    if (fanartArea) fanartArea.hidden = false;
    if (fanartGuestBtn) {
        fanartGuestBtn.hidden = approved;
        fanartGuestBtn.textContent = "💙 로그인 후 팬아트 올리기";
    }

    const karmaGuestBtn = document.getElementById("karmaGuestLoginBtn");
    if (karmaGuestBtn) {
        karmaGuestBtn.hidden = approved;
    }

    document.querySelectorAll(".member-only").forEach((el) => {
        el.hidden = !approved;
    });

    syncApplyPageVisibility();
    renderApplications();

    const inquiryGate = document.getElementById("inquiryLoginGate");
    const inquiryWrite = document.getElementById("inquiryWritePanel");
    if (inquiryGate && inquiryWrite) {
        inquiryGate.hidden = approved;
        if (!approved) {
            inquiryWrite.hidden = true;
            const listPanel = document.getElementById("inquiryListPanel");
            if (listPanel) listPanel.hidden = true;
        }
    }
}

function updateAuthUI() {
    const profileBtn = document.getElementById("adminAuthButton");
    const profileAvatar = document.getElementById("profilePillAvatar");
    const profileLabel = document.getElementById("adminAuthLabel");
    const soopBtn = document.getElementById("soopAuthButton");
    const soopLabel = document.getElementById("soopAuthLabel");
    const roleHint = document.getElementById("scheduleRoleHint");
    const syncFooter = document.getElementById("syncModeFooter");

    const hasUser = Boolean(currentMember);

    if (soopBtn && soopLabel) {
        soopBtn.hidden = hasUser;
        soopBtn.classList.remove("is-logged-in", "is-pending-approval");
        soopLabel.textContent = "SOOP 로그인";
        soopBtn.title = "SOOP 공식 통합 로그인 페이지로 이동";
    }

    if (profileBtn) {
        profileBtn.hidden = !hasUser;
        profileBtn.classList.toggle("is-admin", isAdmin);
        if (profileAvatar) {
            profileAvatar.src = currentMember?.profileImage || "assets/jerrychu-character.png";
        }
        if (profileLabel) {
            const shownNick = getMemberDisplayNickname(currentMember);
            if (isOwner) {
                profileLabel.textContent = `${shownNick} (운영자)`;
            } else if (isAdmin) {
                profileLabel.textContent = `${shownNick} (관리자)`;
            } else if (hasUser) {
                profileLabel.textContent = `${shownNick} (일반회원)`;
            } else {
                profileLabel.textContent = "프로필";
            }
        }
    }

    if (roleHint) {
        roleHint.textContent = isAdmin
            ? "관리자 모드: 날짜를 클릭해 일정을 추가·수정·삭제할 수 있어요"
            : "방문자 모드: 일정 확인만 가능하며 추가·수정·삭제는 운영자/관리자만 할 수 있어요";
    }

    if (syncFooter) {
        syncFooter.textContent = isSupabaseConnected
            ? "SOOP 로그인 · Supabase 실시간 공유 연결됨"
            : "SOOP 공식 로그인 연동 · 로컬 저장 모드";
    }

    document.querySelectorAll(".real-owner-only").forEach((el) => {
        el.hidden = !isRealOwner;
    });

    document.querySelectorAll(".owner-only").forEach((el) => {
        el.hidden = !isOwner;
    });

    document.querySelectorAll(".admin-only").forEach((el) => {
        el.hidden = !isAdmin;
    });

    document.querySelectorAll(".visitor-only").forEach((el) => {
        el.hidden = isAdmin;
    });

    updateMemberAccessUI();
    prefillSoopNickname();
    renderScheduleManagement();
    renderNotices();
    renderApplications();
    renderInquiries();
    renderFanarts();
    renderKarmaPage();
    renderAuthModalView();
}

function getRoleDisplayLabel(role) {
    if (role === "owner") return "👑 운영자";
    if (role === "admin") return "🛡️ 관리자";
    return "👤 일반 회원";
}

function renderAuthModalView() {
    const titleEl = document.getElementById("adminModalTitle");
    const guestPanel = document.getElementById("profileGuestPanel");
    const sessionPanel = document.getElementById("adminSessionPanel");
    const sessionInfo = document.getElementById("sessionUserInfo");
    const avatarEl = document.getElementById("profileCardAvatar");
    const nickEl = document.getElementById("profileCardNick");
    const idEl = document.getElementById("profileCardId");
    const roleBadgeEl = document.getElementById("profileCardRoleBadge");
    const subBadgeEl = document.getElementById("profileCardSubBadge");
    const subCheckbox = document.getElementById("subNickActiveCheckbox");
    const subInput = document.getElementById("profileSubNickInput");

    const hasUser = Boolean(currentMember);
    if (titleEl) {
        titleEl.textContent = hasUser ? "👤 내 SOOP 프로필" : "💙 SOOP 로그인";
    }
    if (guestPanel) guestPanel.hidden = hasUser;
    if (sessionPanel) sessionPanel.hidden = !hasUser;

    if (hasUser) {
        const shownNick = getMemberDisplayNickname(currentMember);
        const usingSubNick = Boolean(currentMember.isSubscribedRariruro && currentMember.subNick);

        if (avatarEl) avatarEl.src = currentMember.profileImage || "assets/jerrychu-character.png";
        if (nickEl) nickEl.textContent = shownNick;
        if (idEl) {
            const basePart = currentMember.id
                ? `SOOP ID: ${currentMember.id}`
                : (isOwner ? "👑 운영자 계정 연동됨" : "SOOP 계정 연동됨");
            idEl.textContent = usingSubNick && currentMember.nickname !== shownNick
                ? `${basePart} · 기본 닉네임: ${currentMember.nickname}`
                : basePart;
        }
        if (roleBadgeEl) roleBadgeEl.textContent = getRoleDisplayLabel(currentMember.role);
        if (subBadgeEl) subBadgeEl.hidden = !usingSubNick;
        if (subCheckbox) subCheckbox.checked = Boolean(currentMember.isSubscribedRariruro);
        if (subInput) subInput.value = currentMember.subNick || "";

        if (sessionInfo) {
            sessionInfo.innerHTML = "";
            const strong = document.createElement("strong");
            strong.textContent = shownNick;
            let detailMsg = "님(👤 일반 회원)으로 로그인되어 있습니다. 제이봤·팬아트·문의·댓글을 자유롭게 이용하실 수 있어요!";
            if (isOwner) {
                detailMsg = "님(👑 운영자)으로 로그인되어 있습니다. 모든 콘텐츠 관리 및 관리자 지정·해제가 가능합니다.";
            } else if (isRealOwner) {
                detailMsg = "님(👤 일반회원 보기 모드)으로 전환되어 있습니다. 위 버튼으로 언제든 👑 운영자 모드로 돌아갈 수 있어요.";
            } else if (isAdmin) {
                detailMsg = "님(🛡️ 관리자)으로 로그인되어 있습니다. 일정표·공지·방송 설정 및 게시글 관리가 가능합니다.";
            }
            sessionInfo.append("현재 ", strong, detailMsg);
        }

        const ownerBtn = document.getElementById("switchToOwnerBtn");
        const memberBtn = document.getElementById("switchToMemberBtn");
        if (ownerBtn && memberBtn) {
            ownerBtn.classList.toggle("active", isOwner);
            memberBtn.classList.toggle("active", !isOwner);
        }
    }

    if (isOwner) {
        renderMemberRoleList();
    }
    if (isAdmin) {
        updateMigrationSummaryUI();
    }
}

function getSortedNonOwnerRoles() {
    const rolePriority = { admin: 0, member: 1 };
    return getStoredSoopRoles()
        .filter((r) => !isOwnerSoopAccount(r) && !isOwnerSoopId(r.key))
        .sort((a, b) => {
            const roleA = a.role === "admin" ? "admin" : "member";
            const roleB = b.role === "admin" ? "admin" : "member";
            if (rolePriority[roleA] !== rolePriority[roleB]) {
                return rolePriority[roleA] - rolePriority[roleB];
            }
            return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
        });
}

function renderRoleManagementRows(container, rows, { emptyText } = {}) {
    if (!container) return;
    container.innerHTML = "";
    if (!isOwner) return;

    if (rows.length === 0) {
        const empty = document.createElement("div");
        empty.className = "empty-state";
        empty.textContent = emptyText;
        container.appendChild(empty);
        return;
    }

    rows.forEach((member) => {
        const identifier = member.id || member.nickname || member.key;
        const role = member.role === "admin" ? "admin" : "member";

        const item = document.createElement("div");
        item.className = "management-item";

        const infoWrap = document.createElement("div");
        infoWrap.style.minWidth = "0";
        infoWrap.style.flex = "1";

        const info = document.createElement("div");
        info.className = "management-item-info";

        if (member.profileImage) {
            const avatarEl = document.createElement("img");
            avatarEl.className = "management-item-avatar";
            avatarEl.src = member.profileImage;
            avatarEl.alt = "";
            avatarEl.onerror = () => { avatarEl.style.display = "none"; };
            info.appendChild(avatarEl);
        }

        const badge = document.createElement("span");
        badge.className = role === "admin" ? "notice-pin-tag" : "status-badge";
        badge.textContent = getRoleDisplayLabel(role);

        const shownName = getMemberDisplayNickname(member);
        const usingSubNick = Boolean(member.isSubscribedRariruro && member.subNick);
        const nameEl = document.createElement("strong");
        nameEl.textContent = member.id && shownName && member.id !== shownName
            ? `${shownName} (${member.id})`
            : shownName;

        info.append(badge, nameEl);
        if (usingSubNick) {
            const subTag = document.createElement("span");
            subTag.className = "status-badge sub-nick-badge";
            subTag.textContent = member.nickname && member.nickname !== shownName
                ? `💎 구독닉 · 기본: ${member.nickname}`
                : "💎 rariruro 구독중";
            info.appendChild(subTag);
        }
        infoWrap.appendChild(info);

        const actions = document.createElement("div");
        actions.className = "management-item-actions";

        if (role !== "admin") {
            const adminBtn = document.createElement("button");
            adminBtn.type = "button";
            adminBtn.className = "primary-button small-btn";
            adminBtn.textContent = "관리자 지정";
            adminBtn.addEventListener("click", () => setMemberRoleByNickname(identifier, "admin"));
            actions.appendChild(adminBtn);
        } else {
            const revokeBtn = document.createElement("button");
            revokeBtn.type = "button";
            revokeBtn.className = "secondary-button small-btn";
            revokeBtn.textContent = "관리자 해제";
            revokeBtn.addEventListener("click", () => setMemberRoleByNickname(identifier, "member"));
            actions.appendChild(revokeBtn);
        }

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "delete-button small-btn";
        delBtn.textContent = "삭제";
        delBtn.addEventListener("click", () => deleteMemberProfileByNickname(identifier));
        actions.appendChild(delBtn);

        item.append(infoWrap, actions);
        container.appendChild(item);
    });
}

function saveProfileSubscriptionNick() {
    if (!currentMember || !soopUser) {
        startSoopOAuthLogin();
        return;
    }
    const checkbox = document.getElementById("subNickActiveCheckbox");
    const input = document.getElementById("profileSubNickInput");
    const isSub = Boolean(checkbox?.checked);
    const subNick = String(input?.value || "").trim();

    if (isSub && !subNick) {
        showToast("rariruro 방송국에서 사용 중인 구독닉을 입력해 주세요.");
        input?.focus();
        return;
    }

    soopUser.isSubscribedRariruro = isSub && Boolean(subNick);
    soopUser.subNick = subNick;
    saveLocal(SOOP_USER_KEY, soopUser);

    const rolesList = getStoredSoopRoles();
    const matched = findStoredRoleRecord(rolesList, currentMember.id, currentMember.nickname);
    if (matched) {
        matched.isSubscribedRariruro = soopUser.isSubscribedRariruro;
        matched.subNick = subNick;
        matched.updatedAt = new Date().toISOString();
        saveLocal(SOOP_ROLES_KEY, rolesList);
        syncSoopRoleToSupabase(matched);
    }

    applySoopUserUI();
    notifyAuthSync({ type: "soop_auth_changed" });
    showToast(
        soopUser.isSubscribedRariruro
            ? `💎 rariruro 구독닉 '${subNick}'(으)로 표시됩니다!`
            : "기본 SOOP 닉네임으로 표시됩니다."
    );
}

function openAdminModal() {
    syncAuthStateFromSoopUser();
    renderAuthModalView();
    document.getElementById("adminModal").hidden = false;
}

function closeAdminModal() {
    document.getElementById("adminModal").hidden = true;
}

async function setMemberRoleByNickname(targetIdentifier, nextRole) {
    if (!isOwner) {
        showToast("관리자 지정은 운영자만 할 수 있습니다.");
        return;
    }
    const cleanTarget = targetIdentifier.trim();
    if (!cleanTarget) {
        showToast("SOOP 아이디 또는 닉네임을 입력해 주세요.");
        return;
    }
    if (isOwnerSoopId(cleanTarget)) {
        showToast("운영자 권한은 변경할 수 없습니다.");
        return;
    }

    const normalizedRole = nextRole === "admin" ? "admin" : "member";
    const roleLabelMap = {
        member: "👤 일반 회원(관리자 해제)",
        admin: "🛡️ 관리자"
    };

    const rolesList = getStoredSoopRoles();
    let matched = findStoredRoleRecord(rolesList, cleanTarget, cleanTarget);
    if (!matched) {
        matched = {
            key: cleanTarget.toLowerCase(),
            id: /^[a-zA-Z0-9_]+$/.test(cleanTarget) ? cleanTarget : "",
            nickname: cleanTarget,
            profileImage: "",
            role: normalizedRole,
            updatedAt: new Date().toISOString()
        };
        rolesList.unshift(matched);
    } else {
        matched.role = normalizedRole;
        matched.updatedAt = new Date().toISOString();
    }
    saveLocal(SOOP_ROLES_KEY, rolesList);
    syncSoopRoleToSupabase(matched);

    showToast(`'${matched.nickname || cleanTarget}'님을 ${roleLabelMap[normalizedRole]}(으)로 설정했습니다.`);
    applySoopUserUI();
    notifyAuthSync({ type: "soop_auth_changed" });
}

async function deleteMemberProfileByNickname(targetIdentifier) {
    if (!isOwner) {
        showToast("회원 삭제는 운영자만 할 수 있습니다.");
        return;
    }
    const cleanTarget = targetIdentifier.trim();
    if (!cleanTarget) return;
    if (isOwnerSoopId(cleanTarget)) {
        showToast("운영자 계정은 삭제할 수 없습니다.");
        return;
    }
    if (!confirm(`'${cleanTarget}' 회원을 권한 목록에서 삭제할까요?`)) return;

    const rolesList = getStoredSoopRoles();
    const norm = cleanTarget.toLowerCase();
    const isTargetRecord = (r) => (
        String(r.key || "").toLowerCase() === norm ||
        String(r.id || "").toLowerCase() === norm ||
        String(r.nickname || "").toLowerCase() === norm ||
        String(r.subNick || "").toLowerCase() === norm
    );
    const removed = rolesList.filter(isTargetRecord);
    const nextList = rolesList.filter((r) => !isTargetRecord(r));

    if (nextList.length === rolesList.length) {
        showToast(`'${cleanTarget}' 회원을 찾을 수 없습니다.`);
        return;
    }
    saveLocal(SOOP_ROLES_KEY, nextList);
    await deleteSoopRoleFromSupabase(removed);
    showToast(`'${cleanTarget}' 회원을 목록에서 삭제했습니다.`);
    applySoopUserUI();
    notifyAuthSync({ type: "soop_auth_changed" });
}

function renderMemberRoleList() {
    const container = document.getElementById("memberRoleList");
    if (!container) return;
    renderRoleManagementRows(container, getSortedNonOwnerRoles(), {
        emptyText: "등록된 회원이 아직 없습니다. 위 입력란에 SOOP 아이디 또는 닉네임을 입력해 관리자를 지정할 수 있어요."
    });
}

function logoutAdmin() {
    logoutSoopUser();
    closeAdminModal();
}

async function refreshAllData() {
    if (isSupabaseConnected) {
        await fetchAllFromSupabase();
        renderAllSchedules();
        renderNotices();
        await refreshLiveStatus();
        showToast("최신 데이터를 불러왔습니다.");
    } else {
        renderAllSchedules();
        renderNotices();
        renderMemberRoleList();
        showToast("로컬 데이터를 새로고침했습니다.");
    }
}

document.getElementById("adminAuthButton").addEventListener("click", openAdminModal);
document.getElementById("saveProfileSubNickBtn")?.addEventListener("click", saveProfileSubscriptionNick);
document.getElementById("switchToOwnerBtn")?.addEventListener("click", () => setOwnerViewMode("owner"));
document.getElementById("switchToMemberBtn")?.addEventListener("click", () => setOwnerViewMode("member"));
document.getElementById("scheduleAdminLoginBtn").addEventListener("click", () => {
    if (currentMember) openAdminModal();
    else startSoopOAuthLogin();
});
document.getElementById("noticeAdminLoginBtn").addEventListener("click", () => {
    if (currentMember) openAdminModal();
    else startSoopOAuthLogin();
});
document.getElementById("detailAdminLoginTrigger").addEventListener("click", () => {
    closeDetailModal();
    if (currentMember) openAdminModal();
    else startSoopOAuthLogin();
});
document.getElementById("closeAdminModal").addEventListener("click", closeAdminModal);
document.getElementById("profileLoginStartBtn")?.addEventListener("click", startSoopOAuthLogin);
document.getElementById("profileSwitchSoopBtn")?.addEventListener("click", switchSoopAccount);
document.getElementById("profileUnlinkBtn")?.addEventListener("click", () => {
    closeAdminModal();
    unlinkSoopUser();
});

document.querySelectorAll(".gate-login-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
        if (currentMember) openAdminModal();
        else startSoopOAuthLogin();
    });
});

document.getElementById("designateAdminBtn").addEventListener("click", () => {
    const input = document.getElementById("designateNicknameInput");
    const roleSelect = document.getElementById("designateRoleSelect");
    const nick = input.value.trim();
    if (!nick) {
        showToast("권한을 변경할 SOOP 닉네임을 입력해 주세요.");
        return;
    }
    const targetRole = roleSelect ? roleSelect.value : "member";
    setMemberRoleByNickname(nick, targetRole);
    input.value = "";
});

function getMigrationSourceData() {
    const backup = readRawLocalJson(MIGRATION_BACKUP_KEY);
    if (backup && typeof backup === "object") {
        const schedObj = backup.schedules && typeof backup.schedules === "object" ? backup.schedules : {};
        const noticeArr = Array.isArray(backup.notices) ? backup.notices : [];
        const appArr = Array.isArray(backup.applications) ? backup.applications : [];
        const inqArr = Array.isArray(backup.inquiries) ? backup.inquiries : [];
        const fanartArr = Array.isArray(backup.fanarts) ? backup.fanarts : [];
        const roleArr = Array.isArray(backup.soopRoles) ? backup.soopRoles : [];
        return {
            sourceType: "backup",
            schedules: schedObj,
            notices: noticeArr,
            applications: appArr,
            inquiries: inqArr,
            fanarts: fanartArr,
            liveConfig: backup.liveConfig || null,
            soopRoles: roleArr,
            counts: {
                schedules: Object.keys(schedObj).length,
                notices: noticeArr.length,
                applications: appArr.length,
                fanarts: fanartArr.length,
                inquiries: inqArr.length,
                soopRoles: roleArr.length
            }
        };
    }

    const rawSched = readRawLocalJson(STORAGE_KEY) || {};
    const rawNotices = readRawLocalJson(NOTICE_KEY) || [];
    const rawApps = readRawLocalJson(APPLY_KEY) || [];
    const rawInq = readRawLocalJson(INQUIRY_KEY) || [];
    const rawFanarts = readRawLocalJson(FANART_KEY) || [];
    const rawLive = readRawLocalJson(LIVE_KEY);
    const rawRoles = readRawLocalJson(SOOP_ROLES_KEY) || [];

    return {
        sourceType: "live_local",
        schedules: typeof rawSched === "object" ? rawSched : {},
        notices: Array.isArray(rawNotices) ? rawNotices : [],
        applications: Array.isArray(rawApps) ? rawApps : [],
        inquiries: Array.isArray(rawInq) ? rawInq : [],
        fanarts: Array.isArray(rawFanarts) ? rawFanarts : [],
        liveConfig: rawLive && typeof rawLive === "object" ? rawLive : null,
        soopRoles: Array.isArray(rawRoles) ? rawRoles : [],
        counts: {
            schedules: typeof rawSched === "object" ? Object.keys(rawSched).length : 0,
            notices: Array.isArray(rawNotices) ? rawNotices.length : 0,
            applications: Array.isArray(rawApps) ? rawApps.length : 0,
            fanarts: Array.isArray(rawFanarts) ? rawFanarts.length : 0,
            inquiries: Array.isArray(rawInq) ? rawInq.length : 0,
            soopRoles: Array.isArray(rawRoles) ? rawRoles.length : 0
        }
    };
}

function updateMigrationSummaryUI() {
    const summaryEl = document.getElementById("localMigrationSummary");
    if (!summaryEl) return;

    if (!isSupabaseConnected || !supabaseClient) {
        summaryEl.innerHTML = "<strong>⚠️ Supabase 미연결</strong><div>supabase-config.js 연결이 필요합니다.</div>";
        return;
    }

    const src = getMigrationSourceData();
    const c = src.counts;
    const total = c.schedules + c.notices + c.applications + c.fanarts + c.inquiries + c.soopRoles;
    const dbSummary = `현재 공용 DB: 일정 ${Object.keys(schedules).length}건 · 공지 ${notices.length}건 · 제이봤 ${applications.length}건 · 팬아트 ${fanarts.length}건`;

    if (total === 0) {
        summaryEl.innerHTML = "";
        const strong = document.createElement("strong");
        strong.textContent = "✅ 미동기화 로컬 데이터가 없습니다";
        const desc = document.createElement("div");
        desc.textContent = dbSummary;
        summaryEl.append(strong, desc);
        return;
    }

    summaryEl.innerHTML = "";
    const strong = document.createElement("strong");
    strong.textContent = src.sourceType === "backup"
        ? "📦 Supabase 연결 전 이 브라우저에 저장돼 있던 데이터 발견"
        : "💾 현재 브라우저 로컬 캐시 데이터";
    const desc = document.createElement("div");
    desc.textContent = `일정 ${c.schedules}건 · 공지 ${c.notices}건 · 제이봤 ${c.applications}건 · 팬아트 ${c.fanarts}건 · 문의 ${c.inquiries}건 · 회원 ${c.soopRoles}건 (${dbSummary})`;
    summaryEl.append(strong, desc);
}

async function uploadRecordsToSupabase({
    schedObj = {},
    noticeArr = [],
    appArr = [],
    fanartArr = [],
    inquiryArr = [],
    roleArr = []
} = {}) {
    if (!isSupabaseConnected || !supabaseClient || !isAdmin) {
        showToast("관리자/운영자 로그인 및 Supabase 연결이 필요합니다.");
        return null;
    }

    const stats = { schedules: 0, notices: 0, applications: 0, fanarts: 0, inquiries: 0, roles: 0, errors: 0 };

    const schedRows = Object.entries(schedObj)
        .filter(([k, v]) => k && v && ["broadcast", "rest", "none"].includes(v.type))
        .map(([date_key, v]) => ({
            date_key,
            type: v.type,
            text: String(v.text || ""),
            updated_at: new Date().toISOString()
        }));
    if (schedRows.length > 0) {
        const { error } = await supabaseClient.from("schedules").upsert(schedRows, { onConflict: "date_key" });
        if (error) {
            console.error("일정 업로드 오류:", error);
            stats.errors += 1;
        } else {
            stats.schedules = schedRows.length;
        }
    }

    if (noticeArr.length > 0) {
        const { data: existingNotices } = await supabaseClient.from("notices").select("title, display_date");
        const noticeKeys = new Set((existingNotices || []).map((n) => `${n.title}__${n.display_date}`));
        const toInsert = normalizeNotices(noticeArr)
            .filter((n) => !noticeKeys.has(`${n.title}__${n.date}`))
            .map((n) => ({
                title: n.title,
                display_date: n.date,
                content: n.content,
                is_pinned: Boolean(n.isPinned),
                created_at: n.createdAt || new Date().toISOString()
            }));
        if (toInsert.length > 0) {
            const { error } = await supabaseClient.from("notices").insert(toInsert);
            if (error) {
                console.error("공지 업로드 오류:", error);
                stats.errors += 1;
            } else {
                stats.notices = toInsert.length;
            }
        }
    }

    if (appArr.length > 0) {
        const { data: existingApps } = await supabaseClient.from("applications").select("name, category, title, content");
        const appKeys = new Set((existingApps || []).map((a) => `${a.name}__${a.category}__${a.title}__${a.content}`));
        const toInsert = appArr
            .filter((a) => a && a.title && !appKeys.has(`${a.name || ""}__${a.category || "제이봤"}__${a.title}__${a.content || ""}`))
            .map((a) => ({
                name: a.name || "회원",
                category: a.category || "제이봤",
                title: a.title,
                content: a.content || "",
                author_soop_id: a.authorId || ""
            }));
        if (toInsert.length > 0) {
            const { error } = await supabaseClient.from("applications").insert(toInsert);
            if (error) {
                console.error("제이봤 업로드 오류:", error);
                stats.errors += 1;
            } else {
                stats.applications = toInsert.length;
            }
        }
    }

    if (fanartArr.length > 0) {
        const { data: existingFanarts } = await supabaseClient.from("fanarts").select("author, title, image_url");
        const fanartKeys = new Set((existingFanarts || []).map((f) => `${f.author}__${f.title}__${f.image_url}`));
        const toInsert = fanartArr
            .filter((f) => f && f.title && f.imageUrl && !fanartKeys.has(`${f.author || ""}__${f.title}__${f.imageUrl}`))
            .map((f) => ({
                author: f.author || "팬",
                title: f.title,
                image_url: f.imageUrl,
                note: f.note || "",
                display_date: f.date || formatShortDate(today),
                likes: Number(f.likes) || 0
            }));
        if (toInsert.length > 0) {
            const { error } = await supabaseClient.from("fanarts").insert(toInsert);
            if (error) {
                console.error("팬아트 업로드 오류:", error);
                stats.errors += 1;
            } else {
                stats.fanarts = toInsert.length;
            }
        }
    }

    if (inquiryArr.length > 0) {
        const { data: existingInq } = await supabaseClient.from("inquiries").select("name, title, content");
        const inqKeys = new Set((existingInq || []).map((q) => `${q.name}__${q.title}__${q.content}`));
        const toInsert = inquiryArr
            .filter((q) => q && q.title && !inqKeys.has(`${q.name || ""}__${q.title}__${q.content || ""}`))
            .map((q) => ({
                name: q.name || "회원",
                contact: q.contact || "",
                title: q.title,
                content: q.content || ""
            }));
        if (toInsert.length > 0) {
            const { error } = await supabaseClient.from("inquiries").insert(toInsert);
            if (error) {
                console.error("문의 업로드 오류:", error);
                stats.errors += 1;
            } else {
                stats.inquiries = toInsert.length;
            }
        }
    }

    if (roleArr.length > 0) {
        const roleRows = roleArr
            .filter((r) => r && (r.key || r.id || r.nickname) && !isOwnerSoopAccount(r) && !isOwnerSoopId(r.key))
            .map((r) => ({
                role_key: String(r.key || r.id || r.nickname).trim().toLowerCase(),
                soop_id: r.id || "",
                nickname: r.nickname || "",
                sub_nick: r.subNick || "",
                is_subscribed_rariruro: Boolean(r.isSubscribedRariruro),
                profile_image: r.profileImage || "",
                role: ["pending", "member", "admin"].includes(r.role) ? r.role : "pending",
                request_message: r.requestMessage || "",
                requested_at: r.requestedAt || null,
                updated_at: new Date().toISOString()
            }));
        if (roleRows.length > 0) {
            const { error } = await supabaseClient.from("soop_roles").upsert(roleRows, { onConflict: "role_key" });
            if (error) {
                console.error("회원 권한 업로드 오류:", error);
                stats.errors += 1;
            } else {
                stats.roles = roleRows.length;
            }
        }
    }

    return stats;
}

async function migrateLocalDataToSupabase() {
    if (!isAdmin || !isSupabaseConnected || !supabaseClient) {
        showToast("관리자 로그인 및 Supabase 연결이 필요합니다.");
        return;
    }
    const src = getMigrationSourceData();
    const c = src.counts;
    const total = c.schedules + c.notices + c.applications + c.fanarts + c.inquiries + c.soopRoles;
    if (total === 0) {
        showToast("업로드할 브라우저 로컬 데이터가 없습니다.");
        updateMigrationSummaryUI();
        return;
    }

    const ok = confirm(
        `이 브라우저 데이터를 Supabase 공용 DB로 업로드할까요?\n` +
        `(일정 ${c.schedules}건 · 공지 ${c.notices}건 · 제이봤 ${c.applications}건 · 팬아트 ${c.fanarts}건 · 문의 ${c.inquiries}건 · 회원 ${c.soopRoles}건)\n` +
        `이미 DB에 있는 항목은 중복 생성되지 않습니다.`
    );
    if (!ok) return;

    const stats = await uploadRecordsToSupabase({
        schedObj: src.schedules,
        noticeArr: src.notices,
        appArr: src.applications,
        fanartArr: src.fanarts,
        inquiryArr: src.inquiries,
        roleArr: src.soopRoles
    });
    if (!stats) return;

    if (stats.errors === 0) {
        localStorage.removeItem(MIGRATION_BACKUP_KEY);
    }

    await fetchAllFromSupabase();
    renderAllSchedules();
    renderNotices();
    renderFanarts();
    renderApplications();
    renderInquiries();
    updateMigrationSummaryUI();

    showToast(
        stats.errors > 0
            ? "일부 항목 업로드 중 오류가 발생했습니다. Console(F12)을 확인해 주세요."
            : `업로드 완료! (일정 ${stats.schedules} · 공지 ${stats.notices} · 제이봤 ${stats.applications} · 팬아트 ${stats.fanarts} · 문의 ${stats.inquiries} · 회원 ${stats.roles})`
    );
}

async function seedDefaultDataToSupabase() {
    if (!isAdmin || !isSupabaseConnected || !supabaseClient) {
        showToast("관리자 로그인 및 Supabase 연결이 필요합니다.");
        return;
    }
    const ok = confirm("기본 샘플 일정(11~12월), 기본 공지 3건, 기본 팬아트 2건을 Supabase DB에 채울까요?\n(이미 있는 항목은 중복 추가되지 않아요.)");
    if (!ok) return;

    const stats = await uploadRecordsToSupabase({
        schedObj: defaultSchedules,
        noticeArr: defaultNotices,
        fanartArr: defaultFanarts
    });
    if (!stats) return;

    await fetchAllFromSupabase();
    renderAllSchedules();
    renderNotices();
    renderFanarts();
    updateMigrationSummaryUI();

    showToast(`기본 샘플 반영 완료! (일정 ${stats.schedules}건 · 공지 ${stats.notices}건 · 팬아트 ${stats.fanarts}건)`);
}

document.getElementById("adminLogoutBtn").addEventListener("click", logoutAdmin);
document.getElementById("syncRefreshBtn").addEventListener("click", refreshAllData);
document.getElementById("migrateLocalToSupabaseBtn")?.addEventListener("click", migrateLocalDataToSupabase);
document.getElementById("seedDefaultToSupabaseBtn")?.addEventListener("click", seedDefaultDataToSupabase);

/* ==============================
   6. 월간 & 주간 일정표 렌더링
============================== */

function updateTopCalendarTitle() {
    const title = document.getElementById("monthTitle");
    if (topScheduleView === "month") {
        const year = currentMonth.getFullYear();
        const month = currentMonth.getMonth();
        title.textContent = `${year}년 ${month + 1}월`;
    } else {
        const monday = getMonday(currentWeek);
        title.textContent = getWeekRangeLabel(monday);
    }
}

function renderMonth() {
    const calendar = document.getElementById("monthCalendar");
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();

    updateTopCalendarTitle();
    calendar.innerHTML = "";

    const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
    weekdays.forEach((day, index) => {
        const cell = document.createElement("div");
        cell.className = "calendar-cell day-name";
        if (index === 0) cell.classList.add("sunday");
        if (index === 6) cell.classList.add("saturday");
        cell.textContent = day;
        calendar.appendChild(cell);
    });

    const firstDay = new Date(year, month, 1).getDay();
    const lastDate = new Date(year, month + 1, 0).getDate();
    const previousLastDate = new Date(year, month, 0).getDate();
    const totalCells = Math.ceil((firstDay + lastDate) / 7) * 7;

    for (let i = 0; i < totalCells; i++) {
        const cell = document.createElement("div");
        cell.className = "calendar-cell";

        let cellDate;
        if (i < firstDay) {
            cellDate = new Date(year, month - 1, previousLastDate - firstDay + i + 1);
            cell.classList.add("other-month");
        } else if (i >= firstDay + lastDate) {
            cellDate = new Date(year, month + 1, i - firstDay - lastDate + 1);
            cell.classList.add("other-month");
        } else {
            cellDate = new Date(year, month, i - firstDay + 1);
        }

        const weekday = cellDate.getDay();
        const key = dateKey(cellDate);

        if (weekday === 0) cell.classList.add("sunday");
        if (weekday === 6) cell.classList.add("saturday");
        if (key === dateKey(today)) cell.classList.add("today");

        const number = document.createElement("div");
        number.className = "calendar-day-num";
        number.textContent = cellDate.getDate();
        cell.appendChild(number);

        const schedule = schedules[key];
        if (schedule) {
            const tag = document.createElement("span");
            tag.className = `event-tag ${schedule.type}`;
            tag.textContent = getScheduleLabel(schedule);
            cell.appendChild(tag);
        }

        cell.addEventListener("click", () => handleDateClick(key));
        calendar.appendChild(cell);
    }
}

function buildWeekDayCard(date, dayLabel) {
    const key = dateKey(date);
    const schedule = schedules[key];

    const card = document.createElement("div");
    card.className = "week-day";
    if (key === dateKey(today)) card.classList.add("today");

    const dayName = document.createElement("strong");
    dayName.textContent = dayLabel;

    const dateText = document.createElement("time");
    dateText.textContent = formatDate(date);

    const status = document.createElement("span");
    const statusClass = schedule ? schedule.type : "unset";
    status.className = `week-status-pill ${statusClass}`;
    status.textContent = getScheduleLabel(schedule);

    card.append(dayName, dateText, status);
    card.addEventListener("click", () => handleDateClick(key));
    return card;
}

function renderWeek() {
    const container = document.getElementById("weeklySchedule");
    const weekCalendar = document.getElementById("weekCalendar");
    const title = document.getElementById("weekTitle");

    if (container) container.innerHTML = "";
    if (weekCalendar) weekCalendar.innerHTML = "";

    const monday = getMonday(currentWeek);
    const days = ["월요일", "화요일", "수요일", "목요일", "금요일", "토요일", "일요일"];

    if (title) title.textContent = getWeekRangeLabel(monday);
    updateTopCalendarTitle();

    for (let i = 0; i < 7; i++) {
        const date = new Date(monday);
        date.setDate(monday.getDate() + i);

        if (container) container.appendChild(buildWeekDayCard(date, days[i]));
        if (weekCalendar) weekCalendar.appendChild(buildWeekDayCard(date, days[i]));
    }
}

function renderAllSchedules() {
    renderMonth();
    renderWeek();
    renderScheduleManagement();
}

function handleDateClick(key) {
    if (isAdmin) {
        openScheduleModal(key);
    } else {
        openDetailModal(key);
    }
}

/* ==============================
   7. 월간 / 주간 전환 & 이동 버튼
============================== */

const monthButton = document.getElementById("monthViewButton");
const weekButton = document.getElementById("weekViewButton");

monthButton.addEventListener("click", () => {
    topScheduleView = "month";
    monthButton.classList.add("active");
    weekButton.classList.remove("active");
    monthButton.setAttribute("aria-selected", "true");
    weekButton.setAttribute("aria-selected", "false");

    document.getElementById("monthCalendar").hidden = false;
    document.getElementById("weekCalendar").hidden = true;
    updateTopCalendarTitle();
});

weekButton.addEventListener("click", () => {
    topScheduleView = "week";
    weekButton.classList.add("active");
    monthButton.classList.remove("active");
    weekButton.setAttribute("aria-selected", "true");
    monthButton.setAttribute("aria-selected", "false");

    document.getElementById("monthCalendar").hidden = true;
    document.getElementById("weekCalendar").hidden = false;
    renderWeek();
});

function shiftCurrentWeek(deltaDays) {
    currentWeek.setDate(currentWeek.getDate() + deltaDays);
    renderWeek();
    renderScheduleManagement();
}

document.getElementById("previousMonth").addEventListener("click", () => {
    if (topScheduleView === "month") {
        currentMonth.setMonth(currentMonth.getMonth() - 1);
        renderMonth();
    } else {
        shiftCurrentWeek(-7);
    }
});

document.getElementById("nextMonth").addEventListener("click", () => {
    if (topScheduleView === "month") {
        currentMonth.setMonth(currentMonth.getMonth() + 1);
        renderMonth();
    } else {
        shiftCurrentWeek(7);
    }
});

document.getElementById("todayJumpButton").addEventListener("click", () => {
    currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    currentWeek = new Date(today);
    renderAllSchedules();
});

document.getElementById("previousWeek")?.addEventListener("click", () => shiftCurrentWeek(-7));
document.getElementById("nextWeek")?.addEventListener("click", () => shiftCurrentWeek(7));
document.getElementById("prevMgmtWeek")?.addEventListener("click", () => shiftCurrentWeek(-7));
document.getElementById("nextMgmtWeek")?.addEventListener("click", () => shiftCurrentWeek(7));

/* ==============================
   8. 일정 편집 모달 (관리자) & 상세 모달 (방문자)
============================== */

const modal = document.getElementById("scheduleModal");
const scheduleForm = document.getElementById("scheduleForm");
const detailModal = document.getElementById("scheduleDetailModal");

function openScheduleModal(key) {
    if (!isAdmin) {
        openDetailModal(key);
        return;
    }

    editingDate = key;
    const schedule = schedules[key];

    document.getElementById("modalTitle").textContent = schedule ? "일정 수정" : "일정 추가";
    document.getElementById("scheduleDate").value = key;
    document.getElementById("scheduleType").value = schedule ? schedule.type : "broadcast";
    document.getElementById("scheduleText").value = schedule ? schedule.text : "";
    document.getElementById("deleteSchedule").hidden = !schedule;

    modal.hidden = false;
}

function closeScheduleModal() {
    modal.hidden = true;
    editingDate = null;
}

function openDetailModal(key) {
    const schedule = schedules[key];
    document.getElementById("detailDate").textContent = formatFullKoreanDate(key);

    const badge = document.getElementById("detailTypeBadge");
    badge.className = `event-tag ${schedule ? schedule.type : "none"}`;
    badge.textContent = schedule ? getScheduleTypeName(schedule.type) : "미정";

    document.getElementById("detailText").textContent = schedule
        ? getScheduleLabel(schedule)
        : "아직 등록된 방송 일정이 없습니다.";

    document.getElementById("detailAdminLoginTrigger").hidden = isAdmin;
    detailModal.hidden = false;
}

function closeDetailModal() {
    detailModal.hidden = true;
}

document.getElementById("closeModal").addEventListener("click", closeScheduleModal);
document.getElementById("closeDetailModal").addEventListener("click", closeDetailModal);
document.getElementById("closeDetailConfirm").addEventListener("click", closeDetailModal);

document.getElementById("scheduleType").addEventListener("change", (event) => {
    const textInput = document.getElementById("scheduleText");
    if (event.target.value === "rest" && !textInput.value.trim()) {
        textInput.value = "휴방";
    } else if (event.target.value === "none" && !textInput.value.trim()) {
        textInput.value = "일정 없음";
    }
});

scheduleForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isAdmin) {
        showToast("관리자 로그인 후 일정을 수정할 수 있습니다.");
        return;
    }

    const key = document.getElementById("scheduleDate").value;
    const type = document.getElementById("scheduleType").value;
    let text = document.getElementById("scheduleText").value.trim();

    if (!key) {
        showToast("날짜를 선택해 주세요.");
        return;
    }

    if (type === "rest" && !text) text = "휴방";
    if (type === "none" && !text) text = "일정 없음";
    if (type === "broadcast" && !text) text = "방송";

    // 날짜를 바꿔 저장한 경우 기존 날짜 키 정리
    if (editingDate && editingDate !== key) {
        delete schedules[editingDate];
        if (isSupabaseConnected && supabaseClient) {
            await supabaseClient.from("schedules").delete().eq("date_key", editingDate);
        }
    }

    schedules[key] = { type, text };
    saveLocal(STORAGE_KEY, schedules);

    if (isSupabaseConnected && supabaseClient) {
        const { error } = await supabaseClient
            .from("schedules")
            .upsert({ date_key: key, type, text, updated_at: new Date().toISOString() }, { onConflict: "date_key" });
        if (error) {
            console.error("Supabase 일정 저장 오류:", error);
            showToast("서버 저장 중 오류가 발생했습니다. 로그인 상태를 확인해 주세요.");
            return;
        }
    }

    renderAllSchedules();
    closeScheduleModal();
    showToast("일정이 저장되었습니다. ♡");
});

document.getElementById("deleteSchedule").addEventListener("click", async () => {
    if (!isAdmin || !editingDate) return;
    if (!confirm("이 일정을 삭제할까요?")) return;

    const targetKey = editingDate;
    delete schedules[targetKey];
    saveLocal(STORAGE_KEY, schedules);

    if (isSupabaseConnected && supabaseClient) {
        const { error } = await supabaseClient.from("schedules").delete().eq("date_key", targetKey);
        if (error) {
            console.error("Supabase 일정 삭제 오류:", error);
            showToast("서버 삭제 중 오류가 발생했습니다.");
            return;
        }
    }

    renderAllSchedules();
    closeScheduleModal();
    showToast("일정이 삭제되었습니다.");
});

/* ==============================
   9. 일정 관리 페이지 목록
============================== */

function renderScheduleManagement() {
    const container = document.getElementById("scheduleManagement");
    const mgmtWeekTitle = document.getElementById("mgmtWeekTitle");
    if (!container) return;
    container.innerHTML = "";

    const monday = getMonday(currentWeek);
    if (mgmtWeekTitle) {
        mgmtWeekTitle.textContent = `${monday.getFullYear()}년 ${getWeekRangeLabel(monday)} (월~일)`;
    }

    const entries = [];
    for (let i = 0; i < 7; i++) {
        const date = new Date(monday);
        date.setDate(monday.getDate() + i);
        const key = dateKey(date);
        const schedule = schedules[key];
        if (!schedule) continue;
        if (scheduleFilter === "all" || schedule.type === scheduleFilter) {
            entries.push([key, schedule]);
        }
    }

    if (entries.length === 0) {
        const empty = document.createElement("div");
        empty.className = "empty-state";
        empty.textContent = `${getWeekRangeLabel(monday)} (월~일) 주간에 등록된 일정이 없습니다.`;
        container.appendChild(empty);
        return;
    }

    entries.forEach(([key, schedule]) => {
        const row = document.createElement("div");
        row.className = "management-item";

        const info = document.createElement("div");
        info.className = "management-item-info";

        const badge = document.createElement("span");
        badge.className = `event-tag ${schedule.type}`;
        badge.style.marginTop = "0";
        badge.textContent = getScheduleTypeName(schedule.type);

        const dateEl = document.createElement("strong");
        dateEl.textContent = formatFullKoreanDate(key);

        const textEl = document.createElement("span");
        textEl.textContent = getScheduleLabel(schedule);

        info.append(badge, dateEl, textEl);

        const actions = document.createElement("div");
        actions.className = "management-item-actions";

        if (isAdmin) {
            const editBtn = document.createElement("button");
            editBtn.className = "secondary-button small-btn";
            editBtn.type = "button";
            editBtn.textContent = "수정";
            editBtn.addEventListener("click", () => openScheduleModal(key));

            const delBtn = document.createElement("button");
            delBtn.className = "delete-button small-btn";
            delBtn.type = "button";
            delBtn.textContent = "삭제";
            delBtn.addEventListener("click", async () => {
                if (!confirm(`${key} 일정을 삭제할까요?`)) return;
                if (isSupabaseConnected && supabaseClient) {
                    const { error } = await supabaseClient.from("schedules").delete().eq("date_key", key);
                    if (error) {
                        console.error("Supabase 일정 삭제 오류:", error);
                        showToast("서버 일정 삭제 중 오류가 발생했습니다.");
                        return;
                    }
                }
                delete schedules[key];
                saveLocal(STORAGE_KEY, schedules);
                renderAllSchedules();
                showToast("일정이 삭제되었습니다.");
            });

            actions.append(editBtn, delBtn);
        } else {
            const viewBtn = document.createElement("button");
            viewBtn.className = "text-button";
            viewBtn.type = "button";
            viewBtn.textContent = "상세 ›";
            viewBtn.addEventListener("click", () => openDetailModal(key));
            actions.append(viewBtn);
        }

        row.append(info, actions);
        container.appendChild(row);
    });
}

document.getElementById("scheduleFilterGroup").addEventListener("click", (event) => {
    const btn = event.target.closest("[data-filter]");
    if (!btn) return;
    scheduleFilter = btn.dataset.filter;
    document.querySelectorAll("#scheduleFilterGroup .filter-pill").forEach((pill) => {
        pill.classList.toggle("active", pill.dataset.filter === scheduleFilter);
    });
    renderScheduleManagement();
});

document.getElementById("addScheduleButton").addEventListener("click", () => {
    openScheduleModal(dateKey(today));
});

document.getElementById("homeAddScheduleBtn").addEventListener("click", () => {
    openScheduleModal(dateKey(today));
});

/* ==============================
   10. 공지사항 (목록, 상세, 추가/삭제)
============================== */

function getSortedNotices() {
    return [...notices].sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
}

function renderNotices() {
    const homeList = document.getElementById("homeNoticeList");
    const allList = document.getElementById("allNoticeList");
    if (!homeList || !allList) return;

    homeList.innerHTML = "";
    allList.innerHTML = "";

    const sorted = getSortedNotices();

    if (sorted.length === 0) {
        const emptyHome = document.createElement("div");
        emptyHome.className = "empty-state";
        emptyHome.textContent = "등록된 공지사항이 없습니다.";
        homeList.appendChild(emptyHome);

        const emptyAll = emptyHome.cloneNode(true);
        allList.appendChild(emptyAll);
        return;
    }

    sorted.slice(0, 4).forEach((notice) => {
        const homeRow = document.createElement("div");
        homeRow.className = "notice-row";

        const titleWrap = document.createElement("div");
        titleWrap.className = "notice-row-title";

        const bullet = document.createElement("span");
        bullet.className = "notice-bullet";
        bullet.textContent = "●";
        titleWrap.appendChild(bullet);

        if (notice.isPinned) {
            const pin = document.createElement("span");
            pin.className = "notice-pin-tag";
            pin.textContent = "고정";
            titleWrap.appendChild(pin);
        }

        const titleSpan = document.createElement("span");
        titleSpan.className = "notice-title-text";
        titleSpan.textContent = notice.title;
        titleWrap.appendChild(titleSpan);

        const dateEl = document.createElement("time");
        dateEl.textContent = notice.date;

        homeRow.append(titleWrap, dateEl);
        homeRow.addEventListener("click", () => openNoticeDetail(notice));
        homeList.appendChild(homeRow);
    });

    sorted.forEach((notice) => {
        const item = document.createElement("div");
        item.className = "management-item";

        const info = document.createElement("div");
        info.className = "management-item-info";
        info.style.cursor = "pointer";

        if (notice.isPinned) {
            const pin = document.createElement("span");
            pin.className = "notice-pin-tag";
            pin.textContent = "고정";
            info.appendChild(pin);
        }

        const titleEl = document.createElement("strong");
        titleEl.textContent = notice.title;

        const dateEl = document.createElement("time");
        dateEl.style.color = "#d6c4f2";
        dateEl.style.fontSize = "12.5px";
        dateEl.textContent = notice.date;

        info.append(titleEl, dateEl);
        info.addEventListener("click", () => openNoticeDetail(notice));

        const actions = document.createElement("div");
        actions.className = "management-item-actions";

        const viewBtn = document.createElement("button");
        viewBtn.className = "secondary-button small-btn";
        viewBtn.type = "button";
        viewBtn.textContent = "상세 보기";
        viewBtn.addEventListener("click", () => openNoticeDetail(notice));
        actions.appendChild(viewBtn);

        if (isAdmin) {
            const editBtn = document.createElement("button");
            editBtn.className = "secondary-button small-btn";
            editBtn.type = "button";
            editBtn.textContent = "수정";
            editBtn.addEventListener("click", () => openNoticeModal(notice));

            const delBtn = document.createElement("button");
            delBtn.className = "delete-button small-btn";
            delBtn.type = "button";
            delBtn.textContent = "삭제";
            delBtn.addEventListener("click", () => deleteNotice(notice.id));

            actions.append(editBtn, delBtn);
        }

        item.append(info, actions);
        allList.appendChild(item);
    });
}

const URL_MATCH_REGEX = /https?:\/\/[^\s<>"'`]+/gi;

function splitUrlWithTrailingPunctuation(rawMatch) {
    let url = String(rawMatch || "");
    let trailing = "";
    while (url.length > 0 && /[.,!?;:)'"\]]$/.test(url)) {
        const ch = url.slice(-1);
        if (ch === ")" && (url.match(/\(/g) || []).length >= (url.match(/\)/g) || []).length) {
            break;
        }
        trailing = ch + trailing;
        url = url.slice(0, -1);
    }
    return { url, trailing };
}

function parseYouTubeStartSeconds(rawTime) {
    const val = String(rawTime || "").trim();
    if (!val) return 0;
    if (/^\d+$/.test(val)) return Number(val);
    let total = 0;
    const h = val.match(/(\d+)h/i);
    const m = val.match(/(\d+)m/i);
    const s = val.match(/(\d+)s/i);
    if (h) total += Number(h[1]) * 3600;
    if (m) total += Number(m[1]) * 60;
    if (s) total += Number(s[1]);
    return total;
}

function parseVideoEmbedInfo(rawUrl) {
    const clean = String(rawUrl || "").trim();
    if (!/^https?:\/\//i.test(clean)) return null;

    let parsed;
    try {
        parsed = new URL(clean);
    } catch {
        return null;
    }
    if (!["http:", "https:"].includes(parsed.protocol)) return null;

    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const path = parsed.pathname;

    // 1. YouTube (watch, youtu.be, shorts, live, embed)
    if (host === "youtu.be" || host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
        let videoId = "";
        if (host === "youtu.be") {
            videoId = path.replace(/^\/+/, "").split("/")[0] || "";
        } else if (path === "/watch") {
            videoId = parsed.searchParams.get("v") || "";
        } else {
            const m = path.match(/^\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{6,})/);
            if (m) videoId = m[1];
        }
        if (/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
            const startSec = parseYouTubeStartSeconds(parsed.searchParams.get("t") || parsed.searchParams.get("start"));
            const embedUrl = startSec > 0
                ? `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?start=${startSec}`
                : `https://www.youtube.com/embed/${encodeURIComponent(videoId)}`;
            return {
                type: "youtube",
                label: "▶️ YouTube 영상 바로보기",
                embedUrl,
                originalUrl: clean
            };
        }
    }

    // 2. SOOP VOD / Catch / Clip
    if (host === "vod.sooplive.co.kr" || host === "vod.sooplive.com" || host === "vod.afreecatv.com") {
        const m = path.match(/\/(?:player|ST)\/(\d+)/i);
        if (m) {
            const vodHost = host === "vod.afreecatv.com" ? "vod.sooplive.co.kr" : parsed.hostname;
            return {
                type: "soop_vod",
                label: "🎬 SOOP VOD 바로보기",
                embedUrl: `https://${vodHost}/player/${encodeURIComponent(m[1])}/embed`,
                originalUrl: clean
            };
        }
    }

    // 3. SOOP Live (play.sooplive.co.kr/{bjId}/{broadNo})
    if (host === "play.sooplive.co.kr" || host === "play.sooplive.com") {
        const m = path.match(/^\/([^/]+)\/(\d+)/);
        if (m) {
            return {
                type: "soop_live",
                label: "📡 SOOP 생방송 바로보기",
                embedUrl: `https://${parsed.hostname}/${encodeURIComponent(m[1])}/${encodeURIComponent(m[2])}/embed`,
                originalUrl: clean
            };
        }
    }

    // 4. 치지직 (chzzk.naver.com/clips/{id} 또는 /video/{id})
    if (host === "chzzk.naver.com") {
        const clipMatch = path.match(/^\/clips\/([A-Za-z0-9_-]+)/);
        if (clipMatch) {
            return {
                type: "chzzk",
                label: "🎬 치지직 클립 바로보기",
                embedUrl: `https://chzzk.naver.com/embed/clip/${encodeURIComponent(clipMatch[1])}`,
                originalUrl: clean
            };
        }
        const vidMatch = path.match(/^\/video\/(\d+)/);
        if (vidMatch) {
            return {
                type: "chzzk",
                label: "🎬 치지직 영상 바로보기",
                embedUrl: `https://chzzk.naver.com/embed/video/${encodeURIComponent(vidMatch[1])}`,
                originalUrl: clean
            };
        }
    }

    // 5. Twitch Clips
    if (host === "clips.twitch.tv" || host === "twitch.tv") {
        let slug = "";
        if (host === "clips.twitch.tv") {
            slug = path.replace(/^\/+/, "").split("/")[0] || "";
        } else {
            const m = path.match(/^\/[^/]+\/clip\/([A-Za-z0-9_-]+)/);
            if (m) slug = m[1];
        }
        const parentHost = window.location.hostname || "localhost";
        if (slug) {
            return {
                type: "twitch",
                label: "🎬 트위치 클립 바로보기",
                embedUrl: `https://clips.twitch.tv/embed?clip=${encodeURIComponent(slug)}&parent=${encodeURIComponent(parentHost)}`,
                originalUrl: clean
            };
        }
    }

    // 6. 직접 동영상 파일 (.mp4, .webm, .mov, .m4v, .ogv)
    if (/\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(path)) {
        return {
            type: "direct_video",
            label: "🎥 동영상 바로보기",
            embedUrl: clean,
            originalUrl: clean
        };
    }

    return {
        type: "link",
        label: "🔗 링크 바로가기",
        embedUrl: "",
        originalUrl: clean
    };
}

function createAutoLinkElement(url, labelText = "") {
    const a = document.createElement("a");
    a.className = "auto-link";
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = labelText || url;
    return a;
}

function createVideoEmbedCard(videoInfo) {
    const card = document.createElement("div");
    card.className = "auto-video-card";

    const bar = document.createElement("div");
    bar.className = "auto-video-bar";

    const title = document.createElement("span");
    title.textContent = videoInfo.label || "🎬 영상 바로보기";

    const ext = document.createElement("a");
    ext.className = "auto-video-ext";
    ext.href = videoInfo.originalUrl;
    ext.target = "_blank";
    ext.rel = "noopener noreferrer";
    ext.textContent = "새 창에서 열기 ↗";

    bar.append(title, ext);

    const frame = document.createElement("div");
    frame.className = "auto-video-frame";

    if (videoInfo.type === "direct_video") {
        const video = document.createElement("video");
        video.controls = true;
        video.playsInline = true;
        video.preload = "metadata";
        video.src = videoInfo.embedUrl;
        frame.appendChild(video);
    } else {
        const iframe = document.createElement("iframe");
        iframe.src = videoInfo.embedUrl;
        iframe.title = videoInfo.label || "동영상 플레이어";
        iframe.loading = "lazy";
        iframe.allowFullscreen = true;
        iframe.setAttribute("allow", "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen");
        iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
        frame.appendChild(iframe);
    }

    card.append(bar, frame);
    return card;
}

function appendAutoLinkedTextNodes(parentEl, text, embeddedUrls) {
    const str = String(text || "");
    if (!str) return;
    let lastIndex = 0;
    URL_MATCH_REGEX.lastIndex = 0;
    let match;
    while ((match = URL_MATCH_REGEX.exec(str)) !== null) {
        if (match.index > lastIndex) {
            parentEl.appendChild(document.createTextNode(str.slice(lastIndex, match.index)));
        }
        const { url, trailing } = splitUrlWithTrailingPunctuation(match[0]);
        if (url && /^https?:\/\//i.test(url)) {
            parentEl.appendChild(createAutoLinkElement(url));
            const info = parseVideoEmbedInfo(url);
            if (info && info.type !== "link" && embeddedUrls && !embeddedUrls.has(info.embedUrl)) {
                embeddedUrls.add(info.embedUrl);
            }
        } else {
            parentEl.appendChild(document.createTextNode(match[0]));
        }
        if (trailing) {
            parentEl.appendChild(document.createTextNode(trailing));
        }
        lastIndex = match.index + match[0].length;
    }
    if (lastIndex < str.length) {
        parentEl.appendChild(document.createTextNode(str.slice(lastIndex)));
    }
}

function renderAutoLinkedTextInto(container, plainText, { allowVideoEmbed = true } = {}) {
    if (!container) return;
    container.innerHTML = "";
    const text = String(plainText || "");
    if (!text) return;

    const embeddedOrder = [];
    const seenEmbeds = new Set();
    const str = text;
    let lastIndex = 0;
    URL_MATCH_REGEX.lastIndex = 0;
    let match;

    while ((match = URL_MATCH_REGEX.exec(str)) !== null) {
        if (match.index > lastIndex) {
            container.appendChild(document.createTextNode(str.slice(lastIndex, match.index)));
        }
        const { url, trailing } = splitUrlWithTrailingPunctuation(match[0]);
        if (url && /^https?:\/\//i.test(url)) {
            container.appendChild(createAutoLinkElement(url));
            if (allowVideoEmbed) {
                const info = parseVideoEmbedInfo(url);
                if (info && info.type !== "link" && !seenEmbeds.has(info.embedUrl)) {
                    seenEmbeds.add(info.embedUrl);
                    embeddedOrder.push(info);
                }
            }
        } else {
            container.appendChild(document.createTextNode(match[0]));
        }
        if (trailing) {
            container.appendChild(document.createTextNode(trailing));
        }
        lastIndex = match.index + match[0].length;
    }
    if (lastIndex < str.length) {
        container.appendChild(document.createTextNode(str.slice(lastIndex)));
    }

    embeddedOrder.forEach((info) => {
        container.appendChild(createVideoEmbedCard(info));
    });
}

function enhanceRichHtmlWithMedia(container, { allowVideoEmbed = true } = {}) {
    if (!container) return;

    // 1. 일반 텍스트 노드 안의 URL을 클릭 가능한 링크로 변환
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    let curr;
    while ((curr = walker.nextNode())) {
        const parentTag = curr.parentElement?.tagName?.toUpperCase() || "";
        if (["A", "SCRIPT", "STYLE", "CODE", "PRE", "TEXTAREA", "IFRAME", "VIDEO"].includes(parentTag)) continue;
        if (curr.textContent && /https?:\/\//i.test(curr.textContent)) {
            textNodes.push(curr);
        }
    }
    textNodes.forEach((tNode) => {
        const frag = document.createDocumentFragment();
        appendAutoLinkedTextNodes(frag, tNode.textContent, null);
        tNode.parentNode?.replaceChild(frag, tNode);
    });

    // 2. 모든 링크에 새 창 속성·스타일 부여 및 영상 링크면 바로보기 플레이어 삽입
    const seenEmbeds = new Set();
    const anchors = Array.from(container.querySelectorAll("a[href]"));
    anchors.forEach((a) => {
        const href = (a.getAttribute("href") || "").trim();
        if (!/^https?:\/\//i.test(href)) return;
        a.classList.add("auto-link");
        a.setAttribute("target", "_blank");
        a.setAttribute("rel", "noopener noreferrer");

        if (!allowVideoEmbed) return;
        const info = parseVideoEmbedInfo(href);
        if (!info || info.type === "link" || seenEmbeds.has(info.embedUrl)) return;
        seenEmbeds.add(info.embedUrl);

        const embedCard = createVideoEmbedCard(info);
        const hostCard = a.closest(".jb-embedded-card");
        if (hostCard) {
            hostCard.appendChild(embedCard);
        } else {
            const blockHost = a.closest("p, div, li, blockquote");
            if (blockHost && blockHost.parentNode && blockHost !== container) {
                blockHost.parentNode.insertBefore(embedCard, blockHost.nextSibling);
            } else if (a.parentNode) {
                a.parentNode.insertBefore(embedCard, a.nextSibling);
            }
        }
    });
}

function openNoticeDetail(notice) {
    document.getElementById("noticeDetailTitle").textContent = notice.title;
    document.getElementById("noticeDetailDate").textContent = `작성일: ${notice.date}`;
    const contentEl = document.getElementById("noticeDetailContent");
    contentEl.style.whiteSpace = "pre-wrap";
    renderAutoLinkedTextInto(contentEl, notice.content || "", { allowVideoEmbed: true });
    document.getElementById("noticeDetailModal").hidden = false;
}

function closeNoticeDetailModal() {
    const contentEl = document.getElementById("noticeDetailContent");
    if (contentEl) contentEl.innerHTML = "";
    document.getElementById("noticeDetailModal").hidden = true;
}

document.getElementById("closeNoticeDetailModal").addEventListener("click", closeNoticeDetailModal);
document.getElementById("noticeDetailCloseBtn").addEventListener("click", closeNoticeDetailModal);

function openNoticeModal(notice = null) {
    if (!isAdmin) {
        showToast("관리자 로그인 후 공지사항을 작성할 수 있습니다.");
        return;
    }
    editingNoticeId = notice ? notice.id : null;
    document.getElementById("noticeModalTitle").textContent = notice ? "공지사항 수정" : "공지사항 작성";
    document.getElementById("noticeTitleInput").value = notice ? notice.title : "";
    document.getElementById("noticeDateInput").value = notice ? notice.date : formatShortDate(today);
    document.getElementById("noticeContentInput").value = notice ? notice.content : "";
    document.getElementById("noticePinnedInput").checked = notice ? Boolean(notice.isPinned) : false;
    document.getElementById("noticeModal").hidden = false;
}

function closeNoticeModal() {
    document.getElementById("noticeModal").hidden = true;
    editingNoticeId = null;
}

document.getElementById("addNoticeButton").addEventListener("click", () => openNoticeModal(null));
document.getElementById("homeAddNoticeBtn").addEventListener("click", () => openNoticeModal(null));
document.getElementById("closeNoticeModal").addEventListener("click", closeNoticeModal);

document.getElementById("noticeForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isAdmin) return;

    const title = document.getElementById("noticeTitleInput").value.trim();
    const date = document.getElementById("noticeDateInput").value.trim();
    const content = document.getElementById("noticeContentInput").value.trim();
    const isPinned = document.getElementById("noticePinnedInput").checked;

    if (!title || !date || !content) return;

    if (editingNoticeId !== null) {
        if (isSupabaseConnected && supabaseClient) {
            const { error } = await supabaseClient
                .from("notices")
                .update({ title, display_date: date, content, is_pinned: isPinned })
                .eq("id", editingNoticeId);
            if (error) {
                console.error("Supabase 공지 수정 오류:", error);
                showToast("서버 공지 수정 중 오류가 발생했습니다.");
                return;
            }
        }
        const target = notices.find((n) => n.id === editingNoticeId);
        if (target) {
            target.title = title;
            target.date = date;
            target.content = content;
            target.isPinned = isPinned;
        }
    } else {
        const createdAt = new Date().toISOString();
        let newId = Date.now();
        if (isSupabaseConnected && supabaseClient) {
            const { data, error } = await supabaseClient
                .from("notices")
                .insert({ title, display_date: date, content, is_pinned: isPinned, created_at: createdAt })
                .select()
                .single();
            if (error) {
                console.error("Supabase 공지 저장 오류:", error);
                showToast("서버 공지 저장 중 오류가 발생했습니다.");
                return;
            }
            if (data) newId = data.id;
        }
        notices.unshift({ id: newId, title, date, content, isPinned, createdAt });
    }

    saveLocal(NOTICE_KEY, notices);
    renderNotices();
    closeNoticeModal();
    showToast("공지사항이 저장되었습니다.");
});

async function deleteNotice(id) {
    if (!isAdmin) return;
    if (!confirm("이 공지사항을 삭제할까요?")) return;

    if (isSupabaseConnected && supabaseClient) {
        const { error } = await supabaseClient.from("notices").delete().eq("id", id);
        if (error) {
            console.error("Supabase 공지 삭제 오류:", error);
            showToast("서버 공지 삭제 중 오류가 발생했습니다.");
            return;
        }
    }

    notices = notices.filter((n) => n.id !== id);
    saveLocal(NOTICE_KEY, notices);

    renderNotices();
    showToast("공지사항이 삭제되었습니다.");
}

/* ==============================
   11. 실시간 방송 현황 & SOOP 연동
============================== */

const STATUS_PRESETS = {
    live: {
        badge: "방송 중",
        headline: "지금 방송 중이에요! ♡",
        message: "제리츄 방송국으로 놀러오세요!"
    },
    preparing: {
        badge: "방송 준비 중",
        headline: "방송 준비 중이에요!",
        message: "조금만 기다려주세요! ♡"
    },
    offline: {
        badge: "방송 종료",
        headline: "오늘 방송은 종료되었어요",
        message: "다음 방송 일정표를 확인해 주세요! 💤"
    },
    none: {
        badge: "방송 일정 없음",
        headline: "예정된 방송 일정이 없어요",
        message: "푹 쉬고 있는 제리츄를 기다려주세요! ☁️"
    }
};

function applyLiveCardUI(statusKey, headline, message, subInfoText = "", liveMeta = {}) {
    const card = document.getElementById("liveStatusCard");
    const badge = document.getElementById("liveStateBadge");
    const statusEl = document.getElementById("liveStatus");
    const msgEl = document.getElementById("liveMessage");
    const subEl = document.getElementById("liveSubInfo");
    const soopBtn = document.getElementById("soopStationButton");
    const navSoop = document.getElementById("navSoopLink");
    const characterWrap = document.getElementById("characterWrap");
    const previewWrap = document.getElementById("livePreviewWrap");
    const previewImg = document.getElementById("livePreviewImage");
    const previewTitle = document.getElementById("livePreviewTitle");
    const viewerBadge = document.getElementById("livePreviewViewerBadge");

    const preset = STATUS_PRESETS[statusKey] || STATUS_PRESETS.preparing;

    card.classList.remove("status-live", "status-preparing", "status-offline", "status-none");
    card.classList.add(`status-${statusKey}`);

    badge.textContent = preset.badge;
    statusEl.textContent = headline || preset.headline;
    msgEl.textContent = message || preset.message;
    subEl.textContent = subInfoText;

    const baseStationUrl = liveMeta.stationUrl || liveConfig.stationUrl ||
        (liveConfig.soopBjId ? `https://ch.sooplive.com/${encodeURIComponent(liveConfig.soopBjId)}` : "https://www.sooplive.com/");
    const targetUrl = (statusKey === "live" && liveMeta.liveUrl) ? liveMeta.liveUrl : baseStationUrl;
    soopBtn.href = targetUrl;
    if (navSoop) navSoop.href = baseStationUrl;

    const isLive = statusKey === "live";
    if (characterWrap) characterWrap.hidden = isLive;
    if (previewWrap) {
        previewWrap.hidden = !isLive;
        if (isLive) {
            previewWrap.href = liveMeta.liveUrl || targetUrl;
            const resolvedPreview = liveConfig.previewUrl || liveMeta.thumbnailUrl || "assets/79121791738145771.png";
            if (previewImg) {
                previewImg.dataset.fallbackUsed = "";
                const withLiveBust = ((resolvedPreview.includes("liveimg.sooplive.com") || resolvedPreview.includes("liveimg.sooplive.co.kr")) && !resolvedPreview.includes("?"))
                    ? `${resolvedPreview}?t=${Math.floor(Date.now() / 30000)}`
                    : resolvedPreview;
                previewImg.src = withLiveBust;
            }
            if (previewTitle) {
                previewTitle.textContent = liveMeta.title || message || headline || "제리츄 방송 중!";
            }
            if (viewerBadge) {
                if (liveMeta.viewers !== null && liveMeta.viewers !== undefined && liveMeta.viewers !== "") {
                    viewerBadge.hidden = false;
                    viewerBadge.textContent = `${Number(liveMeta.viewers).toLocaleString("ko-KR")}명 시청 중`;
                } else {
                    viewerBadge.hidden = true;
                }
            }
        }
    }
}

function normalizeClientThumbUrl(rawThumb, broadNo = "") {
    const thumb = typeof rawThumb === "string" ? rawThumb.trim() : "";
    if (thumb.startsWith("//")) return `https:${thumb}`;
    if (thumb.startsWith("http://") || thumb.startsWith("https://")) return thumb;
    return broadNo ? `https://liveimg.sooplive.com/m/${broadNo}` : "";
}

async function checkSoopLiveStatus(bjId) {
    const resolvedBjId = (bjId || soopServerConfig?.bjId || DEFAULT_SOOP_BJ_ID).trim();
    const liveProxyUrl = getSoopLiveProxyUrl();

    if (liveProxyUrl) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
            const query = resolvedBjId ? `?bjId=${encodeURIComponent(resolvedBjId)}` : "";
            const res = await fetch(`${liveProxyUrl}${query}`, {
                cache: "no-store",
                signal: controller.signal
            });
            clearTimeout(timer);
            const contentType = res.headers.get("content-type") || "";
            if (res.ok && contentType.includes("application/json")) {
                const payload = await res.json();
                if (payload?.ok) {
                    const broadNo = payload.broad_no || payload.broadNo || null;
                    const resolvedUserId = payload.user_id || payload.bjId || resolvedBjId;
                    return {
                        isLive: Boolean(payload.isLive),
                        broadNo,
                        title: payload.broad_title || payload.title || "제리츄 방송 진행 중!",
                        thumbnailUrl: normalizeClientThumbUrl(payload.broad_thumb || payload.thumbnailUrl, broadNo),
                        viewers: payload.total_view_cnt ?? payload.viewers ?? null,
                        broadStart: payload.broad_start || payload.broadStart || "",
                        stationUrl: payload.stationUrl || (resolvedUserId ? `https://ch.sooplive.co.kr/${encodeURIComponent(resolvedUserId)}` : ""),
                        liveUrl: payload.liveUrl || "",
                        bjId: resolvedUserId,
                        userNick: payload.user_nick || ""
                    };
                }
            }
        } catch {
            clearTimeout(timer);
        }
    }

    if (!resolvedBjId) return null;
    for (const host of ["chapi.sooplive.com", "chapi.sooplive.co.kr"]) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        try {
            const res = await fetch(`https://${host}/api/${encodeURIComponent(resolvedBjId)}/station`, {
                signal: controller.signal
            });
            clearTimeout(timer);
            if (!res.ok) continue;
            const data = await res.json();
            if (data && data.broad && data.broad.broad_no) {
                return {
                    isLive: true,
                    broadNo: data.broad.broad_no,
                    title: data.broad.broad_title || "제리츄 방송 진행 중!",
                    thumbnailUrl: `https://liveimg.sooplive.com/m/${data.broad.broad_no}`,
                    viewers: data.broad.current_sum_viewer || null,
                    bjId: resolvedBjId,
                    stationUrl: `https://ch.sooplive.com/${encodeURIComponent(resolvedBjId)}`,
                    liveUrl: `https://play.sooplive.com/${encodeURIComponent(resolvedBjId)}/${encodeURIComponent(data.broad.broad_no)}`
                };
            }
            return { isLive: false, bjId: resolvedBjId, stationUrl: `https://ch.sooplive.com/${encodeURIComponent(resolvedBjId)}` };
        } catch {
            clearTimeout(timer);
        }
    }
    return null;
}

async function refreshLiveStatus() {
    const activeBjId = (liveConfig.soopBjId || soopServerConfig?.bjId || DEFAULT_SOOP_BJ_ID).trim();
    if (liveConfig.mode === "auto" && (activeBjId || soopServerConfig?.configured)) {
        const soopResult = await checkSoopLiveStatus(activeBjId);
        const displayBjId = soopResult?.userNick || soopResult?.bjId || activeBjId || "제리츄";
        if (soopResult?.stationUrl && (!liveConfig.stationUrl || liveConfig.stationUrl === "https://www.sooplive.co.kr/")) {
            liveConfig.stationUrl = soopResult.stationUrl;
        }
        if (soopResult?.isLive) {
            const subText = soopResult.broadStart
                ? `SOOP LIVE (${displayBjId}) · ${soopResult.broadStart} 시작`
                : `SOOP LIVE 감지 (${displayBjId})`;
            applyLiveCardUI(
                "live",
                "지금 방송 중이에요! ♡",
                soopResult.title,
                subText,
                {
                    title: soopResult.title,
                    thumbnailUrl: soopResult.thumbnailUrl,
                    viewers: soopResult.viewers,
                    liveUrl: soopResult.liveUrl,
                    stationUrl: soopResult.stationUrl
                }
            );
            return;
        }
        if (soopResult && !soopResult.isLive) {
            const todaySched = schedules[dateKey(today)];
            if (todaySched && (todaySched.type === "rest" || todaySched.type === "none")) {
                applyLiveCardUI("none", STATUS_PRESETS.none.headline, STATUS_PRESETS.none.message, "오늘 휴방/일정 없음", {
                    stationUrl: soopResult.stationUrl
                });
            } else {
                applyLiveCardUI("offline", STATUS_PRESETS.offline.headline, STATUS_PRESETS.offline.message, `SOOP (${displayBjId})`, {
                    stationUrl: soopResult.stationUrl
                });
            }
            return;
        }
    }

    applyLiveCardUI(
        liveConfig.status || "preparing",
        liveConfig.headline,
        liveConfig.message,
        liveConfig.soopBjId ? `SOOP ID: ${liveConfig.soopBjId}` : "",
        { title: liveConfig.message || liveConfig.headline }
    );
}

document.getElementById("editLiveButton").addEventListener("click", () => {
    if (!isAdmin) return;
    document.getElementById("liveModeInput").value = liveConfig.mode || "manual";
    document.getElementById("liveStatusInput").value = liveConfig.status || "preparing";
    document.getElementById("liveHeadlineInput").value = liveConfig.headline || "";
    document.getElementById("liveMessageInput").value = liveConfig.message || "";
    document.getElementById("liveSoopIdInput").value = liveConfig.soopBjId || "";
    document.getElementById("liveStationUrlInput").value = liveConfig.stationUrl || "https://www.sooplive.co.kr/";
    document.getElementById("livePreviewUrlInput").value = liveConfig.previewUrl || "";
    document.getElementById("liveModal").hidden = false;
});

document.getElementById("closeLiveModal").addEventListener("click", () => {
    document.getElementById("liveModal").hidden = true;
});

document.getElementById("liveStatusInput").addEventListener("change", (event) => {
    const preset = STATUS_PRESETS[event.target.value];
    if (preset) {
        document.getElementById("liveHeadlineInput").value = preset.headline;
        document.getElementById("liveMessageInput").value = preset.message;
    }
});

document.getElementById("liveForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isAdmin) return;

    const status = document.getElementById("liveStatusInput").value;
    const preset = STATUS_PRESETS[status] || STATUS_PRESETS.preparing;

    liveConfig = {
        mode: document.getElementById("liveModeInput").value,
        manualModeLocked: document.getElementById("liveModeInput").value === "manual",
        status,
        headline: document.getElementById("liveHeadlineInput").value.trim() || preset.headline,
        message: document.getElementById("liveMessageInput").value.trim() || preset.message,
        soopBjId: document.getElementById("liveSoopIdInput").value.trim() || DEFAULT_SOOP_BJ_ID,
        stationUrl: document.getElementById("liveStationUrlInput").value.trim() || `https://ch.sooplive.com/${DEFAULT_SOOP_BJ_ID}`,
        previewUrl: document.getElementById("livePreviewUrlInput").value.trim()
    };

    saveLocal(LIVE_KEY, liveConfig);

    if (isSupabaseConnected && supabaseClient) {
        const payload = {
            id: 1,
            mode: liveConfig.mode,
            status: liveConfig.status,
            headline: liveConfig.headline,
            message: liveConfig.message,
            soop_bj_id: liveConfig.soopBjId,
            station_url: liveConfig.stationUrl,
            preview_url: liveConfig.previewUrl,
            updated_at: new Date().toISOString()
        };
        const { error } = await supabaseClient.from("broadcast_status").upsert(payload, { onConflict: "id" });
        if (error) {
            delete payload.preview_url;
            await supabaseClient.from("broadcast_status").upsert(payload, { onConflict: "id" });
        }
    }

    document.getElementById("liveModal").hidden = true;
    await refreshLiveStatus();
    showToast("실시간 방송 현황이 저장되었습니다.");
});

/* ==============================
   12. 페이지 이동
============================== */

const pages = {
    home: document.getElementById("homePage"),
    schedule: document.getElementById("schedulePage"),
    apply: document.getElementById("applyPage"),
    fanart: document.getElementById("fanartPage"),
    notice: document.getElementById("noticePage"),
    karma: document.getElementById("karmaPage"),
    login: document.getElementById("loginPage")
};

function updateEmbedFullPcLink(activePage = "home") {
    const fullPcBtn = document.getElementById("openFullPcBtn");
    if (!fullPcBtn) return;
    fullPcBtn.hidden = !isEmbedMode;
    if (!isEmbedMode) return;

    const cleanParams = new URLSearchParams(window.location.search);
    cleanParams.delete("embed");
    cleanParams.delete("popup");
    const queryStr = cleanParams.toString();
    const hashStr = activePage && activePage !== "home" ? `#${activePage}` : "";
    fullPcBtn.href = `${window.location.origin}${window.location.pathname}${queryStr ? `?${queryStr}` : ""}${hashStr}`;
}

function initEmbedMode() {
    if (!isEmbedMode) return;
    document.body.classList.add("is-embed");
    if (isEmbedScheduleOnly) {
        document.body.classList.add("is-embed-schedule");
    }
    updateEmbedFullPcLink(isEmbedScheduleOnly ? "schedule" : getInitialPageFromUrl());
}

function showPage(pageName, updateHash = true) {
    if (isEmbedScheduleOnly) {
        pageName = "schedule";
    }
    if (!pages[pageName]) return;
    Object.entries(pages).forEach(([name, element]) => {
        if (element) {
            element.hidden = name !== pageName;
        }
    });

    document.querySelectorAll("[data-page]").forEach((link) => {
        link.classList.toggle("active", link.dataset.page === pageName);
    });

    if (pageName === "apply") {
        setApplyPageMode("list");
    }
    if (pageName === "fanart") {
        loadSoopFanarts();
    }
    if (pageName === "karma") {
        renderKarmaPage();
    }

    updateEmbedFullPcLink(pageName);

    if (updateHash && window.history?.replaceState) {
        const nextHash = pageName === "home" ? "" : `#${pageName}`;
        const nextUrl = `${window.location.pathname}${window.location.search}${nextHash}`;
        window.history.replaceState(null, "", nextUrl);
    }

    if (!isEmbedMode) {
        window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
        window.scrollTo({ top: 0 });
    }
}

function getInitialPageFromUrl() {
    if (isEmbedScheduleOnly) return "schedule";
    const queryPage = new URLSearchParams(window.location.search).get("page");
    if (queryPage && pages[queryPage]) return queryPage;
    const hashPage = window.location.hash.replace(/^#/, "");
    if (hashPage && pages[hashPage]) return hashPage;
    return "home";
}

window.addEventListener("hashchange", () => {
    const hashPage = window.location.hash.replace(/^#/, "") || "home";
    if (pages[hashPage]) {
        showPage(hashPage, false);
    }
});

document.querySelectorAll("[data-page]").forEach((element) => {
    element.addEventListener("click", (event) => {
        event.preventDefault();
        showPage(element.dataset.page);
    });
});

/* ==============================
   13. 신청란 (등록, 관리자 목록 & 주제별 랜덤 뽑기)
============================== */

let applicationCategoryFilter = "all";
const drawnApplicationIds = new Set();
let pickedApplicationId = null;
let randomRollTimer = null;

const JEYBOT_CATEGORIES = ["제이봤", "사연/플리", "종겜츄", "콘텐츠츄", "무섭츄"];
const SECRET_JEYBOT_CATEGORIES = new Set(["사연/플리", "무섭츄"]);

function isSecretCategory(category) {
    return SECRET_JEYBOT_CATEGORIES.has(String(category || ""));
}

function canViewApplication(app) {
    if (!app || !isSecretCategory(app.category)) return true;
    if (isOwner) return true;
    if (app.authorId && currentMember?.id && app.authorId === currentMember.id) return true;
    const postNick = (app.name || "").trim().toLowerCase();
    const candidates = [
        getMemberDisplayNickname(currentMember),
        currentMember?.nickname,
        soopUser?.nickname
    ].map((v) => String(v || "").trim().toLowerCase()).filter(Boolean);
    return Boolean(postNick) && candidates.includes(postNick);
}

function getVisibleApplications() {
    return applications.filter(canViewApplication);
}

function getFilteredApplications() {
    const visible = getVisibleApplications();
    if (applicationCategoryFilter === "all") return visible;
    return visible.filter((app) => (app.category || "제이봤") === applicationCategoryFilter);
}

function getAppIdentifier(app, fallbackIndex) {
    return app.id ?? `${app.name}_${app.title}_${fallbackIndex}`;
}

function updateApplicationCategoryButtons() {
    const pageGroup = document.getElementById("applicationCategoryGroup");
    const modalGroup = document.getElementById("modalCategoryGroup");
    const visible = getVisibleApplications();

    const categoryNames = ["all", ...JEYBOT_CATEGORIES];
    const baseLabels = {
        all: "전체",
        제이봤: "제이봤",
        "사연/플리": "사연/플리",
        종겜츄: "종겜츄",
        콘텐츠츄: "콘텐츠츄",
        무섭츄: "무섭츄"
    };

    categoryNames.forEach((cat) => {
        const count = cat === "all"
            ? visible.length
            : visible.filter((a) => (a.category || "제이봤") === cat).length;

        const pageBtn = pageGroup?.querySelector(`[data-app-category="${cat}"]`);
        if (pageBtn) {
            pageBtn.textContent = `${baseLabels[cat]} (${count})`;
            pageBtn.classList.toggle("active", applicationCategoryFilter === cat);
        }

        const modalBtn = modalGroup?.querySelector(`[data-draw-category="${cat}"]`);
        if (modalBtn) {
            modalBtn.textContent = `${baseLabels[cat]} (${count})`;
            modalBtn.classList.toggle("active", applicationCategoryFilter === cat);
        }
    });

    updateDrawPoolStatus();
}

function getAvailableDrawPool() {
    const filtered = getFilteredApplications();
    const excludeDrawn = document.getElementById("excludeDrawnCheckbox")?.checked;
    if (!excludeDrawn) return filtered;
    return filtered.filter((app) => {
        const idx = applications.indexOf(app);
        return !drawnApplicationIds.has(getAppIdentifier(app, idx));
    });
}

function updateDrawPoolStatus() {
    const statusEl = document.getElementById("drawPoolStatusText");
    if (!statusEl) return;
    const total = getFilteredApplications().length;
    const available = getAvailableDrawPool().length;
    const topicLabel = applicationCategoryFilter === "all" ? "전체" : applicationCategoryFilter;
    statusEl.textContent = `[${topicLabel}] 추첨 가능: ${available}건 / 전체 ${total}건`;
}

function updateResetDrawnButton() {
    const resetBtn = document.getElementById("resetDrawnPoolButton");
    if (!resetBtn) return;
    resetBtn.hidden = drawnApplicationIds.size === 0;
}

function showDrawIdleState() {
    const idleBox = document.getElementById("randomDrawIdleBox");
    const resultBox = document.getElementById("randomPickResultBox");
    const pickBtn = document.getElementById("randomPickButton");
    const deleteBtn = document.getElementById("deletePickedButton");
    if (idleBox) idleBox.hidden = false;
    if (resultBox) resultBox.hidden = true;
    if (pickBtn) {
        pickBtn.disabled = false;
        pickBtn.textContent = "🎲 뽑기 시작!";
    }
    if (deleteBtn) deleteBtn.hidden = true;
}

function showPickedResult(app, isRolling = false) {
    const idleBox = document.getElementById("randomDrawIdleBox");
    const box = document.getElementById("randomPickResultBox");
    if (!box || !app) return;

    if (idleBox) idleBox.hidden = true;
    box.hidden = false;
    box.classList.toggle("is-rolling", isRolling);

    const badgeLabel = document.getElementById("randomPickBadgeLabel");
    if (badgeLabel) {
        badgeLabel.textContent = isRolling ? "🎲 두근두근 추첨 중..." : "✨ 랜덤 뽑기 당첨!";
    }

    document.getElementById("pickedCategoryBadge").textContent = app.category || "제이봤";
    document.getElementById("pickedAuthorDate").textContent = `${app.name} · ${app.date}`;
    document.getElementById("pickedTitle").textContent = app.title;
    const pickedContentEl = document.getElementById("pickedContent");
    if (isRolling) {
        pickedContentEl.textContent = app.content || "";
    } else if (app.contentHtml) {
        pickedContentEl.innerHTML = "";
        pickedContentEl.style.whiteSpace = "normal";
        const tpl = document.createElement("template");
        tpl.innerHTML = app.contentHtml;
        Array.from(tpl.content.childNodes).forEach((child) => {
            pickedContentEl.appendChild(sanitizeJeybotNode(child));
        });
        enhanceRichHtmlWithMedia(pickedContentEl, { allowVideoEmbed: true });
    } else {
        pickedContentEl.style.whiteSpace = "pre-wrap";
        renderAutoLinkedTextInto(pickedContentEl, app.content || "", { allowVideoEmbed: true });
    }

    const pickBtn = document.getElementById("randomPickButton");
    const deleteBtn = document.getElementById("deletePickedButton");
    if (pickBtn) {
        pickBtn.disabled = isRolling;
        pickBtn.textContent = isRolling ? "추첨 중..." : "🎲 다시 뽑기";
    }
    if (deleteBtn) {
        deleteBtn.hidden = isRolling;
        deleteBtn.disabled = isRolling;
    }
}

async function deleteApplicationItem(targetApp, fallbackIndex) {
    const isSecret = isSecretCategory(targetApp?.category);
    const canDeleteSecret = isSecret && (isOwner || canViewApplication(targetApp));
    if (!isAdmin && !canDeleteSecret) return;
    if (isSecret && !isOwner && !canViewApplication(targetApp)) {
        showToast(`🔒 ${targetApp.category} 글은 작성자 본인과 운영자만 삭제할 수 있습니다.`);
        return;
    }
    if (!confirm("이 신청 내역을 삭제할까요?")) return;

    const targetId = getAppIdentifier(targetApp, fallbackIndex);
    if (isSupabaseConnected && supabaseClient && targetApp.id) {
        const { error } = await supabaseClient.from("applications").delete().eq("id", targetApp.id);
        if (error) {
            console.error("Supabase 제이봤 삭제 오류:", error);
            showToast("서버 게시글 삭제 중 오류가 발생했습니다.");
            return;
        }
    }

    const idx = applications.findIndex((item, i) => getAppIdentifier(item, i) === targetId);
    if (idx !== -1) {
        applications.splice(idx, 1);
    }

    drawnApplicationIds.delete(targetId);
    if (pickedApplicationId === targetId) {
        pickedApplicationId = null;
        showDrawIdleState();
    }

    saveLocal(APPLY_KEY, applications);
    renderApplications();
    showToast("신청 내역이 삭제되었습니다.");
}

function openRandomDrawModal() {
    if (!isAdmin) {
        showToast("관리자 로그인 후 랜덤 뽑기를 사용할 수 있습니다.");
        return;
    }
    updateApplicationCategoryButtons();
    updateResetDrawnButton();

    if (pickedApplicationId) {
        const idx = applications.findIndex((item, i) => getAppIdentifier(item, i) === pickedApplicationId);
        if (idx !== -1) {
            showPickedResult(applications[idx], false);
        } else {
            pickedApplicationId = null;
            showDrawIdleState();
        }
    } else {
        showDrawIdleState();
    }

    document.getElementById("randomDrawModal").hidden = false;
}

function closeRandomDrawModal() {
    if (randomRollTimer) {
        clearInterval(randomRollTimer);
        randomRollTimer = null;
    }
    const pickedContentEl = document.getElementById("pickedContent");
    if (pickedContentEl) pickedContentEl.innerHTML = "";
    document.getElementById("randomDrawModal").hidden = true;
}

function pickRandomApplication() {
    if (!isAdmin) {
        showToast("관리자 로그인 후 랜덤 뽑기를 사용할 수 있습니다.");
        return;
    }

    const filtered = getFilteredApplications();
    if (filtered.length === 0) {
        showToast("선택한 주제에 접수된 신청이 없어요.");
        return;
    }

    const excludeDrawn = document.getElementById("excludeDrawnCheckbox")?.checked;
    const pool = getAvailableDrawPool();

    if (pool.length === 0) {
        showToast("이 주제의 신청을 모두 뽑았어요! '기록 초기화'를 눌러 주세요.");
        updateResetDrawnButton();
        return;
    }

    if (randomRollTimer) {
        clearInterval(randomRollTimer);
        randomRollTimer = null;
    }

    const winner = pool[Math.floor(Math.random() * pool.length)];
    const winnerId = getAppIdentifier(winner, applications.indexOf(winner));

    const finalizePick = () => {
        pickedApplicationId = winnerId;
        if (excludeDrawn) {
            drawnApplicationIds.add(winnerId);
        }
        updateResetDrawnButton();
        updateDrawPoolStatus();
        showPickedResult(winner, false);
        renderApplications();
        showToast(`🎉 [${winner.category || "제이봤"}] "${winner.title}" 당첨!`);
    };

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || pool.length <= 1) {
        finalizePick();
        return;
    }

    let step = 0;
    const totalSteps = 8;
    randomRollTimer = setInterval(() => {
        const preview = pool[Math.floor(Math.random() * pool.length)];
        showPickedResult(preview, true);
        step += 1;
        if (step >= totalSteps) {
            clearInterval(randomRollTimer);
            randomRollTimer = null;
            finalizePick();
        }
    }, 75);
}

/* ==============================
   13-1. SOOP 작성자 아바타 & 통합 댓글 시스템
============================== */

function resolveAuthorAvatar(authorId, authorName, savedAvatar = "") {
    const direct = normalizeClientThumbUrl(savedAvatar || "");
    if (direct) return direct;

    const normId = String(authorId || "").trim().toLowerCase();
    const normNick = String(authorName || "").trim().toLowerCase();

    if (soopUser) {
        const myId = String(soopUser.id || "").trim().toLowerCase();
        const myNick = String(soopUser.nickname || "").trim().toLowerCase();
        const mySub = String(soopUser.subNick || "").trim().toLowerCase();
        if ((normId && myId && normId === myId) || (normNick && (normNick === myNick || normNick === mySub))) {
            const myImg = normalizeClientThumbUrl(soopUser.profileImage || soopUser.profile_img || "");
            if (myImg) return myImg;
        }
    }

    const matchedRole = findStoredRoleRecord(getStoredSoopRoles(), normId, normNick);
    if (matchedRole?.profileImage) {
        return normalizeClientThumbUrl(matchedRole.profileImage);
    }
    return "";
}

function createSoopAvatarFallbackEl(nickname, size = "sm") {
    const span = document.createElement("span");
    span.className = `soop-avatar-fallback soop-avatar-${size}`;
    const clean = String(nickname || "S").trim();
    span.textContent = clean ? Array.from(clean)[0].toUpperCase() : "S";
    span.setAttribute("aria-hidden", "true");
    return span;
}

function createSoopAvatarElement({ imageUrl = "", nickname = "", size = "sm" } = {}) {
    const normalized = normalizeClientThumbUrl(imageUrl || "");
    if (!normalized) {
        return createSoopAvatarFallbackEl(nickname, size);
    }
    const img = document.createElement("img");
    img.className = `soop-avatar soop-avatar-${size}`;
    img.src = normalized;
    img.alt = "";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => {
        const fallback = createSoopAvatarFallbackEl(nickname, size);
        if (img.parentNode) {
            img.parentNode.replaceChild(fallback, img);
        }
    });
    return img;
}

function mountAuthorAvatar(containerId, { imageUrl = "", nickname = "", size = "sm" } = {}) {
    const mount = document.getElementById(containerId);
    if (!mount) return;
    mount.innerHTML = "";
    mount.appendChild(createSoopAvatarElement({ imageUrl, nickname, size }));
}

function getCommentTargetKey(boardType, postId) {
    return `${boardType}:${String(postId ?? "")}`;
}

function getCommentsForPost(boardType, postId) {
    const key = getCommentTargetKey(boardType, postId);
    const list = commentsMap[key];
    return Array.isArray(list) ? list : [];
}

function getCommentCount(boardType, postId) {
    return getCommentsForPost(boardType, postId).length;
}

function formatCommentTime(isoOrText) {
    if (!isoOrText) return "";
    const d = new Date(isoOrText);
    if (Number.isNaN(d.getTime())) return String(isoOrText);
    return d.toLocaleString("ko-KR", {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function mapSupabaseCommentRow(row) {
    return {
        id: row.id,
        boardType: row.board_type,
        postId: row.post_id,
        authorId: row.author_id || "",
        authorNick: row.author_nick || "SOOP 회원",
        authorProfileImage: row.author_profile_image || "",
        content: row.content || "",
        createdAt: row.created_at || new Date().toISOString(),
        updatedAt: row.updated_at || row.created_at || new Date().toISOString()
    };
}

async function fetchAllCommentsFromSupabase() {
    if (!supabaseClient) return;
    try {
        const { data, error } = await supabaseClient
            .from("comments")
            .select("*")
            .order("created_at", { ascending: true });
        if (error) {
            if (!String(error.message || "").includes("does not exist")) {
                console.warn("Supabase 댓글 조회 오류:", error);
            }
            return;
        }
        if (Array.isArray(data)) {
            const grouped = {};
            data.forEach((row) => {
                const mapped = mapSupabaseCommentRow(row);
                const key = getCommentTargetKey(mapped.boardType, mapped.postId);
                if (!grouped[key]) grouped[key] = [];
                grouped[key].push(mapped);
            });
            commentsMap = grouped;
            saveLocal(COMMENT_KEY, commentsMap);
        }
    } catch (error) {
        console.warn("댓글 동기화 생략:", error);
    }
}

async function fetchCommentsForPost(boardType, postId) {
    if (!supabaseClient || !postId) return;
    try {
        const { data, error } = await supabaseClient
            .from("comments")
            .select("*")
            .eq("board_type", boardType)
            .eq("post_id", postId)
            .order("created_at", { ascending: true });
        if (error) {
            console.warn("게시글 댓글 조회 오류:", error);
            return;
        }
        if (Array.isArray(data)) {
            commentsMap[getCommentTargetKey(boardType, postId)] = data.map(mapSupabaseCommentRow);
            saveLocal(COMMENT_KEY, commentsMap);
        }
    } catch (error) {
        console.warn("게시글 댓글 조회 예외:", error);
    }
}

function getCurrentCommentUser() {
    if (!soopUser || (!soopUser.id && !soopUser.nickname)) return null;
    const nick = getMemberDisplayNickname(currentMember) || getMemberDisplayNickname(soopUser) || soopUser.nickname || soopUser.id || "SOOP 회원";
    return {
        id: String(currentMember?.id || soopUser.id || "").trim(),
        nickname: String(nick).trim(),
        profileImage: normalizeClientThumbUrl(currentMember?.profileImage || soopUser.profileImage || soopUser.profile_img || "")
    };
}

function canManageComment(comment) {
    if (isAdmin) return true;
    const me = getCurrentCommentUser();
    if (!me) return false;
    const myId = me.id.toLowerCase();
    const authorId = String(comment?.authorId || "").trim().toLowerCase();
    if (myId && authorId) return myId === authorId;
    const authorNick = String(comment?.authorNick || "").trim().toLowerCase();
    const myCandidates = [me.nickname, soopUser?.nickname, currentMember?.nickname]
        .map((v) => String(v || "").trim().toLowerCase())
        .filter(Boolean);
    return !authorId && Boolean(authorNick) && myCandidates.includes(authorNick);
}

let activeCommentEditingId = null;

function refreshOpenDetailComments() {
    const jbModal = document.getElementById("jbPostDetailModal");
    if (jbModal && !jbModal.hidden && activeJbPostDetailIdx >= 0 && applications[activeJbPostDetailIdx]) {
        const app = applications[activeJbPostDetailIdx];
        renderCommentSection({
            mountId: "jbPostDetailCommentsMount",
            boardType: "jeybot",
            postId: app.id
        });
    }
    const fanartModal = document.getElementById("fanartDetailModal");
    if (fanartModal && !fanartModal.hidden && activeFanartDetailId !== null) {
        const fanart = fanarts.find((item) => item.id === activeFanartDetailId);
        if (fanart) {
            renderCommentSection({
                mountId: "fanartDetailCommentsMount",
                boardType: "fanart",
                postId: fanart.id
            });
        }
    }
}

async function submitCommentForPost(boardType, postId, rawContent) {
    const content = String(rawContent || "").trim();
    if (!content) {
        showToast("댓글 내용을 입력해 주세요.");
        return false;
    }
    const me = getCurrentCommentUser();
    if (!me) {
        showToast("댓글을 작성하려면 SOOP 로그인이 필요합니다.");
        startSoopOAuthLogin();
        return false;
    }

    const key = getCommentTargetKey(boardType, postId);
    const nowIso = new Date().toISOString();
    let newItem = {
        id: Date.now(),
        boardType,
        postId,
        authorId: me.id,
        authorNick: me.nickname,
        authorProfileImage: me.profileImage,
        content,
        createdAt: nowIso,
        updatedAt: nowIso
    };

    if (isSupabaseConnected && supabaseClient) {
        const { data, error } = await supabaseClient
            .from("comments")
            .insert({
                board_type: boardType,
                post_id: postId,
                author_id: me.id,
                author_nick: me.nickname,
                author_profile_image: me.profileImage,
                content
            })
            .select()
            .single();
        if (error) {
            console.error("Supabase 댓글 등록 오류:", error);
            showToast("댓글 저장 중 오류가 발생했습니다. Supabase SQL 설정을 확인해 주세요.");
            return false;
        }
        if (data) {
            newItem = mapSupabaseCommentRow(data);
        }
    }

    if (!Array.isArray(commentsMap[key])) commentsMap[key] = [];
    commentsMap[key].push(newItem);
    saveLocal(COMMENT_KEY, commentsMap);
    refreshOpenDetailComments();
    if (boardType === "jeybot") renderApplications();
    if (boardType === "fanart") renderFanarts();
    showToast("댓글이 등록되었습니다! ♡");
    return true;
}

async function updateCommentForPost(boardType, postId, comment, nextText) {
    const content = String(nextText || "").trim();
    if (!content) {
        showToast("댓글 내용을 입력해 주세요.");
        return;
    }
    if (!canManageComment(comment)) {
        showToast("본인 댓글만 수정할 수 있습니다.");
        return;
    }

    const updatedAt = new Date().toISOString();
    if (isSupabaseConnected && supabaseClient && typeof comment.id === "number") {
        const { error } = await supabaseClient
            .from("comments")
            .update({ content, updated_at: updatedAt })
            .eq("id", comment.id);
        if (error) {
            console.error("Supabase 댓글 수정 오류:", error);
            showToast("댓글 수정 중 오류가 발생했습니다.");
            return;
        }
    }

    comment.content = content;
    comment.updatedAt = updatedAt;
    activeCommentEditingId = null;
    saveLocal(COMMENT_KEY, commentsMap);
    refreshOpenDetailComments();
    showToast("댓글이 수정되었습니다.");
}

async function deleteCommentForPost(boardType, postId, comment) {
    if (!canManageComment(comment)) {
        showToast("본인 댓글 또는 관리자만 삭제할 수 있습니다.");
        return;
    }
    if (!confirm("이 댓글을 삭제할까요?")) return;

    if (isSupabaseConnected && supabaseClient && typeof comment.id === "number") {
        const { error } = await supabaseClient
            .from("comments")
            .delete()
            .eq("id", comment.id);
        if (error) {
            console.error("Supabase 댓글 삭제 오류:", error);
            showToast("댓글 삭제 중 오류가 발생했습니다.");
            return;
        }
    }

    const key = getCommentTargetKey(boardType, postId);
    commentsMap[key] = getCommentsForPost(boardType, postId).filter((c) => c.id !== comment.id);
    if (activeCommentEditingId === comment.id) activeCommentEditingId = null;
    saveLocal(COMMENT_KEY, commentsMap);
    refreshOpenDetailComments();
    if (boardType === "jeybot") renderApplications();
    if (boardType === "fanart") renderFanarts();
    showToast("댓글이 삭제되었습니다.");
}

function renderCommentSection({ mountId, boardType, postId }) {
    const mount = document.getElementById(mountId);
    if (!mount) return;

    const list = getCommentsForPost(boardType, postId);
    mount.innerHTML = "";

    const header = document.createElement("div");
    header.className = "comments-header";
    const title = document.createElement("h4");
    title.className = "comments-header-title";
    title.textContent = "💬 댓글";
    const countPill = document.createElement("span");
    countPill.className = "comment-count-pill";
    countPill.textContent = `댓글 ${list.length}개`;
    title.appendChild(countPill);
    header.appendChild(title);
    mount.appendChild(header);

    const listEl = document.createElement("div");
    listEl.className = "comment-list";

    if (list.length === 0) {
        const empty = document.createElement("div");
        empty.className = "comment-empty";
        empty.textContent = "아직 등록된 댓글이 없어요. 첫 번째 댓글을 남겨보세요! ♡";
        listEl.appendChild(empty);
    } else {
        list.forEach((comment) => {
            const item = document.createElement("div");
            item.className = "comment-item";

            const head = document.createElement("div");
            head.className = "comment-item-head";

            const authorWrap = document.createElement("div");
            authorWrap.className = "comment-item-author";
            const avatarUrl = resolveAuthorAvatar(comment.authorId, comment.authorNick, comment.authorProfileImage);
            authorWrap.appendChild(createSoopAvatarElement({
                imageUrl: avatarUrl,
                nickname: comment.authorNick,
                size: "sm"
            }));

            const nickEl = document.createElement("span");
            nickEl.className = "comment-author-nick";
            nickEl.textContent = comment.authorNick || "SOOP 회원";

            const timeEl = document.createElement("span");
            timeEl.className = "comment-author-time";
            timeEl.textContent = formatCommentTime(comment.createdAt);

            authorWrap.append(nickEl, timeEl);
            head.appendChild(authorWrap);

            if (canManageComment(comment)) {
                const actions = document.createElement("div");
                actions.className = "comment-item-actions";

                const editBtn = document.createElement("button");
                editBtn.type = "button";
                editBtn.className = "comment-action-btn";
                editBtn.textContent = activeCommentEditingId === comment.id ? "취소" : "수정";
                editBtn.addEventListener("click", () => {
                    activeCommentEditingId = activeCommentEditingId === comment.id ? null : comment.id;
                    renderCommentSection({ mountId, boardType, postId });
                });

                const delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.className = "comment-action-btn is-delete";
                delBtn.textContent = "삭제";
                delBtn.addEventListener("click", () => deleteCommentForPost(boardType, postId, comment));

                actions.append(editBtn, delBtn);
                head.appendChild(actions);
            }

            item.appendChild(head);

            if (activeCommentEditingId === comment.id) {
                const editBox = document.createElement("div");
                editBox.className = "comment-edit-box";
                const textarea = document.createElement("textarea");
                textarea.className = "comment-edit-textarea";
                textarea.maxLength = 500;
                textarea.value = comment.content || "";

                const btnRow = document.createElement("div");
                btnRow.className = "comment-edit-buttons";
                const cancelBtn = document.createElement("button");
                cancelBtn.type = "button";
                cancelBtn.className = "secondary-button small-btn";
                cancelBtn.textContent = "취소";
                cancelBtn.addEventListener("click", () => {
                    activeCommentEditingId = null;
                    renderCommentSection({ mountId, boardType, postId });
                });

                const saveBtn = document.createElement("button");
                saveBtn.type = "button";
                saveBtn.className = "primary-button small-btn";
                saveBtn.textContent = "저장";
                saveBtn.addEventListener("click", () => updateCommentForPost(boardType, postId, comment, textarea.value));

                btnRow.append(cancelBtn, saveBtn);
                editBox.append(textarea, btnRow);
                item.appendChild(editBox);
            } else {
                const body = document.createElement("div");
                body.className = "comment-item-body";
                renderAutoLinkedTextInto(body, comment.content || "", { allowVideoEmbed: true });
                item.appendChild(body);
            }

            listEl.appendChild(item);
        });
    }
    mount.appendChild(listEl);

    const me = getCurrentCommentUser();
    if (me) {
        const composer = document.createElement("div");
        composer.className = "comment-composer";

        const userBox = document.createElement("div");
        userBox.className = "comment-composer-user";
        userBox.appendChild(createSoopAvatarElement({
            imageUrl: me.profileImage,
            nickname: me.nickname,
            size: "md"
        }));
        const userNick = document.createElement("span");
        userNick.className = "comment-composer-nick";
        userNick.textContent = me.nickname;
        userBox.appendChild(userNick);

        const form = document.createElement("form");
        form.className = "comment-composer-form";

        const input = document.createElement("textarea");
        input.className = "comment-composer-input";
        input.placeholder = "댓글을 입력해 주세요 ♡ (Enter 또는 Ctrl+Enter로 등록)";
        input.maxLength = 500;

        const submitBtn = document.createElement("button");
        submitBtn.type = "submit";
        submitBtn.className = "primary-button comment-submit-btn";
        submitBtn.textContent = "등록";

        const doSubmit = async () => {
            if (submitBtn.disabled) return;
            submitBtn.disabled = true;
            const ok = await submitCommentForPost(boardType, postId, input.value);
            submitBtn.disabled = false;
            if (ok) input.value = "";
        };

        form.addEventListener("submit", (event) => {
            event.preventDefault();
            doSubmit();
        });
        input.addEventListener("keydown", (event) => {
            if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                doSubmit();
            }
        });

        form.append(input, submitBtn);
        composer.append(userBox, form);
        mount.appendChild(composer);
    } else {
        const gate = document.createElement("div");
        gate.className = "comment-login-gate";
        const msg = document.createElement("span");
        msg.textContent = "💬 댓글을 작성하려면 SOOP 로그인이 필요합니다";
        const loginBtn = document.createElement("button");
        loginBtn.type = "button";
        loginBtn.className = "primary-button small-btn";
        loginBtn.textContent = "💙 SOOP 로그인하기";
        loginBtn.addEventListener("click", () => startSoopOAuthLogin());
        gate.append(msg, loginBtn);
        mount.appendChild(gate);
    }
}

async function openJbPostDetailModal(app, originalIndex) {
    const isSecret = isSecretCategory(app?.category);
    if (!canViewApplication(app)) {
        showToast(`🔒 ${app?.category || "비밀"} 글은 작성자 본인과 운영자만 확인할 수 있습니다.`);
        return;
    }
    activeJbPostDetailIdx = originalIndex;
    activeCommentEditingId = null;

    document.getElementById("jbPostDetailTitle").textContent = app.title || "(제목 없음)";
    document.getElementById("jbPostDetailBoard").textContent = isSecret ? `🔒 ${app.category}` : (app.category || "제이봤");
    document.getElementById("jbPostDetailAuthor").textContent = app.name || "익명";
    document.getElementById("jbPostDetailDate").textContent = app.date || "";
    mountAuthorAvatar("jbPostDetailAuthorAvatar", {
        imageUrl: resolveAuthorAvatar(app.authorId, app.name, app.authorProfileImage),
        nickname: app.name || "익명",
        size: "sm"
    });

    const bodyEl = document.getElementById("jbPostDetailBody");
    bodyEl.innerHTML = "";
    if (app.contentHtml) {
        bodyEl.style.whiteSpace = "normal";
        const tpl = document.createElement("template");
        tpl.innerHTML = app.contentHtml;
        Array.from(tpl.content.childNodes).forEach((child) => {
            bodyEl.appendChild(sanitizeJeybotNode(child));
        });
        enhanceRichHtmlWithMedia(bodyEl, { allowVideoEmbed: true });
    } else {
        bodyEl.style.whiteSpace = "pre-wrap";
        renderAutoLinkedTextInto(bodyEl, app.content || "", { allowVideoEmbed: true });
    }

    const delBtn = document.getElementById("jbPostDetailDeleteBtn");
    if (delBtn) {
        delBtn.hidden = isSecret ? (!isOwner && !canViewApplication(app)) : !isAdmin;
    }

    renderCommentSection({
        mountId: "jbPostDetailCommentsMount",
        boardType: "jeybot",
        postId: app.id
    });
    document.getElementById("jbPostDetailModal").hidden = false;

    if (isSupabaseConnected && app.id) {
        await fetchCommentsForPost("jeybot", app.id);
        if (activeJbPostDetailIdx === originalIndex) {
            renderCommentSection({
                mountId: "jbPostDetailCommentsMount",
                boardType: "jeybot",
                postId: app.id
            });
            renderApplications();
        }
    }
}

function closeJbPostDetailModal() {
    activeJbPostDetailIdx = -1;
    activeCommentEditingId = null;
    const bodyEl = document.getElementById("jbPostDetailBody");
    if (bodyEl) bodyEl.innerHTML = "";
    document.getElementById("jbPostDetailModal").hidden = true;
}

document.getElementById("closeJbPostDetailModal")?.addEventListener("click", closeJbPostDetailModal);
document.getElementById("closeJbPostDetailConfirm")?.addEventListener("click", closeJbPostDetailModal);
document.getElementById("jbPostDetailDeleteBtn")?.addEventListener("click", async () => {
    if (activeJbPostDetailIdx < 0 || !applications[activeJbPostDetailIdx]) return;
    const idx = activeJbPostDetailIdx;
    closeJbPostDetailModal();
    await deleteApplicationItem(applications[idx], idx);
});

document.getElementById("jbToggleWriteBtn")?.addEventListener("click", () => {
    setApplyPageMode(applyPageMode === "write" ? "list" : "write");
});

function renderApplications() {
    const container = document.getElementById("applicationList");
    const badge = document.getElementById("applicationCountBadge");
    if (!container || !badge) return;

    const visible = getVisibleApplications();
    badge.textContent = `${visible.length}건`;
    updateApplicationCategoryButtons();
    updateResetDrawnButton();
    container.innerHTML = "";

    const filtered = getFilteredApplications();

    if (filtered.length === 0) {
        const empty = document.createElement("div");
        empty.className = "empty-state";
        if (isSecretCategory(applicationCategoryFilter)) {
            empty.textContent = `🔒 ${applicationCategoryFilter} 글은 작성자 본인과 운영자만 볼 수 있어요. 작성된 글이 아직 없습니다.`;
        } else {
            empty.textContent = applicationCategoryFilter === "all"
                ? "아직 작성된 제이봤 글이 없습니다. 우측 상단 '✏️ 글쓰기' 버튼으로 첫 글을 남겨 보세요!"
                : `'${applicationCategoryFilter}' 게시판에 작성된 글이 없습니다.`;
        }
        container.appendChild(empty);
        return;
    }

    filtered.forEach((app) => {
        const originalIndex = applications.indexOf(app);
        const appId = getAppIdentifier(app, originalIndex);
        const isSecret = isSecretCategory(app.category);

        const row = document.createElement("div");
        row.className = "jb-post-row";
        if (pickedApplicationId === appId) {
            row.classList.add("is-picked");
        }

        const catBadge = document.createElement("span");
        catBadge.className = "notice-pin-tag";
        catBadge.textContent = isSecret ? `🔒 ${app.category}` : (app.category || "제이봤");

        const titleEl = document.createElement("span");
        titleEl.className = "jb-post-title";
        titleEl.textContent = app.title;

        row.append(catBadge, titleEl);

        if (isAdmin && drawnApplicationIds.has(appId)) {
            const drawnTag = document.createElement("span");
            drawnTag.className = "status-badge";
            drawnTag.textContent = pickedApplicationId === appId ? "당첨!" : "뽑힘";
            row.appendChild(drawnTag);
        }

        const authorWrap = document.createElement("span");
        authorWrap.className = "jb-post-author-wrap";
        authorWrap.appendChild(createSoopAvatarElement({
            imageUrl: resolveAuthorAvatar(app.authorId, app.name, app.authorProfileImage),
            nickname: app.name,
            size: "xs"
        }));

        const authorEl = document.createElement("span");
        authorEl.className = "jb-post-author";
        authorEl.textContent = app.name;
        authorWrap.appendChild(authorEl);

        const dateEl = document.createElement("span");
        dateEl.className = "jb-post-date";
        dateEl.textContent = app.date || "";

        row.append(authorWrap, dateEl);

        const cCount = getCommentCount("jeybot", app.id);
        if (cCount > 0) {
            const cBadge = document.createElement("span");
            cBadge.className = "comment-count-pill";
            cBadge.textContent = `💬 ${cCount}`;
            row.appendChild(cBadge);
        }

        const canDeleteRow = isSecret ? isOwner : isAdmin;
        if (canDeleteRow) {
            const delBtn = document.createElement("button");
            delBtn.className = "delete-button small-btn";
            delBtn.type = "button";
            delBtn.textContent = "삭제";
            delBtn.addEventListener("click", (event) => {
                event.stopPropagation();
                deleteApplicationItem(app, originalIndex);
            });
            row.appendChild(delBtn);
        }

        row.addEventListener("click", () => openJbPostDetailModal(app, originalIndex));
        container.appendChild(row);
    });
}

document.getElementById("applicationCategoryGroup").addEventListener("click", (event) => {
    const btn = event.target.closest("[data-app-category]");
    if (!btn) return;
    applicationCategoryFilter = btn.dataset.appCategory;
    renderApplications();
});

document.getElementById("modalCategoryGroup").addEventListener("click", (event) => {
    const btn = event.target.closest("[data-draw-category]");
    if (!btn) return;
    applicationCategoryFilter = btn.dataset.drawCategory;
    renderApplications();
});

document.getElementById("excludeDrawnCheckbox").addEventListener("change", () => {
    updateDrawPoolStatus();
});

document.getElementById("openRandomDrawModalBtn").addEventListener("click", openRandomDrawModal);
document.getElementById("closeRandomDrawModal").addEventListener("click", closeRandomDrawModal);
document.getElementById("closeRandomDrawConfirm").addEventListener("click", closeRandomDrawModal);

document.getElementById("randomPickButton").addEventListener("click", pickRandomApplication);

document.getElementById("resetDrawnPoolButton").addEventListener("click", () => {
    drawnApplicationIds.clear();
    pickedApplicationId = null;
    showDrawIdleState();
    renderApplications();
    showToast("뽑기 기록이 초기화되었습니다.");
});

document.getElementById("deletePickedButton").addEventListener("click", async () => {
    if (!pickedApplicationId) return;
    const idx = applications.findIndex((item, i) => getAppIdentifier(item, i) === pickedApplicationId);
    if (idx === -1) return;
    await deleteApplicationItem(applications[idx], idx);
});

const APPLY_DRAFT_KEY = "jerrychu_apply_drafts";
const JEYBOT_EMOTICONS = [
    "♡", "💜", "💙", "🧀", "✨", "🎵", "🎀", "🫧",
    "🥺", "🎉", "🌙", "🌸", "( ˘ ³˘)♥", "(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧"
];

function extractEditorPlainText(editorEl) {
    if (!editorEl) return "";
    const parts = [];
    editorEl.querySelectorAll("img").forEach((img) => {
        if (img.dataset?.label) parts.push(img.dataset.label);
        else if (img.alt && img.alt !== "첨부 이미지") parts.push(`[이미지: ${img.alt}]`);
        else parts.push("[이미지 첨부]");
    });
    const text = (editorEl.innerText || editorEl.textContent || "").replace(/\u00A0/g, " ").trim();
    if (text) return text;
    return parts.join("\n").trim();
}

function syncApplyEditorToContent() {
    const editorEl = document.getElementById("applyEditor");
    const hiddenArea = document.getElementById("applyContent");
    if (!editorEl || !hiddenArea) return;
    hiddenArea.value = extractEditorPlainText(editorEl);
}

function sanitizeJeybotNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
        return document.createTextNode(node.textContent || "");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
        return document.createDocumentFragment();
    }

    const tag = node.tagName.toUpperCase();
    const allowedTags = new Set([
        "DIV", "P", "BR", "SPAN", "STRONG", "B", "EM", "I", "U", "S",
        "H2", "H3", "BLOCKQUOTE", "UL", "OL", "LI", "HR", "A", "IMG",
        "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "FONT"
    ]);
    if (!allowedTags.has(tag)) {
        const frag = document.createDocumentFragment();
        Array.from(node.childNodes).forEach((child) => frag.appendChild(sanitizeJeybotNode(child)));
        return frag;
    }

    const cleanEl = document.createElement(tag.toLowerCase());
    if (node.classList.contains("jb-embedded-img")) cleanEl.classList.add("jb-embedded-img");
    if (node.classList.contains("jb-embedded-card")) cleanEl.classList.add("jb-embedded-card");

    if (tag === "A") {
        const href = (node.getAttribute("href") || "").trim();
        if (/^(https?:|mailto:)/i.test(href)) {
            cleanEl.setAttribute("href", href);
            cleanEl.setAttribute("target", "_blank");
            cleanEl.setAttribute("rel", "noopener noreferrer");
        }
    } else if (tag === "IMG") {
        const src = (node.getAttribute("src") || "").trim();
        if (/^(https?:|data:image\/|assets\/)/i.test(src)) {
            cleanEl.setAttribute("src", src);
            cleanEl.setAttribute("alt", node.getAttribute("alt") || "첨부 이미지");
        }
        return cleanEl;
    } else if (tag === "FONT") {
        if (node.getAttribute("size")) cleanEl.setAttribute("size", node.getAttribute("size"));
        if (node.getAttribute("color")) cleanEl.setAttribute("color", node.getAttribute("color"));
    }

    if (node.style?.textAlign && ["left", "center", "right"].includes(node.style.textAlign)) {
        cleanEl.style.textAlign = node.style.textAlign;
    }
    if (node.style?.fontSize) cleanEl.style.fontSize = node.style.fontSize;
    if (node.style?.fontFamily) cleanEl.style.fontFamily = node.style.fontFamily;
    if (node.style?.color) cleanEl.style.color = node.style.color;
    if (node.style?.backgroundColor) cleanEl.style.backgroundColor = node.style.backgroundColor;

    Array.from(node.childNodes).forEach((child) => cleanEl.appendChild(sanitizeJeybotNode(child)));
    return cleanEl;
}

function getApplyDrafts() {
    return loadData(APPLY_DRAFT_KEY, []);
}

function updateDraftCountBadge() {
    const badge = document.getElementById("applyDraftCount");
    if (!badge) return;
    const count = getApplyDrafts().length;
    badge.textContent = String(count);
    badge.hidden = count === 0;
}

function renderApplyDraftList() {
    const container = document.getElementById("applyDraftList");
    if (!container) return;
    const drafts = getApplyDrafts();
    container.innerHTML = "";

    if (drafts.length === 0) {
        const empty = document.createElement("div");
        empty.className = "empty-state";
        empty.textContent = "임시저장된 글이 없습니다. 작성 중 '임시저장' 버튼을 눌러 보관해 보세요.";
        container.appendChild(empty);
        return;
    }

    drafts.forEach((draft, idx) => {
        const item = document.createElement("div");
        item.className = "management-item";

        const info = document.createElement("div");
        info.className = "management-item-info";
        info.style.flexDirection = "column";
        info.style.alignItems = "flex-start";
        info.style.gap = "4px";

        const top = document.createElement("div");
        top.style.display = "flex";
        top.style.alignItems = "center";
        top.style.gap = "8px";
        top.style.flexWrap = "wrap";

        const badge = document.createElement("span");
        badge.className = "notice-pin-tag";
        badge.textContent = draft.category || "제이봤";

        const titleEl = document.createElement("strong");
        titleEl.textContent = draft.title || "(제목 없음)";

        const dateEl = document.createElement("span");
        dateEl.style.fontSize = "12px";
        dateEl.style.color = "#d6c4f2";
        dateEl.textContent = draft.savedAt || "";

        top.append(badge, titleEl, dateEl);

        const snippet = document.createElement("div");
        snippet.style.fontSize = "12.5px";
        snippet.style.color = "#efe6ff";
        snippet.textContent = (draft.text || "").slice(0, 80) || "(내용 없음)";

        info.append(top, snippet);

        const actions = document.createElement("div");
        actions.className = "management-item-actions";

        const loadBtn = document.createElement("button");
        loadBtn.type = "button";
        loadBtn.className = "secondary-button small-btn";
        loadBtn.textContent = "불러오기";
        loadBtn.addEventListener("click", () => {
            if (draft.category) document.getElementById("applyCategory").value = draft.category;
            prefillSoopNickname();
            document.getElementById("applyTitle").value = draft.title || "";
            const editorEl = document.getElementById("applyEditor");
            editorEl.innerHTML = "";
            if (draft.html) {
                const tpl = document.createElement("template");
                tpl.innerHTML = draft.html;
                editorEl.appendChild(sanitizeJeybotNode(tpl.content));
            } else if (draft.text) {
                editorEl.textContent = draft.text;
            }
            syncApplyEditorToContent();
            document.getElementById("applyDraftsModal").hidden = true;
            showToast("임시저장 글을 불러왔습니다.");
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "delete-button small-btn";
        delBtn.textContent = "삭제";
        delBtn.addEventListener("click", () => {
            const next = getApplyDrafts();
            next.splice(idx, 1);
            saveLocal(APPLY_DRAFT_KEY, next);
            updateDraftCountBadge();
            renderApplyDraftList();
        });

        actions.append(loadBtn, delBtn);
        item.append(info, actions);
        container.appendChild(item);
    });
}

function initJeybotEditor() {
    const editorEl = document.getElementById("applyEditor");
    const editorCard = document.querySelector(".jb-editor-card");
    const popover = document.getElementById("jbToolPopover");
    if (!editorEl) return;

    let activePopoverKind = "";

    const closePopover = () => {
        activePopoverKind = "";
        if (popover) {
            popover.innerHTML = "";
            popover.hidden = true;
        }
        document.querySelectorAll(".jb-media-btn.active").forEach((b) => b.classList.remove("active"));
    };

    const appendNodeToEditor = (node) => {
        editorEl.focus();
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && editorEl.contains(sel.anchorNode)) {
            const range = sel.getRangeAt(0);
            range.deleteContents();
            range.insertNode(node);
            range.setStartAfter(node);
            range.collapse(true);
            sel.removeAllRanges();
            sel.addRange(range);
        } else {
            editorEl.appendChild(node);
        }
        syncApplyEditorToContent();
    };

    const toggleToolPopover = (kind, triggerBtn, buildFn) => {
        if (!popover) return;
        if (activePopoverKind === kind && !popover.hidden) {
            closePopover();
            return;
        }
        closePopover();
        activePopoverKind = kind;
        if (triggerBtn) triggerBtn.classList.add("active");
        buildFn(popover);
        popover.hidden = false;
    };

    editorEl.addEventListener("input", syncApplyEditorToContent);

    const applyInlineSpanStyle = (prop, value) => {
        editorEl.focus();
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && editorEl.contains(sel.anchorNode) && !sel.isCollapsed) {
            const range = sel.getRangeAt(0);
            const span = document.createElement("span");
            span.style[prop] = value;
            span.appendChild(range.extractContents());
            range.insertNode(span);
            sel.removeAllRanges();
            const nextRange = document.createRange();
            nextRange.selectNodeContents(span);
            sel.addRange(nextRange);
        } else {
            editorEl.style[prop] = value;
        }
        syncApplyEditorToContent();
    };

    document.querySelectorAll("[data-jb-cmd]").forEach((btn) => {
        btn.addEventListener("click", () => {
            editorEl.focus();
            document.execCommand(btn.dataset.jbCmd, false, null);
            syncApplyEditorToContent();
        });
    });

    document.getElementById("jbBlockSelect")?.addEventListener("change", (event) => {
        editorEl.focus();
        document.execCommand("formatBlock", false, event.target.value);
        syncApplyEditorToContent();
    });

    document.getElementById("jbSizeSelect")?.addEventListener("change", (event) => {
        const px = Number(event.target.value) || 16;
        applyInlineSpanStyle("fontSize", `${px}px`);
    });

    document.getElementById("jbFontSelect")?.addEventListener("change", (event) => {
        const val = event.target.value;
        applyInlineSpanStyle("fontFamily", val === "default" ? "" : val);
    });

    document.getElementById("jbForeColor")?.addEventListener("input", (event) => {
        editorEl.focus();
        document.execCommand("foreColor", false, event.target.value);
        syncApplyEditorToContent();
    });

    document.getElementById("jbBackColor")?.addEventListener("input", (event) => {
        editorEl.focus();
        document.execCommand("hiliteColor", false, event.target.value);
        syncApplyEditorToContent();
    });

    document.getElementById("jbQuoteBtn")?.addEventListener("click", () => {
        editorEl.focus();
        document.execCommand("formatBlock", false, "BLOCKQUOTE");
        syncApplyEditorToContent();
    });

    document.getElementById("jbDividerBtn")?.addEventListener("click", () => {
        editorEl.focus();
        document.execCommand("insertHorizontalRule", false, null);
        syncApplyEditorToContent();
    });

    document.getElementById("jbTableBtn")?.addEventListener("click", () => {
        const table = document.createElement("table");
        const tbody = document.createElement("tbody");
        for (let r = 0; r < 2; r += 1) {
            const tr = document.createElement("tr");
            for (let c = 0; c < 2; c += 1) {
                const cell = document.createElement(r === 0 ? "th" : "td");
                cell.textContent = r === 0 ? `항목 ${c + 1}` : "내용";
                tr.appendChild(cell);
            }
            tbody.appendChild(tr);
        }
        table.appendChild(tbody);
        appendNodeToEditor(table);
    });

    document.getElementById("jbLinkBtn")?.addEventListener("click", (event) => {
        toggleToolPopover("link", event.currentTarget, (box) => {
            const urlInput = document.createElement("input");
            urlInput.type = "url";
            urlInput.placeholder = "링크 주소 입력 (https://...)";
            const textInput = document.createElement("input");
            textInput.type = "text";
            textInput.placeholder = "표시할 문구 (선택)";
            const insertBtn = document.createElement("button");
            insertBtn.type = "button";
            insertBtn.className = "primary-button small-btn";
            insertBtn.textContent = "링크 추가";
            insertBtn.addEventListener("click", () => {
                const href = urlInput.value.trim();
                if (!/^https?:\/\//i.test(href)) {
                    showToast("https:// 로 시작하는 주소를 입력해 주세요.");
                    return;
                }
                const a = document.createElement("a");
                a.href = href;
                a.target = "_blank";
                a.rel = "noopener noreferrer";
                a.textContent = textInput.value.trim() || href;
                appendNodeToEditor(a);
                closePopover();
            });
            box.append(urlInput, textInput, insertBtn);
        });
    });

    const insertJeybotImageFile = async (file) => {
        if (!file || !file.type.startsWith("image/")) {
            showToast("이미지 파일만 업로드할 수 있습니다.");
            return;
        }
        try {
            const dataUrl = await compressImageFile(file);
            const img = document.createElement("img");
            img.src = dataUrl;
            img.alt = file.name || "첨부 이미지";
            img.className = "jb-embedded-img";
            appendNodeToEditor(img);
            closePopover();
        } catch {
            showToast("이미지를 불러오는 중 오류가 발생했습니다.");
        }
    };

    document.getElementById("jbImageFileInput")?.addEventListener("change", async (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        await insertJeybotImageFile(file);
    });

    bindImageDropZone({
        zoneEl: editorEl,
        onFile: insertJeybotImageFile
    });

    document.getElementById("jbInsertImageBtn")?.addEventListener("click", (event) => {
        toggleToolPopover("image", event.currentTarget, (box) => {
            const dropHint = document.createElement("div");
            dropHint.className = "jb-mini-dropzone";
            dropHint.textContent = "📁 파일 선택 또는 이미지 드래그";
            bindImageDropZone({
                zoneEl: dropHint,
                inputEl: document.getElementById("jbImageFileInput"),
                onFile: insertJeybotImageFile,
                clickToOpen: true
            });

            const urlInput = document.createElement("input");
            urlInput.type = "url";
            urlInput.placeholder = "또는 이미지 URL 입력 (https://...)";

            const addBtn = document.createElement("button");
            addBtn.type = "button";
            addBtn.className = "primary-button small-btn";
            addBtn.textContent = "넣기";
            addBtn.addEventListener("click", () => {
                const src = urlInput.value.trim();
                if (!/^https?:\/\//i.test(src)) {
                    showToast("올바른 이미지 URL을 입력해 주세요.");
                    return;
                }
                const img = document.createElement("img");
                img.src = src;
                img.alt = "첨부 이미지";
                img.className = "jb-embedded-img";
                appendNodeToEditor(img);
                closePopover();
            });
            box.append(dropHint, urlInput, addBtn);
        });
    });

    document.getElementById("jbInsertVodBtn")?.addEventListener("click", (event) => {
        toggleToolPopover("vod", event.currentTarget, (box) => {
            const titleInput = document.createElement("input");
            titleInput.type = "text";
            titleInput.placeholder = "VOD 제목 (예: 지난 방송 하이라이트)";
            const urlInput = document.createElement("input");
            urlInput.type = "url";
            urlInput.placeholder = "VOD 링크 URL (https://...)";
            const addBtn = document.createElement("button");
            addBtn.type = "button";
            addBtn.className = "primary-button small-btn";
            addBtn.textContent = "VOD 첨부";
            addBtn.addEventListener("click", () => {
                const url = urlInput.value.trim();
                if (!/^https?:\/\//i.test(url)) {
                    showToast("VOD 링크 주소(https://...)를 입력해 주세요.");
                    return;
                }
                const card = document.createElement("div");
                card.className = "jb-embedded-card";
                const strong = document.createElement("strong");
                strong.textContent = `🎬 ${titleInput.value.trim() || "SOOP VOD"}`;
                const link = document.createElement("a");
                link.href = url;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                link.style.display = "block";
                link.style.marginTop = "4px";
                link.textContent = url;
                card.append(strong, link);
                appendNodeToEditor(card);
                closePopover();
            });
            box.append(titleInput, urlInput, addBtn);
        });
    });

    document.getElementById("jbEmoticonBtn")?.addEventListener("click", (event) => {
        toggleToolPopover("emoticon", event.currentTarget, (box) => {
            const grid = document.createElement("div");
            grid.className = "jb-emote-grid";
            JEYBOT_EMOTICONS.forEach((emote) => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "jb-emote-btn";
                btn.textContent = emote;
                btn.addEventListener("click", () => {
                    appendNodeToEditor(document.createTextNode(`${emote} `));
                });
                grid.appendChild(btn);
            });
            box.appendChild(grid);
        });
    });

    document.getElementById("jbInsertPollBtn")?.addEventListener("click", (event) => {
        toggleToolPopover("poll", event.currentTarget, (box) => {
            const qInput = document.createElement("input");
            qInput.type = "text";
            qInput.placeholder = "투표 질문 (예: 오늘 컨텐츠 추천!)";
            const o1Input = document.createElement("input");
            o1Input.type = "text";
            o1Input.placeholder = "항목 1";
            const o2Input = document.createElement("input");
            o2Input.type = "text";
            o2Input.placeholder = "항목 2";
            const addBtn = document.createElement("button");
            addBtn.type = "button";
            addBtn.className = "primary-button small-btn";
            addBtn.textContent = "투표 넣기";
            addBtn.addEventListener("click", () => {
                const q = qInput.value.trim();
                const o1 = o1Input.value.trim();
                const o2 = o2Input.value.trim();
                if (!q || !o1 || !o2) {
                    showToast("질문과 두 개의 항목을 입력해 주세요.");
                    return;
                }
                const card = document.createElement("div");
                card.className = "jb-embedded-card";
                const title = document.createElement("strong");
                title.textContent = `🗳️ [투표] ${q}`;
                const list = document.createElement("div");
                list.style.marginTop = "4px";
                list.textContent = `1) ${o1}  ·  2) ${o2}`;
                card.append(title, list);
                appendNodeToEditor(card);
                closePopover();
            });
            box.append(qInput, o1Input, o2Input, addBtn);
        });
    });

    document.getElementById("applySaveDraftBtn")?.addEventListener("click", () => {
        syncApplyEditorToContent();
        const draft = {
            id: Date.now(),
            category: document.getElementById("applyCategory").value,
            name: document.getElementById("applyName").value.trim(),
            title: document.getElementById("applyTitle").value.trim(),
            html: editorEl.innerHTML,
            text: extractEditorPlainText(editorEl),
            savedAt: new Date().toLocaleString("ko-KR")
        };
        if (!draft.title && !draft.text) {
            showToast("임시저장할 제목이나 내용을 입력해 주세요.");
            return;
        }
        const drafts = getApplyDrafts();
        drafts.unshift(draft);
        saveLocal(APPLY_DRAFT_KEY, drafts.slice(0, 15));
        updateDraftCountBadge();
        showToast("📝 게시글을 임시저장했습니다.");
    });

    document.getElementById("applyDraftsBtn")?.addEventListener("click", () => {
        renderApplyDraftList();
        document.getElementById("applyDraftsModal").hidden = false;
    });
    document.getElementById("closeApplyDraftsModal")?.addEventListener("click", () => {
        document.getElementById("applyDraftsModal").hidden = true;
    });
    document.getElementById("closeApplyDraftsConfirm")?.addEventListener("click", () => {
        document.getElementById("applyDraftsModal").hidden = true;
    });

    document.getElementById("applyPreviewBtn")?.addEventListener("click", () => {
        syncApplyEditorToContent();
        document.getElementById("applyPreviewBoard").textContent = document.getElementById("applyCategory").value;
        document.getElementById("applyPreviewAuthor").textContent = `작성자: ${document.getElementById("applyName").value.trim() || "익명"}`;
        document.getElementById("applyPreviewSubject").textContent = document.getElementById("applyTitle").value.trim() || "(제목 없음)";
        const previewBody = document.getElementById("applyPreviewBody");
        previewBody.innerHTML = "";
        if (editorEl.childNodes.length > 0 && (extractEditorPlainText(editorEl) || editorEl.querySelector("img"))) {
            previewBody.style.whiteSpace = "normal";
            Array.from(editorEl.childNodes).forEach((child) => previewBody.appendChild(sanitizeJeybotNode(child)));
            enhanceRichHtmlWithMedia(previewBody, { allowVideoEmbed: true });
        } else {
            previewBody.style.whiteSpace = "pre-wrap";
            renderAutoLinkedTextInto(previewBody, document.getElementById("applyContent").value.trim() || "(작성된 내용이 없습니다.)", { allowVideoEmbed: true });
        }
        document.getElementById("applyPreviewModal").hidden = false;
    });
    document.getElementById("closeApplyPreviewModal")?.addEventListener("click", () => {
        const previewBody = document.getElementById("applyPreviewBody");
        if (previewBody) previewBody.innerHTML = "";
        document.getElementById("applyPreviewModal").hidden = true;
    });
    document.getElementById("closeApplyPreviewConfirm")?.addEventListener("click", () => {
        const previewBody = document.getElementById("applyPreviewBody");
        if (previewBody) previewBody.innerHTML = "";
        document.getElementById("applyPreviewModal").hidden = true;
    });
    document.getElementById("applyPreviewSubmitBtn")?.addEventListener("click", () => {
        const previewBody = document.getElementById("applyPreviewBody");
        if (previewBody) previewBody.innerHTML = "";
        document.getElementById("applyPreviewModal").hidden = true;
        document.getElementById("applyForm").requestSubmit();
    });

    updateDraftCountBadge();
}

initJeybotEditor();

document.getElementById("applyForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isMemberLoggedIn()) {
        showToast("SOOP 로그인 후 제이봤에 글을 작성할 수 있습니다.");
        startSoopOAuthLogin();
        return;
    }

    const editorEl = document.getElementById("applyEditor");
    const name = getLoggedInAuthorNickname() || document.getElementById("applyName").value.trim();
    const category = document.getElementById("applyCategory").value;
    const title = document.getElementById("applyTitle").value.trim();
    const content = extractEditorPlainText(editorEl) || document.getElementById("applyContent").value.trim();
    const resultEl = document.getElementById("applyResult");

    if (!name) {
        showToast("작성자 닉네임을 입력해 주세요.");
        document.getElementById("applyName").focus();
        return;
    }
    if (!title) {
        showToast("게시글 제목을 입력해 주세요.");
        document.getElementById("applyTitle").focus();
        return;
    }
    if (!content) {
        showToast("게시글 본문을 입력해 주세요.");
        editorEl?.focus();
        return;
    }

    const tempHtmlWrap = document.createElement("div");
    if (editorEl) {
        Array.from(editorEl.childNodes).forEach((child) => tempHtmlWrap.appendChild(sanitizeJeybotNode(child)));
    }
    const contentHtml = tempHtmlWrap.innerHTML.trim();
    const authorProfileImage = normalizeClientThumbUrl(currentMember?.profileImage || soopUser?.profileImage || soopUser?.profile_img || "");

    const newApp = {
        id: Date.now(),
        name,
        category,
        title,
        content,
        contentHtml,
        authorId: currentMember?.id || soopUser?.id || "",
        authorProfileImage,
        date: new Date().toLocaleString("ko-KR")
    };

    if (isSupabaseConnected && supabaseClient) {
        const fullPayload = {
            name,
            category,
            title,
            content,
            content_html: contentHtml,
            author_soop_id: currentMember?.id || soopUser?.id || "",
            author_profile_image: authorProfileImage
        };
        let { error } = await supabaseClient.from("applications").insert(fullPayload);
        if (error && /column/i.test(error.message || "")) {
            ({ error } = await supabaseClient.from("applications").insert({
                name,
                category,
                title,
                content,
                author_soop_id: currentMember?.id || soopUser?.id || ""
            }));
        }
        if (error) {
            console.error("Supabase 제이봤 저장 오류:", error);
            showToast("서버 저장 중 오류가 발생했습니다.");
            return;
        }
        resultEl.textContent = "제이봤 글이 정상적으로 게시되었습니다! ♡";
        await fetchApplicationsFromSupabase();
    } else {
        applications.unshift(newApp);
        saveLocal(APPLY_KEY, applications);
        renderApplications();
        resultEl.textContent = "제이봤 글이 이 브라우저에 게시되었습니다. ♡";
    }

    showToast("제이봤에 글이 게시되었습니다! ♡");
    event.target.reset();
    if (editorEl) {
        editorEl.innerHTML = "";
        editorEl.style.fontSize = "";
        editorEl.style.fontFamily = "";
    }
    document.getElementById("applyContent").value = "";
    prefillSoopNickname();
    setApplyPageMode("list");
});

/* ==============================
   13-2. 문의하기 창 (등록 & 관리자 문의함)
============================== */

function setInquiryTab(tab) {
    const gate = document.getElementById("inquiryLoginGate");
    const writePanel = document.getElementById("inquiryWritePanel");
    const listPanel = document.getElementById("inquiryListPanel");
    const writeBtn = document.getElementById("inquiryTabWriteBtn");
    const listBtn = document.getElementById("inquiryTabListBtn");
    if (!writePanel || !listPanel) return;

    if (!isMemberLoggedIn()) {
        if (gate) gate.hidden = false;
        writePanel.hidden = true;
        listPanel.hidden = true;
        return;
    }

    if (gate) gate.hidden = true;
    const showList = tab === "list" && isAdmin;
    writePanel.hidden = showList;
    listPanel.hidden = !showList;
    if (writeBtn) writeBtn.classList.toggle("active", !showList);
    if (listBtn) listBtn.classList.toggle("active", showList);
}

function renderInquiries() {
    const container = document.getElementById("inquiryList");
    const badge = document.getElementById("inquiryCountBadge");
    if (!container || !badge) return;

    badge.textContent = String(inquiries.length);
    container.innerHTML = "";

    if (!isAdmin) {
        setInquiryTab("write");
        return;
    }

    if (inquiries.length === 0) {
        const empty = document.createElement("div");
        empty.className = "empty-state";
        empty.textContent = "아직 접수된 문의가 없습니다.";
        container.appendChild(empty);
        return;
    }

    inquiries.forEach((inq, index) => {
        const item = document.createElement("div");
        item.className = "management-item";

        const info = document.createElement("div");
        info.className = "management-item-info";
        info.style.flexDirection = "column";
        info.style.alignItems = "flex-start";
        info.style.gap = "4px";

        const topLine = document.createElement("div");
        topLine.style.display = "flex";
        topLine.style.gap = "8px";
        topLine.style.alignItems = "center";
        topLine.style.flexWrap = "wrap";

        const titleEl = document.createElement("strong");
        titleEl.textContent = inq.title;

        const metaEl = document.createElement("span");
        metaEl.style.fontSize = "12px";
        metaEl.style.color = "#d6c4f2";
        metaEl.textContent = inq.contact
            ? `${inq.name} (${inq.contact}) · ${inq.date}`
            : `${inq.name} · ${inq.date}`;

        topLine.append(titleEl, metaEl);

        const bodyEl = document.createElement("div");
        bodyEl.style.fontSize = "13px";
        bodyEl.style.color = "#efe6ff";
        bodyEl.style.whiteSpace = "pre-wrap";
        bodyEl.textContent = inq.content;

        info.append(topLine, bodyEl);

        const actions = document.createElement("div");
        actions.className = "management-item-actions";

        const delBtn = document.createElement("button");
        delBtn.className = "delete-button small-btn";
        delBtn.type = "button";
        delBtn.textContent = "삭제";
        delBtn.addEventListener("click", async () => {
            if (!confirm("이 문의 내역을 삭제할까요?")) return;
            if (isSupabaseConnected && supabaseClient && inq.id) {
                const { error } = await supabaseClient.from("inquiries").delete().eq("id", inq.id);
                if (error) {
                    console.error("Supabase 문의 삭제 오류:", error);
                    showToast("서버 문의 삭제 중 오류가 발생했습니다.");
                    return;
                }
            }
            inquiries.splice(index, 1);
            saveLocal(INQUIRY_KEY, inquiries);
            renderInquiries();
            showToast("문의 내역이 삭제되었습니다.");
        });

        actions.appendChild(delBtn);
        item.append(info, actions);
        container.appendChild(item);
    });
}

function openInquiryModal() {
    const resultEl = document.getElementById("inquiryResult");
    if (resultEl) resultEl.textContent = "";
    setInquiryTab("write");
    renderInquiries();
    document.getElementById("inquiryModal").hidden = false;
}

function closeInquiryModal() {
    document.getElementById("inquiryModal").hidden = true;
}

document.getElementById("openInquiryModalBtn").addEventListener("click", openInquiryModal);
document.getElementById("closeInquiryModal").addEventListener("click", closeInquiryModal);
document.getElementById("closeInquiryCancel").addEventListener("click", closeInquiryModal);
document.getElementById("closeInquiryGateBtn").addEventListener("click", closeInquiryModal);
document.getElementById("inquiryGoLoginBtn").addEventListener("click", () => {
    closeInquiryModal();
    if (currentMember) openAdminModal();
    else startSoopOAuthLogin();
});
document.getElementById("inquiryTabWriteBtn").addEventListener("click", () => setInquiryTab("write"));
document.getElementById("inquiryTabListBtn").addEventListener("click", () => setInquiryTab("list"));

document.getElementById("inquiryForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isMemberLoggedIn()) {
        showToast("로그인 후 문의를 보낼 수 있습니다.");
        return;
    }

    const name = document.getElementById("inquiryName").value.trim();
    const title = document.getElementById("inquiryTitle").value.trim();
    const content = document.getElementById("inquiryContent").value.trim();
    const resultEl = document.getElementById("inquiryResult");

    if (!name || !title || !content) return;

    const newInquiry = {
        id: Date.now(),
        name,
        contact: "",
        title,
        content,
        date: new Date().toLocaleString("ko-KR")
    };

    if (isSupabaseConnected && supabaseClient) {
        const { error } = await supabaseClient.from("inquiries").insert({
            name,
            contact: "",
            title,
            content
        });
        if (error) {
            console.error("Supabase 문의 저장 오류:", error);
            showToast("서버 저장 중 오류가 발생했습니다.");
            return;
        }
        resultEl.textContent = "문의가 정상적으로 접수되었습니다! ♡";
        if (isAdmin) await fetchInquiriesFromSupabase();
    } else {
        inquiries.unshift(newInquiry);
        saveLocal(INQUIRY_KEY, inquiries);
        renderInquiries();
        resultEl.textContent = "문의가 이 브라우저에 저장되었습니다. ♡";
    }

    showToast("문의가 접수되었습니다! ♡");
    event.target.reset();
});

/* ==============================
   13-3. 팬아트 갤러리 & 업로드 창
============================== */

let pendingFanartDataUrl = "";
let activeFanartDetailId = null;
let activeFanartItem = null;
let soopFanarts = [];
let fanartSourceFilter = "all"; // "all" | "soop" | "site"
let soopFanartMeta = {
    loaded: false,
    loading: false,
    error: "",
    bbsNo: "",
    boardName: "팬아트",
    boardUrl: `https://ch.sooplive.co.kr/${DEFAULT_SOOP_BJ_ID}`
};

function formatSoopBoardDate(rawDate) {
    const raw = String(rawDate || "").trim();
    if (!raw) return "";
    const parsed = new Date(raw.replace(" ", "T"));
    if (!Number.isNaN(parsed.getTime())) {
        return formatShortDate(parsed);
    }
    const m = raw.match(/\d{4}[-.](\d{1,2})[-.](\d{1,2})/);
    if (m) {
        return `${m[1].padStart(2, "0")}.${m[2].padStart(2, "0")}`;
    }
    return raw.slice(0, 10);
}

function updateSoopFanartStatusUI() {
    const badge = document.getElementById("soopFanartStatusBadge");
    const boardLink = document.getElementById("soopFanartBoardLink");
    const refreshBtn = document.getElementById("refreshSoopFanartsBtn");

    if (boardLink) {
        boardLink.href = soopFanartMeta.boardUrl || `https://ch.sooplive.co.kr/${DEFAULT_SOOP_BJ_ID}`;
    }
    if (refreshBtn) {
        refreshBtn.disabled = soopFanartMeta.loading;
        refreshBtn.textContent = soopFanartMeta.loading ? "불러오는 중..." : "↻ SOOP 새로고침";
    }
    if (!badge) return;

    if (soopFanartMeta.loading) {
        badge.textContent = "💙 SOOP 팬아트 불러오는 중...";
    } else if (soopFanartMeta.error) {
        badge.textContent = "💙 SOOP 연결 대기 (팬페이지 갤러리 표시 중)";
    } else if (soopFanartMeta.loaded) {
        badge.textContent = `💙 SOOP ${soopFanarts.length}작품 연동됨`;
    } else {
        badge.textContent = "💙 SOOP 팬아트 대기";
    }
}

async function loadSoopFanarts({ force = false } = {}) {
    if (soopFanartMeta.loading) return;
    if (soopFanartMeta.loaded && !force) return;

    soopFanartMeta.loading = true;
    soopFanartMeta.error = "";
    updateSoopFanartStatusUI();

    const targetBjId = (liveConfig?.soopBjId || CONFIG.SOOP_BJ_ID || DEFAULT_SOOP_BJ_ID).trim() || DEFAULT_SOOP_BJ_ID;

    try {
        const res = await fetch(`/api/soop/board?bjId=${encodeURIComponent(targetBjId)}`, { cache: "no-store" });
        const contentType = res.headers.get("content-type") || "";
        if (!res.ok || !contentType.includes("application/json")) {
            throw new Error(`HTTP ${res.status}`);
        }
        const data = await res.json();
        if (!data?.ok) {
            throw new Error(data?.error || "SOOP 게시판 응답 오류");
        }

        soopFanartMeta.loaded = true;
        soopFanartMeta.bbsNo = data.bbsNo || "";
        soopFanartMeta.boardName = data.boardName || "팬아트";
        soopFanartMeta.boardUrl = data.boardUrl || `https://ch.sooplive.co.kr/${encodeURIComponent(targetBjId)}`;

        if (Array.isArray(data.posts)) {
            soopFanarts = data.posts.map((post) => ({
                id: `soop_${post.title_no}`,
                titleNo: String(post.title_no || ""),
                source: "soop",
                author: post.user_nick || "SOOP 회원",
                authorId: post.user_id || "",
                authorProfileImage: normalizeClientThumbUrl(post.profile_image || ""),
                title: post.title_name || "(제목 없음)",
                imageUrl: normalizeClientThumbUrl(post.thumb || ""),
                note: post.content_preview || "SOOP 제리츄 방송국 팬아트 게시판 게시글입니다. ♡",
                date: formatSoopBoardDate(post.reg_date),
                regDate: post.reg_date || "",
                url: post.url || `https://ch.sooplive.co.kr/${encodeURIComponent(targetBjId)}/post/${encodeURIComponent(post.title_no)}`,
                likes: 0
            }));
        } else {
            soopFanarts = [];
        }

        if (!data.found && data.message) {
            soopFanartMeta.error = data.message;
        }
    } catch (error) {
        console.warn("SOOP 팬아트 게시판 조회 생략:", error);
        soopFanartMeta.error = error?.message || "SOOP 게시판 조회 실패";
    } finally {
        soopFanartMeta.loading = false;
        updateSoopFanartStatusUI();
        renderFanarts();
    }
}

function getMergedFanarts() {
    const siteItems = fanarts.map((item) => ({ ...item, source: "site" }));
    const soopItems = soopFanarts;
    if (fanartSourceFilter === "soop") return soopItems;
    if (fanartSourceFilter === "site") return siteItems;
    return [...soopItems, ...siteItems];
}

function updateFanartSourceFilterPills() {
    const group = document.getElementById("fanartSourceFilterGroup");
    if (!group) return;
    const totalAll = soopFanarts.length + fanarts.length;
    const labels = {
        all: `전체 (${totalAll})`,
        soop: `💙 SOOP 방송국 (${soopFanarts.length})`,
        site: `💜 팬페이지 등록 (${fanarts.length})`
    };
    Object.entries(labels).forEach(([key, text]) => {
        const btn = group.querySelector(`[data-fanart-source="${key}"]`);
        if (!btn) return;
        btn.textContent = text;
        btn.classList.toggle("active", fanartSourceFilter === key);
    });
}

function toggleFanartLike(fanart) {
    if (!isMemberLoggedIn()) {
        showToast("로그인 후 좋아요를 누를 수 있습니다.");
        showPage("login");
        return;
    }
    const id = fanart.id;
    const alreadyLiked = likedFanartIds.has(id);
    if (alreadyLiked) {
        likedFanartIds.delete(id);
        fanart.likes = Math.max(0, (fanart.likes || 0) - 1);
    } else {
        likedFanartIds.add(id);
        fanart.likes = (fanart.likes || 0) + 1;
    }

    saveLocal(FANART_LIKED_KEY, [...likedFanartIds]);
    saveLocal(FANART_KEY, fanarts);

    if (isSupabaseConnected && supabaseClient && typeof id === "number") {
        supabaseClient.from("fanarts").update({ likes: fanart.likes }).eq("id", id).then(({ error }) => {
            if (error) console.warn("Supabase 팬아트 좋아요 오류:", error);
        });
    }

    renderFanarts();
    if (activeFanartDetailId === id) {
        updateFanartDetailLikeButton(fanart);
    }
}

function updateFanartDetailLikeButton(fanart) {
    const likeBtn = document.getElementById("fanartDetailLikeBtn");
    if (!likeBtn || !fanart) return;
    const liked = likedFanartIds.has(fanart.id);
    likeBtn.textContent = `${liked ? "♥" : "♡"} 좋아요 ${fanart.likes || 0}`;
    likeBtn.classList.toggle("liked", liked);
}

async function deleteFanartItem(fanart) {
    if (!isAdmin) return;
    if (!confirm("이 팬아트를 삭제할까요?")) return;

    if (isSupabaseConnected && supabaseClient && typeof fanart.id === "number") {
        const { error } = await supabaseClient.from("fanarts").delete().eq("id", fanart.id);
        if (error) {
            console.error("Supabase 팬아트 삭제 오류:", error);
            showToast("서버 팬아트 삭제 중 오류가 발생했습니다.");
            return;
        }
    }

    fanarts = fanarts.filter((item) => item.id !== fanart.id);
    likedFanartIds.delete(fanart.id);
    saveLocal(FANART_KEY, fanarts);
    saveLocal(FANART_LIKED_KEY, [...likedFanartIds]);

    if (activeFanartDetailId === fanart.id) {
        closeFanartDetailModal();
    }
    renderFanarts();
    showToast("팬아트가 삭제되었습니다.");
}

function renderFanarts() {
    const grid = document.getElementById("fanartGrid");
    const badge = document.getElementById("fanartCountBadge");
    if (!grid || !badge) return;

    updateFanartSourceFilterPills();
    updateSoopFanartStatusUI();

    const list = getMergedFanarts();
    badge.textContent = `${list.length}작품`;
    grid.innerHTML = "";

    if (list.length === 0) {
        const empty = document.createElement("div");
        empty.className = "empty-state";
        empty.style.gridColumn = "1 / -1";
        if (fanartSourceFilter === "soop") {
            empty.textContent = soopFanartMeta.loading
                ? "💙 SOOP 방송국 팬아트 게시판을 불러오는 중이에요..."
                : "SOOP 방송국 '팬아트' 게시판에서 불러온 작품이 아직 없습니다.";
        } else {
            empty.textContent = "아직 등록된 팬아트가 없어요. 첫 번째 팬아트를 올려주세요! ♡";
        }
        grid.appendChild(empty);
        return;
    }

    list.forEach((fanart) => {
        const isSoop = fanart.source === "soop";
        const card = document.createElement("article");
        card.className = "fanart-card";

        const thumbWrap = document.createElement("div");
        thumbWrap.className = "fanart-thumb-wrap";
        thumbWrap.addEventListener("click", () => openFanartDetailModal(fanart));

        const srcTag = document.createElement("span");
        srcTag.className = `fanart-source-tag ${isSoop ? "is-soop" : "is-site"}`;
        srcTag.textContent = isSoop ? "💙 SOOP" : "💜 팬페이지";
        thumbWrap.appendChild(srcTag);

        if (fanart.imageUrl) {
            const img = document.createElement("img");
            img.src = fanart.imageUrl;
            img.alt = `${fanart.title} - ${fanart.author}`;
            img.loading = "lazy";
            img.referrerPolicy = "no-referrer";
            img.addEventListener("error", () => {
                if (!img.dataset.fallbackUsed) {
                    img.dataset.fallbackUsed = "1";
                    img.src = "assets/jerrychu-character.png";
                }
            });
            thumbWrap.appendChild(img);
        } else {
            const noThumb = document.createElement("div");
            noThumb.className = "fanart-no-thumb";
            noThumb.innerHTML = `<span style="font-size:24px;">🎨</span><span>${isSoop ? "SOOP 팬아트 게시글" : "이미지 없음"}</span>`;
            thumbWrap.appendChild(noThumb);
        }

        const body = document.createElement("div");
        body.className = "fanart-card-body";

        const titleEl = document.createElement("h3");
        titleEl.className = "fanart-card-title";
        titleEl.textContent = fanart.title;
        titleEl.addEventListener("click", () => openFanartDetailModal(fanart));

        const footer = document.createElement("div");
        footer.className = "fanart-card-footer";

        const authorWrap = document.createElement("span");
        authorWrap.className = "fanart-author-wrap";
        authorWrap.appendChild(createSoopAvatarElement({
            imageUrl: resolveAuthorAvatar(fanart.authorId, fanart.author, fanart.authorProfileImage),
            nickname: fanart.author,
            size: "xs"
        }));

        const authorEl = document.createElement("span");
        authorEl.className = "fanart-card-author";
        authorEl.textContent = `${fanart.author} · ${fanart.date || ""}`;
        authorWrap.appendChild(authorEl);

        const actions = document.createElement("div");
        actions.className = "fanart-card-actions";

        if (isSoop) {
            const extLink = document.createElement("a");
            extLink.className = "fanart-soop-pill";
            extLink.href = fanart.url;
            extLink.target = "_blank";
            extLink.rel = "noopener";
            extLink.textContent = "원본 글 ↗";
            extLink.addEventListener("click", (event) => event.stopPropagation());
            actions.appendChild(extLink);
        } else {
            const cCount = getCommentCount("fanart", fanart.id);
            if (cCount > 0) {
                const cBadge = document.createElement("span");
                cBadge.className = "comment-count-pill";
                cBadge.textContent = `💬 ${cCount}`;
                actions.appendChild(cBadge);
            }

            const likeBtn = document.createElement("button");
            likeBtn.type = "button";
            likeBtn.className = "fanart-like-btn";
            const liked = likedFanartIds.has(fanart.id);
            likeBtn.classList.toggle("liked", liked);
            likeBtn.textContent = `${liked ? "♥" : "♡"} ${fanart.likes || 0}`;
            likeBtn.addEventListener("click", () => toggleFanartLike(fanart));
            actions.appendChild(likeBtn);

            if (isAdmin) {
                const delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.className = "delete-button small-btn";
                delBtn.textContent = "삭제";
                delBtn.addEventListener("click", () => deleteFanartItem(fanart));
                actions.appendChild(delBtn);
            }
        }

        footer.append(authorWrap, actions);
        body.append(titleEl, footer);
        card.append(thumbWrap, body);
        grid.appendChild(card);
    });
}

function bindImageDropZone({ zoneEl, inputEl = null, onFile, clickToOpen = false }) {
    if (!zoneEl || zoneEl.dataset.dropBound === "true") return;
    zoneEl.dataset.dropBound = "true";

    let dragDepth = 0;
    const hasDraggedFiles = (event) => {
        const types = event.dataTransfer?.types;
        return Boolean(types && Array.from(types).includes("Files"));
    };

    if (clickToOpen && inputEl) {
        zoneEl.addEventListener("click", (event) => {
            if (event.target === inputEl || event.target.closest("input, button, a, textarea, select")) return;
            inputEl.click();
        });
    }

    zoneEl.addEventListener("dragenter", (event) => {
        if (!hasDraggedFiles(event)) return;
        event.preventDefault();
        dragDepth += 1;
        zoneEl.classList.add("is-dragover");
    });

    zoneEl.addEventListener("dragover", (event) => {
        if (!hasDraggedFiles(event)) return;
        event.preventDefault();
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = "copy";
        }
        zoneEl.classList.add("is-dragover");
    });

    zoneEl.addEventListener("dragleave", (event) => {
        if (!hasDraggedFiles(event)) return;
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) {
            zoneEl.classList.remove("is-dragover");
        }
    });

    zoneEl.addEventListener("drop", async (event) => {
        if (!hasDraggedFiles(event)) return;
        event.preventDefault();
        dragDepth = 0;
        zoneEl.classList.remove("is-dragover");

        const file = event.dataTransfer?.files?.[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) {
            showToast("이미지 파일만 업로드할 수 있습니다.");
            return;
        }
        if (typeof onFile === "function") {
            await onFile(file);
        }
    });
}

function compressImageFile(file, maxDimension = 1200) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const img = new Image();
            img.onload = () => {
                let { width, height } = img;
                if (width > maxDimension || height > maxDimension) {
                    const ratio = Math.min(maxDimension / width, maxDimension / height);
                    width = Math.round(width * ratio);
                    height = Math.round(height * ratio);
                }
                const canvas = document.createElement("canvas");
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL("image/jpeg", 0.85));
            };
            img.onerror = reject;
            img.src = reader.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

function updateFanartUploadPreview(src) {
    const box = document.getElementById("fanartPreviewBox");
    const img = document.getElementById("fanartPreviewImg");
    if (!box || !img) return;
    if (src) {
        img.src = src;
        box.hidden = false;
    } else {
        img.src = "";
        box.hidden = true;
    }
}

function openFanartUploadModal() {
    if (!isMemberLoggedIn()) {
        showToast("로그인 후 팬아트를 올릴 수 있습니다.");
        showPage("login");
        return;
    }
    pendingFanartDataUrl = "";
    document.getElementById("fanartForm").reset();
    prefillSoopNickname();
    updateFanartUploadPreview("");
    document.getElementById("fanartUploadModal").hidden = false;
}

function closeFanartUploadModal() {
    document.getElementById("fanartUploadModal").hidden = true;
}

async function openFanartDetailModal(fanart) {
    const isSoop = fanart.source === "soop";
    activeFanartDetailId = fanart.id;
    activeFanartItem = fanart;
    activeCommentEditingId = null;

    document.getElementById("fanartDetailTitle").textContent = fanart.title;
    const img = document.getElementById("fanartDetailImg");
    img.referrerPolicy = "no-referrer";
    img.onerror = () => {
        if (!img.dataset.fallbackUsed) {
            img.dataset.fallbackUsed = "1";
            img.src = "assets/jerrychu-character.png";
        }
    };
    delete img.dataset.fallbackUsed;
    img.src = fanart.imageUrl || "assets/jerrychu-character.png";
    img.alt = fanart.title;

    const shownDate = isSoop ? (fanart.regDate || fanart.date || "") : (fanart.date || "");
    document.getElementById("fanartDetailMeta").textContent = `${fanart.author} · ${shownDate}`;
    mountAuthorAvatar("fanartDetailAuthorAvatar", {
        imageUrl: resolveAuthorAvatar(fanart.authorId, fanart.author, fanart.authorProfileImage),
        nickname: fanart.author || "팬",
        size: "sm"
    });
    const noteEl = document.getElementById("fanartDetailNote");
    if (noteEl) {
        noteEl.style.whiteSpace = "pre-wrap";
        renderAutoLinkedTextInto(
            noteEl,
            fanart.note || (isSoop ? "SOOP 제리츄 방송국 팬아트 게시판 게시글입니다." : "작성된 한마디가 없습니다."),
            { allowVideoEmbed: true }
        );
    }

    const soopLink = document.getElementById("fanartDetailSoopLink");
    const likeBtn = document.getElementById("fanartDetailLikeBtn");
    const delBtn = document.getElementById("fanartDetailDeleteBtn");
    const commentsMount = document.getElementById("fanartDetailCommentsMount");

    if (soopLink) {
        soopLink.hidden = !isSoop;
        if (isSoop) soopLink.href = fanart.url || soopFanartMeta.boardUrl;
    }
    if (likeBtn) likeBtn.hidden = isSoop;
    if (delBtn) delBtn.hidden = isSoop || !isAdmin;
    if (commentsMount) commentsMount.hidden = isSoop;

    if (!isSoop) {
        updateFanartDetailLikeButton(fanart);
        renderCommentSection({
            mountId: "fanartDetailCommentsMount",
            boardType: "fanart",
            postId: fanart.id
        });
    }

    document.getElementById("fanartDetailModal").hidden = false;

    if (!isSoop && isSupabaseConnected && typeof fanart.id === "number") {
        await fetchCommentsForPost("fanart", fanart.id);
        if (activeFanartDetailId === fanart.id) {
            renderCommentSection({
                mountId: "fanartDetailCommentsMount",
                boardType: "fanart",
                postId: fanart.id
            });
            renderFanarts();
        }
    }
}

function closeFanartDetailModal() {
    activeFanartDetailId = null;
    activeFanartItem = null;
    activeCommentEditingId = null;
    const noteEl = document.getElementById("fanartDetailNote");
    if (noteEl) noteEl.innerHTML = "";
    document.getElementById("fanartDetailModal").hidden = true;
}

document.getElementById("fanartSourceFilterGroup")?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-fanart-source]");
    if (!btn) return;
    fanartSourceFilter = btn.dataset.fanartSource || "all";
    renderFanarts();
});

document.getElementById("refreshSoopFanartsBtn")?.addEventListener("click", () => {
    loadSoopFanarts({ force: true });
});

document.getElementById("openFanartUploadBtn").addEventListener("click", openFanartUploadModal);
document.getElementById("closeFanartUploadModal").addEventListener("click", closeFanartUploadModal);
document.getElementById("cancelFanartUploadBtn").addEventListener("click", closeFanartUploadModal);
document.getElementById("closeFanartDetailModal").addEventListener("click", closeFanartDetailModal);
document.getElementById("closeFanartDetailConfirm").addEventListener("click", closeFanartDetailModal);

document.getElementById("fanartDetailLikeBtn").addEventListener("click", () => {
    const fanart = fanarts.find((item) => item.id === activeFanartDetailId);
    if (fanart) toggleFanartLike(fanart);
});

document.getElementById("fanartDetailDeleteBtn").addEventListener("click", () => {
    const fanart = fanarts.find((item) => item.id === activeFanartDetailId);
    if (fanart) deleteFanartItem(fanart);
});

async function handleFanartImageFile(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
        showToast("이미지 파일만 업로드할 수 있습니다.");
        return;
    }
    try {
        pendingFanartDataUrl = await compressImageFile(file);
        updateFanartUploadPreview(pendingFanartDataUrl);
    } catch {
        showToast("이미지를 불러오는 중 오류가 발생했습니다.");
    }
}

document.getElementById("fanartFileInput").addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) handleFanartImageFile(file);
});

bindImageDropZone({
    zoneEl: document.getElementById("fanartDropZone"),
    inputEl: document.getElementById("fanartFileInput"),
    onFile: handleFanartImageFile,
    clickToOpen: true
});

bindImageDropZone({
    zoneEl: document.getElementById("fanartPreviewBox"),
    inputEl: document.getElementById("fanartFileInput"),
    onFile: handleFanartImageFile,
    clickToOpen: true
});

document.getElementById("fanartForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isMemberLoggedIn()) {
        showToast("로그인 후 팬아트를 올릴 수 있습니다.");
        return;
    }
    const author = getLoggedInAuthorNickname() || document.getElementById("fanartAuthor").value.trim();
    const title = document.getElementById("fanartTitle").value.trim();
    const note = document.getElementById("fanartNote").value.trim();
    const imageUrl = pendingFanartDataUrl;

    if (!author || !title) return;
    if (!imageUrl) {
        showToast("이미지 파일을 선택해 주세요.");
        return;
    }

    const displayDate = formatShortDate(today);
    const authorId = currentMember?.id || soopUser?.id || "";
    const authorProfileImage = normalizeClientThumbUrl(currentMember?.profileImage || soopUser?.profileImage || soopUser?.profile_img || "");
    let newId = Date.now();

    if (isSupabaseConnected && supabaseClient) {
        const fullPayload = {
            author,
            title,
            image_url: imageUrl,
            note,
            display_date: displayDate,
            likes: 0,
            author_soop_id: authorId,
            author_profile_image: authorProfileImage
        };
        let { data, error } = await supabaseClient
            .from("fanarts")
            .insert(fullPayload)
            .select()
            .single();
        if (error && /column/i.test(error.message || "")) {
            ({ data, error } = await supabaseClient
                .from("fanarts")
                .insert({ author, title, image_url: imageUrl, note, display_date: displayDate, likes: 0 })
                .select()
                .single());
        }
        if (error) {
            console.error("Supabase 팬아트 등록 오류:", error);
            showToast("서버 저장 중 오류가 발생했습니다.");
            return;
        }
        if (data) newId = data.id;
    }

    fanarts.unshift({
        id: newId,
        author,
        authorId,
        authorProfileImage,
        title,
        imageUrl,
        note,
        likes: 0,
        date: displayDate
    });

    saveLocal(FANART_KEY, fanarts);
    renderFanarts();
    closeFanartUploadModal();
    showToast("팬아트가 등록되었습니다! ♡");
});

/* ==============================
   13-3b. 방셀 (헤어 + 의상 세트 신청 & 설정)
============================== */

function mapSupabaseKarmaRequestRow(row) {
    return {
        id: row.id,
        authorId: row.author_id || "",
        authorNick: row.author_nick || "SOOP 회원",
        authorProfileImage: row.author_profile_image || "",
        hairId: row.hair_id || "",
        hairLabel: row.hair_label || row.hair_id || "",
        outfitId: row.outfit_id || "",
        outfitLabel: row.outfit_label || row.outfit_id || "",
        note: row.note || "",
        status: row.status === "done" ? "done" : "pending",
        createdAt: row.created_at || new Date().toISOString()
    };
}

function canManageKarmaRequest(item) {
    if (isAdmin) return true;
    const myId = String(currentMember?.id || soopUser?.id || "").trim().toLowerCase();
    const authorId = String(item?.authorId || "").trim().toLowerCase();
    if (myId && authorId) return myId === authorId;

    const authorNick = String(item?.authorNick || "").trim().toLowerCase();
    if (!authorId && authorNick) {
        const myNicks = [
            getLoggedInAuthorNickname(),
            currentMember?.nickname,
            soopUser?.nickname
        ]
            .map((v) => String(v || "").trim().toLowerCase())
            .filter(Boolean);
        return myNicks.includes(authorNick);
    }
    return false;
}

async function fetchKarmaFromSupabase() {
    if (!isSupabaseConnected || !supabaseClient) return;

    try {
        const [{ data: cfgData, error: cfgErr }, { data: reqData, error: reqErr }] = await Promise.all([
            supabaseClient
                .from("karma_config")
                .select("id, hair_image, outfit_image, hair_items, outfit_items, updated_at")
                .eq("id", 1)
                .maybeSingle(),
            supabaseClient
                .from("karma_requests")
                .select("id, author_id, author_nick, author_profile_image, hair_id, hair_label, outfit_id, outfit_label, note, status, created_at")
                .order("created_at", { ascending: false })
        ]);

        if (!cfgErr && cfgData) {
            karmaConfig = normalizeKarmaConfig(cfgData);
            saveLocal(KARMA_CONFIG_KEY, karmaConfig);
        }

        if (!reqErr && Array.isArray(reqData)) {
            karmaRequests = reqData.map(mapSupabaseKarmaRequestRow);
            saveLocal(KARMA_REQUESTS_KEY, karmaRequests);
        }
    } catch (error) {
        console.warn("방셀 데이터 조회 오류:", error);
    }
}

function getKarmaItemById(items, targetId) {
    if (!Array.isArray(items) || !targetId) return null;
    return items.find((item) => item.id === targetId) || null;
}

function formatKarmaItemsForTextarea(items) {
    if (!Array.isArray(items)) return "";
    return items.map((item) => (item.id === item.label ? item.label : `${item.id} | ${item.label}`)).join("\n");
}

function parseKarmaItemsFromTextarea(rawText, fallback) {
    const lines = String(rawText || "")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    if (!lines.length) return fallback.map((item) => ({ ...item }));

    const usedIds = new Set();
    return lines.map((line, index) => {
        let id = "";
        let label = line;
        if (line.includes("|")) {
            const parts = line.split("|");
            id = parts[0].trim();
            label = parts.slice(1).join("|").trim() || id;
        } else {
            const dotMatch = line.match(/^([A-Za-z0-9가-힣_-]+)\.\s*(.+)$/);
            id = dotMatch ? dotMatch[1].trim() : line;
            label = line;
        }
        if (!id) id = String(index + 1);
        let uniqueId = id;
        let suffix = 2;
        while (usedIds.has(uniqueId)) {
            uniqueId = `${id}${suffix}`;
            suffix += 1;
        }
        usedIds.add(uniqueId);
        return { id: uniqueId, label };
    });
}

function updateKarmaSummaryUI() {
    const selectedHair = getKarmaItemById(karmaConfig.hairItems, selectedKarmaHairId);
    const selectedOutfit = getKarmaItemById(karmaConfig.outfitItems, selectedKarmaOutfitId);

    const hairBadge = document.getElementById("karmaSelectedHairBadge");
    if (hairBadge) {
        hairBadge.textContent = selectedHair ? `헤어 ${selectedHair.label}` : "미선택";
        hairBadge.classList.toggle("is-active", Boolean(selectedHair));
    }

    const outfitBadge = document.getElementById("karmaSelectedOutfitBadge");
    if (outfitBadge) {
        outfitBadge.textContent = selectedOutfit ? selectedOutfit.label : "미선택";
        outfitBadge.classList.toggle("is-active", Boolean(selectedOutfit));
    }

    const summaryPill = document.getElementById("karmaSetSummaryPill");
    if (summaryPill) {
        if (selectedHair && selectedOutfit) {
            summaryPill.textContent = `헤어 ${selectedHair.label} + 의상 ${selectedOutfit.label}`;
            summaryPill.classList.add("is-ready");
        } else if (selectedHair) {
            summaryPill.textContent = `헤어 ${selectedHair.label} 선택됨 · 의상 1개도 선택해 주세요`;
            summaryPill.classList.remove("is-ready");
        } else if (selectedOutfit) {
            summaryPill.textContent = `의상 ${selectedOutfit.label} 선택됨 · 헤어 1개도 선택해 주세요`;
            summaryPill.classList.remove("is-ready");
        } else {
            summaryPill.textContent = "헤어 1개 + 의상 1개를 선택해 주세요";
            summaryPill.classList.remove("is-ready");
        }
    }
}

function renderKarmaSelectors() {
    const hairImg = document.getElementById("karmaHairSheetImg");
    if (hairImg) {
        hairImg.src = karmaConfig.hairImage || defaultKarmaConfig.hairImage;
    }
    const outfitImg = document.getElementById("karmaOutfitSheetImg");
    if (outfitImg) {
        outfitImg.src = karmaConfig.outfitImage || defaultKarmaConfig.outfitImage;
    }

    if (selectedKarmaHairId && !getKarmaItemById(karmaConfig.hairItems, selectedKarmaHairId)) {
        selectedKarmaHairId = "";
    }
    if (selectedKarmaOutfitId && !getKarmaItemById(karmaConfig.outfitItems, selectedKarmaOutfitId)) {
        selectedKarmaOutfitId = "";
    }

    const hairGrid = document.getElementById("karmaHairSelectorGrid");
    if (hairGrid) {
        hairGrid.innerHTML = "";
        karmaConfig.hairItems.forEach((item) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "karma-option-btn";
            btn.classList.toggle("is-selected", selectedKarmaHairId === item.id);
            btn.setAttribute("aria-pressed", selectedKarmaHairId === item.id ? "true" : "false");

            const tag = document.createElement("span");
            tag.className = "karma-option-kind";
            tag.textContent = "HAIR";

            const label = document.createElement("span");
            label.className = "karma-option-label";
            label.textContent = /^\d+$/.test(item.label) ? `${item.label}번 헤어` : item.label;

            btn.append(tag, label);
            btn.addEventListener("click", () => {
                selectedKarmaHairId = selectedKarmaHairId === item.id ? "" : item.id;
                renderKarmaSelectors();
            });
            hairGrid.appendChild(btn);
        });
    }

    const outfitGrid = document.getElementById("karmaOutfitSelectorGrid");
    if (outfitGrid) {
        outfitGrid.innerHTML = "";
        karmaConfig.outfitItems.forEach((item) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "karma-option-btn";
            btn.classList.toggle("is-selected", selectedKarmaOutfitId === item.id);
            btn.setAttribute("aria-pressed", selectedKarmaOutfitId === item.id ? "true" : "false");

            const tag = document.createElement("span");
            tag.className = "karma-option-kind";
            tag.textContent = "OUTFIT";

            const label = document.createElement("span");
            label.className = "karma-option-label";
            label.textContent = item.label;

            btn.append(tag, label);
            btn.addEventListener("click", () => {
                selectedKarmaOutfitId = selectedKarmaOutfitId === item.id ? "" : item.id;
                renderKarmaSelectors();
            });
            outfitGrid.appendChild(btn);
        });
    }

    updateKarmaSummaryUI();
}

function getKarmaAuthorGroupKey(item) {
    const nick = String(item?.authorNick || "").trim().toLowerCase();
    const id = String(item?.authorId || "").trim().toLowerCase();
    if (nick && nick !== "soop 회원") return `nick:${nick}`;
    if (id) return `id:${id}`;
    return `nick:${nick || "guest"}`;
}

function buildKarmaSetTokenElement(item) {
    const token = document.createElement("span");
    token.className = "karma-set-token";
    if (item.status === "done") {
        token.classList.add("is-done");
    }

    const hairText = item.hairLabel || item.hairId || "";
    const outfitText = item.outfitLabel || item.outfitId || "";
    const comboText = `${hairText} + ${outfitText}`;

    const stack = document.createElement("span");
    stack.className = "karma-set-stack";

    const hairRow = document.createElement("span");
    hairRow.className = "karma-set-hair-row";
    const hairPrefix = document.createElement("span");
    hairPrefix.className = "karma-set-prefix";
    hairPrefix.textContent = "헤어";
    const hairVal = document.createElement("span");
    hairVal.className = "karma-hair-tag";
    hairVal.textContent = hairText;
    hairRow.append(hairPrefix, hairVal);

    const outfitRow = document.createElement("span");
    outfitRow.className = "karma-set-outfit-row";
    const outfitPrefix = document.createElement("span");
    outfitPrefix.className = "karma-set-prefix";
    outfitPrefix.textContent = "의상";
    const outfitVal = document.createElement("span");
    outfitVal.className = "karma-outfit-tag";
    outfitVal.textContent = outfitText;
    outfitRow.append(outfitPrefix, outfitVal);

    stack.append(hairRow, outfitRow);
    token.appendChild(stack);

    if (item.note) {
        token.title = `${comboText} · 메모: ${item.note}`;
    } else {
        token.title = item.status === "done" ? `${comboText} (적용 완료)` : comboText;
    }

    if (item.status === "done" || isAdmin || canManageKarmaRequest(item)) {
        const tokenTools = document.createElement("span");
        tokenTools.className = "karma-token-tools";

        if (item.status === "done") {
            const doneTag = document.createElement("span");
            doneTag.className = "karma-set-done-mark";
            doneTag.textContent = "완료";
            tokenTools.appendChild(doneTag);
        }

        if (isAdmin) {
            const toggleBtn = document.createElement("button");
            toggleBtn.type = "button";
            toggleBtn.className = "karma-inline-btn";
            toggleBtn.title = item.status === "done" ? "대기로 변경" : "완료 처리";
            toggleBtn.textContent = item.status === "done" ? "↺" : "✓";
            toggleBtn.addEventListener("click", () => toggleKarmaRequestStatus(item.id));
            tokenTools.appendChild(toggleBtn);
        }

        if (canManageKarmaRequest(item)) {
            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.className = "karma-inline-btn is-del";
            delBtn.title = `${comboText} 삭제`;
            delBtn.setAttribute("aria-label", `${comboText} 삭제`);
            delBtn.textContent = "×";
            delBtn.addEventListener("click", () => deleteKarmaRequest(item.id));
            tokenTools.appendChild(delBtn);
        }

        token.appendChild(tokenTools);
    }

    return token;
}

function renderKarmaRequests() {
    const list = document.getElementById("karmaRequestList");
    const countBadge = document.getElementById("karmaRequestCountBadge");
    const summaryBadge = document.getElementById("karmaPendingSummaryBadge");
    const tableHead = document.getElementById("karmaTableHead");
    if (!list) return;

    document.querySelectorAll("[data-karma-filter]").forEach((btn) => {
        const isActive = (btn.dataset.karmaFilter || "all") === karmaStatusFilter;
        btn.classList.toggle("active", isActive);
    });

    const totalCount = karmaRequests.length;
    const doneCount = karmaRequests.filter((item) => item.status === "done").length;
    const pendingCount = totalCount - doneCount;
    if (summaryBadge) {
        summaryBadge.textContent = `대기 ${pendingCount} · 완료 ${doneCount}`;
    }

    list.innerHTML = "";
    if (!totalCount) {
        if (countBadge) countBadge.textContent = "총 0건";
        if (tableHead) tableHead.hidden = true;
        const empty = document.createElement("div");
        empty.className = "karma-empty-state";
        empty.textContent = "아직 신청된 방셀 세트가 없습니다. 첫 번째 헤어 + 의상 세트를 신청해 보세요 ♡";
        list.appendChild(empty);
        return;
    }

    const normQuery = karmaSearchQuery.trim().toLowerCase();
    const filteredItems = karmaRequests.filter((item) => {
        const statusOk = karmaStatusFilter === "all"
            || (karmaStatusFilter === "done" ? item.status === "done" : item.status !== "done");
        if (!statusOk) return false;
        if (!normQuery) return true;
        const hay = `${item.authorNick || ""} ${item.hairLabel || item.hairId || ""} ${item.outfitLabel || item.outfitId || ""} ${item.note || ""}`.toLowerCase();
        return hay.includes(normQuery);
    });

    const sorted = [...filteredItems].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const groupMap = new Map();

    sorted.forEach((item) => {
        const key = getKarmaAuthorGroupKey(item);
        if (!groupMap.has(key)) {
            groupMap.set(key, {
                key,
                authorId: item.authorId || "",
                authorNick: item.authorNick || "SOOP 회원",
                authorProfileImage: item.authorProfileImage || "",
                latestAt: item.createdAt,
                items: []
            });
        }
        const group = groupMap.get(key);
        if (!group.authorProfileImage && item.authorProfileImage) {
            group.authorProfileImage = item.authorProfileImage;
        }
        if (!group.authorId && item.authorId) {
            group.authorId = item.authorId;
        }
        group.items.push(item);
    });

    const isMyKarmaGroup = (group) => {
        const myId = String(currentMember?.id || soopUser?.id || "").trim().toLowerCase();
        const myNicks = [
            getLoggedInAuthorNickname(),
            currentMember?.nickname,
            soopUser?.nickname
        ]
            .map((v) => String(v || "").trim().toLowerCase())
            .filter((v) => v && v !== "soop 회원");
        if (myId) {
            const groupIds = [group.authorId, ...(group.items || []).map((i) => i.authorId)]
                .map((v) => String(v || "").trim().toLowerCase())
                .filter(Boolean);
            if (groupIds.includes(myId)) return true;
        }
        const groupNick = String(group.authorNick || "").trim().toLowerCase();
        return Boolean(groupNick && myNicks.includes(groupNick));
    };

    const groups = Array.from(groupMap.values()).sort((a, b) => {
        const aMine = isMyKarmaGroup(a);
        const bMine = isMyKarmaGroup(b);
        if (aMine !== bMine) return aMine ? -1 : 1;
        return new Date(b.latestAt) - new Date(a.latestAt);
    });
    if (countBadge) {
        countBadge.textContent = groups.length < filteredItems.length
            ? `총 ${filteredItems.length}건 (${groups.length}명)`
            : `총 ${filteredItems.length}건`;
    }

    if (!groups.length) {
        if (tableHead) tableHead.hidden = true;
        const empty = document.createElement("div");
        empty.className = "karma-empty-state";
        empty.textContent = "조건에 맞는 방셀 신청 내역이 없습니다.";
        list.appendChild(empty);
        return;
    }

    if (tableHead) tableHead.hidden = false;

    groups.forEach((group) => {
        const isMine = isMyKarmaGroup(group);
        const card = document.createElement("article");
        card.className = "karma-request-item karma-request-row";
        if (isMine) {
            card.classList.add("is-mine");
        }
        const allDone = group.items.every((entry) => entry.status === "done");
        if (allDone) {
            card.classList.add("is-done");
        }

        const line = document.createElement("div");
        line.className = "karma-request-line";

        const authorWrap = document.createElement("div");
        authorWrap.className = "karma-request-author";
        const avatar = createSoopAvatarElement({
            imageUrl: resolveAuthorAvatar(group.authorId, group.authorNick, group.authorProfileImage),
            nickname: group.authorNick || "SOOP 회원",
            size: "xs"
        });
        const authorName = document.createElement("strong");
        authorName.className = "karma-author-name";
        authorName.textContent = group.authorNick || "SOOP 회원";
        authorWrap.append(avatar, authorName);

        if (isMine) {
            const mineBadge = document.createElement("span");
            mineBadge.className = "karma-mine-badge";
            mineBadge.textContent = "내 신청";
            authorWrap.appendChild(mineBadge);
        }

        if (group.items.length > 1) {
            const countPill = document.createElement("span");
            countPill.className = "karma-author-count";
            countPill.textContent = `${group.items.length}`;
            countPill.title = `${group.items.length}세트 신청`;
            authorWrap.appendChild(countPill);
        }

        const setsWrap = document.createElement("div");
        setsWrap.className = "karma-request-sets";
        const orderedItems = [...group.items].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        orderedItems.forEach((item, idx) => {
            if (idx > 0) {
                const sep = document.createElement("span");
                sep.className = "karma-set-sep";
                sep.textContent = "/";
                setsWrap.appendChild(sep);
            }
            setsWrap.appendChild(buildKarmaSetTokenElement(item));
        });

        const memoWrap = document.createElement("div");
        memoWrap.className = "karma-memo-col";
        const notesWithText = orderedItems
            .map((item) => ({ combo: `${item.hairLabel || item.hairId}+${item.outfitLabel || item.outfitId}`, note: String(item.note || "").trim() }))
            .filter((entry) => entry.note);
        if (notesWithText.length) {
            memoWrap.textContent = notesWithText
                .map((entry) => (orderedItems.length > 1 ? `[${entry.combo}] ${entry.note}` : entry.note))
                .join(" · ");
        } else {
            memoWrap.classList.add("is-empty");
            memoWrap.textContent = "-";
        }

        const metaWrap = document.createElement("div");
        metaWrap.className = "karma-request-actions";

        const timeEl = document.createElement("span");
        timeEl.className = "karma-request-time";
        timeEl.textContent = formatShortDate(group.latestAt);
        metaWrap.appendChild(timeEl);

        if (group.items.length > 1 && group.items.every((entry) => canManageKarmaRequest(entry))) {
            const deleteAllBtn = document.createElement("button");
            deleteAllBtn.type = "button";
            deleteAllBtn.className = "delete-button small-btn";
            deleteAllBtn.textContent = "전체 삭제";
            deleteAllBtn.addEventListener("click", () => deleteKarmaRequestGroup(group));
            metaWrap.appendChild(deleteAllBtn);
        }

        line.append(authorWrap, setsWrap, memoWrap, metaWrap);
        card.appendChild(line);

        list.appendChild(card);
    });
}

function renderKarmaPage() {
    renderKarmaSelectors();
    renderKarmaRequests();
    prefillSoopNickname();
}

document.getElementById("jumpToKarmaListBtn")?.addEventListener("click", () => {
    document.getElementById("karmaRequestSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
});

document.getElementById("karmaStatusFilterGroup")?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-karma-filter]");
    if (!btn) return;
    karmaStatusFilter = btn.dataset.karmaFilter || "all";
    renderKarmaRequests();
});

document.getElementById("karmaSearchInput")?.addEventListener("input", (event) => {
    karmaSearchQuery = event.target.value || "";
    renderKarmaRequests();
});

async function toggleKarmaRequestStatus(requestId) {
    if (!isAdmin) return;
    const target = karmaRequests.find((item) => item.id === requestId);
    if (!target) return;
    const nextStatus = target.status === "done" ? "pending" : "done";
    target.status = nextStatus;
    saveLocal(KARMA_REQUESTS_KEY, karmaRequests);
    renderKarmaRequests();

    if (isSupabaseConnected && supabaseClient) {
        const { error } = await supabaseClient
            .from("karma_requests")
            .update({ status: nextStatus })
            .eq("id", requestId);
        if (error) {
            console.error("방셀 상태 변경 오류:", error);
            showToast("상태 변경 동기화 실패 (Supabase)");
            return;
        }
    }
    showToast(nextStatus === "done" ? "방셀 신청을 완료 처리했습니다!" : "대기 상태로 변경했습니다.");
}

async function deleteKarmaRequest(requestId) {
    const target = karmaRequests.find((item) => item.id === requestId);
    if (!target) return;
    if (!canManageKarmaRequest(target)) {
        showToast("본인이 작성한 방셀 신청만 삭제할 수 있습니다.");
        return;
    }
    if (!confirm("이 방셀 신청을 삭제할까요?")) return;

    if (isSupabaseConnected && supabaseClient) {
        const { error } = await supabaseClient
            .from("karma_requests")
            .delete()
            .eq("id", requestId);
        if (error) {
            console.error("방셀 삭제 오류:", error);
            showToast("삭제 반영 실패 (Supabase)");
            return;
        }
    }

    karmaRequests = karmaRequests.filter((item) => item.id !== requestId);
    saveLocal(KARMA_REQUESTS_KEY, karmaRequests);
    renderKarmaRequests();
    showToast("방셀 신청이 삭제되었습니다.");
}

async function deleteKarmaRequestGroup(group) {
    if (!group || !Array.isArray(group.items) || !group.items.length) return;
    if (!group.items.every((item) => canManageKarmaRequest(item))) {
        showToast("본인이 작성한 방셀 신청만 삭제할 수 있습니다.");
        return;
    }
    if (!confirm(`${group.authorNick || "회원"}님의 방셀 신청 ${group.items.length}건을 모두 삭제할까요?`)) {
        return;
    }

    const ids = group.items.map((item) => item.id);
    if (isSupabaseConnected && supabaseClient) {
        const { error } = await supabaseClient
            .from("karma_requests")
            .delete()
            .in("id", ids);
        if (error) {
            console.error("방셀 일괄 삭제 오류:", error);
            showToast("전체 삭제 반영 실패 (Supabase)");
            return;
        }
    }

    const idSet = new Set(ids);
    karmaRequests = karmaRequests.filter((item) => !idSet.has(item.id));
    saveLocal(KARMA_REQUESTS_KEY, karmaRequests);
    renderKarmaRequests();
    showToast("방셀 신청이 모두 삭제되었습니다.");
}

document.getElementById("karmaResetSelectBtn")?.addEventListener("click", () => {
    selectedKarmaHairId = "";
    selectedKarmaOutfitId = "";
    const noteEl = document.getElementById("karmaNoteInput");
    if (noteEl) noteEl.value = "";
    const resultEl = document.getElementById("karmaResult");
    if (resultEl) {
        resultEl.hidden = true;
        resultEl.textContent = "";
    }
    renderKarmaSelectors();
});

document.getElementById("karmaGuestLoginBtn")?.addEventListener("click", () => {
    startSoopOAuthLogin();
});

document.getElementById("karmaForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isMemberLoggedIn()) {
        showToast("SOOP 로그인 후 방셀 세트를 신청할 수 있어요!");
        return;
    }

    const selectedHair = getKarmaItemById(karmaConfig.hairItems, selectedKarmaHairId);
    const selectedOutfit = getKarmaItemById(karmaConfig.outfitItems, selectedKarmaOutfitId);

    if (!selectedHair || !selectedOutfit) {
        showToast("헤어 1개와 의상 1개를 모두 선택해 주세요!");
        return;
    }

    const authorNick = getLoggedInAuthorNickname() || "SOOP 회원";
    const authorId = String(currentMember?.id || soopUser?.id || "").trim();
    const authorProfileImage = String(currentMember?.profileImage || soopUser?.profileImage || "").trim();
    const noteEl = document.getElementById("karmaNoteInput");
    const note = noteEl ? noteEl.value.trim() : "";

    let newItem = {
        id: Date.now(),
        authorId,
        authorNick,
        authorProfileImage,
        hairId: selectedHair.id,
        hairLabel: selectedHair.label,
        outfitId: selectedOutfit.id,
        outfitLabel: selectedOutfit.label,
        note,
        status: "pending",
        createdAt: new Date().toISOString()
    };

    const submitBtn = document.getElementById("karmaSubmitBtn");
    if (submitBtn) submitBtn.disabled = true;

    try {
        if (isSupabaseConnected && supabaseClient) {
            const { data, error } = await supabaseClient
                .from("karma_requests")
                .insert({
                    author_id: newItem.authorId,
                    author_nick: newItem.authorNick,
                    author_profile_image: newItem.authorProfileImage,
                    hair_id: newItem.hairId,
                    hair_label: newItem.hairLabel,
                    outfit_id: newItem.outfitId,
                    outfit_label: newItem.outfitLabel,
                    note: newItem.note,
                    status: newItem.status
                })
                .select()
                .single();
            if (error) {
                console.error("방셀 저장 오류:", error);
                showToast("방셀 저장 중 오류가 발생했습니다. Supabase SQL 실행 여부를 확인해 주세요.");
                return;
            }
            if (data) {
                newItem = mapSupabaseKarmaRequestRow(data);
            }
        }

        karmaRequests.unshift(newItem);
        saveLocal(KARMA_REQUESTS_KEY, karmaRequests);
        selectedKarmaHairId = "";
        selectedKarmaOutfitId = "";
        if (noteEl) noteEl.value = "";
        renderKarmaPage();

        const resultEl = document.getElementById("karmaResult");
        if (resultEl) {
            resultEl.hidden = false;
            resultEl.textContent = `💜 [${authorNick}] 헤어 ${newItem.hairLabel} + 의상 ${newItem.outfitLabel} 세트 신청이 접수되었습니다!`;
        }
        showToast("방셀 세트가 신청되었습니다! ♡");
    } finally {
        if (submitBtn) submitBtn.disabled = false;
    }
});

function populateKarmaConfigModal(cfg) {
    const hairUrl = document.getElementById("karmaHairUrlInput");
    const hairPreview = document.getElementById("karmaHairConfigPreview");
    const hairItemsEl = document.getElementById("karmaHairItemsInput");
    const outfitUrl = document.getElementById("karmaOutfitUrlInput");
    const outfitPreview = document.getElementById("karmaOutfitConfigPreview");
    const outfitItemsEl = document.getElementById("karmaOutfitItemsInput");
    const hairFile = document.getElementById("karmaHairFileInput");
    const outfitFile = document.getElementById("karmaOutfitFileInput");

    if (hairFile) hairFile.value = "";
    if (outfitFile) outfitFile.value = "";
    if (hairUrl) hairUrl.value = cfg.hairImage || "";
    if (hairPreview) hairPreview.src = cfg.hairImage || defaultKarmaConfig.hairImage;
    if (hairItemsEl) hairItemsEl.value = formatKarmaItemsForTextarea(cfg.hairItems);
    if (outfitUrl) outfitUrl.value = cfg.outfitImage || "";
    if (outfitPreview) outfitPreview.src = cfg.outfitImage || defaultKarmaConfig.outfitImage;
    if (outfitItemsEl) outfitItemsEl.value = formatKarmaItemsForTextarea(cfg.outfitItems);
}

function openKarmaConfigModal() {
    if (!isAdmin) {
        showToast("운영자·관리자만 방셀 이미지와 항목을 수정할 수 있습니다.");
        return;
    }
    populateKarmaConfigModal(karmaConfig);
    const modal = document.getElementById("karmaConfigModal");
    if (modal) modal.hidden = false;
}

function closeKarmaConfigModal() {
    const modal = document.getElementById("karmaConfigModal");
    if (modal) modal.hidden = true;
}

document.getElementById("openKarmaConfigModalBtn")?.addEventListener("click", openKarmaConfigModal);
document.getElementById("closeKarmaConfigModal")?.addEventListener("click", closeKarmaConfigModal);
document.getElementById("cancelKarmaConfigBtn")?.addEventListener("click", closeKarmaConfigModal);

async function handleKarmaConfigImageFile(kind, file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
        showToast("이미지 파일만 업로드할 수 있습니다.");
        return;
    }
    const isHair = kind === "hair";
    const urlInput = document.getElementById(isHair ? "karmaHairUrlInput" : "karmaOutfitUrlInput");
    const previewImg = document.getElementById(isHair ? "karmaHairConfigPreview" : "karmaOutfitConfigPreview");
    try {
        const compressed = await compressImageFile(file, 1400);
        if (urlInput) urlInput.value = compressed;
        if (previewImg) previewImg.src = compressed;
        showToast(isHair ? "헤어 이미지가 적용되었습니다." : "의상 이미지가 적용되었습니다.");
    } catch {
        showToast(isHair ? "헤어 이미지를 불러오는 데 실패했습니다." : "의상 이미지를 불러오는 데 실패했습니다.");
    }
}

document.getElementById("karmaHairFileInput")?.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) handleKarmaConfigImageFile("hair", file);
});

document.getElementById("karmaOutfitFileInput")?.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) handleKarmaConfigImageFile("outfit", file);
});

bindImageDropZone({
    zoneEl: document.getElementById("karmaHairDropZone"),
    inputEl: document.getElementById("karmaHairFileInput"),
    onFile: (file) => handleKarmaConfigImageFile("hair", file),
    clickToOpen: true
});

bindImageDropZone({
    zoneEl: document.getElementById("karmaHairPreviewDrop"),
    inputEl: document.getElementById("karmaHairFileInput"),
    onFile: (file) => handleKarmaConfigImageFile("hair", file),
    clickToOpen: true
});

bindImageDropZone({
    zoneEl: document.getElementById("karmaOutfitDropZone"),
    inputEl: document.getElementById("karmaOutfitFileInput"),
    onFile: (file) => handleKarmaConfigImageFile("outfit", file),
    clickToOpen: true
});

bindImageDropZone({
    zoneEl: document.getElementById("karmaOutfitPreviewDrop"),
    inputEl: document.getElementById("karmaOutfitFileInput"),
    onFile: (file) => handleKarmaConfigImageFile("outfit", file),
    clickToOpen: true
});

document.getElementById("karmaHairUrlInput")?.addEventListener("input", (event) => {
    const val = event.target.value.trim();
    const preview = document.getElementById("karmaHairConfigPreview");
    if (preview && val) preview.src = val;
});

document.getElementById("karmaOutfitUrlInput")?.addEventListener("input", (event) => {
    const val = event.target.value.trim();
    const preview = document.getElementById("karmaOutfitConfigPreview");
    if (preview && val) preview.src = val;
});

document.getElementById("resetKarmaConfigBtn")?.addEventListener("click", () => {
    populateKarmaConfigModal(defaultKarmaConfig);
    showToast("karma-config.js 기본값으로 되돌렸습니다. 저장 버튼을 누르면 반영됩니다.");
});

document.getElementById("karmaConfigForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isAdmin) return;

    const hairImage = document.getElementById("karmaHairUrlInput")?.value.trim() || defaultKarmaConfig.hairImage;
    const outfitImage = document.getElementById("karmaOutfitUrlInput")?.value.trim() || defaultKarmaConfig.outfitImage;
    const hairItems = parseKarmaItemsFromTextarea(document.getElementById("karmaHairItemsInput")?.value, defaultKarmaConfig.hairItems);
    const outfitItems = parseKarmaItemsFromTextarea(document.getElementById("karmaOutfitItemsInput")?.value, defaultKarmaConfig.outfitItems);

    const nextConfig = normalizeKarmaConfig({
        hairImage,
        outfitImage,
        hairItems,
        outfitItems
    });

    if (isSupabaseConnected && supabaseClient) {
        const { error } = await supabaseClient.from("karma_config").upsert({
            id: 1,
            hair_image: nextConfig.hairImage,
            outfit_image: nextConfig.outfitImage,
            hair_items: nextConfig.hairItems,
            outfit_items: nextConfig.outfitItems,
            updated_at: new Date().toISOString()
        });
        if (error) {
            console.error("방셀 설정 저장 오류:", error);
            showToast("방셀 설정 저장 실패 (Supabase)");
            return;
        }
    }

    karmaConfig = nextConfig;
    saveLocal(KARMA_CONFIG_KEY, karmaConfig);
    renderKarmaPage();
    closeKarmaConfigModal();
    showToast("방셀 사진과 항목이 저장되었습니다! ♡");
});

/* ==============================
   13-4. SOOP OAuth 2.0 로그인
============================== */

const SOOP_USER_KEY = "jerrychu_soop_user";
const SOOP_STATE_KEY = "jerrychu_soop_oauth_state";
let soopUser = loadData(SOOP_USER_KEY, null);

let soopServerConfig = {
    loaded: false,
    configured: false,
    clientId: "",
    redirectUri: "",
    authUrl: "",
    tokenProxyUrl: "/api/soop/token",
    liveProxyUrl: "/api/soop/live",
    scope: "",
    bjId: ""
};

function getSoopClientId() {
    return (soopServerConfig.clientId || CONFIG.SOOP_CLIENT_ID || "").trim();
}

function getSoopAuthUrl() {
    return (
        soopServerConfig.authUrl ||
        CONFIG.SOOP_AUTH_URL ||
        (soopServerConfig.configured ? "https://openapi.sooplive.com/auth/code" : "")
    ).trim();
}

function getSoopTokenProxyUrl() {
    if (soopServerConfig.configured && soopServerConfig.tokenProxyUrl) {
        return soopServerConfig.tokenProxyUrl;
    }
    return (CONFIG.SOOP_TOKEN_PROXY_URL || "").trim();
}

function getSoopLiveProxyUrl() {
    if (soopServerConfig.loaded && soopServerConfig.liveProxyUrl) {
        return soopServerConfig.liveProxyUrl;
    }
    return (CONFIG.SOOP_LIVE_PROXY_URL || "/api/soop/live").trim();
}

function getSoopScope() {
    return (soopServerConfig.scope || CONFIG.SOOP_SCOPE || "").trim();
}

function isSoopOAuthConfigured() {
    return Boolean(
        getSoopClientId() &&
        getSoopAuthUrl() &&
        getSoopTokenProxyUrl()
    );
}

function getSoopRedirectUri() {
    if (soopServerConfig.redirectUri) return soopServerConfig.redirectUri;
    if (CONFIG.SOOP_REDIRECT_URI) return CONFIG.SOOP_REDIRECT_URI;
    return `${window.location.origin}${window.location.pathname}`;
}

async function loadSoopServerConfig() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
        const res = await fetch("/api/soop/config", {
            cache: "no-store",
            signal: controller.signal
        });
        clearTimeout(timer);
        const contentType = res.headers.get("content-type") || "";
        if (!res.ok || !contentType.includes("application/json")) return;

        const data = await res.json();
        if (!data || !data.ok) return;

        soopServerConfig = {
            loaded: true,
            configured: Boolean(data.configured && data.clientId),
            clientId: data.clientId || "",
            redirectUri: data.redirectUri || "",
            authUrl: data.authUrl || "",
            tokenProxyUrl: data.tokenProxyUrl || "/api/soop/token",
            liveProxyUrl: data.liveProxyUrl || "/api/soop/live",
            scope: data.scope || "",
            bjId: data.bjId || ""
        };

        if (soopServerConfig.configured && !localStorage.getItem(LIVE_KEY)) {
            liveConfig.mode = "auto";
        }
        if (soopServerConfig.bjId && !liveConfig.soopBjId) {
            liveConfig.soopBjId = soopServerConfig.bjId;
            if (!liveConfig.stationUrl || liveConfig.stationUrl === "https://www.sooplive.co.kr/") {
                liveConfig.stationUrl = `https://ch.sooplive.co.kr/${encodeURIComponent(soopServerConfig.bjId)}`;
            }
        }
        applySoopUserUI();
    } catch {
        clearTimeout(timer);
    }
}

function getLoggedInAuthorNickname() {
    if (currentMember) {
        const display = getMemberDisplayNickname(currentMember);
        if (display) return display;
    }
    const soopDisplay = getMemberDisplayNickname(soopUser);
    return soopDisplay;
}

function prefillSoopNickname() {
    const nick = getLoggedInAuthorNickname();
    ["applyName", "fanartAuthor", "karmaApplicantName"].forEach((id) => {
        const input = document.getElementById(id);
        if (!input) return;
        input.value = nick;
        input.readOnly = true;
    });

    const inquiryInput = document.getElementById("inquiryName");
    if (inquiryInput) {
        if (!inquiryInput.dataset.prefillBound) {
            inquiryInput.dataset.prefillBound = "true";
            inquiryInput.addEventListener("input", () => {
                delete inquiryInput.dataset.prefilled;
            });
        }
        if (!nick) {
            if (inquiryInput.dataset.prefilled === "true" || inquiryInput.value.trim() === "SOOP 회원") {
                inquiryInput.value = "";
                delete inquiryInput.dataset.prefilled;
            }
        } else if (!inquiryInput.value.trim() || inquiryInput.dataset.prefilled === "true" || inquiryInput.value.trim() === "SOOP 회원") {
            inquiryInput.value = nick;
            inquiryInput.dataset.prefilled = "true";
        }
    }
}

function applySoopUserUI() {
    syncAuthStateFromSoopUser();
    updateAuthUI();
    renderPageSoopPanel();
    refreshOpenDetailComments();
}

function renderSoopAuthView({ statusBox, guestPanel, userPanel, startBtn, userSummary }) {
    if (!statusBox || !guestPanel || !userPanel || !startBtn) return;

    statusBox.innerHTML = "";
    const title = document.createElement("strong");
    const desc = document.createElement("div");

    if (soopUser?.nickname) {
        title.textContent = `💙 ${soopUser.nickname}님으로 로그인됨`;
        desc.textContent = soopUser.id
            ? `SOOP 아이디: ${soopUser.id} · 제이봤/문의/팬아트 작성 시 닉네임이 자동 입력됩니다.`
            : "제이봤·문의·팬아트 작성 시 SOOP 닉네임이 자동 입력됩니다.";
        if (userSummary) userSummary.textContent = `현재 ${soopUser.nickname}님(SOOP)으로 로그인되어 있습니다.`;
    } else if (isSoopOAuthConfigured()) {
        title.textContent = "💙 SOOP Open API 연결 준비됨";
        desc.textContent = "아래 버튼을 누르면 SOOP 공식 로그인 페이지로 안전하게 이동합니다.";
    } else {
        title.textContent = "⏳ SOOP Open API 설정 대기 중";
        desc.textContent = "Vercel 환경변수(SOOP_CLIENT_ID, SOOP_CLIENT_SECRET) 또는 supabase-config.js 설정이 연결되면 SOOP 로그인이 활성화됩니다.";
    }

    statusBox.append(title, desc);
    guestPanel.hidden = Boolean(soopUser?.nickname);
    userPanel.hidden = !soopUser?.nickname;
    startBtn.disabled = !isSoopOAuthConfigured();
}

function renderPageSoopPanel() {
    renderSoopAuthView({
        statusBox: document.getElementById("pageSoopStatusBox"),
        guestPanel: document.getElementById("pageSoopGuestPanel"),
        userPanel: document.getElementById("pageSoopUserPanel"),
        startBtn: document.getElementById("pageSoopOAuthStartBtn"),
        userSummary: document.getElementById("pageSoopUserSummary")
    });
}

function openSoopLoginModal() {
    renderSoopAuthView({
        statusBox: document.getElementById("soopConfigStatusBox"),
        guestPanel: document.getElementById("soopGuestPanel"),
        userPanel: document.getElementById("soopUserPanel"),
        startBtn: document.getElementById("soopOAuthStartBtn"),
        userSummary: document.getElementById("soopUserSummary")
    });
    document.getElementById("soopLoginModal").hidden = false;
}

function closeSoopLoginModal() {
    document.getElementById("soopLoginModal").hidden = true;
}

function buildSoopOAuthAuthorizeUrl(state) {
    const clientId = getSoopClientId();
    const authUrl = getSoopAuthUrl() || "https://openapi.sooplive.com/auth/code";
    if (!clientId || !authUrl) return "";

    const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: getSoopRedirectUri(),
        response_type: "code",
        state
    });
    const scope = getSoopScope();
    if (scope) {
        params.set("scope", scope);
    }

    const separator = authUrl.includes("?") ? "&" : "?";
    return `${authUrl}${separator}${params.toString()}`;
}

async function startSoopOAuthLogin() {
    if (isEmbedMode || window.self !== window.top) {
        const loginTabUrl = `${window.location.origin}${window.location.pathname}?page=login`;
        const win = window.open(loginTabUrl, "_blank", "noopener");
        if (!win) {
            showToast("iframe 안에서는 로그인 창이 차단될 수 있어요. 오른쪽 위 'PC 화면 ↗'으로 열어 로그인해 주세요!");
        } else {
            showToast("SOOP 로그인 창을 새 탭에서 열었습니다! 로그인 후 새로고침해 주세요.");
        }
        return;
    }

    if (!isSoopOAuthConfigured()) {
        await loadSoopServerConfig();
    }
    if (!isSoopOAuthConfigured()) {
        showToast("Vercel 환경변수(SOOP_CLIENT_ID) 또는 /api/soop/config 설정을 확인해 주세요.");
        return;
    }

    const state = (crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2)}`);
    sessionStorage.setItem(SOOP_STATE_KEY, state);

    const authorizeUrl = buildSoopOAuthAuthorizeUrl(state);
    if (!authorizeUrl) {
        showToast("SOOP 공식 로그인 URL을 생성하지 못했습니다.");
        return;
    }
    window.location.href = authorizeUrl;
}

async function switchSoopAccount() {
    soopUser = null;
    localStorage.removeItem(SOOP_USER_KEY);
    sessionStorage.removeItem(SOOP_STATE_KEY);
    applySoopUserUI();
    closeSoopLoginModal();
    notifyAuthSync({ type: "soop_auth_changed" });
    await startSoopOAuthLogin();
}

async function handleSoopOAuthCallback() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    const oauthError = params.get("error");

    if (!code && !oauthError) return;

    const cleanUrl = `${window.location.origin}${window.location.pathname}${window.location.hash || ""}`;
    window.history.replaceState({}, document.title, cleanUrl);

    if (oauthError) {
        sessionStorage.removeItem(SOOP_STATE_KEY);
        showToast("SOOP 로그인 인증이 취소되었거나 거부되었습니다.");
        return;
    }

    const savedState = sessionStorage.getItem(SOOP_STATE_KEY);
    sessionStorage.removeItem(SOOP_STATE_KEY);
    if (!savedState || !state || savedState !== state) {
        showToast("SOOP 로그인 보안 검증(state)에 실패했습니다. 다시 시도해 주세요.");
        return;
    }

    const tokenProxyUrl = getSoopTokenProxyUrl();
    if (!tokenProxyUrl) {
        showToast("SOOP 토큰 교환 서버(/api/soop/token)가 설정되지 않았습니다.");
        return;
    }

    try {
        const res = await fetch(tokenProxyUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                code,
                redirect_uri: getSoopRedirectUri()
            })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(data.error || "SOOP 토큰 교환 실패");
        }
        const isSuccess = Boolean(data?.isLoggedIn || data?.ok || data?.nickname);
        if (!isSuccess) throw new Error("SOOP 로그인 응답을 확인할 수 없습니다.");

        const resolvedUserId = data.id || data.user_id || "";
        const resolvedUserNick = (data.nickname || data.user_nick || resolvedUserId || "SOOP 회원").trim();
        const resolvedUserImg = normalizeClientThumbUrl(data.profile_image || data.profile_img || "");

        soopUser = {
            id: resolvedUserId,
            user_id: resolvedUserId,
            nickname: resolvedUserNick,
            user_nick: resolvedUserNick,
            subNick: (data.sub_nick || data.subNick || "").trim(),
            isSubscribedRariruro: Boolean(data.is_subscribed_rariruro && (data.sub_nick || data.subNick)),
            profileImage: resolvedUserImg,
            profile_img: resolvedUserImg
        };
        saveLocal(SOOP_USER_KEY, soopUser);
        applySoopUserUI();
        notifyAuthSync({ type: "soop_auth_changed" });
        showToast(`💙 ${getMemberDisplayNickname(currentMember) || soopUser.nickname}님, SOOP 로그인 완료!`);
    } catch (error) {
        console.error("SOOP OAuth 콜백 오류:", error);
        showToast(error?.message ? `SOOP 로그인 실패: ${error.message}` : "SOOP 로그인 처리 중 오류가 발생했습니다.");
    }
}

function logoutSoopUser() {
    soopUser = null;
    localStorage.removeItem(SOOP_USER_KEY);
    localStorage.removeItem(OWNER_VIEW_MODE_KEY);
    applySoopUserUI();
    closeSoopLoginModal();
    notifyAuthSync({ type: "soop_auth_changed" });
    showToast("SOOP 로그아웃되었습니다.");
}

function unlinkSoopUser() {
    if (!confirm("SOOP 계정 연동을 해제하고 브라우저에 저장된 로그인 정보(닉네임·아이디·프로필)를 즉시 삭제할까요?")) {
        return;
    }
    soopUser = null;
    localStorage.removeItem(SOOP_USER_KEY);
    localStorage.removeItem(OWNER_VIEW_MODE_KEY);
    sessionStorage.removeItem(SOOP_STATE_KEY);
    ["applyName", "inquiryName", "fanartAuthor"].forEach((id) => {
        const input = document.getElementById(id);
        if (input) input.value = "";
    });
    applySoopUserUI();
    closeSoopLoginModal();
    notifyAuthSync({ type: "soop_auth_changed" });
    showToast("SOOP 연동이 해제되고 저장된 로그인 정보가 삭제되었습니다.");
}

document.getElementById("soopAuthButton")?.addEventListener("click", () => {
    if (currentMember) openAdminModal();
    else startSoopOAuthLogin();
});
document.getElementById("closeSoopLoginModal").addEventListener("click", closeSoopLoginModal);
document.getElementById("closeSoopGuestBtn").addEventListener("click", closeSoopLoginModal);
document.getElementById("closeSoopUserBtn").addEventListener("click", closeSoopLoginModal);
document.getElementById("soopOAuthStartBtn").addEventListener("click", startSoopOAuthLogin);
document.getElementById("pageSoopOAuthStartBtn").addEventListener("click", startSoopOAuthLogin);
document.getElementById("soopSwitchAccountBtn")?.addEventListener("click", switchSoopAccount);
document.getElementById("pageSoopSwitchAccountBtn")?.addEventListener("click", switchSoopAccount);
document.getElementById("soopLogoutBtn").addEventListener("click", logoutSoopUser);
document.getElementById("pageSoopLogoutBtn").addEventListener("click", logoutSoopUser);
document.getElementById("soopUnlinkBtn").addEventListener("click", unlinkSoopUser);
document.getElementById("pageSoopUnlinkBtn").addEventListener("click", unlinkSoopUser);

function openPrivacyModal() {
    document.getElementById("privacyModal").hidden = false;
}

function closePrivacyModal() {
    document.getElementById("privacyModal").hidden = true;
}

document.getElementById("openPrivacyModalBtn").addEventListener("click", openPrivacyModal);
document.getElementById("pageSoopPrivacyBtn").addEventListener("click", openPrivacyModal);
document.getElementById("soopPrivacyLinkBtn").addEventListener("click", () => {
    closeSoopLoginModal();
    openPrivacyModal();
});
document.getElementById("soopPrivacyUserLinkBtn").addEventListener("click", () => {
    closeSoopLoginModal();
    openPrivacyModal();
});
document.getElementById("closePrivacyModal").addEventListener("click", closePrivacyModal);
document.getElementById("closePrivacyConfirmBtn").addEventListener("click", closePrivacyModal);

/* ==============================
   14. 모달 닫기 및 드래그 이동 처리
============================== */

function resetModalPosition(modalEl) {
    const content = modalEl?.querySelector(".modal-content");
    if (content) {
        content.style.transform = "";
        delete content.dataset.dx;
        delete content.dataset.dy;
    }
}

function initDraggableModals() {
    document.querySelectorAll(".modal-content").forEach((content) => {
        const handle = content.querySelector(":scope > .card-title");
        if (!handle) return;

        let startX = 0;
        let startY = 0;
        let baseX = 0;
        let baseY = 0;
        let dragging = false;

        handle.addEventListener("pointerdown", (event) => {
            if (event.target.closest("button, a, input, select")) return;
            dragging = true;
            baseX = Number(content.dataset.dx || 0);
            baseY = Number(content.dataset.dy || 0);
            startX = event.clientX;
            startY = event.clientY;
            content.classList.add("is-dragging");
            handle.setPointerCapture?.(event.pointerId);
        });

        handle.addEventListener("pointermove", (event) => {
            if (!dragging) return;
            const dx = baseX + (event.clientX - startX);
            const dy = baseY + (event.clientY - startY);
            content.dataset.dx = String(dx);
            content.dataset.dy = String(dy);
            content.style.transform = `translate(${dx}px, ${dy}px)`;
        });

        const stopDrag = () => {
            if (!dragging) return;
            dragging = false;
            content.classList.remove("is-dragging");
        };

        handle.addEventListener("pointerup", stopDrag);
        handle.addEventListener("pointercancel", stopDrag);
    });
}

initDraggableModals();

document.querySelectorAll(".modal").forEach((modalEl) => {
    modalEl.addEventListener("click", (event) => {
        if (event.target === modalEl) {
            if (modalEl.id === "randomDrawModal") {
                closeRandomDrawModal();
            } else {
                modalEl.hidden = true;
            }
            resetModalPosition(modalEl);
        }
    });
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        closeRandomDrawModal();
        document.querySelectorAll(".modal").forEach((modalEl) => {
            modalEl.hidden = true;
            resetModalPosition(modalEl);
        });
    }
});

/* ==============================
   14-2. 보조 모니터용 독립 팝업 창 & 창 간 로그인 동기화
============================== */

const authSyncChannel = typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("jerrychu_auth_sync")
    : null;

function notifyAuthSync(payload) {
    try {
        if (authSyncChannel) {
            authSyncChannel.postMessage(payload);
        }
        if (window.opener && !window.opener.closed) {
            window.opener.postMessage({ source: "jerrychu_auth_sync", ...payload }, window.location.origin);
        }
    } catch {}
}

async function handleAuthSyncMessage(payload) {
    if (!payload || !payload.type) return;

    if (payload.type === "supabase_auth_changed" && isSupabaseConnected && supabaseClient) {
        await fetchAllFromSupabase();
        renderAllSchedules();
        renderNotices();
        showToast("다른 창에서 데이터가 동기화되었습니다.");
    } else if (payload.type === "soop_auth_changed") {
        soopUser = loadData(SOOP_USER_KEY, null);
        applySoopUserUI();
        renderAuthModalView();
        showToast("다른 창에서 SOOP 로그인 상태가 동기화되었습니다.");
    }
}

if (authSyncChannel) {
    authSyncChannel.addEventListener("message", (event) => {
        handleAuthSyncMessage(event.data);
    });
}

window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin && event.origin !== "null") return;
    if (event.data?.source === "jerrychu_auth_sync") {
        handleAuthSyncMessage(event.data);
    }
});

window.addEventListener("storage", (event) => {
    if (event.key === SOOP_USER_KEY || event.key === SOOP_ROLES_KEY) {
        soopUser = loadData(SOOP_USER_KEY, null);
        applySoopUserUI();
    }
});

function openLoginPopupWindow(mode = "login") {
    const popupUrl = mode === "admin"
        ? `${window.location.origin}${window.location.pathname}?popup=admin`
        : `${window.location.origin}${window.location.pathname}?page=login&popup=1`;
    const popup = window.open(
        popupUrl,
        mode === "admin" ? "jerrychuAdminPopup" : "jerrychuLoginPopup",
        "width=540,height=720,resizable=yes,scrollbars=yes"
    );
    if (!popup) {
        showToast("브라우저 팝업 차단을 허용하시면 새 창으로 띄울 수 있어요.");
        return;
    }
    popup.focus();
}

function initPopupWindowMode() {
    if (!isPopupWindow) return;
    document.body.classList.add("is-popup-window");
    const openBtn = document.getElementById("openLoginPopupBtn");
    const closeBtn = document.getElementById("closePopupWindowBtn");
    if (openBtn) openBtn.hidden = true;
    if (closeBtn) closeBtn.hidden = false;
}

document.getElementById("openLoginPopupBtn").addEventListener("click", () => openLoginPopupWindow("login"));
document.getElementById("openAdminPopupBtn").addEventListener("click", () => {
    closeAdminModal();
    openLoginPopupWindow("admin");
});
document.getElementById("closePopupWindowBtn").addEventListener("click", () => {
    window.close();
});

initPopupWindowMode();
initEmbedMode();

/* ==============================
   15. 초기 실행
============================== */

async function refreshCachedSoopUserIfNeeded() {
    if (!soopUser) return;
    const needsNickRefresh = soopUser.nickname === "SOOP 회원";
    const needsImgRefresh = Boolean(soopUser.id) && !soopUser.profileImage;
    if (!needsNickRefresh && !needsImgRefresh) return;

    if (soopUser.id) {
        try {
            const res = await fetch(`https://chapi.sooplive.co.kr/api/${encodeURIComponent(soopUser.id)}/station`);
            if (res.ok) {
                const data = await res.json();
                const resolvedNick = String(data?.station?.user_nick || data?.station?.station_name || "").trim();
                const resolvedThumb = normalizeClientThumbUrl(data?.profile_image || "");
                const nextNick = (resolvedNick && resolvedNick !== "SOOP 회원") ? resolvedNick : soopUser.nickname;
                const nextImg = soopUser.profileImage || resolvedThumb;
                if ((nextNick && nextNick !== soopUser.nickname) || (nextImg && nextImg !== soopUser.profileImage)) {
                    soopUser = {
                        ...soopUser,
                        user_id: soopUser.id,
                        nickname: nextNick,
                        user_nick: nextNick,
                        profileImage: nextImg,
                        profile_img: nextImg
                    };
                    saveLocal(SOOP_USER_KEY, soopUser);
                    applySoopUserUI();
                    return;
                }
            }
        } catch {}
    }

    // id 없이 임시 "SOOP 회원"으로만 저장된 구버전 캐시는 정리하여 재로그인 시 실제 닉네임을 받도록 함
    if (needsNickRefresh && !soopUser.id) {
        soopUser = null;
        localStorage.removeItem(SOOP_USER_KEY);
        applySoopUserUI();
    }
}

renderAllSchedules();
renderNotices();
renderFanarts();
renderKarmaPage();
applySoopUserUI();
showPage(popupParam === "1" || popupParam === "login" ? "login" : getInitialPageFromUrl(), false);
if (popupParam === "admin") {
    openAdminModal();
}

(async function bootstrapApp() {
    capturePendingMigrationBackup();
    await loadSoopServerConfig();
    await handleSoopOAuthCallback();
    await refreshCachedSoopUserIfNeeded();
    await initDataLayer();
    loadSoopFanarts();
    setInterval(() => {
        if (!document.hidden && liveConfig.mode === "auto") {
            refreshLiveStatus();
        }
    }, 60000);
})();
