import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

// optional nice font - install @fontsource/inter if you want exact match
// npm i @fontsource/inter
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";

export default function App() {
    const [loading, setLoading] = useState(false);
    const [view, setView] = useState("summary");
    const [pros, setPros] = useState([]);
    const [cons, setCons] = useState([]);
    const [rawReviews, setRawReviews] = useState([]);
    const [asin, setAsin] = useState("");
    const [product, setProduct] = useState({ title: "Product", image: "", rating: null, reviewsCount: null });
    const [streamingText, setStreamingText] = useState("");
    const [progressVal, setProgressVal] = useState(0);
    const [phaseText, setPhaseText] = useState("");
    const [scrapeStatus, setScrapeStatus] = useState("idle");
    const [alert, setAlert] = useState(null);

    useEffect(() => {
        // initial fetch
        try {
            chrome.storage.local.get(["scrapeStatus"], res => {
                if (res.scrapeStatus) setScrapeStatus(res.scrapeStatus);
            });

            // live updates from content script
            const listener = (changes) => {
                if (changes.scrapeStatus) {
                    setScrapeStatus(changes.scrapeStatus.newValue);
                }
            };

            chrome.storage.onChanged.addListener(listener);
            return () => chrome.storage.onChanged.removeListener(listener);
        } catch (e) {

            console.error(e);
        }
    }, []);

    function clearCachedProduct() {
        chrome.storage.local.remove([
            "cachedReviews",
            "cachedASIN",
            "cachedProductName",
            "cachedProductImage",
            "cachedProductRating",
            "cachedProductRatingsCount",
            "cachedProductUrl",
            "scrapeStatus"
        ]);
    }

    function normalizeAmazonUrl(url = "") {
        try {
            const u = new URL(url);
            return `${u.origin}${u.pathname}`;
        } catch {
            return "";
        }
    }


    async function validateProductContext(cachedProductUrl) {
        const [tab] = await chrome.tabs.query({
            active: true,
            currentWindow: true
        });

        const currentUrl = tab?.url || "";

        const currentNormalized = normalizeAmazonUrl(currentUrl);
        const cachedNormalized = normalizeAmazonUrl(cachedProductUrl);

        const asinMatch = currentNormalized.match(/\/([A-Z0-9]{10})(?:[/?]|$)/);
        const currentASIN = asinMatch ? asinMatch[1] : null;

        // ❌ Not a product page
        if (!currentASIN) {
            clearCachedProduct();
            return {
                ok: false,
                reason: "NOT_PRODUCT_PAGE",
                currentASIN: null
            };
        }

        // ❌ Cache belongs to a different product page
        if (cachedNormalized && cachedNormalized !== currentNormalized) {
            clearCachedProduct();
            return {
                ok: false,
                reason: "PRODUCT_CHANGED",
                currentASIN
            };
        }

        // ✅ All good
        return {
            ok: true,
            reason: "OK",
            currentASIN
        };
    }





    async function handleAnalyzeClick() {
        setLoading(true);

        const {
            cachedProductUrl,
            scrapeStatus
        } = await chrome.storage.local.get([
            "cachedProductUrl",
            "scrapeStatus"
        ]);

        // ---- Validate product context FIRST ----
        const context = await validateProductContext(cachedProductUrl);

        if (!context.ok) {
            setLoading(false);

            if (context.reason === "NOT_PRODUCT_PAGE") {
                setAlert({
                    type: "info",
                    message: "Please open an Amazon product page to see Review's Insight."
                });
            }

            if (context.reason === "PRODUCT_CHANGED") {
                setAlert({
                    type: "info",
                    message: "Product changed. Loading Reviews Insight for this product…"
                });
                setScrapeStatus("scraping");
                analyzeNow();
            }

            return;
        }

        // ---- Scraping still in progress ----
        if (scrapeStatus === "scraping") {
            setLoading(false);
            setAlert({
                type: "info",
                message: "Still collecting reviews. Please wait a few seconds…"
            });
            return;
        }

        // ---- Amazon blocked ----
        if (scrapeStatus === "blocked") {
            setLoading(false);
            setAlert({
                type: "error",
                message: "Amazon temporarily blocked review access. Try again later."
            });
            return;
        }

        // ---- Reviews not ready ----
        if (scrapeStatus === "login_required") {
            setLoading(false);
            setAlert({
                type: "error",
                message: "Login to view Review Insights"
            });
            return;
        }

        // ---- All good → analyze only ----
        setAlert(null);
        setLoading(false);
        analyzeNow();
    }

    async function analyzeNow() {
        setLoading(true);
        setPros([]);
        setCons([]);
        setRawReviews([]);
        setStreamingText("");
        setProgressVal(0);
        setPhaseText("");



        const { cachedReviews, cachedASIN, cachedProductName,
            cachedProductImage, cachedProductRating, cachedProductRatingsCount } = await chrome.storage.local.get([
                "cachedReviews",
                "cachedASIN",
                "cachedProductName",
                "cachedProductImage",
                "cachedProductRating",
                "cachedProductRatingsCount"
            ]);

        const reviews = cachedReviews || [];
        const ASIN = cachedASIN || null;

        setRawReviews(reviews);
        setAsin(ASIN);
        setProduct({ title: cachedProductName, image: cachedProductImage, rating: cachedProductRating, reviewsCount: cachedProductRatingsCount })

        const localPros = extractLocalHighlights(reviews, true);
        const localCons = extractLocalHighlights(reviews, false);
        setPros(localPros.slice(0, 6));
        setCons(localCons.slice(0, 6));

        if (!reviews.length) {
            setLoading(false);
            return;
        }

        // batching same
        let batches = [];
        let batchSize = 40;
        for (let i = 0; i < reviews.length; i += batchSize) {
            batches.push(reviews.slice(i, i + batchSize));
        }

        // upload same
        console.log(batches.length);
        for (let i = 0; i < batches.length; i++) {
            const body = {
                asin: ASIN,
                batchIndex: i,
                totalBatches: batches.length,
                reviews: batches[i]
            };

            let ok = false;
            let tries = 0;

            while (!ok && tries < 4) {
                tries++;
                try {
                    const resp = await fetch("http://localhost:3000/api/batch", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "X-Shared-Secret": "please-set-me"
                        },
                        body: JSON.stringify(body),
                    });

                    // If non-OK the body might still be JSON, but handle generically
                    if (!resp.ok) {
                        // attempt to parse error body if any
                        let txt = "";
                        try { txt = await resp.text(); } catch { }
                        throw new Error(`batch failed: ${resp.status} ${txt}`);
                    }

                    const json = await resp.json();
                    console.log(json.receivedCount);
                    ok = true;

                } catch (err) {
                    console.log(err);
                    await new Promise(r => setTimeout(r, 200 * tries));
                }
            }
        }

        // -------------------------------------------------------------------
        // OPEN STREAM (we use fetch + ReadableStream to allow custom headers)
        // -------------------------------------------------------------------
        try {
            setPhaseText("Connecting to summarization stream…");
            // start request - include shared secret header (server expects it)
            const streamResp = await fetch(`http://localhost:3000/api/stream/${ASIN}`, {
                method: "GET",
                headers: {
                    "X-Shared-Secret": "please-set-me",
                }
            });

            if (!streamResp.ok) {
                // if server returned an error status, read and throw
                const txt = await streamResp.text().catch(() => "");
                throw new Error(`stream request failed: ${streamResp.status} ${txt}`);
            }

            const reader = streamResp.body.getReader();
            const decoder = new TextDecoder("utf-8");
            let buffer = "";

            // helper: process one SSE event chunk block (text up to \n\n)
            function handleEventChunk(chunkStr) {
                // chunkStr lines separated by \n
                const lines = chunkStr.split(/\r?\n/).filter(Boolean);
                let event = null;
                let dataLines = [];
                for (const line of lines) {
                    if (line.startsWith("event:")) {
                        event = line.replace(/^event:\s*/, "").trim();
                    } else if (line.startsWith("data:")) {
                        dataLines.push(line.replace(/^data:\s*/, ""));
                    }
                }
                const rawData = dataLines.join("\n");
                let parsed = rawData;
                // try parse JSON
                try {
                    parsed = JSON.parse(rawData);
                } catch {
                    // leave as string (for token events rawData will be a JSON-stringified token)
                    // attempt second parse: token might be a JSON string like "\"The \"" so JSON.parse will succeed above
                    parsed = rawData;
                }

                // Handle events according to server contract
                if (event === "progress") {
                    // parsed is an object like { step: "...", current: x, totalSlices: y } or { received, total }
                    // compute percent if possible
                    if (parsed && typeof parsed === "object") {
                        if ("received" in parsed && "total" in parsed) {
                            const pct = parsed.total ? Math.floor((parsed.received / parsed.total) * 100) : 0;
                            setProgressVal(pct);
                            setPhaseText(parsed.step || `Progress ${parsed.received}/${parsed.total}`);
                        } else if ("current" in parsed && "totalSlices" in parsed) {
                            const pct = parsed.totalSlices ? Math.floor(((parsed.current - 1) / parsed.totalSlices) * 80) : 0;
                            setProgressVal(pct);
                            setPhaseText(`Summarizing slice ${parsed.current}/${parsed.totalSlices}`);
                        } else if (parsed.step) {
                            setPhaseText(parsed.step);
                        }
                    } else if (typeof parsed === "string") {
                        setPhaseText(parsed);
                    }
                } else if (event === "token") {
                    // For token events the server sends: data: JSON.stringify(token)
                    // If parsed is a string token, append
                    let token = parsed;
                    // If parsed is still JSON-string wrapper (string of quoted token), attempt to JSON.parse raw again
                    if (typeof token === "string") {
                        // parsed could be like "\"The \"" if JSON.parse was not applied earlier
                        try {
                            const maybe = JSON.parse(token);
                            if (typeof maybe === "string") token = maybe;
                        } catch { /* ignore */ }
                    }
                    // Append token to streamingText
                    if (token) {
                        setStreamingText(prev => prev + token);
                        // increase progress slightly while streaming final tokens
                        setProgressVal(prev => Math.min(95, prev + Math.max(0.2, Math.min(3, token.length * 0.2))));
                    }
                } else if (event === "summary_json") {
                    // final structured result
                    if (parsed && typeof parsed === "object") {
                        setPros(parsed.pros || []);
                        setCons(parsed.cons || []);
                    }
                    setPhaseText("Done");
                    setProgressVal(100);
                } else if (event === "error") {
                    const msg = (parsed && parsed.error) ? parsed.error : parsed;
                    setPhaseText(`Error: ${msg}`);
                } else {
                    // ignore unknown events
                }
            }

            // streaming read loop
            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });

                // parse all complete event blocks separated by double newline
                let idx;
                while ((idx = buffer.indexOf("\n\n")) !== -1) {
                    const chunk = buffer.slice(0, idx);
                    buffer = buffer.slice(idx + 2);
                    if (chunk.trim()) {
                        try {
                            handleEventChunk(chunk.trim());
                        } catch (err) {
                            console.error("Error handling SSE chunk", err, chunk);
                        }
                    }
                }
            }

            // final leftover (if any)
            if (buffer.trim()) {
                try { handleEventChunk(buffer.trim()); } catch (e) { console.error(e); }
            }

            // When stream ends, ensure final UI state
            setPhaseText("");
            setLoading(false);
            // if final JSON already set by summary_json, keep pros/cons; else try to fallback
            if (!pros.length && streamingText) {
                // fallback: no final JSON, attempt to show streamingText as single pros entry
                setPros(prev => prev.length ? prev : [streamingText.slice(0, 400)]);
            }

        } catch (err) {
            console.error("Stream error", err);
            setPhaseText("Stream error");
            setLoading(false);
        }
    }

    function extractLocalHighlights(reviews, positive = true) {
        const positiveWords = ["good", "great", "excellent", "amazing", "love", "comfortable", "battery", "build", "quality", "value", "clear", "fast", "easy"];
        const negativeWords = ["bad", "poor", "terrible", "hate", "not", "issue", "problem", "weak", "cheap", "disappointed", "noisy", "heavy", "heat", "overheats"];

        const list = [];
        for (const r of reviews) {
            const text = r.toLowerCase();
            const hasPos = positiveWords.some(w => text.includes(w));
            const hasNeg = negativeWords.some(w => text.includes(w));

            if (positive && hasPos && !hasNeg) list.push(r);
            if (!positive && hasNeg) list.push(r);
            if (list.length > 30) break;
        }

        return list.map(s => smartTruncate(s, 110));
    }

    function smartTruncate(text, n) {
        if (!text) return "";
        if (text.length <= n) return text;
        const idx = text.lastIndexOf(" ", n - 3);
        return (idx > 0 ? text.slice(0, idx) : text.slice(0, n - 3)) + "...";
    }

    const container = { hidden: { opacity: 0, y: 6 }, visible: { opacity: 1, y: 0, transition: { staggerChildren: 0.02 } } };
    const item = { hidden: { opacity: 0, y: 4 }, visible: { opacity: 1, y: 0 } };

    return (
        <div className="w-[360px] min-h-[520px] p-5 font-inter relative overflow-hidden text-white rounded-3xl border border-white/5 shadow-[0_0_40px_rgba(0,0,0,0.45)] backdrop-blur-xl bg-gradient-to-br from-[#0a1f44] via-[#0a1f44] to-[#ffd166]">

            {/* Background Glow */}
            <div className="absolute inset-0 pointer-events-none">
                <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full blur-3xl bg-gradient-to-r from-[#0a1f44]/40 via-[#ffd166]/30 to-[#0a1f44]/40 animate-pulse-slow" />
                <div className="absolute top-32 -right-10 w-64 h-64 rounded-full blur-[90px] bg-gradient-to-r from-[#ffd166]/20 via-[#0a1f44]/10 to-[#ffd166]/20 animate-pulse-slower" />
            </div>

            {/* Main Card */}
            <div className="relative rounded-3xl p-4 bg-[#0a1f44]/90 backdrop-blur-xl border border-white/10 shadow-[0_12px_32px_rgba(0,0,0,0.55)]">

                {/* Header */}
                <div className="flex items-start justify-between">
                    <div>
                        <h1 className="text-lg font-semibold">TrustLens</h1>
                        <p className="text-xs text-white/60">Reviews, distilled and trusted</p>
                    </div>
                    <div>
                        <button
                            onClick={handleAnalyzeClick}
                            disabled={loading || scrapeStatus === "scraping"}
                            className=" px-3 py-1 rounded-lg  bg-gradient-to-r from-[#0a1f44] to-[#ffd166] text-sm font-medium shadow transition-all duration-300 ease-out cursor-pointer hover:shadow-[0_12px_30px_rgba(0,0,0,0.35)] hover:-translate-y-[1px] hover:scale-[1.02] active:scale-[0.98] "
                        >
                            {scrapeStatus === "scraping" ? "Collecting Insights.." : "Review Insights"}
                        </button>

                    </div>
                </div>

                {/* Product Info */}
                <div className="mt-4 flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center overflow-hidden">
                        {product.image ? <img src={product.image} alt={scrapeStatus === "scraping"?"fetchingImage..":"productImage"} className="w-full h-full object-cover" /> : <div className="text-xs text-white/40">No image</div>}
                    </div>
                    <div className="flex-1">
                        <div className="text-sm font-medium">{scrapeStatus === "scraping"?"Fetching Product Name..":product.title}</div>
                        <div className="text-xs text-white/50 mt-1">{product.reviewsCount ? `${product.rating} • ${product.reviewsCount} reviews` : "—"}</div>
                    </div>
                </div>

                {/* Progress / Live Typing Block */}
                <div className="mt-4">
                    <div className="flex items-center justify-between mb-2">
                        <div className="text-xs text-white/60">{phaseText || (loading ? "Waiting…" : "Idle")}</div>
                        <div className="text-xs text-white/50">{progressVal}%</div>
                    </div>

                    <div className="w-full h-2 rounded-full bg-white/6 overflow-hidden mb-3">
                        <div className="h-full bg-gradient-to-r from-[#0a1f44] to-[#ffd166] transition-all duration-200" style={{ width: `${progressVal}%` }} />
                    </div>

                    <div className="p-3 rounded-2xl bg-[#0a1f44]/80 border border-white/5 mb-3 min-h-[64px]">
                        <div className="text-sm text-white/80 whitespace-pre-wrap leading-relaxed">
                            {streamingText || (!loading && pros.length === 0 ? "No live summary — run analysis" : "")}
                            {loading && (
                                <span className="typing-cursor inline-block ml-1" />
                            )}
                        </div>
                    </div>
                </div>

                {/* Views */}
                <div className="mt-3">
                    <AnimatePresence>
                        {view === "summary" && (
                            <motion.div variants={container} initial="hidden" animate="visible" className="space-y-3">
                                <motion.div variants={item} className="p-3 rounded-2xl bg-[#0a1f44]/80 border border-white/5 shadow">
                                    <div className="text-xs text-white/50 mb-2">Pros</div>
                                    <ul className="text-sm space-y-1">
                                        {pros.length ? pros.map((p, i) => <li key={i}>• {p}</li>) : <li className="text-white/40">No pros yet — run analysis</li>}
                                    </ul>
                                </motion.div>

                                <motion.div variants={item} className="p-3 rounded-2xl bg-[#0a1f44]/80 border border-white/5 shadow">
                                    <div className="text-xs text-white/50 mb-2">Cons</div>
                                    <ul className="text-sm space-y-1">
                                        {cons.length ? cons.map((c, i) => <li key={i}>• {c}</li>) : <li className="text-white/40">No cons yet — run analysis</li>}
                                    </ul>
                                </motion.div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>

            {alert && (
                <AlertModal
                    message={alert.message}
                    onClose={() => setAlert(null)}
                />)}

            {/* Typing cursor style */}
            <style>{`
                .typing-cursor::after {
                    content: "";
                    display:inline-block;
                    width:8px;
                    height:16px;
                    margin-left:6px;
                    background:linear-gradient(180deg, white, #fff);
                    animation: blink 0.8s infinite;
                    vertical-align:middle;
                }
                @keyframes blink {
                    0% { opacity: 0; }
                    50% { opacity: 1; }
                    100% { opacity: 0; }
                }
            `}</style>
        </div>
    );
}



// ------------ Alert Modal 
function AlertModal({ message, onClose }) {
    return (
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[9999] flex items-center justify-center"
            >
                {/* Backdrop */}
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={onClose}
                    className="absolute inset-0 bg-black/50 backdrop-blur-md"
                />

                {/* Modal */}
                <motion.div
                    initial={{ scale: 0.95, opacity: 0, y: 8 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.95, opacity: 0, y: 8 }}
                    transition={{ type: "spring", damping: 18 }}
                    className="relative z-10 w-[300px] rounded-2xl bg-[#0F1114]/90 border border-white/10 shadow-[0_20px_60px_rgba(0,0,0,0.6)] p-5"
                >
                    <div className="text-sm font-bold text-white mb-2">
                        Attention!!
                    </div>

                    <div className="text-sm font-medium text-white/85 leading-relaxed">
                        {message}
                    </div>

                    <div className="mt-4 flex justify-end">
                        <button
                            onClick={onClose}
                            className="px-3 py-1 rounded-lg text-sm font-medium bg-white/10 hover:bg-white/20 transition"
                        >
                            OK
                        </button>
                    </div>
                </motion.div>
            </motion.div>
        </AnimatePresence>
    );
}

