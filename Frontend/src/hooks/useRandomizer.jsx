import { useRef, useState } from "react";

import {
  randomizeMenuDish,
  acceptMenuDish,
  declineMenuDish,
} from "../services/menuService";

export default function useRandomizer({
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
  readOnly = false,
  isGuest,
  activeMenuId,
  refreshCloudMenu,
  categoryProcessing,
  setCategoryProcessing,
}) {
  const isSpinning = useRef(false);
  const [isSpinningState, setIsSpinningState] = useState(false);
  const [result, setResult] = useState(null);

  const spinToCategory = (targetCardIndex, onComplete) => {
    isSpinning.current = true;
    setIsSpinningState(true);
    velocity.current = 0;

    const SPIN_DURATION = 10000;
    const FAST_PHASE = 0.2;
    const SLOW_PHASE = 0.999;
    const MAX_SPEED = 1.5;

    const targetAngle = -(targetCardIndex - 1) * (360 / quantity);
    const startTime = performance.now();
    const startRotation = rotation;
    const extraSpins = 3 * 360;

    const animate = (now) => {
      const elapsed = now - startTime;
      const t = Math.min(elapsed / SPIN_DURATION, 1);

      let newRotation;

      if (t < FAST_PHASE) {
        const localT = t / FAST_PHASE;
        const speed = MAX_SPEED * localT;
        newRotation = startRotation + speed * (elapsed / 16);
      } else if (t < SLOW_PHASE) {
        const localT = (t - FAST_PHASE) / (SLOW_PHASE - FAST_PHASE);
        const eased = 1 - Math.pow(1 - localT, 3);
        const totalTravel = extraSpins + (targetAngle - (startRotation % 360));
        newRotation = startRotation + totalTravel * eased;
      } else {
        newRotation = targetAngle;
      }

      setRotation(newRotation);

      if (t < 1) {
        requestAnimationFrame(animate);
      } else {
        isSpinning.current = false;
        setIsSpinningState(false);
        setRotation(targetAngle);
        onComplete();
      }
    };

    requestAnimationFrame(animate);
  };

  const handleRandomize = async () => {
    if (isSpinning.current || categoryProcessing || result) return;

    // Cloud randomizer
    if (!isGuest) {
      if (!activeMenuId) {
        alert("Please create or select a menu first.");
        return;
      }

      setCategoryProcessing(true);

      try {
        const selection = await randomizeMenuDish(activeMenuId);

        const cardPositionIndex =
          cards.findIndex((card) => card.id === selection.cardId) +
          (readOnly ? 1 : 2);

        const targetAngle = -(cardPositionIndex - 1) * (360 / quantity);

        if (skipAnimation) {
          velocity.current = 0;
          setRotation(targetAngle);
          setResult(selection);
        } else {
          spinToCategory(cardPositionIndex, () => {
            setResult(selection);
          });
        }
      } catch (error) {
        alert(error.message || "Unable to randomize dish.");
        await refreshCloudMenu(activeMenuId);
      } finally {
        setCategoryProcessing(false);
      }

      return;
    }

    // Existing guest randomizer
    if (cardCycle.length === 0) return;

    let attempts = 0;
    let searchIndex = cycleIndex % cardCycle.length;

    while (attempts < cardCycle.length) {
      const currentCycleItem = cardCycle[searchIndex];
      const matchingCard = cards.find(
        (card) => card.id === currentCycleItem.id,
      );

      const availableDishes =
        matchingCard?.dishes.filter((dish) => !usedDishIds.has(dish.id)) ?? [];

      if (availableDishes.length > 0) {
        const randomDish =
          availableDishes[Math.floor(Math.random() * availableDishes.length)];

        const cardPositionIndex =
          cards.findIndex((c) => c.id === matchingCard.id) + (readOnly ? 1 : 2);

        const targetAngle = -(cardPositionIndex - 1) * (360 / quantity);

        setCycleIndex((searchIndex + 1) % cardCycle.length);

        if (skipAnimation) {
          velocity.current = 0;
          setRotation(targetAngle);

          setResult({
            category: currentCycleItem.title,
            dish: randomDish.name,
            dishId: randomDish.id,
            cardId: matchingCard.id,
            isLastDish: availableDishes.length === 1,
          });

          return;
        }

        spinToCategory(cardPositionIndex, () => {
          setResult({
            category: currentCycleItem.title,
            dish: randomDish.name,
            dishId: randomDish.id,
            cardId: matchingCard.id,
            isLastDish: availableDishes.length === 1,
          });
        });

        return;
      }

      searchIndex = (searchIndex + 1) % cardCycle.length;
      attempts++;
    }

    alert("All dishes have been used!");
  };

  const handleAccept = async () => {
    if (!result || categoryProcessing) return;

    // Cloud mode
    if (!isGuest) {
      if (!activeMenuId) return;

      setCategoryProcessing(true);

      try {
        await acceptMenuDish(activeMenuId, result.cardId, result.dishId);

        setResult(null);
        await refreshCloudMenu(activeMenuId);
      } catch (error) {
        alert(error.message || "Unable to accept dish.");
      } finally {
        setCategoryProcessing(false);
      }

      return;
    }

    // Guest mode
    const matchingCard = cards.find((card) => card.id === result.cardId);

    if (!matchingCard) return;

    setUsedDishIds((prev) => {
      if (result.isLastDish) {
        const next = new Set(prev);
        matchingCard.dishes.forEach((dish) => next.delete(dish.id));
        return next;
      }

      return new Set([...prev, result.dishId]);
    });

    setResult(null);
  };

  const handleDecline = async () => {
    if (!result || categoryProcessing) return;

    // Cloud mode
    if (!isGuest) {
      if (!activeMenuId) return;

      setCategoryProcessing(true);

      try {
        await declineMenuDish(activeMenuId);

        setResult(null);
        await refreshCloudMenu(activeMenuId);
      } catch (error) {
        alert(error.message || "Unable to decline dish.");
      } finally {
        setCategoryProcessing(false);
      }

      return;
    }

    // Guest mode
    if (cardCycle.length > 0) {
      setCycleIndex((prev) => (prev - 1 + cardCycle.length) % cardCycle.length);
    }

    setResult(null);
  };

  return {
    isSpinning,
    isSpinningState,
    result,
    setResult,
    handleRandomize,
    handleAccept,
    handleDecline,
  };
}
