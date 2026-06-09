import { useRetailerSearch } from "../../hooks/useRetailerSearch";
import "./AutoComplete.css";

export function AutoComplete() {
  const { query, results, error, handleQueryChange } = useRetailerSearch();

  return (
    <form className="autocomplete" onSubmit={(event) => event.preventDefault()}>
      <input
        type="text"
        className="autocomplete-input"
        placeholder="Search for a retailer..."
        value={query}
        onChange={(event) => handleQueryChange(event.target.value)}
      />
      {error && (
        <p className="autocomplete-error" role="alert">
          {error}
        </p>
      )}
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
