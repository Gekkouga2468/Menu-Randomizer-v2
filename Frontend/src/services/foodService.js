import { apiRequest } from "./api";

// Search for dishes using TheMealDB
export function searchMeals(query) {
  return apiRequest(`/meals/search?q=${encodeURIComponent(query)}`);
}

// Retrieve meal images and ingredients
export function getMealDetails(mealId) {
  return apiRequest(`/meals/${encodeURIComponent(mealId)}`);
}

// Retrieve nutrition using a food name
export function getFoodNutrition(foodName) {
  return apiRequest(`/nutrition/search?q=${encodeURIComponent(foodName)}`);
}

// Generate AI dish recommendations using OpenRouter
export function getAISuggestions(categories) {
  return apiRequest("/ai/suggestions", {
    method: "POST",
    requiresAuth: true,
    body: {
      categories: categories.map((category) => ({
        id: String(category.id),
        title: category.title,
        dishes: category.dishes.map((dish) => ({
          name: dish.name,
        })),
      })),
    },
  });
}
