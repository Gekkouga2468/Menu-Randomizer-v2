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
