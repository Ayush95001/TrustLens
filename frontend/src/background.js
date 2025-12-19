// chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
//   if (info.status === "complete" && tab.url.includes("amazon.")) {

//     chrome.scripting.executeScript({
//       target: { tabId },
//       files: ["assets/content.js"],
//       world: "MAIN"     // IMPORTANT
//     });

//   }
// });

// console.log("Background Script Ran");


// chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
//     console.log("background received:", msg);
//     sendResponse({ ok: true });
//     return true;
// });
