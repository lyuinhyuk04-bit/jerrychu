const {
    getSoopServerSettings,
    sendJson,
    handlePreflight,
    readJsonBody,
    normalizeUserProfile,
    isOwnerSoopAccount,
    decodeJwtPayload
} = require("./_shared");

/**
 * POST /api/soop/token
 * 1) 인가 코드(code)를 POST https://openapi.sooplive.com/auth/token 으로 교환해 access_token 발급
 * 2) POST https://openapi.sooplive.com/user/stationinfo 로 실제 user_nick, user_id, profile_img 조회
 *    (조회 실패 시에만 기본 표시명 "SOOP 회원"으로 안전하게 폴백 처리)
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

        let profile = normalizeUserProfile(tokenData);
        const jwtPayload = decodeJwtPayload(tokenData.id_token) || decodeJwtPayload(accessToken);
        if (jwtPayload) {
            const jwtProfile = normalizeUserProfile(jwtPayload);
            profile = {
                id: profile.id || jwtProfile.id,
                nickname: profile.nickname || jwtProfile.nickname,
                sub_nick: profile.sub_nick || jwtProfile.sub_nick,
                is_subscribed_rariruro: Boolean(profile.is_subscribed_rariruro || jwtProfile.is_subscribed_rariruro),
                profile_image: profile.profile_image || jwtProfile.profile_image
            };
        }

        // 공식 /user/stationinfo API로 실제 닉네임·아이디·프로필 이미지 조회
        try {
            const stationRes = await fetch(settings.userStationInfoUrl, {
                method: "POST",
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                    Accept: "*/*"
                },
                body: new URLSearchParams({ access_token: accessToken }).toString()
            });

            const stationRawText = await stationRes.text();
            let stationData = {};
            try {
                stationData = JSON.parse(stationRawText);
            } catch {
                stationData = {};
            }

            if (stationRes.ok) {
                const stationProfile = normalizeUserProfile(stationData);
                profile = {
                    id: stationProfile.id || profile.id,
                    nickname: stationProfile.nickname || profile.nickname,
                    sub_nick: stationProfile.sub_nick || profile.sub_nick,
                    is_subscribed_rariruro: Boolean(stationProfile.is_subscribed_rariruro || profile.is_subscribed_rariruro),
                    profile_image: stationProfile.profile_image || profile.profile_image
                };
                if (!profile.id) {
                    console.info("[SOOP /api/soop/token] /user/stationinfo에 id 필드 없음:", {
                        topKeys: Object.keys(stationData || {}),
                        dataKeys: stationData?.data && typeof stationData.data === "object" ? Object.keys(stationData.data) : [],
                        stationKeys: stationData?.station && typeof stationData.station === "object" ? Object.keys(stationData.station) : []
                    });
                }
            } else {
                console.error("[SOOP /api/soop/token] /user/stationinfo 조회 실패 (폴백 로그인 처리):", {
                    url: settings.userStationInfoUrl,
                    status: stationRes.status,
                    responseBody: stationRawText.slice(0, 1000)
                });
            }
        } catch (stationErr) {
            console.error("[SOOP /api/soop/token] /user/stationinfo 통신 예외 (폴백 로그인 처리):", stationErr);
        }

        const resolvedNickname = profile.nickname || profile.id || "SOOP 회원";
        const isOwner = isOwnerSoopAccount({
            id: profile.id,
            nickname: resolvedNickname,
            subNick: profile.sub_nick
        });

        // 방문자 access_token 및 client_secret은 브라우저에 노출하지 않음
        return sendJson(res, 200, {
            ok: true,
            isLoggedIn: true,
            id: profile.id,
            user_id: profile.id,
            nickname: resolvedNickname,
            user_nick: resolvedNickname,
            sub_nick: profile.sub_nick || "",
            is_subscribed_rariruro: Boolean(profile.is_subscribed_rariruro),
            profile_image: profile.profile_image,
            profile_img: profile.profile_image,
            isOwner
        });
    } catch (error) {
        console.error("[SOOP /api/soop/token] 서버 통신 예외:", error);
        return sendJson(res, 500, {
            ok: false,
            error: "SOOP 인증 서버 통신 중 오류가 발생했습니다."
        });
    }
};
