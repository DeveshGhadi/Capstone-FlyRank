async function fetchHealthStatus() {
  // Fetching live placeholder data to demonstrate server-side data fetching
  const res = await fetch('https://jsonplaceholder.typicode.com/posts/1', { cache: 'no-store' });
  const data = await res.json();

  return {
    status: "Healthy",
    service: "AuraFit",
    environment: process.env.NODE_ENV || "Production",
    timestamp: new Date().toISOString(),
    remoteCheckId: data.id
  };
}

export default async function HealthPage() {
  const healthInfo = await fetchHealthStatus();

  return (
    <div className="py-8 sm:py-12 max-w-xl mx-auto px-4">
      <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 mb-4 sm:mb-6">AuraFit Health</h1>

      <div className="bg-white p-4 sm:p-6 rounded-xl border border-gray-200 shadow-sm space-y-2 sm:space-y-3 font-mono text-xs sm:text-sm text-gray-700">
        <div className="flex items-center gap-2 pb-2 sm:pb-3 border-b border-gray-100">
          <span className="w-2 sm:w-3 h-2 sm:h-3 bg-green-500 rounded-full animate-pulse"></span>
          <span className="font-semibold text-gray-900 break-words">Status: {healthInfo.status}</span>
        </div>
        <p><span className="text-gray-400">Service:</span> {healthInfo.service}</p>
        <p><span className="text-gray-400">Environment:</span> {healthInfo.environment}</p>
        <p className="break-all"><span className="text-gray-400">Timestamp:</span> {healthInfo.timestamp}</p>
      </div>
    </div>
  );
}