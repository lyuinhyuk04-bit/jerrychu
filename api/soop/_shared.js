/**
 * SOOP Open API Vercel 서버리스 함수 공통 유틸리티
 * ⚠️ SOOP_CLIENT_SECRET은 절대 클라이언트로 반환하거나 프론트엔드에 노출하지 않습니다.
 */

const DEFAULT_API_BASE_URL = "https://openapi.sooplive.com";
const DEFAULT_REDIRECT_URI = "https://jerrychu.vercel.app/";
const DEFAULT_BJ_ID = "rariruro";
const OWNER_SOOP_IDS = new Set(["rariruro", "ninhyuk2007"]);
const OWNER_SOOP_NICKS = new Set(["제리츄", "kain2", "[츄앙]kain2"]);

function isOwnerSoopId(userId) {
    return OWNER_SOOP_IDS.has(String(userId || "").trim().toLowerCase());
}

function isOwnerSoopAccount(user = {}) {
    const id = String(user.id || user.user_id || "").trim().toLowerCase();
    if (id) {
        return OWNER_SOOP_IDS.has(id);
    }
    const nick = String(user.nickname || user.user_nick || "").trim().toLowerCase();
    const subNick = String(user.subNick || user.sub_nick || "").trim().toLowerCase();
    return Boolean((nick && OWNER_SOOP_NICKS.has(nick)) || (subNick && OWNER_SOOP_NICKS.has(subNick)));
}

function decodeJwtPayload(token) {
    const raw = typeof token === "string" ? token.trim() : "";
    const parts = raw.split(".");
    if (parts.length !== 3) return null;
    try {
        const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
        const json = Buffer.from(padded, "base64").toString("utf8");
        const parsed = JSON.parse(json);
        return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
        return null;
    }
}

function getSoopServerSettings() {
    const apiBaseUrl = (process.env.SOOP_OPENAPI_BASE_URL || DEFAULT_API_BASE_URL).trim().replace(/\/+$/, "");
    return {
        apiBaseUrl,
        clientId: (process.env.SOOP_CLIENT_ID || "").trim(),
        clientSecret: (process.env.SOOP_CLIENT_SECRET || "").trim(),
        redirectUri: (process.env.SOOP_REDIRECT_URI || DEFAULT_REDIRECT_URI).trim(),
        authUrl: (process.env.SOOP_AUTH_URL || `${apiBaseUrl}/auth/code`).trim(),
        tokenUrl: (process.env.SOOP_TOKEN_URL || `${apiBaseUrl}/auth/token`).trim(),
        userStationInfoUrl: (process.env.SOOP_USERINFO_URL || `${apiBaseUrl}/user/stationinfo`).trim(),
        liveListUrl: (process.env.SOOP_LIVE_URL || `${apiBaseUrl}/broad/list`).trim(),
        bjId: (process.env.SOOP_BJ_ID || DEFAULT_BJ_ID).trim(),
        bjNick: (process.env.SOOP_BJ_NICK || "제리츄").trim(),
        scope: (process.env.SOOP_SCOPE || "").trim()
    };
}

function sendJson(res, status, payload) {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.statusCode = status;
    res.end(JSON.stringify(payload));
}

function handlePreflight(req, res, allowedMethods = "GET, POST, OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", allowedMethods);
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") {
        res.statusCode = 204;
        res.end();
        return true;
    }
    return false;
}

async function readJsonBody(req) {
    if (req.body && typeof req.body === "object") {
        return req.body;
    }
    if (typeof req.body === "string") {
        try {
            return JSON.parse(req.body);
        } catch {
            return {};
        }
    }
    const chunks = [];
    for await (const chunk of req) {
        chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
    }
    const raw = Buffer.concat(chunks).toString("utf8").trim();
    if (!raw) return {};
    try {
        return JSON.parse(raw);
    } catch {
        return {};
    }
}

function normalizeThumbnailUrl(rawThumb, broadNo = "") {
    const thumb = typeof rawThumb === "string" ? rawThumb.trim() : "";
    if (thumb.startsWith("//")) return `https:${thumb}`;
    if (thumb.startsWith("http://") || thumb.startsWith("https://")) return thumb;
    return broadNo ? `https://liveimg.sooplive.co.kr/m/${broadNo}` : "";
}

function normalizeUserProfile(raw) {
    const candidates = [
        raw,
        raw?.data,
        raw?.result,
        raw?.info,
        raw?.station,
        raw?.station_info,
        raw?.data?.station,
        raw?.data?.info,
        raw?.user,
        raw?.data?.user
    ].filter((obj) => obj && typeof obj === "object");

    const pickField = (keys) => {
        for (const obj of candidates) {
            for (const key of keys) {
                const val = obj[key];
                if (val !== undefined && val !== null && String(val).trim() !== "") {
                    return String(val).trim();
                }
            }
        }
        return "";
    };

    const id = pickField(["user_id", "id", "bj_id", "station_id", "member_id", "userId", "uid", "sub"]);
    const nickname = pickField(["user_nick", "user_nickname", "nickname", "station_name", "name", "preferred_username"]);
    const subNick = pickField(["sub_nick", "subscribe_nick", "subscription_nick", "subNick"]);
    const rawImg = pickField(["profile_img", "profile_image", "profileImage", "station_logo", "picture", "avatar"]);

    return {
        id,
        nickname,
        sub_nick: subNick,
        is_subscribed_rariruro: Boolean(subNick || raw?.is_subscribed_rariruro || raw?.data?.is_subscribed_rariruro),
        profile_image: rawImg ? (normalizeThumbnailUrl(rawImg) || rawImg) : ""
    };
}

module.exports = {
    DEFAULT_API_BASE_URL,
    DEFAULT_REDIRECT_URI,
    DEFAULT_BJ_ID,
    OWNER_SOOP_IDS,
    OWNER_SOOP_NICKS,
    isOwnerSoopId,
    isOwnerSoopAccount,
    decodeJwtPayload,
    getSoopServerSettings,
    sendJson,
    handlePreflight,
    readJsonBody,
    normalizeThumbnailUrl,
    normalizeUserProfile
};
