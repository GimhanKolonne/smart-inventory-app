const { MongoClient, ObjectId } = require("mongodb");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const uri = "mongodb://localhost:27017/";
const client = new MongoClient(uri);

const JWT_SECRET = "SUPER_SECRET_KEY"; 

async function seed() {
  try {
    await client.connect();
    const db = client.db("smart_inventory");
    await db.collection("users").deleteMany({});
    await db.collection("products").deleteMany({});
    await db.collection("stock_items").deleteMany({});
    await db.collection("movements").deleteMany({});

  } catch (err) {
    console.error(err);
  } finally {
    await client.close();
    console.log("Database connection closed");
  }
}

seed();
