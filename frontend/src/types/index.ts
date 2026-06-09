export interface Retailer {
  id: number;
  name: string;
  retailerType: "monobrand" | "multibrand";
}

export type RetailersApiResponse = Retailer[];
