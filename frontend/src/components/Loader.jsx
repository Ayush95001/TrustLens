import { AnimatePresence, motion } from "framer-motion"

export const Loader = () => {

    return <AnimatePresence>

        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/50 backdrop-blur-md flex flex-col items-center justify-center rounded-3xl z-50"
        >
            <div className="w-12 h-12 border-4 border-white/20 border-t-white/80 rounded-full animate-spin"></div>
            <p className="mt-3 text-sm text-white/70">Analyzing…</p>
        </motion.div>

    </AnimatePresence>
}