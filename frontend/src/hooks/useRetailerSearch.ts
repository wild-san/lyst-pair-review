import { useCallback, useEffect, useRef, useState } from "react";
import { searchRetailers } from "../api/retailers";
import { Retailer } from "../types";

const DEBOUNCE_MS = 200;

export function useRetailerSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Retailer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const trimmed = query.trim();

    if (!trimmed) {
      abortRef.current?.abort();
      setResults([]);
      setError(null);
      return;
    }

    const timeoutId = window.setTimeout(() => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      searchRetailers(trimmed, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) {
            setResults(data);
            setError(null);
          }
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === "AbortError") {
            return;
          }
          if (!controller.signal.aborted) {
            setResults([]);
            setError("Search failed. Please try again.");
          }
        });
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [query]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleQueryChange = useCallback((value: string) => {
    setQuery(value);
  }, []);

  return { query, results, error, handleQueryChange };
}
