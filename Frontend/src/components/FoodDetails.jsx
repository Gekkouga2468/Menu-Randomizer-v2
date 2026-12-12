import { useEffect, useState } from "react";

import {
  searchMeals,
  getMealDetails,
  getFoodNutrition,
} from "../services/foodService";

export default function FoodDetails({ dishName, mealDbId, imageUrl }) {
  const [meal, setMeal] = useState(null);
  const [nutrition, setNutrition] = useState(null);

  useEffect(() => {
    let cancelled = false;

    setMeal(null);
    setNutrition(null);

    if (!dishName) return;

    // Retrieve TheMealDB information
    async function loadMeal() {
      try {
        let id = mealDbId;

        // Search by name if no meal ID was saved
        if (!id) {
          const meals = await searchMeals(dishName);
          id = meals?.[0]?.mealDbId;
        }

        if (!id) return;

        const details = await getMealDetails(id);

        if (!cancelled) {
          setMeal(details);
        }
      } catch {
        // Hide unavailable meal information
      }
    }

    // Retrieve Spoonacular nutrition
    async function loadNutrition() {
      try {
        const data = await getFoodNutrition(dishName);

        if (!cancelled) {
          setNutrition(data?.nutrition || null);
        }
      } catch {
        // Hide unavailable nutrition information
      }
    }

    loadMeal();
    loadNutrition();

    return () => {
      cancelled = true;
    };
  }, [dishName, mealDbId]);

  const image = meal?.imageUrl || imageUrl;

  if (!image && !meal?.ingredients?.length && !nutrition) {
    return null;
  }

  return (
    <div className="foodDetails">
      {image && <img className="foodDetailsImage" src={image} alt={dishName} />}

      {nutrition && (
        <div className="foodNutrition">
          <h3>Nutrition</h3>

          <div className="nutritionGrid">
            <div>
              <strong>Calories</strong>
              <span>{nutrition.calories} kcal</span>
            </div>

            <div>
              <strong>Protein</strong>
              <span>{nutrition.protein} g</span>
            </div>

            <div>
              <strong>Carbs</strong>
              <span>{nutrition.carbs} g</span>
            </div>

            <div>
              <strong>Fat</strong>
              <span>{nutrition.fat} g</span>
            </div>
          </div>
        </div>
      )}

      {meal?.ingredients?.length > 0 && (
        <div className="foodIngredients">
          <h3>Ingredients</h3>

          <ul>
            {meal.ingredients.map((ingredient, index) => (
              <li key={index}>
                {ingredient.measurement} {ingredient.name}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
