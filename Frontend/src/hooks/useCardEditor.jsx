import { useState } from "react";
import { auth } from "../firebase";

import {
  updateMenuCategory,
  addMenuDish,
  updateMenuDish,
  deleteMenuDish,
} from "../services/menuService";

export default function useCardEditor({
  activeCardData,
  selectedCard,
  setCards,
  defaultTitle,
  isGuest,
  activeMenuId,
  refreshCloudMenu,
  categoryProcessing,
  setCategoryProcessing,
  setActiveMenuError,
}) {
  const [showInput, setShowInput] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [showMenu, setShowMenu] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDishes, setEditDishes] = useState([]);

  const resetUIState = () => {
    setShowInput(false);
    setInputValue("");
    setShowMenu(false);
    setIsEditing(false);
    setEditTitle("");
    setEditDishes([]);
  };

  const handleStartEdit = () => {
    if (!activeCardData) return;

    setEditTitle(activeCardData.title);
    setEditDishes(activeCardData.dishes.map((dish) => ({ ...dish })));

    setIsEditing(true);
    setShowMenu(false);
    setShowInput(false);
  };

  const handleEditDishChange = (dishId, value) => {
    setEditDishes((prev) =>
      prev.map((dish) =>
        dish.id === dishId ? { ...dish, name: value } : dish,
      ),
    );
  };

  const handleDeleteDish = (dishId) => {
    setEditDishes((prev) => prev.filter((dish) => dish.id !== dishId));
  };

  const handleSaveEdit = async () => {
    if (!activeCardData || categoryProcessing) return;

    const trimmedTitle = editTitle.trim() || defaultTitle;

    const cleanedDishes = editDishes
      .map((dish) => ({
        ...dish,
        name: dish.name.trim(),
      }))
      .filter((dish) => dish.name !== "");

    // Guest mode
    if (isGuest) {
      setCards((prevCards) =>
        prevCards.map((card) =>
          card.id === selectedCard
            ? {
                ...card,
                title: trimmedTitle,
                dishes: cleanedDishes,
              }
            : card,
        ),
      );
    } else {
      // Signed-in mode
      if (!activeMenuId || !auth.currentUser) return;

      const menuId = activeMenuId;
      const categoryId = selectedCard;
      const userId = auth.currentUser.uid;

      const originalDishes = activeCardData.dishes;

      setCategoryProcessing(true);
      setActiveMenuError("");

      try {
        // Rename category if its title changed
        if (trimmedTitle !== activeCardData.title) {
          await updateMenuCategory(menuId, categoryId, trimmedTitle);
        }

        // Delete removed dishes
        for (const dish of originalDishes) {
          if (auth.currentUser?.uid !== userId) return;

          const stillExists = cleanedDishes.some((item) => item.id === dish.id);

          if (!stillExists) {
            await deleteMenuDish(menuId, categoryId, dish.id);
          }
        }

        // Update renamed dishes
        for (const dish of cleanedDishes) {
          if (auth.currentUser?.uid !== userId) return;

          const originalDish = originalDishes.find(
            (item) => item.id === dish.id,
          );

          if (originalDish && originalDish.name !== dish.name) {
            await updateMenuDish(menuId, categoryId, dish.id, dish.name);
          }
        }

        if (auth.currentUser?.uid !== userId) return;

        await refreshCloudMenu(menuId);
      } catch (error) {
        if (auth.currentUser?.uid !== userId) return;

        console.error("Failed to save category:", error);

        // Reload in case some changes were already saved
        await refreshCloudMenu(menuId);

        if (auth.currentUser?.uid !== userId) return;

        setActiveMenuError(error.message || "Unable to save category.");

        return;
      } finally {
        setCategoryProcessing(false);
      }
    }

    // Close editing mode
    setIsEditing(false);
    setEditTitle("");
    setEditDishes([]);
  };

  const handleOpenInput = (e) => {
    e.stopPropagation();
    setShowMenu(false);
    setShowInput(true);
  };

  const handleDone = async () => {
    const trimmed = inputValue.trim();

    if (!trimmed || selectedCard === null || categoryProcessing) return;

    // Guest mode
    if (isGuest) {
      setCards((prevCards) =>
        prevCards.map((card) => {
          if (card.id !== selectedCard) return card;

          return {
            ...card,
            dishes: [
              ...card.dishes,
              {
                id: crypto.randomUUID(),
                name: trimmed,
              },
            ],
          };
        }),
      );
    } else {
      // Signed-in mode
      if (!activeMenuId || !auth.currentUser) return;

      const menuId = activeMenuId;
      const categoryId = selectedCard;
      const userId = auth.currentUser.uid;

      setCategoryProcessing(true);
      setActiveMenuError("");

      try {
        await addMenuDish(menuId, categoryId, trimmed);

        if (auth.currentUser?.uid !== userId) return;

        await refreshCloudMenu(menuId);
      } catch (error) {
        if (auth.currentUser?.uid !== userId) return;

        console.error("Failed to add dish:", error);

        setActiveMenuError(error.message || "Unable to add dish.");

        return;
      } finally {
        setCategoryProcessing(false);
      }
    }

    setInputValue("");
    setShowInput(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      handleDone();
    }
  };

  return {
    showInput,
    setShowInput,
    inputValue,
    setInputValue,
    showMenu,
    setShowMenu,
    isEditing,
    setIsEditing,
    editTitle,
    setEditTitle,
    editDishes,
    setEditDishes,
    resetUIState,
    handleStartEdit,
    handleEditDishChange,
    handleDeleteDish,
    handleSaveEdit,
    handleOpenInput,
    handleDone,
    handleKeyDown,
  };
}
