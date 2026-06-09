import { Retailer, RetailerApiResponse } from "../types";

const API_BASE = "http://localhost:8000/api";

export async function searchRetailers(query: string): Promise<Retailer[]> {
  const response = await fetch(`${API_BASE}/retailers/search/?q=${query}`);
  const data: RetailerApiResponse[] = await response.json();
  return data.map(({ id, name, type }) => ({ id, name, retailerType: type }));
}
