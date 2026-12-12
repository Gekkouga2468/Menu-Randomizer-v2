export default function MenuManager({
  menus,
  activeMenuId,
  loading,
  error,
  onSelectMenu,
  onCreateMenu,
  onRenameMenu,
  onDeleteMenu,
  onRemoveSharedMenu,
  readOnly = false,
}) {
  return (
    <div className="menuManager">
      <h3 className="menuManagerTitle">My Menus</h3>

      {loading ? (
        <p className="menuManagerMessage">Loading menus...</p>
      ) : (
        <>
          {menus.length > 0 ? (
            <select
              className="menuManagerSelect"
              value={activeMenuId || ""}
              onChange={(e) => onSelectMenu(e.target.value)}
            >
              <option value="" disabled>
                Select a menu
              </option>

              {menus.map((menu) => (
                <option key={menu.id} value={menu.id}>
                  {menu.title}
                  {menu.readOnly ? " (Shared)" : ""}
                </option>
              ))}
            </select>
          ) : (
            <p className="menuManagerMessage">No menus yet</p>
          )}

          {readOnly && (
            <p className="menuManagerMessage">Shared menu — Read only</p>
          )}

          <div className="menuManagerActions">
            <button type="button" onClick={onCreateMenu}>
              Create
            </button>

            {!readOnly && (
              <>
                <button
                  type="button"
                  onClick={onRenameMenu}
                  disabled={!activeMenuId}
                >
                  Rename
                </button>

                <button
                  type="button"
                  className="menuManagerDelete"
                  onClick={onDeleteMenu}
                  disabled={!activeMenuId}
                >
                  Delete
                </button>
              </>
            )}

            {readOnly && (
              <button
                type="button"
                className="menuManagerDelete"
                onClick={onRemoveSharedMenu}
              >
                Remove
              </button>
            )}
          </div>
        </>
      )}

      {error && (
        <p className="menuManagerError" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
