const {
    getSoopServerSettings,
    sendJson,
    handlePreflight
} = require("./_shared");

/**
 * GET /api/soop/live?bjId=...
 * 방문자 로그인과 분리된 스트리머(제리츄) 실시간 방송 여부/제목/방송국 정보를 반환합니다.
 * 1) SOOP_STREAMER_TOKEN + SOOP_LIVE_URL 환경변수가 설정된 경우 스트리머 본인 동의 토큰 기반 Open API 우선 호출
 * 2) 미설정 또는 폴백 시 서버리스에서 SOOP 방송국 API(chapi.sooplive.co.kr)를 CORS 없이 안전 조회
 */
module.exports = async function handler(req, res) {
    if (handlePreflight(req, res, "GET, OPTIONS")) return;

    if (req.method !== "GET") {
        return sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
    }

    const settings = getSoopServerSettings();
    const queryBjId = typeof req.query?.bjId === "string" ? req.query.bjId.trim() : "";
    const bjId = queryBjId || settings.bjId;

    // 1) 스트리머 본인 동의 기반 OAuth 토큰(SOOP_STREAMER_TOKEN) + 공식 Open API 우선 사용
    let openApiFailure = null;
    if (settings.streamerToken && settings.liveCheckUrl) {
        try {
            const headers = {
                Authorization: `Bearer ${settings.streamerToken}`,
                Accept: "application/json"
            };
            if (settings.clientId) {
                headers["X-Client-Id"] = settings.clientId;
            }

            const openRes = await fetch(settings.liveCheckUrl, { method: "GET", headers });
            const openRawText = await openRes.text();
            let raw = {};
            try {
                raw = JSON.parse(openRawText);
            } catch {
                raw = {};
            }

            if (openRes.ok) {
                const broad = raw?.data?.broad || raw?.broad || raw?.data || raw || {};
                const broadNo = broad.broad_no || broad.broadNo || null;
                const isLive = Boolean(broad.is_live ?? broad.isLive ?? broadNo);
                const resolvedBj = broad.user_id || broad.bj_id || bjId || "";
                return sendJson(res, 200, {
                    ok: true,
                    configured: true,
                    source: "streamer_open_api",
                    bjId: resolvedBj,
                    isLive,
                    broadNo,
                    title: broad.broad_title || broad.title || "",
                    thumbnailUrl: broadNo ? `https://liveimg.sooplive.co.kr/m/${broadNo}` : (broad.thumbnail_url || ""),
                    viewers: broad.current_sum_viewer || broad.viewers || null,
                    stationName: broad.station_name || "",
                    stationUrl: resolvedBj
                        ? `https://ch.sooplive.co.kr/${encodeURIComponent(resolvedBj)}`
                        : "https://www.sooplive.co.kr/"
                });
            }

            openApiFailure = {
                status: openRes.status,
                detail: raw.message || raw.error_description || openRawText.slice(0, 300)
            };
            console.error("[SOOP /api/soop/live] 스트리머 Open API 호출 실패:", {
                url: settings.liveCheckUrl,
                status: openRes.status,
                responseBody: openRawText.slice(0, 1000)
            });
        } catch (error) {
            openApiFailure = { status: 502, detail: error.message };
            console.error("[SOOP /api/soop/live] 스트리머 Open API 예외:", error);
        }
    }

    if (!bjId) {
        if (openApiFailure) {
            return sendJson(res, 502, {
                ok: false,
                configured: true,
                status: openApiFailure.status,
                error: `SOOP Open API 라이브 조회 실패 (HTTP ${openApiFailure.status})`,
                detail: openApiFailure.detail
            });
        }
        return sendJson(res, 200, {
            ok: false,
            configured: false,
            reason: "SOOP_BJ_ID 또는 스트리머 연동 토큰이 설정되지 않았습니다."
        });
    }

    // 2) 서버리스 방송국 정보 조회 (브라우저 CORS 우회)
    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const stationUrl = `https://chapi.sooplive.co.kr/api/${encodeURIComponent(bjId)}/station`;
        const stationRes = await fetch(stationUrl, {
            method: "GET",
            headers: { Accept: "application/json", "User-Agent": "JerrychuFanPage/1.0" },
            signal: controller.signal
        });
        clearTimeout(timer);

        const stationRawText = await stationRes.text();
        if (!stationRes.ok) {
            console.error("[SOOP /api/soop/live] 방송국 API 호출 실패:", {
                url: stationUrl,
                bjId,
                status: stationRes.status,
                responseBody: stationRawText.slice(0, 1000)
            });
            return sendJson(res, 502, {
                ok: false,
                configured: true,
                status: stationRes.status,
                error: `SOOP 방송국 API 응답 오류 (HTTP ${stationRes.status})`,
                detail: stationRawText.slice(0, 300)
            });
        }

        const data = JSON.parse(stationRawText);
        const broad = data?.broad || null;
        const station = data?.station || {};
        const broadNo = broad?.broad_no || null;

        return sendJson(res, 200, {
            ok: true,
            configured: true,
            source: "station_api",
            bjId,
            isLive: Boolean(broadNo),
            broadNo,
            title: broad?.broad_title || "",
            thumbnailUrl: broadNo ? `https://liveimg.sooplive.co.kr/m/${broadNo}` : "",
            viewers: broad?.current_sum_viewer || null,
            stationName: station.station_name || station.user_nick || "",
            stationUrl: `https://ch.sooplive.co.kr/${encodeURIComponent(bjId)}`
        });
    } catch (error) {
        console.error("SOOP live check error:", error);
        return sendJson(res, 502, {
            ok: false,
            configured: true,
            error: "SOOP 실시간 방송 정보 조회 중 오류가 발생했습니다."
        });
    }
};
