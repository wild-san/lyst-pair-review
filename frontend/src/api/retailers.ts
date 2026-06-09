import { Retailer, RetailerApiResponse } from "../types";

const API_BASE = "http://localhost:8000/api";

export async function searchRetailers(
  query: string,
  signal?: AbortSignal,
): Promise<Retailer[]> {
  const response = await fetch(`${API_BASE}/retailers/search/?q=${query}`, {
    signal,
  });

  if (!response.ok) {
    throw new Error(`Search failed: ${response.status}`);
  }

  const data: RetailerApiResponse[] = await response.json();
  return data.map(({ id, name, type }) => ({ id, name, retailerType: type }));
}
