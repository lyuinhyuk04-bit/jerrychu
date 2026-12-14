const {
    getSoopServerSettings,
    sendJson,
    handlePreflight,
    readJsonBody,
    normalizeUserProfile
} = require("./_shared");

/**
 * POST /api/soop/token
 * 인가 코드(code)를 서버 측 환경변수(SOOP_CLIENT_ID, SOOP_CLIENT_SECRET)로 교환해
 * POST https://openapi.sooplive.com/auth/token 응답에 포함된 사용자 정보를 파싱해 반환합니다.
 * 추가 /user/* 조회는 호출하지 않으며, 닉네임이 없어도 기본 표시명("SOOP 회원")으로 정상 로그인 처리합니다.
 */
module.exports = async function handler(req, res) {
    if (handlePreflight(req, res, "POST, OPTIONS")) return;

    if (req.method !== "POST") {
        return sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
    }

    const settings = getSoopServerSettings();
    if (!settings.clientId || !settings.clientSecret) {
        return sendJson(res, 500, {
            ok: false,
            error: "서버 환경변수(SOOP_CLIENT_ID, SOOP_CLIENT_SECRET)가 설정되지 않았습니다."
        });
    }

    const body = await readJsonBody(req);
    const code = typeof body.code === "string" ? body.code.trim() : "";
    if (!code) {
        return sendJson(res, 400, { ok: false, error: "인가 코드(code)가 필요합니다." });
    }

    const requestedRedirect = typeof body.redirect_uri === "string" ? body.redirect_uri.trim() : "";
    const resolvedRedirectUri = requestedRedirect === settings.redirectUri
        ? requestedRedirect
        : settings.redirectUri;

    try {
        const tokenParams = new URLSearchParams({
            grant_type: "authorization_code",
            client_id: settings.clientId,
            client_secret: settings.clientSecret,
            code,
            redirect_uri: resolvedRedirectUri
        });

        const tokenRes = await fetch(settings.tokenUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                Accept: "application/json"
            },
            body: tokenParams.toString()
        });

        const tokenRawText = await tokenRes.text();
        let tokenData = {};
        try {
            tokenData = JSON.parse(tokenRawText);
        } catch {
            tokenData = {};
        }

        const accessToken = tokenData.access_token || tokenData.data?.access_token || "";
        if (!tokenRes.ok || !accessToken) {
            console.error("[SOOP /api/soop/token] 토큰 발급 실패:", {
                url: settings.tokenUrl,
                status: tokenRes.status,
                responseBody: tokenRawText.slice(0, 1000)
            });
            return sendJson(res, 502, {
                ok: false,
                status: tokenRes.status,
                error: `SOOP 토큰 발급 실패 (HTTP ${tokenRes.status})`,
                detail: tokenData.error_description || tokenData.message || tokenData.error || tokenRawText.slice(0, 300)
            });
        }

        const profile = normalizeUserProfile(tokenData);
        const resolvedNickname = profile.nickname || profile.id || "SOOP 회원";

        // 방문자 access_token 및 client_secret은 브라우저에 노출하지 않음
        return sendJson(res, 200, {
            ok: true,
            isLoggedIn: true,
            id: profile.id,
            nickname: resolvedNickname,
            profile_image: profile.profile_image
        });
    } catch (error) {
        console.error("[SOOP /api/soop/token] 서버 통신 예외:", error);
        return sendJson(res, 500, {
            ok: false,
            error: "SOOP 인증 서버 통신 중 오류가 발생했습니다."
        });
    }
};
