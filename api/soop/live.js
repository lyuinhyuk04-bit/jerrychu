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

    // 1) 스트리머 본인 동의 기반 OAuth 토큰(SOOP_STREAMER_TOKEN) + 공식 라이브 엔드포인트 우선 사용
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
            if (openRes.ok) {
                const raw = await openRes.json();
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
        } catch (error) {
            console.warn("SOOP streamer open API fallback:", error.message);
        }
    }

    if (!bjId) {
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
        const stationRes = await fetch(
            `https://chapi.sooplive.co.kr/api/${encodeURIComponent(bjId)}/station`,
            {
                method: "GET",
                headers: { Accept: "application/json", "User-Agent": "JerrychuFanPage/1.0" },
                signal: controller.signal
            }
        );
        clearTimeout(timer);

        if (!stationRes.ok) {
            return sendJson(res, 502, {
                ok: false,
                configured: true,
                error: `SOOP 방송국 API 응답 오류 (HTTP ${stationRes.status})`
            });
        }

        const data = await stationRes.json();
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
