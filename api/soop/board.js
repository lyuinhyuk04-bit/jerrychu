const {
    DEFAULT_BJ_ID,
    getSoopServerSettings,
    sendJson,
    handlePreflight,
    normalizeThumbnailUrl
} = require("./_shared");

const SOOP_CHAPI_HOSTS = ["chapi.sooplive.co.kr", "chapi.sooplive.com"];
const REQUEST_HEADERS = {
    Accept: "application/json, text/plain, */*",
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    Origin: "https://ch.sooplive.co.kr",
    Referer: "https://ch.sooplive.co.kr/"
};

async function fetchJsonWithTimeout(url, timeoutMs = 4500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            method: "GET",
            headers: REQUEST_HEADERS,
            signal: controller.signal
        });
        clearTimeout(timer);
        const rawText = await res.text();
        let data = null;
        try {
            data = JSON.parse(rawText);
        } catch {
            data = null;
        }
        return { ok: res.ok, status: res.status, data, rawText };
    } catch (error) {
        clearTimeout(timer);
        return { ok: false, status: 0, data: null, rawText: "", error };
    }
}

function collectMenusRecursively(node, out = []) {
    if (!node) return out;
    if (Array.isArray(node)) {
        node.forEach((item) => collectMenusRecursively(item, out));
        return out;
    }
    if (typeof node !== "object") return out;

    if (node.bbs_no !== undefined && node.bbs_no !== null && String(node.bbs_no).trim() !== "") {
        const bbsName = String(node.bbs_name || node.name || node.menu_name || node.title || "").trim();
        out.push({
            bbs_no: String(node.bbs_no).trim(),
            name: bbsName,
            type: node.type ?? node.bbs_type ?? ""
        });
    }

    ["menus", "station_menus", "sub", "subs", "sub_menus", "children", "list", "boards"].forEach((key) => {
        if (node[key]) collectMenusRecursively(node[key], out);
    });
    return out;
}

function findTargetBoardMenu(menus, targetBoardName = "팬아트") {
    if (!Array.isArray(menus) || menus.length === 0) return null;
    const normTarget = String(targetBoardName || "팬아트").replace(/\s+/g, "").toLowerCase();

    const exact = menus.find((m) => m.name.replace(/\s+/g, "").toLowerCase() === normTarget);
    if (exact) return exact;

    const partial = menus.find((m) => m.name.replace(/\s+/g, "").toLowerCase().includes(normTarget));
    if (partial) return partial;

    if (normTarget === "팬아트") {
        const eng = menus.find((m) => m.name.replace(/\s+/g, "").toLowerCase().includes("fanart"));
        if (eng) return eng;
    }
    return null;
}

async function fetchStationMenus(bjId) {
    for (const host of SOOP_CHAPI_HOSTS) {
        const url = `https://${host}/api/${encodeURIComponent(bjId)}/station`;
        const res = await fetchJsonWithTimeout(url, 4500);
        if (!res.ok || !res.data || typeof res.data !== "object") continue;

        const menus = collectMenusRecursively([
            res.data.station?.menus,
            res.data.menus,
            res.data.data?.menus,
            res.data.station
        ]);
        const uniqueMap = new Map();
        menus.forEach((m) => {
            if (!uniqueMap.has(m.bbs_no)) uniqueMap.set(m.bbs_no, m);
        });
        return {
            host,
            menus: Array.from(uniqueMap.values()),
            stationNick: String(res.data.station?.user_nick || res.data.station?.station_name || "").trim()
        };
    }
    return { host: SOOP_CHAPI_HOSTS[0], menus: [], stationNick: "" };
}

function extractImageUrlFromCandidate(candidate) {
    if (!candidate) return "";
    if (typeof candidate === "string") {
        const clean = candidate.trim();
        if (!clean) return "";
        if (clean.startsWith("//")) return `https:${clean}`;
        if (clean.startsWith("http://") || clean.startsWith("https://")) return clean;
        return "";
    }
    if (typeof candidate === "object") {
        const keys = ["url", "thumb", "thumbnail", "thumb_url", "img_url", "image_url", "file_url", "org_url", "origin_url", "src"];
        for (const k of keys) {
            const found = extractImageUrlFromCandidate(candidate[k]);
            if (found) return found;
        }
    }
    return "";
}

function extractImageFromHtmlContent(html) {
    if (typeof html !== "string" || !html) return "";
    const match = html.match(/<img[^>]+src\s*=\s*["']([^"']+)["']/i);
    if (!match || !match[1]) return "";
    return extractImageUrlFromCandidate(match[1]);
}

function extractPostThumb(item) {
    if (!item || typeof item !== "object") return "";

    const arrayKeys = ["photos", "images", "thumbs"];
    for (const key of arrayKeys) {
        if (Array.isArray(item[key]) && item[key].length > 0) {
            for (const entry of item[key]) {
                const found = extractImageUrlFromCandidate(entry);
                if (found) return found;
            }
        }
    }

    const directKeys = ["thumb", "thumbnail", "thumb_url", "thumbnail_url", "image", "image_url", "img_url", "cover_img", "photo_url"];
    for (const key of directKeys) {
        const found = extractImageUrlFromCandidate(item[key]);
        if (found) return found;
    }

    const fileKeys = ["files", "file_list", "attachments"];
    for (const key of fileKeys) {
        if (Array.isArray(item[key])) {
            for (const f of item[key]) {
                const url = extractImageUrlFromCandidate(f);
                if (url && (/\.(png|jpe?g|webp|gif|bmp)(\?|$)/i.test(url) || String(f?.file_type || "").toLowerCase().includes("image"))) {
                    return url;
                }
            }
        }
    }

    return (
        extractImageFromHtmlContent(item.content?.content) ||
        extractImageFromHtmlContent(item.content) ||
        extractImageFromHtmlContent(item.contents?.content) ||
        extractImageFromHtmlContent(item.contents) ||
        extractImageFromHtmlContent(item.body) ||
        ""
    );
}

function stripHtmlSummary(rawHtml) {
    if (rawHtml && typeof rawHtml === "object") {
        const preferredText = String(rawHtml.summary || rawHtml.text_content || "").trim();
        if (preferredText) return preferredText.slice(0, 180);
        rawHtml = rawHtml.content || rawHtml.html || "";
    }
    if (typeof rawHtml !== "string" || !rawHtml) return "";
    return rawHtml
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 180);
}

function extractPostArrayFromBoardResponse(payload) {
    if (!payload || typeof payload !== "object") return { items: [], total: 0 };
    const candidates = [
        payload.data,
        payload.list,
        payload.posts,
        payload.board,
        payload.result?.data,
        payload.result?.list
    ];
    for (const arr of candidates) {
        if (Array.isArray(arr)) {
            const total = Number(payload.meta?.total ?? payload.total_cnt ?? payload.total ?? arr.length) || arr.length;
            return { items: arr, total };
        }
    }
    return { items: [], total: 0 };
}

async function fetchBoardPostList(bjId, bbsNo, page, perPage, preferredHost) {
    const hosts = preferredHost
        ? [preferredHost, ...SOOP_CHAPI_HOSTS.filter((h) => h !== preferredHost)]
        : SOOP_CHAPI_HOSTS;

    for (const host of hosts) {
        const fullQuery = new URLSearchParams({
            per_page: String(perPage),
            start_date: "",
            end_date: "",
            field: "title,contents,user_nick,user_id,hashtags",
            keyword: "",
            type: "all",
            order_by: "reg_date",
            page: String(page)
        }).toString();
        const urls = [
            `https://${host}/api/${encodeURIComponent(bjId)}/board/${encodeURIComponent(bbsNo)}?${fullQuery}`,
            `https://${host}/api/${encodeURIComponent(bjId)}/board/${encodeURIComponent(bbsNo)}?per_page=${perPage}&page=${page}&type=all`,
            `https://${host}/api/${encodeURIComponent(bjId)}/posts?bbs_no=${encodeURIComponent(bbsNo)}&page=${page}`
        ];

        for (const url of urls) {
            const res = await fetchJsonWithTimeout(url, 4500);
            if (!res.ok || !res.data) continue;
            const extracted = extractPostArrayFromBoardResponse(res.data);
            if (Array.isArray(extracted.items)) {
                return { ok: true, host, items: extracted.items, total: extracted.total };
            }
        }
    }

    return { ok: false, host: hosts[0], items: [], total: 0 };
}

async function fetchPostDetailImageAndText(host, bjId, bbsNo, titleNo) {
    const urls = [
        `https://${host}/api/${encodeURIComponent(bjId)}/board/${encodeURIComponent(bbsNo)}/${encodeURIComponent(titleNo)}`,
        `https://${host}/api/${encodeURIComponent(bjId)}/posts/${encodeURIComponent(titleNo)}`
    ];
    for (const url of urls) {
        const res = await fetchJsonWithTimeout(url, 2600);
        if (!res.ok || !res.data || typeof res.data !== "object") continue;
        const target = res.data.data && typeof res.data.data === "object" ? res.data.data : res.data;
        const thumb = extractPostThumb(target);
        const summary = stripHtmlSummary(target.content || target.contents || target.body || "");
        if (thumb || summary) {
            return { thumb, summary };
        }
    }
    return { thumb: "", summary: "" };
}

/**
 * GET /api/soop/board?bjId=rariruro&bbs_no=...&board_name=팬아트&page=1
 * SOOP 방송국 게시판('팬아트' 기본 자동 탐색)을 조회해 CORS 없이 JSON으로 반환합니다.
 */
module.exports = async function handler(req, res) {
    if (handlePreflight(req, res, "GET, OPTIONS")) return;

    if (req.method !== "GET") {
        return sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
    }

    const settings = getSoopServerSettings();
    const bjId = typeof req.query?.bjId === "string" && req.query.bjId.trim()
        ? req.query.bjId.trim()
        : (settings.bjId || DEFAULT_BJ_ID);
    const boardNameQuery = typeof req.query?.board_name === "string" && req.query.board_name.trim()
        ? req.query.board_name.trim()
        : "팬아트";
    const explicitBbsNo = typeof req.query?.bbs_no === "string" ? req.query.bbs_no.trim() : "";
    const page = Math.max(1, parseInt(String(req.query?.page || "1"), 10) || 1);
    const perPage = Math.min(60, Math.max(1, parseInt(String(req.query?.per_page || "30"), 10) || 30));

    try {
        let bbsNo = explicitBbsNo;
        let resolvedBoardName = boardNameQuery;
        let preferredHost = SOOP_CHAPI_HOSTS[0];
        let discoveredMenus = [];

        if (!bbsNo) {
            const stationInfo = await fetchStationMenus(bjId);
            preferredHost = stationInfo.host;
            discoveredMenus = stationInfo.menus;
            const matchedMenu = findTargetBoardMenu(discoveredMenus, boardNameQuery);
            if (!matchedMenu) {
                return sendJson(res, 200, {
                    ok: true,
                    found: false,
                    bjId,
                    boardName: boardNameQuery,
                    bbsNo: "",
                    boardUrl: `https://ch.sooplive.co.kr/${encodeURIComponent(bjId)}`,
                    posts: [],
                    menus: discoveredMenus.map((m) => ({ bbs_no: m.bbs_no, name: m.name })),
                    message: `'${boardNameQuery}' 게시판을 자동으로 찾지 못했습니다.`
                });
            }
            bbsNo = matchedMenu.bbs_no;
            resolvedBoardName = matchedMenu.name || boardNameQuery;
        }

        const boardRes = await fetchBoardPostList(bjId, bbsNo, page, perPage, preferredHost);
        if (!boardRes.ok) {
            return sendJson(res, 502, {
                ok: false,
                bjId,
                bbsNo,
                boardName: resolvedBoardName,
                error: "SOOP 방송국 게시판 목록을 불러오지 못했습니다."
            });
        }

        const normalized = boardRes.items
            .filter((item) => item && typeof item === "object")
            .map((item) => {
                const titleNo = String(item.title_no ?? item.post_no ?? item.no ?? item.id ?? "").trim();
                const titleName = String(item.title_name ?? item.title ?? item.subject ?? "(제목 없음)").trim();
                const userNick = String(item.user_nick ?? item.nickname ?? item.writer_nick ?? item.nick ?? "익명").trim();
                const userId = String(item.user_id ?? item.writer_id ?? "").trim();
                const profileImage = normalizeThumbnailUrl(
                    item.profile_image || item.profile_img || item.user_profile_image || ""
                );
                const regDate = String(item.reg_date ?? item.write_date ?? item.created_at ?? "").trim();
                const thumb = extractPostThumb(item);
                const contentPreview = stripHtmlSummary(item.content || item.contents || item.summary || "");
                const url = titleNo
                    ? `https://ch.sooplive.co.kr/${encodeURIComponent(bjId)}/post/${encodeURIComponent(titleNo)}`
                    : `https://ch.sooplive.co.kr/${encodeURIComponent(bjId)}/${encodeURIComponent(bbsNo)}`;

                return {
                    title_no: titleNo,
                    title_name: titleName,
                    user_nick: userNick,
                    user_id: userId,
                    profile_image: profileImage,
                    reg_date: regDate,
                    thumb,
                    content_preview: contentPreview,
                    url
                };
            })
            .filter((post) => post.title_no !== "");

        // 목록 응답에 썸네일이 빠져 있는 상위 게시글은 상세 조회로 대표 이미지 보완
        const missingThumbTargets = normalized.filter((p) => !p.thumb).slice(0, 12);
        if (missingThumbTargets.length > 0) {
            const detailResults = await Promise.allSettled(
                missingThumbTargets.map((post) =>
                    fetchPostDetailImageAndText(boardRes.host, bjId, bbsNo, post.title_no)
                )
            );
            detailResults.forEach((result, idx) => {
                if (result.status !== "fulfilled" || !result.value) return;
                if (result.value.thumb) missingThumbTargets[idx].thumb = result.value.thumb;
                if (!missingThumbTargets[idx].content_preview && result.value.summary) {
                    missingThumbTargets[idx].content_preview = result.value.summary;
                }
            });
        }

        return sendJson(res, 200, {
            ok: true,
            found: true,
            bjId,
            bbsNo,
            boardName: resolvedBoardName,
            boardUrl: `https://ch.sooplive.co.kr/${encodeURIComponent(bjId)}/${encodeURIComponent(bbsNo)}`,
            page,
            totalCount: boardRes.total || normalized.length,
            posts: normalized
        });
    } catch (error) {
        console.error("[SOOP /api/soop/board] 예외 발생:", error);
        return sendJson(res, 502, {
            ok: false,
            error: error?.message || "SOOP 게시판 연동 중 오류가 발생했습니다."
        });
    }
};
