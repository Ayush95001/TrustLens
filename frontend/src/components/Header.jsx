export const Header = (onClick) => {

    return <div className="flex items-start justify-between">
        <div>
            <h1 className="text-lg font-semibold">Review Assistant</h1>
            <p className="text-xs text-white/60">Summarize customer pros & cons</p>
        </div>
        <div>
            <button onClick={onClick} className="px-3 py-1 rounded-lg bg-gradient-to-r from-[#3B82F6] to-[#6366F1] text-sm font-medium shadow hover:shadow-lg transition-all duration-300">Analyze</button>
        </div>
    </div>
}