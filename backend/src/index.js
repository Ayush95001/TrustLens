// server.js
import express from 'express';
import cors from "cors";
import dotenv from "dotenv";
import Groq from "groq-sdk";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const SHARED_SECRET = process.env.SHARED_SECRET || "please-set-me";
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const store = {};

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------
function chunkArray(arr, size) {
    const res = [];
    for (let i = 0; i < arr.length; i += size) res.push(arr.slice(i, i + size));
    return res;
}

function requireSecret(req, res) {
    const h = req.headers["x-shared-secret"];
    if (!h || h !== SHARED_SECRET) {
        res.status(401).json({ error: "unauthorized" });
        return false;
    }
    return true;
}

// ------------------------------------------------------------------
// GROQ SAFE WRAPPER (Prevents 429 rate limits)
// ------------------------------------------------------------------
async function groqSafeCall(payload, attempt = 1) {
    try {
        return await groq.chat.completions.create(payload);
    } catch (err) {
        // If rate-limited
        if (err.status === 429 && attempt <= 5) {
            console.log(`⚠️ Groq rate-limited → retry #${attempt}`);
            await new Promise(r => setTimeout(r, attempt * 1200)); // exponential
            return groqSafeCall(payload, attempt + 1);
        }
        throw err;
    }
}

// ------------------------------------------------------------------
// Receive Batches
// ------------------------------------------------------------------
app.post("/api/batch", (req, res) => {
    if (!requireSecret(req, res)) return;



    const { asin, batchIndex, totalBatches, reviews } = req.body;
    if (!asin || !Number.isInteger(batchIndex) || !Array.isArray(reviews)) {
        return res.status(400).json({ error: "missing asin | batchIndex | reviews" });
    }
    console.log(totalBatches)

    if (!store[asin]) {
        store[asin] = {
            batches: {},
            totalBatches: totalBatches || null,
            receivedCount: 0,
            summary: null,
            locked: false
        };
    }

    store[asin].batches[batchIndex] = reviews;
    store[asin].receivedCount = Object.keys(store[asin].batches).length;
    if (totalBatches) store[asin].totalBatches = totalBatches;

    console.log(`[api/batch] asin=${asin} saved batch ${batchIndex}`);

    res.json({ ok: true, receivedCount: store[asin].receivedCount });
});

// ------------------------------------------------------------------
// Summarize One Slice
// ------------------------------------------------------------------
async function summarizeSliceWithGroq(reviewsSlice) {
    const text = reviewsSlice.map((r, i) => `${i + 1}. ${r}`).join("\n\n");

    const system = "You are a concise summarizer. Return valid JSON only.";
    const user = `Extract compact pros and cons. Output EXACTLY: {"pros":[...],"cons":[...]}.\n\nReviews:\n${text}`;

    const resp = await groqSafeCall({
        model: "llama-3.3-70b-versatile",
        messages: [
            { role: "system", content: system },
            { role: "user", content: user }
        ],
        temperature: 0.1,
        max_tokens: 400
    });

    const raw = resp.choices?.[0]?.message?.content || "";
    const cleaned = raw.replace(/```json|```/g, "").trim();

    try {
        return JSON.parse(cleaned);
    } catch {
        const m = cleaned.match(/\{[\s\S]*\}/);
        if (!m) throw new Error("Bad JSON from Groq");
        return JSON.parse(m[0]);
    }
}

// ------------------------------------------------------------------
// MERGE Endpoint
// ------------------------------------------------------------------
app.post("/api/merge", async (req, res) => {
    if (!requireSecret(req, res)) return;

    const { asin } = req.body;
    if (!asin) return res.status(400).json({ error: "missing asin" });

    const entry = store[asin];
    if (!entry) return res.status(404).json({ error: "no batches" });

    if (entry.locked)
        return res.status(409).json({ error: "summarization in progress" });

    entry.locked = true;

    try {
        const batchIndexes = Object.keys(entry.batches)
            .map(Number)
            .sort((a, b) => a - b);

        const allReviews = batchIndexes.flatMap(idx => entry.batches[idx]);

        console.log(`[merge] total reviews = ${allReviews.length}`);

        // smaller slice for free-tier Groq
        const serverSliceSize = 20;
        const slices = chunkArray(allReviews, serverSliceSize);

        let aggregatedPros = [];
        let aggregatedCons = [];

        for (let i = 0; i < slices.length; i++) {
            console.log(`[merge] summarizing slice ${i + 1}/${slices.length}`);

            const out = await summarizeSliceWithGroq(slices[i]);

            if (Array.isArray(out.pros)) aggregatedPros.push(...out.pros);
            if (Array.isArray(out.cons)) aggregatedCons.push(...out.cons);

            await new Promise(r => setTimeout(r, 200));
        }

        // final combining
        const finalResp = await groqSafeCall({
            model: "llama-3.3-70b-versatile",
            messages: [
                { role: "system", content: "Return valid JSON only." },
                {
                    role: "user",
                    content: `
Combine & dedupe these lists:
Pros:
${aggregatedPros.join("\n")}
Cons:
${aggregatedCons.join("\n")}
Return:
{"pros":[...],"cons":[...]}
`
                }
            ],
            temperature: 0.1,
            max_tokens: 400
        });

        const finalText =
            finalResp.choices?.[0]?.message?.content.replace(/```json|```/g, "") ||
            "{}";
        const finalJson = JSON.parse(finalText);

        entry.summary = {
            pros: finalJson.pros?.slice(0, 20) || [],
            cons: finalJson.cons?.slice(0, 20) || []
        };

        entry.locked = false;
        console.log("[merge] done");

        res.json({ ok: true, summary: entry.summary });
    } catch (err) {
        entry.locked = false;
        console.log(err);
        res.status(500).json({ error: "summarization failed" });
    }
});

// ------------------------------------------------------------------
// SSE STREAMING ENDPOINT
// ------------------------------------------------------------------
// ------------------------------------------------------------------
// SSE STREAMING ENDPOINT (FULL PIPELINE)
// ------------------------------------------------------------------
// ------------------------------------------------------------------
// SSE STREAMING ENDPOINT (Option C: slice progress + live final summary)
// ------------------------------------------------------------------    
app.get("/api/stream/:asin", async (req, res) => {
    if (!requireSecret(req, res)) return;

    const asin = req.params.asin;
    const entry = store[asin];

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    if (!entry) {
        res.write(`event: error\ndata: {"error":"not found"}\n\n`);
        return res.end();
    }

    if (entry.locked) {
        res.write(`event: error\ndata: {"error":"already running"}\n\n`);
        return res.end();
    }

    entry.locked = true;

    try {
        // ---------------------------------------------------------------
        // 1. Combine batches
        // ---------------------------------------------------------------
        const batchIndexes = Object.keys(entry.batches)
            .map(Number)
            .sort((a, b) => a - b);

        const allReviews = batchIndexes.flatMap(idx => entry.batches[idx]);

        res.write(`event: progress\ndata: ${JSON.stringify({
            step: "starting",
            totalReviews: allReviews.length
        })}\n\n`);

        const serverSliceSize = 20;
        const slices = chunkArray(allReviews, serverSliceSize);

        let aggregatedPros = [];
        let aggregatedCons = [];

        // ---------------------------------------------------------------
        // 2. Slice-by-slice summarization (progress only)
        // ---------------------------------------------------------------
        for (let i = 0; i < slices.length; i++) {
            res.write(`event: progress\ndata: ${JSON.stringify({
                step: "summarizing_slice",
                current: i + 1,
                totalSlices: slices.length
            })}\n\n`);

            const out = await summarizeSliceWithGroq(slices[i]);
            if (Array.isArray(out.pros)) aggregatedPros.push(...out.pros);
            if (Array.isArray(out.cons)) aggregatedCons.push(...out.cons);

            await new Promise(r => setTimeout(r, 200));
        }

        // ---------------------------------------------------------------
        // 3. Final merge — STREAM THE LIVE TYPING OUTPUT TOKEN-BY-TOKEN
        // ---------------------------------------------------------------
        res.write(`event: progress\ndata: ${JSON.stringify({
            step: "final_merge_streaming"
        })}\n\n`);

        const stream = await groq.chat.completions.create({
            model: "llama-3.3-70b-versatile",
            stream: true,
            temperature: 0.1,
            max_tokens: 400,
            messages: [
                { role: "system", content: "Return summary text. No JSON. Keep it compact and well formatted." },
                {
                    role: "user",
                    content: `
Write a professional combined summary from these pros & cons.
Don't output JSON yet — just natural language.

Pros:
${aggregatedPros.join("\n")}

Cons:
${aggregatedCons.join("\n")}
`
                }
            ]
        });

        let fullText = "";

        // STREAM TOKENS TO CLIENT
        for await (const chunk of stream) {
            const token = chunk.choices?.[0]?.delta?.content || "";
            if (token) {
                fullText += token;

                // send token event
                res.write(`event: token\ndata: ${JSON.stringify(token)}\n\n`);
            }
        }

        // ---------------------------------------------------------------
        // 4. Convert full summary into pros/cons JSON
        // (non-streaming, fast)
        // ---------------------------------------------------------------
        const finalStructResp = await groqSafeCall({
            model: "llama-3.3-70b-versatile",
            messages: [
                { role: "system", content: "Convert natural summary into JSON pros/cons." },
                {
                    role: "user",
                    content: `
Convert this into {"pros":[...],"cons":[...]}:
${fullText}
`
                }
            ],
            temperature: 0.1,
            max_tokens: 200
        });

        let raw = finalStructResp.choices?.[0]?.message?.content || "";

        // remove code fences
        raw = raw.replace(/```json|```/g, "").trim();

        // try to find the first JSON object inside natural text
        const jsonMatch = raw.match(/\{[\s\S]*?\}/);

        if (!jsonMatch) {
            throw new Error("Groq returned no JSON structure");
        }

        const finalJson = JSON.parse(jsonMatch[0]);

        entry.summary = {
            pros: finalJson.pros?.slice(0, 20) || [],
            cons: finalJson.cons?.slice(0, 20) || []
        };

        // ---------------------------------------------------------------
        // 5. Final JSON (client uses this for UI cards)
        // ---------------------------------------------------------------
        res.write(
            `event: summary_json\ndata: ${JSON.stringify(entry.summary)}\n\n`
        );

        entry.locked = false;
        return res.end();

    } catch (err) {
        entry.locked = false;
        console.log(err);
        res.write(`event: error\ndata: {"error":"summarization failed"}\n\n`);
        return res.end();
    }
});

// ------------------------------------------------------------------
app.listen(PORT, () =>
    console.log(`Backend running http://localhost:${PORT}`)
);
