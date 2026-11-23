const API_URL = "http://localhost:5000/api";

// Retrieve categories from Flask
export async function getCategories() {
  const response = await fetch(`${API_URL}/categories`);

  if (!response.ok) {
    throw new Error("Failed to retrieve categories");
  }

  return response.json();
}
