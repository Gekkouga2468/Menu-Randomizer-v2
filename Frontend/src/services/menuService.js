import { apiRequest } from "./api";

// Retrieve all menus belonging to the signed-in user
export function getUserMenus() {
  return apiRequest("/menus", {
    requiresAuth: true,
  });
}

// Retrieve a specific menu
export function getMenu(menuId) {
  return apiRequest(`/menus/${menuId}`, {
    requiresAuth: true,
  });
}

// Create a new menu
export function createMenu(title) {
  return apiRequest("/menus", {
    method: "POST",
    requiresAuth: true,
    body: { title },
  });
}

// Rename an existing menu
export function renameMenu(menuId, title) {
  return apiRequest(`/menus/${menuId}`, {
    method: "PUT",
    requiresAuth: true,
    body: { title },
  });
}

// Delete an existing menu
export function deleteMenu(menuId) {
  return apiRequest(`/menus/${menuId}`, {
    method: "DELETE",
    requiresAuth: true,
  });
}

// ==================================================
// Category management
// ==================================================

// Retrieve categories from a cloud menu
export function getMenuCategories(menuId) {
  return apiRequest(`/menus/${menuId}/categories`, {
    requiresAuth: true,
  });
}

// Create a category
export function createMenuCategory(menuId, title) {
  return apiRequest(`/menus/${menuId}/categories`, {
    method: "POST",
    requiresAuth: true,
    body: { title },
  });
}

// Rename a category
export function updateMenuCategory(menuId, categoryId, title) {
  return apiRequest(`/menus/${menuId}/categories/${categoryId}`, {
    method: "PUT",
    requiresAuth: true,
    body: { title },
  });
}

// Delete a category
export function deleteMenuCategory(menuId, categoryId) {
  return apiRequest(`/menus/${menuId}/categories/${categoryId}`, {
    method: "DELETE",
    requiresAuth: true,
  });
}

// Update category order
export function updateMenuCategoryOrder(menuId, categoryIds) {
  return apiRequest(`/menus/${menuId}/categories/order`, {
    method: "PUT",
    requiresAuth: true,
    body: { categoryIds },
  });
}

// ==================================================
// Dish management
// ==================================================

// Add a dish to a category
export function addMenuDish(
  menuId,
  categoryId,
  name,
  mealDbId = null,
  imageUrl = null,
) {
  return apiRequest(`/menus/${menuId}/categories/${categoryId}/dishes`, {
    method: "POST",
    requiresAuth: true,
    body: {
      name,
      mealDbId,
      imageUrl,
    },
  });
}

// Update an existing dish
export function updateMenuDish(menuId, categoryId, dishId, name) {
  return apiRequest(
    `/menus/${menuId}/categories/${categoryId}/dishes/${dishId}`,
    {
      method: "PUT",
      requiresAuth: true,
      body: { name },
    },
  );
}

// Delete a dish
export function deleteMenuDish(menuId, categoryId, dishId) {
  return apiRequest(
    `/menus/${menuId}/categories/${categoryId}/dishes/${dishId}`,
    {
      method: "DELETE",
      requiresAuth: true,
    },
  );
}

// ==================================================
// Randomizer management
// ==================================================

export function randomizeMenuDish(menuId) {
  return apiRequest(`/menus/${menuId}/randomize`, {
    method: "POST",
    requiresAuth: true,
  });
}

export function acceptMenuDish(menuId, categoryId, dishId) {
  return apiRequest(
    `/menus/${menuId}/categories/${categoryId}/dishes/${dishId}/accept`,
    {
      method: "POST",
      requiresAuth: true,
    },
  );
}

export function declineMenuDish(menuId) {
  return apiRequest(`/menus/${menuId}/randomize/decline`, {
    method: "POST",
    requiresAuth: true,
  });
}

export function manuallyAcceptMenuDish(menuId, categoryId, dishId) {
  return apiRequest(
    `/menus/${menuId}/categories/${categoryId}/dishes/${dishId}/manual-accept`,
    {
      method: "POST",
      requiresAuth: true,
    },
  );
}

export function restoreMenuDish(menuId, categoryId, dishId) {
  return apiRequest(
    `/menus/${menuId}/categories/${categoryId}/dishes/${dishId}/restore`,
    {
      method: "POST",
      requiresAuth: true,
    },
  );
}

// ==================================================
// Menu sharing
// ==================================================

export function shareMenu(menuId) {
  return apiRequest(`/menus/${menuId}/share`, {
    method: "POST",
    requiresAuth: true,
  });
}

export function disableMenuSharing(menuId) {
  return apiRequest(`/menus/${menuId}/share`, {
    method: "DELETE",
    requiresAuth: true,
  });
}

export function getSharedMenu(shareId) {
  return apiRequest(`/shared/${encodeURIComponent(shareId)}`, {
    requiresAuth: false,
  });
}

// ==================================================
// Guest menu import
// ==================================================

export function importGuestMenu(title, categories, importId) {
  return apiRequest("/menus/import", {
    method: "POST",
    requiresAuth: true,
    body: {
      title,
      categories,
      importId,
    },
  });
}
