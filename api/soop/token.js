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
 * 사용자 정보(닉네임, 프로필 이미지, ID)만 프론트엔드에 반환합니다.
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

    // Open Redirect / 잘못된 redirect_uri 변조 방지: 서버 설정과 동일한 Redirect URI만 허용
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

        // 토큰 응답 자체에 사용자 정보가 포함된 경우 우선 활용하고, 없으면 UserInfo 엔드포인트 호출
        let profile = normalizeUserProfile(tokenData);
        if (!profile.nickname) {
            const userRes = await fetch(settings.userInfoUrl, {
                method: "GET",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    Accept: "application/json"
                }
            });

            const userRawText = await userRes.text();
            let userData = {};
            try {
                userData = JSON.parse(userRawText);
            } catch {
                userData = {};
            }

            if (!userRes.ok) {
                console.error("[SOOP /api/soop/token] 사용자 정보 조회 실패:", {
                    url: settings.userInfoUrl,
                    status: userRes.status,
                    responseBody: userRawText.slice(0, 1000)
                });
                return sendJson(res, 502, {
                    ok: false,
                    status: userRes.status,
                    error: `SOOP 사용자 정보 조회 실패 (HTTP ${userRes.status})`,
                    detail: userData.error_description || userData.message || userRawText.slice(0, 300)
                });
            }

            profile = normalizeUserProfile(userData);
        }

        if (!profile.nickname) {
            console.error("[SOOP /api/soop/token] 사용자 응답에서 닉네임 누락:", {
                url: settings.userInfoUrl
            });
            return sendJson(res, 502, {
                ok: false,
                status: 502,
                error: "SOOP 응답에서 닉네임을 찾을 수 없습니다."
            });
        }

        // 방문자 access_token / client_secret은 브라우저에 전달하지 않음
        return sendJson(res, 200, {
            ok: true,
            id: profile.id,
            nickname: profile.nickname,
            profile_image: profile.profile_image
        });
    } catch (error) {
        console.error("SOOP OAuth token exchange error:", error);
        return sendJson(res, 500, {
            ok: false,
            error: "SOOP 인증 서버 통신 중 오류가 발생했습니다."
        });
    }
};
