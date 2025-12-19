export const Button = (view, onClick,setView) => {

    return <div className="mt-4 flex items-center justify-between">
        <div className="flex gap-2 bg-white/5 p-1 rounded-xl">
            <button className={`px-3 py-1 rounded-md text-sm ${view === "summary" ? "bg-white/10" : "text-white/60"}`} onClick={() => setView("summary")}>Summary</button>
            <button className={`px-3 py-1 rounded-md text-sm ${view === "raw" ? "bg-white/10" : "text-white/60"}`} onClick={() => setView("raw")}>Raw</button>
            <button className={`px-3 py-1 rounded-md text-sm ${view === "stats" ? "bg-white/10" : "text-white/60"}`} onClick={() => setView("stats")}>Stats</button>
        </div>
        <div className="text-xs text-white/50">{loading ? "Scraping…" : "Ready"}</div>
    </div>
}