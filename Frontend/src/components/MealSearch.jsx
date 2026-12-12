import { useState } from "react";
import { searchMeals } from "../services/foodService";

export default function MealSearch({ query, onSelect }) {
  const [meals, setMeals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const handleSearch = async () => {
    if (!query.trim() || loading) return;

    setLoading(true);
    setMeals([]);
    setSearched(false);

    try {
      const results = await searchMeals(query.trim());
      setMeals(results || []);
    } catch {
      setMeals([]);
    } finally {
      setLoading(false);
      setSearched(true);
    }
  };

  return (
    <div className="mealSearch">
      <button
        type="button"
        className="mealSearchButton"
        onClick={handleSearch}
        disabled={loading || !query.trim()}
      >
        {loading ? "Searching..." : "Search meals"}
      </button>

      {searched && meals.length === 0 && <p>No matching meals found.</p>}

      <div className="mealSearchResults">
        {meals.map((meal) => (
          <button
            type="button"
            className="mealSearchItem"
            key={meal.mealDbId}
            onClick={() => {
              onSelect(meal);
              setMeals([]);
              setSearched(false);
            }}
          >
            <span>{meal.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
