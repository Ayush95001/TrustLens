// (function () {
//     console.log("🔥 Content Script Loaded (MAIN world)!");

//     function saveToExtensionStorage(data) {
//         window.postMessage(
//             { type: "__REVIEW_SCRAPER_CACHE__", payload: data },
//             "*"
//         );
//     }

//     function extractProductInfo() {
//         let title = null;
//         let image = null;
//         let rating = null;
//         let ratingsCount = null;

//         // ---- Product Title ----
//         const titleEl =
//             document.querySelector("#productTitle") ||
//             document.querySelector("#title") ||
//             document.querySelector("span#title") ||
//             null;

//         if (titleEl) {
//             title = titleEl.textContent.trim();
//         }

//         // ---- Product Image ----
//         const imgEl =
//             document.querySelector("#imgTagWrapperId img") ||
//             document.querySelector("#landingImage") ||
//             document.querySelector("img[data-old-hires]") ||
//             null;

//         if (imgEl) {
//             image =
//                 imgEl.src ||
//                 imgEl.getAttribute("data-old-hires") ||
//                 imgEl.getAttribute("data-a-hires") ||
//                 null;
//         }

//         // ---- Product Rating ----
//         const ratingEl =
//             document.querySelector("span[data-hook='rating-out-of-text']") || 
//             document.querySelector("i.a-icon-star span.a-icon-alt");

//         if (ratingEl) {
//             // Example: "4.3 out of 5 stars"
//             const match = ratingEl.textContent.match(/([\d.]+)\s*out of\s*5/);
//             if (match) rating = parseFloat(match[1]);
//         }

//         // ---- Ratings Count ----
//         const countEl =
//             document.querySelector("#acrCustomerReviewText") ||
//             document.querySelector("span[data-hook='total-review-count']") ||
//             document.querySelector("span#acrCustomerReviewText") ||
//             null;

//         if (countEl) {
//             // Example: "14,392 ratings"
//             const numMatch = countEl.textContent.replace(/[, ]+/g, "").match(/\d+/);
//             if (numMatch) ratingsCount = parseInt(numMatch[0], 10);
//         }

//         return { title, image, rating, ratingsCount };
//     }

//     window.getAmazonReviews = async function () {
//         const asinMatch = window.location.href.match(/\/([A-Z0-9]{10})(?:[/?]|$)/);
//         if (!asinMatch) return { allReviews: [], ASIN: null };

//         const ASIN = asinMatch[1];
//         const domain = window.location.host;

//         const { title, image, rating, ratingsCount } = extractProductInfo();

//         const reviewRegex = /<span[^>]+data-hook="review-body"[^>]*>([\s\S]*?)<\/span>/g;

//         let allReviews = [];
//         let page = 1;
//         let emptyPages = 0;

//         const sleep = (ms) => new Promise(res => setTimeout(res, ms));

//         while (true) {
//             await sleep(120 + Math.random() * 150);

//             const url = `https://${domain}/product-reviews/${ASIN}/?pageNumber=${page}&reviewerType=all_reviews`;
//             const resp = await fetch(url, { credentials: "include" });
//             const html = await resp.text();

//             if (html.includes("automated access") || html.includes("captcha")) break;

//             const reviews = [...html.matchAll(reviewRegex)].map(m =>
//                 m[1].replace(/<[^>]+>/g, "").trim()
//             );

//             if (reviews.length === 0) {
//                 emptyPages++;
//                 if (emptyPages >= 2) break;
//             } else emptyPages = 0;

//             allReviews.push(...reviews);
//             page++;

//             if (page > 9) break;
//         }

//         console.log("🟩 Scrape complete! Reviews:", allReviews.length);

//         // ---- Save to extension ----
//         saveToExtensionStorage({
//             cachedReviews: allReviews,
//             cachedASIN: ASIN,
//             cachedProductName: title,
//             cachedProductImage: image,
//             cachedProductRating: rating,
//             cachedProductRatingsCount: ratingsCount
//         });

//         return {
//             allReviews,
//             ASIN,
//             title,
//             image,
//             rating,
//             ratingsCount
//         };
//     };

//     if (window.location.href.includes("/dp/")) {
//         window.getAmazonReviews();
//     }
// })();


// ------------------UpdatedContent.js

(function () {
    "use strict";

    console.log("🔥 Content Script Loaded (STEALTH MODE)");

    // ---------------- SCRAPE STATUS ENUM ----------------
    const SCRAPE_STATUS = {
        DONE: "done",
        LOGIN_REQUIRED: "login_required",
        BLOCKED: "blocked",
        ANOTHER_PAGE: "another_page"
    };

    function detectLoginRequired(html) {
        const hasLoginForm =
            html.includes('id="ap_email"') &&
            html.includes('id="ap_password"');

        const hasReviewMarkers =
            html.includes('data-hook="review-body"') ||
            html.includes('data-hook="review"') ||
            html.includes('cr-widget-FocalReviews');

        // 🔐 Hard login page
        if (hasLoginForm) return true;

        // 🔐 Soft auth wall (logged out, reviews hidden)
        if (!hasReviewMarkers) return true;

        return false;
    }


    function saveToExtensionStorage(data) {
        // slight delay to avoid sync fingerprinting
        setTimeout(() => {
            window.postMessage(
                { type: "__REVIEW_SCRAPER_CACHE__", payload: data },
                "*"
            );
        }, 300 + Math.random() * 400);
    }

    function extractProductInfo() {
        let title = null;
        let image = null;
        let rating = null;
        let ratingsCount = null;

        const titleEl =
            document.querySelector("#productTitle") ||
            document.querySelector("#title") ||
            document.querySelector("span#title");

        if (titleEl) title = titleEl.textContent.trim();

        const imgEl =
            document.querySelector("#imgTagWrapperId img") ||
            document.querySelector("#landingImage") ||
            document.querySelector("img[data-old-hires]");

        if (imgEl) {
            image =
                imgEl.src ||
                imgEl.getAttribute("data-old-hires") ||
                imgEl.getAttribute("data-a-hires");
        }

        const ratingEl =
            document.querySelector("span[data-hook='rating-out-of-text']") ||
            document.querySelector("i.a-icon-star span.a-icon-alt");

        if (ratingEl) {
            const match = ratingEl.textContent.match(/([\d.]+)\s*out of\s*5/);
            if (match) rating = parseFloat(match[1]);
        }

        const countEl =
            document.querySelector("#acrCustomerReviewText") ||
            document.querySelector("span[data-hook='total-review-count']");

        if (countEl) {
            const numMatch = countEl.textContent.replace(/[, ]+/g, "").match(/\d+/);
            if (numMatch) ratingsCount = parseInt(numMatch[0], 10);
        }

        return { title, image, rating, ratingsCount };
    }

    window.getAmazonReviews = async function () {
        const asinMatch = window.location.href.match(/\/([A-Z0-9]{10})(?:[/?]|$)/);
        if (!asinMatch) return;

        saveToExtensionStorage({
            scrapeStatus: "scraping",
            cachedProductUrl: window.location.href
        });

        const ASIN = asinMatch[1];
        const domain = window.location.host;

        const { title, image, rating, ratingsCount } = extractProductInfo();

        const reviewRegex = /<span[^>]+data-hook="review-body"[^>]*>([\s\S]*?)<\/span>/g;

        let allReviews = [];
        let page = 1;
        let emptyPages = 0;

        let loginRequired = false;
        let blocked = false;

        const sleep = (ms) => new Promise(res => setTimeout(res, ms));

        while (true) {
            // human-like pacing
            await sleep(140 + Math.random() * 220);

            const url = `https://${domain}/product-reviews/${ASIN}/?pageNumber=${page}&reviewerType=all_reviews`;

            let html = "";
            try {
                const resp = await fetch(url, { credentials: "include" });
                html = await resp.text();
            } catch {
                break;
            }

            // 🔍 soft detection (NO early returns)


            if (detectLoginRequired(html) === true) {
                loginRequired = true;
            }

            if (
                html.includes("automated access") ||
                html.includes("captcha")
            ) {
                blocked = true;
            }

            const reviews = [...html.matchAll(reviewRegex)].map(m =>
                m[1].replace(/<[^>]+>/g, "").trim()
            );

            if (reviews.length === 0) {
                emptyPages++;
                if (emptyPages >= 2) break;
            } else {
                emptyPages = 0;
            }

            allReviews.push(...reviews);
            page++;

            if (page > 2) break;
        }

        console.log("🟩 Scrape complete:", allReviews.length, "reviews");

        // decide final status AFTER scraping
        let finalStatus = SCRAPE_STATUS.DONE;
        if (blocked) finalStatus = SCRAPE_STATUS.BLOCKED;
        else if (loginRequired) finalStatus = SCRAPE_STATUS.LOGIN_REQUIRED;
       

        console.log(finalStatus);

        saveToExtensionStorage({
            cachedReviews: allReviews,
            cachedASIN: ASIN,
            cachedProductName: title,
            cachedProductImage: image,
            cachedProductRating: rating,
            cachedProductRatingsCount: ratingsCount,
            cachedProductUrl: window.location.href,
            scrapeStatus: finalStatus
        });

        return {
            allReviews,
            ASIN,
            title,
            image,
            rating,
            ratingsCount
        };
    };

    // auto-run (same as old behavior)
    if (window.location.href.includes("/dp/")) {
        window.getAmazonReviews();
    }
})();
