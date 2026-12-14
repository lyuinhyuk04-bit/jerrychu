const {
    getSoopServerSettings,
    sendJson,
    handlePreflight,
    normalizeThumbnailUrl
} = require("./_shared");

/**
 * SOOP Open API /broad/list 응답에서 대상 스트리머 방송 찾기
 */
function findStreamerBroad(broadList, targetId, targetNick) {
    if (!Array.isArray(broadList) || broadList.length === 0) return null;
    const normId = targetId.toLowerCase();
    const normNick = targetNick.toLowerCase();

    return broadList.find((item) => {
        if (!item || typeof item !== "object") return false;
        const itemId = String(item.user_id || "").trim().toLowerCase();
        const itemNick = String(item.user_nick || "").trim().toLowerCase();
        if (normId && itemId === normId) return true;
        if (normNick && itemNick === normNick) return true;
        return false;
    }) || null;
}

async function fetchBroadListPage(liveListUrl, clientId, pageNo, extraParams = {}) {
    const params = new URLSearchParams({
        client_id: clientId,
        page_no: String(pageNo)
    });
    Object.entries(extraParams).forEach(([k, v]) => {
        if (v !== undefined && v !== null && String(v).trim() !== "") {
            params.set(k, String(v).trim());
        }
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const requestUrl = `${liveListUrl}?${params.toString()}`;

    try {
        const res = await fetch(requestUrl, {
            method: "GET",
            headers: { Accept: "application/json" },
            signal: controller.signal
        });
        clearTimeout(timer);

        const rawText = await res.text();
        let data = {};
        try {
            data = JSON.parse(rawText);
        } catch {
            data = {};
        }
        return { ok: res.ok, status: res.status, rawText, data };
    } catch (error) {
        clearTimeout(timer);
        throw error;
    }
}

/**
 * GET /api/soop/live?bjId=...&bjNick=...
 * 별도 OAuth 토큰 없이 SOOP_CLIENT_ID만으로 공식 /broad/list API를 조회해
 * 제리츄의 실시간 방송 여부·제목·번호·썸네일·시청자 수·시작 시간을 반환합니다.
 */
module.exports = async function handler(req, res) {
    if (handlePreflight(req, res, "GET, OPTIONS")) return;

    if (req.method !== "GET") {
        return sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
    }

    const settings = getSoopServerSettings();
    if (!settings.clientId) {
        return sendJson(res, 200, {
            ok: false,
            configured: false,
            reason: "SOOP_CLIENT_ID 환경변수가 설정되지 않았습니다."
        });
    }

    const queryBjId = typeof req.query?.bjId === "string" ? req.query.bjId.trim() : "";
    const queryBjNick = typeof req.query?.bjNick === "string" ? req.query.bjNick.trim() : "";
    const targetId = queryBjId || settings.bjId;
    const targetNick = queryBjNick || (queryBjId ? "" : (settings.bjNick || "제리츄"));

    try {
        // 1) 검색 파라미터(select_key/select_value)로 우선 1페이지 조회
        const searchKey = targetId ? "user_id" : "user_nick";
        const searchValue = targetId || targetNick;
        let firstAttempt = await fetchBroadListPage(settings.liveListUrl, settings.clientId, 1, {
            select_key: searchKey,
            select_value: searchValue
        });

        // 검색 파라미터가 오류를 반환하면 일반 page_no=1 조회로 폴백
        if (!firstAttempt.ok) {
            console.warn("[SOOP /api/soop/live] 검색 파라미터 조회 실패, 기본 목록으로 재시도:", {
                status: firstAttempt.status,
                responseBody: firstAttempt.rawText.slice(0, 500)
            });
            firstAttempt = await fetchBroadListPage(settings.liveListUrl, settings.clientId, 1);
        }

        if (!firstAttempt.ok) {
            console.error("[SOOP /api/soop/live] /broad/list 조회 실패:", {
                url: settings.liveListUrl,
                status: firstAttempt.status,
                responseBody: firstAttempt.rawText.slice(0, 1000)
            });
            return sendJson(res, 502, {
                ok: false,
                configured: true,
                status: firstAttempt.status,
                error: `SOOP 라이브 목록 조회 실패 (HTTP ${firstAttempt.status})`,
                detail: firstAttempt.data?.message || firstAttempt.rawText.slice(0, 300)
            });
        }

        let matched = findStreamerBroad(firstAttempt.data?.broad, targetId, targetNick);

        // 2) 첫 검색에서 못 찾았고 검색 파라미터가 적용되지 않은 전체 목록이면 최대 5페이지까지 순회 탐색
        const totalCnt = Number(firstAttempt.data?.total_cnt || 0);
        const firstCount = Array.isArray(firstAttempt.data?.broad) ? firstAttempt.data.broad.length : 0;
        if (!matched && firstCount >= 60 && totalCnt > firstCount) {
            const maxPages = Math.min(5, Math.ceil(totalCnt / firstCount));
            for (let page = 2; page <= maxPages; page += 1) {
                const nextRes = await fetchBroadListPage(settings.liveListUrl, settings.clientId, page);
                if (!nextRes.ok) break;
                matched = findStreamerBroad(nextRes.data?.broad, targetId, targetNick);
                if (matched) break;
            }
        }

        if (matched) {
            const broadNo = matched.broad_no || null;
            const resolvedId = String(matched.user_id || targetId || "").trim();
            const resolvedNick = String(matched.user_nick || targetNick || "제리츄").trim();
            const thumbnailUrl = normalizeThumbnailUrl(matched.broad_thumb, broadNo);
            const viewers = matched.total_view_cnt !== undefined && matched.total_view_cnt !== null
                ? Number(matched.total_view_cnt)
                : null;
            const stationUrl = resolvedId
                ? `https://ch.sooplive.co.kr/${encodeURIComponent(resolvedId)}`
                : "https://www.sooplive.co.kr/";
            const liveUrl = resolvedId && broadNo
                ? `https://play.sooplive.co.kr/${encodeURIComponent(resolvedId)}/${encodeURIComponent(broadNo)}`
                : stationUrl;

            return sendJson(res, 200, {
                ok: true,
                configured: true,
                source: "open_api_broad_list",
                isLive: true,
                broad_no: broadNo,
                broadNo,
                broad_title: matched.broad_title || "제리츄 방송 진행 중!",
                title: matched.broad_title || "제리츄 방송 진행 중!",
                broad_thumb: thumbnailUrl,
                thumbnailUrl,
                total_view_cnt: viewers,
                viewers,
                broad_start: matched.broad_start || "",
                broadStart: matched.broad_start || "",
                user_id: resolvedId,
                bjId: resolvedId,
                user_nick: resolvedNick,
                stationUrl,
                liveUrl
            });
        }

        const offlineStationUrl = targetId
            ? `https://ch.sooplive.co.kr/${encodeURIComponent(targetId)}`
            : "https://www.sooplive.co.kr/";

        return sendJson(res, 200, {
            ok: true,
            configured: true,
            source: "open_api_broad_list",
            isLive: false,
            user_id: targetId,
            bjId: targetId,
            user_nick: targetNick,
            stationUrl: offlineStationUrl
        });
    } catch (error) {
        console.error("[SOOP /api/soop/live] 예외 발생:", error);
        return sendJson(res, 502, {
            ok: false,
            configured: true,
            error: "SOOP 실시간 방송 목록 조회 중 오류가 발생했습니다.",
            detail: error.message || ""
        });
    }
};
