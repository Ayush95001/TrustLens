export const ProductInfo = (product) => {

    return <div className="mt-4 flex items-center gap-3">
        <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center overflow-hidden">
            {product.image ? <img src={product.image} alt="product" className="w-full h-full object-cover" /> : <div className="text-xs text-white/40">No image</div>}
        </div>
        <div className="flex-1">
            <div className="text-sm font-medium">{product.title}</div>
            <div className="text-xs text-white/50 mt-1">{product.reviewsCount ? `${product.rating} • ${product.reviewsCount} reviews` : "—"}</div>
        </div>
    </div>
}