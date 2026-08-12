export default function ProductsPage() {
  const mockProducts = [
    { id: 1, name: "Sweater", price: "₹1,499", image: "Image" },
    { id: 2, name: "Jacket", price: "₹2,499", image: "Image" },
  ];

  return (
    <div className="py-6 sm:py-10 max-w-5xl mx-auto px-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4 mb-6 sm:mb-8">
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-gray-900 tracking-tight">
          Products
        </h1>
        <button disabled className="px-3 sm:px-4 py-2 border border-gray-300 rounded-lg text-xs sm:text-sm font-medium text-gray-600 bg-gray-50 cursor-not-allowed whitespace-nowrap">
          [ Filter ]
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {mockProducts.map((product) => (
          <div key={product.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm p-3 sm:p-4">
            <div className="h-36 sm:h-48 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400 font-medium text-sm mb-3 sm:mb-4">
              [{product.image}]
            </div>
            <h2 className="font-semibold text-gray-800 text-base sm:text-lg">{product.name}</h2>
            <p className="text-purple-600 font-bold mt-1 text-sm sm:text-base">{product.price}</p>
          </div>
        ))}
      </div>
    </div>
  );
}