const {
    getSoopServerSettings,
    sendJson,
    handlePreflight
} = require("./_shared");

/**
 * GET /api/soop/config
 * 프론트엔드에 공개 가능한 OAuth Client ID와 Redirect URL만 반환합니다.
 * Client Secret / 스트리머 토큰 등 민감 정보는 절대 포함하지 않습니다.
 */
module.exports = async function handler(req, res) {
    if (handlePreflight(req, res, "GET, OPTIONS")) return;

    if (req.method !== "GET") {
        return sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
    }

    const settings = getSoopServerSettings();
    return sendJson(res, 200, {
        ok: true,
        configured: Boolean(settings.clientId),
        clientId: settings.clientId,
        redirectUri: settings.redirectUri,
        authUrl: settings.authUrl,
        tokenProxyUrl: "/api/soop/token",
        liveProxyUrl: "/api/soop/live",
        boardProxyUrl: "/api/soop/board",
        scope: settings.scope,
        bjId: settings.bjId
    });
};
