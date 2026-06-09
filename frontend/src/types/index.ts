export interface RetailerApiResponse {
  id: number;
  name: string;
  type: "monobrand" | "multibrand";
}

export interface Retailer {
  id: number;
  name: string;
  retailerType: "monobrand" | "multibrand";
}

export type RetailersApiResponse = Retailer[];
