window.addEventListener("message", async (event) => {
    if (event.data?.type === "__REVIEW_SCRAPER_CACHE__") {
        chrome.storage.local.set(event.data.payload);
    }
});


