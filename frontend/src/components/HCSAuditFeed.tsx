import React from "react";

const HCS_TOPIC_ID = "0.0.8147799";

interface HCSMessage {
  consensusTimestamp: string;
  message: Record<string, unknown>;
  sequenceNumber: number;
}

interface HCSAuditFeedProps {
  messages: HCSMessage[];
  loading: boolean;
}

function getEventBadge(eventType: string): { bg: string; text: string } {
  switch (eventType) {
    case "CR_UPDATE":
      return { bg: "bg-violet-500/20 text-violet-400", text: "CR Update" };
    case "POSITION_OPENED":
      return { bg: "bg-cr-low/20 text-cr-low", text: "Position Opened" };
    case "POSITION_CLOSED":
      return { bg: "bg-amber-500/20 text-amber-400", text: "Position Closed" };
    case "LIQUIDATION":
    case "POSITION_LIQUIDATED":
      return { bg: "bg-cr-high/20 text-cr-high", text: "Liquidation" };
    case "MINT":
      return { bg: "bg-sky-500/20 text-sky-400", text: "Mint" };
    case "BURN":
      return { bg: "bg-orange-500/20 text-orange-400", text: "Burn" };
    default:
      return { bg: "bg-slate-500/20 text-slate-400", text: eventType || "Event" };
  }
}

function formatTimestamp(ts: string): string {
  try {
    const seconds = parseFloat(ts.split(".")[0]);
    const date = new Date(seconds * 1000);
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return ts;
  }
}

function renderDetails(msg: Record<string, unknown>): React.ReactNode {
  const details: string[] = [];

  // CR Update events (both HCS and contract event formats)
  if (msg.old_cr !== undefined && msg.new_cr !== undefined) {
    details.push(`CR: ${Number(msg.old_cr) / 100}% → ${Number(msg.new_cr) / 100}%`);
  } else if (msg.oldCR !== undefined && msg.newCR !== undefined) {
    details.push(`CR: ${msg.oldCR}% → ${msg.newCR}%`);
  }

  if (msg.volatility_bps !== undefined) {
    details.push(`Volatility: ${(Number(msg.volatility_bps) / 100).toFixed(2)}%`);
  } else if (msg.volatility !== undefined) {
    details.push(`Volatility: ${Number(msg.volatility) / 100}%`);
  }

  // Position events
  if (msg.collateral !== undefined) {
    details.push(`Collateral: ${msg.collateral} HBAR`);
  } else if (msg.collateralAmount !== undefined) {
    details.push(`Collateral: ${msg.collateralAmount} HBAR`);
  }

  if (msg.synth_amount !== undefined) {
    details.push(`sGOLD: ${msg.synth_amount}`);
  } else if (msg.synthAmount !== undefined) {
    details.push(`sGOLD: ${msg.synthAmount}`);
  }

  if (msg.synth_debt !== undefined) {
    details.push(`Debt: ${msg.synth_debt} sGOLD`);
  }

  if (msg.account !== undefined) {
    const addr = String(msg.account);
    details.push(`Account: ${addr.slice(0, 6)}...${addr.slice(-4)}`);
  } else if (msg.user !== undefined) {
    const addr = String(msg.user);
    details.push(`Account: ${addr.slice(0, 6)}...${addr.slice(-4)}`);
  }

  if (msg.liquidator !== undefined) {
    const addr = String(msg.liquidator);
    details.push(`Liquidator: ${addr.slice(0, 6)}...${addr.slice(-4)}`);
  }

  if (msg.block !== undefined) {
    details.push(`Block: ${msg.block}`);
  }

  if (msg.price !== undefined) {
    details.push(`Price: $${msg.price}`);
  }

  // Generic fallback for unknown fields
  if (details.length === 0) {
    const skipKeys = new Set(["event", "eventType", "timestamp", "source"]);
    const keys = Object.keys(msg).filter((k) => !skipKeys.has(k));
    for (const key of keys.slice(0, 3)) {
      const val = msg[key];
      details.push(`${key}: ${String(val).slice(0, 30)}`);
    }
  }

  return (
    <div className="space-y-0.5">
      {details.map((d, i) => (
        <p key={i} className="text-xs text-slate-400 font-mono">
          {d}
        </p>
      ))}
    </div>
  );
}

const HCSAuditFeed: React.FC<HCSAuditFeedProps> = ({ messages, loading }) => {
  const topicId = HCS_TOPIC_ID;

  // Check if any messages come from HCS vs contract events
  const hasHCSMessages = messages.some((m) => !m.message.source);
  const hasContractEvents = messages.some((m) => m.message.source === "contract_event");

  return (
    <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <h3 className="text-sm font-semibold text-slate-300">
            Audit Feed
          </h3>
          {hasHCSMessages && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-violet-500/20 text-violet-400">
              HCS
            </span>
          )}
          {hasContractEvents && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-sky-500/20 text-sky-400">
              EVM
            </span>
          )}
        </div>
        {loading && (
          <svg
            className="animate-spin h-4 w-4 text-slate-500"
            viewBox="0 0 24 24"
            fill="none"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
            />
          </svg>
        )}
      </div>

      <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-6">
            No audit messages yet
          </p>
        ) : (
          messages.map((msg) => {
            const eventType = (msg.message.event as string) || (msg.message.eventType as string) || "UNKNOWN";
            const badge = getEventBadge(eventType);

            return (
              <div
                key={msg.sequenceNumber}
                className="bg-slate-900/50 border border-slate-700 rounded-lg p-3 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-medium ${badge.bg}`}
                  >
                    {badge.text}
                  </span>
                  <span className="text-xs text-slate-500">
                    #{msg.sequenceNumber}
                  </span>
                </div>

                {renderDetails(msg.message)}

                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-600">
                    {formatTimestamp(msg.consensusTimestamp)}
                  </span>
                  {msg.message.source === "contract_event" && msg.message.block ? (
                    <a
                      href={`https://hashscan.io/testnet/block/${msg.message.block}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-violet-400 hover:text-violet-300 transition-colors"
                    >
                      View on Hashscan
                    </a>
                  ) : !msg.message.source ? (
                    <a
                      href={`https://hashscan.io/testnet/topic/${topicId}/message/${msg.sequenceNumber}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-violet-400 hover:text-violet-300 transition-colors"
                    >
                      View on Hashscan
                    </a>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default HCSAuditFeed;
