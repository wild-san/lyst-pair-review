import { useState } from "react";
import { searchRetailers } from "../../api/retailers";
import { Retailer } from "../../types";
import "./AutoComplete.css";

export function AutoComplete() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Retailer[]>([]);

  async function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const value = event.target.value;
    setQuery(value);

    const data = await searchRetailers(value);
    setResults(data);
  }

  return (
    <form className="autocomplete">
      <input
        type="text"
        className="autocomplete-input"
        placeholder="Search for a retailer..."
        value={query}
        onChange={handleChange}
      />
      <ul className="suggestions">
        {results.map((retailer) => (
          <li key={retailer.id} className="suggestion">
            <span className="suggestion-name">{retailer.name}</span>
            <span className="suggestion-badge">{retailer.retailerType}</span>
          </li>
        ))}
      </ul>
    </form>
  );
}
