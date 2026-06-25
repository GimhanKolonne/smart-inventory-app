const express = require("express");
const { MongoClient, ObjectId } = require("mongodb");
const cors = require("cors");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const app = express();
app.use(express.json());
app.use(cors());

//mongoDB connection
const uri = "mongodb://localhost:27017/";
const client = new MongoClient(uri);
let db;

//jwt key
const JWT_SECRET = "SUPER_SECRET_KEY";

//auth middleware
const auth = (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ error: "Unauthorized" });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Invalid token" });
  }
};

async function run() {
  try {
    await client.connect();
    db = client.db("smart_inventory");
    console.log("Connected to MongoDB");

    app.use((req, res, next) => {
      console.log(`${req.method} ${req.url}`);
      next();
    });

    //check server status
    app.get("/", (req, res) => res.send("Smart Inventory API running..."));

    //auth routes
    app.post("/auth/register", async (req, res) => {
      try {
        const { name, email, password } = req.body;
        if (!name || !email || !password)
          return res.status(400).json({ error: "All fields required" });

        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailPattern.test(email)) {
          return res.status(400).json({ error: "Invalid email address" });
        }

        const existing = await db.collection("users").findOne({ email });
        if (existing)
          return res.status(400).json({ error: "Email already exists" });

        const hashed = await bcrypt.hash(password, 10);
        const result = await db
          .collection("users")
          .insertOne({ name, email, password: hashed });
        res.json({
          message: "User registered successfully",
          userId: result.insertedId,
        });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to register user" });
      }
    });

    app.post("/auth/login", async (req, res) => {
      try {
        const { email, password } = req.body;
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailPattern.test(email)) {
          return res.status(400).json({ error: "Invalid email address" });
        }

        const user = await db.collection("users").findOne({ email });
        if (!user)
          return res.status(401).json({ error: "Invalid credentials" });

        const valid = await bcrypt.compare(password, user.password);
        if (!valid)
          return res.status(401).json({ error: "Invalid credentials" });

        const token = jwt.sign({ userId: user._id }, JWT_SECRET, {
          expiresIn: "7d",
        });
        res.json({ token, name: user.name });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Login failed" });
      }
    });

    //product routes
    app.post("/products", auth, async (req, res) => {
      try {
        const data = { ...req.body, user_id: new ObjectId(req.user.userId) };
        const result = await db.collection("products").insertOne(data);
        res.json(result);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to add product" });
      }
    });

    app.get("/products", auth, async (req, res) => {
      try {
        const products = await db
          .collection("products")
          .find({ user_id: new ObjectId(req.user.userId) })
          .toArray();
        res.json(products);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch products" });
      }
    });

    app.put("/products/:id", auth, async (req, res) => {
      try {
        const id = req.params.id;
        const data = req.body;

        const result = await db
          .collection("products")
          .updateOne(
            { _id: new ObjectId(id), user_id: new ObjectId(req.user.userId) },
            { $set: data },
          );

        if (result.matchedCount === 0)
          return res.status(404).json({ error: "Product not found" });
        res.json({ message: "Product updated successfully" });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to update product" });
      }
    });

    app.delete("/products/:id", auth, async (req, res) => {
      try {
        const id = req.params.id;

        const result = await db.collection("products").deleteOne({
          _id: new ObjectId(id),
          user_id: new ObjectId(req.user.userId),
        });

        if (result.deletedCount === 0)
          return res.status(404).json({ error: "Product not found" });
        res.json({ message: "Product deleted successfully" });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to delete product" });
      }
    });

    //stock routes
    app.post("/stock", auth, async (req, res) => {
      try {
        const data = {
          ...req.body,
          user_id: new ObjectId(req.user.userId),
          archived: false,
        };
        if (data.expiry_date) data.expiry_date = new Date(data.expiry_date);
        if (data.product_id) data.product_id = new ObjectId(data.product_id);

        const result = await db.collection("stock_items").insertOne(data);
        res.json(result);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to add stock" });
      }
    });

    app.get("/stock", auth, async (req, res) => {
      try {
        const items = await db
          .collection("stock_items")
          .find({
            user_id: new ObjectId(req.user.userId),
            archived: { $ne: true },
          })
          .toArray();
        res.json(items);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch stock items" });
      }
    });

    app.put("/stock/:id", auth, async (req, res) => {
      try {
        const id = req.params.id;
        const data = req.body;
        if (data.expiry_date) data.expiry_date = new Date(data.expiry_date);
        if (data.product_id) data.product_id = new ObjectId(data.product_id);

        const result = await db
          .collection("stock_items")
          .updateOne(
            { _id: new ObjectId(id), user_id: new ObjectId(req.user.userId) },
            { $set: data },
          );

        if (result.matchedCount === 0)
          return res.status(404).json({ error: "Stock item not found" });
        res.json({ message: "Stock updated successfully" });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to update stock" });
      }
    });

    //archive stock routes
    app.put("/stock/:id/archive", auth, async (req, res) => {
      try {
        const id = req.params.id;
        const result = await db
          .collection("stock_items")
          .updateOne(
            { _id: new ObjectId(id), user_id: new ObjectId(req.user.userId) },
            { $set: { archived: true } },
          );

        if (result.matchedCount === 0)
          return res.status(404).json({ error: "Stock item not found" });
        res.json({ message: "Stock archived successfully" });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to archive stock" });
      }
    });

    //delete stock and related movements
    app.delete("/stock/:id", auth, async (req, res) => {
      try {
        const id = req.params.id;

        //delete stock item
        const stockResult = await db.collection("stock_items").deleteOne({
          _id: new ObjectId(id),
          user_id: new ObjectId(req.user.userId),
        });
        if (stockResult.deletedCount === 0)
          return res.status(404).json({ error: "Stock item not found" });

        //delete related movements
        await db.collection("movements").deleteMany({
          stock_item_id: new ObjectId(id),
          user_id: new ObjectId(req.user.userId),
        });

        res.json({
          message: "Stock and related movements deleted successfully",
        });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to delete stock" });
      }
    });

    //restore archived stock routes
    app.put("/stock/:id/restore", auth, async (req, res) => {
      try {
        const id = req.params.id;
        const result = await db
          .collection("stock_items")
          .updateOne(
            { _id: new ObjectId(id), user_id: new ObjectId(req.user.userId) },
            { $set: { archived: false } },
          );
        if (result.matchedCount === 0)
          return res.status(404).json({ error: "Stock item not found" });
        res.json({ message: "Stock restored successfully" });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to restore stock" });
      }
    });

    //get archived stock routes
    app.get("/stock/archived", auth, async (req, res) => {
      try {
        const items = await db
          .collection("stock_items")
          .find({ user_id: new ObjectId(req.user.userId), archived: true })
          .toArray();

        const itemsWithProduct = await Promise.all(
          items.map(async (item) => {
            const product = await db
              .collection("products")
              .findOne({ _id: new ObjectId(item.product_id) });
            return { ...item, product_name: product?.name || "Unknown" };
          }),
        );

        res.json(itemsWithProduct);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch archived stock" });
      }
    });

    //consume stock route
    app.post("/stock/:id/consume", auth, async (req, res) => {
      try {
        const { quantity, reason } = req.body;
        if (!quantity || !reason)
          return res
            .status(400)
            .json({ error: "Quantity and reason required" });
        const id = req.params.id;

        await db
          .collection("stock_items")
          .updateOne(
            { _id: new ObjectId(id), user_id: new ObjectId(req.user.userId) },
            { $inc: { quantity: -quantity } },
          );

        await db.collection("movements").insertOne({
          stock_item_id: new ObjectId(id),
          type: "consume",
          quantity,
          ts: new Date(),
          reason,
          user_id: new ObjectId(req.user.userId),
        });

        res.json({ message: "Consumed successfully" });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to consume stock" });
      }
    });

    app.post("/stock/:id/discard", auth, async (req, res) => {
      try {
        const { quantity, reason } = req.body;
        if (!quantity || !reason)
          return res
            .status(400)
            .json({ error: "Quantity and reason required" });
        const id = req.params.id;

        const stockItem = await db.collection("stock_items").findOne({
          _id: new ObjectId(id),
          user_id: new ObjectId(req.user.userId),
        });
        if (!stockItem)
          return res.status(404).json({ error: "Stock item not found" });

        const remainingQty = stockItem.quantity - quantity;
        let updateData =
          remainingQty <= 0
            ? { $set: { quantity: 0, status: "wasted" } }
            : { $inc: { quantity: -quantity } };

        await db
          .collection("stock_items")
          .updateOne(
            { _id: new ObjectId(id), user_id: new ObjectId(req.user.userId) },
            updateData,
          );

        await db.collection("movements").insertOne({
          stock_item_id: new ObjectId(id),
          type: "discard",
          quantity,
          ts: new Date(),
          reason,
          user_id: new ObjectId(req.user.userId),
        });

        res.json({ message: "Discarded successfully" });
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to discard stock" });
      }
    });

    //analytics routes
    app.get("/analytics/waste", auth, async (req, res) => {
      try {
        const result = await db
          .collection("movements")
          .aggregate([
            {
              $match: {
                type: "discard",
                user_id: new ObjectId(req.user.userId),
              },
            },
            {
              $lookup: {
                from: "stock_items",
                localField: "stock_item_id",
                foreignField: "_id",
                as: "item",
              },
            },
            { $unwind: { path: "$item", preserveNullAndEmptyArrays: true } },
            {
              $lookup: {
                from: "products",
                localField: "item.product_id",
                foreignField: "_id",
                as: "product",
              },
            },
            { $unwind: { path: "$product", preserveNullAndEmptyArrays: true } },
            {
              $project: {
                wasted_value: {
                  $multiply: ["$quantity", "$product.price_per_unit"],
                },
              },
            },
            { $group: { _id: null, total_waste: { $sum: "$wasted_value" } } },
          ])
          .toArray();
        res.json(result);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch waste analytics" });
      }
    });

    app.get("/analytics/waste-per-product", auth, async (req, res) => {
      try {
        const result = await db
          .collection("movements")
          .aggregate([
            {
              $match: {
                type: "discard",
                user_id: new ObjectId(req.user.userId),
              },
            },
            {
              $lookup: {
                from: "stock_items",
                localField: "stock_item_id",
                foreignField: "_id",
                as: "item",
              },
            },
            { $unwind: { path: "$item", preserveNullAndEmptyArrays: true } },
            {
              $lookup: {
                from: "products",
                localField: "item.product_id",
                foreignField: "_id",
                as: "product",
              },
            },
            { $unwind: { path: "$product", preserveNullAndEmptyArrays: true } },
            {
              $project: {
                product_name: "$product.name",
                wasted_value: {
                  $multiply: ["$quantity", "$product.price_per_unit"],
                },
              },
            },
            {
              $group: {
                _id: "$product_name",
                total_waste: { $sum: "$wasted_value" },
              },
            },
          ])
          .toArray();
        res.json(result);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch waste per product" });
      }
    });

    //movements routes
    app.get("/movements", auth, async (req, res) => {
      try {
        const movements = await db
          .collection("movements")
          .aggregate([
            { $match: { user_id: new ObjectId(req.user.userId) } },
            {
              $lookup: {
                from: "stock_items",
                localField: "stock_item_id",
                foreignField: "_id",
                as: "stock",
              },
            },
            { $unwind: "$stock" },
            {
              $lookup: {
                from: "products",
                localField: "stock.product_id",
                foreignField: "_id",
                as: "product",
              },
            },
            { $unwind: "$product" },
            {
              $project: {
                type: 1,
                quantity: 1,
                reason: 1,
                ts: 1,
                product_name: "$product.name",
                batch_code: "$stock.batch_code",
              },
            },
            { $sort: { ts: -1 } },
          ])
          .toArray();
        res.json(movements);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch movements" });
      }
    });

    //notification routes
    app.get("/notifications/low-stock", auth, async (req, res) => {
      try {
        const lowStock = await db
          .collection("stock_items")
          .find({
            user_id: new ObjectId(req.user.userId),
            quantity: { $lte: 5 },
            status: "available",
            archived: { $ne: true },
          })
          .toArray();
        res.json(lowStock);
      } catch (err) {
        console.error(err);
        res
          .status(500)
          .json({ error: "Failed to fetch low stock notifications" });
      }
    });

    app.get("/notifications/expiring", auth, async (req, res) => {
      try {
        const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
        const expiring = await db
          .collection("stock_items")
          .find({
            user_id: new ObjectId(req.user.userId),
            expiry_date: { $lte: soon },
            status: "available",
            archived: { $ne: true },
          })
          .toArray();
        res.json(expiring);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch expiry notifications" });
      }
    });

    app.get("/stock/expiring", auth, async (req, res) => {
      try {
        const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
        const expiring = await db
          .collection("stock_items")
          .find({
            user_id: new ObjectId(req.user.userId),
            expiry_date: { $lte: soon },
            status: "available",
            archived: { $ne: true },
          })
          .toArray();
        res.json(expiring);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch expiry notifications" });
      }
    });

    app.listen(5001, () =>
      console.log("Backend running on http://localhost:5001"),
    );
  } catch (err) {
    console.error("Failed to connect to MongoDB:", err);
  }
}

run();
