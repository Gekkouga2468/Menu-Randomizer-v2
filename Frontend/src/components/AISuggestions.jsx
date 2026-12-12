import { useState } from "react";
import { getAISuggestions } from "../services/foodService";
import DecisionModal from "./modals/DecisionModal";

export default function AISuggestions({ cards, onAddDish, onClose }) {
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [generated, setGenerated] = useState(false);
  const [addingDish, setAddingDish] = useState(null);

  // Generate new dish recommendations
  const handleGenerate = async () => {
    if (loading || addingDish) return;

    setLoading(true);
    setError("");
    setSuggestions([]);

    try {
      const data = await getAISuggestions(cards);

      setSuggestions(data.suggestions || []);
      setGenerated(true);
    } catch (error) {
      setError(error.message || "Unable to generate suggestions.");
    } finally {
      setLoading(false);
    }
  };

  // Add a recommended dish to the menu
  const handleAdd = async (suggestion) => {
    if (addingDish || loading) return;

    setAddingDish(suggestion.name);
    setError("");

    try {
      await onAddDish(suggestion);

      // Remove the suggestion after adding it
      setSuggestions((prev) =>
        prev.filter((item) => item.name !== suggestion.name),
      );
    } catch (error) {
      setError(error.message || "Unable to add dish.");
    } finally {
      setAddingDish(null);
    }
  };

  return (
    <DecisionModal
      backdropClassName="resultBackdrop"
      contentClassName="resultModal aiSuggestionsModal"
      headerClassName="resultHeader"
      headerTextClassName="resultHeaderText"
      headerText="AI Suggestions"
      cancelText="Close"
      confirmText={
        loading ? "Generating..." : generated ? "Regenerate" : "Generate"
      }
      onCancel={() => {
        if (!addingDish) onClose();
      }}
      onConfirm={handleGenerate}
      actionsClassName="resultActions"
      cancelButtonClassName="resultDecline"
      confirmButtonClassName="resultAccept"
    >
      <div className="aiSuggestions">
        {!generated && !loading && (
          <p className="aiMessage">
            Discover new dishes based on your current menu.
          </p>
        )}

        {loading && (
          <div className="aiLoading">
            <div className="aiSpinner" />
            <p>Finding new dishes for you...</p>
          </div>
        )}

        {error && <p className="aiError">{error}</p>}

        {generated && !loading && !error && suggestions.length === 0 && (
          <p className="aiMessage">
            No remaining suggestions. Generate more to discover new dishes.
          </p>
        )}

        <div className="aiSuggestionsList">
          {suggestions.map((suggestion) => (
            <div
              className="aiSuggestionItem"
              key={`${suggestion.categoryId}-${suggestion.name}`}
            >
              <div className="aiSuggestionInfo">
                <strong>{suggestion.name}</strong>
                <span>{suggestion.category}</span>
              </div>

              <button
                type="button"
                className="aiAddButton"
                disabled={Boolean(addingDish) || loading}
                onClick={() => handleAdd(suggestion)}
              >
                {addingDish === suggestion.name ? "Adding..." : "+ Add"}
              </button>
            </div>
          ))}
        </div>
      </div>
    </DecisionModal>
  );
}
