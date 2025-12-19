import { motion, AnimatePresence } from 'framer-motion';



export const AnimatePresenceComponent = ({ props }) => {

    return <div className="mt-3">
        <AnimatePresence>
            {props.view === "summary" && (
                <motion.div variants={props.container} initial="hidden" animate="visible" className="space-y-3">
                    <motion.div variants={props.item} className="p-3 rounded-2xl bg-[#0F1114]/80 border border-white/5 shadow-[0_4px_14px_rgba(0,0,0,0.35)]">
                        <div className="text-xs text-white/50 mb-2">Pros</div>
                        <ul className="text-sm space-y-1">{props.pros.length ? props.pros.map((p, i) => <li key={i}>• {p}</li>) : <li className="text-white/40">No pros yet — run analysis</li>}</ul>
                    </motion.div>

                    <motion.div variants={item} className="p-3 rounded-2xl bg-[#0F1114]/80 border border-white/5 shadow-[0_4px_14px_rgba(0,0,0,0.35)]">
                        <div className="text-xs text-white/50 mb-2">Cons</div>
                        <ul className="text-sm space-y-1">{props.cons.length ? props.cons.map((c, i) => <li key={i}>• {c}</li>) : <li className="text-white/40">No cons yet — run analysis</li>}</ul>
                    </motion.div>
                </motion.div>
            )}

            {props.view === "raw" && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="p-3 rounded-2xl bg-[#0F1114]/80 border border-white/5 shadow-[0_4px_14px_rgba(0,0,0,0.35)] max-h-[240px] overflow-auto text-sm">
                    {props.rawReviews.length ? props.rawReviews.map((r, i) => <div key={i} className="mb-3 text-white/80">{r}</div>) : <div className="text-white/40">No reviews collected yet.</div>}
                </motion.div>
            )}

            {props.view === "stats" && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="p-3 rounded-2xl bg-[#0F1114]/80 border border-white/5 shadow-[0_4px_14px_rgba(0,0,0,0.35)]">
                    <div className="text-sm">Estimated sentiment</div>
                    <div className="mt-3 flex items-center gap-3">
                        <div className="w-full bg-white/6 h-2 rounded-full overflow-hidden">
                            <div className="h-2 bg-emerald-400 rounded-full" style={{ width: `${(pros.length / (pros.length + cons.length + 1)) * 100}%` }} />
                        </div>
                        <div className="text-xs text-white/50">{props.pros.length}/{props.pros.length + props.cons.length || 1} positive</div>
                    </div>
                    <div className="mt-4 text-xs text-white/50">Tips</div>
                    <ul className="mt-2 text-sm text-white/60">
                        <li>• Try "Analyze Now" to refresh with newest reviews</li>
                        <li>• Click Raw to see source reviews</li>
                    </ul>
                </motion.div>
            )}
        </AnimatePresence>
    </div>
}