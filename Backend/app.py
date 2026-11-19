import os
from pathlib import Path

from flask import Flask, jsonify, request
from flask_cors import CORS
from dotenv import load_dotenv
from pymongo import MongoClient
from pymongo.errors import PyMongoError

from bson import ObjectId
from bson.errors import InvalidId
import requests
import random
from datetime import datetime, timezone

# Load MongoDB credentials
env_path = Path(__file__).resolve().parent / "atlas-credentials.env"
load_dotenv(env_path)

# Read environment variables
MONGO_URI = os.getenv("MONGODB_URI")
DB_NAME = os.getenv("DB_NAME", "Menu-Randomizer")

if not MONGO_URI:
    raise RuntimeError("MONGO_URI is missing from atlas-credentials.env")

# Connect to MongoDB Atlas
client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=5000)
db = client[DB_NAME]

# Create Flask application
app = Flask(__name__)

# Allow the React frontend to communicate with Flask
CORS(app, resources={
    r"/api/*": {
        "origins": [
            "http://localhost:5173",
            "http://127.0.0.1:5173"
        ]
    }
})

# Test MongoDB Atlas connection
@app.route("/api/db-test", methods=["GET"])
def test_database():
    try:
        client.admin.command("ping")

        return jsonify({
            "message": "MongoDB Atlas connected successfully!",
            "database": db.name
        }), 200

    except PyMongoError:
        app.logger.exception("MongoDB connection failed")

        return jsonify({
            "error": "MongoDB connection failed"
        }), 500

# Get all categories from MongoDB
@app.route("/api/categories", methods=["GET"])
def get_categories():
    try:
        categories_collection = db["Categories"]

        categories = list(categories_collection.find())

        # Convert MongoDB ObjectId to a JSON-compatible string
        for category in categories:
            category["id"] = str(category.pop("_id"))

        return jsonify(categories), 200

    except PyMongoError:
        app.logger.exception("Failed to retrieve categories")

        return jsonify({
            "error": "Failed to retrieve categories"
        }), 500


# Create a new category
@app.route("/api/categories", methods=["POST"])
def create_category():
    try:
        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "error": "A JSON object is required"
            }), 400

        title = data.get("title")

        if not isinstance(title, str) or not title.strip():
            return jsonify({
                "error": "Category title is required"
            }), 400

        new_category = {
            "title": title.strip(),
            "dishes": []
        }

        result = db["Categories"].insert_one(new_category)

        return jsonify({
            "id": str(result.inserted_id),
            "title": new_category["title"],
            "dishes": []
        }), 201

    except PyMongoError:
        app.logger.exception("Failed to create category")

        return jsonify({
            "error": "Failed to create category"
        }), 500


# Update an existing category
@app.route("/api/categories/<category_id>", methods=["PUT"])
def update_category(category_id):
    try:
        # Convert string ID into MongoDB ObjectId
        try:
            object_id = ObjectId(category_id)
        except InvalidId:
            return jsonify({
                "error": "Invalid category ID"
            }), 400

        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "error": "A JSON object is required"
            }), 400

        title = data.get("title")

        if not isinstance(title, str) or not title.strip():
            return jsonify({
                "error": "Category title is required"
            }), 400

        # Update category in MongoDB
        result = db["Categories"].update_one(
            {"_id": object_id},
            {"$set": {"title": title.strip()}}
        )

        if result.matched_count == 0:
            return jsonify({
                "error": "Category not found"
            }), 404

        # Retrieve updated category
        category = db["Categories"].find_one(
            {"_id": object_id}
        )

        category["id"] = str(category.pop("_id"))

        return jsonify(category), 200

    except PyMongoError:
        app.logger.exception("Failed to update category")

        return jsonify({
            "error": "Failed to update category"
        }), 500


# Delete an existing category
@app.route("/api/categories/<category_id>", methods=["DELETE"])
def delete_category(category_id):
    try:
        # Convert string ID into MongoDB ObjectId
        try:
            object_id = ObjectId(category_id)
        except InvalidId:
            return jsonify({
                "error": "Invalid category ID"
            }), 400

        # Delete category from MongoDB
        result = db["Categories"].delete_one(
            {"_id": object_id}
        )

        if result.deleted_count == 0:
            return jsonify({
                "error": "Category not found"
            }), 404

        return jsonify({
            "message": "Category deleted successfully"
        }), 200

    except PyMongoError:
        app.logger.exception("Failed to delete category")

        return jsonify({
            "error": "Failed to delete category"
        }), 500


# Add a dish to an existing category
@app.route("/api/categories/<category_id>/dishes", methods=["POST"])
def add_dish(category_id):
    try:
        # Validate category ID
        try:
            object_id = ObjectId(category_id)
        except InvalidId:
            return jsonify({
                "error": "Invalid category ID"
            }), 400

        # Read request body
        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "error": "A JSON object is required"
            }), 400

        name = data.get("name")

        if not isinstance(name, str) or not name.strip():
            return jsonify({
                "error": "Dish name is required"
            }), 400


        # Optional TheMealDB information
        meal_db_id = data.get("mealDbId")
        image_url = data.get("imageUrl")

        # Validate optional fields
        if meal_db_id is not None and not isinstance(meal_db_id, str):
            return jsonify({
                "error": "mealDbId must be a string"
            }), 400

        if image_url is not None and not isinstance(image_url, str):
            return jsonify({
                "error": "imageUrl must be a string"
            }), 400
        
        # Generate a unique ID for the dish
        new_dish = {
            "id": str(ObjectId()),
            "name": name.strip(),
            "mealDbId": meal_db_id,
            "imageUrl": image_url,
            "used": False
        }

        # Add dish to the category's dishes array
        result = db["Categories"].update_one(
            {"_id": object_id},
            {"$push": {"dishes": new_dish}}
        )

        if result.matched_count == 0:
            return jsonify({
                "error": "Category not found"
            }), 404

        return jsonify(new_dish), 201

    except PyMongoError:
        app.logger.exception("Failed to add dish")

        return jsonify({
            "error": "Failed to add dish"
        }), 500


# Update an existing dish
@app.route(
    "/api/categories/<category_id>/dishes/<dish_id>",
    methods=["PUT"]
)
def update_dish(category_id, dish_id):
    try:
        # Validate category ID
        try:
            object_id = ObjectId(category_id)
        except InvalidId:
            return jsonify({
                "error": "Invalid category ID"
            }), 400

        # Read JSON request body
        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "error": "A JSON object is required"
            }), 400

        name = data.get("name")

        if not isinstance(name, str) or not name.strip():
            return jsonify({
                "error": "Dish name is required"
            }), 400

        # Find and update the dish inside its category
        result = db["Categories"].update_one(
            {
                "_id": object_id,
                "dishes.id": dish_id
            },
            {
                "$set": {
                    "dishes.$.name": name.strip()
                }
            }
        )

        if result.matched_count == 0:
            return jsonify({
                "error": "Category or dish not found"
            }), 404

        return jsonify({
            "id": dish_id,
            "name": name.strip()
        }), 200

    except PyMongoError:
        app.logger.exception("Failed to update dish")

        return jsonify({
            "error": "Failed to update dish"
        }), 500


# Delete a dish from an existing category
@app.route(
    "/api/categories/<category_id>/dishes/<dish_id>",
    methods=["DELETE"]
)
def delete_dish(category_id, dish_id):
    try:
        # Validate category ID
        try:
            object_id = ObjectId(category_id)
        except InvalidId:
            return jsonify({
                "error": "Invalid category ID"
            }), 400

        # Remove the dish from the category's dishes array
        result = db["Categories"].update_one(
            {
                "_id": object_id,
                "dishes.id": dish_id
            },
            {
                "$pull": {
                    "dishes": {"id": dish_id}
                }
            }
        )

        if result.matched_count == 0:
            return jsonify({
                "error": "Category or dish not found"
            }), 404

        return jsonify({
            "message": "Dish deleted successfully"
        }), 200

    except PyMongoError:
        app.logger.exception("Failed to delete dish")

        return jsonify({
            "error": "Failed to delete dish"
        }), 500


# Search meals using TheMealDB API
@app.route("/api/meals/search", methods=["GET"])
def search_meals():
    # Get the search query from the URL
    query = request.args.get("q", "").strip()

    if not query:
        return jsonify({
            "error": "Search query is required"
        }), 400

    try:
        # Send request to TheMealDB
        response = requests.get(
            "https://www.themealdb.com/api/json/v1/1/search.php",
            params={"s": query},
            timeout=10
        )

        response.raise_for_status()

        data = response.json()

        # Extract only the information we need
        meals = []

        for meal in data.get("meals") or []:
            meals.append({
                "mealDbId": meal["idMeal"],
                "name": meal["strMeal"],
                "imageUrl": meal["strMealThumb"]
            })

        return jsonify(meals), 200

    except (requests.RequestException, ValueError):
        app.logger.exception("TheMealDB search failed")

        return jsonify({
            "error": "Unable to search meals right now"
        }), 502


# Retrieve categories in the saved randomization order
def get_ordered_categories():
    categories = list(
        db["Categories"].find().sort("_id", 1)
    )

    order_state = db["AppState"].find_one({
        "_id": "categoryOrder"
    })

    if not order_state:
        return categories

    saved_ids = order_state.get("categoryIds", [])

    # Map category IDs to their documents
    category_map = {
        str(category["_id"]): category
        for category in categories
    }

    # Follow the saved order, ignoring deleted categories
    ordered_categories = [
        category_map[category_id]
        for category_id in saved_ids
        if category_id in category_map
    ]

    # Append newly created categories
    ordered_ids = {
        str(category["_id"])
        for category in ordered_categories
    }

    for category in categories:
        if str(category["_id"]) not in ordered_ids:
            ordered_categories.append(category)

    return ordered_categories

# Select a dish using category rotation
@app.route("/api/randomize", methods=["POST"])
def randomize_dish():
    try:
        categories = get_ordered_categories()

        if not categories:
            return jsonify({
                "error": "No categories available"
            }), 404

        state = db["AppState"].find_one({"_id": "randomizer"})

        # Prevent a new selection while another is pending
        if state and state.get("pendingSelection"):
            return jsonify({
                "error": "A random selection is already pending",
                "message": "Accept or decline the current dish first"
            }), 409

        cycle_index = state.get("cycleIndex", 0) if state else 0

        # Find the next category with available dishes
        for attempt in range(len(categories)):
            index = (cycle_index + attempt) % len(categories)
            category = categories[index]

            dishes = [
                dish for dish in category.get("dishes", [])
                if not dish.get("used", False)
            ]

            if not dishes:
                continue

            # Choose a random dish
            dish = random.choice(dishes)

            # Save the next category position
            next_index = (index + 1) % len(categories)

            # Remember the selected dish until accepted or declined
            db["AppState"].update_one(
                {"_id": "randomizer"},
                {
                    "$set": {
                        "cycleIndex": next_index,
                        "pendingSelection": {
                            "categoryId": str(category["_id"]),
                            "dishId": dish["id"],
                            "categoryIndex": index
                        }
                    }
                },
                upsert=True
            )

            return jsonify({
                "category": category["title"],
                "cardId": str(category["_id"]),
                "dish": dish["name"],
                "dishId": dish["id"],
                "mealDbId": dish.get("mealDbId"),
                "imageUrl": dish.get("imageUrl"),
                "isLastDish": len(dishes) == 1
            }), 200

        return jsonify({
            "error": "No dishes available"
        }), 404

    except PyMongoError:
        app.logger.exception("Randomization failed")

        return jsonify({
            "error": "Failed to randomize dish"
        }), 500



# Save an accepted dish to selection history
def add_to_history(dish_name, source):
    history_collection = db["History"]

    new_entry = {
        "dishName": dish_name,
        "source": source,
        "chosenAt": datetime.now(timezone.utc)
    }

    history_collection.insert_one(new_entry)

    # Keep only the 30 most recent history entries
    old_entries = list(
        history_collection.find(
            {},
            {"_id": 1}
        )
        .sort([("chosenAt", -1), ("_id", -1)])
        .skip(30)
    )

    if old_entries:
        history_collection.delete_many({
            "_id": {
                "$in": [entry["_id"] for entry in old_entries]
            }
        })


# Accept a selected dish
@app.route(
    "/api/categories/<category_id>/dishes/<dish_id>/accept",
    methods=["POST"]
)
def accept_dish(category_id, dish_id):
    try:
        try:
            object_id = ObjectId(category_id)
        except InvalidId:
            return jsonify({
                "error": "Invalid category ID"
            }), 400

        # Determine how the dish was selected
        data = request.get_json(silent=True) or {}

        if not isinstance(data, dict):
            return jsonify({
                "error": "A JSON object is required"
            }), 400

        source = data.get("source", "random")

        if source not in ["random", "manual"]:
            return jsonify({
                "error": "Source must be 'random' or 'manual'"
            }), 400

        # Verify the pending randomizer selection
        if source == "random":
            state = db["AppState"].find_one({
                "_id": "randomizer"
            })

            pending = state.get("pendingSelection") if state else None

            if not pending:
                return jsonify({
                    "error": "No pending random selection"
                }), 409

            if (
                pending.get("categoryId") != category_id
                or pending.get("dishId") != dish_id
            ):
                return jsonify({
                    "error": "Dish does not match pending selection"
                }), 409

        category = db["Categories"].find_one({
            "_id": object_id
        })

        if not category:
            return jsonify({
                "error": "Category not found"
            }), 404

        dishes = category.get("dishes", [])

        selected_dish = next(
            (dish for dish in dishes if dish["id"] == dish_id),
            None
        )

        if not selected_dish:
            return jsonify({
                "error": "Dish not found"
            }), 404

        if selected_dish.get("used", False):
            return jsonify({
                "error": "Dish has already been used"
            }), 409

        # Check how many unused dishes remain
        available_dishes = [
            dish for dish in dishes
            if not dish.get("used", False)
        ]

        # Preserve original React behavior:
        # Reset the category when its last dish is accepted
        if len(available_dishes) == 1:
            db["Categories"].update_one(
                {"_id": object_id},
                {"$set": {"dishes.$[].used": False}}
            )
            
            add_to_history(selected_dish["name"], source)

            if source == "random":
                db["AppState"].update_one(
                    {"_id": "randomizer"},
                    {"$unset": {"pendingSelection": ""}}
                )


            return jsonify({
                "message": "Dish accepted. Category reset.",
                "categoryReset": True
            }), 200

        # Otherwise mark the selected dish as used
        db["Categories"].update_one(
            {
                "_id": object_id,
                "dishes.id": dish_id
            },
            {
                "$set": {
                    "dishes.$.used": True
                }
            }
        )

        add_to_history(selected_dish["name"], source)
        if source == "random":
            db["AppState"].update_one(
                {"_id": "randomizer"},
                {"$unset": {"pendingSelection": ""}}
            )

        return jsonify({
            "message": "Dish accepted successfully",
            "categoryReset": False
        }), 200

    except PyMongoError:
        app.logger.exception("Failed to accept dish")

        return jsonify({
            "error": "Failed to accept dish"
        }), 500

# Decline a randomized dish
@app.route("/api/randomize/decline", methods=["POST"])
def decline_dish():
    try:
        state_collection = db["AppState"]

        state = state_collection.find_one({
            "_id": "randomizer"
        })

        if not state:
            return jsonify({
                "error": "No randomizer state found"
            }), 404

        pending = state.get("pendingSelection")

        if not pending:
            return jsonify({
                "error": "No pending selection to decline"
            }), 409

        # Find the current position of the selected category
        # using the saved category order
        categories = get_ordered_categories()

        category_index = next(
            (
                index for index, category in enumerate(categories)
                if str(category["_id"]) == pending["categoryId"]
            ),
            None
        )

        if category_index is None:
            return jsonify({
                "error": "Selected category no longer exists"
            }), 404

        # Return to the selected category
        state_collection.update_one(
            {"_id": "randomizer"},
            {
                "$set": {
                    "cycleIndex": category_index
                },
                "$unset": {
                    "pendingSelection": ""
                }
            }
        )

        return jsonify({
            "message": "Dish declined successfully",
            "cycleIndex": category_index
        }), 200

    except PyMongoError:
        app.logger.exception("Failed to decline dish")

        return jsonify({
            "error": "Failed to decline dish"
        }), 500

# Restore a previously used dish
@app.route(
    "/api/categories/<category_id>/dishes/<dish_id>/restore",
    methods=["POST"]
)
def restore_dish(category_id, dish_id):
    try:
        # Validate category ID
        try:
            object_id = ObjectId(category_id)
        except InvalidId:
            return jsonify({
                "error": "Invalid category ID"
            }), 400

        # Find the category and dish
        category = db["Categories"].find_one({
            "_id": object_id
        })

        if not category:
            return jsonify({
                "error": "Category not found"
            }), 404

        dish = next(
            (
                item for item in category.get("dishes", [])
                if item["id"] == dish_id
            ),
            None
        )

        if not dish:
            return jsonify({
                "error": "Dish not found"
            }), 404

        # Mark the dish as available again
        db["Categories"].update_one(
            {
                "_id": object_id,
                "dishes.id": dish_id
            },
            {
                "$set": {
                    "dishes.$.used": False
                }
            }
        )

        return jsonify({
            "message": "Dish restored successfully",
            "dishId": dish_id,
            "used": False
        }), 200

    except PyMongoError:
        app.logger.exception("Failed to restore dish")

        return jsonify({
            "error": "Failed to restore dish"
        }), 500


# Get the 30 most recent dish selections
@app.route("/api/history", methods=["GET"])
def get_history():
    try:
        history = list(
            db["History"]
            .find()
            .sort("chosenAt", -1)
            .limit(30)
        )

        # Convert MongoDB IDs into strings
        for item in history:
            item["id"] = str(item.pop("_id"))

        return jsonify(history), 200

    except PyMongoError:
        app.logger.exception("Failed to retrieve history")

        return jsonify({
            "error": "Failed to retrieve history"
        }), 500


# Save the category order used by the randomizer
@app.route("/api/categories/order", methods=["PUT"])
def update_category_order():
    try:
        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "error": "A JSON object is required"
            }), 400

        category_ids = data.get("categoryIds")

        if not isinstance(category_ids, list):
            return jsonify({
                "error": "categoryIds must be an array"
            }), 400

        if not all(isinstance(cid, str) for cid in category_ids):
            return jsonify({
                "error": "All category IDs must be strings"
            }), 400

        if len(category_ids) != len(set(category_ids)):
            return jsonify({
                "error": "Duplicate category IDs are not allowed"
            }), 400

        # Retrieve existing category IDs
        categories = list(
            db["Categories"].find({}, {"_id": 1})
        )

        existing_ids = {
            str(category["_id"]) for category in categories
        }

        # Ensure every category is included exactly once
        if set(category_ids) != existing_ids:
            return jsonify({
                "error": "categoryIds must contain every existing category exactly once"
            }), 400

        # Save order separately from carousel card positions
        db["AppState"].update_one(
            {"_id": "categoryOrder"},
            {"$set": {"categoryIds": category_ids}},
            upsert=True
        )

        return jsonify({
            "message": "Category order updated successfully",
            "categoryIds": category_ids
        }), 200

    except PyMongoError:
        app.logger.exception("Failed to update category order")

        return jsonify({
            "error": "Failed to update category order"
        }), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)
