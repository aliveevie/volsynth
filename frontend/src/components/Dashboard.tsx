import React from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface DashboardProps {
  goldPrice: number | null;
  hbarPrice: number | null;
  volatility: number;
  collateralRatio: number;
}

const placeholderChartData = [
  { time: "00:00", price: 2650 },
  { time: "04:00", price: 2658 },
  { time: "08:00", price: 2645 },
  { time: "12:00", price: 2672 },
  { time: "16:00", price: 2663 },
  { time: "20:00", price: 2680 },
  { time: "24:00", price: 2675 },
];

// collateralRatio is in basis points: 13000 = 130%
function getCRColor(cr: number): string {
  if (cr <= 13000) return "text-cr-low";
  if (cr <= 15000) return "text-cr-med";
  return "text-cr-high";
}

function getCRBgColor(cr: number): string {
  if (cr <= 13000) return "bg-cr-low/10 border-cr-low/30";
  if (cr <= 15000) return "bg-cr-med/10 border-cr-med/30";
  return "bg-cr-high/10 border-cr-high/30";
}

function getCRLabel(cr: number): string {
  if (cr <= 13000) return "Low Volatility";
  if (cr <= 15000) return "Medium Volatility";
  return "High Volatility";
}

const Dashboard: React.FC<DashboardProps> = ({
  goldPrice,
  hbarPrice,
  volatility,
  collateralRatio,
}) => {
  const formatUSD = (value: number | null) => {
    if (value === null) return "--";
    return `$${value.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Gold Price Card */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4">
          <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">
            Gold Price (XAU)
          </p>
          <p className="text-2xl font-bold text-amber-400">
            {formatUSD(goldPrice)}
          </p>
          <p className="text-xs text-slate-500 mt-1">via Pyth Network</p>
        </div>

        {/* HBAR Price Card */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4">
          <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">
            HBAR Price
          </p>
          <p className="text-2xl font-bold text-sky-400">
            {formatUSD(hbarPrice)}
          </p>
          <p className="text-xs text-slate-500 mt-1">via Pyth Network</p>
        </div>

        {/* Volatility Card */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4">
          <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">
            Current Volatility
          </p>
          <p className="text-2xl font-bold text-violet-400">
            {volatility > 0 ? `${(volatility / 100).toFixed(2)}%` : "--"}
          </p>
          <p className="text-xs text-slate-500 mt-1">30-observation window</p>
        </div>

        {/* CR Tier Card */}
        <div
          className={`border rounded-xl p-4 ${getCRBgColor(collateralRatio)}`}
        >
          <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">
            CR Tier
          </p>
          <p className={`text-2xl font-bold ${getCRColor(collateralRatio)}`}>
            {collateralRatio / 100}%
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {getCRLabel(collateralRatio)}
          </p>
        </div>
      </div>

      {/* Price History Chart */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-300">
            Gold Price History
          </h3>
          <span className="text-xs text-slate-500">
            Populates as oracle updates come in
          </span>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={placeholderChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis
                dataKey="time"
                stroke="#64748b"
                tick={{ fontSize: 12 }}
              />
              <YAxis
                stroke="#64748b"
                tick={{ fontSize: 12 }}
                domain={["auto", "auto"]}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#1e293b",
                  border: "1px solid #475569",
                  borderRadius: "8px",
                  color: "#e2e8f0",
                }}
              />
              <Line
                type="monotone"
                dataKey="price"
                stroke="#a78bfa"
                strokeWidth={2}
                dot={{ fill: "#a78bfa", r: 3 }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
