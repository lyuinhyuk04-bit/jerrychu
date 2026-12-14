/**
 * SOOP Open API Vercel 서버리스 함수 공통 유틸리티
 * ⚠️ SOOP_CLIENT_SECRET은 절대 클라이언트로 반환하거나 프론트엔드에 노출하지 않습니다.
 */

const DEFAULT_API_BASE_URL = "https://openapi.sooplive.com";
const DEFAULT_REDIRECT_URI = "https://jerrychu.vercel.app/";

function getSoopServerSettings() {
    const apiBaseUrl = (process.env.SOOP_OPENAPI_BASE_URL || DEFAULT_API_BASE_URL).trim().replace(/\/+$/, "");
    return {
        apiBaseUrl,
        clientId: (process.env.SOOP_CLIENT_ID || "").trim(),
        clientSecret: (process.env.SOOP_CLIENT_SECRET || "").trim(),
        redirectUri: (process.env.SOOP_REDIRECT_URI || DEFAULT_REDIRECT_URI).trim(),
        authUrl: (process.env.SOOP_AUTH_URL || `${apiBaseUrl}/auth/code`).trim(),
        tokenUrl: (process.env.SOOP_TOKEN_URL || `${apiBaseUrl}/auth/token`).trim(),
        liveListUrl: (process.env.SOOP_LIVE_URL || `${apiBaseUrl}/broad/list`).trim(),
        bjId: (process.env.SOOP_BJ_ID || "").trim(),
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
    const src = raw?.data?.user || raw?.data || raw?.user || raw || {};
    const id = src.user_id || src.id || src.uid || src.bj_id || src.sub || "";
    const nickname =
        src.user_nick ||
        src.nickname ||
        src.station_name ||
        src.name ||
        src.preferred_username ||
        "";
    const profileImage =
        src.profile_img ||
        src.profile_image ||
        src.profileImage ||
        src.picture ||
        src.avatar ||
        "";

    return {
        id: id ? String(id).trim() : "",
        nickname: nickname ? String(nickname).trim() : "",
        profile_image: profileImage ? normalizeThumbnailUrl(String(profileImage)) || String(profileImage).trim() : ""
    };
}

module.exports = {
    DEFAULT_API_BASE_URL,
    DEFAULT_REDIRECT_URI,
    getSoopServerSettings,
    sendJson,
    handlePreflight,
    readJsonBody,
    normalizeThumbnailUrl,
    normalizeUserProfile
};
