/**
 * SOOP Open API Vercel 서버리스 함수 공통 유틸리티
 * ⚠️ SOOP_CLIENT_SECRET 및 SOOP_STREAMER_TOKEN은 절대 클라이언트로 반환하지 않습니다.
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
        userInfoUrl: (process.env.SOOP_USERINFO_URL || `${apiBaseUrl}/user/info`).trim(),
        liveCheckUrl: (process.env.SOOP_LIVE_URL || `${apiBaseUrl}/broad/live`).trim(),
        streamerToken: (process.env.SOOP_STREAMER_TOKEN || "").trim(),
        bjId: (process.env.SOOP_BJ_ID || "").trim(),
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

function normalizeUserProfile(raw) {
    const src = raw?.data?.user || raw?.data || raw?.user || raw || {};
    const id = src.id || src.user_id || src.uid || src.bj_id || src.sub || "";
    const nickname =
        src.nickname ||
        src.user_nick ||
        src.station_name ||
        src.name ||
        src.preferred_username ||
        "";
    const profileImage =
        src.profile_image ||
        src.profile_img ||
        src.profileImage ||
        src.picture ||
        src.avatar ||
        "";

    return {
        id: id ? String(id) : "",
        nickname: nickname ? String(nickname) : "",
        profile_image: profileImage ? String(profileImage) : ""
    };
}

module.exports = {
    DEFAULT_REDIRECT_URI,
    getSoopServerSettings,
    sendJson,
    handlePreflight,
    readJsonBody,
    normalizeUserProfile
};
