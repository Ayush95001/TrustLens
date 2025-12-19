import { AnimatePresenceComponent } from "./components/AnimatePresenceComponent"
import { Animations } from "./components/Animations"
import { Button } from "./components/Button"
import { Header } from "./components/Header"
import { ProductInfo } from "./components/ProductInfo"

export const Assistant = () => {

    return <div className="w-[360px] min-h-[520px] p-5 font-sans relative overflow-hidden text-white bg-gradient-to-br from-[#0A0A0C] via-[#0C0F14] to-[#0A0A0C] rounded-3xl border border-white/5 shadow-[0_0_40px_rgba(0,0,0,0.45)] backdrop-blur-xl">

        <Animations />

        <div className="relative rounded-3xl p-4 bg-[#0D0F11]/90 backdrop-blur-xl border border-white/10 shadow-[0_12px_32px_rgba(0,0,0,0.55)] hover:shadow-[0_0_70px_rgba(0,0,0,0.85)] transition-all duration-500">
                       
            <Header />

            <ProductInfo />  

            <Button />    

            <AnimatePresenceComponent />  

        </div>

    </div>
}