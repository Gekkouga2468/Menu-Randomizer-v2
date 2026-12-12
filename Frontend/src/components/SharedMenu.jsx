import { useEffect, useState } from "react";
import { getSharedMenu } from "../services/menuService";

export default function SharedMenu({ shareId }) {
  const [menu, setMenu] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadMenu() {
      try {
        const data = await getSharedMenu(shareId);
        setMenu(data);
      } catch {
        setError("This shared menu is no longer available.");
      } finally {
        setLoading(false);
      }
    }

    loadMenu();
  }, [shareId]);

  return (
    <div className="sharedMenuPage">
      <a href={window.location.pathname}>Back to Menu Randomizer</a>

      {loading && <h2>Loading menu...</h2>}

      {error && <h2>{error}</h2>}

      {menu && (
        <>
          <h1>{menu.title}</h1>
          <p>Shared menu — Read only</p>

          <div className="sharedMenuGrid">
            {menu.categories.map((category) => (
              <div className="sharedCategory" key={category.id}>
                <h2>{category.title}</h2>

                {category.dishes.length === 0 && <p>No dishes yet</p>}

                {category.dishes.map((dish) => (
                  <div className="sharedDish" key={dish.id}>
                    {dish.name}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
