import { useEffect, useState } from 'react';
import { Camera } from 'lucide-react';
import api from '../services/api';

interface HealthResponse {
  status: string;
  message: string;
  timestamp: string;
}

export default function HomePage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<HealthResponse>('/health')
      .then((res) => setHealth(res.data))
      .catch(() => setError('Backend is not reachable. Start the backend server.'));
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-50 to-brand-100 flex items-center justify-center p-6">
      <div className="bg-white rounded-2xl shadow-xl p-10 max-w-lg w-full text-center">
        {/* Logo */}
        <div className="flex justify-center mb-6">
          <div className="bg-brand-500 text-white p-4 rounded-full">
            <Camera size={40} />
          </div>
        </div>

        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Deva Photography Studio
        </h1>
        <p className="text-gray-500 mb-8">Photography Studio Management System</p>

        {/* API health badge */}
        <div className="bg-gray-50 rounded-xl p-4 text-sm">
          <p className="font-semibold text-gray-700 mb-2">API Health Check</p>
          {health ? (
            <span className="inline-flex items-center gap-2 text-green-700 bg-green-100 px-3 py-1 rounded-full font-medium">
              <span className="w-2 h-2 bg-green-500 rounded-full inline-block" />
              {health.message}
            </span>
          ) : error ? (
            <span className="inline-flex items-center gap-2 text-red-700 bg-red-100 px-3 py-1 rounded-full font-medium">
              <span className="w-2 h-2 bg-red-500 rounded-full inline-block" />
              {error}
            </span>
          ) : (
            <span className="text-gray-400">Connecting…</span>
          )}
        </div>

        <p className="mt-8 text-xs text-gray-400">
          Foundation milestone — authentication and features coming next.
        </p>
      </div>
    </div>
  );
}
