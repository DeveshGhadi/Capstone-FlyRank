import { getCatalogSyncHealth } from "../../lib/products/syncHealth.js";

export const dynamic = "force-dynamic";

async function fetchHealthStatus() {
  const healthUrl =
    process.env.NEXT_PUBLIC_HEALTH_API_URL ||
    "https://jsonplaceholder.typicode.com/posts/1";

  let remoteStatus = "Healthy";
  try {
    const res = await fetch(healthUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      remoteStatus = "Degraded";
    }
  } catch {
    remoteStatus = "Degraded";
  }

  const syncHealth = await getCatalogSyncHealth();

  return {
    status: remoteStatus,
    service: "AuraFit",
    environment: process.env.NODE_ENV || "Production",
    timestamp: new Date().toISOString(),
    ...syncHealth,
  };
}

export default async function HealthPage() {
  const healthInfo = await fetchHealthStatus();

  return (
    <div className="py-8 sm:py-12 max-w-xl mx-auto px-4">
      <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 mb-4 sm:mb-6">AuraFit Health</h1>

      <div className="bg-white p-4 sm:p-6 rounded-xl border border-gray-200 shadow-sm space-y-2 sm:space-y-3 font-mono text-xs sm:text-sm text-gray-700">
        <div className="flex items-center gap-2 pb-2 sm:pb-3 border-b border-gray-100">
          <span
            className={`w-2 sm:w-3 h-2 sm:h-3 rounded-full animate-pulse ${
              healthInfo.status === "Healthy" ? "bg-green-500" : "bg-amber-500"
            }`}
          ></span>
          <span className="font-semibold text-gray-900 break-words">Status: {healthInfo.status}</span>
        </div>
        <p><span className="text-gray-600">Service:</span> {healthInfo.service}</p>
        <p><span className="text-gray-600">Environment:</span> {healthInfo.environment}</p>
        <p className="break-all"><span className="text-gray-600">Timestamp:</span> {healthInfo.timestamp}</p>
        <div className="pt-2 sm:pt-3 border-t border-gray-100 space-y-2 sm:space-y-3">
          <p><span className="text-gray-600">Product Source:</span> {healthInfo.productSource}</p>
          <p className="break-words"><span className="text-gray-600">Catalog Counts:</span> {healthInfo.countsBySource}</p>
          <p className="break-all"><span className="text-gray-600">Last Sync:</span> {healthInfo.lastSyncedAt}</p>
          <p><span className="text-gray-600">Stale Products:</span> {healthInfo.staleProducts}</p>
        </div>
      </div>
    </div>
  );
}
