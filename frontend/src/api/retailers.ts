import { RetailersApiResponse } from "../types";

const API_BASE = "http://localhost:8000/api";

export async function searchRetailers(query: string): Promise<RetailersApiResponse> {
  const response = await fetch(`${API_BASE}/retailers/search/?q=${query}`);
  const data = await response.json();
  return data;
}
