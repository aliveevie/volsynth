import { useState, useEffect, useCallback } from "react";

const RELAY_URL = import.meta.env.VITE_RELAY_URL || "https://volsynth-relay.vercel.app";

interface HCSMessage {
  consensusTimestamp: string;
  message: Record<string, unknown>;
  sequenceNumber: number;
}

interface UseHCSFeedReturn {
  messages: HCSMessage[];
  loading: boolean;
}

export function useHCSFeed(): UseHCSFeedReturn {
  const [messages, setMessages] = useState<HCSMessage[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  const fetchMessages = useCallback(async () => {
    try {
      setLoading(true);

      const response = await fetch(`${RELAY_URL}/api/feed`);
      if (!response.ok) {
        throw new Error(`Relay responded with ${response.status}`);
      }

      const data = await response.json();

      // Merge HCS messages and contract events, deduplicate by sequence
      const all: HCSMessage[] = [
        ...(data.hcs || []),
        ...(data.events || []),
      ];

      // Deduplicate: prefer HCS messages over contract events for same block
      const seen = new Set<number>();
      const deduped: HCSMessage[] = [];
      for (const msg of all) {
        if (!seen.has(msg.sequenceNumber)) {
          seen.add(msg.sequenceNumber);
          deduped.push(msg);
        }
      }

      // Sort newest first
      deduped.sort(
        (a, b) => Number(b.consensusTimestamp) - Number(a.consensusTimestamp)
      );

      setMessages(deduped.slice(0, 25));
    } catch (error) {
      console.error("Failed to fetch audit feed:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMessages();
    const interval = setInterval(fetchMessages, 15000);
    return () => clearInterval(interval);
  }, [fetchMessages]);

  return { messages, loading };
}
