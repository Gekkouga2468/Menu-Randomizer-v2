import { useEffect, useState, useRef, useCallback } from "react";
import "./styles/base.css";
import "./styles/layout.css";
import "./styles/carousel.css";
import "./styles/sideMenu.css";
import "./styles/historyPanel.css";
import "./styles/modal.css";
import "./styles/help.css";
import "./styles/portrait.css";
import "./styles/auth.css";
import "./styles/menuManager.css";
import "./styles/sharedMenu.css";
import "./styles/foodDetails.css";

import { arrayMove } from "@dnd-kit/sortable";

import plusIcon from "./assets/plusicon.png";
import plusIcon1 from "./assets/plusicon1.png";
import dots from "./assets/dots.png";
import x from "./assets/x.png";
import menu from "./assets/Menu.png";
import menuBlack from "./assets/MenuBlack.png";
import historyIcon from "./assets/history.png";
import historyIconWhite from "./assets/historyWhite.png";
import manual from "./assets/manual.png";

import SideMenu from "./components/SideMenu";
import Carousel from "./components/Carousel";
import HistoryPanel from "./components/HistoryPanel";
import DecisionModal from "./components/modals/DecisionModal";
import AuthButton from "./components/AuthButton";
import MenuManager from "./components/MenuManager";
import FoodDetails from "./components/FoodDetails";
import MealSearch from "./components/MealSearch";
import AISuggestions from "./components/AISuggestions";

import useLocalStorageState from "./hooks/useLocalStorageState";
import useCarouselDrag from "./hooks/useCarouselDrag";
import useRandomizer from "./hooks/useRandomizer";
import useCardEditor from "./hooks/useCardEditor";

import { useAuth } from "./context/AuthContext";

import {
  getUserMenus,
  getMenu,
  createMenu,
  renameMenu,
  deleteMenu,
  createMenuCategory,
  deleteMenuCategory,
  updateMenuCategoryOrder,
  manuallyAcceptMenuDish,
  restoreMenuDish,
  shareMenu,
  disableMenuSharing,
  importGuestMenu,
  getSharedMenu,
  addMenuDish,
} from "./services/menuService";
import { auth } from "./firebase";

export default function App() {
  const shareId = new URLSearchParams(window.location.search).get("share");

  return <MenuRandomizer initialShareId={shareId} />;
}

function MenuRandomizer({ initialShareId }) {
  // Authentication state
  const { user, loading: authLoading, isGuest } = useAuth();
  /* ==================================================
     App constants
     ================================================== */
  const MAX_CARDS = 10;
  const STORAGE_KEY = "carousel-cards";
  const DEFAULT_TITLE = "New Category";
  const AUTO_SPIN_SPEED = 0.04;
  const DRAG_THRESHOLD = 6;

  /* ==================================================
     Main data state
     ================================================== */

  // Main list of category cards shown in the carousel.
  // Guest categories stored in localStorage
  const [guestCards, setGuestCards] = useLocalStorageState(STORAGE_KEY, []);

  // Cloud categories retrieved from MongoDB
  const [cloudCards, setCloudCards] = useState([]);
  // Cloud menu management
  const [userMenus, setUserMenus] = useState([]);
  const [activeMenuId, setActiveMenuId] = useState(null);

  // Shared menus saved in this browser
  const [sharedMenus, setSharedMenus] = useLocalStorageState(
    "shared-menus",
    [],
  );

  const [activeSharedId, setActiveSharedId] = useState(initialShareId);

  const [sharedMenu, setSharedMenu] = useState(null);
  const [sharedLoading, setSharedLoading] = useState(false);
  const [sharedError, setSharedError] = useState("");

  // Independent randomizer progress for each shared menu
  const [sharedProgress, setSharedProgress] = useLocalStorageState(
    "shared-menu-progress",
    {},
  );

  const isSharedMode = Boolean(activeSharedId);
  const isLocalMode = isGuest || isSharedMode;

  const currentSharedProgress = sharedProgress[activeSharedId] || {};

  // Update progress for the currently selected shared menu
  const updateSharedProgress = (field, value, fallback) => {
    setSharedProgress((prev) => {
      const current = prev[activeSharedId] || {};

      const nextValue =
        typeof value === "function" ? value(current[field] ?? fallback) : value;

      return {
        ...prev,
        [activeSharedId]: {
          ...current,
          [field]: nextValue,
        },
      };
    });
  };

  const setSharedCycleIndex = (value) => {
    updateSharedProgress("cycleIndex", value, 0);
  };

  const setSharedUsedDishIds = (value) => {
    setSharedProgress((prev) => {
      const current = prev[activeSharedId] || {};
      const previousIds = new Set(current.usedDishIds || []);

      const nextIds = typeof value === "function" ? value(previousIds) : value;

      return {
        ...prev,
        [activeSharedId]: {
          ...current,
          usedDishIds: [...nextIds],
        },
      };
    });
  };

  const setSharedHistoryItems = (value) => {
    updateSharedProgress("history", value, []);
  };

  const setSharedCardCycle = (value) => {
    updateSharedProgress("cardCycle", value, []);
  };

  // Cloud menu loading and error states
  const [menusLoading, setMenusLoading] = useState(false);
  const [menusError, setMenusError] = useState("");
  const [menuProcessing, setMenuProcessing] = useState(false);
  const [categoryProcessing, setCategoryProcessing] = useState(false);

  // Active cloud menu information
  const [activeMenu, setActiveMenu] = useState(null);
  const [activeMenuLoading, setActiveMenuLoading] = useState(false);
  const [activeMenuError, setActiveMenuError] = useState("");

  // Track cloud menu requests to prevent outdated responses
  const menuRequestId = useRef(0);

  // Select categories based on authentication
  const cards = isSharedMode
    ? sharedMenu?.categories || []
    : isGuest
      ? guestCards
      : cloudCards;
  const setCards = setGuestCards;

  /*
    Separate category order used by the side menu / spin cycle.
    This allows menu reordering without changing the actual carousel card order.
  */

  // Guest category order stored in localStorage
  const [guestCardCycle, setGuestCardCycle] = useLocalStorageState(
    "guest-card-cycle",
    guestCards.map((card) => ({
      id: card.id,
      title: card.title.trim() || DEFAULT_TITLE,
    })),
  );

  // Cloud category order
  const [cloudCardCycle, setCloudCardCycle] = useState([]);

  const savedSharedCycle = currentSharedProgress.cardCycle || [];

  const sharedCycle = [
    ...savedSharedCycle
      .map((item) => {
        const category = cards.find((card) => card.id === item.id);

        return category ? { id: category.id, title: category.title } : null;
      })
      .filter(Boolean),

    ...cards
      .filter((card) => !savedSharedCycle.some((item) => item.id === card.id))
      .map((card) => ({
        id: card.id,
        title: card.title,
      })),
  ];

  const cardCycle = isSharedMode
    ? sharedCycle
    : isGuest
      ? guestCardCycle
      : cloudCardCycle;

  const setCardCycle = isSharedMode
    ? setSharedCardCycle
    : isGuest
      ? setGuestCardCycle
      : setCloudCardCycle;

  /* ==================================================
     UI state
     ================================================== */

  // Currently opened card in the carousel.
  const [selectedCard, setSelectedCard] = useState(null);

  // Current rotation angle of the carousel.
  const [rotation, setRotation] = useState(0);

  // Controls whether the left menu panel is open and skip option.
  const [isMenuClicked, setIsMenuClicked] = useState(false);
  const [skipAnimation, setSkipAnimation] = useState(false);

  // Used when manually choosing a dish from a card.
  const [selectedDish, setSelectedDish] = useState(null);

  // Tracks where the randomizer is in the category cycle.
  // Guest randomizer cycle
  const [guestCycleIndex, setGuestCycleIndex] = useLocalStorageState(
    "cycle-index",
    0,
  );

  // Cloud randomizer cycle
  const [cloudCycleIndex, setCloudCycleIndex] = useState(0);

  const cycleIndex = isSharedMode
    ? (currentSharedProgress.cycleIndex ?? 0)
    : isGuest
      ? guestCycleIndex
      : cloudCycleIndex;

  const setCycleIndex = isSharedMode ? setSharedCycleIndex : setGuestCycleIndex;
  /*
    Stores dish IDs that have already been used.
    Saved as an array in localStorage and restored as a Set.
  */

  // Guest used dishes
  const [guestUsedDishIds, setGuestUsedDishIds] = useLocalStorageState(
    "used-dish-ids",
    new Set(),
    {
      serialize: (value) => JSON.stringify([...value]),
      deserialize: (value) => new Set(JSON.parse(value)),
    },
  );

  // Cloud used dishes
  const [cloudUsedDishIds, setCloudUsedDishIds] = useState(new Set());

  const usedDishIds = isSharedMode
    ? new Set(currentSharedProgress.usedDishIds || [])
    : isGuest
      ? guestUsedDishIds
      : cloudUsedDishIds;

  const setUsedDishIds = isSharedMode
    ? setSharedUsedDishIds
    : setGuestUsedDishIds;

  // Used when the user clicks a crossed-out dish and wants to restore it.
  const [restoreDish, setRestoreDish] = useState(null);

  // Help / manual modal state.
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // AI recommendation modal
  const [isAIOpen, setIsAIOpen] = useState(false);

  // Prevents auto-opening the help modal more than once.
  const [hasSeenHelp, setHasSeenHelp] = useLocalStorageState(
    "has-seen-help",
    false,
  );

  // Delete confirmation modal state.
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [cardToDelete, setCardToDelete] = useState(null);

  // History panel state.
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  // Guest selection history
  const [guestHistoryItems, setGuestHistoryItems] = useLocalStorageState(
    "dish-history",
    [],
  );

  // Cloud selection history
  const [cloudHistoryItems, setCloudHistoryItems] = useState([]);

  const historyItems = isSharedMode
    ? currentSharedProgress.history || []
    : isGuest
      ? guestHistoryItems
      : cloudHistoryItems;

  const setHistoryItems = isSharedMode
    ? setSharedHistoryItems
    : setGuestHistoryItems;
  /* ==================================================
     Derived values
     ================================================== */

  // +1 accounts for the "add new card" slot in the carousel.
  const quantity = Math.max(1, cards.length + (isSharedMode ? 0 : 1));
  // The full card object for the currently selected card.
  const activeCardData = cards.find((card) => card.id === selectedCard);

  const refreshCloudMenu = useCallback(
    async (menuId) => {
      if (!user || !menuId || auth.currentUser?.uid !== user.uid) return;
      const requestId = ++menuRequestId.current;

      setActiveMenuLoading(true);
      setActiveMenuError("");

      try {
        const menu = await getMenu(menuId);

        // Ignore outdated requests
        if (
          requestId !== menuRequestId.current ||
          auth.currentUser?.uid !== user.uid
        )
          return;
        const categories = menu.categories || [];

        // Update active menu information
        setActiveMenu(menu);

        // Update categories and dishes
        setCloudCards(categories);

        // Restore category order from MongoDB
        setCloudCardCycle(
          categories.map((category) => ({
            id: category.id,
            title: category.title,
          })),
        );

        // Update randomizer progress
        setCloudCycleIndex(menu.randomizerState?.cycleIndex ?? 0);

        // Convert used dishes into a Set
        const usedIds = new Set(
          categories.flatMap((category) =>
            (category.dishes || [])
              .filter((dish) => dish.used === true)
              .map((dish) => dish.id),
          ),
        );

        setCloudUsedDishIds(usedIds);

        // Update selection history
        setCloudHistoryItems([...(menu.history || [])].reverse());

        return menu;
      } catch (error) {
        if (requestId !== menuRequestId.current) return;

        console.error("Failed to refresh cloud menu:", error);

        setActiveMenuError(
          error.message || "Unable to load the selected menu.",
        );
      } finally {
        if (requestId === menuRequestId.current) {
          setActiveMenuLoading(false);
        }
      }
    },
    [user],
  );

  /* ==================================================
     Custom hooks
     ================================================== */

  const {
    isDragging,
    velocity,
    didDrag,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
  } = useCarouselDrag({
    selectedCard,
    isMenuClicked,
    setRotation,
    dragThreshold: DRAG_THRESHOLD,
  });

  const {
    showInput,
    setShowInput,
    inputValue,
    setInputValue,
    showMenu,
    setShowMenu,
    isEditing,
    editTitle,
    setEditTitle,
    editDishes,
    resetUIState,
    handleStartEdit,
    handleEditDishChange,
    handleDeleteDish,
    handleSaveEdit,
    handleOpenInput,
    handleDone,
    handleKeyDown,
  } = useCardEditor({
    activeCardData,
    selectedCard,
    setCards,
    defaultTitle: DEFAULT_TITLE,
    isGuest,
    activeMenuId,
    refreshCloudMenu,
    categoryProcessing,
    setCategoryProcessing,
    setActiveMenuError,
  });

  const {
    isSpinningState,
    result,
    setResult,
    handleRandomize,
    handleAccept,
    handleDecline,
  } = useRandomizer({
    cards,
    cardCycle,
    cycleIndex,
    setCycleIndex,
    usedDishIds,
    setUsedDishIds,
    quantity,
    rotation,
    setRotation,
    velocity,
    skipAnimation,
    readOnly: isSharedMode,
    isGuest: isLocalMode,
    activeMenuId,
    refreshCloudMenu,
    categoryProcessing,
    setCategoryProcessing,
  });

  /* ==================================================
     UI helpers
     ================================================== */

  /*
    Adds or removes the "fade" class on scrollable dish lists.
    This gives a visual hint when content overflows.
  */
  const updateFade = (el) => {
    if (!el) return;

    const isOverflowing = el.scrollHeight > el.clientHeight;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;

    el.classList.toggle("fade", isOverflowing && !atBottom);
  };

  /* ==================================================
   Cloud menu management
   ================================================== */

  // Create a new cloud menu
  const handleCreateMenu = async () => {
    if (!user || menuProcessing) return;

    const title = window.prompt("Enter a name for your new menu:");

    // User cancelled or entered an empty title
    if (!title || !title.trim()) return;

    if (title.trim().length > 100) {
      setMenusError("Menu title cannot exceed 100 characters.");
      return;
    }

    setMenuProcessing(true);
    setMenusError("");

    try {
      // Create menu in MongoDB
      const newMenu = await createMenu(title.trim());

      // Add the new menu to the existing menu list
      setUserMenus((prev) => [...prev, newMenu]);

      // Automatically select the newly created menu
      setActiveSharedId(null);
      const url = new URL(window.location.href);
      url.searchParams.delete("share");
      window.history.replaceState({}, "", url);
      setActiveMenuId(newMenu.id);
    } catch (error) {
      console.error("Failed to create menu:", error);

      setMenusError(error.message || "Unable to create menu.");
    } finally {
      setMenuProcessing(false);
    }
  };

  // Switch between cloud menus

  const handleSelectMenu = (menuId) => {
    if (
      menuProcessing ||
      categoryProcessing ||
      activeMenuLoading ||
      sharedLoading ||
      isSpinningState ||
      result
    )
      return;

    setSelectedCard(null);
    setSelectedDish(null);
    setRestoreDish(null);
    setShowDeleteConfirm(false);
    setCardToDelete(null);

    setIsMenuClicked(false);
    setIsHistoryOpen(false);

    setRotation(0);
    velocity.current = 0;
    isDragging.current = false;

    resetUIState();
    setMenusError("");
    setActiveMenuError("");
    setSharedError("");

    // Select a shared menu
    if (menuId.startsWith("shared:")) {
      setActiveMenuId(null);
      setActiveSharedId(menuId.slice(7));
      const url = new URL(window.location.href);
      url.searchParams.set("share", menuId.slice(7));
      window.history.replaceState({}, "", url);
      return;
    }

    // Select an owned menu or return to guest mode
    setActiveSharedId(null);
    setActiveMenuId(menuId === "guest" ? null : menuId);

    const url = new URL(window.location.href);
    url.searchParams.delete("share");
    window.history.replaceState({}, "", url);
  };

  const handleRemoveSharedMenu = () => {
    if (!activeSharedId) return;

    if (!window.confirm("Remove this shared menu?")) return;

    setSharedMenus((prev) =>
      prev.filter((menu) => menu.shareId !== activeSharedId),
    );

    setSharedProgress((prev) => {
      const next = { ...prev };
      delete next[activeSharedId];
      return next;
    });

    handleSelectMenu(user ? userMenus[0]?.id || "guest" : "guest");
  };

  // Rename the currently selected cloud menu
  const handleRenameMenu = async () => {
    if (isSharedMode) return;
    if (!user || !activeMenuId || menuProcessing || activeMenuLoading) return;

    // Find the currently selected menu
    const currentMenu = userMenus.find((menu) => menu.id === activeMenuId);

    if (!currentMenu) return;

    // Ask for a new menu title
    const title = window.prompt("Enter a new menu name:", currentMenu.title);

    // Ignore cancelled, empty or unchanged titles
    if (!title || !title.trim()) return;

    const trimmedTitle = title.trim();

    if (trimmedTitle === currentMenu.title) return;

    if (trimmedTitle.length > 100) {
      setMenusError("Menu title cannot exceed 100 characters.");
      return;
    }

    setMenuProcessing(true);
    setMenusError("");

    try {
      // Update menu title in MongoDB
      await renameMenu(activeMenuId, trimmedTitle);

      // Update the menu list
      setUserMenus((prev) =>
        prev.map((menu) =>
          menu.id === activeMenuId ? { ...menu, title: trimmedTitle } : menu,
        ),
      );

      // Update the active menu information
      setActiveMenu((prev) =>
        prev && prev.id === activeMenuId
          ? { ...prev, title: trimmedTitle }
          : prev,
      );
    } catch (error) {
      console.error("Failed to rename menu:", error);
      setMenusError(error.message || "Unable to rename menu.");
    } finally {
      setMenuProcessing(false);
    }
  };

  // Delete the currently selected cloud menu
  const handleDeleteMenu = async () => {
    if (isSharedMode) return;
    if (!user || !activeMenuId || menuProcessing || activeMenuLoading) return;

    const menuId = activeMenuId;

    // Find the currently selected menu
    const currentMenu = userMenus.find((menu) => menu.id === menuId);

    if (!currentMenu) return;

    // Ask for confirmation before deleting
    const confirmed = window.confirm(
      `Are you sure you want to delete "${currentMenu.title}"? ` +
        "This action cannot be undone.",
    );

    if (!confirmed) return;

    setMenuProcessing(true);
    setMenusError("");

    try {
      // Delete menu from MongoDB
      await deleteMenu(menuId);

      // Remove the deleted menu from the menu list
      const remainingMenus = userMenus.filter((menu) => menu.id !== menuId);

      setUserMenus(remainingMenus);

      // Clear previous active menu data
      setActiveMenu(null);
      setCloudCards([]);
      setCloudCardCycle([]);
      setCloudCycleIndex(0);
      setCloudUsedDishIds(new Set());
      setCloudHistoryItems([]);
      setActiveMenuError("");

      // Reset UI states
      setSelectedCard(null);
      setSelectedDish(null);
      setRestoreDish(null);
      setShowDeleteConfirm(false);
      setCardToDelete(null);
      setIsMenuClicked(false);
      setIsHistoryOpen(false);

      resetUIState();

      // Reset carousel movement
      setRotation(0);
      velocity.current = 0;
      isDragging.current = false;

      // Select another menu if available
      setActiveMenuId(remainingMenus.length > 0 ? remainingMenus[0].id : null);
    } catch (error) {
      console.error("Failed to delete menu:", error);

      setMenusError(error.message || "Unable to delete menu.");
    } finally {
      setMenuProcessing(false);
    }
  };

  // Enable sharing and generate a link
  const handleShareMenu = async () => {
    if (isSharedMode) return;
    if (!activeMenuId || menuProcessing) return;

    setMenuProcessing(true);
    setMenusError("");

    try {
      const data = await shareMenu(activeMenuId);

      const url = new URL(window.location.href);
      url.search = "";
      url.hash = "";
      url.searchParams.set("share", data.shareId);

      await refreshCloudMenu(activeMenuId);

      // Display the link so the user can copy it
      window.prompt("Copy your sharing link:", url.toString());
    } catch (error) {
      setMenusError(error.message || "Unable to share menu.");
    } finally {
      setMenuProcessing(false);
    }
  };

  // Disable sharing
  const handleDisableSharing = async () => {
    if (isSharedMode) return;
    if (!activeMenuId || menuProcessing) return;

    setMenuProcessing(true);
    setMenusError("");

    try {
      await disableMenuSharing(activeMenuId);
      await refreshCloudMenu(activeMenuId);
    } catch (error) {
      setMenusError(error.message || "Unable to disable sharing.");
    } finally {
      setMenuProcessing(false);
    }
  };

  // Import the locally saved guest menu
  const handleImportGuestMenu = async () => {
    if (
      !user ||
      guestCards.length === 0 ||
      menuProcessing ||
      categoryProcessing ||
      menusLoading ||
      activeMenuLoading
    )
      return;

    const title = window.prompt(
      "Enter a name for your imported menu:",
      "Imported Menu",
    );

    if (!title || !title.trim()) return;

    if (title.trim().length > 100) {
      setMenusError("Menu title cannot exceed 100 characters.");
      return;
    }

    setMenuProcessing(true);
    setMenusError("");

    const userId = user.uid;

    try {
      // Prepare guest categories and dishes
      const categories = guestCards.map((card) => ({
        title: card.title.trim() || DEFAULT_TITLE,
        dishes: card.dishes.map((dish) => ({
          name: dish.name,
          mealDbId: dish.mealDbId ?? null,
          imageUrl: dish.imageUrl ?? null,
        })),
      }));

      // Create a new cloud menu
      const importedMenu = await importGuestMenu(
        title.trim(),
        categories,
        crypto.randomUUID(),
      );

      if (auth.currentUser?.uid !== userId) return;

      // Retrieve the updated menu list
      const menus = await getUserMenus();

      if (auth.currentUser?.uid !== userId) return;

      setUserMenus(menus);

      // Select the imported menu
      setActiveSharedId(null);
      const url = new URL(window.location.href);
      url.searchParams.delete("share");
      window.history.replaceState({}, "", url);
      setActiveMenuId(importedMenu.id);

      alert("Guest menu imported successfully!");
    } catch (error) {
      setMenusError(error.message || "Unable to import guest menu.");
    } finally {
      setMenuProcessing(false);
    }
  };

  // Add an AI-recommended dish to the current cloud menu
  const handleAddSuggestedDish = async (suggestion) => {
    if (
      !user ||
      isGuest ||
      isSharedMode ||
      !activeMenuId ||
      activeMenuLoading ||
      activeMenu?.id !== activeMenuId ||
      categoryProcessing ||
      menuProcessing ||
      result
    ) {
      throw new Error("Menu is not available for editing.");
    }

    const category = cards.find(
      (card) => String(card.id) === suggestion.categoryId,
    );

    if (!category) {
      throw new Error("Category no longer exists.");
    }

    // Prevent adding a duplicate dish
    const normalize = (name) => name.trim().toLowerCase();

    const alreadyExists = cards.some((card) =>
      card.dishes.some(
        (dish) => normalize(dish.name) === normalize(suggestion.name),
      ),
    );

    if (alreadyExists) {
      throw new Error("This dish already exists in your menu.");
    }

    setCategoryProcessing(true);

    try {
      await addMenuDish(activeMenuId, suggestion.categoryId, suggestion.name);

      await refreshCloudMenu(activeMenuId);
    } finally {
      setCategoryProcessing(false);
    }
  };

  /* ==================================================
     Card / category actions
     ================================================== */

  // Creates a new empty category card
  const newCard = async () => {
    if (isSharedMode) return;
    if (authLoading || categoryProcessing) return;

    // Guest mode
    if (isGuest) {
      if (guestCards.length >= MAX_CARDS) {
        alert("Maximum number of category reached");
        return;
      }

      setGuestCards((prevCards) => [
        ...prevCards,
        {
          id: crypto.randomUUID(),
          title: DEFAULT_TITLE,
          dishes: [],
        },
      ]);

      return;
    }

    // Signed-in mode
    if (!user || !activeMenuId) {
      alert("Please create or select a menu first.");
      return;
    }

    if (activeMenuLoading || menuProcessing) return;

    if (activeMenu?.id !== activeMenuId) return;

    if (cloudCards.length >= MAX_CARDS) {
      alert("Maximum number of category reached");
      return;
    }

    const menuId = activeMenuId;
    const userId = user.uid;

    setCategoryProcessing(true);
    setActiveMenuError("");

    try {
      await createMenuCategory(menuId, DEFAULT_TITLE);

      // Ignore responses after an account change
      if (auth.currentUser?.uid !== userId) return;

      await refreshCloudMenu(menuId);
    } catch (error) {
      if (auth.currentUser?.uid !== userId) return;

      console.error("Failed to create category:", error);

      setActiveMenuError(error.message || "Unable to create category.");
    } finally {
      setCategoryProcessing(false);
    }
  };

  /*
    Rotates the carousel so the chosen card comes to the front,
    then opens that card.
  */
  const handleSelectCard = (_position, id) => {
    if (
      authLoading ||
      isSpinningState ||
      categoryProcessing ||
      menuProcessing ||
      sharedLoading ||
      (!isLocalMode && (activeMenuLoading || activeMenu?.id !== activeMenuId))
    )
      return;

    const cardPosition =
      cards.findIndex((card) => card.id === id) + (isSharedMode ? 1 : 2);
    if (!cards.some((card) => card.id === id)) return;
    const angle = (cardPosition - 1) * (360 / quantity);

    setRotation(-angle);
    setSelectedCard(id);
    resetUIState();

    // Stop any leftover movement when a card is opened.
    velocity.current = 0;
  };

  // Closes the currently opened card and clears edit/input state.
  const closeCard = () => {
    setSelectedCard(null);
    resetUIState();
  };

  /* ==================================================
     Delete flow
     ================================================== */

  const handleOpenDeleteConfirm = (card) => {
    if (isSharedMode) return;
    setCardToDelete(card);
    setShowDeleteConfirm(true);
  };

  const handleCloseDeleteConfirm = () => {
    setShowDeleteConfirm(false);
    setCardToDelete(null);
  };

  const handleDeleteCard = async () => {
    if (isSharedMode) return;
    if (!cardToDelete || authLoading || categoryProcessing) {
      return;
    }

    const categoryId = cardToDelete.id;

    // Guest mode
    if (isGuest) {
      setGuestCards((prev) => prev.filter((card) => card.id !== categoryId));
    } else {
      // Signed-in mode
      if (!user || !activeMenuId || activeMenuLoading || menuProcessing) return;

      if (activeMenu?.id !== activeMenuId) return;

      // Verify that this is a cloud category
      if (!cloudCards.some((card) => card.id === categoryId)) {
        return;
      }

      const menuId = activeMenuId;
      const userId = user.uid;

      setCategoryProcessing(true);
      setActiveMenuError("");

      try {
        await deleteMenuCategory(menuId, categoryId);

        if (auth.currentUser?.uid !== userId) return;

        await refreshCloudMenu(menuId);
      } catch (error) {
        if (auth.currentUser?.uid !== userId) return;

        console.error("Failed to delete category:", error);

        setActiveMenuError(error.message || "Unable to delete category.");

        return;
      } finally {
        setCategoryProcessing(false);
      }
    }

    // Reset UI after successful deletion
    if (selectedCard === categoryId) {
      setSelectedCard(null);
    }

    setShowMenu(false);
    resetUIState();
    velocity.current = 0;
    handleCloseDeleteConfirm();
  };

  /* ==================================================
     Side menu reorder
     ================================================== */

  // Reorders the side menu category cycle using drag-and-drop.

  // Reorder categories using drag-and-drop
  const handleDragEnd = async (event) => {
    const { active, over } = event;

    if (
      !over ||
      active.id === over.id ||
      authLoading ||
      categoryProcessing ||
      isSpinningState ||
      result
    )
      return;

    const oldIndex = cardCycle.findIndex((item) => item.id === active.id);

    const newIndex = cardCycle.findIndex((item) => item.id === over.id);

    if (oldIndex === -1 || newIndex === -1) return;

    const reorderedCycle = arrayMove(cardCycle, oldIndex, newIndex);

    // Guest mode
    if (isLocalMode) {
      setCardCycle(reorderedCycle);
      setCycleIndex(0);
      return;
    }

    // Signed-in mode
    if (
      !user ||
      !activeMenuId ||
      activeMenuLoading ||
      menuProcessing ||
      activeMenu?.id !== activeMenuId
    )
      return;

    const menuId = activeMenuId;
    const userId = user.uid;

    // Extract category IDs in the new order
    const categoryIds = reorderedCycle.map((category) => category.id);

    // Verify that the order contains the cloud categories
    const cloudCategoryIds = new Set(cloudCards.map((category) => category.id));

    if (
      categoryIds.length !== cloudCards.length ||
      !categoryIds.every((id) => cloudCategoryIds.has(id))
    )
      return;

    setCategoryProcessing(true);
    setActiveMenuError("");

    try {
      // Save the new category order to MongoDB
      await updateMenuCategoryOrder(menuId, categoryIds);

      if (auth.currentUser?.uid !== userId) return;

      // Retrieve the updated menu
      const updatedMenu = await refreshCloudMenu(menuId);

      if (!updatedMenu || auth.currentUser?.uid !== userId) return;

      // Update the displayed category order
    } catch (error) {
      if (auth.currentUser?.uid !== userId) return;

      console.error("Failed to reorder categories:", error);

      setActiveMenuError(error.message || "Unable to reorder categories.");
    } finally {
      setCategoryProcessing(false);
    }
  };

  /* ==================================================
   History helpers
   ================================================== */

  // Saves accepted/manual dish selections
  const addToHistory = ({ dishName, source }) => {
    setHistoryItems((prev) =>
      [
        {
          id: Date.now(),
          dishName,
          source,
          chosenAt: new Date().toISOString(),
        },
        ...prev,
      ].slice(0, 30),
    );
  };

  // Manually accept a dish
  const handleManualAccept = async () => {
    if (!selectedDish || categoryProcessing || authLoading) return;

    // Cloud mode
    if (!isLocalMode) {
      if (!activeMenuId) return;

      setCategoryProcessing(true);

      try {
        await manuallyAcceptMenuDish(
          activeMenuId,
          selectedDish.cardId,
          selectedDish.id,
        );

        setSelectedDish(null);
        await refreshCloudMenu(activeMenuId);
      } catch (error) {
        alert(error.message || "Unable to select dish.");
      } finally {
        setCategoryProcessing(false);
      }

      return;
    }

    // Guest mode
    const matchingCard = cards.find((card) => card.id === selectedDish.cardId);

    if (!matchingCard) {
      setSelectedDish(null);
      return;
    }

    setUsedDishIds((prev) => {
      if (selectedDish.isLastDish) {
        const next = new Set(prev);

        matchingCard.dishes.forEach((dish) => next.delete(dish.id));

        return next;
      }

      return new Set([...prev, selectedDish.id]);
    });

    addToHistory({
      dishName: selectedDish.name,
      source: "manual",
    });

    setSelectedDish(null);
  };

  // Restore a previously used dish
  const handleRestoreDish = async () => {
    if (!restoreDish || categoryProcessing || authLoading) return;

    // Cloud mode
    if (!isLocalMode) {
      if (!activeMenuId) return;

      setCategoryProcessing(true);

      try {
        await restoreMenuDish(activeMenuId, restoreDish.cardId, restoreDish.id);

        setRestoreDish(null);
        await refreshCloudMenu(activeMenuId);
      } catch (error) {
        alert(error.message || "Unable to restore dish.");
      } finally {
        setCategoryProcessing(false);
      }

      return;
    }

    // Guest mode
    setUsedDishIds((prev) => {
      const next = new Set(prev);
      next.delete(restoreDish.id);
      return next;
    });

    setRestoreDish(null);
  };

  /* ==================================================
     Grouped props passed into Carousel
     Keeps the JSX cleaner.
     ================================================== */

  const carouselState = {
    selectedCard,
    isMenuClicked,
    isEditing,
    editTitle,
    editDishes,
    usedDishIds,
    showMenu,
    showInput,
    showDeleteConfirm,
    inputValue,
    quantity,
    rotation,
  };

  const carouselAssets = {
    plusIcon,
    plusIcon1,
    dots,
    x,
  };

  const carouselHandlers = {
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
    onNewCard: newCard,
    onSelectCard: handleSelectCard,
    onEditTitleChange: setEditTitle,
    onEditDishChange: handleEditDishChange,
    onDeleteDish: handleDeleteDish,
    onToggleMenu: () => setShowMenu((prev) => !prev),
    onStartEdit: handleStartEdit,
    onRequestDelete: (card) => {
      setShowMenu(false);
      handleOpenDeleteConfirm(card);
    },
    onOpenInput: handleOpenInput,
    onSaveEdit: handleSaveEdit,
    onInputChange: setInputValue,
    onInputKeyDown: handleKeyDown,
    onDone: handleDone,
    onCloseInput: () => setShowInput(false),
    onCloseDeleteConfirm: handleCloseDeleteConfirm,
    onDeleteCard: handleDeleteCard,

    onDishClick: (dish, isUsed, card) => {
      if (
        authLoading ||
        categoryProcessing ||
        activeMenuLoading ||
        isSpinningState ||
        result
      )
        return;

      if (isUsed) {
        setRestoreDish({
          id: dish.id,
          name: dish.name,
          cardId: card.id,
        });
        return;
      }

      const availableDishes = card.dishes.filter(
        (item) => !usedDishIds.has(item.id),
      );

      setSelectedDish({
        id: dish.id,
        name: dish.name,
        cardId: card.id,
        mealDbId: dish.mealDbId,
        imageUrl: dish.imageUrl,
        isLastDish: availableDishes.length === 1,
      });
    },

    updateFade,
  };

  /* ==================================================
     Effects
     ================================================== */

  // Retrieve the original shared menu
  useEffect(() => {
    let cancelled = false;

    setSharedMenu(null);
    setSharedError("");
    setSharedLoading(false);

    if (!activeSharedId) return;

    async function loadSharedMenu() {
      setSharedLoading(true);

      try {
        const data = await getSharedMenu(activeSharedId);

        if (cancelled) return;

        setSharedMenu(data);

        // Save the shared menu reference in this browser
        setSharedMenus((prev) => [
          ...prev.filter((menu) => menu.shareId !== activeSharedId),
          {
            id: `shared:${activeSharedId}`,
            shareId: activeSharedId,
            title: data.title,
            readOnly: true,
          },
        ]);
      } catch {
        if (!cancelled) {
          setSharedError("This shared menu is no longer available.");
        }
      } finally {
        if (!cancelled) {
          setSharedLoading(false);
        }
      }
    }

    loadSharedMenu();

    return () => {
      cancelled = true;
    };
  }, [activeSharedId, setSharedMenus]);

  // Retrieve cloud menus when authentication changes
  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;

    // Clear previous cloud data
    setUserMenus([]);
    setActiveMenuId(null);
    setCloudCards([]);
    setCloudCardCycle([]);
    setCloudCycleIndex(0);
    setCloudUsedDishIds(new Set());
    setCloudHistoryItems([]);
    setMenusError("");
    setMenusLoading(false);

    // Guest mode does not require cloud menus
    if (!user) return;

    async function loadUserMenus() {
      setMenusLoading(true);

      try {
        const menus = await getUserMenus();

        if (cancelled) return;

        setUserMenus(menus);

        // Automatically select the first available menu
        setActiveMenuId(menus.length > 0 ? menus[0].id : null);
      } catch (error) {
        if (cancelled) return;

        console.error("Failed to retrieve menus:", error);
        setMenusError("Unable to retrieve your menus.");
      } finally {
        if (!cancelled) {
          setMenusLoading(false);
        }
      }
    }

    loadUserMenus();

    return () => {
      cancelled = true;
    };
  }, [user, authLoading]);

  // Load the currently selected cloud menu
  useEffect(() => {
    // Invalidate previous menu requests
    menuRequestId.current++;
    setResult(null);
    setIsAIOpen(false);

    // Clear previous active menu data
    setActiveMenu(null);

    // Clear previous active menu data
    setActiveMenu(null);
    setCloudCards([]);
    setCloudCardCycle([]);
    setCloudCycleIndex(0);
    setCloudUsedDishIds(new Set());
    setCloudHistoryItems([]);
    setActiveMenuError("");
    setActiveMenuLoading(false);

    if (authLoading || !user || !activeMenuId || isSharedMode) return;
    refreshCloudMenu(activeMenuId);

    return () => {
      // Ignore unfinished requests after switching menus
      menuRequestId.current++;
    };
  }, [
    user,
    authLoading,
    activeMenuId,
    refreshCloudMenu,
    setResult,
    isSharedMode,
  ]);
  // Recover a pending cloud randomizer selection
  useEffect(() => {
    if (
      authLoading ||
      isGuest ||
      isSharedMode ||
      !activeMenu ||
      activeMenu.id !== activeMenuId ||
      isSpinningState ||
      categoryProcessing ||
      activeMenuLoading ||
      activeMenuError
    )
      return;

    const pending = activeMenu.randomizerState?.pendingSelection;

    if (!pending) return;

    const category = activeMenu.categories.find(
      (item) => item.id === pending.categoryId,
    );

    const dish = category?.dishes.find((item) => item.id === pending.dishId);

    if (!category || !dish) return;

    setResult(
      (previous) =>
        previous || {
          category: category.title,
          cardId: category.id,
          dish: dish.name,
          dishId: dish.id,
          mealDbId: dish.mealDbId,
          imageUrl: dish.imageUrl,
          isLastDish: category.dishes.filter((item) => !item.used).length === 1,
        },
    );
  }, [
    authLoading,
    isGuest,
    isSharedMode,
    activeMenu,
    activeMenuId,
    isSpinningState,
    categoryProcessing,
    activeMenuLoading,
    activeMenuError,
    setResult,
  ]);

  // Show the help modal automatically the first time the app is opened.
  useEffect(() => {
    if (!hasSeenHelp) {
      setIsHelpOpen(true);
      setHasSeenHelp(true);
    }
  }, [hasSeenHelp, setHasSeenHelp]);

  // Keep the guest category order synchronized
  useEffect(() => {
    setGuestCardCycle((prevCycle) => {
      const prevIds = new Set(prevCycle.map((item) => item.id));

      const updatedCycle = prevCycle
        .map((item) => {
          const matchingCard = guestCards.find((card) => card.id === item.id);

          if (!matchingCard) return null;

          return {
            id: matchingCard.id,
            title: matchingCard.title.trim() || DEFAULT_TITLE,
          };
        })
        .filter(Boolean);

      const newItems = guestCards
        .filter((card) => !prevIds.has(card.id))
        .map((card) => ({
          id: card.id,
          title: card.title.trim() || DEFAULT_TITLE,
        }));

      return [...updatedCycle, ...newItems];
    });
  }, [guestCards, setGuestCardCycle]);

  /*
    Idle carousel animation:
    rotates slowly when the user is not interacting with the UI.
  */

  useEffect(() => {
    if (
      selectedCard !== null ||
      isHistoryOpen ||
      isMenuClicked ||
      isHelpOpen ||
      isAIOpen ||
      isSpinningState ||
      result !== null
    ) {
      return;
    }

    let animationFrameId;

    const animate = () => {
      setRotation((prev) => prev + AUTO_SPIN_SPEED);
      animationFrameId = requestAnimationFrame(animate);
    };

    animationFrameId = requestAnimationFrame(animate);

    return () => cancelAnimationFrame(animationFrameId);
  }, [
    selectedCard,
    isHistoryOpen,
    isMenuClicked,
    isHelpOpen,
    isAIOpen,
    isSpinningState,
    result,
  ]);

  /* ==================================================
     Render
     ================================================== */

  return (
    <div>
      <div className="banner">
        {selectedCard === null &&
          !isMenuClicked &&
          !isHistoryOpen &&
          !isHelpOpen &&
          !isAIOpen &&
          !isSpinningState &&
          !result && (
            <div
              className="authControl"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
            >
              <AuthButton />
              {!authLoading &&
                (user || sharedMenus.length > 0 || isSharedMode) && (
                  <MenuManager
                    menus={[
                      ...(user
                        ? userMenus
                        : [{ id: "guest", title: "Guest Menu" }]),
                      ...sharedMenus,
                      ...(isSharedMode &&
                      !sharedMenus.some((m) => m.shareId === activeSharedId)
                        ? [
                            {
                              id: `shared:${activeSharedId}`,
                              title: "Shared menu",
                              readOnly: true,
                            },
                          ]
                        : []),
                    ]}
                    activeMenuId={
                      isSharedMode
                        ? `shared:${activeSharedId}`
                        : activeMenuId || (isGuest ? "guest" : "")
                    }
                    loading={
                      menusLoading ||
                      menuProcessing ||
                      activeMenuLoading ||
                      categoryProcessing ||
                      sharedLoading
                    }
                    error={sharedError || menusError || activeMenuError}
                    readOnly={isSharedMode}
                    onSelectMenu={handleSelectMenu}
                    onCreateMenu={
                      user
                        ? handleCreateMenu
                        : () => alert("Please sign in to create a cloud menu.")
                    }
                    onRenameMenu={
                      user && !isSharedMode ? handleRenameMenu : undefined
                    }
                    onDeleteMenu={
                      user && !isSharedMode ? handleDeleteMenu : undefined
                    }
                    onRemoveSharedMenu={handleRemoveSharedMenu}
                  />
                )}
              {user &&
                !isSharedMode &&
                !authLoading &&
                activeMenuId &&
                activeMenu?.id === activeMenuId && (
                  <div className="menuShareActions">
                    <button
                      type="button"
                      onClick={handleShareMenu}
                      disabled={
                        menuProcessing ||
                        categoryProcessing ||
                        activeMenuLoading
                      }
                    >
                      {activeMenu.isShared ? "Get Sharing Link" : "Share Menu"}
                    </button>

                    {activeMenu.isShared && (
                      <button
                        type="button"
                        onClick={handleDisableSharing}
                        disabled={
                          menuProcessing ||
                          categoryProcessing ||
                          activeMenuLoading
                        }
                      >
                        Disable Sharing
                      </button>
                    )}

                    {user &&
                      !isGuest &&
                      !isSharedMode &&
                      activeMenuId &&
                      activeMenu?.id === activeMenuId &&
                      cards.length > 0 && (
                        <div className="menuShareActions">
                          <button
                            type="button"
                            onClick={() => setIsAIOpen(true)}
                            disabled={
                              authLoading ||
                              menuProcessing ||
                              categoryProcessing ||
                              activeMenuLoading ||
                              isSpinningState ||
                              Boolean(result)
                            }
                          >
                            AI Suggestions
                          </button>
                        </div>
                      )}
                  </div>
                )}
              {user && !authLoading && guestCards.length > 0 && (
                <div className="menuShareActions">
                  <button
                    type="button"
                    onClick={handleImportGuestMenu}
                    disabled={
                      menusLoading ||
                      menuProcessing ||
                      categoryProcessing ||
                      activeMenuLoading
                    }
                  >
                    Import Guest Menu
                  </button>
                </div>
              )}
            </div>
          )}

        {(selectedCard !== null ||
          isMenuClicked ||
          isHistoryOpen ||
          isHelpOpen) && (
          <div
            className="overlay"
            onClick={() => {
              if (selectedCard !== null) closeCard();
              if (isMenuClicked) setIsMenuClicked(false);
              if (isHistoryOpen) setIsHistoryOpen(false);
              if (isHelpOpen) setIsHelpOpen(false);
            }}
          />
        )}

        <div
          className={`topControl ${
            selectedCard !== null ? "hiddenOnCardOpen" : ""
          }`}
        >
          <SideMenu
            isMenuClicked={isMenuClicked}
            setIsMenuClicked={setIsMenuClicked}
            cards={cards}
            cardCycle={cardCycle}
            handleDragEnd={handleDragEnd}
            handleSelectCard={handleSelectCard}
            velocity={velocity}
            isDragging={isDragging}
            menu={menu}
            menuBlack={menuBlack}
            skipAnimation={skipAnimation}
            setSkipAnimation={setSkipAnimation}
          />

          <HistoryPanel
            isHistoryOpen={isHistoryOpen}
            setIsHistoryOpen={setIsHistoryOpen}
            isMenuClicked={isMenuClicked}
            setIsMenuClicked={setIsMenuClicked}
            selectedCard={selectedCard}
            closeCard={closeCard}
            velocity={velocity}
            isDragging={isDragging}
            historyItems={historyItems}
            historyIcon={historyIcon}
            historyIconWhite={historyIconWhite}
          />

          <img
            className="helpButton"
            onClick={(e) => {
              e.stopPropagation();
              velocity.current = 0;
              isDragging.current = false;
              setIsHelpOpen((prev) => !prev);
            }}
            draggable={false}
            src={manual}
            alt="Manual Icon"
          />
        </div>

        <Carousel
          readOnly={isSharedMode}
          cards={cards}
          didDrag={didDrag}
          state={carouselState}
          assets={carouselAssets}
          handlers={carouselHandlers}
        />
      </div>

      {selectedCard === null &&
        !isMenuClicked &&
        !isHistoryOpen &&
        !isHelpOpen &&
        !isAIOpen &&
        !result && (
          <button
            className="startButton"
            onClick={handleRandomize}
            disabled={
              authLoading ||
              categoryProcessing ||
              isSpinningState ||
              menuProcessing ||
              sharedLoading ||
              menusLoading ||
              cards.length === 0 ||
              (isSharedMode && !sharedMenu) ||
              (!isLocalMode &&
                (!activeMenuId ||
                  activeMenuLoading ||
                  activeMenu?.id !== activeMenuId))
            }
          >
            Start
          </button>
        )}

      {!isSharedMode && showInput && !isEditing && (
        <DecisionModal
          backdropClassName="resultBackdrop"
          contentClassName="resultModal addDishModal"
          headerClassName="resultHeader"
          headerTextClassName="resultHeaderText"
          headerText="Add dish"
          cancelText="Cancel"
          confirmText="Done"
          onCancel={() => {
            setInputValue("");
            setShowInput(false);
          }}
          onConfirm={handleDone}
          actionsClassName="resultActions"
          cancelButtonClassName="resultDecline"
          confirmButtonClassName="resultAccept"
        >
          <input
            className="addDishInput"
            type="text"
            placeholder="Enter dish name"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            autoFocus
          />
          <MealSearch
            query={inputValue}
            onSelect={(meal) => {
              setInputValue(meal.name);
            }}
          />
        </DecisionModal>
      )}

      {!isSharedMode && showDeleteConfirm && (
        <DecisionModal
          backdropClassName="resultBackdrop"
          contentClassName="resultModal deleteModal"
          headerClassName="resultHeader"
          headerTextClassName="resultHeaderText"
          headerText="Delete category?"
          title="Do you want to delete this entire card?"
          titleClassName="resultDish"
          cancelText="No"
          confirmText="Yes"
          onCancel={handleCloseDeleteConfirm}
          onConfirm={handleDeleteCard}
          actionsClassName="resultActions"
          cancelButtonClassName="resultDecline"
          confirmButtonClassName="resultAccept"
        />
      )}

      {result && (
        <DecisionModal
          backdropClassName="resultBackdrop"
          contentClassName="resultModal"
          headerClassName="resultHeader"
          headerTextClassName="resultHeaderText"
          headerText="The chosen dish is"
          title={result.dish}
          titleClassName="resultDish"
          cancelText="Decline"
          confirmText="Accept"
          onCancel={handleDecline}
          onConfirm={() => {
            if (categoryProcessing) return;

            if (isLocalMode) {
              addToHistory({
                dishName: result.dish,
                source: "random",
              });
            }

            handleAccept();
          }}
          actionsClassName="resultActions"
          cancelButtonClassName="resultDecline"
          confirmButtonClassName="resultAccept"
        >
          <FoodDetails
            dishName={result.dish}
            mealDbId={result.mealDbId}
            imageUrl={result.imageUrl}
          />
        </DecisionModal>
      )}

      {selectedDish && (
        <DecisionModal
          backdropClassName="resultBackdrop"
          contentClassName="resultModal"
          headerClassName="resultHeader"
          headerTextClassName="resultHeaderText"
          headerText="Do you want to choose this dish?"
          title={selectedDish.name}
          titleClassName="resultDish"
          cancelText="No"
          confirmText="Yes"
          onCancel={() => {
            if (!categoryProcessing) setSelectedDish(null);
          }}
          onConfirm={handleManualAccept}
          actionsClassName="resultActions"
          cancelButtonClassName="resultDecline"
          confirmButtonClassName="resultAccept"
        >
          <FoodDetails
            dishName={selectedDish.name}
            mealDbId={selectedDish.mealDbId}
            imageUrl={selectedDish.imageUrl}
          />
        </DecisionModal>
      )}

      {restoreDish && (
        <DecisionModal
          backdropClassName="resultBackdrop"
          contentClassName="resultModal"
          headerClassName="resultHeader"
          headerTextClassName="resultHeaderText"
          headerText="Restore this dish?"
          title={restoreDish.name}
          titleClassName="resultDish"
          cancelText="No"
          confirmText="Yes"
          onCancel={() => {
            if (!categoryProcessing) setRestoreDish(null);
          }}
          onConfirm={handleRestoreDish}
          actionsClassName="resultActions"
          cancelButtonClassName="resultDecline"
          confirmButtonClassName="resultAccept"
        />
      )}

      {isAIOpen && user && !isGuest && !isSharedMode && activeMenuId && (
        <AISuggestions
          key={`${user.uid}:${activeMenuId}`}
          cards={cards}
          onAddDish={handleAddSuggestedDish}
          onClose={() => setIsAIOpen(false)}
        />
      )}

      {isHelpOpen && (
        <div className="resultBackdrop" onClick={() => setIsHelpOpen(false)}>
          <div className="helpModal" onClick={(e) => e.stopPropagation()}>
            <h2 className="helpTitle">How to use</h2>

            <div className="helpContent">
              <p>
                <strong>🎠 Carousel</strong> — Drag left or right to spin. Click
                a card to open it.
              </p>
              <p>
                <strong>➕ Add category</strong> — Click the plus card to create
                a new category.
              </p>
              <p>
                <strong>🍽 Add dish</strong> — Open a card, click the plus icon
                at the bottom.
              </p>
              <p>
                <strong>✏️ Edit / Delete</strong> — Open a card, click the menu
                ⋮ in the top right.
              </p>
              <p>
                <strong>🎲 Start</strong> — Press the Start button to randomly
                pick a dish from the next category in the cycle.
              </p>
              <p>
                <strong>✅ Accept / Decline</strong> — Accept marks the dish as
                used. Decline skips it and tries again next time.
              </p>
              <p>
                <strong>👆 Manual pick</strong> — Open a card and click any dish
                to choose it directly.
              </p>
              <p>
                <strong>↩️ Restore</strong> — Click a crossed-out dish to
                restore it to the pool.
              </p>
              <p>
                <strong>☰ Menu</strong> — Reorder categories to change the
                randomization cycle.
              </p>
              <p>
                <strong>🕐 History</strong> — View the last 30 dishes that were
                chosen.
              </p>
            </div>

            <button className="helpClose" onClick={() => setIsHelpOpen(false)}>
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
